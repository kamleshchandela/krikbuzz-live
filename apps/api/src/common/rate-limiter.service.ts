import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import type { AppEnv } from '../config/env.js';
import { ENV_TOKEN } from './auth.guard.js';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

@Injectable()
export class RateLimiterService implements OnModuleDestroy {
  private readonly windows = new Map<string, number[]>();
  private readonly redis: Redis | null;

  constructor(@Inject(ENV_TOKEN) env: AppEnv) {
    if (env.REDIS_URL) {
      this.redis = new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: 2,
        lazyConnect: true,
      });
      this.redis.on('error', () => {
        // Fallback safely if transient Redis error occurs
      });
    } else {
      this.redis = null;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }

  /**
   * Sliding window rate limiter. Uses Redis sorted set when REDIS_URL is set,
   * otherwise uses in-memory timestamps.
   */
  async consume(
    key: string,
    limit: number,
    windowMs: number,
    nowMs = Date.now(),
  ): Promise<RateLimitResult> {
    if (this.redis) {
      try {
        return await this.consumeRedis(key, limit, windowMs, nowMs);
      } catch {
        // Fall through to in-memory limiter if Redis is unavailable
      }
    }
    return this.consumeMemory(key, limit, windowMs, nowMs);
  }

  consumeMemory(
    key: string,
    limit: number,
    windowMs: number,
    nowMs = Date.now(),
  ): RateLimitResult {
    const cutoff = nowMs - windowMs;
    const list = (this.windows.get(key) ?? []).filter((ts) => ts > cutoff);

    if (list.length >= limit) {
      const oldest = list[0]!;
      const retryMs = Math.max(1000, oldest + windowMs - nowMs);
      this.windows.set(key, list);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
        remaining: 0,
      };
    }

    list.push(nowMs);
    this.windows.set(key, list);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, limit - list.length),
    };
  }

  private async consumeRedis(
    key: string,
    limit: number,
    windowMs: number,
    nowMs: number,
  ): Promise<RateLimitResult> {
    const redisKey = `rl:${key}`;
    const cutoff = nowMs - windowMs;
    const member = `${nowMs}:${Math.random().toString(36).slice(2, 10)}`;

    const lua = `
      local key = KEYS[1]
      local cutoff = tonumber(ARGV[1])
      local now = tonumber(ARGV[2])
      local limit = tonumber(ARGV[3])
      local windowMs = tonumber(ARGV[4])
      local member = ARGV[5]
      redis.call('ZREMRANGEBYSCORE', key, '-inf', cutoff)
      local count = redis.call('ZCARD', key)
      if count >= limit then
        local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
        local oldestScore = tonumber(oldest[2]) or now
        local retryMs = math.max(1000, oldestScore + windowMs - now)
        return {0, math.ceil(retryMs / 1000), 0}
      end
      redis.call('ZADD', key, now, member)
      redis.call('PEXPIRE', key, windowMs)
      return {1, 0, limit - count - 1}
    `;

    const res = (await this.redis!.eval(
      lua,
      1,
      redisKey,
      String(cutoff),
      String(nowMs),
      String(limit),
      String(windowMs),
      member,
    )) as [number, number, number];

    return {
      allowed: res[0] === 1,
      retryAfterSeconds: res[1],
      remaining: res[2],
    };
  }
}

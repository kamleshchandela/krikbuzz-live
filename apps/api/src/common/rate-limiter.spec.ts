import { describe, expect, it } from 'vitest';
import { loadEnv } from '../config/env.js';
import { RateLimiterService } from './rate-limiter.service.js';

describe('RateLimiterService', () => {
  it('allows up to limit within window and blocks 6th with Retry-After', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/db',
      JWT_SECRET: '12345678901234567890123456789012',
    });
    const limiter = new RateLimiterService(env);
    const t0 = 1_000_000;

    for (let i = 0; i < 5; i += 1) {
      const res = limiter.consumeMemory('chat:demo:u1', 5, 10_000, t0 + i * 100);
      expect(res.allowed).toBe(true);
    }

    const sixth = limiter.consumeMemory('chat:demo:u1', 5, 10_000, t0 + 1000);
    expect(sixth.allowed).toBe(false);
    expect(sixth.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // After 10s passes, window clears
    const afterWindow = limiter.consumeMemory('chat:demo:u1', 5, 10_000, t0 + 10_500);
    expect(afterWindow.allowed).toBe(true);
  });
});

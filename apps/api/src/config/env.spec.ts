import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('env validation', () => {
  it('refuses to start when DATABASE_URL is missing', () => {
    expect(() =>
      loadEnv({
        JWT_SECRET: 'a-very-long-secret-key-at-least-32-bytes',
      }),
    ).toThrow(/DATABASE_URL/);
  });

  it('refuses to start when JWT_SECRET is missing or weak', () => {
    expect(() =>
      loadEnv({
        DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/db',
        JWT_SECRET: 'short',
      }),
    ).toThrow(/JWT_SECRET/);
  });

  it('starts cleanly with no LLM keys and no Redis', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/db',
      JWT_SECRET: '12345678901234567890123456789012',
    });
    expect(env.GEMINI_API_KEY).toBe('');
    expect(env.GROQ_API_KEY).toBe('');
    expect(env.REDIS_URL).toBe('');
    expect(env.SIM_INTERVAL_MS).toBe(2500);
  });
});

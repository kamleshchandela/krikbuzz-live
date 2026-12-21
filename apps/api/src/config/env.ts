import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters (32+ random bytes)'),
  ADMIN_EMAIL: z.string().email().default('admin@krikbuzz.live'),
  ADMIN_PASSWORD: z.string().min(8).default('ChangeMeAdmin123!'),
  SIM_INTERVAL_MS: z.coerce.number().int().min(500).max(10000).default(2500),
  SIM_SEED: z.string().min(1).default('krikbuzz-secret-seed-2026'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  GEMINI_DAILY_BUDGET: z.coerce.number().int().min(0).default(300),
  GROQ_API_KEY: z.string().optional().default(''),
  GROQ_MODEL: z.string().default('openai/gpt-oss-20b'),
  GROQ_DAILY_BUDGET: z.coerce.number().int().min(0).default(80),
  REDIS_URL: z.string().optional().default(''),
  VAPID_PUBLIC_KEY: z.string().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().optional().default(''),
  VAPID_SUBJECT: z.string().default('mailto:admin@krikbuzz.live'),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(60),
  DISABLE_SIMULATOR: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

let cachedEnv: AppEnv | null = null;
let dotEnvLoaded = false;

export function loadDotEnvIfPresent(): void {
  if (dotEnvLoaded || process.env.NODE_ENV === 'test') return;
  dotEnvLoaded = true;
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '../../.env'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      try {
        process.loadEnvFile?.(candidate);
      } catch {
        // Ignore if unreadable
      }
      break;
    }
  }
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  if (source === process.env) {
    loadDotEnvIfPresent();
  }
  if (cachedEnv && source === process.env) {
    return cachedEnv;
  }
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  if (source === process.env) {
    cachedEnv = parsed.data;
  }
  return parsed.data;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}

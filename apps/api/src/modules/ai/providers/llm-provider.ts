import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ZodSchema } from 'zod';
import type { AppEnv } from '../../../config/env.js';
import { ENV_TOKEN } from '../../../common/auth.guard.js';

export interface LlmJsonCallOptions<T> {
  systemPrompt: string;
  userPayload: unknown;
  schema: ZodSchema<T>;
  timeoutMs?: number;
  maxOutputTokens?: number;
}

export interface LlmJsonResult<T> {
  data: T;
  provider: 'gemini' | 'groq';
}

export interface LlmProvider {
  readonly name: 'gemini' | 'groq';
  isConfigured(): boolean;
  canCall(): boolean;
  callJson<T>(options: LlmJsonCallOptions<T>): Promise<T>;
}

class ProviderState {
  private dayKey = new Date().toISOString().slice(0, 10);
  private usedToday = 0;
  private circuitOpenUntil = 0;

  constructor(private readonly dailyBudget: number) {}

  private rollDay(): void {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== this.dayKey) {
      this.dayKey = today;
      this.usedToday = 0;
    }
  }

  canCall(): boolean {
    this.rollDay();
    if (this.dailyBudget <= 0 || this.usedToday >= this.dailyBudget) {
      return false;
    }
    if (Date.now() < this.circuitOpenUntil) {
      return false;
    }
    return true;
  }

  recordAttempt(): void {
    this.rollDay();
    this.usedToday += 1;
  }

  tripCircuit(retryAfterSeconds = 300): void {
    this.circuitOpenUntil = Date.now() + Math.max(30, retryAfterSeconds) * 1000;
  }
}

class GeminiProvider implements LlmProvider {
  readonly name = 'gemini' as const;
  private readonly state: ProviderState;

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    dailyBudget: number,
  ) {
    this.state = new ProviderState(dailyBudget);
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  canCall(): boolean {
    return this.isConfigured() && this.state.canCall();
  }

  async callJson<T>(options: LlmJsonCallOptions<T>): Promise<T> {
    this.state.recordAttempt();
    const timeoutMs = options.timeoutMs ?? 4000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: options.systemPrompt }] },
          contents: [
            {
              role: 'user',
              parts: [{ text: JSON.stringify(options.userPayload) }],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
            maxOutputTokens: options.maxOutputTokens ?? 512,
          },
        }),
      });

      if (res.status === 429 || res.status === 503) {
        const retryHeader = Number(res.headers.get('retry-after'));
        this.state.tripCircuit(
          Number.isFinite(retryHeader) && retryHeader > 0
            ? retryHeader
            : res.status === 429
              ? 300
              : 60,
        );
        throw new Error(`Gemini HTTP ${res.status}`);
      }

      if (!res.ok) {
        throw new Error(`Gemini HTTP ${res.status}`);
      }

      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('Gemini returned empty text');

      const parsedJson = JSON.parse(extractJsonString(text));
      return options.schema.parse(parsedJson);
    } finally {
      clearTimeout(timer);
    }
  }
}

class GroqProvider implements LlmProvider {
  readonly name = 'groq' as const;
  private readonly state: ProviderState;

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    dailyBudget: number,
  ) {
    this.state = new ProviderState(dailyBudget);
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  canCall(): boolean {
    return this.isConfigured() && this.state.canCall();
  }

  async callJson<T>(options: LlmJsonCallOptions<T>): Promise<T> {
    this.state.recordAttempt();
    const timeoutMs = options.timeoutMs ?? 4000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: this.model,
          temperature: 0.2,
          max_tokens: options.maxOutputTokens ?? 512,
          messages: [
            { role: 'system', content: options.systemPrompt },
            { role: 'user', content: JSON.stringify(options.userPayload) },
          ],
        }),
      });

      if (res.status === 429 || res.status === 503) {
        const retryHeader = Number(res.headers.get('retry-after'));
        this.state.tripCircuit(
          Number.isFinite(retryHeader) && retryHeader > 0
            ? retryHeader
            : res.status === 429
              ? 300
              : 60,
        );
        throw new Error(`Groq HTTP ${res.status}`);
      }

      if (!res.ok) {
        throw new Error(`Groq HTTP ${res.status}`);
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json.choices?.[0]?.message?.content;
      if (!text) throw new Error('Groq returned empty text');

      const parsedJson = JSON.parse(extractJsonString(text));
      return options.schema.parse(parsedJson);
    } finally {
      clearTimeout(timer);
    }
  }
}

function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

@Injectable()
export class LlmRouterService {
  private readonly logger = new Logger(LlmRouterService.name);
  private readonly providers: LlmProvider[];

  constructor(@Inject(ENV_TOKEN) env: AppEnv) {
    this.providers = [
      new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL, env.GEMINI_DAILY_BUDGET),
      new GroqProvider(env.GROQ_API_KEY, env.GROQ_MODEL, env.GROQ_DAILY_BUDGET),
    ];
  }

  hasAvailableProvider(): boolean {
    return this.providers.some((p) => p.canCall());
  }

  async callJson<T>(options: LlmJsonCallOptions<T>): Promise<LlmJsonResult<T> | null> {
    for (const provider of this.providers) {
      if (!provider.canCall()) continue;
      try {
        const data = await provider.callJson(options);
        return { data, provider: provider.name };
      } catch (err) {
        this.logger.warn(
          `LLM provider ${provider.name} failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      }
    }
    return null;
  }
}

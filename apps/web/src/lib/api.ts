import type {
  ApiError,
  AskResponse,
  AuthResponse,
  BallsResponse,
  ChatMessage,
  CreatePredictionRequest,
  LeaderboardResponse,
  LoginRequest,
  MatchDetailResponse,
  MatchSummary,
  MeResponse,
  PredictionRecord,
  PushSubscribeRequest,
  SignupRequest,
  SimulateResponse,
} from '@krikbuzz/contracts';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly retryAfter?: number,
  ) {
    super(message);
  }
}

let tokenGetter: () => string | null = () => null;
export function setAuthTokenGetter(fn: () => string | null): void {
  tokenGetter = fn;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = tokenGetter();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`/api${path}`, { ...init, headers });
  if (!res.ok) {
    let code = 'HTTP_ERROR';
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as ApiError;
      if (errBody?.error) {
        code = errBody.error.code;
        message = errBody.error.message;
      }
    } catch {
      // ignore non-json error body
    }
    const retryAfterRaw = res.headers.get('Retry-After');
    const retryAfter = retryAfterRaw ? Number(retryAfterRaw) : undefined;
    throw new ApiClientError(res.status, code, message, retryAfter);
  }
  return (await res.json()) as T;
}

export const api = {
  health: () => apiFetch<{ status: string }>('/health'),
  signup: (dto: SignupRequest) =>
    apiFetch<AuthResponse>('/auth/signup', { method: 'POST', body: JSON.stringify(dto) }),
  login: (dto: LoginRequest) =>
    apiFetch<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(dto) }),
  me: () => apiFetch<MeResponse>('/auth/me'),

  listMatches: () => apiFetch<{ matches: MatchSummary[] }>('/matches'),
  getMatch: (id: string) => apiFetch<MatchDetailResponse>(`/matches/${encodeURIComponent(id)}`),
  getBalls: (id: string, since = 0) =>
    apiFetch<BallsResponse>(`/matches/${encodeURIComponent(id)}/balls?since=${since}`),

  predict: (matchId: string, dto: CreatePredictionRequest) =>
    apiFetch<{ prediction: PredictionRecord }>(
      `/matches/${encodeURIComponent(matchId)}/predictions`,
      { method: 'POST', body: JSON.stringify(dto) },
    ),
  myPredictions: (matchId: string) =>
    apiFetch<{ predictions: PredictionRecord[] }>(
      `/matches/${encodeURIComponent(matchId)}/predictions/me`,
    ),
  leaderboard: (matchId: string) =>
    apiFetch<LeaderboardResponse>(`/matches/${encodeURIComponent(matchId)}/leaderboard`),

  getChat: (matchId: string, before?: number) =>
    apiFetch<{ messages: ChatMessage[] }>(
      `/matches/${encodeURIComponent(matchId)}/chat${before ? `?before=${before}` : ''}`,
    ),
  sendChat: (matchId: string, text: string) =>
    apiFetch<{ message: ChatMessage }>(`/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  ask: (matchId: string, question: string) =>
    apiFetch<AskResponse>(`/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulate: (matchId: string, count = 1) =>
    apiFetch<SimulateResponse>(`/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: 'POST',
      body: JSON.stringify({ count }),
    }),

  getVapidPublicKey: () => apiFetch<{ publicKey: string | null }>('/push/vapid-public-key'),
  subscribePush: (sub: PushSubscribeRequest) =>
    apiFetch<{ subscribed: boolean }>('/push/subscribe', {
      method: 'POST',
      body: JSON.stringify(sub),
    }),
  unsubscribePush: (endpoint: string) =>
    apiFetch<{ unsubscribed: boolean }>('/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    }),
};

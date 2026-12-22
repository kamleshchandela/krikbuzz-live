import { create } from 'zustand';
import type { UserPublic } from '@krikbuzz/contracts';
import { setAuthTokenGetter } from '../lib/api.js';

interface AuthState {
  token: string | null;
  user: UserPublic | null;
  setAuth: (token: string, user: UserPublic) => void;
  clearAuth: () => void;
}

const STORAGE_KEY = 'krikbuzz_auth_v1';

function loadInitial(): { token: string | null; user: UserPublic | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, user: null };
    const parsed = JSON.parse(raw) as { token?: string; user?: UserPublic };
    if (parsed.token && parsed.user) {
      return { token: parsed.token, user: parsed.user };
    }
  } catch {
    // ignore storage errors
  }
  return { token: null, user: null };
}

const initial = loadInitial();

export const useAuthStore = create<AuthState>((set) => ({
  token: initial.token,
  user: initial.user,
  setAuth: (token, user) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user }));
    } catch {
      // ignore
    }
    set({ token, user });
  },
  clearAuth: () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    set({ token: null, user: null });
  },
}));

setAuthTokenGetter(() => useAuthStore.getState().token);

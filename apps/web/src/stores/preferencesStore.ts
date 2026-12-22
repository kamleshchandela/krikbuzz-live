import { create } from 'zustand';

interface PreferencesState {
  soundEnabled: boolean;
  videoPaused: boolean;
  toggleSound: () => void;
  toggleVideoPaused: () => void;
}

export const usePreferencesStore = create<PreferencesState>((set) => ({
  soundEnabled: false,
  videoPaused: false,
  toggleSound: () => set((s) => ({ soundEnabled: !s.soundEnabled })),
  toggleVideoPaused: () => set((s) => ({ videoPaused: !s.videoPaused })),
}));

export function shouldDisableBackgroundVideo(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
    return true;
  }
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  if (nav.connection?.saveData) return true;
  if (nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g') {
    return true;
  }
  return false;
}

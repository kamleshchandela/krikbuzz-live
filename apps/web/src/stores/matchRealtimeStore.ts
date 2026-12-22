import { create } from 'zustand';
import type {
  BallEvent,
  ChatMessage,
  InningsSummaryEvent,
  LeaderboardEntry,
  MatchDetailResponse,
  WindowSlot,
} from '@krikbuzz/contracts';

export type ConnectionStatus = 'live' | 'reconnecting' | 'offline';

interface MatchRealtimeState {
  matchId: string | null;
  detail: MatchDetailResponse | null;
  balls: BallEvent[];
  lastSeq: number;
  openWindow: WindowSlot | null;
  lockedWindow: WindowSlot | null;
  leaderboard: LeaderboardEntry[];
  chatMessages: ChatMessage[];
  summaries: InningsSummaryEvent[];
  onlineCount: number;
  connectionStatus: ConnectionStatus;
  wakingStadium: boolean;
  gapNotice: string | null;
  lastUpdatedAt: string | null;
  lastAnnouncement: { text: string; assertive: boolean; seq: number } | null;

  initMatch: (matchId: string, detail: MatchDetailResponse, initialBalls: BallEvent[]) => void;
  setConnectionStatus: (status: ConnectionStatus, waking?: boolean) => void;
  setGapNotice: (notice: string | null) => void;
  applySnapshot: (msg: {
    match: MatchDetailResponse['match'];
    score: MatchDetailResponse['score'];
    scorecard: MatchDetailResponse['scorecard'];
    latestSeq: number;
    openWindow: WindowSlot;
    lockedWindow: WindowSlot | null;
  }) => void;
  applyBall: (ball: BallEvent) => void;
  applyBallsBatch: (balls: BallEvent[]) => void;
  applyCommentary: (seq: number, text: string, source: 'gemini' | 'groq' | 'template') => void;
  applyWindow: (open: WindowSlot, locked: WindowSlot | null) => void;
  applyLeaderboard: (entries: LeaderboardEntry[]) => void;
  setInitialLeaderboard: (entries: LeaderboardEntry[]) => void;
  setInitialChat: (messages: ChatMessage[]) => void;
  appendChat: (message: ChatMessage) => void;
  prependChat: (messages: ChatMessage[]) => void;
  setOnlineCount: (online: number) => void;
  addSummary: (summary: InningsSummaryEvent) => void;
  reset: () => void;
}

function buildAnnouncement(ball: BallEvent): { text: string; assertive: boolean; seq: number } {
  if (ball.wicket) {
    return {
      text: `Wicket! ${ball.wicket.playerOutName} is out (${ball.wicket.kind}). Score ${ball.score.runs} for ${ball.score.wickets}.`,
      assertive: true,
      seq: ball.seq,
    };
  }
  const desc = ball.commentary ?? `${ball.runs.total} runs.`;
  return {
    text: `Over ${ball.over}.${ball.ballInOver}: ${desc} Score ${ball.score.runs} for ${ball.score.wickets}.`,
    assertive: false,
    seq: ball.seq,
  };
}

export const useMatchRealtimeStore = create<MatchRealtimeState>((set) => ({
  matchId: null,
  detail: null,
  balls: [],
  lastSeq: 0,
  openWindow: null,
  lockedWindow: null,
  leaderboard: [],
  chatMessages: [],
  summaries: [],
  onlineCount: 0,
  connectionStatus: 'reconnecting',
  wakingStadium: false,
  gapNotice: null,
  lastUpdatedAt: null,
  lastAnnouncement: null,

  initMatch: (matchId, detail, initialBalls) =>
    set(() => {
      const sorted = [...initialBalls].sort((a, b) => a.seq - b.seq);
      const maxSeq = sorted.length > 0 ? sorted[sorted.length - 1]!.seq : detail.match.lastSeq;
      return {
        matchId,
        detail,
        balls: sorted,
        lastSeq: maxSeq,
        openWindow: detail.openWindow,
        lockedWindow: detail.lockedWindow,
        lastUpdatedAt: new Date().toISOString(),
        wakingStadium: false,
      };
    }),

  setConnectionStatus: (connectionStatus, waking = false) =>
    set({ connectionStatus, wakingStadium: waking }),

  setGapNotice: (gapNotice) => set({ gapNotice }),

  applySnapshot: (msg) =>
    set((state) => ({
      detail: {
        match: msg.match,
        score: msg.score,
        scorecard: msg.scorecard,
        openWindow: msg.openWindow,
        lockedWindow: msg.lockedWindow,
      },
      openWindow: msg.openWindow,
      lockedWindow: msg.lockedWindow,
      lastSeq: state.lastSeq === 0 ? msg.latestSeq : state.lastSeq,
      lastUpdatedAt: new Date().toISOString(),
      wakingStadium: false,
    })),

  applyBall: (ball) =>
    set((state) => {
      if (ball.seq <= state.lastSeq) return state;
      const merged = [...state.balls, ball].slice(-500);
      const nextDetail = state.detail
        ? {
            ...state.detail,
            match: {
              ...state.detail.match,
              cycle: ball.cycle,
              innings: ball.innings,
              lastSeq: ball.seq,
              currentScore: {
                ...state.detail.match.currentScore,
                ...ball.score,
                strikerId: ball.batter.id,
                nonStrikerId: ball.nonStriker.id,
                bowlerId: ball.bowler.id,
              },
            },
            score: {
              ...state.detail.score,
              ...ball.score,
              strikerId: ball.batter.id,
              nonStrikerId: ball.nonStriker.id,
              bowlerId: ball.bowler.id,
            },
          }
        : null;

      return {
        balls: merged,
        lastSeq: ball.seq,
        detail: nextDetail,
        lastUpdatedAt: ball.emittedAt,
        lastAnnouncement: buildAnnouncement(ball),
      };
    }),

  applyBallsBatch: (incoming) =>
    set((state) => {
      const fresh = incoming
        .filter((b) => b.seq > state.lastSeq)
        .sort((a, b) => a.seq - b.seq);
      if (fresh.length === 0) return state;
      const merged = [...state.balls, ...fresh].slice(-500);
      const latest = fresh[fresh.length - 1]!;
      return {
        balls: merged,
        lastSeq: latest.seq,
        lastUpdatedAt: latest.emittedAt,
      };
    }),

  applyCommentary: (seq, text, source) =>
    set((state) => ({
      balls: state.balls.map((b) =>
        b.seq === seq ? { ...b, commentary: text, commentarySource: source } : b,
      ),
    })),

  applyWindow: (open, locked) =>
    set((state) => ({
      openWindow: open,
      lockedWindow: locked,
      detail: state.detail
        ? { ...state.detail, openWindow: open, lockedWindow: locked }
        : null,
    })),

  applyLeaderboard: (entries) => set({ leaderboard: entries }),
  setInitialLeaderboard: (entries) => set({ leaderboard: entries }),

  setInitialChat: (messages) => set({ chatMessages: messages }),
  appendChat: (message) =>
    set((state) => {
      if (state.chatMessages.some((m) => m.id === message.id)) return state;
      return { chatMessages: [...state.chatMessages, message].slice(-200) };
    }),
  prependChat: (older) =>
    set((state) => {
      const existingIds = new Set(state.chatMessages.map((m) => m.id));
      const uniqueOlder = older.filter((m) => !existingIds.has(m.id));
      return { chatMessages: [...uniqueOlder, ...state.chatMessages] };
    }),

  setOnlineCount: (onlineCount) => set({ onlineCount }),

  addSummary: (summary) =>
    set((state) => {
      if (state.summaries.some((s) => s.cycle === summary.cycle && s.innings === summary.innings)) {
        return state;
      }
      return { summaries: [summary, ...state.summaries].slice(0, 4) };
    }),

  reset: () =>
    set({
      matchId: null,
      detail: null,
      balls: [],
      lastSeq: 0,
      openWindow: null,
      lockedWindow: null,
      leaderboard: [],
      chatMessages: [],
      summaries: [],
      onlineCount: 0,
      connectionStatus: 'reconnecting',
      wakingStadium: false,
      gapNotice: null,
      lastUpdatedAt: null,
      lastAnnouncement: null,
    }),
}));

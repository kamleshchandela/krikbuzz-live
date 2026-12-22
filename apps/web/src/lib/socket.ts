import type { WsServerMessage } from '@krikbuzz/contracts';
import { api } from './api.js';
import { useMatchRealtimeStore } from '../stores/matchRealtimeStore.js';

export interface MatchSocketController {
  disconnect: () => void;
  reconnectNow: () => void;
}

export function connectMatchSocket(
  matchId: string,
  onOverScoredOrSummary?: () => void,
): MatchSocketController {
  let ws: WebSocket | null = null;
  let closedByCaller = false;
  let retryAttempt = 0;
  let reconnectTimer: number | null = null;
  let watchdogTimer: number | null = null;
  let isFetchingGap = false;

  const store = useMatchRealtimeStore;

  const clearTimers = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (watchdogTimer !== null) {
      window.clearInterval(watchdogTimer);
      watchdogTimer = null;
    }
  };

  let lastBallTimestamp = Date.now();

  const scheduleReconnect = (waking = false) => {
    if (closedByCaller) return;
    clearTimers();

    if (!navigator.onLine) {
      store.getState().setConnectionStatus('offline', false);
      return;
    }

    store.getState().setConnectionStatus('reconnecting', waking);
    const baseMs = Math.min(10_000, 500 * Math.pow(2, retryAttempt));
    const jitterMs = Math.floor(Math.random() * 400);
    retryAttempt += 1;

    reconnectTimer = window.setTimeout(() => {
      openSocket();
    }, baseMs + jitterMs);
  };

  const handleGapFill = async (expectedFromSeq: number) => {
    if (isFetchingGap) return;
    isFetchingGap = true;
    try {
      const res = await api.getBalls(matchId, expectedFromSeq);
      if (res.balls.length > 0) {
        store.getState().applyBallsBatch(res.balls);
      }
      // Refresh full detail so scorecard/window remain exact
      const freshDetail = await api.getMatch(matchId);
      store.getState().applySnapshot({
        match: freshDetail.match,
        score: freshDetail.score,
        scorecard: freshDetail.scorecard,
        latestSeq: freshDetail.match.lastSeq,
        openWindow: freshDetail.openWindow,
        lockedWindow: freshDetail.lockedWindow,
      });
    } catch {
      // Will retry on next reconnect
    } finally {
      isFetchingGap = false;
    }
  };

  const openSocket = () => {
    if (closedByCaller) return;
    if (!navigator.onLine) {
      store.getState().setConnectionStatus('offline', false);
      return;
    }

    const since = store.getState().lastSeq;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;

    try {
      ws = new WebSocket(url);
    } catch {
      scheduleReconnect(true);
      return;
    }

    ws.onopen = () => {
      retryAttempt = 0;
      lastBallTimestamp = Date.now();
      store.getState().setConnectionStatus('live', false);

      if (matchId === 'demo') {
        watchdogTimer = window.setInterval(() => {
          // If no ball arrives for 8s on the live demo, treat socket as dead and reconnect
          if (Date.now() - lastBallTimestamp > 8000 && document.visibilityState === 'visible') {
            ws?.close();
          }
        }, 2000);
      }
    };

    ws.onmessage = (event) => {
      let msg: WsServerMessage;
      try {
        msg = JSON.parse(event.data as string) as WsServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        if (ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
        return;
      }

      const st = store.getState();

      if (msg.type === 'snapshot') {
        const prevSeq = st.lastSeq;
        if (prevSeq > 0 && msg.latestSeq - prevSeq > 5000) {
          st.setGapNotice(
            'More than 5,000 balls were missed while offline. Refreshed live match snapshot.',
          );
          void api.getBalls(matchId, Math.max(0, msg.latestSeq - 100)).then((r) => {
            store.getState().applyBallsBatch(r.balls);
          });
        }
        st.applySnapshot(msg);
        return;
      }

      if (msg.type === 'ball') {
        lastBallTimestamp = Date.now();
        const currentLast = st.lastSeq;
        if (msg.seq <= currentLast) {
          return;
        }
        if (currentLast > 0 && msg.seq > currentLast + 1) {
          void handleGapFill(currentLast).then(() => {
            store.getState().applyBall(msg);
          });
          return;
        }
        st.applyBall(msg);
        // Refresh full scorecard when over ends or wicket falls so scorecard stays 100% synced
        if (msg.wicket || (msg.legal && Number(msg.score.overs.split('.')[1] ?? 0) === 0)) {
          onOverScoredOrSummary?.();
        }
        return;
      }

      if (msg.type === 'commentary') {
        st.applyCommentary(msg.seq, msg.text, msg.source);
        return;
      }

      if (msg.type === 'window') {
        st.applyWindow(msg.open, msg.locked);
        onOverScoredOrSummary?.();
        return;
      }

      if (msg.type === 'leaderboard') {
        st.applyLeaderboard(msg.entries);
        onOverScoredOrSummary?.();
        return;
      }

      if (msg.type === 'chat') {
        st.appendChat(msg.message);
        return;
      }

      if (msg.type === 'presence') {
        st.setOnlineCount(msg.online);
        return;
      }

      if (msg.type === 'summary') {
        st.addSummary(msg);
        onOverScoredOrSummary?.();
      }
    };

    ws.onerror = () => {
      // onclose will trigger reconnect
    };

    ws.onclose = () => {
      if (!closedByCaller) {
        scheduleReconnect(retryAttempt >= 1);
      }
    };
  };

  const handleOnline = () => {
    retryAttempt = 0;
    ws?.close();
    openSocket();
  };

  const handleOffline = () => {
    store.getState().setConnectionStatus('offline', false);
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        retryAttempt = 0;
        openSocket();
      } else {
        lastBallTimestamp = Date.now();
      }
    }
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  document.addEventListener('visibilitychange', handleVisibility);

  openSocket();

  return {
    disconnect: () => {
      closedByCaller = true;
      clearTimers();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      ws?.close();
    },
    reconnectNow: () => {
      retryAttempt = 0;
      ws?.close();
      openSocket();
    },
  };
}

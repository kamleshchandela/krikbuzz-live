import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ClipboardList,
  HelpCircle,
  MessageSquare,
  Target,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { connectMatchSocket } from '../lib/socket.js';
import { cn } from '../lib/utils.js';
import { useMatchRealtimeStore } from '../stores/matchRealtimeStore.js';
import { Button } from '../components/ui/Button.js';
import { Card, Skeleton } from '../components/ui/Card.js';
import { MatchCharts } from '../components/charts/MatchCharts.js';
import { AskPanel } from '../features/ask/AskPanel.js';
import { ChatPanel } from '../features/chat/ChatPanel.js';
import { BallFeed } from '../features/feed/BallFeed.js';
import { LeaderboardCard } from '../features/leaderboard/LeaderboardCard.js';
import { PredictCard } from '../features/predictions/PredictCard.js';
import { ScoreHeader } from '../features/scoreboard/ScoreHeader.js';
import { ScorecardPanel } from '../features/scorecard/ScorecardPanel.js';

type MobileTab = 'live' | 'scorecard' | 'predict' | 'chat' | 'ask';
type RightDesktopTab = 'predict' | 'chat' | 'ask';

export function MatchPage() {
  const { id = 'demo' } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [mobileTab, setMobileTab] = useState<MobileTab>('live');
  const [rightTab, setRightTab] = useState<RightDesktopTab>('predict');
  const lastSyncRef = useRef<number>(0);

  const { detail, balls, lastAnnouncement, lastSeq, initMatch, reset } =
    useMatchRealtimeStore();

  const matchQuery = useQuery({
    queryKey: ['match', id],
    queryFn: async () => {
      const [matchDetail, ballsRes] = await Promise.all([
        api.getMatch(id),
        api.getBalls(id, 0),
      ]);
      return { matchDetail, balls: ballsRes.balls.slice(-240) };
    },
    retry: 2,
  });

  useEffect(() => {
    reset();
  }, [id, reset]);

  useEffect(() => {
    if (matchQuery.data) {
      initMatch(id, matchQuery.data.matchDetail, matchQuery.data.balls);
    }
  }, [id, matchQuery.data, initMatch]);

  useEffect(() => {
    if (!detail || lastSeq === 0) return;
    const now = Date.now();
    if (now - lastSyncRef.current < 1500) return;
    lastSyncRef.current = now;
    void api
      .getMatch(id)
      .then((fresh) => {
        useMatchRealtimeStore.getState().applySnapshot({
          match: fresh.match,
          score: fresh.score,
          scorecard: fresh.scorecard,
          latestSeq: fresh.match.lastSeq,
          openWindow: fresh.openWindow,
          lockedWindow: fresh.lockedWindow,
        });
      })
      .catch(() => undefined);
  }, [id, lastSeq, Boolean(detail)]);

  useEffect(() => {
    if (!matchQuery.data) return;
    const controller = connectMatchSocket(id, () => {
      void api.getMatch(id).then((fresh) => {
        useMatchRealtimeStore.getState().applySnapshot({
          match: fresh.match,
          score: fresh.score,
          scorecard: fresh.scorecard,
          latestSeq: fresh.match.lastSeq,
          openWindow: fresh.openWindow,
          lockedWindow: fresh.lockedWindow,
        });
      });
      void queryClient.invalidateQueries({ queryKey: ['predictions', id] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard', id] });
    });
    return () => {
      controller.disconnect();
    };
  }, [id, Boolean(matchQuery.data), queryClient]);

  if (matchQuery.isLoading && !detail) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-44 w-full" />
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-96 lg:col-span-4" />
          <Skeleton className="h-96 lg:col-span-4" />
          <Skeleton className="h-96 lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (matchQuery.isError && !detail) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <Card className="py-10 text-center">
          <h1 className="text-[16px] font-bold">Waking up the stadium...</h1>
          <p className="mt-1 text-[14px] text-[var(--kb-muted)]">
            Could not load match &ldquo;{id}&rdquo;.
          </p>
          <Button className="mt-4" onClick={() => void matchQuery.refetch()}>
            Retry
          </Button>
        </Card>
      </div>
    );
  }

  if (!detail) return null;

  return (
    <div className="pb-[calc(env(safe-area-inset-bottom)+76px)] lg:pb-10">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {lastAnnouncement && !lastAnnouncement.assertive ? lastAnnouncement.text : ''}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {lastAnnouncement && lastAnnouncement.assertive ? lastAnnouncement.text : ''}
      </div>

      <ScoreHeader detail={detail} />

      <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
        {/* Desktop 3-column Broadcast Layout (1024px+) */}
        <div className="hidden lg:grid lg:grid-cols-12 lg:items-start lg:gap-4">
          <div className="space-y-4 lg:col-span-4">
            <ScorecardPanel detail={detail} balls={balls} />
            <MatchCharts detail={detail} balls={balls} />
          </div>

          <div className="lg:col-span-4">
            <BallFeed />
          </div>

          <div className="space-y-4 lg:col-span-4">
            <div
              role="tablist"
              aria-label="Interactive match tools"
              className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-1"
            >
              {(
                [
                  { key: 'predict', label: 'Predict' },
                  { key: 'chat', label: 'Chat' },
                  { key: 'ask', label: 'Ask' },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={rightTab === t.key}
                  onClick={() => setRightTab(t.key)}
                  className={cn(
                    'min-h-[40px] rounded text-[12px] font-bold transition-colors',
                    rightTab === t.key
                      ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-fg)]'
                      : 'text-[var(--kb-muted)] hover:bg-[var(--kb-surface-soft)] hover:text-[var(--kb-text)]',
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={rightTab}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
              >
                {rightTab === 'predict' && <PredictCard matchId={id} />}
                {rightTab === 'chat' && <ChatPanel matchId={id} />}
                {rightTab === 'ask' && <AskPanel matchId={id} />}
              </motion.div>
            </AnimatePresence>

            <LeaderboardCard matchId={id} />
          </div>
        </div>

        {/* Mobile / Tablet Single-Column Tabbed Layout (<1024px) */}
        <div className="lg:hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={mobileTab}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
            >
              {mobileTab === 'live' && <BallFeed />}
              {mobileTab === 'scorecard' && (
                <div className="space-y-4">
                  <ScorecardPanel detail={detail} balls={balls} />
                  <MatchCharts detail={detail} balls={balls} />
                  <LeaderboardCard matchId={id} />
                </div>
              )}
              {mobileTab === 'predict' && (
                <div className="space-y-4">
                  <PredictCard matchId={id} />
                  <LeaderboardCard matchId={id} />
                </div>
              )}
              {mobileTab === 'chat' && <ChatPanel matchId={id} />}
              {mobileTab === 'ask' && <AskPanel matchId={id} />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Match sections"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--kb-border)] bg-[var(--kb-surface)] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="grid grid-cols-5">
          {(
            [
              { key: 'live', label: 'Live', Icon: Activity },
              { key: 'scorecard', label: 'Scorecard', Icon: ClipboardList },
              { key: 'predict', label: 'Predict', Icon: Target },
              { key: 'chat', label: 'Chat', Icon: MessageSquare },
              { key: 'ask', label: 'Ask', Icon: HelpCircle },
            ] as const
          ).map(({ key, label, Icon }) => {
            const active = mobileTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMobileTab(key)}
                className={cn(
                  'flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--kb-accent)]',
                  active ? 'text-[var(--kb-accent)]' : 'text-[var(--kb-muted)]',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

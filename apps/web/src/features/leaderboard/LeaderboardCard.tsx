import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { api } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';
import { useAuthStore } from '../../stores/authStore.js';
import { useMatchRealtimeStore } from '../../stores/matchRealtimeStore.js';
import { Button } from '../../components/ui/Button.js';
import { Card, Skeleton } from '../../components/ui/Card.js';

export function LeaderboardCard({ matchId }: { matchId: string }) {
  const user = useAuthStore((s) => s.user);
  const wsEntries = useMatchRealtimeStore((s) => s.leaderboard);

  const query = useQuery({
    queryKey: ['leaderboard', matchId, user?.id],
    queryFn: () => api.leaderboard(matchId),
    staleTime: 10_000,
  });

  const entries = wsEntries.length > 0 ? wsEntries : (query.data?.entries ?? []);
  const myEntry = query.data?.myEntry ?? null;
  const userInTop = user ? entries.some((e) => e.userId === user.id) : false;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[var(--kb-boundary)]" aria-hidden="true" />
          <h2 className="text-[14px] font-bold tracking-tight">Leaderboard</h2>
        </div>
        <span className="text-[12px] font-medium text-[var(--kb-muted)]">Top 20</span>
      </div>

      {query.isLoading && entries.length === 0 ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : query.isError && entries.length === 0 ? (
        <div className="py-4 text-center text-[12px] text-[var(--kb-muted)]">
          <p>Could not load leaderboard.</p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={() => void query.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : entries.length === 0 ? (
        <p className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] py-5 text-center text-[12px] text-[var(--kb-muted)]">
          No predictions scored yet. Make a pick to claim #1.
        </p>
      ) : (
        <div className="divide-y divide-[var(--kb-border)]/70">
          {entries.map((entry) => {
            const isMe = user?.id === entry.userId;
            return (
              <motion.div
                layout
                key={entry.userId}
                transition={{ duration: 0.25 }}
                className={cn(
                  'flex items-center justify-between px-2 py-2.5 text-[12px] tabular-nums',
                  isMe && 'bg-[var(--kb-accent)]/10 font-semibold',
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="w-6 shrink-0 font-bold text-[var(--kb-muted)]">
                    #{entry.rank}
                  </span>
                  <span className="truncate text-[var(--kb-text)]">
                    {entry.name}
                    {isMe ? ' (You)' : ''}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="text-[11px] text-[var(--kb-muted)]">
                    {entry.correct}/{entry.total}
                  </span>
                  <span className="font-bold text-[var(--kb-accent)]">{entry.points} pts</span>
                </div>
              </motion.div>
            );
          })}

          {myEntry && !userInTop && (
            <div className="border-t-2 border-[var(--kb-border)] pt-2">
              <div className="flex items-center justify-between rounded bg-[var(--kb-accent)]/10 px-2.5 py-2 text-[12px] font-semibold tabular-nums">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 font-bold">#{myEntry.rank}</span>
                  <span>{myEntry.name} (You)</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] text-[var(--kb-muted)]">
                    {myEntry.correct}/{myEntry.total}
                  </span>
                  <span className="font-bold text-[var(--kb-accent)]">{myEntry.points} pts</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

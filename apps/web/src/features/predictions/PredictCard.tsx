import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Lock, Target } from 'lucide-react';
import type { PredictionBucket } from '@krikbuzz/contracts';
import { ApiClientError, api } from '../../lib/api.js';
import { useAuthStore } from '../../stores/authStore.js';
import { useMatchRealtimeStore } from '../../stores/matchRealtimeStore.js';
import { cn } from '../../lib/utils.js';
import { Button } from '../../components/ui/Button.js';
import { Badge, Card, Skeleton } from '../../components/ui/Card.js';

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: '0-5', label: '0–5 runs', hint: 'Tight over' },
  { value: '6-10', label: '6–10 runs', hint: 'Balanced' },
  { value: '11+', label: '11+ runs', hint: 'Big hitting' },
];

export function PredictCard({ matchId }: { matchId: string }) {
  const user = useAuthStore((s) => s.user);
  const { openWindow, lockedWindow, balls, detail } = useMatchRealtimeStore();
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const myQuery = useQuery({
    queryKey: ['predictions', matchId, user?.id],
    queryFn: () => api.myPredictions(matchId),
    enabled: Boolean(user),
  });

  const submitMutation = useMutation({
    mutationFn: (bucket: PredictionBucket) => {
      if (!openWindow) throw new Error('No open prediction window');
      return api.predict(matchId, {
        innings: openWindow.innings,
        over: openWindow.over,
        bucket,
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['predictions', matchId, user?.id] });
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Could not submit prediction. Please retry.');
      }
    },
  });

  // Compute exact countdown in legal balls until the open over starts & locks
  const latestBall = balls[balls.length - 1];
  let locksInBallsLabel = 'Locks on next over start';
  if (openWindow && detail) {
    const activeInn =
      detail.match.innings === 2 && detail.scorecard.innings2
        ? detail.scorecard.innings2
        : detail.scorecard.innings1;
    const remInCurrentOver = 6 - (activeInn.legalBalls % 6);
    if (activeInn.legalBalls % 6 === 0 && latestBall?.legal && latestBall.over < openWindow.over) {
      locksInBallsLabel = 'Locks on next ball';
    } else if (activeInn.legalBalls === 0 && openWindow.over === 1) {
      locksInBallsLabel = 'Locks in 1 ball';
    } else {
      const displayRem = remInCurrentOver === 6 ? 6 : remInCurrentOver;
      locksInBallsLabel = `Locks in ${displayRem} ball${displayRem === 1 ? '' : 's'}`;
    }
  }

  const currentPrediction = openWindow
    ? myQuery.data?.predictions.find(
        (p) =>
          p.cycle === openWindow.cycle &&
          p.innings === openWindow.innings &&
          p.over === openWindow.over,
      )
    : undefined;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
        <div>
          <div className="flex items-center gap-1.5">
            <Target className="h-4 w-4 text-[var(--kb-accent)]" aria-hidden="true" />
            <h2 className="text-[14px] font-bold tracking-tight">Predict Next Over</h2>
          </div>
          <p className="mt-0.5 text-[12px] text-[var(--kb-muted)]">
            Exact = +10 pts, adjacent = +3 pts
          </p>
        </div>

        <div className="flex flex-col items-end gap-1">
          {openWindow && (
            <Badge tone="live">
              Inn {openWindow.innings} • Ov {openWindow.over}
            </Badge>
          )}
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--kb-boundary)] tabular-nums">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {locksInBallsLabel}
          </span>
        </div>
      </div>

      {lockedWindow && (
        <div className="flex items-center gap-2 rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] px-3 py-2 text-[12px] text-[var(--kb-muted)]">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            In play (locked): Inn {lockedWindow.innings}, Over {lockedWindow.over}
          </span>
        </div>
      )}

      {!user ? (
        <div className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] p-4 text-center">
          <p className="text-[12px] text-[var(--kb-muted)]">
            Log in or create a free fan account to predict runs in the upcoming over.
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <Link to="/login">
              <Button size="sm">Log in</Button>
            </Link>
            <Link to="/signup">
              <Button size="sm" variant="secondary">
                Sign up
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {BUCKETS.map((b) => {
              const chosen = currentPrediction?.bucket === b.value;
              const disabled =
                Boolean(currentPrediction) || submitMutation.isPending || !openWindow;
              return (
                <button
                  key={b.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => submitMutation.mutate(b.value)}
                  className={cn(
                    'flex min-h-[60px] flex-col items-center justify-center rounded border px-2 py-2 text-center transition-colors focus-visible:outline-2 focus-visible:outline-[var(--kb-accent)]',
                    chosen
                      ? 'border-[var(--kb-accent)] bg-[var(--kb-accent)] text-[var(--kb-accent-fg)]'
                      : 'border-[var(--kb-border)] bg-[var(--kb-surface-soft)] text-[var(--kb-text)] hover:border-[var(--kb-accent)] disabled:opacity-55',
                  )}
                >
                  <span className="text-[14px] font-bold tabular-nums">{b.label}</span>
                  <span
                    className={cn(
                      'mt-0.5 text-[11px]',
                      chosen ? 'opacity-90' : 'text-[var(--kb-muted)]',
                    )}
                  >
                    {b.hint}
                  </span>
                </button>
              );
            })}
          </div>

          {currentPrediction && (
            <div className="flex items-center gap-2 rounded border border-[var(--kb-accent)]/40 bg-[var(--kb-accent)]/10 px-3 py-2 text-[12px] font-medium text-[var(--kb-accent)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Locked in <strong>{currentPrediction.bucket}</strong> for Inn{' '}
                {currentPrediction.innings}, Over {currentPrediction.over}.
              </span>
            </div>
          )}

          {errorMsg && (
            <p role="alert" className="text-[12px] font-medium text-[var(--kb-wicket)]">
              {errorMsg}
            </p>
          )}

          {myQuery.isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : myQuery.data && myQuery.data.predictions.length > 0 ? (
            <div className="border-t border-[var(--kb-border)] pt-3">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--kb-muted)]">
                Your Prediction History
              </div>
              <ul className="divide-y divide-[var(--kb-border)]/60">
                {myQuery.data.predictions.slice(0, 5).map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between py-2 text-[12px] tabular-nums"
                  >
                    <span>
                      Match #{p.cycle} • Inn {p.innings}, Ov {p.over}:{' '}
                      <strong className="text-[var(--kb-text)]">{p.bucket}</strong>
                    </span>
                    {p.status === 'open' && <Badge tone="muted">Pending</Badge>}
                    {p.status === 'void' && <Badge tone="muted">Void</Badge>}
                    {p.status === 'scored' && (
                      <Badge
                        tone={p.points === 10 ? 'live' : p.points === 3 ? 'boundary' : 'muted'}
                      >
                        +{p.points ?? 0} pts
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Play, ShieldAlert } from 'lucide-react';
import { ApiClientError, api } from '../lib/api.js';
import { useAuthStore } from '../stores/authStore.js';
import { Button } from '../components/ui/Button.js';
import { Card } from '../components/ui/Card.js';

export function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const [matchId, setMatchId] = useState<'practice' | 'demo'>('practice');
  const [count, setCount] = useState(1);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const simMutation = useMutation({
    mutationFn: () => api.simulate(matchId, count),
    onSuccess: (res) => {
      setErrorMsg(null);
      setStatusMsg(
        `Simulated ${res.balls.length} ball(s) on "${matchId}". Latest seq: ${res.latestSeq}.`,
      );
    },
    onError: (err) => {
      setStatusMsg(null);
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Simulation failed.',
      );
    },
  });

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto mt-10 max-w-md px-4">
        <Card className="p-6 text-center">
          <ShieldAlert className="mx-auto h-8 w-8 text-[var(--kb-wicket)]" aria-hidden="true" />
          <h1 className="mt-2 text-lg font-bold">Admin Access Required</h1>
          <p className="mt-1 text-sm text-[var(--kb-muted)]">
            Only seeded administrator accounts can trigger manual match simulation.
          </p>
          <div className="mt-4">
            <Link to="/login">
              <Button>Log in as Admin</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-8 max-w-lg px-4">
      <Card className="p-6">
        <h1 className="font-score text-3xl font-bold">Simulator Control</h1>
        <p className="mt-1 text-sm text-[var(--kb-muted)]">
          Advance the practice match (or inject deliveries into demo) for testing.
        </p>

        <div className="mt-5 flex flex-col gap-4">
          <div>
            <label htmlFor="sim-match" className="mb-1 block text-xs font-semibold">
              Match
            </label>
            <select
              id="sim-match"
              value={matchId}
              onChange={(e) => setMatchId(e.target.value as 'practice' | 'demo')}
              className="min-h-[44px] w-full rounded-xl border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 text-sm"
            >
              <option value="practice">practice (Admin-driven)</option>
              <option value="demo">demo (Live loop)</option>
            </select>
          </div>

          <div>
            <label htmlFor="sim-count" className="mb-1 block text-xs font-semibold">
              Deliveries (1–36)
            </label>
            <input
              id="sim-count"
              type="number"
              min={1}
              max={36}
              value={count}
              onChange={(e) => setCount(Math.min(36, Math.max(1, Number(e.target.value) || 1)))}
              className="min-h-[44px] w-full rounded-xl border border-[var(--kb-border)] bg-[var(--kb-bg)] px-3 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {[1, 6, 12, 36].map((preset) => (
              <Button
                key={preset}
                variant="secondary"
                size="sm"
                onClick={() => setCount(preset)}
              >
                {preset === 6 ? '1 Over (6)' : `${preset} balls`}
              </Button>
            ))}
          </div>

          <Button size="lg" disabled={simMutation.isPending} onClick={() => simMutation.mutate()}>
            <Play className="h-4 w-4" aria-hidden="true" />
            {simMutation.isPending ? 'Simulating...' : `Simulate ${count} ball(s)`}
          </Button>

          {statusMsg && (
            <p className="text-xs font-semibold text-[var(--kb-accent)]">{statusMsg}</p>
          )}
          {errorMsg && (
            <p role="alert" className="text-xs font-semibold text-[var(--kb-wicket)]">
              {errorMsg}
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}

import { useMemo, useState } from 'react';
import type { BallEvent, MatchDetailResponse } from '@krikbuzz/contracts';
import { Card } from '../ui/Card.js';
import { cn } from '../../lib/utils.js';

interface OverPoint {
  over: number;
  runs: number;
  wickets: number;
  cumulative: number;
}

function buildOverSeries(balls: BallEvent[], cycle: number, innings: 1 | 2): OverPoint[] {
  const innBalls = balls
    .filter((b) => b.cycle === cycle && b.innings === innings)
    .sort((a, b) => a.seq - b.seq);
  if (innBalls.length === 0) return [];

  const overMap = new Map<number, { runs: number; wickets: number }>();
  for (const b of innBalls) {
    const entry = overMap.get(b.over) ?? { runs: 0, wickets: 0 };
    entry.runs += b.runs.total;
    if (b.wicket) entry.wickets += 1;
    overMap.set(b.over, entry);
  }

  const overs = Array.from(overMap.keys()).sort((a, b) => a - b);
  let cumulative = 0;
  return overs.map((over) => {
    const item = overMap.get(over)!;
    cumulative += item.runs;
    return { over, runs: item.runs, wickets: item.wickets, cumulative };
  });
}

export function MatchCharts({
  detail,
  balls,
}: {
  detail: MatchDetailResponse;
  balls: BallEvent[];
}) {
  const cycle = detail.match.cycle;
  const inn1Series = useMemo(() => buildOverSeries(balls, cycle, 1), [balls, cycle]);
  const inn2Series = useMemo(() => buildOverSeries(balls, cycle, 2), [balls, cycle]);

  const [barInn, setBarInn] = useState<1 | 2>(inn2Series.length > 0 ? 2 : 1);
  const activeBars = barInn === 2 && inn2Series.length > 0 ? inn2Series : inn1Series;

  const maxOverRuns = Math.max(12, ...activeBars.map((p) => p.runs));
  const maxCumRuns = Math.max(
    40,
    ...inn1Series.map((p) => p.cumulative),
    ...inn2Series.map((p) => p.cumulative),
  );
  const maxOversCount = Math.max(
    6,
    inn1Series[inn1Series.length - 1]?.over ?? 0,
    inn2Series[inn2Series.length - 1]?.over ?? 0,
  );

  return (
    <Card className="flex flex-col gap-5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
        <div>
          <h2 className="text-[14px] font-bold tracking-tight text-[var(--kb-text)]">
            Match Progression
          </h2>
          <p className="text-[12px] text-[var(--kb-muted)]">
            Calculated from recorded deliveries in Match #{cycle}
          </p>
        </div>

        <div className="flex gap-1 rounded bg-[var(--kb-surface-alt)] p-0.5">
          <button
            type="button"
            onClick={() => setBarInn(1)}
            className={cn(
              'min-h-[36px] rounded px-2.5 text-[12px] font-semibold transition-colors',
              (barInn === 1 || inn2Series.length === 0)
                ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-fg)]'
                : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]',
            )}
          >
            1st Inn
          </button>
          <button
            type="button"
            disabled={inn2Series.length === 0}
            onClick={() => setBarInn(2)}
            className={cn(
              'min-h-[36px] rounded px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-40',
              barInn === 2 && inn2Series.length > 0
                ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-fg)]'
                : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]',
            )}
          >
            2nd Inn
          </button>
        </div>
      </div>

      {/* 1. Runs per over bar chart with wicket markers */}
      <div>
        <div className="mb-2 flex items-center justify-between text-[12px] text-[var(--kb-muted)]">
          <span className="font-semibold text-[var(--kb-text)]">Runs per Over</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[var(--kb-wicket)]" /> Wicket
          </span>
        </div>

        {activeBars.length === 0 ? (
          <p className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] py-6 text-center text-[12px] text-[var(--kb-muted)]">
            No overs recorded yet in this cycle.
          </p>
        ) : (
          <svg
            viewBox="0 0 400 135"
            role="img"
            aria-label="Runs per over bar chart with wicket markers"
            className="h-36 w-full overflow-visible"
          >
            {[0.25, 0.5, 0.75, 1].map((frac) => {
              const y = 110 - frac * 90;
              return (
                <line
                  key={frac}
                  x1="24"
                  x2="392"
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity="0.08"
                  strokeDasharray="2 3"
                />
              );
            })}
            <text x="2" y="24" fontSize="9" fill="currentColor" opacity="0.55">
              {maxOverRuns}
            </text>
            <text x="2" y="112" fontSize="9" fill="currentColor" opacity="0.55">
              0
            </text>

            {activeBars.map((pt, idx) => {
              const barSlot = 360 / Math.max(activeBars.length, 6);
              const barW = Math.max(6, Math.min(18, barSlot * 0.65));
              const x = 28 + idx * barSlot;
              const h = Math.max(2, (pt.runs / maxOverRuns) * 90);
              const y = 110 - h;
              return (
                <g key={pt.over}>
                  <title>{`Over ${pt.over}: ${pt.runs} runs, ${pt.wickets} wicket(s)`}</title>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx="2"
                    fill={pt.wickets > 0 ? 'var(--kb-wicket)' : 'var(--kb-accent)'}
                    fillOpacity={pt.wickets > 0 ? '0.88' : '0.85'}
                  />
                  {pt.wickets > 0 && (
                    <circle
                      cx={x + barW / 2}
                      cy={Math.max(8, y - 6)}
                      r="3.5"
                      fill="var(--kb-wicket)"
                    />
                  )}
                  {(activeBars.length <= 10 || pt.over % 2 === 1) && (
                    <text
                      x={x + barW / 2}
                      y="126"
                      textAnchor="middle"
                      fontSize="9"
                      fill="currentColor"
                      opacity="0.65"
                    >
                      {pt.over}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {/* 2. Cumulative runs comparison */}
      <div className="border-t border-[var(--kb-border)] pt-4">
        <div className="mb-2 flex items-center justify-between text-[12px] text-[var(--kb-muted)]">
          <span className="font-semibold text-[var(--kb-text)]">Cumulative Runs Comparison</span>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-[var(--kb-boundary)]" /> Inn 1
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-[var(--kb-accent)]" /> Inn 2
            </span>
          </div>
        </div>

        {inn1Series.length === 0 ? (
          <p className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] py-6 text-center text-[12px] text-[var(--kb-muted)]">
            Waiting for innings progression data.
          </p>
        ) : (
          <svg
            viewBox="0 0 400 135"
            role="img"
            aria-label="Cumulative runs comparison chart"
            className="h-36 w-full overflow-visible"
          >
            {[0.5, 1].map((frac) => {
              const y = 110 - frac * 90;
              return (
                <line
                  key={frac}
                  x1="28"
                  x2="392"
                  y1={y}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity="0.08"
                  strokeDasharray="2 3"
                />
              );
            })}
            <text x="2" y="24" fontSize="9" fill="currentColor" opacity="0.55">
              {maxCumRuns}
            </text>
            <text x="2" y="112" fontSize="9" fill="currentColor" opacity="0.55">
              0
            </text>

            {/* Inn 1 polyline */}
            <polyline
              fill="none"
              stroke="var(--kb-boundary)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={[
                `28,110`,
                ...inn1Series.map((pt) => {
                  const x = 28 + (pt.over / maxOversCount) * 360;
                  const y = 110 - (pt.cumulative / maxCumRuns) * 90;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                }),
              ].join(' ')}
            />

            {/* Inn 2 polyline */}
            {inn2Series.length > 0 && (
              <polyline
                fill="none"
                stroke="var(--kb-accent)"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={[
                  `28,110`,
                  ...inn2Series.map((pt) => {
                    const x = 28 + (pt.over / maxOversCount) * 360;
                    const y = 110 - (pt.cumulative / maxCumRuns) * 90;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  }),
                ].join(' ')}
              />
            )}

            <text x="28" y="126" fontSize="9" fill="currentColor" opacity="0.6">
              0
            </text>
            <text x="388" y="126" textAnchor="end" fontSize="9" fill="currentColor" opacity="0.6">
              Ov {maxOversCount}
            </text>
          </svg>
        )}
      </div>
    </Card>
  );
}

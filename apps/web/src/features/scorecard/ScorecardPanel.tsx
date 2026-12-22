import { useMemo, useState } from 'react';
import type { BallEvent, InningsScorecard, MatchDetailResponse } from '@krikbuzz/contracts';
import { Card } from '../../components/ui/Card.js';
import { cn } from '../../lib/utils.js';

interface PartnershipRow {
  wicketNo: number;
  runs: number;
  balls: number;
  pair: string;
}

function computePartnerships(balls: BallEvent[], cycle: number, innings: 1 | 2): PartnershipRow[] {
  const innBalls = balls
    .filter((b) => b.cycle === cycle && b.innings === innings)
    .sort((a, b) => a.seq - b.seq);
  if (innBalls.length === 0) return [];

  const result: PartnershipRow[] = [];
  let standRuns = 0;
  let standBalls = 0;
  let wicketIdx = 1;
  let battersSet = new Set<string>();

  for (const b of innBalls) {
    standRuns += b.runs.total;
    if (b.legal) standBalls += 1;
    battersSet.add(b.batter.name);
    battersSet.add(b.nonStriker.name);

    if (b.wicket) {
      result.push({
        wicketNo: wicketIdx,
        runs: standRuns,
        balls: standBalls,
        pair: Array.from(battersSet).slice(0, 2).join(' & '),
      });
      wicketIdx += 1;
      standRuns = 0;
      standBalls = 0;
      battersSet = new Set<string>();
    }
  }

  if (standRuns > 0 || standBalls > 0) {
    result.push({
      wicketNo: wicketIdx,
      runs: standRuns,
      balls: standBalls,
      pair: Array.from(battersSet).slice(0, 2).join(' & ') || 'Current stand',
    });
  }

  return result;
}

export function ScorecardPanel({
  detail,
  balls,
}: {
  detail: MatchDetailResponse;
  balls: BallEvent[];
}) {
  const { scorecard, match } = detail;
  const [selectedInn, setSelectedInn] = useState<1 | 2>(scorecard.innings2 ? 2 : 1);

  const active: InningsScorecard =
    selectedInn === 2 && scorecard.innings2 ? scorecard.innings2 : scorecard.innings1;

  const teamName =
    active.battingTeamId === match.teamA.id ? match.teamA.name : match.teamB.name;

  const partnerships = useMemo(
    () => computePartnerships(balls, match.cycle, active.innings),
    [balls, match.cycle, active.innings],
  );

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
        <div className="flex items-center gap-2">
          <img
            src={`/crests/${active.battingTeamId}.svg`}
            alt={teamName}
            width={22}
            height={22}
            className="h-5 w-5"
          />
          <h2 className="text-[14px] font-bold tracking-tight text-[var(--kb-text)]">
            Scorecard
          </h2>
        </div>

        <div className="flex gap-1 rounded bg-[var(--kb-surface-alt)] p-0.5">
          <button
            type="button"
            onClick={() => setSelectedInn(1)}
            className={cn(
              'min-h-[36px] rounded px-2.5 text-[12px] font-semibold transition-colors',
              active.innings === 1
                ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-fg)]'
                : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]',
            )}
          >
            1st ({scorecard.innings1.runs}/{scorecard.innings1.wickets})
          </button>
          <button
            type="button"
            disabled={!scorecard.innings2}
            onClick={() => setSelectedInn(2)}
            className={cn(
              'min-h-[36px] rounded px-2.5 text-[12px] font-semibold transition-colors disabled:opacity-40',
              active.innings === 2
                ? 'bg-[var(--kb-accent)] text-[var(--kb-accent-fg)]'
                : 'text-[var(--kb-muted)] hover:text-[var(--kb-text)]',
            )}
          >
            2nd{' '}
            {scorecard.innings2
              ? `(${scorecard.innings2.runs}/${scorecard.innings2.wickets})`
              : ''}
          </button>
        </div>
      </div>

      <div className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] px-3 py-2 text-[12px] font-medium text-[var(--kb-muted)] tabular-nums">
        <span className="font-semibold text-[var(--kb-text)]">{teamName}</span> — {active.runs}/
        {active.wickets} ({active.overs} ov, RR {active.runRate.toFixed(2)})
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[12px] tabular-nums">
          <thead>
            <tr className="border-b border-[var(--kb-border)] text-[11px] uppercase tracking-wider text-[var(--kb-muted)]">
              <th className="py-1.5 pr-2 font-semibold">Batter</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">R</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">B</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">4s</th>
              <th className="px-1.5 py-1.5 text-right font-semibold">6s</th>
              <th className="pl-1.5 py-1.5 text-right font-semibold">SR</th>
            </tr>
          </thead>
          <tbody>
            {active.batters.map((b) => (
              <tr key={b.playerId} className="border-b border-[var(--kb-border)]/60">
                <td className="py-2 pr-2">
                  <div className="flex items-center gap-2 font-semibold text-[var(--kb-text)]">
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--kb-surface-alt)] text-[10px] font-bold text-[var(--kb-muted)]">
                      #{b.battingOrder}
                    </span>
                    <span>
                      {b.name}
                      {!b.isOut && <span className="ml-0.5 text-[var(--kb-accent)]">*</span>}
                    </span>
                  </div>
                  <div className="pl-7 text-[11px] text-[var(--kb-muted)]">
                    {b.isOut ? b.dismissal : 'not out'}
                  </div>
                </td>
                <td className="px-1.5 py-2 text-right font-bold">{b.runs}</td>
                <td className="px-1.5 py-2 text-right text-[var(--kb-muted)]">{b.balls}</td>
                <td className="px-1.5 py-2 text-right text-[var(--kb-muted)]">{b.fours}</td>
                <td className="px-1.5 py-2 text-right text-[var(--kb-muted)]">{b.sixes}</td>
                <td className="pl-1.5 py-2 text-right text-[var(--kb-muted)]">
                  {b.strikeRate.toFixed(1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] px-3 py-2 text-[12px] text-[var(--kb-muted)] tabular-nums">
        Extras: <strong className="text-[var(--kb-text)]">{active.extras.total}</strong> (w{' '}
        {active.extras.wides}, nb {active.extras.noBalls}, b {active.extras.byes}, lb{' '}
        {active.extras.legByes})
      </div>

      {active.bowlers.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12px] tabular-nums">
            <thead>
              <tr className="border-b border-[var(--kb-border)] text-[11px] uppercase tracking-wider text-[var(--kb-muted)]">
                <th className="py-1.5 pr-2 font-semibold">Bowler</th>
                <th className="px-1.5 py-1.5 text-right font-semibold">O</th>
                <th className="px-1.5 py-1.5 text-right font-semibold">M</th>
                <th className="px-1.5 py-1.5 text-right font-semibold">R</th>
                <th className="px-1.5 py-1.5 text-right font-semibold">W</th>
                <th className="pl-1.5 py-1.5 text-right font-semibold">Econ</th>
              </tr>
            </thead>
            <tbody>
              {active.bowlers.map((bw) => (
                <tr key={bw.playerId} className="border-b border-[var(--kb-border)]/60">
                  <td className="py-2 pr-2 font-semibold text-[var(--kb-text)]">{bw.name}</td>
                  <td className="px-1.5 py-2 text-right">{bw.overs}</td>
                  <td className="px-1.5 py-2 text-right text-[var(--kb-muted)]">{bw.maidens}</td>
                  <td className="px-1.5 py-2 text-right">{bw.runsConceded}</td>
                  <td className="px-1.5 py-2 text-right font-bold text-[var(--kb-accent)]">
                    {bw.wickets}
                  </td>
                  <td className="pl-1.5 py-2 text-right text-[var(--kb-muted)]">
                    {bw.economy.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {active.fallOfWickets.length > 0 && (
        <div className="border-t border-[var(--kb-border)] pt-3 text-[12px] leading-relaxed text-[var(--kb-muted)]">
          <span className="font-semibold text-[var(--kb-text)]">Fall of wickets: </span>
          {active.fallOfWickets
            .map((f) => `${f.wicketNo}-${f.score} (${f.playerName}, ${f.overs})`)
            .join(', ')}
        </div>
      )}

      {partnerships.length > 0 && (
        <div className="border-t border-[var(--kb-border)] pt-3">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--kb-muted)]">
            Partnerships
          </div>
          <div className="divide-y divide-[var(--kb-border)]/60">
            {partnerships.map((p) => (
              <div
                key={p.wicketNo}
                className="flex items-center justify-between py-1.5 text-[12px] tabular-nums"
              >
                <span className="text-[var(--kb-text)]">
                  <span className="mr-1.5 text-[var(--kb-muted)]">#{p.wicketNo}</span>
                  {p.pair}
                </span>
                <span className="font-semibold text-[var(--kb-text)]">
                  {p.runs} <span className="font-normal text-[var(--kb-muted)]">({p.balls}b)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Radio, Trophy } from 'lucide-react';
import { api } from '../lib/api.js';
import { connectMatchSocket } from '../lib/socket.js';
import { useMatchRealtimeStore } from '../stores/matchRealtimeStore.js';
import { Badge, Card, Skeleton } from '../components/ui/Card.js';
import { Button } from '../components/ui/Button.js';
import { RollingNumber } from '../components/motion/RollingNumber.js';

export function HomePage() {
  const { detail, initMatch, reset } = useMatchRealtimeStore();

  const matchesQuery = useQuery({
    queryKey: ['matches'],
    queryFn: () => api.listMatches(),
    refetchInterval: 10_000,
  });

  const demoInitialQuery = useQuery({
    queryKey: ['match-home-demo'],
    queryFn: async () => {
      const [matchDetail, ballsRes, lb] = await Promise.all([
        api.getMatch('demo'),
        api.getBalls('demo', 0),
        api.leaderboard('demo'),
      ]);
      return { matchDetail, balls: ballsRes.balls.slice(-40), lb };
    },
  });

  useEffect(() => {
    reset();
  }, [reset]);

  useEffect(() => {
    if (demoInitialQuery.data) {
      initMatch(
        'demo',
        demoInitialQuery.data.matchDetail,
        demoInitialQuery.data.balls,
      );
      useMatchRealtimeStore
        .getState()
        .setInitialLeaderboard(demoInitialQuery.data.lb.entries);
    }
  }, [demoInitialQuery.data, initMatch]);

  // Connect live WebSocket on Home so the live match banner updates every ball in real time
  useEffect(() => {
    if (!demoInitialQuery.data) return;
    const ctrl = connectMatchSocket('demo');
    return () => ctrl.disconnect();
  }, [Boolean(demoInitialQuery.data)]);

  const practiceMatch = matchesQuery.data?.matches.find((m) => m.id === 'practice');
  const wsTop3 = useMatchRealtimeStore((s) => s.leaderboard).slice(0, 3);
  const top3 =
    wsTop3.length > 0 ? wsTop3 : (demoInitialQuery.data?.lb.entries ?? []).slice(0, 3);

  const liveMatch = detail?.match ?? matchesQuery.data?.matches.find((m) => m.id === 'demo');
  const liveScore = detail?.score ?? liveMatch?.currentScore;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Live Match Opens Directly — Broadcast Newspaper Layout */}
      <section aria-label="Live Match Banner">
        {demoInitialQuery.isLoading && !liveMatch ? (
          <Skeleton className="h-64 w-full" />
        ) : demoInitialQuery.isError && !liveMatch ? (
          <Card className="p-8 text-center">
            <p className="text-[14px] font-medium text-[var(--kb-boundary)]">
              Waking up the stadium... could not load live match.
            </p>
            <Button
              className="mt-3"
              variant="secondary"
              onClick={() => void demoInitialQuery.refetch()}
            >
              Retry
            </Button>
          </Card>
        ) : liveMatch && liveScore ? (
          <div className="relative overflow-hidden rounded-lg border border-[var(--kb-border)] bg-[#0A0F1C] text-[#EEF2FF]">
            <picture>
              <source
                srcSet="/media/stadium-floodlights-1200.avif 1200w, /media/stadium-floodlights-800.avif 800w"
                type="image/avif"
              />
              <source
                srcSet="/media/stadium-floodlights-1200.webp 1200w, /media/stadium-floodlights-800.webp 800w"
                type="image/webp"
              />
              <img
                src="/media/stadium-floodlights-1200.jpg"
                alt="Cricket stadium floodlight tower against dark sky"
                width={1200}
                height={675}
                className="absolute inset-0 h-full w-full object-cover opacity-30"
              />
            </picture>
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#0A0F1C]/95 via-[#0A0F1C]/85 to-[#0A0F1C]/65"
            />

            <div className="relative z-10 grid gap-6 p-5 sm:p-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-8">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="live">
                    <Radio className="h-3 w-3" aria-hidden="true" /> LIVE NOW
                  </Badge>
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    {liveMatch.innings === 1 ? '1st Innings' : '2nd Innings'} • Match #
                    {liveMatch.cycle}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={`/crests/${liveMatch.teamA.id}.svg`}
                      alt={`${liveMatch.teamA.name} crest`}
                      width={36}
                      height={36}
                      className="h-9 w-9 shrink-0"
                    />
                    <span className="text-[16px] font-bold sm:text-[20px]">
                      {liveMatch.teamA.name}
                    </span>
                  </div>
                  <span className="text-[12px] font-bold uppercase text-[#94A3B8]">vs</span>
                  <div className="flex items-center gap-2.5">
                    <img
                      src={`/crests/${liveMatch.teamB.id}.svg`}
                      alt={`${liveMatch.teamB.name} crest`}
                      width={36}
                      height={36}
                      className="h-9 w-9 shrink-0"
                    />
                    <span className="text-[16px] font-bold sm:text-[20px]">
                      {liveMatch.teamB.name}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-baseline gap-4">
                  <span className="rounded border border-white/20 bg-white/10 px-2.5 py-0.5 text-[12px] font-bold uppercase">
                    {liveScore.battingTeamId === liveMatch.teamA.id
                      ? liveMatch.teamA.shortName
                      : liveMatch.teamB.shortName}
                  </span>
                  <div className="font-score text-[48px] font-extrabold leading-none sm:text-[72px]">
                    <RollingNumber value={`${liveScore.runs}/${liveScore.wickets}`} />
                  </div>
                  <div className="font-score text-[24px] font-semibold text-[#94A3B8] sm:text-[28px]">
                    ({liveScore.overs} ov)
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-4 text-[14px] text-[#CBD5E1] tabular-nums">
                  <span>
                    CRR <strong className="text-white">{liveScore.runRate.toFixed(2)}</strong>
                  </span>
                  {liveScore.target !== null && (
                    <span>
                      Target <strong className="text-white">{liveScore.target}</strong>
                    </span>
                  )}
                  {liveScore.requiredRunRate !== null && (
                    <span className="text-[#FFB020]">
                      RRR <strong>{liveScore.requiredRunRate.toFixed(2)}</strong>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3 lg:col-span-4 lg:items-end">
                <Link to="/match/demo" className="w-full sm:w-auto">
                  <Button size="lg" className="w-full sm:w-auto">
                    Watch live <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <span className="text-[12px] text-[#94A3B8]">
                  Scoreboard updates live via WebSocket every delivery
                </span>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* Practice Match + Top 3 Leaderboard Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Practice Match Panel */}
        <section aria-label="Practice Match" className="lg:col-span-7">
          <Card className="flex h-full flex-col justify-between p-0 overflow-hidden">
            <div className="grid h-full sm:grid-cols-12">
              <div className="relative min-h-[160px] bg-[#0A0F1C] sm:col-span-5">
                <picture>
                  <source srcSet="/media/cricket-ground.avif" type="image/avif" />
                  <source srcSet="/media/cricket-ground.webp" type="image/webp" />
                  <img
                    src="/media/cricket-ground.jpg"
                    alt="Floodlit cricket stadium pitch and outfield"
                    loading="lazy"
                    width={800}
                    height={600}
                    className="h-full w-full object-cover opacity-85"
                  />
                </picture>
              </div>
              <div className="flex flex-col justify-between p-5 sm:col-span-7">
                {practiceMatch ? (
                  <>
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--kb-muted)]">
                          Practice Match
                        </span>
                        <Badge tone="neutral">Admin Driven</Badge>
                      </div>
                      <h2 className="mt-2 font-score text-[28px] font-bold leading-tight">
                        {practiceMatch.title}
                      </h2>
                      <div className="mt-2 flex items-center gap-3">
                        <img
                          src={`/crests/${practiceMatch.teamA.id}.svg`}
                          alt={practiceMatch.teamA.shortName}
                          width={24}
                          height={24}
                        />
                        <span className="font-score text-[28px] font-extrabold">
                          {practiceMatch.currentScore.runs}/{practiceMatch.currentScore.wickets}
                        </span>
                        <span className="text-[14px] text-[var(--kb-muted)] tabular-nums">
                          ({practiceMatch.currentScore.overs} ov)
                        </span>
                        <img
                          src={`/crests/${practiceMatch.teamB.id}.svg`}
                          alt={practiceMatch.teamB.shortName}
                          width={24}
                          height={24}
                        />
                      </div>
                    </div>
                    <div className="mt-4">
                      <Link to="/match/practice">
                        <Button variant="secondary" size="md">
                          Open Practice Ground
                        </Button>
                      </Link>
                    </div>
                  </>
                ) : (
                  <Skeleton className="h-32 w-full" />
                )}
              </div>
            </div>
          </Card>
        </section>

        {/* Top 3 Leaderboard */}
        <section aria-label="Top 3 Predictors" className="lg:col-span-5">
          <Card className="flex h-full flex-col justify-between p-5">
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[var(--kb-boundary)]" aria-hidden="true" />
                  <h2 className="text-[14px] font-bold uppercase tracking-wide">
                    Top 3 Predictors
                  </h2>
                </div>
                <Link
                  to="/match/demo"
                  className="text-[12px] font-semibold text-[var(--kb-accent)] hover:underline"
                >
                  Full board →
                </Link>
              </div>

              {top3.length === 0 ? (
                <p className="py-8 text-center text-[12px] text-[var(--kb-muted)]">
                  No scored predictions yet. Open the live match to predict the next over.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-[var(--kb-border)]">
                  {top3.map((entry) => (
                    <div
                      key={entry.userId}
                      className="flex items-center justify-between py-2.5 text-[14px] tabular-nums"
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 font-score text-[20px] font-bold text-[var(--kb-muted)]">
                          #{entry.rank}
                        </span>
                        <span className="font-semibold text-[var(--kb-text)]">{entry.name}</span>
                      </div>
                      <div className="flex items-center gap-3 text-[12px]">
                        <span className="text-[var(--kb-muted)]">
                          {entry.correct}/{entry.total} exact
                        </span>
                        <span className="font-bold text-[var(--kb-accent)]">
                          {entry.points} pts
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 border-t border-[var(--kb-border)] pt-3 text-[12px] text-[var(--kb-muted)]">
              Points update automatically at the end of every over across cycles.
            </div>
          </Card>
        </section>
      </div>
    </div>
  );
}

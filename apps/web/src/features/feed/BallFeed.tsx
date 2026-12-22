import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUp, Sparkles } from 'lucide-react';
import type { BallEvent } from '@krikbuzz/contracts';
import { useMatchRealtimeStore } from '../../stores/matchRealtimeStore.js';
import { cn, formatBallChipLabel } from '../../lib/utils.js';
import { Badge, Card } from '../../components/ui/Card.js';

interface OverGroup {
  key: string;
  cycle: number;
  innings: 1 | 2;
  over: number;
  totalRuns: number;
  wickets: number;
  bowlerName: string;
  balls: BallEvent[];
}

export function BallFeed() {
  const { balls, summaries, detail } = useMatchRealtimeStore();
  const activeCycle = detail?.match.cycle;
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrolledAway, setScrolledAway] = useState(false);
  const [unseenCount, setUnseenCount] = useState(0);
  const prevTopSeqRef = useRef<number>(0);

  const latestSeq = balls.length > 0 ? balls[balls.length - 1]!.seq : 0;

  useEffect(() => {
    if (latestSeq > prevTopSeqRef.current) {
      if (scrolledAway) {
        setUnseenCount((c) => c + 1);
      }
      prevTopSeqRef.current = latestSeq;
    }
  }, [latestSeq, scrolledAway]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const away = el.scrollTop > 100;
    setScrolledAway(away);
    if (!away) {
      setUnseenCount(0);
    }
  };

  const scrollToTop = () => {
    containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    setScrolledAway(false);
    setUnseenCount(0);
  };

  const overGroups = useMemo<OverGroup[]>(() => {
    const cycleBalls =
      activeCycle !== undefined ? balls.filter((b) => b.cycle === activeCycle) : balls;
    const sortedDesc = [...cycleBalls].sort((a, b) => b.seq - a.seq);
    const map = new Map<string, OverGroup>();
    for (const ball of sortedDesc) {
      const key = `${ball.cycle}-${ball.innings}-${ball.over}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          cycle: ball.cycle,
          innings: ball.innings,
          over: ball.over,
          totalRuns: 0,
          wickets: 0,
          bowlerName: ball.bowler.name,
          balls: [],
        };
        map.set(key, group);
      }
      group.balls.push(ball);
      group.totalRuns += ball.runs.total;
      if (ball.wicket) group.wickets += 1;
    }
    return Array.from(map.values());
  }, [balls]);

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
        <div>
          <h2 className="text-[14px] font-bold tracking-tight text-[var(--kb-text)]">
            Ball-by-Ball Feed
          </h2>
          <p className="text-[12px] text-[var(--kb-muted)]">Newest deliveries first</p>
        </div>

        {scrolledAway && unseenCount > 0 && (
          <button
            type="button"
            onClick={scrollToTop}
            className="inline-flex min-h-[36px] items-center gap-1 rounded bg-[var(--kb-accent)] px-3 py-1 text-[12px] font-bold text-[var(--kb-accent-fg)]"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            {unseenCount} new
          </button>
        )}
      </div>

      {summaries.map((sum) => (
        <div
          key={`sum-${sum.cycle}-${sum.innings}`}
          className="rounded border border-[var(--kb-accent)]/40 bg-[var(--kb-surface-soft)] p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12px] font-bold uppercase tracking-wider text-[var(--kb-accent)]">
              Innings {sum.innings} Summary
            </h3>
            <Badge tone="live">Highlights</Badge>
          </div>
          <p className="mt-1.5 text-[14px] leading-snug text-[var(--kb-text)]">{sum.text}</p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {sum.highlights.map((h) => (
              <div
                key={h.label}
                className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface)] p-2"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--kb-muted)]">
                  {h.label}
                </div>
                <div className="mt-0.5 text-[12px] font-semibold text-[var(--kb-text)]">
                  {h.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="kb-scroll flex flex-col gap-3 lg:max-h-[720px] lg:overflow-y-auto lg:pr-1"
      >
        {overGroups.length === 0 ? (
          <div className="overflow-hidden rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)]">
            <picture>
              <source srcSet="/media/cricket-ball-grass.avif" type="image/avif" />
              <source srcSet="/media/cricket-ball-grass.webp" type="image/webp" />
              <img
                src="/media/cricket-ball-grass.jpg"
                alt="Red leather cricket ball resting on grass"
                loading="lazy"
                width={640}
                height={427}
                className="h-36 w-full object-cover opacity-75"
              />
            </picture>
            <p className="py-4 text-center text-[12px] font-medium text-[var(--kb-muted)]">
              Match ready — waiting for the first delivery.
            </p>
          </div>
        ) : (
          overGroups.map((group) => (
            <div key={group.key} className="flex flex-col">
              <div className="flex items-center justify-between border-y border-[var(--kb-border)] bg-[var(--kb-surface-alt)] px-3 py-1.5 text-[12px]">
                <span className="font-bold text-[var(--kb-text)]">
                  Inn {group.innings} • Over {group.over}
                  <span className="ml-2 font-normal text-[var(--kb-muted)]">
                    ({group.bowlerName})
                  </span>
                </span>
                <span className="font-bold text-[var(--kb-text)] tabular-nums">
                  {group.totalRuns} run{group.totalRuns === 1 ? '' : 's'}
                  {group.wickets > 0 ? ` • ${group.wickets} wkt` : ''}
                </span>
              </div>

              <div className="divide-y divide-[var(--kb-border)]/70">
                {group.balls.map((ball, idx) => {
                  const chip = formatBallChipLabel(ball);
                  const isBoundary = ball.runs.batter === 4 || ball.runs.batter === 6;
                  const isWicket = ball.wicket !== null;
                  const isNewest = ball.seq === latestSeq && idx === 0;
                  const isAi =
                    ball.commentarySource === 'gemini' || ball.commentarySource === 'groq';

                  return (
                    <motion.article
                      key={ball.seq}
                      initial={isNewest ? { opacity: 0, y: -6 } : false}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2 }}
                      className={cn(
                        'px-2 py-3 transition-colors',
                        isBoundary && 'border-l-2 border-l-[var(--kb-boundary)] bg-[var(--kb-boundary)]/5',
                        isWicket && 'border-l-2 border-l-[var(--kb-wicket)] bg-[var(--kb-wicket)]/8',
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          aria-label={chip.aria}
                          className={cn(
                            'mt-0.5 inline-flex h-7 min-w-[32px] shrink-0 items-center justify-center rounded px-1.5 text-[12px] font-extrabold tabular-nums',
                            chip.tone === 'dot' &&
                              'bg-[var(--kb-surface-alt)] text-[var(--kb-muted)]',
                            chip.tone === 'run' &&
                              'bg-[var(--kb-surface-alt)] text-[var(--kb-text)]',
                            chip.tone === 'boundary' &&
                              'bg-[var(--kb-boundary)] text-[#0A0F1C]',
                            chip.tone === 'wicket' && 'bg-[var(--kb-wicket)] text-white',
                            chip.tone === 'extra' &&
                              'border border-[var(--kb-border)] bg-[var(--kb-surface)] text-[var(--kb-text)]',
                          )}
                        >
                          {chip.short}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                            <span className="font-semibold text-[var(--kb-text)] tabular-nums">
                              {ball.over - 1}.{ball.ballInOver}
                              <span className="mx-1.5 text-[var(--kb-muted)]">•</span>
                              <span className="font-medium text-[var(--kb-muted)]">
                                {ball.bowler.name} to {ball.batter.name}
                              </span>
                            </span>
                            {isAi && (
                              <span className="inline-flex items-center gap-1 rounded bg-[var(--kb-accent)]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--kb-accent)]">
                                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" /> AI
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[14px] leading-snug text-[var(--kb-text)]">
                            {ball.commentary ?? `${ball.runs.total} run(s)`}
                          </p>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}

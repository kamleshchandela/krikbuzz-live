import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  BellOff,
  Pause,
  Play,
  Radio,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { BallEvent, MatchDetailResponse } from '@krikbuzz/contracts';
import { api } from '../../lib/api.js';
import { cn, formatBallChipLabel, formatTimeAgo } from '../../lib/utils.js';
import { useAuthStore } from '../../stores/authStore.js';
import { useMatchRealtimeStore } from '../../stores/matchRealtimeStore.js';
import {
  shouldDisableBackgroundVideo,
  usePreferencesStore,
} from '../../stores/preferencesStore.js';
import { Badge } from '../../components/ui/Card.js';
import { BoundaryOverlay, WicketBanner } from '../../components/motion/MatchEffects.js';
import { RollingNumber } from '../../components/motion/RollingNumber.js';
import { playCricketCue } from '../../components/motion/sound.js';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function ScoreHeader({ detail }: { detail: MatchDetailResponse }) {
  const {
    balls,
    onlineCount,
    connectionStatus,
    wakingStadium,
    gapNotice,
    lastUpdatedAt,
    setGapNotice,
  } = useMatchRealtimeStore();
  const user = useAuthStore((s) => s.user);
  const { soundEnabled, toggleSound, videoPaused, toggleVideoPaused } = usePreferencesStore();
  const [pushActive, setPushActive] = useState(false);
  const [pushMsg, setPushMsg] = useState<string | null>(null);
  const [compactSticky, setCompactSticky] = useState(false);
  const [disableVideoByEnv] = useState(() => shouldDisableBackgroundVideo());

  const [boundaryFlash, setBoundaryFlash] = useState<{ runs: 4 | 6; key: number } | null>(null);
  const [wicketBanner, setWicketBanner] = useState<{
    name: string;
    kind: string;
    figures: string | null;
    key: number;
  } | null>(null);

  const lastSeenSeqRef = useRef<number>(0);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const { match, score, scorecard } = detail;
  const battingTeam = score.battingTeamId === match.teamA.id ? match.teamA : match.teamB;
  const bowlingTeam = score.bowlingTeamId === match.teamA.id ? match.teamA : match.teamB;

  const activeInnCard =
    match.innings === 2 && scorecard.innings2 ? scorecard.innings2 : scorecard.innings1;

  const strikerStats = activeInnCard.batters.find((b) => b.playerId === score.strikerId);
  const nonStrikerStats = activeInnCard.batters.find((b) => b.playerId === score.nonStrikerId);
  const bowlerStats = activeInnCard.bowlers.find((b) => b.playerId === score.bowlerId);

  const allPlayers = [...match.teamA.players, ...match.teamB.players];
  const strikerName =
    strikerStats?.name ?? allPlayers.find((p) => p.id === score.strikerId)?.name;
  const nonStrikerName =
    nonStrikerStats?.name ?? allPlayers.find((p) => p.id === score.nonStrikerId)?.name;
  const bowlerName =
    bowlerStats?.name ?? allPlayers.find((p) => p.id === score.bowlerId)?.name;

  const latestBall: BallEvent | undefined = balls[balls.length - 1];
  const activeOverBalls = latestBall
    ? balls.filter(
        (b) =>
          b.cycle === latestBall.cycle &&
          b.innings === latestBall.innings &&
          b.over === latestBall.over,
      )
    : [];
  const legalCountInOver = activeOverBalls.filter((b) => b.legal).length;
  const remainingSlots = Math.max(0, 6 - legalCountInOver);

  // Trigger boundary sweep (700ms) / wicket banner (900ms) / optional sound only on newly arrived live balls
  useEffect(() => {
    if (!latestBall) return;
    if (lastSeenSeqRef.current === 0) {
      lastSeenSeqRef.current = latestBall.seq;
      return;
    }
    if (latestBall.seq <= lastSeenSeqRef.current) return;
    lastSeenSeqRef.current = latestBall.seq;

    if (latestBall.wicket) {
      const outBatter = activeInnCard.batters.find(
        (b) => b.playerId === latestBall.wicket!.playerOutId,
      );
      setWicketBanner({
        name: latestBall.wicket.playerOutName,
        kind: latestBall.wicket.kind,
        figures: outBatter ? `${outBatter.runs} (${outBatter.balls})` : null,
        key: latestBall.seq,
      });
      if (soundEnabled) playCricketCue('wicket');
      const t = window.setTimeout(() => setWicketBanner(null), 950);
      return () => window.clearTimeout(t);
    }

    if (latestBall.runs.batter === 4 || latestBall.runs.batter === 6) {
      setBoundaryFlash({ runs: latestBall.runs.batter, key: latestBall.seq });
      if (soundEnabled) playCricketCue('boundary');
      const t = window.setTimeout(() => setBoundaryFlash(null), 750);
      return () => window.clearTimeout(t);
    }

    if (soundEnabled) playCricketCue('ball');
  }, [latestBall, activeInnCard.batters, soundEnabled]);

  // Collapse header into compact sticky bar on scroll
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry) setCompactSticky(!entry.isIntersecting);
      },
      { threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Control video play/pause
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (videoPaused) {
      v.pause();
    } else {
      void v.play().catch(() => undefined);
    }
  }, [videoPaused]);

  const handleTogglePush = async () => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushMsg('Push notifications unsupported');
      return;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await api.unsubscribePush(existing.endpoint);
        await existing.unsubscribe();
        setPushActive(false);
        setPushMsg('Wicket alerts off');
        return;
      }
      const { publicKey } = await api.getVapidPublicKey();
      if (!publicKey) {
        setPushMsg('Push keys not configured');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setPushMsg('Permission denied');
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
      });
      const json = sub.toJSON();
      if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
        await api.subscribePush({
          endpoint: json.endpoint,
          keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
        });
        setPushActive(true);
        setPushMsg('Wicket alerts on');
      }
    } catch {
      setPushMsg('Could not toggle push alerts');
    }
  };

  return (
    <>
      {/* Compact Sticky Bar on Scroll */}
      {compactSticky && (
        <div
          role="region"
          aria-label="Compact Live Score"
          className="fixed inset-x-0 top-0 z-40 border-b border-[var(--kb-border)] bg-[var(--kb-surface)] px-4 py-2 shadow-sm"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img
                src={`/crests/${battingTeam.id}.svg`}
                alt={battingTeam.shortName}
                width={22}
                height={22}
                className="h-5 w-5"
              />
              <span className="text-[12px] font-bold uppercase text-[var(--kb-muted)]">
                {battingTeam.shortName}
              </span>
              <span className="font-score text-[24px] font-extrabold leading-none">
                {score.runs}/{score.wickets}
              </span>
              <span className="text-[12px] font-semibold text-[var(--kb-muted)] tabular-nums">
                ({score.overs} ov)
              </span>
            </div>

            <div className="flex items-center gap-3 text-[12px] tabular-nums">
              <span className="hidden sm:inline text-[var(--kb-muted)]">
                CRR <strong className="text-[var(--kb-text)]">{score.runRate.toFixed(2)}</strong>
              </span>
              {score.target !== null && (
                <span className="hidden sm:inline text-[var(--kb-boundary)] font-semibold">
                  Target {score.target}
                </span>
              )}
              <Badge tone={connectionStatus === 'live' ? 'live' : 'boundary'}>
                {connectionStatus === 'live' ? 'Live' : connectionStatus}
              </Badge>
            </div>
          </div>
        </div>
      )}

      {/* Full Broadcast Scoreboard Header */}
      <section aria-label="Live Scoreboard" className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
        <div className="relative overflow-hidden rounded-lg border border-[var(--kb-border)] bg-[#0A0F1C] text-[#EEF2FF]">
          {/* Background stadium loop or poster only on reduced-motion / save-data / 2g */}
          {disableVideoByEnv ? (
            <picture>
              <source srcSet="/media/hero-stadium-poster.avif" type="image/avif" />
              <source srcSet="/media/hero-stadium-poster.webp" type="image/webp" />
              <img
                src="/media/hero-stadium-poster.jpg"
                alt=""
                aria-hidden="true"
                width={960}
                height={540}
                className="absolute inset-0 h-full w-full object-cover opacity-30"
              />
            </picture>
          ) : (
            <video
              ref={videoRef}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              poster="/media/hero-stadium-poster.webp"
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover opacity-30"
            >
              <source src="/media/hero-stadium.webm" type="video/webm" />
              <source src="/media/hero-stadium.mp4" type="video/mp4" />
            </video>
          )}

          {/* Scrim for WCAG AA text contrast */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#0A0F1C]/85 via-[#0A0F1C]/88 to-[#0A0F1C]/95"
          />

          {/* Boundary & Wicket Motion Overlays */}
          <BoundaryOverlay
            runs={boundaryFlash?.runs ?? null}
            eventKey={boundaryFlash?.key ?? 0}
          />
          <WicketBanner
            playerName={wicketBanner?.name ?? null}
            kind={wicketBanner?.kind ?? null}
            figures={wicketBanner?.figures ?? null}
            eventKey={wicketBanner?.key ?? 0}
          />

          <div className="relative z-10 p-4 sm:p-6">
            {wakingStadium && (
              <div
                role="status"
                className="mb-3 rounded border border-[#FFB020]/40 bg-[#FFB020]/15 px-3 py-1.5 text-[12px] font-semibold text-[#FFB020]"
              >
                Waking up the stadium... reconnecting to live feed.
              </div>
            )}

            {connectionStatus === 'offline' && (
              <div
                role="status"
                className="mb-3 rounded border border-[#FF4D5E]/40 bg-[#FF4D5E]/15 px-3 py-1.5 text-[12px] font-semibold text-[#FF4D5E]"
              >
                Offline — cached scorecard
                {lastUpdatedAt ? ` as of ${formatTimeAgo(lastUpdatedAt)}` : ''}.
              </div>
            )}

            {gapNotice && (
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded border border-white/15 bg-white/10 px-3 py-1.5 text-[12px]">
                <span>{gapNotice}</span>
                <button
                  type="button"
                  onClick={() => setGapNotice(null)}
                  className="font-semibold text-[#B6F23A] underline"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Top Info & Controls Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <img
                  src={`/crests/${match.teamA.id}.svg`}
                  alt={`${match.teamA.name} crest`}
                  width={28}
                  height={28}
                  className="h-7 w-7"
                />
                <span className="text-[14px] font-bold">{match.teamA.shortName}</span>
                <span className="text-[12px] text-[#94A3B8]">vs</span>
                <img
                  src={`/crests/${match.teamB.id}.svg`}
                  alt={`${match.teamB.name} crest`}
                  width={28}
                  height={28}
                  className="h-7 w-7"
                />
                <span className="text-[14px] font-bold">{match.teamB.shortName}</span>
                <span className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[12px] font-semibold text-[#CBD5E1]">
                  {match.innings === 1 ? '1st Innings' : '2nd Innings'} • Match #{match.cycle}
                </span>
                {score.freeHit && <Badge tone="boundary">FREE HIT</Badge>}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2.5 py-1 text-[12px] font-medium text-[#CBD5E1] tabular-nums"
                  title="Fans currently watching"
                >
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {onlineCount} online
                </span>

                <Badge
                  tone={
                    connectionStatus === 'live'
                      ? 'live'
                      : connectionStatus === 'reconnecting'
                        ? 'boundary'
                        : 'wicket'
                  }
                >
                  {connectionStatus === 'live' && (
                    <>
                      <Radio className="h-3 w-3" aria-hidden="true" /> Live
                    </>
                  )}
                  {connectionStatus === 'reconnecting' && (
                    <>
                      <Wifi className="h-3 w-3" aria-hidden="true" /> Reconnecting
                    </>
                  )}
                  {connectionStatus === 'offline' && (
                    <>
                      <WifiOff className="h-3 w-3" aria-hidden="true" /> Offline
                    </>
                  )}
                </Badge>

                {!disableVideoByEnv && (
                  <button
                    type="button"
                    onClick={toggleVideoPaused}
                    aria-label={videoPaused ? 'Play stadium background video' : 'Pause stadium background video'}
                    title={videoPaused ? 'Play background video' : 'Pause background video'}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-white/15 bg-white/5 text-[#CBD5E1] hover:border-[#B6F23A]"
                  >
                    {videoPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
                  title={soundEnabled ? 'Sound ON' : 'Sound OFF'}
                  className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-white/15 bg-white/5 text-[#CBD5E1] hover:border-[#B6F23A]"
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5 text-[#B6F23A]" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={handleTogglePush}
                    aria-label={pushActive ? 'Disable wicket push alerts' : 'Enable wicket push alerts'}
                    title={pushMsg ?? 'Wicket push alerts'}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded border border-white/15 bg-white/5 text-[#CBD5E1] hover:border-[#B6F23A]"
                  >
                    {pushActive ? (
                      <Bell className="h-3.5 w-3.5 text-[#B6F23A]" />
                    ) : (
                      <BellOff className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Score Display Row (72px desktop / 40px mobile) */}
            <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="rounded bg-[#B6F23A]/15 px-2.5 py-0.5 text-[12px] font-extrabold uppercase tracking-wider text-[#B6F23A]">
                  {battingTeam.shortName}
                </span>

                <div className="font-score text-[40px] font-extrabold leading-none tracking-tight sm:text-[72px]">
                  <RollingNumber value={`${score.runs}/${score.wickets}`} />
                </div>

                <div className="font-score text-[20px] font-semibold text-[#94A3B8] sm:text-[28px]">
                  ({score.overs} ov)
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[12px] tabular-nums">
                <div className="rounded border border-white/10 bg-white/5 px-3 py-1.5">
                  <span className="text-[#94A3B8]">CRR </span>
                  <strong className="text-[14px] text-white">{score.runRate.toFixed(2)}</strong>
                </div>

                {score.target !== null && (
                  <>
                    <div className="rounded border border-white/10 bg-white/5 px-3 py-1.5">
                      <span className="text-[#94A3B8]">Target </span>
                      <strong className="text-[14px] text-white">{score.target}</strong>
                    </div>
                    {score.requiredRunRate !== null && (
                      <div className="rounded border border-[#FFB020]/35 bg-[#FFB020]/15 px-3 py-1.5 text-[#FFB020]">
                        <span>Need </span>
                        <strong className="text-[14px]">
                          {Math.max(0, score.target - score.runs)} off{' '}
                          {Math.max(0, 120 - activeInnCard.legalBalls)}b (RRR{' '}
                          {score.requiredRunRate.toFixed(2)})
                        </strong>
                      </div>
                    )}
                  </>
                )}

                <span className="px-1 text-[#94A3B8]">vs {bowlingTeam.name}</span>
              </div>
            </div>

            {score.resultText && (
              <div className="mt-3 rounded border border-[#B6F23A]/40 bg-[#B6F23A]/15 px-3 py-2 text-[14px] font-bold text-[#B6F23A]">
                {score.resultText}
              </div>
            )}

            {/* Live Crease & This Over Strip */}
            <div className="mt-4 grid gap-3 border-t border-white/10 pt-3 lg:grid-cols-12 lg:items-center">
              <div className="flex flex-wrap items-center gap-2 text-[12px] lg:col-span-7">
                {strikerName && (
                  <div className="inline-flex items-center gap-2 rounded border border-white/10 bg-white/5 px-2.5 py-1.5 tabular-nums">
                    <span className="h-2 w-2 rounded-full bg-[#B6F23A]" aria-hidden="true" />
                    <span className="font-semibold text-white">{strikerName}*</span>
                    {strikerStats && (
                      <span className="text-[#94A3B8]">
                        <strong className="text-white">{strikerStats.runs}</strong> (
                        {strikerStats.balls})
                      </span>
                    )}
                  </div>
                )}

                {nonStrikerName && (
                  <div className="inline-flex items-center gap-2 rounded border border-white/10 bg-white/5 px-2.5 py-1.5 tabular-nums">
                    <span className="font-medium text-white">{nonStrikerName}</span>
                    {nonStrikerStats && (
                      <span className="text-[#94A3B8]">
                        <strong className="text-white">{nonStrikerStats.runs}</strong> (
                        {nonStrikerStats.balls})
                      </span>
                    )}
                  </div>
                )}

                {bowlerName && (
                  <div className="inline-flex items-center gap-2 rounded border border-white/10 bg-white/5 px-2.5 py-1.5 tabular-nums">
                    <span className="font-bold uppercase text-[#94A3B8]">Bowl</span>
                    <span className="font-semibold text-white">{bowlerName}</span>
                    {bowlerStats && (
                      <span className="text-[#94A3B8]">
                        {bowlerStats.wickets}-{bowlerStats.runsConceded} ({bowlerStats.overs})
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div
                aria-label="This over balls"
                className="flex flex-wrap items-center gap-1 lg:col-span-5 lg:justify-end"
              >
                <span className="mr-1 text-[12px] font-semibold text-[#94A3B8]">
                  {latestBall ? `Over ${latestBall.over}` : 'Over 1'}:
                </span>
                {activeOverBalls.map((b) => {
                  const chip = formatBallChipLabel(b);
                  return (
                    <motion.span
                      key={b.seq}
                      initial={{ x: 10, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ duration: 0.2 }}
                      aria-label={chip.aria}
                      className={cn(
                        'inline-flex h-7 min-w-[28px] items-center justify-center rounded px-1.5 text-[12px] font-bold tabular-nums',
                        chip.tone === 'dot' && 'bg-white/10 text-[#94A3B8]',
                        chip.tone === 'run' && 'bg-white/15 text-white',
                        chip.tone === 'boundary' && 'bg-[#FFB020] text-[#0A0F1C]',
                        chip.tone === 'wicket' && 'bg-[#FF4D5E] text-white',
                        chip.tone === 'extra' &&
                          'border border-white/20 bg-white/5 text-white',
                      )}
                    >
                      {chip.short}
                    </motion.span>
                  );
                })}
                {Array.from({ length: remainingSlots }).map((_, idx) => (
                  <span
                    key={`empty-${idx}`}
                    aria-hidden="true"
                    className="inline-flex h-7 w-7 rounded border border-dashed border-white/20"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div ref={sentinelRef} className="h-px w-full" aria-hidden="true" />
    </>
  );
}

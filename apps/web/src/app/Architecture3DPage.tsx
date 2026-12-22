import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Box,
  Cpu,
  Database,
  Layers,
  MonitorSmartphone,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '../components/ui/Button.js';
import { Badge, Card } from '../components/ui/Card.js';
import { cn } from '../lib/utils.js';

interface ArchLayer {
  id: string;
  order: number;
  tag: string;
  shortName: string;
  title: string;
  subtitle: string;
  accentColor: string;
  badgeText: string;
  summary: string;
  files: string[];
  details: string[];
  icon: typeof MonitorSmartphone;
}

const LAYERS: ArchLayer[] = [
  {
    id: 'client',
    order: 1,
    tag: 'LAYER 1 · CLIENT EDGE',
    shortName: 'Client PWA',
    title: 'React 19 + Vite PWA',
    subtitle: 'Scoreboard · Ball Feed · SVG Charts · Predict · Chat · Ask',
    accentColor: '#B6F23A',
    badgeText: '360px–1440px',
    summary:
      'Mobile-first Broadcast SPA. Tracks monotonic lastSeq, detects gaps (seq > lastSeq + 1) via REST before applying newer events, and reconnects with jittered exponential backoff.',
    files: [
      'apps/web/src/lib/socket.ts',
      'apps/web/src/stores/matchRealtimeStore.ts',
      'apps/web/public/sw.js',
    ],
    details: [
      'Ignores duplicate frames where seq <= lastSeq',
      'Triggers /api/matches/:id/balls?since=lastSeq on gap detection',
      'Service worker caches shell + /api/matches* for offline scorecard',
    ],
    icon: MonitorSmartphone,
  },
  {
    id: 'gateway',
    order: 2,
    tag: 'LAYER 2 · REALTIME GATEWAY',
    shortName: 'WS Gateway',
    title: 'NestJS + Fastify + Raw ws',
    subtitle: 'AuthGuard · Rate Limits · BUFFERING -> Replay -> LIVE',
    accentColor: '#38BDF8',
    badgeText: '7ms p95 / 50 clients',
    summary:
      'Single 512 MB Node.js 24 process serving REST + WSS + static SPA. New sockets enter BUFFERING, receive RAM snapshot + since replay, flush buffered live balls, then transition to LIVE.',
    files: [
      'apps/api/src/main.ts',
      'apps/api/src/modules/realtime/ws-hub.service.ts',
      'apps/api/src/common/auth.guard.ts',
    ],
    details: [
      'Serializes each room message ONCE per broadcast (max 1 MB buffer)',
      'Sliding rate limits: 5/10s Chat (429), 10/min Ask, configurable IP auth',
      'Role checks enforced server-side (fan vs admin)',
    ],
    icon: Radio,
  },
  {
    id: 'domain',
    order: 3,
    tag: 'LAYER 3 · PURE ENGINE & BUS',
    shortName: 'Engine & Bus',
    title: 'cricket-engine + EventBus',
    subtitle: 'Deterministic T20 Rules · 2.5s Timer · Memory / Redis Bus',
    accentColor: '#FFB020',
    badgeText: '0 I/O · Seeded RNG',
    summary:
      'Pure TypeScript rules engine with zero clock/network calls computes every delivery. EventBus routes persisted events through MemoryEventBus or Redis Pub/Sub when REDIS_URL is set.',
    files: [
      'packages/cricket-engine/src/engine.ts',
      'packages/contracts/src/features.ts',
      'apps/api/src/modules/simulator/simulator.service.ts',
    ],
    details: [
      'Self-correcting 2500ms timer avoids interval drift or overlapping ticks',
      'Redis NX/PX lease coordinates leader election across instances',
      'Shared Zod contracts prevent API/web schema divergence',
    ],
    icon: Cpu,
  },
  {
    id: 'storage',
    order: 4,
    tag: 'LAYER 4 · ACID DB & RAM RING',
    shortName: 'Postgres & Ring',
    title: 'Postgres TX + 500-Ball Ring',
    subtitle: 'FOR UPDATE / FOR SHARE · seq++ · Zero-Egress Reads',
    accentColor: '#A78BFA',
    badgeText: 'Persist First',
    summary:
      'Single transaction acquires FOR UPDATE lock, increments monotonic seq, writes balls + matches.state, scores open predictions (10/3/0), commits, then updates the 500-ball RAM ring.',
    files: [
      'apps/api/src/database/schema/index.ts',
      'apps/api/src/modules/matches/matches.snapshot.ts',
      'apps/api/src/modules/predictions/predictions.service.ts',
    ],
    details: [
      'Prediction inserts hold FOR SHARE -> zero race at over-start lock boundary',
      'Row Level Security enabled across all 9 Postgres tables',
      'Hourly retention keeps newest 4,000 balls & 500 chat messages',
    ],
    icon: Database,
  },
  {
    id: 'ai',
    order: 5,
    tag: 'LAYER 5 · BOUNDED AI & PUSH',
    shortName: 'AI & Push',
    title: 'Gemini -> Groq -> Templates',
    subtitle: 'Daily Caps · commentary_cache · Grounded Ask · VAPID',
    accentColor: '#FF4D5E',
    badgeText: '0 Invented Stats',
    summary:
      'Runs asynchronously in background queues so AI latency never delays the ball feed. Commentary caches forever by SHA-256 facts hash; Ask constrains LLMs to intent enums only.',
    files: [
      'apps/api/src/modules/ai/providers/llm-provider.ts',
      'apps/api/src/modules/ai/commentary/commentary.service.ts',
      'apps/api/src/modules/ask/ask.parser.ts',
    ],
    details: [
      'Daily caps (GEMINI_DAILY_BUDGET=300, GROQ_DAILY_BUDGET=80) + 429 circuit break',
      'Commentary validator rejects unlisted digits or squad surnames',
      'Wicket VAPID push alerts throttled to max 1 per 5 minutes',
    ],
    icon: Sparkles,
  },
];

interface PipelineStep {
  step: number;
  title: string;
  activeLayers: string[];
  description: string;
}

const PIPELINE_STEPS: PipelineStep[] = [
  {
    step: 1,
    title: 'Deterministic Delivery Computed',
    activeLayers: ['domain'],
    description:
      'Simulator picks the next delivery from SIM_SEED scripts and advances pure cricket-engine state without mutating I/O.',
  },
  {
    step: 2,
    title: 'Single Postgres TX Locks & Commits',
    activeLayers: ['domain', 'storage'],
    description:
      'Acquires FOR UPDATE on matches row, assigns seq = last_seq + 1, inserts ball, updates JSONB state, and scores completed over predictions.',
  },
  {
    step: 3,
    title: 'In-Memory Ring Buffer Updated',
    activeLayers: ['storage'],
    description:
      'After COMMIT succeeds, MatchesSnapshotService pushes the ball into the 500-ball FIFO RAM ring so hot reads bypass Postgres.',
  },
  {
    step: 4,
    title: 'Single-Serialization Room Fan-Out',
    activeLayers: ['gateway', 'domain'],
    description:
      'EventBus emits once; WsHubService serializes the JSON frame ONCE per room and writes directly to all LIVE sockets (<10ms spread).',
  },
  {
    step: 5,
    title: 'Zero-Gap Client Update & Catch-Up',
    activeLayers: ['client', 'gateway'],
    description:
      'Fans receive the live ball; reconnecting sockets in BUFFERING receive RAM snapshot + ?since replay + flushed buffer before flipping LIVE.',
  },
  {
    step: 6,
    title: 'Async AI Commentary, Summary & Push',
    activeLayers: ['ai'],
    description:
      'Uncached commentary, innings highlights, and opt-in wicket push alerts execute out-of-band within daily budget caps.',
  },
];

export function Architecture3DPage() {
  // Orbit angles using X (pitch) and Y (yaw) so cards remain crisp & readable while rotating in 3D
  const [rotX, setRotX] = useState(14);
  const [rotY, setRotY] = useState(-22);
  const [zoom, setZoom] = useState(1);
  const [spread, setSpread] = useState(52);
  const [selectedLayerId, setSelectedLayerId] = useState<string>('gateway');
  const [activeStep, setActiveStep] = useState<number>(4);
  const [playingTrace, setPlayingTrace] = useState(false);

  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const startPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    if (!playingTrace) return;
    const id = window.setInterval(() => {
      setActiveStep((prev) => {
        const next = prev >= PIPELINE_STEPS.length ? 1 : prev + 1;
        const stepObj = PIPELINE_STEPS[next - 1];
        if (stepObj?.activeLayers[0]) {
          setSelectedLayerId(stepObj.activeLayers[0]);
        }
        return next;
      });
    }, 1800);
    return () => window.clearInterval(id);
  }, [playingTrace]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    movedRef.current = false;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    lastPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    const totalDist = Math.hypot(
      e.clientX - startPosRef.current.x,
      e.clientY - startPosRef.current.y,
    );
    if (totalDist > 4 && !movedRef.current) {
      movedRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer already released
      }
    }
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    if (movedRef.current) {
      setRotY((y) => Math.max(-65, Math.min(65, y + dx * 0.45)));
      setRotX((x) => Math.max(-45, Math.min(55, x - dy * 0.4)));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    window.setTimeout(() => {
      movedRef.current = false;
    }, 0);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    setZoom((z) => Math.max(0.7, Math.min(1.35, Number((z - e.deltaY * 0.0008).toFixed(2)))));
  };

  const applyPreset = (rx: number, ry: number, z: number, sp: number) => {
    setRotX(rx);
    setRotY(ry);
    setZoom(z);
    setSpread(sp);
  };

  const selectedLayer = LAYERS.find((l) => l.id === selectedLayerId) ?? LAYERS[0]!;
  const currentStepObj = PIPELINE_STEPS[activeStep - 1] ?? PIPELINE_STEPS[0]!;

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--kb-muted)] hover:text-[var(--kb-text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Home
            </Link>
            <span className="text-[12px] text-[var(--kb-muted)]">/</span>
            <Badge tone="live">Interactive 3D Workflow</Badge>
          </div>
          <h1 className="mt-1 font-score text-[28px] font-extrabold tracking-tight sm:text-[36px]">
            Krikbuzz Live — 3D Architecture &amp; Ball Pipeline
          </h1>
          <p className="text-[13px] text-[var(--kb-muted)]">
            Drag anywhere with your cursor to orbit in 3D, scroll to zoom, or click any stepped
            3D layer to inspect live contracts, locks, and latency metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant={playingTrace ? 'primary' : 'secondary'}
            onClick={() => setPlayingTrace((p) => !p)}
          >
            {playingTrace ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pause Trace
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" /> Play Ball Trace
              </>
            )}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => applyPreset(14, -22, 1, 52)}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> 3D Cascade
          </Button>
          <Button size="sm" variant="secondary" onClick={() => applyPreset(28, 24, 0.96, 62)}>
            Flip Angle
          </Button>
          <Button size="sm" variant="secondary" onClick={() => applyPreset(0, 0, 1, 24)}>
            Front View
          </Button>
        </div>
      </div>

      {/* Main 3D Stage + Inspector Split */}
      <div className="grid gap-5 lg:grid-cols-12">
        <Card className="relative overflow-hidden p-0 lg:col-span-7">
          {/* Controls HUD */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kb-border)] bg-[var(--kb-surface-soft)] px-3 py-2 text-[12px]">
            <div className="flex items-center gap-2 font-semibold text-[var(--kb-text)]">
              <Box className="h-4 w-4 text-[var(--kb-accent)]" aria-hidden="true" />
              <span>Drag to orbit • {Math.round(rotX)}° / {Math.round(rotY)}°</span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--kb-muted)]">
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Depth</span>
                <input
                  type="range"
                  aria-label="3D layer separation depth"
                  min={16}
                  max={78}
                  value={spread}
                  onChange={(e) => setSpread(Number(e.target.value))}
                  className="w-20 accent-[var(--kb-accent)]"
                />
              </label>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Zoom out 3D view"
                  onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--kb-border)] bg-[var(--kb-surface)] hover:border-[var(--kb-accent)]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[40px] text-center text-[11px] font-bold tabular-nums">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Zoom in 3D view"
                  onClick={() => setZoom((z) => Math.min(1.35, Number((z + 0.1).toFixed(2))))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--kb-border)] bg-[var(--kb-surface)] hover:border-[var(--kb-accent)]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* 3D Perspective Viewport: Staggered 3D Stepped Cascade so ALL 5 layers stay readable */}
          <div
            role="application"
            aria-label="Interactive 3D system architecture diagram"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{
              perspective: '1300px',
              touchAction: 'none',
            }}
            className="relative flex h-[540px] cursor-grab items-center justify-center overflow-hidden bg-[#070B14] select-none active:cursor-grabbing sm:h-[600px]"
          >
            {/* Coordinate grid */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #334155 1px, transparent 1px), linear-gradient(to bottom, #334155 1px, transparent 1px)',
                backgroundSize: '36px 36px',
              }}
            />

            {/* Orbiting 3D Stepped Layer Assembly */}
            <div
              style={{
                transformStyle: 'preserve-3d',
                transform: `scale(${zoom}) rotateX(${rotX}deg) rotateY(${rotY}deg)`,
                transition: movedRef.current ? 'none' : 'transform 160ms ease-out',
              }}
              className="relative h-[430px] w-[280px] sm:h-[460px] sm:w-[390px]"
            >
              {LAYERS.map((layer, index) => {
                // Separate each card along Y, X, and Z so every card's content is unobstructed!
                const xOffset = (index - 2) * 18;
                const yOffset = index * 86;
                const zOffset = (2 - index) * spread;
                const isSelected = selectedLayerId === layer.id;
                const isStepHighlighted = currentStepObj.activeLayers.includes(layer.id);
                const Icon = layer.icon;

                return (
                  <button
                    key={layer.id}
                    type="button"
                    onClick={() => {
                      if (!movedRef.current) setSelectedLayerId(layer.id);
                    }}
                    style={{
                      transformStyle: 'preserve-3d',
                      transform: `translate3d(${xOffset}px, ${yOffset}px, ${zOffset + (isSelected ? 18 : 0)}px)`,
                      borderColor:
                        isSelected || isStepHighlighted
                          ? layer.accentColor
                          : 'rgba(148, 163, 184, 0.3)',
                      boxShadow: isSelected
                        ? `0 22px 36px -12px rgba(0, 0, 0, 0.85), 0 0 0 1px ${layer.accentColor}`
                        : '0 14px 26px -10px rgba(0, 0, 0, 0.75)',
                    }}
                    className={cn(
                      'group absolute inset-x-0 top-0 flex h-[78px] items-center justify-between gap-3 rounded-lg border-2 bg-[#121A2B]/96 px-3.5 py-2 text-left text-[#EEF2FF] transition-colors sm:h-[82px]',
                      isStepHighlighted && !isSelected && 'ring-1 ring-[#FFB020]',
                    )}
                  >
                    {/* Extruded 3D bottom slab bevel */}
                    <span
                      aria-hidden="true"
                      style={{
                        transform: 'rotateX(-90deg) translateZ(8px)',
                        height: '8px',
                        backgroundColor: isSelected ? layer.accentColor : '#1E293B',
                      }}
                      className="pointer-events-none absolute inset-x-0 -bottom-[8px] origin-top rounded-b opacity-85"
                    />
                    {/* Extruded 3D right side bevel */}
                    <span
                      aria-hidden="true"
                      style={{
                        transform: 'rotateY(90deg) translateZ(8px)',
                        width: '8px',
                        backgroundColor: isSelected ? layer.accentColor : '#1E293B',
                      }}
                      className="pointer-events-none absolute inset-y-0 -right-[8px] origin-left rounded-r opacity-75"
                    />

                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded border border-white/15 bg-white/5"
                        style={{ borderColor: `${layer.accentColor}55` }}
                      >
                        <Icon className="h-4 w-4" style={{ color: layer.accentColor }} />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="text-[10px] font-bold tracking-wider uppercase"
                            style={{ color: layer.accentColor }}
                          >
                            {layer.tag}
                          </span>
                          {isStepHighlighted && (
                            <span className="rounded bg-[#FFB020]/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#FFB020]">
                              Active Step {currentStepObj.step}
                            </span>
                          )}
                        </div>
                        <div className="truncate font-score text-[19px] font-extrabold leading-tight sm:text-[21px]">
                          {layer.title}
                        </div>
                        <div className="truncate text-[11px] text-[#CBD5E1]">
                          {layer.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
                      <span
                        className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap"
                        style={{ color: layer.accentColor }}
                      >
                        {layer.badgeText}
                      </span>
                      <span className="text-[10px] font-medium text-[#94A3B8]">
                        {isSelected ? 'Inspecting' : 'Inspect →'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Layer Quick-Select Bar inside Canvas */}
            <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2">
              <div className="rounded border border-white/10 bg-[#0A0F1C]/90 px-2.5 py-1 text-[11px] text-[#94A3B8]">
                Step {currentStepObj.step}/6:{' '}
                <strong className="text-white">{currentStepObj.title}</strong>
              </div>
              <div className="hidden flex-wrap gap-1 sm:flex">
                {LAYERS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setSelectedLayerId(l.id)}
                    className={cn(
                      'rounded border px-2 py-0.5 text-[10px] font-bold transition-colors',
                      selectedLayerId === l.id
                        ? 'border-white/40 bg-white/15 text-white'
                        : 'border-white/10 bg-[#0A0F1C]/80 text-[#94A3B8] hover:text-white',
                    )}
                  >
                    L{l.order} {l.shortName}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Right Column: Layer Inspector + Step-by-Step Pipeline */}
        <div className="space-y-4 lg:col-span-5">
          <Card className="space-y-3">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--kb-border)] pb-3">
              <div>
                <div
                  className="text-[11px] font-bold uppercase tracking-wider"
                  style={{ color: selectedLayer.accentColor }}
                >
                  {selectedLayer.tag}
                </div>
                <h2 className="mt-0.5 font-score text-[24px] font-extrabold leading-tight">
                  {selectedLayer.title}
                </h2>
              </div>
              <Badge tone="muted">{selectedLayer.badgeText}</Badge>
            </div>

            <p className="text-[13px] leading-relaxed text-[var(--kb-text)]">
              {selectedLayer.summary}
            </p>

            <div>
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--kb-muted)]">
                Key Guarantees
              </div>
              <ul className="space-y-1 text-[12px] text-[var(--kb-text)]">
                {selectedLayer.details.map((d) => (
                  <li key={d} className="flex items-start gap-2">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: selectedLayer.accentColor }}
                    />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-[var(--kb-border)] pt-2.5">
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--kb-muted)]">
                Source Modules
              </div>
              <div className="flex flex-col gap-1">
                {selectedLayer.files.map((f) => (
                  <code
                    key={f}
                    className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] px-2 py-1 text-[11px] text-[var(--kb-text)]"
                  >
                    {f}
                  </code>
                ))}
              </div>
            </div>
          </Card>

          <Card className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-[var(--kb-border)] pb-2">
              <h2 className="text-[14px] font-bold">Persist-Before-Broadcast Trace (Steps 1–6)</h2>
              <span className="text-[11px] font-semibold text-[var(--kb-accent)] tabular-nums">
                Step {activeStep} / 6
              </span>
            </div>

            <div className="grid grid-cols-6 gap-1">
              {PIPELINE_STEPS.map((st) => (
                <button
                  key={st.step}
                  type="button"
                  onClick={() => {
                    setPlayingTrace(false);
                    setActiveStep(st.step);
                    if (st.activeLayers[0]) {
                      setSelectedLayerId(st.activeLayers[0]);
                    }
                  }}
                  className={cn(
                    'min-h-[36px] rounded border text-[12px] font-bold tabular-nums transition-colors',
                    activeStep === st.step
                      ? 'border-[var(--kb-accent)] bg-[var(--kb-accent)] text-[var(--kb-accent-fg)]'
                      : 'border-[var(--kb-border)] bg-[var(--kb-surface-soft)] text-[var(--kb-muted)] hover:text-[var(--kb-text)]',
                  )}
                >
                  {st.step}
                </button>
              ))}
            </div>

            <div className="rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] p-3">
              <div className="text-[13px] font-bold text-[var(--kb-text)]">
                {currentStepObj.step}. {currentStepObj.title}
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-[var(--kb-muted)]">
                {currentStepObj.description}
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

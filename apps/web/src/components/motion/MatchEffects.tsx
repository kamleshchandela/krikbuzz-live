import { AnimatePresence, motion } from 'framer-motion';

export function BoundaryOverlay({
  runs,
  eventKey,
}: {
  runs: 4 | 6 | null;
  eventKey: number;
}) {
  return (
    <AnimatePresence>
      {runs !== null && (
        <motion.div
          key={`boundary-${eventKey}`}
          aria-hidden="true"
          initial={{ opacity: 0, x: '-20%' }}
          animate={{ opacity: [0, 1, 1, 0], x: ['0%', '0%', '0%', '12%'] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-0 z-20 flex items-center justify-end bg-gradient-to-r from-transparent via-[var(--kb-boundary)]/20 to-[var(--kb-boundary)]/35 pr-6"
        >
          <span className="font-score text-7xl font-extrabold leading-none text-[var(--kb-boundary)]">
            {runs}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function WicketBanner({
  playerName,
  kind,
  figures,
  eventKey,
}: {
  playerName: string | null;
  kind: string | null;
  figures: string | null;
  eventKey: number;
}) {
  return (
    <AnimatePresence>
      {playerName && (
        <motion.div
          key={`wicket-${eventKey}`}
          aria-hidden="true"
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: [0, 1, 1, 0], y: [0, 0, 0, -6] }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-[var(--kb-wicket)] px-4 py-2 text-white"
        >
          <span className="font-score text-xl font-extrabold uppercase tracking-wider">
            WICKET • {playerName}
          </span>
          <span className="text-[12px] font-semibold uppercase tracking-wide">
            {kind} {figures ? `(${figures})` : ''}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

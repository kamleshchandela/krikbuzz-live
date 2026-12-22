import { AnimatePresence, motion } from 'framer-motion';

export function RollingNumber({
  value,
  className,
}: {
  value: string | number;
  className?: string;
}) {
  const str = String(value);
  return (
    <span className="inline-flex overflow-hidden align-baseline">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={str}
          initial={{ y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 12, opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className={className}
        >
          {str}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

import type { HTMLAttributes } from 'react';
import { cn } from '../../lib/utils.js';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-lg border border-[var(--kb-border)] bg-[var(--kb-surface)] p-4 transition-colors',
        className,
      )}
      {...props}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-lg bg-[var(--kb-surface-alt)]', className)}
    />
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'live' | 'boundary' | 'wicket' | 'muted';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded px-2 py-0.5 text-[12px] font-semibold tracking-wide',
        tone === 'neutral' && 'border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)]',
        tone === 'live' && 'bg-[var(--kb-accent)] text-[var(--kb-accent-fg)]',
        tone === 'boundary' && 'bg-[var(--kb-boundary)]/15 text-[var(--kb-boundary)]',
        tone === 'wicket' && 'bg-[var(--kb-wicket)]/15 text-[var(--kb-wicket)]',
        tone === 'muted' && 'bg-[var(--kb-surface-alt)] text-[var(--kb-muted)]',
        className,
      )}
    >
      {children}
    </span>
  );
}

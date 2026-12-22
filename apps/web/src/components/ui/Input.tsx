import type { InputHTMLAttributes } from 'react';
import { cn } from '../../lib/utils.js';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'min-h-[44px] w-full rounded border border-[var(--kb-border)] bg-[var(--kb-surface-soft)] px-3 py-2 text-[14px] text-[var(--kb-text)] placeholder:text-[var(--kb-muted)] transition-colors focus:border-[var(--kb-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kb-accent)]',
        className,
      )}
      {...props}
    />
  );
}

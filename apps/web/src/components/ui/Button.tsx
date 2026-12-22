import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils.js';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg' | 'sm';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--kb-accent)] disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' && 'min-h-[44px] px-3 text-[12px]',
        size === 'md' && 'min-h-[44px] px-4 text-[14px]',
        size === 'lg' && 'min-h-[48px] px-5 text-[14px]',
        variant === 'primary' &&
          'bg-[var(--kb-accent)] text-[var(--kb-accent-fg)] hover:brightness-95',
        variant === 'secondary' &&
          'border border-[var(--kb-border)] bg-[var(--kb-surface-alt)] text-[var(--kb-text)] hover:border-[var(--kb-accent)]/50',
        variant === 'ghost' &&
          'bg-transparent text-[var(--kb-muted)] hover:bg-[var(--kb-surface-alt)] hover:text-[var(--kb-text)]',
        variant === 'danger' && 'bg-[var(--kb-wicket)] text-white hover:brightness-95',
        className,
      )}
      {...props}
    />
  );
}

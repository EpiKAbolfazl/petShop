import type { ComponentProps } from 'react';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export function Card({ className = '', ...props }: ComponentProps<'div'>) {
  return <div {...props} className={`ui-card ${className}`.trim()} />;
}

export function Badge({
  tone = 'neutral',
  className = '',
  ...props
}: ComponentProps<'span'> & { tone?: BadgeTone }) {
  return (
    <span
      {...props}
      className={`ui-badge ui-badge--${tone} ${className}`.trim()}
    />
  );
}

export function Skeleton({ className = '', ...props }: ComponentProps<'div'>) {
  return (
    <div
      {...props}
      className={`ui-skeleton ${className}`.trim()}
      aria-hidden="true"
    />
  );
}

import Link from 'next/link';
import type { ComponentProps } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'quiet';

type ButtonStyle = {
  variant?: ButtonVariant;
  className?: string;
};

function buttonClassName(variant: ButtonVariant, className: string) {
  return `ui-button ui-button--${variant} ${className}`.trim();
}

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ComponentProps<'button'> & ButtonStyle) {
  return (
    <button
      {...props}
      type={type}
      className={buttonClassName(variant, className)}
    />
  );
}

export function ButtonLink({
  variant = 'primary',
  className = '',
  ...props
}: ComponentProps<typeof Link> & ButtonStyle) {
  return <Link {...props} className={buttonClassName(variant, className)} />;
}

import type { AnchorHTMLAttributes, ReactNode } from 'react';

type CtaButtonProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: 'primary' | 'secondary';
  size?: 'md' | 'lg';
  children: ReactNode;
};

const baseStyles =
  'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-app-accent focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg';

const variantStyles = {
  primary:
    'bg-app-accent text-app-accent-fg shadow-lg shadow-app-accent/20 hover:bg-app-accent-hover hover:shadow-app-accent/30 active:bg-app-accent-active',
  secondary:
    'border border-app-border bg-app-surface/70 text-app-text-primary hover:border-app-border-strong hover:bg-app-surface-hover',
} as const;

const sizeStyles = {
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-[15px]',
} as const;

export function CtaButton({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}: CtaButtonProps) {
  return (
    <a
      className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {children}
    </a>
  );
}

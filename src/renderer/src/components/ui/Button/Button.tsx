import type { ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'icon' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-app-accent hover:bg-app-accent-hover active:bg-app-accent-active text-app-accent-fg focus-visible:ring-2 focus-visible:ring-app-accent focus-visible:ring-offset-2 disabled:opacity-50',
  secondary:
    'bg-app-surface text-app-text-secondary hover:bg-app-surface-hover hover:text-app-text-primary focus-visible:ring-2 focus-visible:ring-app-surface focus-visible:ring-offset-2 disabled:opacity-50',
  danger:
    'bg-app-danger text-white hover:opacity-90 focus-visible:ring-2 focus-visible:ring-app-danger focus-visible:ring-offset-2 disabled:opacity-50',
  icon: 'text-app-text-muted hover:bg-app-surface-hover hover:text-app-text-secondary focus-visible:ring-2 focus-visible:ring-app-accent focus-visible:ring-offset-2 disabled:opacity-50',
  ghost:
    'text-app-text-muted hover:text-app-text-secondary focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-6 min-w-6 rounded px-1 text-xs focus-visible:ring-2 focus-visible:ring-app-accent focus-visible:ring-offset-2 disabled:opacity-50',
  md: 'h-7 rounded-md px-2 text-xs focus-visible:ring-2 focus-visible:ring-app-surface focus-visible:ring-offset-2 disabled:opacity-50',
  lg: 'rounded-lg px-4 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-app-accent focus-visible:ring-offset-2 disabled:opacity-50',
};

export function Button({
  variant = 'primary',
  size = 'lg',
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`inline-flex cursor-pointer items-center justify-center transition-colors disabled:opacity-50 outline-none ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

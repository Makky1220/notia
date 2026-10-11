import type { ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'icon' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const baseStyles =
  'inline-flex cursor-pointer items-center justify-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-app-accent disabled:cursor-not-allowed disabled:opacity-50';

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-app-accent text-app-accent-fg hover:bg-app-accent-hover active:bg-app-accent-active',
  secondary:
    'bg-app-surface text-app-text-secondary hover:bg-app-surface-hover hover:text-app-text-primary',
  danger: 'bg-app-danger text-white hover:opacity-90',
  icon: 'text-app-text-muted hover:bg-app-surface-hover hover:text-app-text-secondary',
  ghost: 'text-app-text-muted hover:text-app-text-secondary',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-6 min-w-6 rounded px-1 text-xs',
  md: 'h-7 rounded-md px-2 text-xs',
  lg: 'rounded-lg px-4 py-2 text-sm font-medium',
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
      className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

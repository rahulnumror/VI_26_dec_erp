import React from 'react';
import { Loader2 } from 'lucide-react';

const SIZES = {
  xs: 'px-2 py-1 text-[11px] gap-1',
  sm: 'px-3 py-1.5 text-[12px] gap-1.5',
  md: 'px-3.5 py-2 text-[13px] gap-1.5',
  lg: 'px-4 py-2.5 text-[14px] gap-2',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon: Icon,
  iconRight: IconRight,
  className = '',
  type = 'button',
  ...props
}) {
  const base =
    'inline-flex items-center justify-center font-semibold rounded-[6px] transition-all duration-150 select-none disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap shrink-0';

  let style;
  let variantClass = '';
  switch (variant) {
    case 'primary':
      style = { backgroundColor: 'var(--erp-primary)', color: '#ffffff' };
      variantClass = 'hover:opacity-90 shadow-xs';
      break;
    case 'secondary':
      style = {
        backgroundColor: 'var(--erp-surface)',
        color: 'var(--erp-text)',
        borderColor: 'var(--erp-border-strong)',
      };
      variantClass = 'border hover:bg-[var(--erp-surface-muted)]';
      break;
    case 'soft':
      style = {
        backgroundColor: 'var(--erp-primary-soft)',
        color: 'var(--erp-primary-text)',
        borderColor: 'transparent',
      };
      variantClass = 'border hover:opacity-90';
      break;
    case 'ghost':
      style = { color: 'var(--erp-text-muted)' };
      variantClass = 'hover:bg-[var(--erp-surface-muted)] hover:text-[var(--erp-text)]';
      break;
    case 'danger':
      style = { backgroundColor: 'var(--erp-danger)', color: '#ffffff' };
      variantClass = 'hover:opacity-90 shadow-xs';
      break;
    case 'danger-soft':
      style = {
        backgroundColor: 'var(--erp-danger-soft)',
        color: 'var(--erp-danger-text)',
      };
      variantClass = 'hover:opacity-90';
      break;
    default:
      style = { backgroundColor: 'var(--erp-primary)', color: '#ffffff' };
  }

  return (
    <button
      type={type}
      disabled={disabled || loading}
      style={{ ...style, ...(props.style || {}) }}
      className={`${base} ${SIZES[size] || SIZES.md} ${variantClass} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : Icon ? <Icon className="w-3.5 h-3.5 shrink-0" /> : null}
      {children}
      {IconRight && !loading ? <IconRight className="w-3.5 h-3.5 shrink-0" /> : null}
    </button>
  );
}

export function IconButton({
  icon: Icon,
  label,
  size = 'sm',
  variant = 'ghost',
  className = '',
  ...props
}) {
  const pad = size === 'xs' ? 'p-1' : size === 'md' ? 'p-2' : 'p-1.5';
  const style =
    variant === 'secondary'
      ? { backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }
      : variant === 'primary'
      ? { backgroundColor: 'var(--erp-primary)', color: '#ffffff' }
      : { color: 'var(--erp-text-muted)' };

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      style={style}
      className={`inline-flex items-center justify-center rounded-[6px] transition-colors ${pad} ${
        variant === 'secondary' ? 'border hover:bg-[var(--erp-surface-muted)]' : variant === 'ghost' ? 'hover:bg-[var(--erp-surface-muted)] hover:text-[var(--erp-text)]' : 'hover:opacity-90'
      } ${className}`}
      {...props}
    >
      <Icon className={size === 'xs' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
    </button>
  );
}

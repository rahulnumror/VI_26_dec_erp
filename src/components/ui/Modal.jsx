import React, { useEffect } from 'react';
import { X } from 'lucide-react';

const SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-6xl',
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  icon: Icon,
  badge,
  tone,
  size = 'md',
  footer,
  children,
  className = '',
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[160] bg-slate-950/50 backdrop-blur-[6px] flex items-center justify-center p-4 erp-backdrop-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--erp-surface) 96%, transparent)',
          borderColor: tone === 'ai' ? 'color-mix(in srgb, var(--erp-primary) 45%, var(--erp-border))' : 'var(--erp-border)',
          boxShadow: '0 28px 70px rgba(2, 6, 23, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.14)',
        }}
        className={`erp-modal-panel w-full ${SIZES[size] || SIZES.md} max-h-[92vh] backdrop-blur-2xl border rounded-[18px] flex flex-col overflow-hidden ${className}`}
      >
        {(title || subtitle) && (
          <div
            style={{ borderColor: 'var(--erp-border)' }}
            className="px-5 py-4 border-b flex items-start justify-between gap-3 shrink-0 no-print"
          >
            <div className="flex items-start gap-3 min-w-0">
              {Icon && (
                <div
                  className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 mt-0.5"
                  style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {title && (
                    <h2 className="text-[15px] font-display font-bold truncate" style={{ color: 'var(--erp-text)' }}>
                      {title}
                    </h2>
                  )}
                  {badge}
                </div>
                {subtitle && (
                  <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--erp-text-muted)' }}>
                    {subtitle}
                  </p>
                )}
              </div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                style={{ color: 'var(--erp-text-muted)' }}
                className="p-1.5 rounded-[8px] hover:bg-[var(--erp-surface-muted)] hover:text-[var(--erp-text)] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && (
          <div
            style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
            className="px-5 py-3.5 border-t flex items-center justify-end gap-2 shrink-0 no-print"
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

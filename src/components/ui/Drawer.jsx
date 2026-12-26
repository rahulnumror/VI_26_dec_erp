import React, { useEffect } from 'react';
import { X } from 'lucide-react';

const WIDTHS = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
};

/**
 * Accessible Slide-Over Object Inspector Drawer (glassmorphic, spring animated).
 */
export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  icon: Icon,
  badge,
  headerActions,
  footer,
  size = 'lg',
  children,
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
      className="fixed inset-0 z-[140] bg-slate-950/45 backdrop-blur-[5px] flex justify-end no-print erp-backdrop-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--erp-surface) 96%, transparent)',
          borderColor: 'var(--erp-border)',
          boxShadow: '-24px 0 60px rgba(2, 6, 23, 0.28), inset 1px 0 0 rgba(255, 255, 255, 0.1)',
        }}
        className={`erp-drawer-panel w-full ${WIDTHS[size] || WIDTHS.lg} h-full backdrop-blur-2xl border-l flex flex-col`}
      >
        <div
          style={{ borderColor: 'var(--erp-border)' }}
          className="px-5 py-4 border-b flex items-start justify-between gap-3 shrink-0"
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
                <h2 className="text-[15px] font-display font-bold truncate" style={{ color: 'var(--erp-text)' }}>
                  {title}
                </h2>
                {badge}
              </div>
              {subtitle && (
                <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--erp-text-muted)' }}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close drawer"
              style={{ color: 'var(--erp-text-muted)' }}
              className="p-1.5 rounded-[8px] hover:bg-[var(--erp-surface-muted)] hover:text-[var(--erp-text)] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">{children}</div>

        {footer && (
          <div
            style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
            className="px-5 py-3.5 border-t flex items-center justify-end gap-2 shrink-0"
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

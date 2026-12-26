import React from 'react';

export function Card({ children, className = '', padded = false, style = {}, ...props }) {
  return (
    <div
      style={{
        backgroundColor: 'var(--erp-surface)',
        borderColor: 'var(--erp-border)',
        boxShadow: 'var(--erp-card-shadow)',
        ...(padded ? { padding: 'var(--erp-card-pad)' } : {}),
        ...style,
      }}
      className={`border rounded-[10px] ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, actions, className = '' }) {
  return (
    <div
      style={{ borderColor: 'var(--erp-border)' }}
      className={`px-4 py-3 border-b flex items-center justify-between gap-3 flex-wrap ${className}`}
    >
      <div className="min-w-0">
        {title && (
          <h3 className="text-[13px] font-semibold truncate" style={{ color: 'var(--erp-text)' }}>
            {title}
          </h3>
        )}
        {subtitle && (
          <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--erp-text-muted)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function CardBody({ children, className = '' }) {
  return (
    <div style={{ padding: 'var(--erp-card-pad)' }} className={className}>
      {children}
    </div>
  );
}

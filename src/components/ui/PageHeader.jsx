import React from 'react';
import { ChevronRight } from 'lucide-react';

export function PageHeader({
  breadcrumbs = [],
  title,
  subtitle,
  badge,
  actions,
  className = '',
}) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        {breadcrumbs.length > 0 && (
          <div className="flex items-center gap-1 text-[12px] font-medium mb-1" style={{ color: 'var(--erp-text-muted)' }}>
            {breadcrumbs.map((crumb, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <ChevronRight className="w-3 h-3 opacity-60 shrink-0" />}
                <span className={idx === breadcrumbs.length - 1 ? 'font-semibold' : ''}>{crumb}</span>
              </React.Fragment>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em] leading-tight truncate" style={{ color: 'var(--erp-text)' }}>
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="text-[13px] mt-1 leading-relaxed" style={{ color: 'var(--erp-text-muted)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}

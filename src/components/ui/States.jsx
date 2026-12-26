import React from 'react';
import { Inbox, AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export function EmptyState({
  icon: Icon = Inbox,
  title = 'No records yet',
  description = 'Nothing matches your current filters. Adjust filters or create a new entry.',
  actionLabel,
  onAction,
  className = '',
}) {
  return (
    <div className={`py-12 px-6 text-center flex flex-col items-center justify-center gap-2.5 ${className}`}>
      <div
        style={{ backgroundColor: 'var(--erp-surface-muted)', color: 'var(--erp-text-muted)', borderColor: 'var(--erp-border)' }}
        className="w-11 h-11 rounded-[10px] border flex items-center justify-center"
      >
        <Icon className="w-5 h-5" />
      </div>
      <h4 className="text-sm font-semibold" style={{ color: 'var(--erp-text)' }}>
        {title}
      </h4>
      <p className="text-xs max-w-sm leading-relaxed" style={{ color: 'var(--erp-text-muted)' }}>
        {description}
      </p>
      {actionLabel && onAction && (
        <Button size="sm" onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function SkeletonCards({ count = 4, className = '' }) {
  return (
    <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-${count} gap-4 ${className}`}>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
          className="border rounded-[10px] p-4 space-y-3"
        >
          <div className="erp-skeleton h-3 w-24" />
          <div className="erp-skeleton h-7 w-32" />
          <div className="erp-skeleton h-2.5 w-20" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonRows({ rows = 6, cols = 5 }) {
  return (
    <div className="p-4 space-y-2.5">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <div key={c} className="erp-skeleton h-4 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function ErrorState({
  title = 'Could not load data',
  message = 'The server returned an unexpected response. Please try again.',
  onRetry,
}) {
  return (
    <div
      style={{ backgroundColor: 'var(--erp-danger-soft)', borderColor: 'var(--erp-danger)' }}
      className="border rounded-[10px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--erp-danger)' }} />
        <div>
          <p className="text-xs font-bold" style={{ color: 'var(--erp-danger-text)' }}>{title}</p>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--erp-danger-text)' }}>{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button size="xs" variant="secondary" icon={RefreshCw} onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

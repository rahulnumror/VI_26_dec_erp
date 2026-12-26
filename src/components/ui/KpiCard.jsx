import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';

export function KpiCard({
  label,
  value,
  subtext,
  delta,
  deltaPositive = true,
  icon: Icon,
  tone = 'primary',
  onClick,
  className = '',
}) {
  const toneVar =
    tone === 'success'
      ? { bg: 'var(--erp-success-soft)', fg: 'var(--erp-success)', bar: 'var(--erp-success)' }
      : tone === 'warning'
      ? { bg: 'var(--erp-warning-soft)', fg: 'var(--erp-warning)', bar: 'var(--erp-warning)' }
      : tone === 'danger'
      ? { bg: 'var(--erp-danger-soft)', fg: 'var(--erp-danger)', bar: 'var(--erp-danger)' }
      : tone === 'neutral'
      ? { bg: 'var(--erp-neutral-soft)', fg: 'var(--erp-neutral)', bar: 'var(--erp-neutral)' }
      : { bg: 'var(--erp-primary-soft)', fg: 'var(--erp-primary)', bar: 'var(--erp-primary)' };

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`erp-card erp-glow-hover relative overflow-hidden text-left p-4 flex flex-col gap-2.5 group ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {/* Subtle luminous top hairline accent */}
      <span
        className="absolute inset-x-0 top-0 h-[2px] opacity-75 group-hover:opacity-100 transition-opacity"
        style={{
          background: `linear-gradient(90deg, ${toneVar.bar} 0%, transparent 90%)`,
        }}
      />

      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[10.5px] font-bold tracking-[0.06em] uppercase truncate"
          style={{ color: 'var(--erp-text-muted)' }}
        >
          {label}
        </span>
        {Icon && (
          <div
            className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110"
            style={{
              backgroundColor: toneVar.bg,
              color: toneVar.fg,
              boxShadow: `0 0 0 1px color-mix(in srgb, ${toneVar.bar} 22%, transparent)`,
            }}
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <span
          className="text-[22px] leading-none font-display font-bold tabular-nums tracking-tight truncate"
          style={{ color: 'var(--erp-text)' }}
        >
          {value}
        </span>
        {delta !== undefined && delta !== null && (
          <span
            style={{
              backgroundColor: deltaPositive ? 'var(--erp-success-soft)' : 'var(--erp-danger-soft)',
              color: deltaPositive ? 'var(--erp-success-text)' : 'var(--erp-danger-text)',
            }}
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums shrink-0"
          >
            {deltaPositive ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
            {delta}
          </span>
        )}
      </div>

      {subtext && (
        <span className="text-[11px] truncate" style={{ color: 'var(--erp-text-muted)' }}>
          {subtext}
        </span>
      )}
    </Tag>
  );
}

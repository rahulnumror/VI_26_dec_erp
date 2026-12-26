import React, { useState, useId } from 'react';

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180.0;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeDonutSlice(cx, cy, outerR, innerR, startAngle, endAngle) {
  const span = endAngle - startAngle;
  if (span >= 359.95) {
    if (innerR > 0) {
      return [
        `M ${cx} ${cy - outerR}`,
        `A ${outerR} ${outerR} 0 1 1 ${cx} ${cy + outerR}`,
        `A ${outerR} ${outerR} 0 1 1 ${cx} ${cy - outerR}`,
        `M ${cx} ${cy - innerR}`,
        `A ${innerR} ${innerR} 0 1 0 ${cx} ${cy + innerR}`,
        `A ${innerR} ${innerR} 0 1 0 ${cx} ${cy - innerR}`,
        'Z',
      ].join(' ');
    }
    return [
      `M ${cx} ${cy - outerR}`,
      `A ${outerR} ${outerR} 0 1 1 ${cx} ${cy + outerR}`,
      `A ${outerR} ${outerR} 0 1 1 ${cx} ${cy - outerR}`,
      'Z',
    ].join(' ');
  }

  const outerStart = polarToCartesian(cx, cy, outerR, startAngle);
  const outerEnd = polarToCartesian(cx, cy, outerR, endAngle);
  const largeArc = span > 180 ? 1 : 0;

  if (innerR > 0) {
    const innerEnd = polarToCartesian(cx, cy, innerR, endAngle);
    const innerStart = polarToCartesian(cx, cy, innerR, startAngle);
    return [
      `M ${outerStart.x.toFixed(3)} ${outerStart.y.toFixed(3)}`,
      `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x.toFixed(3)} ${outerEnd.y.toFixed(3)}`,
      `L ${innerEnd.x.toFixed(3)} ${innerEnd.y.toFixed(3)}`,
      `A ${innerR} ${innerR} 0 ${largeArc} 0 ${innerStart.x.toFixed(3)} ${innerStart.y.toFixed(3)}`,
      'Z',
    ].join(' ');
  }

  return [
    `M ${cx} ${cy}`,
    `L ${outerStart.x.toFixed(3)} ${outerStart.y.toFixed(3)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${outerEnd.x.toFixed(3)} ${outerEnd.y.toFixed(3)}`,
    'Z',
  ].join(' ');
}

const PALETTE = ['#0ea5e9', '#10b981', '#f59e0b', '#6366f1', '#f43f5e', '#06b6d4', '#a855f7', '#64748b'];

export default function PieDonutChart({
  data = [],
  title = '',
  subtitle = '',
  centerValue = '',
  centerLabel = '',
  centerSub = '',
  currency = '',
  isDonut = true,
  donutThickness = 22,
  onSliceClick = null,
  onDetailsClick = null,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const filterId = useId();

  const cleanData = (Array.isArray(data) ? data : []).filter((it) => (Number(it.value ?? it.count) || 0) > 0);
  const totalValue = cleanData.reduce((acc, item) => acc + (Number(item.value ?? item.count) || 0), 0);

  const size = 180;
  const center = size / 2;
  const outerRadius = 74;
  const innerRadius = isDonut ? Math.max(26, outerRadius - donutThickness) : 0;

  let cumulative = 0;
  const slices = cleanData.map((item, idx) => {
    const rawVal = Number(item.value ?? item.count) || 0;
    const percentage = totalValue > 0 ? (rawVal / totalValue) * 100 : 0;
    const span = totalValue > 0 ? (rawVal / totalValue) * 360 : 0;
    const startAngle = cumulative;
    const endAngle = cumulative + span;
    const midAngle = startAngle + span / 2;
    cumulative += span;
    return {
      ...item,
      index: idx,
      color: item.color || PALETTE[idx % PALETTE.length],
      rawVal,
      percentage,
      startAngle,
      endAngle,
      midAngle,
    };
  });

  const activeItem = hoveredIdx !== null ? slices[hoveredIdx] : null;

  const formatVal = (val) => {
    const n = Number(val) || 0;
    const sym = currency ? `${currency}` : '';
    if (n >= 1_000_000_000) return `${sym}${(n / 1_000_000_000).toFixed(2)}B`;
    if (n >= 1_000_000) return `${sym}${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 1_000) return `${sym}${(n / 1_000).toFixed(1)}k`;
    if (currency) return `${sym}${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
    return n.toLocaleString();
  };

  return (
    <div className="erp-card erp-glow-hover flex flex-col h-full p-4 min-w-0 overflow-hidden relative">
      {/* Subtle top glow accent */}
      <span
        className="absolute inset-x-0 top-0 h-[1.5px] opacity-60 pointer-events-none"
        style={{
          background: 'linear-gradient(90deg, transparent 0%, var(--erp-primary) 50%, transparent 100%)',
        }}
      />

      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-2.5 mb-2 border-b" style={{ borderColor: 'var(--erp-border)' }}>
        <div className="min-w-0">
          <h3 className="text-[13px] font-semibold tracking-tight truncate" style={{ color: 'var(--erp-text)' }}>
            {title}
          </h3>
          {subtitle && (
            <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--erp-text-muted)' }}>
              {subtitle}
            </p>
          )}
        </div>
        {totalValue > 0 && (
          <span
            style={{
              backgroundColor: 'var(--erp-primary-soft)',
              color: 'var(--erp-primary-text)',
              boxShadow: '0 0 0 1px color-mix(in srgb, var(--erp-primary) 20%, transparent)',
            }}
            className="text-[10.5px] font-bold px-2.5 py-0.5 rounded-full tabular-nums shrink-0"
          >
            {formatVal(totalValue)}
          </span>
        )}
      </div>

      {/* Stacked Futuristic Ring + Data-Bar Legend */}
      <div className="flex-1 flex flex-col items-center gap-3 min-w-0">
        <div className="relative shrink-0 flex items-center justify-center w-[180px] h-[180px]">
          {/* Subtle ambient radial halo behind ring */}
          <div
            className="absolute inset-5 rounded-full pointer-events-none opacity-30 blur-xl"
            style={{
              background: activeItem
                ? activeItem.color
                : 'radial-gradient(circle, var(--erp-primary) 0%, transparent 72%)',
            }}
          />

          <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="relative z-10 select-none">
            <defs>
              <filter id={filterId} x="-25%" y="-25%" width="150%" height="150%">
                <feDropShadow dx="0" dy="0" stdDeviation="4" floodOpacity="0.45" />
              </filter>
            </defs>

            {/* Track ring */}
            {isDonut && (
              <circle
                cx={center}
                cy={center}
                r={(outerRadius + innerRadius) / 2}
                fill="none"
                stroke="var(--erp-border)"
                strokeOpacity="0.4"
                strokeWidth={donutThickness}
              />
            )}

            {totalValue > 0 &&
              slices.map((slice) => {
                const isHovered = hoveredIdx === slice.index;
                const pathD = describeDonutSlice(
                  center,
                  center,
                  isHovered ? outerRadius + 3 : outerRadius,
                  innerRadius,
                  slice.startAngle,
                  slice.endAngle
                );
                return (
                  <path
                    key={slice.index}
                    d={pathD}
                    fill={slice.color}
                    fillRule="evenodd"
                    filter={isHovered ? `url(#${filterId})` : undefined}
                    className="cursor-pointer transition-all duration-200"
                    style={{
                      opacity: hoveredIdx === null || isHovered ? 1 : 0.38,
                      stroke: 'var(--erp-surface)',
                      strokeWidth: slices.length > 1 ? 2 : 0,
                    }}
                    onMouseEnter={() => setHoveredIdx(slice.index)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => onSliceClick && onSliceClick(slice)}
                  />
                );
              })}

            {isDonut && (
              <g className="pointer-events-none">
                {activeItem ? (
                  <>
                    <text
                      x={center}
                      y={center - 12}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="600"
                      fill="var(--erp-text-muted)"
                    >
                      {String(activeItem.label || '').length > 15
                        ? `${String(activeItem.label).slice(0, 14)}…`
                        : activeItem.label}
                    </text>
                    <text
                      x={center}
                      y={center + 9}
                      textAnchor="middle"
                      fontSize={formatVal(activeItem.rawVal).length > 8 ? '12.5' : '15.5'}
                      fontWeight="700"
                      fill={activeItem.color}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {formatVal(activeItem.rawVal)}
                    </text>
                    <text
                      x={center}
                      y={center + 24}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill="var(--erp-text-muted)"
                    >
                      {activeItem.percentage.toFixed(1)}% share
                    </text>
                  </>
                ) : (
                  <>
                    <text
                      x={center}
                      y={center - 12}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="var(--erp-text-muted)"
                      letterSpacing="0.09em"
                    >
                      {(centerLabel || 'TOTAL').toUpperCase()}
                    </text>
                    <text
                      x={center}
                      y={center + 9}
                      textAnchor="middle"
                      fontSize={String(centerValue || formatVal(totalValue)).length > 9 ? '12' : '16'}
                      fontWeight="700"
                      fill="var(--erp-text)"
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {centerValue || formatVal(totalValue)}
                    </text>
                    {centerSub && (
                      <text
                        x={center}
                        y={center + 24}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="500"
                        fill="var(--erp-text-muted)"
                      >
                        {centerSub}
                      </text>
                    )}
                  </>
                )}
              </g>
            )}
          </svg>
        </div>

        {/* Futuristic Inline-Bar Legend */}
        {slices.length === 0 ? (
          <p className="text-[11px] py-3" style={{ color: 'var(--erp-text-muted)' }}>
            No data available
          </p>
        ) : (
          <div className="w-full space-y-1.5 max-h-44 overflow-y-auto pr-0.5 text-[11.5px]">
            {slices.map((slice) => {
              const isHovered = hoveredIdx === slice.index;
              return (
                <button
                  key={slice.index}
                  type="button"
                  onMouseEnter={() => setHoveredIdx(slice.index)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => onSliceClick && onSliceClick(slice)}
                  style={{
                    borderColor: isHovered ? `color-mix(in srgb, ${slice.color} 45%, transparent)` : 'transparent',
                    color: 'var(--erp-text)',
                  }}
                  className="relative overflow-hidden w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[7px] border transition-all text-left"
                >
                  {/* Proportional inline fill bar */}
                  <span
                    className="absolute inset-y-0 left-0 pointer-events-none transition-all duration-300"
                    style={{
                      width: `${Math.max(4, slice.percentage)}%`,
                      backgroundColor: slice.color,
                      opacity: isHovered ? 0.16 : 0.08,
                    }}
                  />
                  <span className="relative z-10 flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: slice.color,
                        boxShadow: `0 0 6px ${slice.color}`,
                      }}
                    />
                    <span className="truncate font-medium" title={slice.label}>
                      {slice.label}
                    </span>
                  </span>
                  <span className="relative z-10 flex items-center gap-1.5 shrink-0 tabular-nums">
                    <span className="font-semibold text-[11px]">{formatVal(slice.rawVal)}</span>
                    <span
                      style={{
                        backgroundColor: isHovered ? slice.color : 'var(--erp-neutral-soft)',
                        color: isHovered ? '#ffffff' : 'var(--erp-text-muted)',
                      }}
                      className="text-[10px] font-semibold px-1.5 py-0.2 rounded-full min-w-[40px] text-center"
                    >
                      {slice.percentage.toFixed(1)}%
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Insight */}
      {slices.length > 0 && (() => {
        const topSlice = [...slices].sort((a, b) => b.rawVal - a.rawVal)[0] || slices[0];
        return (
          <div
            className="mt-3 pt-2.5 border-t flex items-center justify-between gap-2 text-[11px]"
            style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}
          >
            <span className="truncate">
              Top: <strong style={{ color: 'var(--erp-text)' }}>{topSlice.label}</strong> ({topSlice.percentage.toFixed(1)}%)
            </span>
            {onDetailsClick && (
              <button
                type="button"
                onClick={onDetailsClick}
                className="font-semibold hover:underline shrink-0"
                style={{ color: 'var(--erp-primary)' }}
              >
                Explore →
              </button>
            )}
          </div>
        );
      })()}
    </div>
  );
}

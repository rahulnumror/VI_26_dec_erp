import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export function Tabs({
  tabs = [],
  activeTab,
  onChange,
  variant = 'underline',
  className = '',
  singleRow = true,
}) {
  const containerRef = useRef(null);
  const measureRef = useRef(null);
  const moreRef = useRef(null);
  const [visibleCount, setVisibleCount] = useState(tabs.length);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (!moreOpen) return;
    const onOutside = (e) => {
      if (moreRef.current && !moreRef.current.contains(e.target)) setMoreOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [moreOpen]);

  useLayoutEffect(() => {
    if (variant !== 'underline' || !singleRow) {
      setVisibleCount(tabs.length);
      return;
    }
    const compute = () => {
      const container = containerRef.current;
      const measure = measureRef.current;
      if (!container || !measure) return;
      const available = container.clientWidth - 4;
      const nodes = Array.from(measure.children);
      if (!nodes.length) return;
      const widths = nodes.map((el) => el.getBoundingClientRect().width + 4);
      const total = widths.reduce((a, b) => a + b, 0);
      if (total <= available) {
        setVisibleCount(tabs.length);
        return;
      }
      const moreBtnW = 92;
      let acc = 0;
      let count = 0;
      for (let i = 0; i < widths.length; i++) {
        if (acc + widths[i] <= available - moreBtnW) {
          acc += widths[i];
          count += 1;
        } else {
          break;
        }
      }
      setVisibleCount(Math.max(1, count));
    };
    compute();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(compute) : null;
    if (ro && containerRef.current) ro.observe(containerRef.current);
    window.addEventListener('resize', compute);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', compute);
    };
  }, [tabs, variant, singleRow]);

  if (variant === 'segmented') {
    return (
      <div
        style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)' }}
        className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] border ${className}`}
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              style={
                active
                  ? {
                      backgroundColor: 'var(--erp-surface)',
                      color: 'var(--erp-text)',
                      boxShadow: 'var(--erp-card-shadow)',
                    }
                  : { color: 'var(--erp-text-muted)' }
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-[12px] font-semibold transition-all whitespace-nowrap ${
                active ? '' : 'hover:text-[var(--erp-text)]'
              }`}
            >
              {Icon && (
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={active ? { color: 'var(--erp-primary)' } : undefined}
                />
              )}
              <span>{tab.label}</span>
              {tab.count !== undefined && tab.count !== null && (
                <span
                  style={{
                    backgroundColor: active ? 'var(--erp-primary-soft)' : 'var(--erp-neutral-soft)',
                    color: active ? 'var(--erp-primary-text)' : 'var(--erp-text-muted)',
                  }}
                  className="px-1.5 py-0.2 rounded-full text-[11px] font-semibold tabular-nums"
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  const visibleTabs = singleRow ? tabs.slice(0, visibleCount) : tabs;
  const overflowTabs = singleRow ? tabs.slice(visibleCount) : [];
  const activeOverflow = overflowTabs.find((t) => t.id === activeTab);

  const renderTabButton = (tab) => {
    const Icon = tab.icon;
    const active = activeTab === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => onChange(tab.id)}
        style={
          active
            ? { borderColor: 'var(--erp-primary)', color: 'var(--erp-primary-text)' }
            : { borderColor: 'transparent', color: 'var(--erp-text-muted)' }
        }
        className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-[13px] border-b-2 -mb-[1px] transition-colors whitespace-nowrap shrink-0 hover:text-[var(--erp-text)] ${
          active ? 'font-semibold' : 'font-medium'
        }`}
      >
        {Icon && (
          <Icon
            className="w-3.5 h-3.5 shrink-0"
            style={active ? { color: 'var(--erp-primary)' } : undefined}
          />
        )}
        <span>{tab.label}</span>
        {tab.count !== undefined && tab.count !== null && (
          <span
            style={{
              backgroundColor: active ? 'var(--erp-primary-soft)' : 'var(--erp-neutral-soft)',
              color: active ? 'var(--erp-primary-text)' : 'var(--erp-text-muted)',
            }}
            className="px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums"
          >
            {tab.count}
          </span>
        )}
      </button>
    );
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Hidden off-screen measurer so ResizeObserver always knows exact tab widths */}
      {singleRow && (
        <div
          ref={measureRef}
          aria-hidden="true"
          className="flex items-center gap-1 invisible pointer-events-none h-0 overflow-hidden absolute top-0 left-0 whitespace-nowrap"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <span key={tab.id} className="inline-flex items-center gap-1.5 px-3 py-2.5 text-[13px] font-semibold whitespace-nowrap shrink-0">
                {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count !== null && (
                  <span className="px-1.5 text-[11px] font-semibold">{tab.count}</span>
                )}
              </span>
            );
          })}
        </div>
      )}

      <div
        style={{ borderColor: 'var(--erp-border)' }}
        className={`flex ${singleRow ? 'flex-nowrap' : 'flex-wrap'} items-center gap-1 border-b`}
      >
        {visibleTabs.map(renderTabButton)}

        {overflowTabs.length > 0 && (
          <div className="relative shrink-0 ml-auto" ref={moreRef}>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              style={
                activeOverflow
                  ? { borderColor: 'var(--erp-primary)', color: 'var(--erp-primary-text)', backgroundColor: 'var(--erp-primary-soft)' }
                  : { borderColor: 'transparent', color: 'var(--erp-text-muted)' }
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 my-1 rounded-[7px] border-b-2 text-[13px] font-medium hover:bg-[var(--erp-surface-muted)] hover:text-[var(--erp-text)] transition-colors whitespace-nowrap"
            >
              <span>{activeOverflow ? activeOverflow.label : 'More'}</span>
              <span className="text-[11px] opacity-75 tabular-nums">({overflowTabs.length})</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>

            {moreOpen && (
              <div
                role="menu"
                style={{
                  backgroundColor: 'var(--erp-surface)',
                  borderColor: 'var(--erp-border)',
                  boxShadow: '0 12px 32px rgba(15, 23, 42, 0.16)',
                }}
                className="absolute right-0 top-full mt-1.5 w-56 rounded-[10px] border p-1.5 z-50"
              >
                {overflowTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onChange(tab.id);
                        setMoreOpen(false);
                      }}
                      style={
                        active
                          ? { backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }
                          : { color: 'var(--erp-text)' }
                      }
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[7px] text-[13px] font-medium hover:bg-[var(--erp-surface-muted)] transition-colors text-left"
                    >
                      <span className="flex items-center gap-2 min-w-0 truncate">
                        {Icon && <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />}
                        <span className="truncate">{tab.label}</span>
                      </span>
                      {active ? <Check className="w-3.5 h-3.5 shrink-0" /> : null}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

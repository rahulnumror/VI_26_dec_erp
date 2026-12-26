import React from 'react';
import { Check } from 'lucide-react';

/**
 * Odoo / SAP Fiori-style horizontal lifecycle statusbar.
 */
export function WorkflowStepper({
  steps = [],
  currentStep,
  onStepClick,
  className = '',
}) {
  const norm = String(currentStep || '').toUpperCase();
  const activeIdx = steps.findIndex((s) => String(typeof s === 'string' ? s : s.id).toUpperCase() === norm);

  return (
    <div
      style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)' }}
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-[8px] border ${className}`}
    >
      {steps.map((raw, idx) => {
        const id = typeof raw === 'string' ? raw : raw.id;
        const label =
          typeof raw === 'string'
            ? raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
            : raw.label;
        const isCurrent = idx === activeIdx;
        const isDone = activeIdx > -1 && idx < activeIdx;
        const clickable = Boolean(onStepClick && !isCurrent);

        return (
          <button
            key={id}
            type="button"
            disabled={!clickable}
            onClick={() => clickable && onStepClick(id)}
            style={
              isCurrent
                ? { backgroundColor: 'var(--erp-primary)', color: '#ffffff' }
                : isDone
                ? { backgroundColor: 'var(--erp-success-soft)', color: 'var(--erp-success-text)' }
                : { color: 'var(--erp-text-muted)' }
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-[11px] font-semibold transition-all whitespace-nowrap ${
              clickable ? 'hover:bg-[var(--erp-surface)] cursor-pointer' : 'cursor-default'
            }`}
          >
            {isDone && <Check className="w-3 h-3 shrink-0" />}
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

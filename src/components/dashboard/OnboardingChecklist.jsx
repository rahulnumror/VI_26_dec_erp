import React, { useState, useEffect } from 'react';
import { CheckCircle2, Circle, Sparkles, X, ArrowRight } from 'lucide-react';
import api from '../../services/api';

const DISMISS_KEY = 'erp_onboarding_dismissed_v1';

export default function OnboardingChecklist({ onNavigate }) {
  const [status, setStatus] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === 'true'; } catch { return false; }
  });

  useEffect(() => {
    if (dismissed) return;
    let mounted = true;
    api.getOnboardingStatus().then((res) => {
      if (mounted && res && Array.isArray(res.steps)) {
        setStatus(res);
        setExpanded(!res.all_done);
      }
    });
    return () => { mounted = false; };
  }, [dismissed]);

  if (dismissed || !status) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(DISMISS_KEY, 'true'); } catch {}
  };

  if (status.all_done && !expanded) {
    return (
      <div
        style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-success-soft)' }}
        className="no-print rounded-[10px] border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--erp-success-text)' }}>
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>ERP setup complete — all {status.total} milestones are live.</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="text-[11px] font-semibold underline hover:opacity-80"
            style={{ color: 'var(--erp-success-text)' }}
          >
            View checklist
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss setup checklist"
            className="p-0.5 rounded hover:bg-black/5"
            style={{ color: 'var(--erp-success-text)' }}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface)' }}
      className="no-print erp-card p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div
            className="w-7 h-7 rounded-[8px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
          >
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-[13px] font-bold leading-tight" style={{ color: 'var(--erp-text)' }}>
              ERP Setup Readiness
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--erp-text-muted)' }}>
              {status.completed} of {status.total} milestones live ({status.percent}%)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="w-28 h-2 rounded-full overflow-hidden hidden sm:block" style={{ backgroundColor: 'var(--erp-neutral-soft)' }}>
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${status.percent}%`, backgroundColor: status.all_done ? 'var(--erp-success)' : 'var(--erp-primary)' }}
            />
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss setup checklist"
            className="p-1 rounded hover:bg-[var(--erp-surface-muted)] transition-colors"
            style={{ color: 'var(--erp-text-muted)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {status.steps.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onNavigate?.(s.target, s.sub_tab)}
            style={{
              borderColor: 'var(--erp-border)',
              backgroundColor: s.done ? 'var(--erp-success-soft)' : 'var(--erp-surface-muted)',
            }}
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] border text-left hover:border-[var(--erp-primary)] transition-colors"
          >
            <span className="flex items-center gap-2 min-w-0">
              {s.done ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--erp-success-text)' }} />
              ) : (
                <Circle className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--erp-text-muted)' }} />
              )}
              <span className="min-w-0">
                <span className="block text-[11.5px] font-semibold truncate" style={{ color: 'var(--erp-text)' }}>
                  {s.label}
                </span>
                {s.detail && (
                  <span className="block text-[10px]" style={{ color: 'var(--erp-text-muted)' }}>
                    {s.detail}
                  </span>
                )}
              </span>
            </span>
            <ArrowRight className="w-3 h-3 shrink-0 opacity-60" style={{ color: 'var(--erp-text-muted)' }} />
          </button>
        ))}
      </div>
    </div>
  );
}

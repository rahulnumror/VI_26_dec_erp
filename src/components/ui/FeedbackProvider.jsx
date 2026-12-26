import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  Sparkles,
  X,
  ShieldAlert,
  Copy,
  Check,
} from 'lucide-react';
import { Modal } from './Modal';
import { Button } from './Button';

const FeedbackContext = createContext(null);

const TOAST_META = {
  success: {
    label: 'Success',
    icon: CheckCircle2,
    bg: 'var(--erp-success-soft)',
    fg: 'var(--erp-success-text)',
    bar: 'var(--erp-success)',
  },
  error: {
    label: 'Action Failed',
    icon: AlertCircle,
    bg: 'var(--erp-danger-soft)',
    fg: 'var(--erp-danger-text)',
    bar: 'var(--erp-danger)',
  },
  warning: {
    label: 'Heads Up',
    icon: AlertTriangle,
    bg: 'var(--erp-warning-soft)',
    fg: 'var(--erp-warning-text)',
    bar: 'var(--erp-warning)',
  },
  ai: {
    label: 'AI Assistant',
    icon: Sparkles,
    bg: 'color-mix(in srgb, var(--erp-primary) 14%, transparent)',
    fg: 'var(--erp-primary-text)',
    bar: 'linear-gradient(90deg, #6366f1 0%, var(--erp-primary) 100%)',
  },
  info: {
    label: 'Notice',
    icon: Info,
    bg: 'var(--erp-info-soft)',
    fg: 'var(--erp-info-text)',
    bar: 'var(--erp-info)',
  },
};

function ToastItem({ item, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const [copied, setCopied] = useState(false);
  const remainingRef = useRef(item.durationMs);
  const startedAtRef = useRef(Date.now());
  const timerRef = useRef(null);

  useEffect(() => {
    if (!item.durationMs || item.durationMs <= 0) return undefined;
    if (paused) {
      if (timerRef.current) clearTimeout(timerRef.current);
      remainingRef.current = Math.max(400, remainingRef.current - (Date.now() - startedAtRef.current));
      return undefined;
    }
    startedAtRef.current = Date.now();
    timerRef.current = setTimeout(() => onDismiss(item.id), remainingRef.current);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [paused, item.id, item.durationMs, onDismiss]);

  const meta = TOAST_META[item.type] || TOAST_META.info;
  const Icon = meta.icon;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(item.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="status"
      aria-live={item.type === 'error' ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      style={{
        backgroundColor: 'color-mix(in srgb, var(--erp-surface) 92%, transparent)',
        borderColor: item.type === 'ai' ? 'color-mix(in srgb, var(--erp-primary) 42%, var(--erp-border))' : 'var(--erp-border)',
        boxShadow: '0 18px 42px rgba(15, 23, 42, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.12)',
      }}
      className="pointer-events-auto backdrop-blur-xl border rounded-[13px] overflow-hidden relative erp-toast-panel"
    >
      <div className="p-3.5 flex items-start gap-3">
        <div
          className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0 mt-0.5"
          style={{ backgroundColor: meta.bg, color: meta.fg }}
        >
          <Icon className="w-4 h-4" />
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: meta.fg }}>
              {item.title || meta.label}
            </span>
            <div className="flex items-center gap-0.5">
              {item.type === 'error' && (
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Copy error message"
                  aria-label="Copy error message"
                  style={{ color: 'var(--erp-text-muted)' }}
                  className="p-1 rounded hover:bg-[var(--erp-surface-muted)] transition-colors"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                </button>
              )}
              <button
                type="button"
                onClick={() => onDismiss(item.id)}
                aria-label="Dismiss notification"
                style={{ color: 'var(--erp-text-muted)' }}
                className="p-1 rounded hover:bg-[var(--erp-surface-muted)] transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <p className="text-xs leading-relaxed break-words" style={{ color: 'var(--erp-text)' }}>
            {item.message}
          </p>

          {item.actionLabel && typeof item.onAction === 'function' && (
            <button
              type="button"
              onClick={() => {
                item.onAction();
                onDismiss(item.id);
              }}
              style={{ color: 'var(--erp-primary-text)', backgroundColor: 'var(--erp-primary-soft)' }}
              className="mt-1 inline-flex items-center px-2.5 py-1 rounded-[6px] text-[11px] font-bold hover:opacity-85 transition-opacity"
            >
              {item.actionLabel}
            </button>
          )}
        </div>
      </div>

      {/* Smooth auto-dismiss countdown progress bar (pauses on hover) */}
      {item.durationMs > 0 && (
        <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--erp-neutral-soft)' }}>
          <div
            className="h-full erp-toast-progress"
            style={{
              background: meta.bar,
              animationDuration: `${item.durationMs}ms`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </div>
  );
}

export function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const resolverRef = useRef(null);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((type, message, optionsOrDuration = 4200) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const opts =
      typeof optionsOrDuration === 'number'
        ? { durationMs: optionsOrDuration }
        : optionsOrDuration || {};
    const durationMs = opts.durationMs ?? (type === 'error' ? 6000 : 4200);
    setToasts((prev) => [
      ...prev.slice(-3),
      {
        id,
        type,
        message,
        title: opts.title,
        actionLabel: opts.actionLabel,
        onAction: opts.onAction,
        durationMs,
      },
    ]);
    return id;
  }, []);

  const confirm = useCallback(({
    title = 'Confirm action',
    message = 'Are you sure you want to continue?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'danger',
    hint = null,
    singleButton = false,
  } = {}) => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setConfirmState({ title, message, confirmLabel, cancelLabel, tone, hint, singleButton });
    });
  }, []);

  const alert = useCallback((opts = {}) => {
    return confirm({
      tone: 'ai',
      confirmLabel: 'Got it',
      singleButton: true,
      ...opts,
    });
  }, [confirm]);

  const closeConfirm = (accepted) => {
    const fn = resolverRef.current;
    resolverRef.current = null;
    setConfirmState(null);
    if (fn) fn(accepted);
  };

  useEffect(() => {
    if (!confirmState) return undefined;
    const onEnter = (e) => {
      if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        closeConfirm(true);
      }
    };
    window.addEventListener('keydown', onEnter);
    return () => window.removeEventListener('keydown', onEnter);
  }, [confirmState]);

  const dialogTone = confirmState?.tone || 'danger';
  const DialogIcon =
    dialogTone === 'danger'
      ? ShieldAlert
      : dialogTone === 'warning'
      ? AlertTriangle
      : dialogTone === 'ai'
      ? Sparkles
      : dialogTone === 'success'
      ? CheckCircle2
      : Info;
  const dialogMeta =
    dialogTone === 'danger'
      ? { bg: 'var(--erp-danger-soft)', fg: 'var(--erp-danger-text)' }
      : dialogTone === 'warning'
      ? { bg: 'var(--erp-warning-soft)', fg: 'var(--erp-warning-text)' }
      : dialogTone === 'ai'
      ? { bg: 'color-mix(in srgb, var(--erp-primary) 14%, transparent)', fg: 'var(--erp-primary-text)' }
      : dialogTone === 'success'
      ? { bg: 'var(--erp-success-soft)', fg: 'var(--erp-success-text)' }
      : { bg: 'var(--erp-info-soft)', fg: 'var(--erp-info-text)' };

  return (
    <FeedbackContext.Provider
      value={{
        toast,
        success: (msg, opts) => toast('success', msg, opts),
        error: (msg, opts) => toast('error', msg, opts),
        warning: (msg, opts) => toast('warning', msg, opts),
        info: (msg, opts) => toast('info', msg, opts),
        ai: (msg, opts) => toast('ai', msg, opts),
        confirm,
        alert,
      }}
    >
      {children}

      {/* Top-right below Navbar (never blocks header controls or bottom-right AI Copilot pill) */}
      {toasts.length > 0 && (
        <div className="fixed top-[68px] right-4 z-[300] flex flex-col gap-2.5 w-[356px] max-w-[calc(100vw-2rem)] no-print pointer-events-none">
          {toasts.map((t) => (
            <ToastItem key={t.id} item={t} onDismiss={dismissToast} />
          ))}
        </div>
      )}

      {/* Rich Accessible Confirm / AI Alert Dialog */}
      <Modal
        open={Boolean(confirmState)}
        onClose={() => closeConfirm(false)}
        size="sm"
        tone={dialogTone === 'ai' ? 'ai' : undefined}
        footer={
          <>
            {!confirmState?.singleButton && (
              <Button variant="secondary" onClick={() => closeConfirm(false)}>
                {confirmState?.cancelLabel || 'Cancel'}
              </Button>
            )}
            <Button
              variant={dialogTone === 'danger' ? 'danger' : 'primary'}
              onClick={() => closeConfirm(true)}
            >
              {confirmState?.confirmLabel || 'Confirm'}
            </Button>
          </>
        }
      >
        <div className="flex flex-col items-center text-center py-2 space-y-3">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm"
            style={{ backgroundColor: dialogMeta.bg, color: dialogMeta.fg }}
          >
            <DialogIcon className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-[15px] font-display font-bold leading-snug" style={{ color: 'var(--erp-text)' }}>
              {confirmState?.title}
            </h3>
            <p className="text-xs leading-relaxed max-w-[300px]" style={{ color: 'var(--erp-text-muted)' }}>
              {confirmState?.message}
            </p>
          </div>
          {confirmState?.hint && (
            <div
              style={{ backgroundColor: dialogMeta.bg, color: dialogMeta.fg }}
              className="w-full rounded-[9px] px-3 py-2 text-[11px] font-medium text-left flex items-start gap-2"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{confirmState.hint}</span>
            </div>
          )}
        </div>
      </Modal>
    </FeedbackContext.Provider>
  );
}

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error('useFeedback must be used within FeedbackProvider');
  }
  return ctx;
}

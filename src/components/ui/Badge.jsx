import React from 'react';

const TONE_MAP = {
  // Positive
  PAID: 'success',
  APPROVED: 'success',
  ACTIVE: 'success',
  VERIFIED: 'success',
  COMPLETED: 'success',
  CLOSED: 'success',
  DELIVERED: 'success',
  FULLY_DELIVERED: 'success',
  FULLY_RECEIVED: 'success',
  DISBURSED: 'success',
  RESOLVED: 'success',
  COMPLIANT: 'success',
  ACCEPTED: 'success',
  PRESENT: 'success',
  MATCHED: 'success',
  // Warning
  PENDING: 'warning',
  PENDING_APPROVAL: 'warning',
  PARTIALLY_PAID: 'warning',
  PARTIALLY_DELIVERED: 'warning',
  PARTIALLY_RECEIVED: 'warning',
  IN_PROGRESS: 'warning',
  IN_REVIEW: 'warning',
  LATE: 'warning',
  LEAVE: 'warning',
  HALF_DAY: 'warning',
  ON_HOLD: 'warning',
  DUE_SOON: 'warning',
  // Danger
  REJECTED: 'danger',
  CANCELLED: 'danger',
  OVERDUE: 'danger',
  FAILED: 'danger',
  INACTIVE: 'danger',
  ABSENT: 'danger',
  EXPIRED: 'danger',
  MISMATCH: 'danger',
  URGENT: 'danger',
  HIGH: 'danger',
  // Info
  SUBMITTED: 'info',
  CONFIRMED: 'info',
  INVOICED: 'info',
  SENT: 'info',
  IN_TRANSIT: 'info',
  SHIPPED: 'info',
  OPEN: 'info',
  ASSIGNED: 'info',
  // Neutral
  DRAFT: 'neutral',
  ARCHIVED: 'neutral',
  LOW: 'neutral',
};

const TONE_STYLES = {
  success: { backgroundColor: 'var(--erp-success-soft)', color: 'var(--erp-success-text)', dot: 'var(--erp-success)' },
  warning: { backgroundColor: 'var(--erp-warning-soft)', color: 'var(--erp-warning-text)', dot: 'var(--erp-warning)' },
  danger: { backgroundColor: 'var(--erp-danger-soft)', color: 'var(--erp-danger-text)', dot: 'var(--erp-danger)' },
  info: { backgroundColor: 'var(--erp-info-soft)', color: 'var(--erp-info-text)', dot: 'var(--erp-info)' },
  neutral: { backgroundColor: 'var(--erp-neutral-soft)', color: 'var(--erp-neutral-text)', dot: 'var(--erp-neutral)' },
  primary: { backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)', dot: 'var(--erp-primary)' },
};

export function Badge({ children, tone = 'neutral', dot = false, className = '' }) {
  const s = TONE_STYLES[tone] || TONE_STYLES.neutral;
  return (
    <span
      style={{ backgroundColor: s.backgroundColor, color: s.color }}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-tight whitespace-nowrap ${className}`}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: s.dot }} />}
      {children}
    </span>
  );
}

export function StatusPill({ status, label, className = '' }) {
  const raw = String(status || 'DRAFT').trim().toUpperCase();
  const tone = TONE_MAP[raw] || 'neutral';
  const text = label || raw.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  return (
    <Badge tone={tone} dot className={className}>
      {text}
    </Badge>
  );
}

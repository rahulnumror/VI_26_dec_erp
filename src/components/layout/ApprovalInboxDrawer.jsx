import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  ExternalLink,
  RefreshCw,
  FileText,
  ShoppingCart,
  CalendarClock,
  Ship,
  Eye,
  Inbox,
} from 'lucide-react';
import api from '../../services/api';
import { useCurrency } from '../../context/CurrencyContext';
import { useAuth } from '../../context/AuthContext';
import { Drawer, Badge, Button, useFeedback } from '../ui';

const TYPE_META = {
  sales_order: { label: 'Sales Order', icon: FileText, tone: 'primary' },
  purchase_order: { label: 'Purchase Order', icon: ShoppingCart, tone: 'warning' },
  leave_request: { label: 'Leave Request', icon: CalendarClock, tone: 'info' },
  container: { label: 'Customs', icon: Ship, tone: 'warning' },
  customs_clearance: { label: 'Customs Hold', icon: Ship, tone: 'danger' },
};

export default function ApprovalInboxDrawer({
  isOpen,
  onClose,
  onNavigate,
  onOpenPreview,
  onInboxChanged,
}) {
  const { formatInDisplay } = useCurrency();
  const { hasPermission } = useAuth();
  const feedback = useFeedback();
  const canAct = hasPermission('APPROVAL_INBOX_ACTION');
  const canPreview = hasPermission('RECORD_DRAWER_ACCESS');

  const [data, setData] = useState({ total: 0, counts: {}, items: [], currency: 'USD' });
  const [filter, setFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [comments, setComments] = useState({});

  const loadInbox = useCallback(async () => {
    setLoading(true);
    const res = await api.getApprovalInbox();
    if (res && Array.isArray(res.items)) {
      setData(res);
      if (typeof onInboxChanged === 'function') onInboxChanged(res.total || 0);
    }
    setLoading(false);
  }, [onInboxChanged]);

  useEffect(() => {
    if (isOpen) loadInbox();
  }, [isOpen, loadInbox]);

  const handleAction = async (item, decision) => {
    setBusyId(`${item.id}-${decision}`);
    const res = await api.takeApprovalAction({
      entity_type: item.entity_type,
      entity_id: item.entity_id,
      decision,
      comment: comments[item.id] || '',
    });
    setBusyId(null);
    if (res && res.new_status) {
      feedback.success(`${item.code} → ${res.new_status}`);
      setComments((prev) => ({ ...prev, [item.id]: '' }));
      await loadInbox();
    } else {
      feedback.error('Action failed or insufficient permission');
    }
  };

  const filtered =
    filter === 'ALL'
      ? data.items
      : filter === 'container'
      ? data.items.filter((i) => i.entity_type === 'container' || i.entity_type === 'customs_clearance')
      : data.items.filter((i) => i.entity_type === filter);

  return (
    <Drawer
      open={isOpen}
      onClose={onClose}
      title="Approval & Alerts Inbox"
      subtitle={`${data.total || 0} pending items across Sales, Procurement, HR & Customs`}
      size="md"
    >
      <div className="space-y-4">
        {/* Filter chips + refresh */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'ALL', label: `All (${data.total || 0})` },
              { id: 'sales_order', label: `SO (${data.counts?.sales_order || 0})` },
              { id: 'purchase_order', label: `PO (${data.counts?.purchase_order || 0})` },
              { id: 'leave_request', label: `Leave (${data.counts?.leave_request || 0})` },
              { id: 'container', label: `Customs (${data.counts?.container || 0})` },
            ].map((chip) => {
              const active = filter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilter(chip.id)}
                  style={
                    active
                      ? { backgroundColor: 'var(--erp-primary)', color: '#ffffff' }
                      : { backgroundColor: 'var(--erp-surface-muted)', color: 'var(--erp-text-muted)' }
                  }
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors"
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={loadInbox} loading={loading}>
            Refresh
          </Button>
        </div>

        {/* Queue items */}
        {loading && !data.items.length ? (
          <div className="py-12 text-center text-xs" style={{ color: 'var(--erp-text-muted)' }}>
            Loading live approvals…
          </div>
        ) : filtered.length === 0 ? (
          <div
            className="py-12 text-center rounded-[10px] border space-y-2"
            style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
          >
            <Inbox className="w-8 h-8 mx-auto opacity-50" style={{ color: 'var(--erp-success)' }} />
            <p className="text-sm font-semibold" style={{ color: 'var(--erp-text)' }}>
              All caught up!
            </p>
            <p className="text-xs" style={{ color: 'var(--erp-text-muted)' }}>
              No pending items in this queue right now.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((item) => {
              const meta = TYPE_META[item.entity_type] || { label: item.entity_type, icon: FileText, tone: 'neutral' };
              const Icon = meta.icon;
              return (
                <div
                  key={item.id}
                  style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface)' }}
                  className="rounded-[10px] border p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0"
                        style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold truncate" style={{ color: 'var(--erp-text)' }}>
                            {item.title}
                          </span>
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                        </div>
                        <p className="text-[11.5px] mt-0.5 truncate" style={{ color: 'var(--erp-text-muted)' }}>
                          {item.subtitle}
                        </p>
                        <p className="text-[10.5px] mt-0.5 tabular-nums" style={{ color: 'var(--erp-text-muted)' }}>
                          {item.date || '—'} · Status: {item.status}
                        </p>
                      </div>
                    </div>
                    {item.amount_base !== null && (
                      <div className="text-right shrink-0">
                        <div className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--erp-text)' }}>
                          {formatInDisplay(item.amount_base, item.base_currency || 'USD')}
                        </div>
                      </div>
                    )}
                  </div>

                  {canAct && (
                    <input
                      type="text"
                      value={comments[item.id] || ''}
                      onChange={(e) => setComments((prev) => ({ ...prev, [item.id]: e.target.value }))}
                      placeholder="Optional approval note (use @name to mention)…"
                      style={{
                        backgroundColor: 'var(--erp-surface-muted)',
                        borderColor: 'var(--erp-border)',
                        color: 'var(--erp-text)',
                      }}
                      className="w-full border rounded-[6px] px-2.5 py-1.5 text-[11px] focus:outline-none"
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1.5">
                      {canPreview && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Eye}
                          onClick={() => onOpenPreview?.({ entityType: item.entity_type, entityId: item.entity_id })}
                        >
                          Quick View
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={ExternalLink}
                        onClick={() => {
                          onNavigate?.(item.target_tab, item.target_sub_tab);
                          onClose();
                        }}
                      >
                        Open Module
                      </Button>
                    </div>
                    {canAct && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={XCircle}
                          loading={busyId === `${item.id}-REJECT`}
                          onClick={() => handleAction(item, 'REJECT')}
                        >
                          Reject
                        </Button>
                        <Button
                          size="sm"
                          icon={CheckCircle2}
                          loading={busyId === `${item.id}-APPROVE`}
                          onClick={() => handleAction(item, 'APPROVE')}
                        >
                          {item.entity_type === 'container' ? 'Clear' : 'Approve'}
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Drawer>
  );
}

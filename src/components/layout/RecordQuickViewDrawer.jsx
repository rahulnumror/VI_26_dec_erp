import React, { useState, useEffect, useCallback } from 'react';
import { Send, MessageSquare, ExternalLink, Download, Clock } from 'lucide-react';
import api from '../../services/api';
import { useCurrency } from '../../context/CurrencyContext';
import { useAuth } from '../../context/AuthContext';
import { Drawer, Badge, Button, useFeedback } from '../ui';

export default function RecordQuickViewDrawer({ target, onClose, onNavigate }) {
  const { formatInDisplay } = useCurrency();
  const { hasPermission } = useAuth();
  const feedback = useFeedback();
  const canViewActivity = hasPermission('ACTIVITY_TIMELINE_ACCESS');
  const canPostActivity = hasPermission('ACTIVITY_TIMELINE_CREATE');

  const [record, setRecord] = useState(null);
  const [activity, setActivity] = useState([]);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [posting, setPosting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!target?.entityType || !target?.entityId) return;
    setLoading(true);
    const [recRes, actRes] = await Promise.allSettled([
      api.getRecordPreview(target.entityType, target.entityId),
      canViewActivity ? api.getRecordActivity(target.entityType, target.entityId) : Promise.resolve([]),
    ]);
    if (recRes.status === 'fulfilled' && recRes.value) setRecord(recRes.value);
    if (actRes.status === 'fulfilled' && Array.isArray(actRes.value)) setActivity(actRes.value);
    setLoading(false);
  }, [target, canViewActivity]);

  useEffect(() => {
    if (target) loadAll();
    else {
      setRecord(null);
      setActivity([]);
    }
  }, [target, loadAll]);

  const handlePostNote = async () => {
    if (!note.trim() || !target) return;
    setPosting(true);
    const res = await api.postRecordActivity({
      entity_type: target.entityType,
      entity_id: target.entityId,
      message: note.trim(),
    });
    setPosting(false);
    if (res && res.id) {
      setNote('');
      feedback.success('Note added to activity timeline');
      setActivity((prev) => [res, ...prev]);
    } else {
      feedback.error('Could not post note');
    }
  };

  return (
    <Drawer
      open={Boolean(target)}
      onClose={onClose}
      title={record ? `${record.code}` : 'Record Quick View'}
      subtitle={record ? `${record.title} · ${record.date || ''}` : 'Loading snapshot…'}
      size="md"
    >
      {loading && !record ? (
        <div className="py-12 text-center text-xs" style={{ color: 'var(--erp-text-muted)' }}>
          Loading record preview…
        </div>
      ) : !record ? (
        <div className="py-12 text-center text-xs" style={{ color: 'var(--erp-text-muted)' }}>
          Record preview unavailable.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Status + Amount Summary */}
          <div
            style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
            className="rounded-[10px] border p-4 flex items-center justify-between gap-3"
          >
            <div className="space-y-1">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                Current Status
              </div>
              <Badge tone={/APPROV|CONFIRM|CLEAR|PAID/.test(record.status) ? 'success' : /CANCEL|REJECT/.test(record.status) ? 'danger' : 'warning'} dot>
                {record.status}
              </Badge>
            </div>
            {record.total !== null && record.total !== undefined && (
              <div className="text-right">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                  Total Value
                </div>
                <div className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--erp-text)' }}>
                  {formatInDisplay(record.total, record.currency || 'USD')}
                </div>
              </div>
            )}
          </div>

          {/* Metadata Fields */}
          <div className="grid grid-cols-2 gap-3">
            {(record.meta || []).map((m) => (
              <div
                key={m.label}
                style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface)' }}
                className="rounded-[8px] border px-3 py-2"
              >
                <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                  {m.label}
                </div>
                <div className="text-xs font-semibold mt-0.5 truncate" style={{ color: 'var(--erp-text)' }}>
                  {m.value}
                </div>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            {record.pdf_url && (
              <Button
                variant="secondary"
                size="sm"
                icon={Download}
                onClick={async () => {
                  const res = await api.downloadPdf(record.pdf_url, `${record.code}.pdf`);
                  if (!res.ok) feedback.error(res.error || 'PDF download failed');
                }}
              >
                Download PDF
              </Button>
            )}
            <Button
              size="sm"
              icon={ExternalLink}
              onClick={() => {
                onNavigate?.(record.target_tab, record.target_sub_tab);
                onClose();
              }}
            >
              Open Full Module
            </Button>
          </div>

          {/* Embedded Activity Timeline / Chatter (#9) */}
          {canViewActivity && (
            <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--erp-border)' }}>
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4" style={{ color: 'var(--erp-primary)' }} />
                <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--erp-text)' }}>
                  Activity Timeline &amp; Notes
                </h3>
                <span className="text-[10.5px] tabular-nums ml-auto" style={{ color: 'var(--erp-text-muted)' }}>
                  {activity.length} entries
                </span>
              </div>

              {canPostActivity && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handlePostNote()}
                    placeholder="Add internal note or @mention a colleague…"
                    style={{
                      backgroundColor: 'var(--erp-surface-muted)',
                      borderColor: 'var(--erp-border)',
                      color: 'var(--erp-text)',
                    }}
                    className="flex-1 border rounded-[8px] px-3 py-2 text-xs focus:outline-none"
                  />
                  <Button size="sm" icon={Send} loading={posting} onClick={handlePostNote}>
                    Post
                  </Button>
                </div>
              )}

              {activity.length === 0 ? (
                <p className="text-xs py-4 text-center rounded-[8px] border" style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}>
                  No notes or approval events recorded yet.
                </p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {activity.map((ev) => (
                    <div
                      key={ev.id}
                      style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
                      className="rounded-[8px] border p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="font-bold" style={{ color: 'var(--erp-text)' }}>
                          {ev.author_name} <span className="font-normal opacity-75">({ev.author_role || 'USER'})</span>
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums" style={{ color: 'var(--erp-text-muted)' }}>
                          <Clock className="w-2.5 h-2.5" />
                          {String(ev.created_at || '').slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--erp-text)' }}>
                        {ev.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

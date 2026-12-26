import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Lightbulb,
  BookOpen,
  Save,
  X,
  Search,
  RefreshCw,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useFeedback, Button, Badge } from '../ui';

const STATUS_META = {
  IDEA: { label: 'Idea', tone: 'neutral' },
  PLANNED: { label: 'Planned', tone: 'info' },
  IN_PROGRESS: { label: 'In Progress', tone: 'warning' },
  DONE: { label: 'Done', tone: 'success' },
};

const PRIORITY_META = {
  LOW: { label: 'Low', tone: 'neutral' },
  MEDIUM: { label: 'Medium', tone: 'warning' },
  HIGH: { label: 'High', tone: 'danger' },
};

const AREAS = ['UI / UX', 'Dashboard & BI', 'Sidebar & Nav', 'Finance & FX', 'Backend & DB', 'RBAC & Security', 'DevOps & QA', 'Low-Code Studio'];

export default function EnhancementPlansPanel() {
  const { hasPermission } = useAuth();
  const feedback = useFeedback();
  const canEdit = hasPermission('LOW_CODE_EDIT') || hasPermission('DOCS_ACCESS');

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    area: 'UI / UX',
    priority: 'MEDIUM',
    status: 'IDEA',
    description: '',
    learning_notes: '',
  });

  const loadPlans = useCallback(async () => {
    setLoading(true);
    const list = await api.getEnhancementPlans();
    setItems(Array.isArray(list) ? list : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const resetForm = () => {
    setForm({
      title: '',
      area: 'UI / UX',
      priority: 'MEDIUM',
      status: 'IDEA',
      description: '',
      learning_notes: '',
    });
    setEditingId(null);
    setShowForm(false);
  };

  const handleEdit = (item) => {
    setForm({
      title: item.title || '',
      area: item.area || 'UI / UX',
      priority: item.priority || 'MEDIUM',
      status: item.status || 'IDEA',
      description: item.description || '',
      learning_notes: item.learning_notes || '',
    });
    setEditingId(item.id);
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      feedback.error('Please enter a title for the enhancement plan.');
      return;
    }
    setSaving(true);
    const res = editingId
      ? await api.updateEnhancementPlan(editingId, form)
      : await api.createEnhancementPlan(form);
    setSaving(false);
    if (res && res.id) {
      feedback.success(editingId ? 'Enhancement plan updated.' : 'Enhancement plan saved.');
      resetForm();
      await loadPlans();
    } else {
      feedback.error('Could not save enhancement plan.');
    }
  };

  const handleQuickStatus = async (item, status) => {
    const res = await api.updateEnhancementPlan(item.id, { status });
    if (res && res.id) {
      setItems((prev) => prev.map((x) => (x.id === item.id ? res : x)));
      feedback.success(`Status updated → ${STATUS_META[status]?.label || status}`);
    }
  };

  const handleDelete = async (item) => {
    const ok = await feedback.confirm({
      title: 'Delete enhancement plan?',
      message: `Remove "${item.title}" and its dev learning notes?`,
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const res = await api.deleteEnhancementPlan(item.id);
    if (res) {
      setItems((prev) => prev.filter((x) => x.id !== item.id));
      feedback.success('Enhancement plan removed.');
    }
  };

  const filtered = useMemo(() => {
    return items.filter((it) => {
      if (filterStatus !== 'ALL' && it.status !== filterStatus) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          String(it.title || '').toLowerCase().includes(q) ||
          String(it.description || '').toLowerCase().includes(q) ||
          String(it.learning_notes || '').toLowerCase().includes(q) ||
          String(it.area || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, filterStatus, search]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div
        className="rounded-2xl border p-5 flex flex-wrap items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
      >
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
          >
            <Lightbulb className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold" style={{ color: 'var(--erp-text)' }}>
              Enhancement Plans &amp; Dev Learning Log
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>
              Capture upcoming UI/UX &amp; architecture ideas, track progress, and record technical lessons learned (saved live in DuckDB).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadPlans} loading={loading}>
            Refresh
          </Button>
          {canEdit && (
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                if (showForm && !editingId) resetForm();
                else {
                  setEditingId(null);
                  setForm({ title: '', area: 'UI / UX', priority: 'MEDIUM', status: 'IDEA', description: '', learning_notes: '' });
                  setShowForm(true);
                }
              }}
            >
              Add Enhancement Plan
            </Button>
          )}
        </div>
      </div>

      {/* Add / Edit Editor Form */}
      {showForm && canEdit && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-primary)' }}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold" style={{ color: 'var(--erp-text)' }}>
              {editingId ? 'Edit Enhancement Plan' : 'New Enhancement Plan & Learning Note'}
            </h3>
            <button type="button" onClick={resetForm} className="p-1 rounded hover:bg-[var(--erp-surface-muted)]" style={{ color: 'var(--erp-text-muted)' }}>
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6">
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                Enhancement Title *
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Add inline bulk editing on Sales Orders"
                style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                className="w-full border rounded-[8px] px-3 py-2 text-xs focus:outline-none focus:border-[var(--erp-primary)]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                Area / Module
              </label>
              <select
                value={form.area}
                onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                className="w-full border rounded-[8px] px-2.5 py-2 text-xs focus:outline-none"
              >
                {AREAS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                Priority
              </label>
              <select
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
                style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                className="w-full border rounded-[8px] px-2.5 py-2 text-xs focus:outline-none"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                className="w-full border rounded-[8px] px-2.5 py-2 text-xs focus:outline-none"
              >
                <option value="IDEA">Idea</option>
                <option value="PLANNED">Planned</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="DONE">Done</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                Plan / What to Build or Improve
              </label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Describe the goal, affected screens/endpoints, and acceptance criteria..."
                style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                className="w-full border rounded-[8px] px-3 py-2 text-xs focus:outline-none focus:border-[var(--erp-primary)]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                Dev Learning Notes / Lessons Learned
              </label>
              <textarea
                rows={4}
                value={form.learning_notes}
                onChange={(e) => setForm((f) => ({ ...f, learning_notes: e.target.value }))}
                placeholder="Write what you learned, edge cases discovered, or patterns to reuse later..."
                style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                className="w-full border rounded-[8px] px-3 py-2 text-xs focus:outline-none focus:border-[var(--erp-primary)]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={resetForm}>
              Cancel
            </Button>
            <Button type="submit" size="sm" icon={Save} loading={saving}>
              {editingId ? 'Save Changes' : 'Save Plan'}
            </Button>
          </div>
        </form>
      )}

      {/* Search & Status Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {['ALL', 'IDEA', 'PLANNED', 'IN_PROGRESS', 'DONE'].map((st) => {
            const active = filterStatus === st;
            const count = st === 'ALL' ? items.length : items.filter((i) => i.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                style={
                  active
                    ? { backgroundColor: 'var(--erp-primary)', color: '#ffffff' }
                    : { backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }
                }
                className="px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors"
              >
                {st === 'ALL' ? 'All' : STATUS_META[st]?.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--erp-text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter plans or notes…"
            style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
            className="w-full border rounded-[8px] pl-8 pr-3 py-1.5 text-xs focus:outline-none"
          />
        </div>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="py-16 text-center text-xs" style={{ color: 'var(--erp-text-muted)' }}>
          Loading enhancement plans…
        </div>
      ) : filtered.length === 0 ? (
        <div
          className="rounded-2xl border p-12 text-center space-y-2"
          style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
        >
          <BookOpen className="w-8 h-8 mx-auto opacity-40" style={{ color: 'var(--erp-primary)' }} />
          <p className="text-sm font-bold" style={{ color: 'var(--erp-text)' }}>No enhancement plans yet</p>
          <p className="text-xs" style={{ color: 'var(--erp-text-muted)' }}>
            Click “Add Enhancement Plan” above to start documenting ideas and dev learnings.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const st = STATUS_META[item.status] || STATUS_META.IDEA;
            const pr = PRIORITY_META[item.priority] || PRIORITY_META.MEDIUM;
            return (
              <div
                key={item.id}
                className="rounded-2xl border p-4 flex flex-col gap-3"
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={st.tone} dot>{st.label}</Badge>
                      <Badge tone={pr.tone}>{pr.label}</Badge>
                      <span
                        style={{ backgroundColor: 'var(--erp-neutral-soft)', color: 'var(--erp-text-muted)' }}
                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                      >
                        {item.area}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold leading-snug" style={{ color: 'var(--erp-text)' }}>
                      {item.title}
                    </h3>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        aria-label={`Edit ${item.title}`}
                        className="p-1.5 rounded-lg hover:bg-[var(--erp-surface-muted)]"
                        style={{ color: 'var(--erp-text-muted)' }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        aria-label={`Delete ${item.title}`}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {item.description && (
                  <p className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--erp-text)' }}>
                    {item.description}
                  </p>
                )}

                {item.learning_notes && (
                  <div
                    className="rounded-[10px] border px-3 py-2.5 space-y-1"
                    style={{ backgroundColor: 'var(--erp-primary-soft)', borderColor: 'color-mix(in srgb, var(--erp-primary) 20%, transparent)' }}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1" style={{ color: 'var(--erp-primary-text)' }}>
                      <BookOpen className="w-3 h-3" /> What We Learned
                    </div>
                    <p className="text-[11.5px] leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--erp-text)' }}>
                      {item.learning_notes}
                    </p>
                  </div>
                )}

                <div
                  className="mt-auto pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[10.5px]"
                  style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}
                >
                  <span>
                    {item.id} · {item.author_name || 'Developer'} · {String(item.updated_at || '').slice(0, 10)}
                  </span>
                  {canEdit && (
                    <select
                      value={item.status}
                      aria-label={`Change status for ${item.title}`}
                      onChange={(e) => handleQuickStatus(item, e.target.value)}
                      style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                      className="border rounded px-2 py-0.5 text-[10.5px] font-semibold"
                    >
                      <option value="IDEA">Idea</option>
                      <option value="PLANNED">Planned</option>
                      <option value="IN_PROGRESS">In Progress</option>
                      <option value="DONE">Done</option>
                    </select>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

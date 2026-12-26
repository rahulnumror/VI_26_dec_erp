import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Layers,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../ui';
import { evalCondition, computeAllFields, roleMatches } from '../../utils/lowCodeEngine';
import DynamicFieldInput, { StatusPill } from '../common/DynamicFieldInput';

export default function CustomAppRunnerView({ entityKey }) {
  const { user, normalizedRole } = useAuth();
  const feedback = useFeedback();
  const isAdmin =
    normalizedRole === 'ADMIN' ||
    normalizedRole === 'IV_ADMIN' ||
    String(user?.secondary_roles || '').toUpperCase().split(',').map((s) => s.trim()).some((s) => s === 'ADMIN' || s === 'IV_ADMIN');

  const [schema, setSchema] = useState(null);
  const [records, setRecords] = useState([]);
  const [lookupOptions, setLookupOptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [recordModal, setRecordModal] = useState(null);
  const [collapsedSecs, setCollapsedSecs] = useState({});
  const [toast, setToast] = useState(null);

  const notify = (type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const loadApp = useCallback(async () => {
    if (!entityKey) return;
    setLoading(true);
    setError('');
    const [sch, recs] = await Promise.all([
      api.getRuntimeSchema(entityKey),
      api.listBuilderRecords(entityKey),
    ]);
    if (!sch) {
      setError(api.lastError || 'This app is unavailable or restricted for your role.');
      setSchema(null);
      setRecords([]);
      setLoading(false);
      return;
    }
    setSchema(sch);
    setRecords(Array.isArray(recs) ? recs : []);
    const needed = new Set();
    (sch.layout?.sections || []).forEach((s) =>
      (s.subsections || []).forEach((sub) =>
        (sub.fields || []).forEach((f) => {
          if (f.type === 'relation' && f.lookup_source) needed.add(String(f.lookup_source).toLowerCase());
        })
      )
    );
    if (needed.size > 0) {
      const entries = await Promise.all(
        Array.from(needed).map(async (src) => [src, await api.fetchBuilderLookup(src, '', 150)])
      );
      setLookupOptions((prev) => {
        const next = { ...prev };
        entries.forEach(([src, rows]) => { next[src] = rows; });
        return next;
      });
    }
    setLoading(false);
  }, [entityKey]);

  useEffect(() => {
    loadApp();
  }, [loadApp]);

  const liveFields = useMemo(() => {
    const out = [];
    (schema?.layout?.sections || []).forEach((s) =>
      (s.subsections || []).forEach((sub) =>
        (sub.fields || []).forEach((f) => out.push(f))
      )
    );
    return out;
  }, [schema]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => {
      if (String(r.id || '').toLowerCase().includes(q)) return true;
      if (String(r.status || '').toLowerCase().includes(q)) return true;
      return JSON.stringify(r.data || {}).toLowerCase().includes(q);
    });
  }, [records, search]);

  const openCreate = () => {
    const init = {};
    liveFields.forEach((f) => {
      init[f.key] = f.type === 'checkbox' ? Boolean(f.default) : f.default ?? '';
    });
    setRecordModal({ mode: 'create', data: init, status: schema?.workflow?.initial_state || 'DRAFT' });
  };

  const openEdit = (rec) => {
    setRecordModal({ mode: 'edit', id: rec.id, data: { ...(rec.data || {}) }, status: rec.status });
  };

  const handleSave = async () => {
    if (!recordModal) return;
    const computedNow = computeAllFields(liveFields, recordModal.data);
    for (const f of liveFields) {
      if (f.type === 'computed') continue;
      if (f.required && evalCondition(f.visible_if, computedNow, recordModal.status)) {
        const val = recordModal.data[f.key];
        if (val === undefined || val === null || String(val).trim() === '') {
          return notify('error', `Required field "${f.label}" cannot be empty.`);
        }
      }
    }
    const res =
      recordModal.mode === 'create'
        ? await api.createBuilderRecord(entityKey, { variant_key: 'default', data: recordModal.data })
        : await api.updateBuilderRecord(entityKey, recordModal.id, { data: recordModal.data });
    if (!res) return notify('error', api.lastError || 'Failed to save record.');
    setRecordModal(null);
    await loadApp();
    notify('success', recordModal.mode === 'create' ? `Record ${res.id} created.` : 'Record updated.');
  };

  const handleDelete = async (id) => {
    const confirmed = await feedback.confirm({
      title: 'Delete Record',
      message: `Delete record ${id}?`,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    const ok = await api.deleteBuilderRecord(entityKey, id);
    if (!ok) return notify('error', api.lastError || 'Failed to delete record.');
    await loadApp();
    notify('success', `Record ${id} deleted.`);
  };

  const handleAction = async (rec, actionId, confirmMsg = '') => {
    if (confirmMsg) {
      const confirmed = await feedback.confirm({
        title: 'Confirm Action',
        message: confirmMsg,
        confirmLabel: 'Run Action',
        tone: 'primary',
      });
      if (!confirmed) return;
    }
    const res = await api.executeBuilderAction(entityKey, rec.id, actionId);
    if (!res) return notify('error', api.lastError || 'Action rejected.');
    await loadApp();
    const msg = Array.isArray(res.messages) && res.messages.length ? res.messages.join(' ') : `Status: ${res.status}`;
    notify('success', msg);
  };

  if (loading) return <div className="p-12 text-center text-xs text-slate-400">Loading module…</div>;
  if (error || !schema) {
    return (
      <div className="p-8 max-w-lg mx-auto my-12 rounded-2xl border bg-white text-center space-y-3" style={{ borderColor: 'var(--erp-border)' }}>
        <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
        <h2 className="text-sm font-extrabold text-slate-900">Access Unavailable</h2>
        <p className="text-xs text-slate-500">{error || 'Module could not be loaded.'}</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-5">
      {toast && (
        <div
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-xl border text-xs font-bold ${
            toast.type === 'success' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      <div
        className="rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs"
        style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-xs" style={{ backgroundColor: 'var(--erp-primary)' }}>
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--erp-text)' }}>
                {schema.entity?.label || entityKey}
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                {records.length} {records.length === 1 ? 'record' : 'records'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">{schema.entity?.description || 'Live ERP module.'}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search records…"
              className="pl-8 pr-3 py-2 text-xs rounded-lg border bg-white w-52 focus:outline-none"
              style={{ borderColor: 'var(--erp-border)' }}
            />
          </div>
          <button type="button" onClick={loadApp} className="p-2 rounded-lg border bg-white text-slate-500 hover:bg-slate-50" style={{ borderColor: 'var(--erp-border)' }} title="Refresh">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button type="button" onClick={openCreate} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white shadow-sm" style={{ backgroundColor: 'var(--erp-primary)' }}>
            <Plus className="w-4 h-4" />
            <span>New Record</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl border overflow-x-auto shadow-xs" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50/80 border-b text-[10px] font-bold uppercase tracking-wider text-slate-500" style={{ borderColor: 'var(--erp-border)' }}>
              <th className="py-3 px-4">ID</th>
              <th className="py-3 px-4">Status</th>
              {liveFields.slice(0, 5).map((f) => <th key={f.key} className="py-3 px-4">{f.label}</th>)}
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y text-xs" style={{ borderColor: 'var(--erp-border)' }}>
            {filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={liveFields.slice(0, 5).length + 3} className="py-12 text-center text-slate-400">
                  No records found. Click <strong>New Record</strong> to create one.
                </td>
              </tr>
            ) : (
              filteredRecords.map((rec) => {
                const computedRow = computeAllFields(liveFields, rec.data);
                const wfTransitions = (schema?.workflow?.transitions || []).filter(
                  (tr) =>
                    String(tr.from).toUpperCase() === String(rec.status).toUpperCase() &&
                    roleMatches(tr.allowed_roles, user, isAdmin) &&
                    evalCondition(tr.condition, computedRow, rec.status)
                );
                const customBtns = (schema?.actions || []).filter(
                  (a) =>
                    roleMatches(a.allowed_roles, user, isAdmin) &&
                    evalCondition(a.condition, computedRow, rec.status)
                );
                return (
                  <tr key={rec.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">{rec.id}</td>
                    <td className="py-3 px-4 whitespace-nowrap"><StatusPill status={rec.status} /></td>
                    {liveFields.slice(0, 5).map((f) => {
                      const raw = f.type === 'computed' ? computedRow[f.key] : rec.data?.[f.key];
                      let display = '—';
                      if (f.type === 'checkbox') display = raw ? 'Yes' : 'No';
                      else if (f.type === 'relation' && raw) {
                        const hit = (lookupOptions[String(f.lookup_source || '').toLowerCase()] || []).find((o) => o.id === raw);
                        display = hit ? hit.label : String(raw);
                      } else if (raw !== undefined && raw !== null && raw !== '') {
                        display = `${f.prefix || ''}${raw}${f.suffix ? ` ${f.suffix}` : ''}`;
                      }
                      return <td key={f.key} className="py-3 px-4 text-slate-700 max-w-[200px] truncate">{display}</td>;
                    })}
                    <td className="py-3 px-4 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {wfTransitions.map((tr) => (
                          <button key={tr.id} type="button" onClick={() => handleAction(rec, tr.id)} className="px-2.5 py-1 rounded-md text-[10px] font-bold text-white shadow-2xs hover:opacity-90" style={{ backgroundColor: tr.color || '#0284c7' }}>
                            {tr.label}
                          </button>
                        ))}
                        {customBtns.map((btn) => (
                          <button key={btn.id} type="button" onClick={() => handleAction(rec, btn.id, btn.confirm_message)} className="px-2.5 py-1 rounded-md text-[10px] font-bold text-white shadow-2xs hover:opacity-90" style={{ backgroundColor: btn.color || '#7c3aed' }}>
                            {btn.label}
                          </button>
                        ))}
                        <button type="button" onClick={() => openEdit(rec)} className="p-1.5 rounded-md border text-slate-500 hover:text-sky-700 hover:bg-sky-50" style={{ borderColor: 'var(--erp-border)' }} title="Edit">
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDelete(rec.id)} className="p-1.5 rounded-md border text-slate-500 hover:text-rose-700 hover:bg-rose-50" style={{ borderColor: 'var(--erp-border)' }} title="Delete">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {recordModal && (
        <div className="fixed inset-0 z-[180] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border bg-white shadow-2xl" style={{ borderColor: 'var(--erp-border)' }}>
            <div className="sticky top-0 bg-white border-b px-5 py-3.5 flex items-center justify-between" style={{ borderColor: 'var(--erp-border)' }}>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {recordModal.mode === 'create' ? `New ${schema.entity?.label || entityKey}` : `Edit ${recordModal.id}`}
                </h3>
                <p className="text-[11px] text-slate-500">Status: <code>{recordModal.status}</code></p>
              </div>
              <button type="button" onClick={() => setRecordModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {(schema?.layout?.sections || []).map((sec) => {
                const isCol = Boolean(collapsedSecs[sec.id]);
                const computedAll = computeAllFields(liveFields, recordModal.data);
                return (
                  <div key={sec.id} className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--erp-border)' }}>
                    <button
                      type="button"
                      onClick={() => sec.collapsible && setCollapsedSecs((p) => ({ ...p, [sec.id]: !p[sec.id] }))}
                      className="w-full px-4 py-2.5 bg-slate-50 flex items-center justify-between text-left"
                    >
                      <div>
                        <div className="text-xs font-extrabold text-slate-800">{sec.title}</div>
                        {sec.subtitle && <div className="text-[10px] text-slate-500">{sec.subtitle}</div>}
                      </div>
                      {sec.collapsible && (isCol ? <ChevronRight className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />)}
                    </button>
                    {!isCol && (
                      <div className="p-4 space-y-4">
                        {(sec.subsections || []).map((sub) => (
                          <div key={sub.id} className="space-y-2.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{sub.title}</div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {(sub.fields || [])
                                .filter((f) => evalCondition(f.visible_if, computedAll, recordModal.status))
                                .map((f) => (
                                  <div key={f.key} className={Number(f.span) === 2 ? 'sm:col-span-2' : ''}>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                      {f.label} {f.required && f.type !== 'computed' && <span className="text-rose-500">*</span>}
                                    </label>
                                    <DynamicFieldInput
                                      field={f}
                                      value={recordModal.data[f.key]}
                                      allData={computedAll}
                                      lookupOptions={lookupOptions}
                                      onChange={(val) => setRecordModal((m) => ({ ...m, data: { ...m.data, [f.key]: val } }))}
                                    />
                                  </div>
                                ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="sticky bottom-0 bg-slate-50 border-t px-5 py-3 flex justify-end space-x-2" style={{ borderColor: 'var(--erp-border)' }}>
              <button type="button" onClick={() => setRecordModal(null)} className="px-4 py-2 rounded-lg text-xs font-bold border bg-white text-slate-700">Cancel</button>
              <button type="button" onClick={handleSave} className="px-5 py-2 rounded-lg text-xs font-bold text-white shadow-sm" style={{ backgroundColor: 'var(--erp-primary)' }}>
                {recordModal.mode === 'create' ? 'Create Record' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

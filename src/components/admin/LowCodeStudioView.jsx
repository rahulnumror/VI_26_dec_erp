import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Blocks,
  Plus,
  Trash2,
  Save,
  Play,
  GitBranch,
  MousePointerClick,
  History,
  Download,
  Upload,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Edit3,
  X,
  Layers,
  Sparkles,
  Shield,
  Sliders,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../ui';
import PlatformStudioView from './PlatformStudioView';
import {
  FIELD_TYPES,
  CONDITION_OPS,
  STEP_TYPES,
  COLOR_PRESETS,
  slugKeyInput,
  slugKey,
  evalCondition,
  computeAllFields,
  roleMatches,
} from '../../utils/lowCodeEngine';
import DynamicFieldInput, { StatusPill } from '../common/DynamicFieldInput';


export default function LowCodeStudioView({ onNavigate }) {
  const { user, normalizedRole, hasPermission } = useAuth();
  const feedback = useFeedback();
  const isAdmin =
    normalizedRole === 'ADMIN' ||
    normalizedRole === 'IV_ADMIN' ||
    normalizedRole === 'DEVELOPER' ||
    String(user?.secondary_roles || '').toUpperCase().split(',').map((s) => s.trim()).some((s) => s === 'ADMIN' || s === 'IV_ADMIN' || s === 'DEVELOPER') ||
    hasPermission('LOW_CODE_EDIT') ||
    hasPermission('ROLES_EDIT');

  const [tab, setTab] = useState('runner');
  const [entities, setEntities] = useState([]);
  const [variants, setVariants] = useState([]);
  const [selectedEntity, setSelectedEntity] = useState('service_request');
  const [selectedVariant, setSelectedVariant] = useState('default');
  const [schema, setSchema] = useState(null);
  const [records, setRecords] = useState([]);
  const [revisions, setRevisions] = useState([]);
  const [lookupSources, setLookupSources] = useState([]);
  const [lookupOptions, setLookupOptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Draft editors
  const [draftLayout, setDraftLayout] = useState({ sections: [] });
  const [layoutReason, setLayoutReason] = useState('');
  const [draftWf, setDraftWf] = useState({ initial_state: 'DRAFT', states: ['DRAFT'], transitions: [] });
  const [wfReason, setWfReason] = useState('');
  const [newStateText, setNewStateText] = useState('');
  const [collapsedSecs, setCollapsedSecs] = useState({});

  // Record modal
  const [recordModal, setRecordModal] = useState(null); // { mode: 'create'|'edit', id?, data, status }

  // New App / Variant modals
  const [newAppOpen, setNewAppOpen] = useState(false);
  const [newAppError, setNewAppError] = useState('');
  const [newApp, setNewApp] = useState({ label: '', entity_key: '', description: '', show_in_sidebar: false, allowed_roles: '*' });
  const [pubForm, setPubForm] = useState({ show_in_sidebar: false, allowed_roles: '*', sidebar_group: 'CUSTOM APPS' });
  const [newVarOpen, setNewVarOpen] = useState(false);
  const [newVar, setNewVar] = useState({ label: '', variant_key: '', role_keys: '*', description: '' });

  // New Button (meta_action) composer
  const [editingBtnId, setEditingBtnId] = useState(null);
  const [archivedApps, setArchivedApps] = useState([]);
  const [newBtn, setNewBtn] = useState({
    label: '',
    color: '#0284c7',
    placement: 'row',
    allowed_roles: '*',
    confirm_message: '',
    hasCondition: false,
    condition: { field: 'priority', op: 'eq', value: '' },
    steps: [{ type: 'set_field', field: '', value: '' }],
  });

  const importInputRef = useRef(null);

  const notify = useCallback((type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4200);
  }, []);

  const loadMeta = useCallback(async () => {
    const [entsAll, vars, lsrcs] = await Promise.all([
      api.listBuilderEntities(true),
      api.listBuilderVariants(),
      api.listBuilderLookupSources(),
    ]);
    const active = entsAll.filter((e) => e.is_active !== false);
    const archived = entsAll.filter((e) => e.is_active === false);
    setEntities(active);
    setArchivedApps(archived);
    setVariants(vars);
    setLookupSources(Array.isArray(lsrcs) ? lsrcs : []);
    if (active.length > 0 && !active.some((e) => e.entity_key === selectedEntity)) {
      setSelectedEntity(active[0].entity_key);
    }
  }, [selectedEntity]);

  const loadActive = useCallback(async (ekey, vkey) => {
    if (!ekey) return;
    setLoading(true);
    const [sch, recs, revs] = await Promise.all([
      api.getBuilderSchema(ekey, vkey),
      api.listBuilderRecords(ekey),
      api.listBuilderRevisions(ekey),
    ]);
    if (sch) {
      setSchema(sch);
      setPubForm({
        show_in_sidebar: Boolean(sch.entity?.show_in_sidebar),
        allowed_roles: Array.isArray(sch.entity?.allowed_roles) ? sch.entity.allowed_roles.join(', ') : '*',
        sidebar_group: sch.entity?.sidebar_group || 'CUSTOM APPS',
      });
      setDraftLayout(JSON.parse(JSON.stringify(sch.layout || { sections: [] })));
      setDraftWf(JSON.parse(JSON.stringify(sch.workflow || { initial_state: 'DRAFT', states: ['DRAFT'], transitions: [] })));
      // Lazily fetch live lookup options for any `relation` fields in this schema
      const neededSources = new Set();
      (sch.layout?.sections || []).forEach((s) =>
        (s.subsections || []).forEach((sub) =>
          (sub.fields || []).forEach((f) => {
            if (f.type === 'relation' && f.lookup_source) {
              neededSources.add(String(f.lookup_source).toLowerCase());
            }
          })
        )
      );
      if (neededSources.size > 0) {
        const entries = await Promise.all(
          Array.from(neededSources).map(async (src) => [src, await api.fetchBuilderLookup(src, '', 150)])
        );
        setLookupOptions((prev) => {
          const next = { ...prev };
          entries.forEach(([src, rows]) => { next[src] = rows; });
          return next;
        });
      }
    }
    setRecords(Array.isArray(recs) ? recs : []);
    setRevisions(Array.isArray(revs) ? revs : []);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMeta();
  }, []);

  useEffect(() => {
    if (selectedEntity) {
      loadActive(selectedEntity, selectedVariant);
    }
  }, [selectedEntity, selectedVariant, loadActive]);

  const allFields = useMemo(() => {
    const out = [];
    (draftLayout?.sections || []).forEach((s) =>
      (s.subsections || []).forEach((sub) =>
        (sub.fields || []).forEach((f) => out.push(f))
      )
    );
    return out;
  }, [draftLayout]);

  const liveFields = useMemo(() => {
    const out = [];
    (schema?.layout?.sections || []).forEach((s) =>
      (s.subsections || []).forEach((sub) =>
        (sub.fields || []).forEach((f) => out.push(f))
      )
    );
    return out;
  }, [schema]);

  // ── App & Variant Handlers ──
  const handleCreateApp = async () => {
    setNewAppError('');
    if (!newApp.label.trim()) {
      setNewAppError('App label is required.');
      return;
    }
    const key = slugKey(newApp.entity_key.trim() || newApp.label);
    const res = await api.createBuilderEntity({ ...newApp, entity_key: key });
    if (!res) {
      const msg = api.lastError || 'Could not create app (check unique key or permissions).';
      setNewAppError(msg);
      return notify('error', msg);
    }
    setNewAppOpen(false);
    setNewAppError('');
    setNewApp({ label: '', entity_key: '', description: '', show_in_sidebar: false, allowed_roles: '*' });
    await loadMeta();
    setSelectedEntity(res.entity_key);
    setSelectedVariant('default');
    window.dispatchEvent(new Event('erp:published_apps_updated'));
    notify('success', `App "${res.label}" created & auto-documented!`);
  };

  const handleSavePublish = async () => {
    if (!selectedEntity) return;
    const res = await api.updateBuilderEntity(selectedEntity, {
      show_in_sidebar: Boolean(pubForm.show_in_sidebar),
      allowed_roles: pubForm.allowed_roles.trim() || '*',
      sidebar_group: pubForm.sidebar_group.trim() || 'CUSTOM APPS',
    });
    if (!res) return notify('error', api.lastError || 'Failed to save publish settings.');
    await loadMeta();
    await loadActive(selectedEntity, selectedVariant);
    window.dispatchEvent(new Event('erp:published_apps_updated'));
    notify(
      'success',
      res.show_in_sidebar
        ? `Published "${res.label}" to the left Sidebar (${(res.allowed_roles || ['*']).join(', ')})!`
        : `Unpublished "${res.label}" from the left Sidebar.`
    );
  };

  const handleDeleteApp = async () => {
    if (!selectedEntity) return;
    const confirmed = await feedback.confirm({
      title: 'Archive Low-Code App',
      message: `Hide app "${activeEntityMeta?.label || selectedEntity}"? Saved records will be preserved in DuckDB.`,
      confirmLabel: 'Hide App',
    });
    if (!confirmed) return;
    const ok = await api.deleteBuilderEntity(selectedEntity);
    if (!ok) return notify('error', api.lastError || 'Failed to hide app.');
    const nextEnts = await api.listBuilderEntities();
    setEntities(nextEnts);
    if (nextEnts.length > 0) {
      setSelectedEntity(nextEnts[0].entity_key);
    } else {
      setSelectedEntity('');
      setSchema(null);
      setRecords([]);
    }
    setSelectedVariant('default');
    window.dispatchEvent(new Event('erp:published_apps_updated'));
    notify('success', `App "${selectedEntity}" hidden (records preserved).`);
  };

  const handleCreateVariant = async () => {
    if (!newVar.label.trim()) return notify('error', 'Variant label is required.');
    const key = slugKey(newVar.variant_key.trim() || newVar.label);
    const res = await api.createBuilderVariant({ ...newVar, variant_key: key });
    if (!res) return notify('error', api.lastError || 'Could not create variant.');
    setNewVarOpen(false);
    setNewVar({ label: '', variant_key: '', role_keys: '*', description: '' });
    await loadMeta();
    setSelectedVariant(res.variant_key);
    notify('success', `ERP variant "${res.label}" created.`);
  };

  const handleDeleteVariant = async () => {
    if (!selectedVariant || selectedVariant === 'default') return;
    const confirmed = await feedback.confirm({
      title: 'Delete Variant',
      message: `Delete variant "${selectedVariant}"?`,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    const ok = await api.deleteBuilderVariant(selectedVariant);
    if (!ok) return notify('error', api.lastError || 'Failed to delete variant.');
    await loadMeta();
    setSelectedVariant('default');
    notify('success', `Variant "${selectedVariant}" deleted.`);
  };

  // ── Record Handlers ──
  const openCreateRecord = () => {
    const init = {};
    liveFields.forEach((f) => {
      init[f.key] = f.type === 'checkbox' ? Boolean(f.default) : f.default ?? '';
    });
    setRecordModal({ mode: 'create', data: init, status: schema?.workflow?.initial_state || 'DRAFT' });
  };

  const openEditRecord = (rec) => {
    setRecordModal({ mode: 'edit', id: rec.id, data: { ...(rec.data || {}) }, status: rec.status });
  };

  const handleSaveRecord = async () => {
    if (!recordModal) return;
    // Required validation from live metadata (computed fields are auto-calculated server-side)
    for (const f of liveFields) {
      if (f.type === 'computed') continue;
      if (f.required && evalCondition(f.visible_if, recordModal.data, recordModal.status)) {
        const val = recordModal.data[f.key];
        if (val === undefined || val === null || String(val).trim() === '') {
          return notify('error', `Required field "${f.label}" cannot be empty.`);
        }
      }
    }
    const res =
      recordModal.mode === 'create'
        ? await api.createBuilderRecord(selectedEntity, { variant_key: selectedVariant, data: recordModal.data })
        : await api.updateBuilderRecord(selectedEntity, recordModal.id, { data: recordModal.data });
    if (!res) return notify('error', api.lastError || 'Failed to save record.');
    setRecordModal(null);
    await loadActive(selectedEntity, selectedVariant);
    notify('success', recordModal.mode === 'create' ? `Record ${res.id} created.` : 'Record updated.');
  };

  const handleDeleteRecord = async (id) => {
    const confirmed = await feedback.confirm({
      title: 'Delete Record',
      message: `Delete record ${id}?`,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;
    const ok = await api.deleteBuilderRecord(selectedEntity, id);
    if (!ok) return notify('error', api.lastError || 'Failed to delete record.');
    await loadActive(selectedEntity, selectedVariant);
    notify('success', `Record ${id} deleted.`);
  };

  const handleExecuteAction = async (rec, actionId, confirmMsg = '') => {
    if (confirmMsg) {
      const confirmed = await feedback.confirm({
        title: 'Confirm Action',
        message: confirmMsg,
        confirmLabel: 'Run Action',
        tone: 'primary',
      });
      if (!confirmed) return;
    }
    const res = await api.executeBuilderAction(selectedEntity, rec.id, actionId);
    if (!res) return notify('error', api.lastError || 'Action rejected (check role permissions or condition).');
    await loadActive(selectedEntity, selectedVariant);
    const msg = Array.isArray(res.messages) && res.messages.length ? res.messages.join(' ') : `Status: ${res.status}`;
    notify('success', msg);
  };

  // ── Layout Builder Handlers ──
  const mutateLayout = (fn) => {
    setDraftLayout((prev) => {
      const next = JSON.parse(JSON.stringify(prev || { sections: [] }));
      fn(next);
      return next;
    });
  };

  const handleSaveLayout = async () => {
    const cleaned = JSON.parse(JSON.stringify(draftLayout || { sections: [] }));
    (cleaned.sections || []).forEach((s) =>
      (s.subsections || []).forEach((sub) =>
        (sub.fields || []).forEach((f) => {
          f.key = slugKey(f.key);
        })
      )
    );
    const res = await api.saveBuilderLayout(selectedEntity, {
      variant_key: selectedVariant,
      layout: cleaned,
      reason: layoutReason.trim() || 'Updated sections, placeholders & symbols',
    });
    if (!res) return notify('error', api.lastError || 'Failed to save layout (check keys, lookup source & formula).');
    setLayoutReason('');
    await loadActive(selectedEntity, selectedVariant);
    notify('success', `Layout v${res.revision} published & synced to docs/${res.docPath}`);
  };

  // ── Workflow Builder Handlers ──
  const handleSaveWorkflow = async () => {
    const res = await api.saveBuilderWorkflow(selectedEntity, {
      variant_key: selectedVariant,
      workflow: draftWf,
      reason: wfReason.trim() || 'Updated workflow states & transitions',
    });
    if (!res) return notify('error', api.lastError || 'Failed to save workflow.');
    setWfReason('');
    await loadActive(selectedEntity, selectedVariant);
    notify('success', `Workflow v${res.revision} published & synced to docs/${res.docPath}`);
  };

  // ── Custom Button Handlers ──
  const handleCreateButton = async () => {
    if (!newBtn.label.trim()) return notify('error', 'Button label is required.');
    for (let i = 0; i < newBtn.steps.length; i += 1) {
      const st = newBtn.steps[i];
      if ((st.type === 'set_field' || st.type === 'increment_field') && !st.field) {
        return notify('error', `Step ${i + 1} (${st.type}) requires selecting a target field.`);
      }
      if ((st.type === 'set_status' || st.type === 'transition_workflow') && !(st.status || st.to_state)) {
        return notify('error', `Step ${i + 1} (${st.type}) requires selecting a target state.`);
      }
    }
    const payload = {
      entity_key: selectedEntity,
      variant_key: selectedVariant,
      label: newBtn.label.trim(),
      color: newBtn.color,
      placement: newBtn.placement,
      allowed_roles: newBtn.allowed_roles,
      confirm_message: newBtn.confirm_message,
      condition: newBtn.hasCondition && newBtn.condition.field ? newBtn.condition : null,
      steps: newBtn.steps,
    };
    const res = editingBtnId
      ? await api.updateBuilderAction(editingBtnId, payload)
      : await api.createBuilderAction(payload);
    if (!res) return notify('error', api.lastError || 'Failed to save custom button.');
    const wasEdit = Boolean(editingBtnId);
    setEditingBtnId(null);
    setNewBtn({
      label: '',
      color: '#0284c7',
      placement: 'row',
      allowed_roles: '*',
      confirm_message: '',
      hasCondition: false,
      condition: { field: 'status', op: 'eq', value: '' },
      steps: [{ type: 'set_field', field: '', value: '' }],
    });
    await loadActive(selectedEntity, selectedVariant);
    notify('success', `Button "${res.label}" ${wasEdit ? 'updated' : 'created'} & synced to docs!`);
  };

  const handleStartEditButton = (btn) => {
    setEditingBtnId(btn.id);
    setNewBtn({
      label: btn.label || '',
      color: btn.color || '#0284c7',
      placement: btn.placement || 'row',
      allowed_roles: Array.isArray(btn.allowed_roles) ? btn.allowed_roles.join(', ') : '*',
      confirm_message: btn.confirm_message || '',
      hasCondition: Boolean(btn.condition && btn.condition.field),
      condition: btn.condition && btn.condition.field ? { ...btn.condition } : { field: 'status', op: 'eq', value: '' },
      steps: Array.isArray(btn.steps) && btn.steps.length ? JSON.parse(JSON.stringify(btn.steps)) : [{ type: 'show_message', text: '' }],
    });
  };

  const handleRestoreApp = async (entityKey) => {
    const res = await api.restoreBuilderEntity(entityKey);
    if (!res) return notify('error', api.lastError || 'Failed to restore app.');
    await loadMeta();
    setSelectedEntity(entityKey);
    window.dispatchEvent(new Event('erp:published_apps_updated'));
    notify('success', `App "${res.label || entityKey}" restored!`);
  };

  const handleDeleteButton = async (id) => {
    const confirmed = await feedback.confirm({
      title: 'Remove Custom Button',
      message: 'Remove this custom button?',
      confirmLabel: 'Remove',
    });
    if (!confirmed) return;
    const ok = await api.deleteBuilderAction(id);
    if (!ok) return notify('error', api.lastError || 'Failed to delete button.');
    await loadActive(selectedEntity, selectedVariant);
    notify('success', 'Custom button removed.');
  };

  // ── Revisions & Bundle Export/Import ──
  const handleRollback = async (rev) => {
    const confirmed = await feedback.confirm({
      title: 'Rollback Revision',
      message: `Rollback ${rev.scope} for "${rev.target_key}" to v${rev.revision_no}? Records are preserved.`,
      confirmLabel: 'Rollback',
      tone: 'primary',
    });
    if (!confirmed) return;
    const res = await api.rollbackBuilderRevision(rev.id);
    if (!res) return notify('error', api.lastError || 'Rollback failed.');
    await loadActive(selectedEntity, selectedVariant);
    notify('success', `Rolled back to v${res.restoredRevision} & docs updated.`);
  };

  const handleExportBundle = async () => {
    const bundle = await api.exportBuilderBundle();
    if (!bundle) return notify('error', api.lastError || 'Export failed.');
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lowcode-bundle-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('success', 'Low-Code JSON bundle exported.');
  };

  const handleImportBundleFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const res = await api.importBuilderBundle(parsed);
      if (!res) return notify('error', api.lastError || 'Bundle import failed.');
      await loadMeta();
      await loadActive(selectedEntity, selectedVariant);
      notify('success', `Imported bundle & synced ${res.syncedEntities?.length || 0} doc(s).`);
    } catch {
      notify('error', 'Invalid JSON bundle file.');
    }
  };

  const renderTabs = [
    { id: 'runner', label: 'Preview & Publish', icon: Play },
    { id: 'layout', label: 'Form & Fields Builder', icon: Sliders },
    { id: 'workflow', label: 'Workflow Designer', icon: GitBranch },
    { id: 'buttons', label: 'Buttons & Logic', icon: MousePointerClick },
    { id: 'rules', label: 'Core Rules & Taxes', icon: Shield },
    { id: 'revisions', label: 'Revisions & Export', icon: History },
  ];

  const activeEntityMeta = entities.find((e) => e.entity_key === selectedEntity);

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-5">
      {/* Toast Banner */}
      {toast && (
        <div
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[200] flex items-center space-x-2 px-4 py-2.5 rounded-xl shadow-xl border text-xs font-bold ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <div
        className="rounded-2xl border p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
        style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
      >
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-sm"
              style={{ background: 'linear-gradient(135deg, var(--erp-primary), #6366f1)' }}
            >
              <Blocks className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--erp-text)' }}>
                Low-Code App Builder
              </h1>
              <p className="text-xs text-slate-500">
                Parameterized forms, placeholders, symbols, workflows, custom buttons &amp; ERP variants — zero <code className="bg-slate-100 px-1 rounded">eval()</code>, auto-synced to Docs.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Entity Picker */}
          <div className="flex items-center gap-1">
            <select
              value={selectedEntity}
              onChange={(e) => setSelectedEntity(e.target.value)}
              className="text-xs font-bold px-3 py-2 rounded-lg border bg-white text-slate-800"
              style={{ borderColor: 'var(--erp-border)' }}
              aria-label="Select Low-Code App"
            >
              {entities.map((e) => (
                <option key={e.entity_key} value={e.entity_key}>
                  {e.label} ({e.entity_key})
                </option>
              ))}
            </select>
            {isAdmin && selectedEntity && (
              <button
                type="button"
                onClick={handleDeleteApp}
                title="Hide selected app (records preserved)"
                className="p-2 rounded-lg border bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                style={{ borderColor: 'var(--erp-border)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Variant Picker */}
          <div className="flex items-center gap-1">
            <select
              value={selectedVariant}
              onChange={(e) => setSelectedVariant(e.target.value)}
              className="text-xs font-semibold px-3 py-2 rounded-lg border bg-slate-50 text-slate-700"
              style={{ borderColor: 'var(--erp-border)' }}
              aria-label="Select ERP Variant"
            >
              {variants.map((v) => (
                <option key={v.variant_key} value={v.variant_key}>
                  Variant: {v.label}
                </option>
              ))}
            </select>
            {isAdmin && selectedVariant && selectedVariant !== 'default' && (
              <button
                type="button"
                onClick={handleDeleteVariant}
                title="Delete selected variant"
                className="p-2 rounded-lg border bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                style={{ borderColor: 'var(--erp-border)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setNewAppOpen(true)}
                className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white shadow-xs"
                style={{ backgroundColor: 'var(--erp-primary)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New App</span>
              </button>
              <button
                type="button"
                onClick={() => setNewVarOpen(true)}
                className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold border bg-white text-slate-700 hover:bg-slate-50"
                style={{ borderColor: 'var(--erp-border)' }}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>New Variant</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onNavigate && onNavigate('docs')}
            className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold border bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>View Auto-Docs</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b pb-2" style={{ borderColor: 'var(--erp-border)' }}>
        {renderTabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center space-x-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                active ? 'text-white shadow-sm' : 'bg-white text-slate-600 border hover:bg-slate-50'
              }`}
              style={active ? { backgroundColor: 'var(--erp-primary)' } : { borderColor: 'var(--erp-border)' }}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {!isAdmin && tab !== 'runner' && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center space-x-2">
          <Shield className="w-4 h-4 shrink-0" />
          <span>Read-only preview: saving layouts, workflows, custom buttons, variants, or rollbacks requires <strong>ADMIN</strong> / <code>ROLES_EDIT</code> permission.</span>
        </div>
      )}

      {loading ? (
        <div className="py-16 text-center text-xs text-slate-400">Loading low-code app schema &amp; records…</div>
      ) : (
        <>
          {/* ──────────────── TAB 1: PREVIEW & PUBLISH (TEST SANDBOX) ──────────────── */}
          {tab === 'runner' && (
            <div className="space-y-4">
              {/* Publish to Main ERP Sidebar Card */}
              <div
                className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 bg-sky-50/40"
                style={{ borderColor: 'var(--erp-border)' }}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-900">
                      Publish to Main Left Sidebar
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${pubForm.show_in_sidebar ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                      {pubForm.show_in_sidebar ? 'LIVE FOR TEAM' : 'DEV DRAFT ONLY'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Test your form &amp; buttons below first. Turn this ON to show <strong>{activeEntityMeta?.label || selectedEntity}</strong> in the main sidebar for selected roles (no Dev Mode needed).
                  </p>
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-white font-semibold cursor-pointer" style={{ borderColor: 'var(--erp-border)' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(pubForm.show_in_sidebar)}
                        onChange={(e) => setPubForm((p) => ({ ...p, show_in_sidebar: e.target.checked }))}
                      />
                      <span>Show in Sidebar</span>
                    </label>
                    <input
                      value={pubForm.allowed_roles}
                      onChange={(e) => setPubForm((p) => ({ ...p, allowed_roles: e.target.value }))}
                      placeholder="Roles: * or SALES, CFO"
                      title="Comma-separated roles allowed to see & open this app (* = all logged-in users)"
                      className="px-2.5 py-1.5 rounded-lg border bg-white font-mono text-[11px] w-40"
                      style={{ borderColor: 'var(--erp-border)' }}
                    />
                    <input
                      value={pubForm.sidebar_group}
                      onChange={(e) => setPubForm((p) => ({ ...p, sidebar_group: e.target.value }))}
                      placeholder="Group: CUSTOM APPS"
                      className="px-2.5 py-1.5 rounded-lg border bg-white text-[11px] w-36 uppercase"
                      style={{ borderColor: 'var(--erp-border)' }}
                    />
                    <button
                      type="button"
                      onClick={handleSavePublish}
                      className="px-3.5 py-1.5 rounded-lg text-white font-bold shadow-xs"
                      style={{ backgroundColor: 'var(--erp-primary)' }}
                    >
                      Save Publish
                    </button>
                  </div>
                )}
              </div>

              <div
                className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
              >
                <div>
                  <div className="flex items-center space-x-2">
                    <h2 className="text-sm font-extrabold" style={{ color: 'var(--erp-text)' }}>
                      {activeEntityMeta?.label || selectedEntity}
                    </h2>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      Layout v{schema?.layoutRevision || 1} · Workflow v{schema?.workflowRevision || 1}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {activeEntityMeta?.description || 'Live metadata-driven records and workflow execution.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateRecord}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white shadow-sm"
                  style={{ backgroundColor: 'var(--erp-primary)' }}
                >
                  <Plus className="w-4 h-4" />
                  <span>New Record</span>
                </button>
              </div>

              <div
                className="rounded-2xl border overflow-x-auto shadow-xs"
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
              >
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 border-b text-[10px] font-bold uppercase tracking-wider text-slate-500" style={{ borderColor: 'var(--erp-border)' }}>
                      <th className="py-3 px-4">ID</th>
                      <th className="py-3 px-4">Status</th>
                      {liveFields.slice(0, 5).map((f) => (
                        <th key={f.key} className="py-3 px-4">{f.label}</th>
                      ))}
                      <th className="py-3 px-4 text-right">Workflow &amp; Custom Buttons</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-xs" style={{ borderColor: 'var(--erp-border)' }}>
                    {records.length === 0 ? (
                      <tr>
                        <td colSpan={liveFields.slice(0, 5).length + 3} className="py-12 text-center text-slate-400">
                          No records yet. Click <strong>New Record</strong> to test your live form.
                        </td>
                      </tr>
                    ) : (
                      records.map((rec) => {
                        const wfTransitions = (schema?.workflow?.transitions || []).filter(
                          (tr) =>
                            String(tr.from).toUpperCase() === String(rec.status).toUpperCase() &&
                            roleMatches(tr.allowed_roles, normalizedRole, isAdmin) &&
                            evalCondition(tr.condition, rec.data, rec.status)
                        );
                        const customBtns = (schema?.actions || []).filter(
                          (a) =>
                            roleMatches(a.allowed_roles, normalizedRole, isAdmin) &&
                            evalCondition(a.condition, rec.data, rec.status)
                        );
                        return (
                          <tr key={rec.id} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">{rec.id}</td>
                            <td className="py-3 px-4 whitespace-nowrap"><StatusPill status={rec.status} /></td>
                            {(() => {
                              const computedRow = computeAllFields(liveFields, rec.data);
                              return liveFields.slice(0, 5).map((f) => {
                                let raw = f.type === 'computed' ? computedRow[f.key] : rec.data?.[f.key];
                                let display = '—';
                                if (f.type === 'checkbox') {
                                  display = raw ? 'Yes' : 'No';
                                } else if (f.type === 'relation' && raw) {
                                  const hit = (lookupOptions[String(f.lookup_source || '').toLowerCase()] || []).find((o) => o.id === raw);
                                  display = hit ? hit.label : String(raw);
                                } else if (raw !== undefined && raw !== null && raw !== '') {
                                  display = `${f.prefix || ''}${raw}${f.suffix ? ` ${f.suffix}` : ''}`;
                                }
                                return (
                                  <td key={f.key} className="py-3 px-4 text-slate-700 max-w-[200px] truncate">
                                    {display}
                                  </td>
                                );
                              });
                            })()}
                            <td className="py-3 px-4 text-right">
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {wfTransitions.map((tr) => (
                                  <button
                                    key={tr.id}
                                    type="button"
                                    onClick={() => handleExecuteAction(rec, tr.id)}
                                    className="px-2.5 py-1 rounded-md text-[10px] font-bold text-white shadow-2xs hover:opacity-90"
                                    style={{ backgroundColor: tr.color || '#0284c7' }}
                                  >
                                    {tr.label}
                                  </button>
                                ))}
                                {customBtns.map((btn) => (
                                  <button
                                    key={btn.id}
                                    type="button"
                                    onClick={() => handleExecuteAction(rec, btn.id, btn.confirm_message)}
                                    className="px-2.5 py-1 rounded-md text-[10px] font-bold text-white shadow-2xs hover:opacity-90"
                                    style={{ backgroundColor: btn.color || '#7c3aed' }}
                                  >
                                    {btn.label}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => openEditRecord(rec)}
                                  className="p-1.5 rounded-md border text-slate-500 hover:text-sky-700 hover:bg-sky-50"
                                  style={{ borderColor: 'var(--erp-border)' }}
                                  title="Edit Record"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteRecord(rec.id)}
                                  className="p-1.5 rounded-md border text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                                  style={{ borderColor: 'var(--erp-border)' }}
                                  title="Delete Record"
                                >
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

              {/* Archived / Hidden Apps (One-Click Restore) */}
              {archivedApps.length > 0 && isAdmin && (
                <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Archived Apps ({archivedApps.length}) — Records Preserved
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {archivedApps.map((app) => (
                      <div key={app.entity_key} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-slate-50 text-xs">
                        <span className="font-bold text-slate-700">{app.label}</span>
                        <code className="text-[10px] text-slate-500">{app.entity_key}</code>
                        <button
                          type="button"
                          onClick={() => handleRestoreApp(app.entity_key)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restore</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ──────────────── TAB 2: FORM & FIELDS BUILDER ──────────────── */}
          {tab === 'layout' && (
            <div className="space-y-4">
              <div
                className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      mutateLayout((l) => {
                        l.sections = l.sections || [];
                        l.sections.push({
                          id: `sec_${Date.now().toString(36)}`,
                          title: 'New Section',
                          subtitle: '',
                          columns: 2,
                          collapsible: true,
                          subsections: [{ id: `sub_${Date.now().toString(36)}`, title: 'Details', fields: [] }],
                        });
                      })
                    }
                    className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold border bg-white text-slate-700 hover:bg-slate-50"
                    style={{ borderColor: 'var(--erp-border)' }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Section</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={layoutReason}
                    onChange={(e) => setLayoutReason(e.target.value)}
                    placeholder="Change reason (saved to revision & changelog)…"
                    className="text-xs px-3 py-2 rounded-lg border bg-white w-72"
                    style={{ borderColor: 'var(--erp-border)' }}
                  />
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={handleSaveLayout}
                    className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white shadow-sm disabled:opacity-50"
                    style={{ backgroundColor: 'var(--erp-primary)' }}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save &amp; Sync Docs</span>
                  </button>
                </div>
              </div>

              {(draftLayout.sections || []).map((sec, sIdx) => (
                <div
                  key={sec.id || sIdx}
                  className="rounded-2xl border overflow-hidden shadow-xs"
                  style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
                >
                  <div className="p-3.5 bg-slate-50/90 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--erp-border)' }}>
                    <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                      <input
                        value={sec.title}
                        onChange={(e) => mutateLayout((l) => { l.sections[sIdx].title = e.target.value; })}
                        placeholder="Section title"
                        className="text-xs font-extrabold px-2.5 py-1.5 rounded-lg border bg-white"
                        style={{ borderColor: 'var(--erp-border)' }}
                      />
                      <input
                        value={sec.subtitle || ''}
                        onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subtitle = e.target.value; })}
                        placeholder="Optional subtitle"
                        className="text-xs px-2.5 py-1.5 rounded-lg border bg-white flex-1 min-w-[160px]"
                        style={{ borderColor: 'var(--erp-border)' }}
                      />
                      <label className="text-[11px] flex items-center space-x-1 text-slate-600">
                        <input
                          type="checkbox"
                          checked={Boolean(sec.collapsible)}
                          onChange={(e) => mutateLayout((l) => { l.sections[sIdx].collapsible = e.target.checked; })}
                        />
                        <span>Collapsible</span>
                      </label>
                    </div>
                    <div className="flex items-center space-x-1">
                      <button
                        type="button"
                        disabled={sIdx === 0}
                        onClick={() => mutateLayout((l) => { const [m] = l.sections.splice(sIdx, 1); l.sections.splice(sIdx - 1, 0, m); })}
                        className="p-1.5 rounded border bg-white disabled:opacity-30"
                        title="Move Section Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={sIdx === draftLayout.sections.length - 1}
                        onClick={() => mutateLayout((l) => { const [m] = l.sections.splice(sIdx, 1); l.sections.splice(sIdx + 1, 0, m); })}
                        className="p-1.5 rounded border bg-white disabled:opacity-30"
                        title="Move Section Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => mutateLayout((l) => { l.sections[sIdx].subsections.push({ id: `sub_${Date.now().toString(36)}`, title: 'New Subsection', fields: [] }); })}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-sky-50 text-sky-800 border border-sky-200"
                      >
                        + Subsection
                      </button>
                      <button
                        type="button"
                        onClick={() => mutateLayout((l) => { l.sections.splice(sIdx, 1); })}
                        className="p-1.5 rounded border text-rose-600 bg-white hover:bg-rose-50"
                        title="Delete Section"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="p-4 space-y-4">
                    {(sec.subsections || []).map((sub, subIdx) => (
                      <div key={sub.id || subIdx} className="rounded-xl border border-dashed p-3.5 space-y-3" style={{ borderColor: 'var(--erp-border)' }}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            value={sub.title}
                            onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].title = e.target.value; })}
                            className="text-xs font-bold px-2.5 py-1 rounded-md border bg-slate-50"
                            style={{ borderColor: 'var(--erp-border)' }}
                            placeholder="Subsection Title"
                          />
                          <div className="flex items-center space-x-2">
                            <button
                              type="button"
                              onClick={() =>
                                mutateLayout((l) => {
                                  const num = l.sections[sIdx].subsections[subIdx].fields.length + 1;
                                  l.sections[sIdx].subsections[subIdx].fields.push({
                                    key: `field_${Date.now().toString(36).slice(-4)}_${num}`,
                                    label: `Field ${num}`,
                                    type: 'text',
                                    placeholder: 'Enter value…',
                                    prefix: '',
                                    suffix: '',
                                    required: false,
                                    default: '',
                                    span: 1,
                                    options: [],
                                    visible_if: null,
                                  });
                                })
                              }
                              className="px-2.5 py-1 rounded-md text-[11px] font-bold text-white"
                              style={{ backgroundColor: 'var(--erp-primary)' }}
                            >
                              + Add Field
                            </button>
                            <button
                              type="button"
                              onClick={() => mutateLayout((l) => { l.sections[sIdx].subsections.splice(subIdx, 1); })}
                              className="text-[11px] text-rose-600 hover:underline font-semibold"
                            >
                              Remove Subsection
                            </button>
                          </div>
                        </div>

                        {(sub.fields || []).length === 0 ? (
                          <div className="text-[11px] text-slate-400 py-2">No fields yet — click <strong>+ Add Field</strong>.</div>
                        ) : (
                          <div className="space-y-2">
                            {(sub.fields || []).map((f, fIdx) => (
                              <div key={fIdx} className="p-3 rounded-lg bg-slate-50/70 border space-y-2" style={{ borderColor: 'var(--erp-border)' }}>
                                <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
                                  <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400">Field Key</label>
                                    <input
                                      value={f.key}
                                      onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields[fIdx].key = slugKeyInput(e.target.value); })}
                                      className="w-full text-[11px] font-mono px-2 py-1 rounded border bg-white"
                                      style={{ borderColor: 'var(--erp-border)' }}
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400">Label</label>
                                    <input
                                      value={f.label}
                                      onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields[fIdx].label = e.target.value; })}
                                      className="w-full text-[11px] px-2 py-1 rounded border bg-white"
                                      style={{ borderColor: 'var(--erp-border)' }}
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400">Type</label>
                                    <select
                                      value={f.type}
                                      onChange={(e) => mutateLayout((l) => {
                                        const fld = l.sections[sIdx].subsections[subIdx].fields[fIdx];
                                        fld.type = e.target.value;
                                        if (e.target.value === 'computed') fld.required = false;
                                      })}
                                      className="w-full text-[11px] px-2 py-1 rounded border bg-white"
                                      style={{ borderColor: 'var(--erp-border)' }}
                                    >
                                      {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400">Placeholder</label>
                                    <input
                                      value={f.placeholder || ''}
                                      onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields[fIdx].placeholder = e.target.value; })}
                                      placeholder="Hint text…"
                                      className="w-full text-[11px] px-2 py-1 rounded border bg-white"
                                      style={{ borderColor: 'var(--erp-border)' }}
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400">Prefix Symbol</label>
                                    <input
                                      value={f.prefix || ''}
                                      onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields[fIdx].prefix = e.target.value; })}
                                      placeholder="$ / £ / #"
                                      className="w-full text-[11px] px-2 py-1 rounded border bg-white"
                                      style={{ borderColor: 'var(--erp-border)' }}
                                    />
                                  </div>
                                  <div>
                                    <label className="text-[9px] font-bold uppercase text-slate-400">Suffix Symbol</label>
                                    <input
                                      value={f.suffix || ''}
                                      onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields[fIdx].suffix = e.target.value; })}
                                      placeholder="% / MT / USD"
                                      className="w-full text-[11px] px-2 py-1 rounded border bg-white"
                                      style={{ borderColor: 'var(--erp-border)' }}
                                    />
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                                  <div className="flex flex-wrap items-center gap-3">
                                    <label className="flex items-center space-x-1 text-slate-700 font-medium">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(f.required)}
                                        onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields[fIdx].required = e.target.checked; })}
                                      />
                                      <span>Required</span>
                                    </label>
                                    <select
                                      value={f.span || 1}
                                      onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields[fIdx].span = Number(e.target.value); })}
                                      className="text-[11px] px-2 py-1 rounded border bg-white"
                                      style={{ borderColor: 'var(--erp-border)' }}
                                    >
                                      <option value={1}>Half width (1 col)</option>
                                      <option value={2}>Full width (2 cols)</option>
                                    </select>
                                    {f.type === 'select' && (
                                      <input
                                        value={Array.isArray(f.options) ? f.options.join(', ') : f.options || ''}
                                        onChange={(e) =>
                                          mutateLayout((l) => {
                                            l.sections[sIdx].subsections[subIdx].fields[fIdx].options = e.target.value
                                              .split(',')
                                              .map((x) => x.trim())
                                              .filter(Boolean);
                                          })
                                        }
                                        placeholder="Options: LOW, MEDIUM, HIGH"
                                        className="text-[11px] px-2 py-1 rounded border bg-white w-52"
                                        style={{ borderColor: 'var(--erp-border)' }}
                                      />
                                    )}
                                    {f.type === 'relation' && (
                                      <select
                                        value={f.lookup_source || ''}
                                        onChange={(e) =>
                                          mutateLayout((l) => {
                                            l.sections[sIdx].subsections[subIdx].fields[fIdx].lookup_source = e.target.value;
                                          })
                                        }
                                        className="text-[11px] font-semibold px-2 py-1 rounded border bg-sky-50 text-sky-900 border-sky-200"
                                      >
                                        <option value="">Choose ERP lookup…</option>
                                        {lookupSources.map((src) => (
                                          <option key={src.key} value={src.key}>
                                            {src.label}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                    {f.type === 'computed' && (
                                      <input
                                        value={f.formula || ''}
                                        onChange={(e) =>
                                          mutateLayout((l) => {
                                            l.sections[sIdx].subsections[subIdx].fields[fIdx].formula = e.target.value;
                                          })
                                        }
                                        placeholder="fx: qty * unit_price  (supports +, -, *, /, %, round, min, max, abs)"
                                        className="text-[11px] font-mono px-2 py-1 rounded border bg-violet-50 text-violet-900 border-violet-200 w-72"
                                      />
                                    )}
                                    {/* Conditional visibility rule */}
                                    <div className="flex items-center space-x-1 bg-white px-2 py-1 rounded border" style={{ borderColor: 'var(--erp-border)' }}>
                                      <span className="text-[10px] font-bold text-slate-400">Visible if:</span>
                                      <select
                                        value={f.visible_if?.field || ''}
                                        onChange={(e) =>
                                          mutateLayout((l) => {
                                            const fk = e.target.value;
                                            l.sections[sIdx].subsections[subIdx].fields[fIdx].visible_if = fk
                                              ? { field: fk, op: 'eq', value: '' }
                                              : null;
                                          })
                                        }
                                        className="text-[10px] bg-transparent focus:outline-none"
                                      >
                                        <option value="">Always</option>
                                        {allFields.filter((af) => af.key !== f.key).map((af) => (
                                          <option key={af.key} value={af.key}>{af.key}</option>
                                        ))}
                                      </select>
                                      {f.visible_if?.field && (
                                        <>
                                          <select
                                            value={f.visible_if.op || 'eq'}
                                            onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields[fIdx].visible_if.op = e.target.value; })}
                                            className="text-[10px] bg-transparent focus:outline-none"
                                          >
                                            {CONDITION_OPS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                          </select>
                                          <input
                                            value={f.visible_if.value ?? ''}
                                            onChange={(e) => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields[fIdx].visible_if.value = e.target.value; })}
                                            placeholder="value"
                                            className="text-[10px] w-20 px-1 border-l focus:outline-none"
                                          />
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center space-x-1">
                                    <button
                                      type="button"
                                      disabled={fIdx === 0}
                                      onClick={() => mutateLayout((l) => { const arr = l.sections[sIdx].subsections[subIdx].fields; const [m] = arr.splice(fIdx, 1); arr.splice(fIdx - 1, 0, m); })}
                                      className="p-1 rounded border bg-white disabled:opacity-30"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={fIdx === sub.fields.length - 1}
                                      onClick={() => mutateLayout((l) => { const arr = l.sections[sIdx].subsections[subIdx].fields; const [m] = arr.splice(fIdx, 1); arr.splice(fIdx + 1, 0, m); })}
                                      className="p-1 rounded border bg-white disabled:opacity-30"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => mutateLayout((l) => { l.sections[sIdx].subsections[subIdx].fields.splice(fIdx, 1); })}
                                      className="p-1 rounded border text-rose-600 bg-white hover:bg-rose-50"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ──────────────── TAB 3: WORKFLOW DESIGNER ──────────────── */}
          {tab === 'workflow' && (
            <div className="space-y-4">
              <div
                className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-600">Initial State:</span>
                  <select
                    value={draftWf.initial_state || 'DRAFT'}
                    onChange={(e) => setDraftWf((w) => ({ ...w, initial_state: e.target.value }))}
                    className="text-xs font-bold px-2.5 py-1.5 rounded-lg border bg-white"
                    style={{ borderColor: 'var(--erp-border)' }}
                  >
                    {(draftWf.states || []).map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={wfReason}
                    onChange={(e) => setWfReason(e.target.value)}
                    placeholder="Change reason…"
                    className="text-xs px-3 py-2 rounded-lg border bg-white w-64"
                    style={{ borderColor: 'var(--erp-border)' }}
                  />
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={handleSaveWorkflow}
                    className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white shadow-sm disabled:opacity-50"
                    style={{ backgroundColor: 'var(--erp-primary)' }}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Workflow &amp; Sync Docs</span>
                  </button>
                </div>
              </div>

              {/* States Editor */}
              <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Workflow States</div>
                <div className="flex flex-wrap gap-2">
                  {(draftWf.states || []).map((st, idx) => (
                    <span key={st} className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full bg-slate-100 border text-xs font-bold text-slate-700">
                      <span>{st}</span>
                      {(draftWf.states || []).length > 1 && (
                        <button
                          type="button"
                          onClick={() => setDraftWf((w) => {
                            const nextStates = w.states.filter((_, i) => i !== idx);
                            const nextInit = nextStates.includes(w.initial_state) ? w.initial_state : (nextStates[0] || 'DRAFT');
                            return { ...w, states: nextStates, initial_state: nextInit };
                          })}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={newStateText}
                    onChange={(e) => setNewStateText(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_'))}
                    placeholder="e.g. DIRECTOR_SIGN_OFF"
                    className="text-xs font-mono px-3 py-1.5 rounded-lg border bg-white"
                    style={{ borderColor: 'var(--erp-border)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = newStateText.trim();
                      if (!val || draftWf.states.includes(val)) return;
                      setDraftWf((w) => ({ ...w, states: [...w.states, val] }));
                      setNewStateText('');
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold border bg-white hover:bg-slate-50"
                  >
                    + Add State
                  </button>
                </div>
              </div>

              {/* Transitions Editor */}
              <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                <div className="flex items-center justify-between">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Transitions (Workflow Buttons)</div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftWf((w) => ({
                        ...w,
                        transitions: [
                          ...(w.transitions || []),
                          {
                            id: `tr_${Date.now().toString(36)}`,
                            from: w.states?.[0] || 'DRAFT',
                            to: w.states?.[1] || w.states?.[0] || 'DRAFT',
                            label: 'Next Step',
                            color: '#0284c7',
                            allowed_roles: ['*'],
                            condition: null,
                            on_enter: [{ type: 'show_message', text: 'State updated.' }],
                          },
                        ],
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-white"
                    style={{ backgroundColor: 'var(--erp-primary)' }}
                  >
                    + Add Transition
                  </button>
                </div>
                <div className="space-y-2.5">
                  {(draftWf.transitions || []).map((tr, i) => (
                    <div key={tr.id || i} className="p-3 rounded-xl bg-slate-50/70 border grid grid-cols-1 md:grid-cols-6 gap-2 items-end" style={{ borderColor: 'var(--erp-border)' }}>
                      <div>
                        <label className="text-[9px] font-bold uppercase text-slate-400">Button Label</label>
                        <input
                          value={tr.label}
                          onChange={(e) => setDraftWf((w) => { const t = [...w.transitions]; t[i] = { ...t[i], label: e.target.value }; return { ...w, transitions: t }; })}
                          className="w-full text-xs px-2 py-1.5 rounded border bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-bold uppercase text-slate-400">From State</label>
                        <select
                          value={tr.from}
                          onChange={(e) => setDraftWf((w) => { const t = [...w.transitions]; t[i] = { ...t[i], from: e.target.value }; return { ...w, transitions: t }; })}
                          className="w-full text-xs px-2 py-1.5 rounded border bg-white"
                        >
                          {(draftWf.states || []).map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[9px] font-bold uppercase text-slate-400">To State</label>
                        <select
                          value={tr.to}
                          onChange={(e) => setDraftWf((w) => { const t = [...w.transitions]; t[i] = { ...t[i], to: e.target.value }; return { ...w, transitions: t }; })}
                          className="w-full text-xs px-2 py-1.5 rounded border bg-white"
                        >
                          {(draftWf.states || []).map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-[9px] font-bold uppercase text-slate-400">Allowed Roles (* = all)</label>
                        <input
                          value={Array.isArray(tr.allowed_roles) ? tr.allowed_roles.join(', ') : '*'}
                          onChange={(e) =>
                            setDraftWf((w) => {
                              const t = [...w.transitions];
                              t[i] = { ...t[i], allowed_roles: e.target.value.split(',').map((r) => r.trim().toUpperCase()).filter(Boolean) };
                              return { ...w, transitions: t };
                            })
                          }
                          className="w-full text-xs font-mono px-2 py-1.5 rounded border bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-bold uppercase text-slate-400">Button Color</label>
                        <div className="flex items-center space-x-1">
                          {COLOR_PRESETS.slice(0, 5).map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setDraftWf((w) => { const t = [...w.transitions]; t[i] = { ...t[i], color: c }; return { ...w, transitions: t }; })}
                              className={`w-5 h-5 rounded-full border-2 ${tr.color === c ? 'border-slate-900 scale-110' : 'border-white'}`}
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setDraftWf((w) => ({ ...w, transitions: w.transitions.filter((_, idx) => idx !== i) }))}
                          className="p-2 rounded-lg border bg-white text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {/* Optional Transition Condition & on_enter Toast Message */}
                      <div className="md:col-span-6 pt-2 mt-1 border-t border-slate-200/70 flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-bold text-slate-400">Condition:</span>
                        <select
                          value={tr.condition?.field || ''}
                          onChange={(e) => setDraftWf((w) => {
                            const t = [...w.transitions];
                            const fk = e.target.value;
                            t[i] = { ...t[i], condition: fk ? { field: fk, op: 'eq', value: '' } : null };
                            return { ...w, transitions: t };
                          })}
                          className="px-2 py-1 rounded border bg-white"
                        >
                          <option value="">Always allow</option>
                          {allFields.map((af) => <option key={af.key} value={af.key}>{af.key}</option>)}
                        </select>
                        {tr.condition?.field && (
                          <>
                            <select
                              value={tr.condition.op || 'eq'}
                              onChange={(e) => setDraftWf((w) => {
                                const t = [...w.transitions];
                                t[i] = { ...t[i], condition: { ...t[i].condition, op: e.target.value } };
                                return { ...w, transitions: t };
                              })}
                              className="px-2 py-1 rounded border bg-white"
                            >
                              {CONDITION_OPS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                            <input
                              value={tr.condition.value ?? ''}
                              onChange={(e) => setDraftWf((w) => {
                                const t = [...w.transitions];
                                t[i] = { ...t[i], condition: { ...t[i].condition, value: e.target.value } };
                                return { ...w, transitions: t };
                              })}
                              placeholder="value"
                              className="px-2 py-1 rounded border bg-white w-24"
                            />
                          </>
                        )}
                        <span className="font-bold text-slate-400 ml-2">On-enter message:</span>
                        <input
                          value={(tr.on_enter || []).find((s) => s.type === 'show_message')?.text || ''}
                          onChange={(e) => setDraftWf((w) => {
                            const t = [...w.transitions];
                            const others = (t[i].on_enter || []).filter((s) => s.type !== 'show_message');
                            const msg = e.target.value;
                            t[i] = { ...t[i], on_enter: msg ? [...others, { type: 'show_message', text: msg }] : others };
                            return { ...w, transitions: t };
                          })}
                          placeholder="Optional toast after transition…"
                          className="px-2 py-1 rounded border bg-white flex-1 min-w-[160px]"
                        />
                        <label className="flex items-center gap-1 text-slate-600 font-semibold ml-1">
                          <input
                            type="checkbox"
                            checked={(tr.on_enter || []).some((s) => s.type === 'log_event')}
                            onChange={(e) => setDraftWf((w) => {
                              const t = [...w.transitions];
                              const others = (t[i].on_enter || []).filter((s) => s.type !== 'log_event');
                              t[i] = { ...t[i], on_enter: e.target.checked ? [...others, { type: 'log_event', text: `TRANSITION_${t[i].to}` }] : others };
                              return { ...w, transitions: t };
                            })}
                          />
                          <span>Audit log</span>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ──────────────── TAB 4: BUTTONS & LOGIC ──────────────── */}
          {tab === 'buttons' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Existing Buttons */}
              <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Configured Custom Buttons ({schema?.actions?.length || 0})
                </div>
                {(schema?.actions || []).length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">No custom buttons yet.</div>
                ) : (
                  (schema?.actions || []).map((a) => (
                    <div key={a.id} className="p-3.5 rounded-xl border bg-slate-50/70 space-y-2" style={{ borderColor: 'var(--erp-border)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-3 py-1 rounded-lg text-xs font-bold text-white" style={{ backgroundColor: a.color || '#7c3aed' }}>
                          {a.label}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!isAdmin}
                            onClick={() => handleStartEditButton(a)}
                            title="Edit button"
                            className="p-1.5 rounded border bg-white text-sky-700 hover:bg-sky-50 disabled:opacity-30"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={!isAdmin}
                            onClick={() => handleDeleteButton(a.id)}
                            title="Delete button"
                            className="p-1.5 rounded border bg-white text-rose-600 hover:bg-rose-50 disabled:opacity-30"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Roles: <code>{(a.allowed_roles || ['*']).join(', ')}</code> · Condition:{' '}
                        <code>{a.condition ? `${a.condition.field} ${a.condition.op} ${a.condition.value ?? ''}` : 'Always'}</code>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {(a.steps || []).map((st, idx) => (
                          <span key={idx} className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border text-slate-700">
                            {idx + 1}. {st.type}{st.field ? `(${st.field})` : ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Create New Button Composer */}
              <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                    <span>{editingBtnId ? `Edit Button (${editingBtnId})` : 'Create Button & Safe Step Pipeline (Zero eval)'}</span>
                  </div>
                  {editingBtnId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBtnId(null);
                        setNewBtn({ label: '', color: '#0284c7', placement: 'row', allowed_roles: '*', confirm_message: '', hasCondition: false, condition: { field: 'status', op: 'eq', value: '' }, steps: [{ type: 'set_field', field: '', value: '' }] });
                      }}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-800 underline"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">Button Label</label>
                    <input
                      value={newBtn.label}
                      onChange={(e) => setNewBtn((b) => ({ ...b, label: e.target.value }))}
                      placeholder="e.g. Apply Rush Surcharge"
                      className="w-full text-xs px-3 py-2 rounded-lg border bg-white"
                      style={{ borderColor: 'var(--erp-border)' }}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">Allowed Roles (* = all)</label>
                    <input
                      value={newBtn.allowed_roles}
                      onChange={(e) => setNewBtn((b) => ({ ...b, allowed_roles: e.target.value }))}
                      placeholder="ADMIN, CFO"
                      className="w-full text-xs font-mono px-3 py-2 rounded-lg border bg-white"
                      style={{ borderColor: 'var(--erp-border)' }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 items-center">
                  <div>
                    <label className="text-[10px] font-bold text-slate-500">Confirmation Prompt (optional)</label>
                    <input
                      value={newBtn.confirm_message}
                      onChange={(e) => setNewBtn((b) => ({ ...b, confirm_message: e.target.value }))}
                      placeholder="Are you sure?"
                      className="w-full text-xs px-3 py-2 rounded-lg border bg-white"
                      style={{ borderColor: 'var(--erp-border)' }}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-500 block mb-1">Button Color</label>
                    <div className="flex items-center space-x-1.5">
                      {COLOR_PRESETS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewBtn((b) => ({ ...b, color: c }))}
                          className={`w-6 h-6 rounded-full border-2 ${newBtn.color === c ? 'border-slate-900 scale-110' : 'border-white'}`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Condition */}
                <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 pt-1">
                  <input
                    type="checkbox"
                    checked={newBtn.hasCondition}
                    onChange={(e) => setNewBtn((b) => ({ ...b, hasCondition: e.target.checked }))}
                  />
                  <span>Show button only when condition matches</span>
                </label>
                {newBtn.hasCondition && (
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={newBtn.condition.field}
                      onChange={(e) => setNewBtn((b) => ({ ...b, condition: { ...b.condition, field: e.target.value } }))}
                      className="text-xs px-2 py-1.5 rounded border bg-white"
                    >
                      <option value="status">status</option>
                      {allFields.map((f) => <option key={f.key} value={f.key}>{f.key}</option>)}
                    </select>
                    <select
                      value={newBtn.condition.op}
                      onChange={(e) => setNewBtn((b) => ({ ...b, condition: { ...b.condition, op: e.target.value } }))}
                      className="text-xs px-2 py-1.5 rounded border bg-white"
                    >
                      {CONDITION_OPS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                    <input
                      value={newBtn.condition.value}
                      onChange={(e) => setNewBtn((b) => ({ ...b, condition: { ...b.condition, value: e.target.value } }))}
                      placeholder="Value"
                      className="text-xs px-2 py-1.5 rounded border bg-white"
                    />
                  </div>
                )}

                {/* Steps Builder */}
                <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--erp-border)' }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600">Action Pipeline Steps</span>
                    <button
                      type="button"
                      onClick={() => setNewBtn((b) => ({ ...b, steps: [...b.steps, { type: 'show_message', text: '' }] }))}
                      className="text-[11px] font-bold text-sky-700 hover:underline"
                    >
                      + Add Step
                    </button>
                  </div>
                  {newBtn.steps.map((st, idx) => (
                    <div key={idx} className="p-2.5 rounded-lg bg-slate-50 border flex flex-wrap gap-2 items-center" style={{ borderColor: 'var(--erp-border)' }}>
                      <select
                        value={st.type}
                        onChange={(e) => setNewBtn((b) => { const s = [...b.steps]; s[idx] = { type: e.target.value }; return { ...b, steps: s }; })}
                        className="text-[11px] font-semibold px-2 py-1.5 rounded border bg-white"
                      >
                        {STEP_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                      {(st.type === 'set_field' || st.type === 'increment_field') && (
                        <>
                          <select
                            value={st.field || ''}
                            onChange={(e) => setNewBtn((b) => { const s = [...b.steps]; s[idx] = { ...s[idx], field: e.target.value }; return { ...b, steps: s }; })}
                            className="text-[11px] px-2 py-1.5 rounded border bg-white"
                          >
                            <option value="">Field…</option>
                            {allFields.map((f) => <option key={f.key} value={f.key}>{f.key}</option>)}
                          </select>
                          <input
                            value={st.type === 'increment_field' ? st.by ?? '' : st.value ?? ''}
                            onChange={(e) =>
                              setNewBtn((b) => {
                                const s = [...b.steps];
                                s[idx] = st.type === 'increment_field'
                                  ? { ...s[idx], by: Number(e.target.value) }
                                  : { ...s[idx], value: e.target.value };
                                return { ...b, steps: s };
                              })
                            }
                            type={st.type === 'increment_field' ? 'number' : 'text'}
                            placeholder={st.type === 'increment_field' ? '+ amount' : 'new value'}
                            className="text-[11px] px-2 py-1.5 rounded border bg-white w-28"
                          />
                        </>
                      )}
                      {(st.type === 'set_status' || st.type === 'transition_workflow') && (
                        <select
                          value={st.status || st.to_state || ''}
                          onChange={(e) => setNewBtn((b) => { const s = [...b.steps]; s[idx] = { ...s[idx], status: e.target.value, to_state: e.target.value }; return { ...b, steps: s }; })}
                          className="text-[11px] px-2 py-1.5 rounded border bg-white"
                        >
                          <option value="">Target state…</option>
                          {(draftWf.states || []).map((x) => <option key={x} value={x}>{x}</option>)}
                        </select>
                      )}
                      {(st.type === 'show_message' || st.type === 'log_event') && (
                        <input
                          value={st.text || ''}
                          onChange={(e) => setNewBtn((b) => { const s = [...b.steps]; s[idx] = { ...s[idx], text: e.target.value }; return { ...b, steps: s }; })}
                          placeholder={st.type === 'log_event' ? 'Audit event label…' : 'Toast message…'}
                          className="text-[11px] px-2 py-1.5 rounded border bg-white flex-1 min-w-[140px]"
                        />
                      )}
                      {st.type === 'create_task' && (
                        <input
                          value={st.title || ''}
                          onChange={(e) => setNewBtn((b) => { const s = [...b.steps]; s[idx] = { ...s[idx], title: e.target.value }; return { ...b, steps: s }; })}
                          placeholder="Task title…"
                          className="text-[11px] px-2 py-1.5 rounded border bg-white flex-1 min-w-[140px]"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => setNewBtn((b) => ({ ...b, steps: b.steps.filter((_, i) => i !== idx) }))}
                        className="p-1 text-rose-500 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={handleCreateButton}
                  className="w-full py-2.5 rounded-xl text-xs font-bold text-white shadow-sm disabled:opacity-50"
                  style={{ backgroundColor: 'var(--erp-primary)' }}
                >
                  {editingBtnId ? 'Update Button & Sync Docs' : 'Save Custom Button & Sync Docs'}
                </button>
              </div>
            </div>
          )}

          {/* ──────────────── TAB 4B: CORE RULES, TAXES & APPROVALS (UNIFIED) ──────────────── */}
          {tab === 'rules' && (
            <div className="rounded-2xl border p-4" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
              <PlatformStudioView hideLayoutTab notify={notify} />
            </div>
          )}

          {/* ──────────────── TAB 5: REVISIONS & EXPORT ──────────────── */}
          {tab === 'revisions' && (
            <div className="space-y-4">
              <div
                className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
              >
                <div>
                  <h3 className="text-sm font-extrabold" style={{ color: 'var(--erp-text)' }}>
                    Immutable Revisions &amp; Staging → Prod Promotion
                  </h3>
                  <p className="text-xs text-slate-500">
                    Every layout, workflow, and button save is versioned and written to <code>docs/generated/{selectedEntity}.md</code> &amp; <code>docs/CHANGELOG_UI.md</code>.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input ref={importInputRef} type="file" accept=".json,application/json" className="hidden" onChange={handleImportBundleFile} />
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold border bg-white text-slate-700 hover:bg-slate-50"
                      style={{ borderColor: 'var(--erp-border)' }}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Import JSON Bundle</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExportBundle}
                    className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white shadow-sm"
                    style={{ backgroundColor: 'var(--erp-primary)' }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON Bundle</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border overflow-x-auto" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b text-[10px] font-bold uppercase tracking-wider text-slate-500" style={{ borderColor: 'var(--erp-border)' }}>
                      <th className="py-3 px-4">Version</th>
                      <th className="py-3 px-4">Scope</th>
                      <th className="py-3 px-4">Variant</th>
                      <th className="py-3 px-4">Author</th>
                      <th className="py-3 px-4">Reason</th>
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-xs" style={{ borderColor: 'var(--erp-border)' }}>
                    {revisions.length === 0 ? (
                      <tr><td colSpan={7} className="py-10 text-center text-slate-400">No revisions recorded yet for this entity.</td></tr>
                    ) : (
                      revisions.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50/50">
                          <td className="py-3 px-4 font-mono font-bold">v{r.revision_no}</td>
                          <td className="py-3 px-4 uppercase text-[10px] font-bold text-slate-600">{r.scope}</td>
                          <td className="py-3 px-4 font-mono text-[11px]">{r.variant_key}</td>
                          <td className="py-3 px-4 text-slate-600">{r.author}</td>
                          <td className="py-3 px-4 text-slate-700">{r.reason}</td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-500">{String(r.created_at || '').slice(0, 19).replace('T', ' ')}</td>
                          <td className="py-3 px-4 text-right">
                            {(r.scope === 'layout' || r.scope === 'workflow') && isAdmin && (
                              <button
                                type="button"
                                onClick={() => handleRollback(r)}
                                className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md border text-[11px] font-bold text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Rollback</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Archived / Hidden Apps (One-Click Restore) */}
              {archivedApps.length > 0 && isAdmin && (
                <div className="rounded-2xl border p-4 space-y-3" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Archived Apps ({archivedApps.length}) — Records Preserved
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {archivedApps.map((app) => (
                      <div key={app.entity_key} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-slate-50 text-xs">
                        <span className="font-bold text-slate-700">{app.label}</span>
                        <code className="text-[10px] text-slate-500">{app.entity_key}</code>
                        <button
                          type="button"
                          onClick={() => handleRestoreApp(app.entity_key)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold hover:bg-emerald-700"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restore</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ──────────────── MODAL: CREATE / EDIT RECORD ──────────────── */}
      {recordModal && (
        <div className="fixed inset-0 z-[180] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border bg-white shadow-2xl" style={{ borderColor: 'var(--erp-border)' }}>
            <div className="sticky top-0 bg-white border-b px-5 py-3.5 flex items-center justify-between" style={{ borderColor: 'var(--erp-border)' }}>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {recordModal.mode === 'create' ? `New ${activeEntityMeta?.label || selectedEntity}` : `Edit ${recordModal.id}`}
                </h3>
                <p className="text-[11px] text-slate-500">Variant: <code>{selectedVariant}</code> · Status: <code>{recordModal.status}</code></p>
              </div>
              <button type="button" onClick={() => setRecordModal(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {(schema?.layout?.sections || []).map((sec) => {
                const isCol = Boolean(collapsedSecs[sec.id]);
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
                                .filter((f) => evalCondition(f.visible_if, recordModal.data, recordModal.status))
                                .map((f) => (
                                  <div key={f.key} className={Number(f.span) === 2 ? 'sm:col-span-2' : ''}>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                      {f.label} {f.required && <span className="text-rose-500">*</span>}
                                    </label>
                                    <DynamicFieldInput
                                      field={f}
                                      value={recordModal.data[f.key]}
                                      allData={computeAllFields(liveFields, recordModal.data)}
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
              <button type="button" onClick={() => setRecordModal(null)} className="px-4 py-2 rounded-lg text-xs font-bold border bg-white text-slate-700">
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveRecord}
                className="px-5 py-2 rounded-lg text-xs font-bold text-white shadow-sm"
                style={{ backgroundColor: 'var(--erp-primary)' }}
              >
                {recordModal.mode === 'create' ? 'Create Record' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────── MODAL: NEW APP ──────────────── */}
      {newAppOpen && (
        <div className="fixed inset-0 z-[190] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border bg-white p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Create New Low-Code App</h3>
              <button type="button" onClick={() => { setNewAppOpen(false); setNewAppError(''); }}><X className="w-4 h-4" /></button>
            </div>
            {newAppError && (
              <div className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {newAppError}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600">App Label</label>
                <input
                  value={newApp.label}
                  onChange={(e) => setNewApp((a) => ({ ...a, label: e.target.value, entity_key: slugKey(e.target.value) }))}
                  placeholder="e.g. Quality Incidents"
                  className="w-full text-xs px-3 py-2 rounded-lg border mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Entity Key (auto-generated)</label>
                <input
                  value={newApp.entity_key}
                  onChange={(e) => setNewApp((a) => ({ ...a, entity_key: slugKeyInput(e.target.value) }))}
                  placeholder="quality_incidents"
                  className="w-full text-xs font-mono px-3 py-2 rounded-lg border mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Description</label>
                <textarea
                  rows={2}
                  value={newApp.description}
                  onChange={(e) => setNewApp((a) => ({ ...a, description: e.target.value }))}
                  placeholder="Track non-conformance reports, CAPA & supplier credits…"
                  className="w-full text-xs px-3 py-2 rounded-lg border mt-1"
                />
              </div>
              <div className="pt-2 border-t space-y-2">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(newApp.show_in_sidebar)}
                    onChange={(e) => setNewApp((a) => ({ ...a, show_in_sidebar: e.target.checked }))}
                  />
                  <span>Show in main left Sidebar immediately</span>
                </label>
                {newApp.show_in_sidebar && (
                  <input
                    value={newApp.allowed_roles}
                    onChange={(e) => setNewApp((a) => ({ ...a, allowed_roles: e.target.value }))}
                    placeholder="Allowed roles (* = everyone, or SALES, CFO)"
                    className="w-full text-xs font-mono px-3 py-2 rounded-lg border"
                  />
                )}
              </div>
            </div>
            <div className="flex justify-end space-x-2">
              <button type="button" onClick={() => { setNewAppOpen(false); setNewAppError(''); }} className="px-3 py-2 rounded-lg text-xs font-bold border">Cancel</button>
              <button type="button" onClick={handleCreateApp} className="px-4 py-2 rounded-lg text-xs font-bold text-white" style={{ backgroundColor: 'var(--erp-primary)' }}>
                Create &amp; Auto-Document
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ──────────────── MODAL: NEW VARIANT ──────────────── */}
      {newVarOpen && (
        <div className="fixed inset-0 z-[190] bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border bg-white p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold">Create New ERP Variant</h3>
              <button type="button" onClick={() => setNewVarOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600">Variant Label</label>
                <input
                  value={newVar.label}
                  onChange={(e) => setNewVar((v) => ({ ...v, label: e.target.value, variant_key: slugKey(e.target.value) }))}
                  placeholder="e.g. Regional Sales Simplified"
                  className="w-full text-xs px-3 py-2 rounded-lg border mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Variant Key</label>
                <input
                  value={newVar.variant_key}
                  onChange={(e) => setNewVar((v) => ({ ...v, variant_key: slugKeyInput(e.target.value) }))}
                  className="w-full text-xs font-mono px-3 py-2 rounded-lg border mt-1"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600">Target Roles (comma separated or *)</label>
                <input
                  value={newVar.role_keys}
                  onChange={(e) => setNewVar((v) => ({ ...v, role_keys: e.target.value }))}
                  className="w-full text-xs font-mono px-3 py-2 rounded-lg border mt-1"
                />
              </div>
            </div>
            <div className="flex justify-end space-x-2">
              <button type="button" onClick={() => setNewVarOpen(false)} className="px-3 py-2 rounded-lg text-xs font-bold border">Cancel</button>
              <button type="button" onClick={handleCreateVariant} className="px-4 py-2 rounded-lg text-xs font-bold text-white" style={{ backgroundColor: 'var(--erp-primary)' }}>
                Create Variant
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

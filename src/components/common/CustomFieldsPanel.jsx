import React, { useState, useEffect } from 'react';
import { Sliders, Save } from 'lucide-react';
import api from '../../services/api';

export default function CustomFieldsPanel({ entityType, entityId }) {
  const [fields, setFields] = useState([]);
  const [values, setValues] = useState({});
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (!entityType || !entityId) return;
    let active = true;
    Promise.all([
      api.listCustomFields(entityType),
      api.getCustomValues(entityType, entityId),
    ]).then(([fList, valMap]) => {
      if (!active) return;
      setFields((Array.isArray(fList) ? fList : []).filter((f) => f.is_active !== false));
      setValues(valMap && typeof valMap === 'object' ? valMap : {});
    });
    return () => { active = false; };
  }, [entityType, entityId]);

  if (fields.length === 0) return null;

  const handleSave = async () => {
    setSaving(true);
    const res = await api.saveCustomValues(entityType, entityId, values);
    setSaving(false);
    if (res) {
      setSavedMsg('Saved');
      setTimeout(() => setSavedMsg(''), 2500);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-1.5 text-[10px] font-black uppercase tracking-wider text-slate-600">
          <Sliders className="w-3.5 h-3.5 text-slate-400" />
          <span>Custom Fields</span>
        </div>
        <div className="flex items-center space-x-2">
          {savedMsg && <span className="text-[10px] font-bold text-emerald-600">{savedMsg}</span>}
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md text-white text-[10.5px] font-bold disabled:opacity-50"
            style={{ backgroundColor: 'var(--erp-primary)' }}
          >
            <Save className="w-3 h-3" />
            <span>{saving ? 'Saving…' : 'Save Fields'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        {fields.map((f) => {
          const val = values[f.field_key] ?? '';
          if (f.field_type === 'checkbox') {
            return (
              <label key={f.id} className="flex items-center space-x-2 pt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={val === 'true' || val === true}
                  onChange={(e) => setValues((v) => ({ ...v, [f.field_key]: String(e.target.checked) }))}
                  className="rounded accent-emerald-600"
                />
                <span className="font-semibold text-slate-700">{f.label}</span>
              </label>
            );
          }
          if (f.field_type === 'select') {
            return (
              <div key={f.id}>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  {f.label}{f.required ? ' *' : ''}
                </label>
                <select
                  value={val}
                  onChange={(e) => setValues((v) => ({ ...v, [f.field_key]: e.target.value }))}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  <option value="">— Select —</option>
                  {(f.options || []).map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
            );
          }
          return (
            <div key={f.id}>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                {f.label}{f.required ? ' *' : ''}
              </label>
              <input
                type={f.field_type === 'date' ? 'date' : f.field_type === 'number' || f.field_type === 'currency' ? 'number' : 'text'}
                step={f.field_type === 'currency' ? '0.01' : undefined}
                value={val}
                placeholder={f.placeholder || ''}
                onChange={(e) => setValues((v) => ({ ...v, [f.field_key]: e.target.value }))}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

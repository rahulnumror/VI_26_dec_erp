import React from 'react';
import { evalFormula } from '../../utils/lowCodeEngine';

export function StatusPill({ status }) {
  const s = String(status || 'DRAFT').toUpperCase();
  const cls =
    s === 'APPROVED' || s === 'RESOLVED' || s === 'CLOSED'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
      : s === 'REJECTED'
      ? 'bg-rose-100 text-rose-800 border-rose-200'
      : s === 'IN_REVIEW' || s === 'SUBMITTED'
      ? 'bg-sky-100 text-sky-800 border-sky-200'
      : 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${cls}`}>
      {s}
    </span>
  );
}

export default function DynamicFieldInput({ field, value, onChange, allData = {}, lookupOptions = {} }) {
  const type = field.type || 'text';
  const placeholder = field.placeholder || '';
  const prefix = field.prefix || '';
  const suffix = field.suffix || '';
  const baseCls =
    'w-full px-3 py-2 text-xs rounded-lg border bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500';

  if (type === 'computed') {
    const calc = evalFormula(field.formula, allData);
    return (
      <div
        className="flex items-center rounded-lg border bg-slate-50 overflow-hidden"
        style={{ borderColor: 'var(--erp-border)' }}
        title={`Auto-calculated formula: ${field.formula || '—'}`}
      >
        <span className="px-2.5 py-2 text-[10px] font-extrabold bg-violet-50 text-violet-700 border-r select-none shrink-0" style={{ borderColor: 'var(--erp-border)' }}>
          fx
        </span>
        {prefix && <span className="pl-2.5 text-[11px] font-bold text-slate-500 select-none shrink-0">{prefix}</span>}
        <input
          type="text"
          readOnly
          value={Number.isFinite(calc) ? calc.toLocaleString(undefined, { maximumFractionDigits: 2 }) : '0'}
          className="w-full px-2.5 py-2 text-xs font-bold font-mono bg-transparent text-slate-800 cursor-default focus:outline-none"
        />
        {suffix && (
          <span className="px-2.5 py-2 text-[11px] font-bold bg-slate-100 text-slate-600 border-l select-none shrink-0" style={{ borderColor: 'var(--erp-border)' }}>
            {suffix}
          </span>
        )}
      </div>
    );
  }
  if (type === 'relation') {
    const src = String(field.lookup_source || '').toLowerCase();
    const opts = lookupOptions[src] || [];
    return (
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className={baseCls}
        style={{ borderColor: 'var(--erp-border)' }}
      >
        <option value="">{placeholder || `Select ${src || 'record'}…`}</option>
        {opts.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}{o.meta ? ` — ${o.meta}` : ''} ({o.id})
          </option>
        ))}
      </select>
    );
  }
  if (type === 'checkbox') {
    return (
      <label className="flex items-center space-x-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
        />
        <span>{placeholder || field.label}</span>
      </label>
    );
  }
  if (type === 'textarea') {
    return (
      <textarea
        rows={3}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={baseCls}
        style={{ borderColor: 'var(--erp-border)' }}
      />
    );
  }
  if (type === 'select') {
    const opts = Array.isArray(field.options)
      ? field.options
      : String(field.options || '')
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
    return (
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className={baseCls}
        style={{ borderColor: 'var(--erp-border)' }}
      >
        <option value="">{placeholder || 'Select…'}</option>
        {opts.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }

  return (
    <div
      className="flex items-center rounded-lg border bg-white overflow-hidden focus-within:ring-2 focus-within:ring-sky-500/30 focus-within:border-sky-500"
      style={{ borderColor: 'var(--erp-border)' }}
    >
      {prefix && (
        <span className="px-2.5 py-2 text-[11px] font-bold bg-slate-100 text-slate-600 border-r select-none shrink-0" style={{ borderColor: 'var(--erp-border)' }}>
          {prefix}
        </span>
      )}
      <input
        type={type === 'currency' ? 'number' : type}
        step={type === 'currency' ? '0.01' : type === 'number' ? 'any' : undefined}
        value={value ?? ''}
        onChange={(e) => onChange(type === 'currency' || type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2 text-xs bg-transparent text-slate-800 focus:outline-none"
      />
      {suffix && (
        <span className="px-2.5 py-2 text-[11px] font-bold bg-slate-100 text-slate-600 border-l select-none shrink-0" style={{ borderColor: 'var(--erp-border)' }}>
          {suffix}
        </span>
      )}
    </div>
  );
}

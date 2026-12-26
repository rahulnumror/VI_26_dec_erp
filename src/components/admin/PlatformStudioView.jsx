import React, { useState, useEffect } from 'react';
import {
  Percent,
  Sliders,
  GitMerge,
  Layout,
  Plus,
  Trash2,
  Calculator,
  Play,
  Download,
  Save,
} from 'lucide-react';
import api from '../../services/api';
import { useFeedback } from '../ui';

const ENTITIES = ['sales_order', 'purchase_order', 'invoice', 'proforma_invoice', 'product', 'partner', 'employee', 'asset'];
const FIELD_TYPES = ['text', 'number', 'currency', 'date', 'select', 'checkbox'];
const WORKFLOW_ENTITIES = ['purchase_order', 'sales_order', 'payment', 'leave_request'];
const MENU_LABEL_KEYS = [
  { key: 'main', defaultLabel: 'Executive Dashboard' },
  { key: 'import_dashboard', defaultLabel: 'Import Dashboard' },
  { key: 'finance', defaultLabel: 'Finance & Sales Orders' },
  { key: 'procurement', defaultLabel: 'Procurement & Production' },
  { key: 'accounts', defaultLabel: 'Accounts & Payments' },
  { key: 'inventory', defaultLabel: 'Warehouse & Inventory' },
  { key: 'operations', defaultLabel: 'Operations & Loading' },
  { key: 'products', defaultLabel: 'Product Catalog' },
  { key: 'reports', defaultLabel: 'Reports & Client Audits' },
  { key: 'employees', defaultLabel: 'HR & Employees' },
];

export default function PlatformStudioView({ settings, onSettingsChange, onSaveSettings, notify, hideLayoutTab = false }) {
  const feedback = useFeedback();
  const [subTab, setSubTab] = useState('taxes');

  // Taxes state
  const [taxes, setTaxes] = useState([]);
  const [taxForm, setTaxForm] = useState({ name: '', code: '', region: 'Global', tax_type: 'VAT', rate_percent: 0, is_withholding: false, description: '' });
  const [calcInput, setCalcInput] = useState({ tax_id: '', amount: 1000, inclusive: false });
  const [calcResult, setCalcResult] = useState(null);

  // Custom fields state
  const [fields, setFields] = useState([]);
  const [cfForm, setCfForm] = useState({ entity_type: 'sales_order', label: '', field_key: '', field_type: 'text', options: '', required: false, placeholder: '' });

  // Workflows state
  const [workflows, setWorkflows] = useState([]);
  const [pendingApprovals, setPendingApprovals] = useState([]);
  const [wfForm, setWfForm] = useState({ name: '', entity_type: 'purchase_order', min_amount: 5000, currency: 'USD', approver_role: 'CFO', escalation_role: 'ADMIN', notes: '' });
  const [simInput, setSimInput] = useState({ entity_type: 'purchase_order', amount: 12000 });
  const [simResult, setSimResult] = useState(null);

  const loadAll = async () => {
    const [txList, cfList, wfList, paList] = await Promise.all([
      api.listTaxes(false),
      api.listCustomFields(),
      api.listWorkflows(),
      api.listPendingApprovals(),
    ]);
    setTaxes(txList);
    if (!calcInput.tax_id && txList[0]) setCalcInput((c) => ({ ...c, tax_id: txList[0].id }));
    setFields(cfList);
    setWorkflows(wfList);
    setPendingApprovals(Array.isArray(paList) ? paList : []);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const pdfLayout = settings?.pdf_layout || {
    preset: 'modern',
    show_logo: true,
    show_stamp: true,
    show_signature: true,
    show_bank_details: true,
    show_terms: true,
    show_footer_meta: true,
  };
  const menuLabels = settings?.menu_labels || {};

  const updatePdfLayout = (key, val) => {
    onSettingsChange('pdf_layout', { ...pdfLayout, [key]: val });
  };

  const updateMenuLabel = (key, val) => {
    onSettingsChange('menu_labels', { ...menuLabels, [key]: val });
  };

  return (
    <div className="space-y-5">
      {/* Inner Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'taxes', label: 'Tax / GST / VAT Engine', icon: Percent },
          { id: 'fields', label: 'Core Custom Fields', icon: Sliders },
          { id: 'workflows', label: 'Approval Rules', icon: GitMerge },
          ...(hideLayoutTab ? [] : [{ id: 'layout', label: 'PDF Designer & Labels', icon: Layout }]),
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-lg text-xs font-bold border transition ${
                active ? 'text-white border-transparent shadow-sm' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
              style={active ? { backgroundColor: 'var(--erp-primary)' } : undefined}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ─── TAB 1: TAX ENGINE ─── */}
      {subTab === 'taxes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-black uppercase text-slate-800">Configured Tax Profiles ({taxes.length})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b">
                  <tr>
                    <th className="px-3 py-2">Name / Code</th>
                    <th className="px-3 py-2">Region</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2 text-right">Rate %</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {taxes.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-900">{tx.name}</div>
                        <div className="font-mono text-[10px] text-slate-400">{tx.code}</div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{tx.region}</td>
                      <td className="px-3 py-2.5">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700">
                          {tx.tax_type}{tx.is_withholding ? ' (WH)' : ''}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">{tx.rate_percent}%</td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await feedback.confirm({
                              title: 'Delete tax profile',
                              message: `Delete tax profile ${tx.name}?`,
                              confirmLabel: 'Delete',
                            });
                            if (!ok) return;
                            const deleted = await api.deleteTax(tx.id);
                            if (!deleted) return notify('error', api.lastError || 'Failed to delete tax profile.');
                            notify('success', `Deleted tax profile ${tx.name}.`);
                            loadAll();
                          }}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await api.createTax(taxForm);
                if (res) {
                  notify('success', `Tax profile ${res.name} created.`);
                  setTaxForm({ name: '', code: '', region: 'Global', tax_type: 'VAT', rate_percent: 0, is_withholding: false, description: '' });
                  loadAll();
                } else {
                  notify('error', api.lastError || 'Failed to create tax profile.');
                }
              }}
              className="pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs"
            >
              <input required placeholder="Name (e.g. UAE VAT 5%)" value={taxForm.name} onChange={(e) => setTaxForm({ ...taxForm, name: e.target.value })} className="px-3 py-2 border rounded-lg" />
              <input required placeholder="Code (e.g. UAE_VAT_5)" value={taxForm.code} onChange={(e) => setTaxForm({ ...taxForm, code: e.target.value })} className="px-3 py-2 border rounded-lg font-mono uppercase" />
              <input placeholder="Region" value={taxForm.region} onChange={(e) => setTaxForm({ ...taxForm, region: e.target.value })} className="px-3 py-2 border rounded-lg" />
              <select value={taxForm.tax_type} onChange={(e) => setTaxForm({ ...taxForm, tax_type: e.target.value })} className="px-3 py-2 border rounded-lg">
                {['VAT', 'GST', 'EXPORT', 'SALES_TAX', 'WITHHOLDING'].map((t) => <option key={t}>{t}</option>)}
              </select>
              <input type="number" step="0.01" placeholder="Rate %" value={taxForm.rate_percent} onChange={(e) => setTaxForm({ ...taxForm, rate_percent: parseFloat(e.target.value) || 0 })} className="px-3 py-2 border rounded-lg font-mono" />
              <label className="flex items-center space-x-2 text-xs text-slate-600 px-2">
                <input type="checkbox" checked={Boolean(taxForm.is_withholding)} onChange={(e) => setTaxForm({ ...taxForm, is_withholding: e.target.checked })} />
                <span>Withholding (TDS)</span>
              </label>
              <button type="submit" className="px-3 py-2 rounded-lg text-white font-bold inline-flex items-center justify-center space-x-1" style={{ backgroundColor: 'var(--erp-primary)' }}>
                <Plus className="w-3.5 h-3.5" /><span>Add Tax</span>
              </button>
            </form>
          </div>

          {/* Interactive Tax Calculator */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <div className="flex items-center space-x-2 text-sm font-black uppercase text-slate-800">
              <Calculator className="w-4 h-4" style={{ color: 'var(--erp-primary)' }} />
              <span>Live Tax Calculator</span>
            </div>
            <select value={calcInput.tax_id} onChange={(e) => setCalcInput({ ...calcInput, tax_id: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs">
              {taxes.map((tx) => <option key={tx.id} value={tx.id}>{tx.name} ({tx.rate_percent}%)</option>)}
            </select>
            <input type="number" step="0.01" value={calcInput.amount} onChange={(e) => setCalcInput({ ...calcInput, amount: parseFloat(e.target.value) || 0 })} className="w-full px-3 py-2 border rounded-lg text-xs font-mono" />
            <label className="flex items-center space-x-2 text-xs text-slate-600 cursor-pointer">
              <input type="checkbox" checked={calcInput.inclusive} onChange={(e) => setCalcInput({ ...calcInput, inclusive: e.target.checked })} />
              <span>Tax-inclusive amount</span>
            </label>
            <button
              type="button"
              onClick={async () => {
                const res = await api.calculateTax(calcInput);
                if (!res) return notify('error', api.lastError || 'Tax calculation failed.');
                setCalcResult(res);
              }}
              className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              Calculate Breakdown
            </button>
            {calcResult && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                <div className="flex justify-between"><span>Base Amount:</span><strong className="font-mono">{calcResult.baseAmount.toLocaleString()}</strong></div>
                {calcResult.breakdown?.map((b) => (
                  <div key={b.name} className="flex justify-between text-slate-500">
                    <span>{b.name} ({b.rate}%):</span>
                    <span className="font-mono">{b.amount.toLocaleString()}</span>
                  </div>
                ))}
                <div className="flex justify-between pt-1.5 border-t font-black text-slate-900">
                  <span>{calcResult.isWithholding ? 'Net Payable:' : 'Gross Total:'}</span>
                  <span className="font-mono">{calcResult.totalAmount.toLocaleString()}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 2: CUSTOM FIELDS BUILDER ─── */}
      {subTab === 'fields' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
          <div>
            <h3 className="text-sm font-black uppercase text-slate-800">No-Code Custom Fields Builder</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Fields created here appear automatically inside record drawers (e.g. Sales Order &amp; Purchase Order details) with zero code changes.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await api.createCustomField(cfForm);
              if (res) {
                notify('success', `Custom field "${res.label}" added to ${res.entity_type}.`);
                setCfForm({ entity_type: cfForm.entity_type, label: '', field_key: '', field_type: 'text', options: '', required: false, placeholder: '' });
                loadAll();
              } else {
                notify('error', api.lastError || 'Failed to create field (key must be unique, lowercase alphanumeric/underscore).');
              }
            }}
            className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200"
          >
            <select value={cfForm.entity_type} onChange={(e) => setCfForm({ ...cfForm, entity_type: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white">
              {ENTITIES.map((en) => <option key={en} value={en}>{en}</option>)}
            </select>
            <input required placeholder="Label (e.g. HS Code)" value={cfForm.label} onChange={(e) => setCfForm({ ...cfForm, label: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white" />
            <input placeholder="Key (auto from label)" value={cfForm.field_key} onChange={(e) => setCfForm({ ...cfForm, field_key: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white font-mono" />
            <select value={cfForm.field_type} onChange={(e) => setCfForm({ ...cfForm, field_type: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white">
              {FIELD_TYPES.map((ft) => <option key={ft} value={ft}>{ft}</option>)}
            </select>
            <input placeholder={cfForm.field_type === 'select' ? 'Options (A, B, C)' : 'Placeholder'} value={cfForm.field_type === 'select' ? cfForm.options : cfForm.placeholder} onChange={(e) => cfForm.field_type === 'select' ? setCfForm({ ...cfForm, options: e.target.value }) : setCfForm({ ...cfForm, placeholder: e.target.value })} className="px-2.5 py-2 border rounded-lg bg-white" />
            <button type="submit" className="px-3 py-2 rounded-lg text-white font-bold inline-flex items-center justify-center space-x-1" style={{ backgroundColor: 'var(--erp-primary)' }}>
              <Plus className="w-3.5 h-3.5" /><span>Add Field</span>
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-3 py-2">Module</th>
                  <th className="px-3 py-2">Label</th>
                  <th className="px-3 py-2">Field Key</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Options / Hint</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fields.length === 0 ? (
                  <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-400">No custom fields defined yet. Add one above (e.g. <strong>HS Code</strong> on <code>purchase_order</code>).</td></tr>
                ) : fields.map((f) => (
                  <tr key={f.id}>
                    <td className="px-3 py-2.5 font-mono text-[11px] font-bold text-sky-700">{f.entity_type}</td>
                    <td className="px-3 py-2.5 font-bold text-slate-900">{f.label}</td>
                    <td className="px-3 py-2.5 font-mono text-slate-500">{f.field_key}</td>
                    <td className="px-3 py-2.5 uppercase text-[10px] font-bold">{f.field_type}</td>
                    <td className="px-3 py-2.5 text-slate-500">{f.options?.length ? f.options.join(', ') : (f.placeholder || '—')}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button type="button" onClick={async () => { const ok = await api.deleteCustomField(f.id); if (!ok) return notify('error', api.lastError || 'Failed to delete field.'); notify('success', 'Custom field deleted.'); loadAll(); }} className="p-1 text-rose-600 hover:bg-rose-50 rounded">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── TAB 3: APPROVAL WORKFLOWS ─── */}
      {subTab === 'workflows' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h3 className="text-sm font-black uppercase text-slate-800">Threshold Approval Rules ({workflows.length})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b">
                  <tr>
                    <th className="px-3 py-2">Rule Name</th>
                    <th className="px-3 py-2">Module</th>
                    <th className="px-3 py-2 text-right">Threshold</th>
                    <th className="px-3 py-2">Approver → Escalation</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workflows.map((w) => (
                    <tr key={w.id}>
                      <td className="px-3 py-2.5 font-bold text-slate-900">{w.name}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-sky-700">{w.entity_type}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold">≥ {Number(w.min_amount).toLocaleString()} {w.currency}</td>
                      <td className="px-3 py-2.5 text-[11px] font-bold">{w.approver_role}{w.escalation_role ? ` → ${w.escalation_role}` : ''}</td>
                      <td className="px-3 py-2.5 text-right">
                        <button type="button" onClick={async () => { const ok = await api.deleteWorkflow(w.id); if (!ok) return notify('error', api.lastError || 'Failed to delete rule.'); notify('success', 'Approval rule deleted.'); loadAll(); }} className="p-1 text-rose-600 hover:bg-rose-50 rounded">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await api.createWorkflow(wfForm);
                if (res) {
                  notify('success', `Rule "${res.name}" saved.`);
                  setWfForm({ name: '', entity_type: 'purchase_order', min_amount: 5000, currency: 'USD', approver_role: 'CFO', escalation_role: 'ADMIN', notes: '' });
                  loadAll();
                } else {
                  notify('error', api.lastError || 'Failed to create approval rule.');
                }
              }}
              className="pt-4 border-t grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs"
            >
              <input required placeholder="Rule Name" value={wfForm.name} onChange={(e) => setWfForm({ ...wfForm, name: e.target.value })} className="px-3 py-2 border rounded-lg" />
              <select value={wfForm.entity_type} onChange={(e) => setWfForm({ ...wfForm, entity_type: e.target.value })} className="px-3 py-2 border rounded-lg">
                {WORKFLOW_ENTITIES.map((en) => <option key={en} value={en}>{en}</option>)}
              </select>
              <input type="number" placeholder="Min Threshold" value={wfForm.min_amount} onChange={(e) => setWfForm({ ...wfForm, min_amount: parseFloat(e.target.value) || 0 })} className="px-3 py-2 border rounded-lg font-mono" />
              <input placeholder="Approver Role (e.g. CFO)" value={wfForm.approver_role} onChange={(e) => setWfForm({ ...wfForm, approver_role: e.target.value })} className="px-3 py-2 border rounded-lg uppercase" />
              <input placeholder="Escalation Role (ADMIN)" value={wfForm.escalation_role} onChange={(e) => setWfForm({ ...wfForm, escalation_role: e.target.value })} className="px-3 py-2 border rounded-lg uppercase" />
              <button type="submit" className="px-3 py-2 rounded-lg text-white font-bold inline-flex items-center justify-center space-x-1" style={{ backgroundColor: 'var(--erp-primary)' }}>
                <Plus className="w-3.5 h-3.5" /><span>Add Rule</span>
              </button>
            </form>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
            <div className="flex items-center space-x-2 text-sm font-black uppercase text-slate-800">
              <Play className="w-4 h-4" style={{ color: 'var(--erp-primary)' }} />
              <span>Rule Simulator</span>
            </div>
            <select value={simInput.entity_type} onChange={(e) => setSimInput({ ...simInput, entity_type: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-xs">
              {WORKFLOW_ENTITIES.map((en) => <option key={en} value={en}>{en}</option>)}
            </select>
            <input type="number" value={simInput.amount} onChange={(e) => setSimInput({ ...simInput, amount: parseFloat(e.target.value) || 0 })} className="w-full px-3 py-2 border rounded-lg text-xs font-mono" />
            <button type="button" onClick={async () => { const res = await api.evaluateWorkflow(simInput); if (!res) return notify('error', api.lastError || 'Simulation failed.'); setSimResult(res); }} className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">
              Test Approval Path
            </button>
            {simResult && (
              <div className="p-3 rounded-xl bg-slate-50 border text-xs space-y-1">
                {simResult.requiresApproval ? (
                  <>
                    <div className="font-bold text-amber-700">Approval Required</div>
                    <div>Primary: <strong>{simResult.primaryApprover}</strong></div>
                    {simResult.escalationRole && <div>Escalation: <strong>{simResult.escalationRole}</strong></div>}
                    <div className="text-[10px] text-slate-500">{simResult.matchedRules?.length} rule(s) matched</div>
                  </>
                ) : (
                  <div className="font-bold text-emerald-700">Auto-approved (below threshold)</div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-black uppercase text-slate-800">
              Live Pending Approvals Inbox ({pendingApprovals.length})
            </h3>
            {pendingApprovals.length === 0 ? (
              <div className="text-xs text-slate-400 py-4">No POs or SOs currently awaiting approval.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b">
                    <tr>
                      <th className="px-3 py-2">Type</th>
                      <th className="px-3 py-2">Ref #</th>
                      <th className="px-3 py-2">Party</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Required Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pendingApprovals.map((pa) => (
                      <tr key={`${pa.entity_type}-${pa.id}`}>
                        <td className="px-3 py-2 font-mono text-[10px] uppercase font-bold text-sky-700">{pa.entity_type.replace('_', ' ')}</td>
                        <td className="px-3 py-2 font-mono font-bold">{pa.ref_no}</td>
                        <td className="px-3 py-2">{pa.party}</td>
                        <td className="px-3 py-2 text-right font-mono font-bold">{Number(pa.amount || 0).toLocaleString()} {pa.currency}</td>
                        <td className="px-3 py-2">{pa.status}</td>
                        <td className="px-3 py-2 font-bold text-amber-700">{pa.required_role || 'Any Approver'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── TAB 4: PDF LAYOUT DESIGNER & MENU LABELS ─── */}
      {subTab === 'layout' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black uppercase text-slate-800">Visual PDF Layout Toggles</h3>
              <button
                type="button"
                onClick={() => api.downloadPdf('/pdf/sample-preview', 'Sample_Preview.pdf')}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /><span>Preview PDF</span>
              </button>
            </div>
            <p className="text-xs text-slate-500">Every toggle below takes effect live on all 14 downloadable ReportLab PDFs after saving.</p>
            <div className="space-y-2 text-xs">
              {[
                ['show_logo', 'Show Uploaded Company Logo'],
                ['show_bank_details', 'Show Bank / Wire Settlement Block'],
                ['show_terms', 'Show Terms & Conditions Section'],
                ['show_stamp', 'Show Company Stamp Image'],
                ['show_signature', 'Show Authorized Signature Image'],
                ['show_footer_meta', 'Show Timestamp & Page Footer'],
              ].map(([k, label]) => (
                <label key={k} className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <span className="font-semibold text-slate-700">{label}</span>
                  <input type="checkbox" checked={pdfLayout[k] !== false} onChange={(e) => updatePdfLayout(k, e.target.checked)} className="accent-emerald-600 w-4 h-4" />
                </label>
              ))}
            </div>
            <button type="button" onClick={onSaveSettings} className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg text-white text-xs font-bold" style={{ backgroundColor: 'var(--erp-primary)' }}>
              <Save className="w-3.5 h-3.5" /><span>Save Layout &amp; Labels</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-black uppercase text-slate-800">Custom Page &amp; Module Labels</h3>
            <p className="text-xs text-slate-500">Rename ERP headings to match your industry terminology (leave blank to use defaults).</p>
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1 text-xs">
              {MENU_LABEL_KEYS.map((m) => (
                <div key={m.key} className="grid grid-cols-2 gap-2 items-center">
                  <span className="font-mono text-[11px] text-slate-500">{m.defaultLabel}</span>
                  <input
                    type="text"
                    value={menuLabels[m.key] || ''}
                    placeholder={m.defaultLabel}
                    onChange={(e) => updateMenuLabel(m.key, e.target.value)}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  Building2,
  Coins,
  FileText,
  Hash,
  RefreshCw,
  Save,
  Sliders,
  Upload,
  CheckCircle2,
  AlertCircle,
  Download,
  Palette,
} from 'lucide-react';
import api from '../../services/api';
import { useBusinessConfig } from '../../context/BusinessConfigContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useTheme } from '../../context/ThemeContext';
import { PageHeader, Button, Tabs } from '../ui';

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

const TABS = [
  { id: 'branding', label: 'Company & Branding', icon: Building2 },
  { id: 'currencies', label: 'Currencies & FX', icon: Coins },
  { id: 'documents', label: 'PDF Templates & Terms', icon: FileText },
  { id: 'numbering', label: 'Numbering & Fiscal Year', icon: Hash },
  { id: 'modules', label: 'Modules & Labels', icon: Sliders },
];

export default function SettingsStudioView() {
  const { refreshBranding } = useBusinessConfig();
  const { refreshCurrencies, currencies, rates, syncRates, syncing } = useCurrency();
  const { setTheme, themes } = useTheme();

  const [activeTab, setActiveTab] = useState('branding');
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [manualRate, setManualRate] = useState({ from_currency: 'USD', to_currency: 'INR', rate: '' });
  const [newCurrency, setNewCurrency] = useState({ code: '', name: '', symbol: '', decimal_places: 2 });
  const [sampleNumber, setSampleNumber] = useState('');

  const notify = (type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const loadSettings = async () => {
    setLoading(true);
    const data = await api.getStudioSettings();
    if (data) setSettings(data);
    setLoading(false);
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const updateField = (key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    const res = await api.updateStudioSettings(settings);
    setSaving(false);
    if (!res.ok) {
      notify('error', res.error || 'Failed to save settings');
      return;
    }
    setSettings(res.data);
    if (res.data?.default_theme) setTheme(res.data.default_theme);
    await refreshBranding();
    await refreshCurrencies();
    notify('success', 'Business settings saved and applied live!');
  };

  const handleUpload = async (kind, file) => {
    if (!file) return;
    const res = await api.uploadBrandingAsset(kind, file);
    if (!res.ok) {
      notify('error', res.error || `Failed to upload ${kind}`);
      return;
    }
    updateField(`${kind}_url`, res.data.url);
    await refreshBranding();
    notify('success', `${kind.toUpperCase()} uploaded and updated.`);
  };

  const handleSyncFx = async () => {
    const res = await syncRates();
    if (res?.ok && res?.data?.synced) {
      notify('success', `Synced ${res.data.updatedCount} live FX rates from ${res.data.source}!`);
    } else if (res?.ok) {
      notify('error', res?.data?.message || 'Live FX sync unavailable — existing rates kept.');
    } else {
      notify('error', res?.error || 'FX sync failed.');
    }
  };

  const handleSetManualRate = async (e) => {
    e.preventDefault();
    if (!manualRate.rate || Number(manualRate.rate) <= 0) {
      notify('error', 'Enter a valid exchange rate > 0');
      return;
    }
    const res = await api.setExchangeRate({
      from_currency: manualRate.from_currency,
      to_currency: manualRate.to_currency,
      rate: Number(manualRate.rate),
    });
    if (!res.ok) {
      notify('error', res.error || 'Failed to save rate');
      return;
    }
    setManualRate((prev) => ({ ...prev, rate: '' }));
    await refreshCurrencies();
    notify('success', `Rate saved: 1 ${manualRate.from_currency} = ${manualRate.rate} ${manualRate.to_currency}`);
  };

  const handleAddCurrency = async (e) => {
    e.preventDefault();
    if (!newCurrency.code || !newCurrency.name || !newCurrency.symbol) {
      notify('error', 'Code, name, and symbol are required.');
      return;
    }
    const res = await api.upsertCurrency({
      ...newCurrency,
      code: newCurrency.code.trim().toUpperCase(),
      decimal_places: Number(newCurrency.decimal_places) || 2,
      is_active: true,
    });
    if (!res.ok) {
      notify('error', res.error || 'Failed to add currency');
      return;
    }
    setNewCurrency({ code: '', name: '', symbol: '', decimal_places: 2 });
    await refreshCurrencies();
    notify('success', `Currency ${res.data.code} enabled.`);
  };

  const handlePreviewPdf = async () => {
    const res = await api.downloadPdf('/pdf/sample-preview', 'Branded_Sample_Preview.pdf');
    if (res.ok) notify('success', `Downloaded ${res.filename}`);
    else notify('error', res.error || 'Could not generate preview PDF');
  };

  const handleTestSequence = async (docType) => {
    const data = await api.getNextDocumentNumber(docType);
    if (data?.number) {
      setSampleNumber(`${docType}: ${data.number}`);
    }
  };

  if (loading || !settings) {
    return (
      <div className="p-8 text-center text-sm" style={{ color: 'var(--erp-text-muted)' }}>
        Loading Settings Studio...
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl shadow-xl border flex items-center gap-2 text-xs font-bold ${
            toast.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Header */}
      <PageHeader
        breadcrumbs={['Admin', 'Settings Studio']}
        title="Business Settings & Branding Studio"
        subtitle="Customize your company identity, 7 color themes, currencies, FX auto-sync, PDF templates, document numbering, and modules."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={handlePreviewPdf}>
              Preview Branded PDF
            </Button>
            <Button icon={Save} loading={saving} onClick={handleSave}>
              {saving ? 'Saving…' : 'Save Settings'}
            </Button>
          </>
        }
      />

      {/* Tabs */}
      <Tabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} variant="underline" />

      {/* Panel */}
      <div className="erp-card p-6 space-y-6">
        {activeTab === 'branding' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                ['company_name', 'Legal Company Name'],
                ['company_short_name', 'Short Brand / Sidebar Label'],
                ['tagline', 'Tagline / Subtitle'],
                ['website', 'Website URL'],
                ['email', 'Official Email'],
                ['phone', 'Official Phone'],
                ['tax_label', 'Tax ID Label (e.g., GSTIN / VAT / Tax Code)'],
                ['tax_id', 'Tax Registration Number'],
                ['signatory_name', 'Authorized Signatory Name'],
                ['signatory_title', 'Signatory Designation'],
              ].map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                    {label}
                  </label>
                  <input
                    type="text"
                    value={settings[key] || ''}
                    onChange={(e) => updateField(key, e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              ))}
              <div className="md:col-span-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                  Registered Business Address
                </label>
                <textarea
                  rows={2}
                  value={settings.address || ''}
                  onChange={(e) => updateField('address', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>
            </div>

            <div className="space-y-4 pt-4 border-t border-slate-200">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--erp-text-muted)' }}>
                  Appearance Theme &amp; Color Palette
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {themes.map((t) => {
                    const selected = (settings.default_theme || 'aurora') === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          updateField('default_theme', t.id);
                          updateField('primary_color', t.id === 'obsidian' ? '#38bdf8' : t.swatch);
                          setTheme(t.id);
                          document.documentElement.style.setProperty('--erp-primary', t.id === 'obsidian' ? '#38bdf8' : t.swatch);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          selected ? 'ring-2 ring-offset-1 shadow-sm' : 'hover:bg-slate-50'
                        }`}
                        style={{
                          borderColor: selected ? t.swatch : 'var(--erp-border)',
                          ...(selected ? { '--tw-ring-color': t.swatch } : {}),
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-5 h-5 rounded-full shrink-0 border border-white shadow-xs"
                            style={{ backgroundColor: t.swatch }}
                          />
                          <span className="text-[11px] font-bold truncate" style={{ color: 'var(--erp-text)' }}>
                            {t.short}
                          </span>
                        </div>
                        <div className="text-[9.5px] mt-1 truncate" style={{ color: 'var(--erp-text-muted)' }}>
                          {t.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="max-w-xs">
                <label className="block text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                  Custom Brand Accent Color
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={settings.primary_color || '#0284c7'}
                    onChange={(e) => {
                      updateField('primary_color', e.target.value);
                      document.documentElement.style.setProperty('--erp-primary', e.target.value);
                    }}
                    className="w-12 h-9 rounded border border-slate-300 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={settings.primary_color || '#0284c7'}
                    onChange={(e) => {
                      updateField('primary_color', e.target.value);
                      if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) {
                        document.documentElement.style.setProperty('--erp-primary', e.target.value);
                      }
                    }}
                    className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-slate-200">
              {[
                ['logo', 'Company Logo'],
                ['favicon', 'Favicon / Icon'],
                ['signature', 'Authorized Signature'],
                ['stamp', 'Company Stamp / Seal'],
              ].map(([kind, label]) => (
                <div key={kind} className="p-3 border border-slate-200 rounded-xl space-y-2">
                  <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>
                    {label}
                  </div>
                  {settings[`${kind}_url`] ? (
                    <img
                      src={settings[`${kind}_url`]}
                      alt={label}
                      className="h-14 w-full object-contain bg-slate-50 rounded p-1 border border-slate-100"
                    />
                  ) : (
                    <div className="h-14 flex items-center justify-center text-[10px] text-slate-400 bg-slate-50 rounded border border-dashed border-slate-300">
                      Not uploaded
                    </div>
                  )}
                  <label className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-bold cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3 h-3" />
                    <span>Upload Image</span>
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.svg"
                      className="hidden"
                      onChange={(e) => handleUpload(kind, e.target.files?.[0])}
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'currencies' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                  Base Reporting Currency
                </label>
                <select
                  value={settings.base_currency || 'USD'}
                  onChange={(e) => updateField('base_currency', e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-bold"
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleSyncFx}
                disabled={syncing}
                className="px-4 py-2 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                style={{ backgroundColor: 'var(--erp-primary)' }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? 'Syncing Live Rates...' : 'Auto-Sync Live FX Rates'}</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-left">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">Code</th>
                    <th className="px-4 py-2.5 font-bold">Name</th>
                    <th className="px-4 py-2.5 font-bold">Symbol</th>
                    <th className="px-4 py-2.5 font-bold">Decimals</th>
                    <th className="px-4 py-2.5 font-bold text-right">Rate (per 1 {settings.base_currency || 'USD'})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {currencies.map((c) => (
                    <tr key={c.code}>
                      <td className="px-4 py-2.5 font-mono font-bold">{c.code}</td>
                      <td className="px-4 py-2.5">{c.name}</td>
                      <td className="px-4 py-2.5">{c.symbol}</td>
                      <td className="px-4 py-2.5">{c.decimal_places}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">
                        {rates[c.code] ? Number(rates[c.code]).toLocaleString(undefined, { maximumFractionDigits: 6 }) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200">
              <form onSubmit={handleSetManualRate} className="p-4 border border-slate-200 rounded-xl space-y-3">
                <h3 className="text-xs font-bold uppercase">Manual FX Rate Override</h3>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    value={manualRate.from_currency}
                    onChange={(e) => setManualRate({ ...manualRate, from_currency: e.target.value.toUpperCase() })}
                    placeholder="FROM"
                    className="px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                  <input
                    value={manualRate.to_currency}
                    onChange={(e) => setManualRate({ ...manualRate, to_currency: e.target.value.toUpperCase() })}
                    placeholder="TO"
                    className="px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                  <input
                    type="number"
                    step="any"
                    value={manualRate.rate}
                    onChange={(e) => setManualRate({ ...manualRate, rate: e.target.value })}
                    placeholder="Rate"
                    className="px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                </div>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold">
                  Save Rate
                </button>
              </form>

              <form onSubmit={handleAddCurrency} className="p-4 border border-slate-200 rounded-xl space-y-3">
                <h3 className="text-xs font-bold uppercase">Add / Update Currency</h3>
                <div className="grid grid-cols-4 gap-2">
                  <input
                    maxLength={3}
                    value={newCurrency.code}
                    onChange={(e) => setNewCurrency({ ...newCurrency, code: e.target.value.toUpperCase() })}
                    placeholder="SGD"
                    className="px-2.5 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                  />
                  <input
                    value={newCurrency.name}
                    onChange={(e) => setNewCurrency({ ...newCurrency, name: e.target.value })}
                    placeholder="Singapore Dollar"
                    className="col-span-2 px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                  <input
                    value={newCurrency.symbol}
                    onChange={(e) => setNewCurrency({ ...newCurrency, symbol: e.target.value })}
                    placeholder="S$"
                    className="px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold">
                  Enable Currency
                </button>
              </form>
            </div>
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="space-y-4">
            {[
              ['terms_pi', 'Proforma Invoice Terms & Conditions'],
              ['terms_po', 'Purchase Order Terms & Conditions'],
              ['terms_invoice', 'Commercial Sales Invoice Terms & Conditions'],
              ['footer_note', 'Global PDF Footer Disclaimer'],
            ].map(([key, label]) => (
              <div key={key}>
                <label className="block text-[11px] font-bold uppercase mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                  {label}
                </label>
                <textarea
                  rows={3}
                  value={settings[key] || ''}
                  onChange={(e) => updateField(key, e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
            ))}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <h3 className="text-xs font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>
                PDF Layout Toggles (Applied Across All 14 PDFs)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-xs">
                {[
                  ['show_logo', 'Show Uploaded Company Logo'],
                  ['show_bank_details', 'Show Bank / Wire Details'],
                  ['show_terms', 'Show Terms & Conditions'],
                  ['show_stamp', 'Show Company Stamp'],
                  ['show_signature', 'Show Authorized Signature'],
                  ['show_footer_meta', 'Show Timestamp & Page Footer'],
                ].map(([k, label]) => {
                  const pdfLayout = settings.pdf_layout || {};
                  return (
                    <label
                      key={k}
                      className="flex items-center justify-between p-2.5 border border-slate-200 rounded-lg cursor-pointer hover:bg-slate-50"
                    >
                      <span className="font-semibold">{label}</span>
                      <input
                        type="checkbox"
                        checked={pdfLayout[k] !== false}
                        onChange={(e) =>
                          updateField('pdf_layout', { ...pdfLayout, [k]: e.target.checked })
                        }
                      />
                    </label>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={handlePreviewPdf}
              className="px-4 py-2 text-white rounded-lg text-xs font-bold flex items-center gap-1.5"
              style={{ backgroundColor: 'var(--erp-primary)' }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Branded Sample PDF</span>
            </button>
          </div>
        )}

        {activeTab === 'numbering' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-bold uppercase mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                  Fiscal Year Start Month
                </label>
                <select
                  value={settings.fiscal_year_start_month || 4}
                  onChange={(e) => updateField('fiscal_year_start_month', Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value={1}>January (Calendar Year)</option>
                  <option value={4}>April (e.g., India / UK FY)</option>
                  <option value={7}>July</option>
                  <option value={10}>October</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase mb-1" style={{ color: 'var(--erp-text-muted)' }}>
                  Display Date Format
                </label>
                <select
                  value={settings.date_format || 'YYYY-MM-DD'}
                  onChange={(e) => updateField('date_format', e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                >
                  <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {Object.entries(settings.doc_prefixes || {}).map(([docType, pfx]) => (
                <div key={docType} className="p-3 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold">{docType}</span>
                    <button
                      type="button"
                      onClick={() => handleTestSequence(docType)}
                      className="text-[10px] font-bold underline"
                      style={{ color: 'var(--erp-primary)' }}
                    >
                      Test #
                    </button>
                  </div>
                  <input
                    value={pfx}
                    onChange={(e) =>
                      updateField('doc_prefixes', { ...(settings.doc_prefixes || {}), [docType]: e.target.value.toUpperCase() })
                    }
                    className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs font-mono"
                  />
                </div>
              ))}
            </div>
            {sampleNumber && (
              <div className="text-xs font-mono px-3 py-2 rounded-lg bg-slate-50 border border-slate-200">
                Issued Sequence Preview: <strong>{sampleNumber}</strong>
              </div>
            )}
          </div>
        )}

        {activeTab === 'modules' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-bold uppercase mb-3" style={{ color: 'var(--erp-text-muted)' }}>
                Visible ERP Modules
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {Object.entries(settings.module_flags || {}).map(([key, enabled]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between p-2.5 border border-slate-200 rounded-lg text-xs cursor-pointer"
                  >
                    <span className="font-semibold capitalize">{key.replace(/_/g, ' ')}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(enabled)}
                      onChange={(e) =>
                        updateField('module_flags', { ...(settings.module_flags || {}), [key]: e.target.checked })
                      }
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <h3 className="text-xs font-bold uppercase mb-3" style={{ color: 'var(--erp-text-muted)' }}>
                Default Annual Leave Quotas (Days)
              </h3>
              <div className="grid grid-cols-3 gap-4 max-w-md">
                {['annual', 'sick', 'casual'].map((lk) => (
                  <div key={lk}>
                    <label className="block text-[11px] font-bold uppercase mb-1">{lk}</label>
                    <input
                      type="number"
                      min={0}
                      value={settings.leave_quotas?.[lk] ?? 0}
                      onChange={(e) =>
                        updateField('leave_quotas', { ...(settings.leave_quotas || {}), [lk]: Number(e.target.value) || 0 })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div>
                <h3 className="text-xs font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>
                  Custom Page &amp; Module Labels
                </h3>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>
                  Rename ERP headings to match your business terminology (leave blank for defaults).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {MENU_LABEL_KEYS.map((m) => (
                  <div key={m.key} className="flex items-center gap-2">
                    <span className="w-40 text-[11px] font-medium truncate" style={{ color: 'var(--erp-text-muted)' }}>
                      {m.defaultLabel}
                    </span>
                    <input
                      type="text"
                      value={settings.menu_labels?.[m.key] || ''}
                      placeholder={m.defaultLabel}
                      onChange={(e) =>
                        updateField('menu_labels', { ...(settings.menu_labels || {}), [m.key]: e.target.value })
                      }
                      className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

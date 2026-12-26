import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  FileSignature,
  Receipt,
  ShoppingCart,
  Users,
  Layers,
  ArrowUpRight,
  TrendingUp,
  Download,
  Wheat,
  PieChart as PieIcon,
  BarChart3,
  Printer,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  ArrowRight,
  Clock,
} from 'lucide-react';
import api from '../../services/api';
import PieDonutChart from './PieDonutChart';
import ExecutivePresentationModal from './ExecutivePresentationModal';
import OnboardingChecklist from './OnboardingChecklist';
import { useBusinessConfig } from '../../context/BusinessConfigContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useAuth } from '../../context/AuthContext';
import { useFeedback, Button, KpiCard, Tabs, PageHeader, SkeletonCards, Badge, HelpHint } from '../ui';

const WORKSPACE_LENSES = [
  { id: 'EXECUTIVE', label: 'Executive', moduleTab: 'ALL', ledger: 'ALL' },
  { id: 'SALES', label: 'Sales', moduleTab: 'SALES', ledger: 'COMMERCIAL' },
  { id: 'PROCUREMENT', label: 'Procurement', moduleTab: 'PURCHASE', ledger: 'SUPPLY' },
  { id: 'FINANCE', label: 'Finance', moduleTab: 'ALL', ledger: 'COMMERCIAL' },
  { id: 'WAREHOUSE', label: 'Warehouse', moduleTab: 'PURCHASE', ledger: 'SUPPLY' },
];

function computeDateRange(preset, customStart, customEnd) {
  const now = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  if (preset === 'MTD') return { start: iso(new Date(now.getFullYear(), now.getMonth(), 1)), end: iso(now) };
  if (preset === 'QTD') {
    const qMonth = Math.floor(now.getMonth() / 3) * 3;
    return { start: iso(new Date(now.getFullYear(), qMonth, 1)), end: iso(now) };
  }
  if (preset === 'YTD') return { start: `${now.getFullYear()}-01-01`, end: iso(now) };
  if (preset === 'CUSTOM') return { start: customStart || null, end: customEnd || null };
  return { start: null, end: null };
}

export default function MainDashboard({ onNavigate, onLensChange }) {
  const { branding, isModuleEnabled, formatDate } = useBusinessConfig();
  const { currencies, displayCurrency, convert, formatInDisplay } = useCurrency();
  const { hasPermission, normalizedRole } = useAuth();
  const feedback = useFeedback();
  const canViewInsights = hasPermission('EXECUTIVE_INSIGHTS_ACCESS');
  const canViewConcentration = hasPermission('PARTNER_CONCENTRATION_ACCESS');
  const canDateFilter = hasPermission('GLOBAL_DATE_FILTER_ACCESS');
  const canRoleWorkspace = hasPermission('ROLE_WORKSPACE_ACCESS');
  const canOnboarding = hasPermission('ONBOARDING_CHECKLIST_ACCESS');

  const defaultLens = useCallback(() => {
    const r = String(normalizedRole || '').toUpperCase();
    if (r === 'SALES') return 'SALES';
    if (r === 'PURCHASE' || r === 'IMPORT_PURCHASE') return 'PROCUREMENT';
    if (r === 'ACCOUNTANT' || r === 'CFO' || r === 'ACCOUNT_PAYMENT' || r === 'ACCOUNT_EXPENSE') return 'FINANCE';
    if (r === 'WAREHOUSE_MANAGER' || r === 'OPERATIONS') return 'WAREHOUSE';
    return 'EXECUTIVE';
  }, [normalizedRole]);

  const [dashData, setDashData] = useState(null);
  const [chartData, setChartData] = useState(null);
  const [agingData, setAgingData] = useState(null);
  const [insightsData, setInsightsData] = useState(null);
  const [partnerTab, setPartnerTab] = useState('BUYERS'); // 'BUYERS' | 'SUPPLIERS'
  const [ledgerFilter, setLedgerFilter] = useState('ALL'); // 'ALL' | 'COMMERCIAL' | 'SUPPLY' | 'DIRECTORY'
  const [workspaceLens, setWorkspaceLens] = useState(defaultLens);
  const [datePreset, setDatePreset] = useState('ALL'); // 'ALL' | 'MTD' | 'QTD' | 'YTD' | 'CUSTOM'
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [selectedModule, setSelectedModule] = useState('ALL'); // 'ALL' | 'SALES' | 'PURCHASE' | 'HR'
  const [presentationOpen, setPresentationOpen] = useState(false);

  const applyLens = (lensId) => {
    setWorkspaceLens(lensId);
    onLensChange?.(lensId);
    const meta = WORKSPACE_LENSES.find((l) => l.id === lensId);
    if (meta) {
      setSelectedModule(meta.moduleTab);
      setLedgerFilter(meta.ledger);
    }
  };

  useEffect(() => {
    const next = defaultLens();
    setWorkspaceLens(next);
    onLensChange?.(next);
  }, [defaultLens, onLensChange]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    const { start, end } = computeDateRange(datePreset, customStart, customEnd);
    const [sumRes, chartRes, agingRes, insightsRes] = await Promise.allSettled([
      api.getDashboardSummary(start, end),
      api.getPresentationCharts(),
      api.getBuyerAgingReport(),
      api.getDashboardBusinessInsights(start, end),
    ]);
    if (sumRes.status === 'fulfilled' && sumRes.value) setDashData(sumRes.value);
    if (chartRes.status === 'fulfilled' && chartRes.value) setChartData(chartRes.value);
    if (agingRes.status === 'fulfilled' && agingRes.value) setAgingData(agingRes.value);
    if (insightsRes.status === 'fulfilled' && insightsRes.value) setInsightsData(insightsRes.value);
    setLoading(false);
  }, [datePreset, customStart, customEnd]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const d = dashData || {};
  const baseCurr = d.currency || branding?.base_currency || 'USD';
  const so = d.salesOrders || {};
  const sc = d.salesContract || {};
  const si = d.salesInvoice || {};
  const po = d.purchaseOrders || {};
  const cn = d.containers || {};
  const pc = d.partnersCount || {};
  const agingSum = agingData?.summary || {};

  const c = chartData || {};
  const chartBaseCurr = c.currency || baseCurr;
  const displayCurrMeta = currencies.find((cr) => cr.code === displayCurrency);
  const displaySymbol = displayCurrMeta?.symbol || `${displayCurrency} `;
  const convertSeries = (rows) =>
    (Array.isArray(rows) ? rows : []).map((row) => ({
      ...row,
      value: convert(Number(row.value) || 0, chartBaseCurr, displayCurrency),
    }));

  const salesCharts = {
    ...(c.sales || { by_status: [], by_commodity: [], by_territory: [], total_revenue: 0, total_orders: 0, delivery_success_rate: '—' }),
    by_status: convertSeries(c.sales?.by_status),
    by_commodity: convertSeries(c.sales?.by_commodity),
    by_territory: convertSeries(c.sales?.by_territory),
  };
  const procurementCharts = {
    ...(c.procurement || { by_status: [], by_category: [], by_supplier: [], total_spend: 0, total_orders: 0, active_suppliers: 0, lead_time_days: '—' }),
    by_status: convertSeries(c.procurement?.by_status),
    by_category: convertSeries(c.procurement?.by_category),
    by_supplier: convertSeries(c.procurement?.by_supplier),
  };
  const hrCharts = {
    ...(c.hr || { by_department: [], by_performance_band: [], by_payroll_cost: [], total_headcount: 0, avg_rating: '—', retention_rate: '—', monthly_payroll: 0 }),
    // Keep headcount & performance bands as raw counts; convert payroll cost money series live!
    by_payroll_cost: convertSeries(c.hr?.by_payroll_cost),
  };

  const companyName = branding?.company_name || d.activeCompany || 'Your Company ERP';
  const tagline = branding?.tagline || 'Enterprise Resource Planning';
  const todayLabel = formatDate(new Date().toISOString().slice(0, 10));

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    const res = await api.downloadPdf(
      '/pdf/executive-summary',
      `Executive_Summary_${new Date().toISOString().slice(0, 10)}.pdf`
    );
    setDownloadingPdf(false);
    if (!res.ok) feedback.error(res.error || 'Could not generate Executive Summary PDF');
    else feedback.success('Executive Summary PDF downloaded.');
  };

  const handleOpenOperations = () => {
    if (isModuleEnabled('operations')) return onNavigate('operations');
    if (isModuleEnabled('export')) return onNavigate('export');
    if (isModuleEnabled('procurement')) return onNavigate('procurement');
    if (isModuleEnabled('finance')) return onNavigate('finance');
    return onNavigate('settings_studio');
  };

  const agingBaseCurr = agingData?.currency || baseCurr;
  const soPending = Number(so.bogApprovalPending ?? 0);
  const soAwait = Number(so.awaitingBuyerSign ?? 0);
  const soProc = Number(so.orderInProcess ?? 0);
  const soDone = Number(so.completed ?? 0);
  const siBilled = Number(si.totalBase || 0);
  const siOut = Number(si.outstandingBase || 0);
  const siCollected = Math.max(0, siBilled - siOut);
  const ar0 = Number(agingSum.totalCurrent || 0);
  const ar30 = Number(agingSum.total30Days || 0);
  const ar60Plus = Number(agingSum.total60Days || 0) + Number(agingSum.total90Plus || 0);
  const arTotal = ar0 + ar30 + ar60Plus;
  const poPending = Number(po.bogApprovalPending ?? 0);
  const poApproved = Number(po.approved ?? 0);
  const poPayOpen = Number(po.paymentPending ?? 0);
  const cnTotal = Number(cn.totalOrders ?? 0);
  const cnCustoms = Number(cn.pendingCustoms ?? 0);
  const cnLoaded = Number(cn.loaded ?? 0);
  const buyersCnt = Number(pc.registeredBuyers ?? 0);
  const suppliersCnt = Number(pc.qualifiedSuppliers ?? 0);

  const toneStyle = (tone) => {
    if (tone === 'warning') return { bg: 'var(--erp-warning-soft)', fg: 'var(--erp-warning-text)', dot: '#f59e0b' };
    if (tone === 'danger') return { bg: 'var(--erp-danger-soft)', fg: 'var(--erp-danger-text)', dot: '#ef4444' };
    if (tone === 'success') return { bg: 'var(--erp-success-soft)', fg: 'var(--erp-success-text)', dot: '#10b981' };
    if (tone === 'info') return { bg: 'var(--erp-info-soft)', fg: 'var(--erp-info-text)', dot: '#0284c7' };
    if (tone === 'primary') return { bg: 'var(--erp-primary-soft)', fg: 'var(--erp-primary-text)', dot: 'var(--erp-primary)' };
    return { bg: 'var(--erp-neutral-soft)', fg: 'var(--erp-text)', dot: 'var(--erp-border-strong)' };
  };

  const kpiCards = [
    {
      title: 'Sales Orders',
      group: 'COMMERCIAL',
      groupLabel: 'Commercial',
      icon: FileText,
      iconTone: 'primary',
      hero: formatInDisplay(so.totalBase || 0, baseCurr),
      heroSub: `${so.total ?? 0} total orders`,
      segments: [
        { val: soPending, color: '#f59e0b', label: 'Pending' },
        { val: soAwait, color: '#0284c7', label: 'Awaiting' },
        { val: soProc, color: 'var(--erp-primary)', label: 'In Process' },
        { val: soDone, color: '#10b981', label: 'Completed' },
      ],
      chips: [
        { label: 'Pending Approval', value: String(soPending), tone: soPending > 0 ? 'warning' : 'neutral', target: 'finance', subTab: 'sales_orders' },
        { label: 'Awaiting Sign', value: String(soAwait), tone: soAwait > 0 ? 'info' : 'neutral', target: 'finance', subTab: 'sales_orders' },
        { label: 'In Process', value: String(soProc), tone: 'primary', target: 'finance', subTab: 'sales_orders' },
        { label: 'Completed', value: String(soDone), tone: 'success', target: 'finance', subTab: 'sales_orders' },
      ],
      action: isModuleEnabled('finance') ? 'finance' : 'settings_studio',
      subTab: 'sales_orders',
      enabled: isModuleEnabled('finance') || isModuleEnabled('export'),
    },
    {
      title: 'Trade Contracts',
      group: 'COMMERCIAL',
      groupLabel: 'Commercial',
      icon: FileSignature,
      iconTone: 'warning',
      hero: formatInDisplay(sc.ytdRevenueUSD || 0, 'USD'),
      heroSub: `${sc.totalContracts ?? 0} active contracts`,
      segments: [],
      chips: [
        { label: 'Volume (MT)', value: `${Number(sc.ytdVolumeMT || 0).toLocaleString()} MT`, tone: 'neutral', target: isModuleEnabled('export') ? 'export' : 'import', subTab: null },
        { label: 'Volume (CBM)', value: `${Number(sc.ytdVolumeCBM || 0).toLocaleString()} CBM`, tone: 'neutral', target: isModuleEnabled('export') ? 'export' : 'import', subTab: null },
      ],
      action: isModuleEnabled('export') ? 'export' : isModuleEnabled('import') ? 'import' : 'settings_studio',
      subTab: null,
      enabled: isModuleEnabled('export') || isModuleEnabled('import'),
    },
    {
      title: 'Commercial Invoices',
      group: 'COMMERCIAL',
      groupLabel: 'Commercial',
      icon: Receipt,
      iconTone: 'info',
      hero: formatInDisplay(siBilled, baseCurr),
      heroSub: `${si.totalInvoices ?? 0} invoices issued`,
      segments: [
        { val: siCollected, color: '#10b981', label: 'Collected' },
        { val: siOut, color: '#f59e0b', label: 'Outstanding' },
      ],
      chips: [
        { label: 'Collected', value: formatInDisplay(siCollected, baseCurr), tone: 'success', target: 'finance', subTab: 'invoices' },
        { label: 'Outstanding', value: formatInDisplay(siOut, baseCurr), tone: siOut > 0 ? 'warning' : 'success', target: 'finance', subTab: 'invoices' },
      ],
      action: 'finance',
      subTab: 'invoices',
      enabled: isModuleEnabled('finance'),
    },
    {
      title: 'Receivables (AR Aging)',
      group: 'COMMERCIAL',
      groupLabel: 'Commercial',
      icon: Clock,
      iconTone: ar60Plus > 0 ? 'danger' : 'warning',
      hero: formatInDisplay(arTotal, agingBaseCurr),
      heroSub: ar60Plus > 0 ? 'Action needed on 61+ days' : 'No severely overdue balance',
      segments: [
        { val: ar0, color: '#10b981', label: '0–30d' },
        { val: ar30, color: '#f59e0b', label: '31–60d' },
        { val: ar60Plus, color: '#ef4444', label: '61+d' },
      ],
      chips: [
        { label: '0–30 Days', value: formatInDisplay(ar0, agingBaseCurr), tone: 'success', target: 'finance', subTab: 'buyer_aging' },
        { label: '31–60 Days', value: formatInDisplay(ar30, agingBaseCurr), tone: ar30 > 0 ? 'warning' : 'neutral', target: 'finance', subTab: 'buyer_aging' },
        { label: '61–90+ Days', value: formatInDisplay(ar60Plus, agingBaseCurr), tone: ar60Plus > 0 ? 'danger' : 'neutral', target: 'finance', subTab: 'buyer_aging' },
      ],
      action: 'finance',
      subTab: 'buyer_aging',
      enabled: isModuleEnabled('finance'),
    },
    {
      title: 'Purchase Orders',
      group: 'SUPPLY',
      groupLabel: 'Supply Chain',
      icon: ShoppingCart,
      iconTone: 'primary',
      hero: formatInDisplay(po.totalBase || 0, baseCurr),
      heroSub: `${po.total ?? 0} total POs`,
      segments: [
        { val: poPending, color: '#f59e0b', label: 'Pending' },
        { val: poApproved, color: '#10b981', label: 'Approved' },
      ],
      chips: [
        { label: 'Pending Approval', value: String(poPending), tone: poPending > 0 ? 'warning' : 'neutral', target: 'procurement', subTab: 'purchase_orders' },
        { label: 'Approved / Active', value: String(poApproved), tone: 'success', target: 'procurement', subTab: 'purchase_orders' },
        { label: 'Payment Open', value: String(poPayOpen), tone: poPayOpen > 0 ? 'info' : 'neutral', target: 'procurement', subTab: 'purchase_orders' },
      ],
      action: 'procurement',
      subTab: 'purchase_orders',
      enabled: isModuleEnabled('procurement'),
    },
    {
      title: 'Container Logistics',
      group: 'SUPPLY',
      groupLabel: 'Supply Chain',
      icon: Layers,
      iconTone: cnCustoms > 0 ? 'warning' : 'info',
      hero: `${cnTotal} Containers`,
      heroSub: cnCustoms > 0 ? `${cnCustoms} awaiting customs clearance` : 'All tracked units cleared',
      segments: [
        { val: cnCustoms, color: '#f59e0b', label: 'Pending Customs' },
        { val: cnLoaded, color: '#10b981', label: 'Loaded' },
        { val: Math.max(0, cnTotal - cnCustoms - cnLoaded), color: '#0284c7', label: 'Other' },
      ],
      chips: [
        { label: 'Pending Customs', value: String(cnCustoms), tone: cnCustoms > 0 ? 'warning' : 'neutral', target: isModuleEnabled('operations') ? 'operations' : 'export', subTab: null },
        { label: 'Loaded', value: String(cnLoaded), tone: 'success', target: isModuleEnabled('operations') ? 'operations' : 'export', subTab: null },
      ],
      action: isModuleEnabled('operations') ? 'operations' : 'export',
      subTab: null,
      enabled: isModuleEnabled('operations') || isModuleEnabled('export'),
    },
    {
      title: 'Buyers & Suppliers',
      group: 'DIRECTORY',
      groupLabel: 'Directory & HR',
      icon: Users,
      iconTone: 'warning',
      hero: `${buyersCnt + suppliersCnt} Partners`,
      heroSub: 'Verified trade counterparties',
      segments: [
        { val: buyersCnt, color: 'var(--erp-primary)', label: 'Buyers' },
        { val: suppliersCnt, color: '#f59e0b', label: 'Suppliers' },
      ],
      chips: [
        { label: 'Buyers', value: String(buyersCnt), tone: 'primary', target: 'buyers', subTab: null },
        { label: 'Suppliers', value: String(suppliersCnt), tone: 'warning', target: 'suppliers', subTab: null },
      ],
      action: 'buyers',
      subTab: null,
      enabled: isModuleEnabled('partners'),
    },
    {
      title: 'Product Catalog',
      group: 'DIRECTORY',
      groupLabel: 'Directory & HR',
      icon: Wheat,
      iconTone: 'info',
      hero: `${d.productsCount ?? 0} SKUs`,
      heroSub: 'Active catalog items',
      segments: [],
      chips: [
        { label: 'Proforma Invoices', value: String(d.proformaInvoicesCount ?? 0), tone: 'info', target: isModuleEnabled('procurement') ? 'procurement' : 'products', subTab: isModuleEnabled('procurement') ? 'pi_purchase' : null },
        { label: 'Catalog SKUs', value: String(d.productsCount ?? 0), tone: 'neutral', target: 'products', subTab: null },
      ],
      action: 'products',
      subTab: null,
      enabled: isModuleEnabled('products'),
    },
    {
      title: 'Workforce & HR',
      group: 'DIRECTORY',
      groupLabel: 'Directory & HR',
      icon: Users,
      iconTone: 'success',
      hero: `${d.activeEmployees ?? hrCharts.total_headcount ?? 0} Staff`,
      heroSub: `Avg appraisal ${hrCharts.avg_rating || '—'}`,
      segments: [],
      chips: [
        { label: 'Retention', value: hrCharts.retention_rate || '—', tone: 'success', target: 'employees', subTab: null },
        { label: 'Avg Rating', value: hrCharts.avg_rating || '—', tone: 'primary', target: isModuleEnabled('performance') ? 'performance' : 'employees', subTab: null },
      ],
      action: 'employees',
      subTab: null,
      enabled: isModuleEnabled('hr'),
    },
  ].filter((c) => c.enabled);

  const visibleLedgerCards =
    ledgerFilter === 'ALL' ? kpiCards : kpiCards.filter((c) => c.group === ledgerFilter);

  const moduleTabs = [
    { id: 'ALL', label: 'All Modules' },
    { id: 'SALES', label: 'Sales & Revenue' },
    ...(isModuleEnabled('procurement') ? [{ id: 'PURCHASE', label: 'Procurement' }] : []),
    ...(isModuleEnabled('hr') ? [{ id: 'HR', label: 'Workforce & HR' }] : []),
  ];

  return (
    <div className="print-document p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* 1. CLEAN EXECUTIVE PAGE HEADER */}
      <PageHeader
        breadcrumbs={['Workspace', 'Overview']}
        title={companyName}
        subtitle={`${tagline} · ${todayLabel} · Display Currency: ${displayCurrency}`}
        badge={<Badge tone="success" dot>Live Data</Badge>}
        actions={
          <div className="no-print flex items-center gap-2 flex-wrap">
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadDashboard} loading={loading} title="Refresh live metrics">
              Refresh
            </Button>
            <Button size="sm" icon={PieIcon} onClick={() => setPresentationOpen(true)} title="Launch fullscreen Boardroom Slide Deck">
              Executive Presentation
            </Button>
            <Button variant="secondary" size="sm" icon={Download} onClick={handleDownloadPdf} loading={downloadingPdf} title="Download real Executive Summary PDF">
              Export PDF
            </Button>
            <Button variant="secondary" size="sm" icon={Printer} onClick={() => window.print()} title="Print dashboard" />
            <Button variant="soft" size="sm" icon={TrendingUp} onClick={handleOpenOperations}>
              Operations
            </Button>
          </div>
        }
      />

      {/* 1B. ROLE WORKSPACE SWITCHER (#4) & GLOBAL DATE-RANGE FILTER (#8) */}
      {(canRoleWorkspace || canDateFilter) && (
        <div
          style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface)' }}
          className="no-print erp-card px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
        >
          {canRoleWorkspace ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold uppercase tracking-wider mr-1 inline-flex items-center gap-1" style={{ color: 'var(--erp-text-muted)' }}>
                Workspace
                <HelpHint text="Switch between tailored role views — automatically scopes charts and module cards below." />
              </span>
              {WORKSPACE_LENSES.map((lens) => {
                const active = workspaceLens === lens.id;
                return (
                  <button
                    key={lens.id}
                    type="button"
                    onClick={() => applyLens(lens.id)}
                    style={
                      active
                        ? { backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)', borderColor: 'var(--erp-primary)' }
                        : { backgroundColor: 'transparent', color: 'var(--erp-text-muted)', borderColor: 'var(--erp-border)' }
                    }
                    className="px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors hover:text-[var(--erp-text)]"
                  >
                    {lens.label}
                  </button>
                );
              })}
            </div>
          ) : <div />}

          {canDateFilter && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold uppercase tracking-wider mr-1 inline-flex items-center gap-1" style={{ color: 'var(--erp-text-muted)' }}>
                Period
                <HelpHint text="Filters live Sales Orders, Invoiced Revenue, Purchase Orders, and Monthly Trends from DuckDB." />
              </span>
              {['ALL', 'MTD', 'QTD', 'YTD', 'CUSTOM'].map((p) => {
                const active = datePreset === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setDatePreset(p)}
                    style={
                      active
                        ? { backgroundColor: 'var(--erp-primary)', color: '#ffffff' }
                        : { backgroundColor: 'var(--erp-surface-muted)', color: 'var(--erp-text-muted)' }
                    }
                    className="px-2.5 py-1 rounded-[6px] text-[11px] font-semibold transition-colors"
                  >
                    {p === 'ALL' ? 'All Time' : p === 'CUSTOM' ? 'Custom' : p}
                  </button>
                );
              })}
              {datePreset === 'CUSTOM' && (
                <div className="flex items-center gap-1.5 ml-1">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    aria-label="Start date"
                    style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                    className="border rounded-[6px] px-2 py-1 text-[11px]"
                  />
                  <span className="text-[11px]" style={{ color: 'var(--erp-text-muted)' }}>→</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    aria-label="End date"
                    style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                    className="border rounded-[6px] px-2 py-1 text-[11px]"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 1C. FIRST-RUN ONBOARDING CHECKLIST (#10) */}
      {canOnboarding && <OnboardingChecklist onNavigate={onNavigate} />}

      {/* 2. TOP KPI ROW (Ramp / Fiori Horizon inverted pyramid) */}
      {loading && !dashData ? (
        <SkeletonCards count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            label="Sales Orders"
            value={formatInDisplay(so.totalBase || 0, baseCurr)}
            subtext={`${so.total ?? 0} orders · ${so.bogApprovalPending ?? 0} pending approval`}
            icon={FileText}
            tone="primary"
            onClick={() => onNavigate(isModuleEnabled('finance') ? 'finance' : 'settings_studio')}
          />
          <KpiCard
            label="Invoiced Revenue"
            value={formatInDisplay(si.totalBase || 0, baseCurr)}
            subtext={`${formatInDisplay(si.outstandingBase || 0, baseCurr)} outstanding`}
            icon={Receipt}
            tone="info"
            onClick={() => onNavigate('finance')}
          />
          <KpiCard
            label="Purchase Orders"
            value={formatInDisplay(po.totalBase || 0, baseCurr)}
            subtext={`${po.total ?? 0} POs · ${po.bogApprovalPending ?? 0} awaiting approval`}
            icon={ShoppingCart}
            tone="warning"
            onClick={() => onNavigate('procurement')}
          />
          <KpiCard
            label="Active Workforce"
            value={`${d.activeEmployees ?? hrCharts.total_headcount ?? 0} Staff`}
            subtext={`${pc.registeredBuyers ?? 0} buyers · ${pc.qualifiedSuppliers ?? 0} suppliers`}
            icon={Users}
            tone="success"
            onClick={() => onNavigate('employees')}
          />
        </div>
      )}

      {/* 2B. BUSINESS INTELLIGENCE BRIEF: Needs Attention + Cash Collection & AR Aging Health */}
      {canViewInsights && !loading && dashData && (() => {
        const billed = Number(si.totalBase || 0);
        const outstanding = Number(si.outstandingBase || 0);
        const collected = Math.max(0, billed - outstanding);
        const collectionPct = billed > 0 ? Math.min(100, (collected / billed) * 100) : 0;

        const agingCurr = agingData?.currency || baseCurr;
        const agingRows = Array.isArray(agingData?.breakdown) ? agingData.breakdown : [];
        const sumAgingInDisplay = (field, fallbackVal) =>
          agingRows.length > 0
            ? agingRows.reduce(
                (acc, row) => acc + convert(Number(row[field] || 0), row.currency || agingCurr, displayCurrency),
                0
              )
            : convert(Number(fallbackVal || 0), agingCurr, displayCurrency);

        const a0 = sumAgingInDisplay('current_usd', agingSum.totalCurrent);
        const a30 = sumAgingInDisplay('days_30', agingSum.total30Days);
        const a60 = sumAgingInDisplay('days_60', agingSum.total60Days);
        const a90 = sumAgingInDisplay('days_90_plus', agingSum.total90Plus);
        const agingTotal = a0 + a30 + a60 + a90;
        const overdue60Plus = a60 + a90;

        const topProduct = [...salesCharts.by_commodity].sort((x, y) => y.value - x.value)[0];
        const topRegion = [...salesCharts.by_territory].sort((x, y) => y.value - x.value)[0];
        const commTotal = salesCharts.by_commodity.reduce((acc, r) => acc + (Number(r.value) || 0), 0);
        const regTotal = salesCharts.by_territory.reduce((acc, r) => acc + (Number(r.value) || 0), 0);

        const attentionItems = [
          {
            label: 'SO approvals pending',
            count: Number(so.bogApprovalPending || 0),
            detail: 'Awaiting manager sign-off',
            target: 'finance',
            subTab: 'sales_orders',
            tone: Number(so.bogApprovalPending || 0) > 0 ? 'warning' : 'success',
            enabled: isModuleEnabled('finance'),
          },
          {
            label: 'PO approvals pending',
            count: Number(po.bogApprovalPending || 0),
            detail: 'Procurement queue waiting',
            target: 'procurement',
            subTab: 'purchase_orders',
            tone: Number(po.bogApprovalPending || 0) > 0 ? 'warning' : 'success',
            enabled: isModuleEnabled('procurement'),
          },
          {
            label: 'Overdue AR (61+ days)',
            value: formatInDisplay(overdue60Plus, displayCurrency),
            count: overdue60Plus > 0 ? 1 : 0,
            detail: overdue60Plus > 0 ? 'Follow up with buyers' : 'All receivables current',
            target: 'finance',
            subTab: 'buyer_aging',
            tone: overdue60Plus > 0 ? 'danger' : 'success',
            enabled: isModuleEnabled('finance'),
          },
          {
            label: 'Pending customs',
            count: Number(cn.pendingCustoms || 0),
            detail: 'Containers awaiting clearance',
            target: 'operations',
            subTab: null,
            tone: Number(cn.pendingCustoms || 0) > 0 ? 'warning' : 'success',
            enabled: isModuleEnabled('operations') || isModuleEnabled('export'),
          },
        ].filter((it) => it.enabled);

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Needs Your Attention Action Queue */}
            <div className="lg:col-span-7 erp-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" style={{ color: 'var(--erp-warning)' }} />
                  <h2 className="text-[13px] font-bold" style={{ color: 'var(--erp-text)' }}>
                    Needs Attention Today
                  </h2>
                </div>
                <span className="text-[11px] font-medium" style={{ color: 'var(--erp-text-muted)' }}>
                  Live queues · click to act
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {attentionItems.map((it) => {
                  const isClear = it.tone === 'success';
                  const toneBg =
                    it.tone === 'danger'
                      ? 'var(--erp-danger-soft)'
                      : it.tone === 'warning'
                      ? 'var(--erp-warning-soft)'
                      : 'var(--erp-success-soft)';
                  const toneFg =
                    it.tone === 'danger'
                      ? 'var(--erp-danger-text)'
                      : it.tone === 'warning'
                      ? 'var(--erp-warning-text)'
                      : 'var(--erp-success-text)';
                  return (
                    <button
                      key={it.label}
                      type="button"
                      onClick={() => onNavigate(it.target, it.subTab)}
                      style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
                      className="text-left p-3 rounded-[9px] border hover:border-[var(--erp-primary)] transition-all flex items-center justify-between gap-3 group"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate" style={{ color: 'var(--erp-text)' }}>
                          {it.label}
                        </div>
                        <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>
                          {it.detail}
                        </div>
                      </div>
                      <span
                        style={{ backgroundColor: toneBg, color: toneFg }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold tabular-nums shrink-0"
                      >
                        {isClear ? <CheckCircle2 className="w-3 h-3" /> : null}
                        {it.value || it.count}
                        <ArrowRight className="w-3 h-3 opacity-60 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Quick Business Shortcuts */}
              <div className="pt-2 border-t flex flex-wrap items-center gap-2" style={{ borderColor: 'var(--erp-border)' }}>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider mr-1" style={{ color: 'var(--erp-text-muted)' }}>
                  Quick Actions:
                </span>
                {isModuleEnabled('finance') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('finance', 'sales_orders')}
                    style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold hover:opacity-85"
                  >
                    Sales Orders
                  </button>
                )}
                {isModuleEnabled('procurement') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('procurement', 'purchase_orders')}
                    style={{ backgroundColor: 'var(--erp-neutral-soft)', color: 'var(--erp-text)' }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold hover:opacity-85"
                  >
                    Purchase Orders
                  </button>
                )}
                {isModuleEnabled('inventory') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('inventory', 'stock')}
                    style={{ backgroundColor: 'var(--erp-neutral-soft)', color: 'var(--erp-text)' }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold hover:opacity-85"
                  >
                    Stock Levels
                  </button>
                )}
                {isModuleEnabled('finance') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('finance', 'buyer_aging')}
                    style={{ backgroundColor: 'var(--erp-neutral-soft)', color: 'var(--erp-text)' }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold hover:opacity-85"
                  >
                    AR Aging Report
                  </button>
                )}
              </div>
            </div>

            {/* Right: Plain-English Live Business Brief & Collection Health */}
            <div className="lg:col-span-5 erp-card p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Lightbulb className="w-4 h-4" style={{ color: 'var(--erp-primary)' }} />
                    <h2 className="text-[13px] font-bold" style={{ color: 'var(--erp-text)' }}>
                      Executive Brief
                    </h2>
                  </div>
                  <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}>
                    {displayCurrency}
                  </span>
                </div>

                {/* Cash Collection Ratio Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium" style={{ color: 'var(--erp-text-muted)' }}>Cash Collection Rate</span>
                    <span className="font-bold tabular-nums" style={{ color: 'var(--erp-success-text)' }}>
                      {collectionPct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--erp-neutral-soft)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${collectionPct}%`, backgroundColor: 'var(--erp-success)' }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] tabular-nums" style={{ color: 'var(--erp-text-muted)' }}>
                    <span>Collected: <strong style={{ color: 'var(--erp-text)' }}>{formatInDisplay(collected, baseCurr)}</strong></span>
                    <span>Due: <strong style={{ color: 'var(--erp-warning-text)' }}>{formatInDisplay(outstanding, baseCurr)}</strong></span>
                  </div>
                </div>

                {/* AR Aging Stacked Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium inline-flex items-center gap-1" style={{ color: 'var(--erp-text-muted)' }}>
                      <Clock className="w-3 h-3" /> Receivables Aging Split
                    </span>
                    <span className="font-semibold tabular-nums text-[11px]" style={{ color: 'var(--erp-text)' }}>
                      {formatInDisplay(agingTotal, displayCurrency)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden flex" style={{ backgroundColor: 'var(--erp-neutral-soft)' }}>
                    {agingTotal > 0 && (
                      <>
                        <div style={{ width: `${(a0 / agingTotal) * 100}%`, backgroundColor: '#10b981' }} title={`0-30d: ${formatInDisplay(a0, displayCurrency)}`} />
                        <div style={{ width: `${(a30 / agingTotal) * 100}%`, backgroundColor: '#f59e0b' }} title={`31-60d: ${formatInDisplay(a30, displayCurrency)}`} />
                        <div style={{ width: `${(a60 / agingTotal) * 100}%`, backgroundColor: '#f97316' }} title={`61-90d: ${formatInDisplay(a60, displayCurrency)}`} />
                        <div style={{ width: `${(a90 / agingTotal) * 100}%`, backgroundColor: '#ef4444' }} title={`90+d: ${formatInDisplay(a90, displayCurrency)}`} />
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px]" style={{ color: 'var(--erp-text-muted)' }}>
                    <span>● 0–30d: {formatInDisplay(a0, displayCurrency)}</span>
                    <span>● 31–60d: {formatInDisplay(a30, displayCurrency)}</span>
                    <span>● 61+d: {formatInDisplay(overdue60Plus, displayCurrency)}</span>
                  </div>
                </div>
              </div>

              {/* Plain-English Computed Takeaways */}
              <div className="pt-2.5 border-t space-y-1 text-[11.5px] leading-relaxed" style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}>
                {topProduct && commTotal > 0 && (
                  <p>
                    • Top product <strong style={{ color: 'var(--erp-text)' }}>{topProduct.label}</strong> drives{' '}
                    <strong className="tabular-nums" style={{ color: 'var(--erp-text)' }}>{((topProduct.value / commTotal) * 100).toFixed(1)}%</strong> of line value.
                  </p>
                )}
                {topRegion && regTotal > 0 && (
                  <p>
                    • <strong style={{ color: 'var(--erp-text)' }}>{topRegion.label}</strong> leads regional sales with{' '}
                    <strong className="tabular-nums" style={{ color: 'var(--erp-text)' }}>{((topRegion.value / regTotal) * 100).toFixed(1)}%</strong> share.
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 3. MODULE SELECTOR */}
      <div className="no-print">
        <Tabs tabs={moduleTabs} activeTab={selectedModule} onChange={setSelectedModule} variant="segmented" />
      </div>

      {/* 3. VISUAL ANALYTICS CHARTS */}
      {(selectedModule === 'ALL' || selectedModule === 'SALES') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <PieDonutChart
            data={salesCharts.by_status}
            title="Sales Order Status"
            subtitle={`Converted to ${displayCurrency}`}
            currency={displaySymbol}
            centerValue={String(so.total ?? salesCharts.total_orders ?? 0)}
            centerSub="Orders"
            isDonut
            onSliceClick={() => onNavigate('finance')}
            onDetailsClick={() => onNavigate('finance')}
          />
          <PieDonutChart
            data={salesCharts.by_commodity}
            title="Product Revenue Mix"
            subtitle={`Converted to ${displayCurrency}`}
            currency={displaySymbol}
            centerValue={displayCurrency}
            centerSub="Share"
            isDonut
            onSliceClick={() => onNavigate('products')}
            onDetailsClick={() => onNavigate('products')}
          />
          <PieDonutChart
            data={salesCharts.by_territory}
            title="Regional Distribution"
            subtitle={`Converted to ${displayCurrency}`}
            currency={displaySymbol}
            centerValue={salesCharts.delivery_success_rate || '0.0%'}
            centerSub="Completed"
            isDonut
            onSliceClick={() => onNavigate('finance')}
            onDetailsClick={() => onNavigate('reports')}
          />
        </div>
      )}

      {(selectedModule === 'ALL' || selectedModule === 'PURCHASE') && isModuleEnabled('procurement') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <PieDonutChart
            data={procurementCharts.by_status}
            title="Purchase Order Status"
            subtitle={`Converted to ${displayCurrency}`}
            currency={displaySymbol}
            centerValue={String(po.total ?? procurementCharts.total_orders ?? 0)}
            centerSub="POs"
            isDonut
            onSliceClick={() => onNavigate('procurement')}
            onDetailsClick={() => onNavigate('procurement')}
          />
          <PieDonutChart
            data={procurementCharts.by_category}
            title="Spend Categories"
            subtitle={`Converted to ${displayCurrency}`}
            currency={displaySymbol}
            centerValue={String(pc.qualifiedSuppliers ?? procurementCharts.active_suppliers ?? 0)}
            centerSub="Suppliers"
            isDonut
            onSliceClick={() => onNavigate('procurement')}
            onDetailsClick={() => onNavigate('procurement')}
          />
          <PieDonutChart
            data={procurementCharts.by_supplier}
            title="Top Suppliers"
            subtitle={`Converted to ${displayCurrency}`}
            currency={displaySymbol}
            centerValue={procurementCharts.lead_time_days || '0 POs'}
            centerSub="Orders"
            isDonut
            onSliceClick={() => onNavigate('suppliers')}
            onDetailsClick={() => onNavigate('suppliers')}
          />
        </div>
      )}

      {(selectedModule === 'ALL' || selectedModule === 'HR') && isModuleEnabled('hr') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <PieDonutChart
            data={hrCharts.by_department}
            title="Department Headcount"
            subtitle="Active personnel count"
            centerValue={String(d.activeEmployees ?? hrCharts.total_headcount ?? 0)}
            centerSub="Staff"
            isDonut
            onSliceClick={() => onNavigate('employees')}
            onDetailsClick={() => onNavigate('employees')}
          />
          <PieDonutChart
            data={hrCharts.by_performance_band}
            title="Performance Bands"
            subtitle="Review score distribution"
            centerValue={hrCharts.avg_rating || 'N/A'}
            centerSub="Avg Rating"
            isDonut
            onSliceClick={() => onNavigate('performance')}
            onDetailsClick={() => onNavigate('performance')}
          />
          <PieDonutChart
            data={hrCharts.by_payroll_cost}
            title="Compensation Mix"
            subtitle={`Converted to ${displayCurrency}`}
            currency={displaySymbol}
            centerValue={formatInDisplay(hrCharts.monthly_payroll || 0, baseCurr)}
            centerSub="Net Pay"
            isDonut
            onSliceClick={() => onNavigate(isModuleEnabled('payroll') ? 'payroll' : 'employees')}
            onDetailsClick={() => onNavigate(isModuleEnabled('payroll') ? 'payroll' : 'employees')}
          />
        </div>
      )}

      {/* 3B. REVENUE vs. SPEND TREND & PARTNER CONCENTRATION (100% live) */}
      {(canViewInsights || canViewConcentration) && !loading && insightsData && (() => {
        const insCurr = insightsData.currency || baseCurr;
        const trends = Array.isArray(insightsData.monthly_trends) ? insightsData.monthly_trends : [];
        const totals = insightsData.totals || {};
        const topBuyers = Array.isArray(insightsData.top_buyers) ? insightsData.top_buyers : [];
        const topSuppliers = Array.isArray(insightsData.top_suppliers) ? insightsData.top_suppliers : [];

        const fmtCompact = (valBase) => {
          const v = convert(Number(valBase || 0), insCurr, displayCurrency);
          const abs = Math.abs(v);
          const sign = v < 0 ? '-' : '';
          if (abs >= 1e9) return `${sign}${displaySymbol}${(abs / 1e9).toFixed(2)}B`;
          if (abs >= 1e6) return `${sign}${displaySymbol}${(abs / 1e6).toFixed(2)}M`;
          if (abs >= 1e3) return `${sign}${displaySymbol}${(abs / 1e3).toFixed(1)}k`;
          return `${sign}${displaySymbol}${abs.toFixed(0)}`;
        };

        const chartW = 580;
        const chartH = 190;
        const padL = 56;
        const padR = 16;
        const padT = 16;
        const padB = 34;
        const plotW = chartW - padL - padR;
        const plotH = chartH - padT - padB;
        const rawMax = Math.max(
          1,
          ...trends.map((m) => Math.max(Number(m.revenue || 0), Number(m.spend || 0)))
        );
        const yMax = rawMax * 1.15;
        const slotW = trends.length > 0 ? plotW / trends.length : plotW;
        const barW = Math.min(26, Math.max(10, slotW * 0.3));
        const activeMonth = hoveredMonthIdx !== null ? trends[hoveredMonthIdx] : trends[trends.length - 1];
        const netMarginVal = Number(totals.net_margin || 0);
        const netMarginPct = Number(totals.margin_pct || 0);

        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Monthly Revenue vs Purchase Spend Trend */}
            {canViewInsights && (
            <div className={`${canViewConcentration ? 'lg:col-span-7' : 'lg:col-span-12'} erp-card p-5 space-y-3`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-bold" style={{ color: 'var(--erp-text)' }}>
                    Revenue vs. Purchase Spend Trend
                  </h2>
                  <p className="text-[11.5px]" style={{ color: 'var(--erp-text-muted)' }}>
                    Monthly billed revenue vs. PO commitments ({displayCurrency})
                  </p>
                </div>
                <span
                  style={{
                    backgroundColor: netMarginVal >= 0 ? 'var(--erp-success-soft)' : 'var(--erp-danger-soft)',
                    color: netMarginVal >= 0 ? 'var(--erp-success-text)' : 'var(--erp-danger-text)',
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums"
                  title="Billed Revenue minus PO Spend (excludes unsold inventory value)"
                >
                  Net Spread: {fmtCompact(netMarginVal)} ({netMarginPct >= 0 ? '+' : ''}{netMarginPct.toFixed(1)}%)
                </span>
              </div>

              {trends.length === 0 ? (
                <div className="h-[190px] flex items-center justify-center text-xs" style={{ color: 'var(--erp-text-muted)' }}>
                  No dated invoices or purchase orders yet.
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto min-w-[360px]" role="img" aria-label="Monthly Revenue vs Purchase Spend chart">
                    {[0, 0.5, 1].map((frac) => {
                      const y = padT + plotH * (1 - frac);
                      return (
                        <g key={frac}>
                          <line
                            x1={padL}
                            y1={y}
                            x2={chartW - padR}
                            y2={y}
                            stroke="var(--erp-border)"
                            strokeDasharray={frac === 0 ? undefined : '4 4'}
                            strokeWidth="1"
                          />
                          <text
                            x={padL - 8}
                            y={y + 3.5}
                            textAnchor="end"
                            fontSize="10"
                            fill="var(--erp-text-muted)"
                            className="tabular-nums"
                          >
                            {fmtCompact(yMax * frac)}
                          </text>
                        </g>
                      );
                    })}

                    {trends.map((m, idx) => {
                      const cx = padL + idx * slotW + slotW / 2;
                      const revH = (Number(m.revenue || 0) / yMax) * plotH;
                      const spH = (Number(m.spend || 0) / yMax) * plotH;
                      const isActive = activeMonth && m.month === activeMonth.month;
                      return (
                        <g
                          key={m.month}
                          onMouseEnter={() => setHoveredMonthIdx(idx)}
                          onMouseLeave={() => setHoveredMonthIdx(null)}
                          className="cursor-pointer"
                        >
                          {isActive && (
                            <rect
                              x={padL + idx * slotW + 2}
                              y={padT}
                              width={Math.max(8, slotW - 4)}
                              height={plotH}
                              rx="6"
                              fill="var(--erp-primary-soft)"
                              opacity="0.45"
                            />
                          )}
                          <rect
                            x={cx - barW - 2}
                            y={padT + plotH - revH}
                            width={barW}
                            height={Math.max(revH, m.revenue > 0 ? 3 : 0)}
                            rx="4"
                            fill="var(--erp-primary)"
                          />
                          <rect
                            x={cx + 2}
                            y={padT + plotH - spH}
                            width={barW}
                            height={Math.max(spH, m.spend > 0 ? 3 : 0)}
                            rx="4"
                            fill="#f59e0b"
                          />
                          <text
                            x={cx}
                            y={chartH - 12}
                            textAnchor="middle"
                            fontSize="10.5"
                            fontWeight={isActive ? '700' : '500'}
                            fill={isActive ? 'var(--erp-text)' : 'var(--erp-text-muted)'}
                          >
                            {m.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}

              <div className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}>
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: 'var(--erp-primary)' }} />
                    Invoiced Revenue
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: '#f59e0b' }} />
                    Purchase Spend
                  </span>
                </div>
                {activeMonth && (
                  <div className="tabular-nums font-medium" style={{ color: 'var(--erp-text)' }}>
                    <strong>{activeMonth.label}:</strong> Rev {formatInDisplay(activeMonth.revenue, insCurr)} · Spend {formatInDisplay(activeMonth.spend, insCurr)} · Diff{' '}
                    <span style={{ color: activeMonth.margin >= 0 ? 'var(--erp-success-text)' : 'var(--erp-danger-text)' }}>
                      {formatInDisplay(activeMonth.margin, insCurr)}
                    </span>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* Top Buyers / Suppliers Concentration Leaderboard */}
            {canViewConcentration && (
            <div className={`${canViewInsights ? 'lg:col-span-5' : 'lg:col-span-12'} erp-card p-5 space-y-3 flex flex-col`}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[14px] font-bold" style={{ color: 'var(--erp-text)' }}>
                    Partner Concentration
                  </h2>
                  <p className="text-[11.5px]" style={{ color: 'var(--erp-text-muted)' }}>
                    Top accounts by {partnerTab === 'BUYERS' ? 'invoiced revenue' : 'PO spend'}
                  </p>
                </div>
                <div
                  className="inline-flex p-0.5 rounded-[8px] border"
                  style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
                >
                  <button
                    type="button"
                    onClick={() => setPartnerTab('BUYERS')}
                    style={{
                      backgroundColor: partnerTab === 'BUYERS' ? 'var(--erp-surface)' : 'transparent',
                      color: partnerTab === 'BUYERS' ? 'var(--erp-text)' : 'var(--erp-text-muted)',
                    }}
                    className="px-2.5 py-1 rounded-[6px] text-[11px] font-semibold transition-all"
                  >
                    Buyers
                  </button>
                  <button
                    type="button"
                    onClick={() => setPartnerTab('SUPPLIERS')}
                    style={{
                      backgroundColor: partnerTab === 'SUPPLIERS' ? 'var(--erp-surface)' : 'transparent',
                      color: partnerTab === 'SUPPLIERS' ? 'var(--erp-text)' : 'var(--erp-text-muted)',
                    }}
                    className="px-2.5 py-1 rounded-[6px] text-[11px] font-semibold transition-all"
                  >
                    Suppliers
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 flex-1">
                {partnerTab === 'BUYERS' ? (
                  topBuyers.length === 0 ? (
                    <div className="h-32 flex items-center justify-center text-xs" style={{ color: 'var(--erp-text-muted)' }}>
                      No buyer invoices recorded yet.
                    </div>
                  ) : (
                    topBuyers.map((b, idx) => (
                      <button
                        key={b.name}
                        type="button"
                        onClick={() => onNavigate('finance', 'buyer_aging')}
                        className="w-full text-left p-2.5 rounded-[8px] border hover:border-[var(--erp-primary)] transition-colors space-y-1.5"
                        style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold truncate" style={{ color: 'var(--erp-text)' }}>
                            {idx + 1}. {b.name}
                          </span>
                          <span className="font-bold tabular-nums shrink-0" style={{ color: 'var(--erp-text)' }}>
                            {formatInDisplay(b.billed, insCurr)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--erp-neutral-soft)' }}>
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.min(100, b.share_pct || 0)}%`, backgroundColor: 'var(--erp-primary)' }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10.5px] tabular-nums" style={{ color: 'var(--erp-text-muted)' }}>
                          <span>{b.invoice_count} inv · {Number(b.share_pct || 0).toFixed(1)}% share</span>
                          <span style={{ color: b.outstanding > 0 ? 'var(--erp-warning-text)' : 'var(--erp-success-text)' }}>
                            {b.outstanding > 0 ? `Due ${formatInDisplay(b.outstanding, insCurr)}` : 'Settled'}
                          </span>
                        </div>
                      </button>
                    ))
                  )
                ) : topSuppliers.length === 0 ? (
                  <div className="h-32 flex items-center justify-center text-xs" style={{ color: 'var(--erp-text-muted)' }}>
                    No supplier purchase orders recorded yet.
                  </div>
                ) : (
                  topSuppliers.map((s, idx) => (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => onNavigate('procurement', 'purchase_orders')}
                      className="w-full text-left p-2.5 rounded-[8px] border hover:border-[var(--erp-primary)] transition-colors space-y-1.5"
                      style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold truncate" style={{ color: 'var(--erp-text)' }}>
                          {idx + 1}. {s.name}
                        </span>
                        <span className="font-bold tabular-nums shrink-0" style={{ color: 'var(--erp-text)' }}>
                          {formatInDisplay(s.spend, insCurr)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--erp-neutral-soft)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(100, s.share_pct || 0)}%`, backgroundColor: '#f59e0b' }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10.5px] tabular-nums" style={{ color: 'var(--erp-text-muted)' }}>
                        <span>{s.po_count} PO{s.po_count === 1 ? '' : 's'}</span>
                        <span>{Number(s.share_pct || 0).toFixed(1)}% of total spend</span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
            )}
          </div>
        );
      })()}

      {/* 4. MODERN MODULE PULSE CARDS */}
      <div className="space-y-4 pt-5 border-t" style={{ borderColor: 'var(--erp-border)' }}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
            >
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold leading-tight" style={{ color: 'var(--erp-text)' }}>
                Live Module Overview
              </h2>
              <p className="text-[11.5px]" style={{ color: 'var(--erp-text-muted)' }}>
                {visibleLedgerCards.length} active modules · click any pill to jump straight to its queue
              </p>
            </div>
          </div>

          <div
            className="no-print inline-flex items-center flex-wrap gap-1 p-1 rounded-[10px] border"
            style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
          >
            {[
              { id: 'ALL', label: `All (${kpiCards.length})` },
              { id: 'COMMERCIAL', label: 'Commercial' },
              { id: 'SUPPLY', label: 'Supply Chain' },
              { id: 'DIRECTORY', label: 'Directory & HR' },
            ].map((pill) => {
              const active = ledgerFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setLedgerFilter(pill.id)}
                  style={{
                    backgroundColor: active ? 'var(--erp-surface)' : 'transparent',
                    color: active ? 'var(--erp-text)' : 'var(--erp-text-muted)',
                    boxShadow: active ? '0 1px 2px rgba(15, 23, 42, 0.08)' : 'none',
                  }}
                  className="px-2.5 py-1 rounded-[7px] text-[11.5px] font-semibold transition-all"
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleLedgerCards.map((card) => {
            const Icon = card.icon;
            const iconStyle = toneStyle(card.iconTone);
            const segSum = card.segments.reduce((acc, s) => acc + Math.max(0, Number(s.val || 0)), 0);
            return (
              <div
                key={card.title}
                onClick={() => onNavigate(card.action, card.subTab)}
                className="erp-card erp-glow-hover p-4 cursor-pointer flex flex-col gap-3.5 group transition-all"
              >
                {/* Top Header: Soft Icon + Title + Category Tag + Arrow */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                      style={{ backgroundColor: iconStyle.bg, color: iconStyle.fg }}
                    >
                      <Icon className="w-[18px] h-[18px]" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-[13.5px] font-bold truncate leading-snug" style={{ color: 'var(--erp-text)' }}>
                        {card.title}
                      </h3>
                      <span className="text-[10.5px] font-medium" style={{ color: 'var(--erp-text-muted)' }}>
                        {card.groupLabel}
                      </span>
                    </div>
                  </div>
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors group-hover:bg-[var(--erp-primary-soft)]"
                    style={{ color: 'var(--erp-text-muted)' }}
                  >
                    <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </span>
                </div>

                {/* Hero Metric */}
                <div>
                  <div className="text-[22px] font-extrabold tracking-tight tabular-nums leading-tight" style={{ color: 'var(--erp-text)' }}>
                    {card.hero}
                  </div>
                  <div className="text-[11.5px] mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>
                    {card.heroSub}
                  </div>
                </div>

                {/* Mini Segmented Status Bar */}
                {segSum > 0 && (
                  <div
                    className="h-1.5 rounded-full overflow-hidden flex gap-px"
                    style={{ backgroundColor: 'var(--erp-neutral-soft)' }}
                  >
                    {card.segments
                      .filter((s) => Number(s.val || 0) > 0)
                      .map((s) => (
                        <div
                          key={s.label}
                          title={`${s.label}: ${((Number(s.val) / segSum) * 100).toFixed(0)}%`}
                          style={{
                            width: `${(Number(s.val) / segSum) * 100}%`,
                            backgroundColor: s.color,
                          }}
                          className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-500"
                        />
                      ))}
                  </div>
                )}

                {/* Clickable Breakdown Sub-Chips */}
                <div className="mt-auto pt-2.5 border-t flex flex-wrap gap-1.5" style={{ borderColor: 'var(--erp-border)' }}>
                  {card.chips.map((chip) => {
                    const st = toneStyle(chip.tone);
                    return (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate(chip.target, chip.subTab);
                        }}
                        style={{
                          backgroundColor: chip.tone === 'neutral' ? 'var(--erp-surface-muted)' : st.bg,
                          color: chip.tone === 'neutral' ? 'var(--erp-text-muted)' : st.fg,
                          borderColor: 'transparent',
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold hover:brightness-95 transition-all"
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: st.dot }}
                        />
                        <span>{chip.label}</span>
                        <strong className="tabular-nums font-bold" style={{ color: chip.tone === 'neutral' ? 'var(--erp-text)' : st.fg }}>
                          {chip.value}
                        </strong>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. FULLSCREEN BOARDROOM PRESENTATION DECK */}
      <ExecutivePresentationModal
        isOpen={presentationOpen}
        onClose={() => setPresentationOpen(false)}
        dashData={dashData}
        salesCharts={salesCharts}
        procurementCharts={procurementCharts}
        hrCharts={hrCharts}
        agingData={agingData}
      />
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Printer,
  X,
  TrendingUp,
  ShoppingCart,
  Users,
  Receipt,
  LayoutDashboard,
} from 'lucide-react';
import PieDonutChart from './PieDonutChart';
import { useBusinessConfig } from '../../context/BusinessConfigContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useFeedback } from '../ui';
import api from '../../services/api';

const AUTO_ADVANCE_MS = 8000;

export default function ExecutivePresentationModal({
  isOpen,
  onClose,
  dashData,
  salesCharts,
  procurementCharts,
  hrCharts,
  agingData,
}) {
  const { branding, formatDate, isModuleEnabled } = useBusinessConfig();
  const { currencies, displayCurrency, formatInDisplay } = useCurrency();
  const displayCurrMeta = currencies.find((cr) => cr.code === displayCurrency);
  const displaySymbol = displayCurrMeta?.symbol || `${displayCurrency} `;
  const feedback = useFeedback();

  const [slideIdx, setSlideIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const containerRef = useRef(null);

  const d = dashData || {};
  const baseCurr = d.currency || branding?.base_currency || 'USD';
  const so = d.salesOrders || {};
  const si = d.salesInvoice || {};
  const po = d.purchaseOrders || {};
  const sc = d.salesContract || {};
  const cn = d.containers || {};
  const pc = d.partnersCount || {};
  const agingSum = agingData?.summary || {};
  const agingRows = agingData?.breakdown || [];

  const slides = useMemo(() => {
    const list = [
      { id: 'overview', title: 'Executive Overview', icon: LayoutDashboard },
      { id: 'sales', title: 'Sales & Revenue', icon: TrendingUp },
    ];
    if (isModuleEnabled('procurement')) {
      list.push({ id: 'procurement', title: 'Procurement & Spend', icon: ShoppingCart });
    }
    if (isModuleEnabled('hr')) {
      list.push({ id: 'hr', title: 'Workforce & Payroll', icon: Users });
    }
    if (isModuleEnabled('finance')) {
      list.push({ id: 'receivables', title: 'Receivables & Aging', icon: Receipt });
    }
    return list;
  }, [isModuleEnabled]);

  const total = slides.length;
  const safeIdx = Math.min(slideIdx, Math.max(0, total - 1));
  const current = slides[safeIdx] || slides[0];

  useEffect(() => {
    if (!isOpen) return;
    setSlideIdx(0);
    setAutoPlay(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowRight') {
        setSlideIdx((i) => (i + 1) % total);
      } else if (e.key === 'ArrowLeft') {
        setSlideIdx((i) => (i - 1 + total) % total);
      } else if (e.key === ' ') {
        e.preventDefault();
        setAutoPlay((p) => !p);
      } else if (e.key.toLowerCase() === 'f') {
        toggleFullscreen();
      }
    };
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('keydown', onKey);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, [isOpen, total, onClose]);

  useEffect(() => {
    if (!isOpen || !autoPlay) return;
    const t = setInterval(() => {
      setSlideIdx((i) => (i + 1) % total);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(t);
  }, [isOpen, autoPlay, total]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
      containerRef.current.requestFullscreen().catch(() => {});
    } else if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    const res = await api.downloadPdf(
      '/pdf/executive-summary',
      `Executive_Summary_${new Date().toISOString().slice(0, 10)}.pdf`
    );
    setDownloading(false);
    if (!res.ok) feedback.error(res.error || 'Could not download Executive Summary PDF');
    else feedback.success('Executive Summary PDF downloaded.');
  };

  if (!isOpen) return null;

  const companyName = branding?.company_name || d.activeCompany || 'Your Company ERP';
  const tagline = branding?.tagline || 'Executive Boardroom Briefing';
  const todayLabel = formatDate(new Date().toISOString().slice(0, 10));

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[120] flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--erp-bg)', color: 'var(--erp-text)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Executive Presentation Deck"
    >
      {/* Top Deck Bar */}
      <div
        className="no-print px-5 py-3 border-b flex items-center justify-between gap-3 shrink-0"
        style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {branding?.logo_url ? (
            <img src={branding.logo_url} alt={companyName} className="w-8 h-8 object-contain rounded bg-white border border-slate-200 p-0.5 shrink-0" />
          ) : (
            <div
              className="w-8 h-8 rounded-lg text-white font-black text-xs flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--erp-primary)' }}
            >
              {(branding?.company_short_name || companyName.slice(0, 2)).slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-black truncate">{companyName} — Boardroom Briefing</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
              {todayLabel} • Live Currency: {displayCurrency} • Slide {safeIdx + 1} of {total}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 hover:opacity-90"
            style={{ borderColor: 'var(--erp-border)', color: autoPlay ? 'var(--erp-primary)' : 'var(--erp-text)' }}
            title="Auto-advance slides (Space)"
          >
            {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{autoPlay ? 'Pause' : 'Play'}</span>
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-lg border hover:opacity-90"
            style={{ borderColor: 'var(--erp-border)' }}
            title="Toggle Fullscreen (F)"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="px-3 py-1.5 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
            style={{ backgroundColor: '#059669' }}
            title="Download live ReportLab Executive Summary PDF"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{downloading ? 'Generating...' : 'PDF'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="p-1.5 rounded-lg border hover:opacity-90"
            style={{ borderColor: 'var(--erp-border)' }}
            title="Print current slide"
          >
            <Printer className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border hover:bg-rose-50 hover:text-rose-600"
            style={{ borderColor: 'var(--erp-border)' }}
            title="Exit presentation (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="no-print h-1 w-full bg-slate-200/60 shrink-0">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${((safeIdx + 1) / total) * 100}%`, backgroundColor: 'var(--erp-primary)' }}
        />
      </div>

      {/* Slide Canvas */}
      <div className="print-document flex-1 overflow-y-auto p-6 sm:p-10 flex items-center justify-center">
        <div className="w-full max-w-6xl space-y-6">
          {/* Slide 1: Executive Overview */}
          {current.id === 'overview' && (
            <div className="space-y-6">
              <div
                className="rounded-2xl p-8 text-white shadow-xl"
                style={{ background: 'linear-gradient(135deg, var(--erp-primary) 0%, #0f172a 100%)' }}
              >
                <div className="text-xs font-bold uppercase tracking-[0.2em] opacity-80">{tagline}</div>
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight mt-2">{companyName}</h1>
                <p className="text-sm opacity-85 mt-2">
                  Live Boardroom Executive Snapshot • As of {todayLabel} • Displayed in {displayCurrency}
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Sales Orders Total', val: formatInDisplay(so.totalBase || 0, baseCurr), sub: `${so.total ?? 0} Orders • ${so.completed ?? 0} Completed` },
                  { label: 'Invoiced Revenue', val: formatInDisplay(si.totalBase || 0, baseCurr), sub: `${si.totalInvoices ?? 0} Invoices • ${formatInDisplay(si.outstandingBase || 0, baseCurr)} Due` },
                  { label: 'Procurement Spend', val: formatInDisplay(po.totalBase || 0, baseCurr), sub: `${po.total ?? 0} POs • ${po.approved ?? 0} Approved` },
                  { label: 'Active Workforce', val: `${d.activeEmployees ?? hrCharts.total_headcount ?? 0} Staff`, sub: `${pc.registeredBuyers ?? 0} Buyers • ${pc.qualifiedSuppliers ?? 0} Suppliers` },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="rounded-2xl border p-5 shadow-sm"
                    style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
                  >
                    <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                      {k.label}
                    </div>
                    <div className="text-2xl sm:text-3xl font-black mt-2 tracking-tight" style={{ color: 'var(--erp-primary)' }}>
                      {k.val}
                    </div>
                    <div className="text-xs mt-1.5 font-medium" style={{ color: 'var(--erp-text-muted)' }}>
                      {k.sub}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                  <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>Trade Contracts</div>
                  <div className="text-lg font-black mt-1">{sc.totalContracts ?? 0} Active • {formatInDisplay(sc.ytdRevenueUSD || 0, 'USD')}</div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>{Number(sc.ytdVolumeMT || 0).toLocaleString()} MT | {Number(sc.ytdVolumeCBM || 0).toLocaleString()} CBM</div>
                </div>
                <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                  <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>Containers &amp; Logistics</div>
                  <div className="text-lg font-black mt-1">{cn.totalOrders ?? 0} Tracked</div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>Pending Customs: {cn.pendingCustoms ?? 0} • Loaded: {cn.loaded ?? 0}</div>
                </div>
                <div className="rounded-xl border p-4" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                  <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>Catalog &amp; Proforma Pipeline</div>
                  <div className="text-lg font-black mt-1">{d.productsCount ?? 0} Active SKUs</div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>{d.proformaInvoicesCount ?? 0} Proforma Invoices</div>
                </div>
              </div>
            </div>
          )}

          {/* Slide 2: Sales & Revenue */}
          {current.id === 'sales' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--erp-primary)' }}>Commercial Performance</div>
                  <h2 className="text-2xl sm:text-3xl font-black">Sales &amp; Revenue Breakdown</h2>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>Live Orders Value</div>
                  <div className="text-2xl font-black" style={{ color: 'var(--erp-primary)' }}>
                    {formatInDisplay(so.totalBase || salesCharts.total_revenue || 0, baseCurr)}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <PieDonutChart data={salesCharts.by_status} title="Order Lifecycle" currency={displaySymbol} centerValue={String(so.total ?? salesCharts.total_orders ?? 0)} centerSub="Orders" isDonut />
                <PieDonutChart data={salesCharts.by_commodity} title="Product Mix" currency={displaySymbol} centerValue={displayCurrency} centerSub="Revenue Share" isDonut />
                <PieDonutChart data={salesCharts.by_territory} title="Regional Mix" currency={displaySymbol} centerValue={salesCharts.delivery_success_rate || '—'} centerSub="On-Time" isDonut />
              </div>
            </div>
          )}

          {/* Slide 3: Procurement */}
          {current.id === 'procurement' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--erp-primary)' }}>Supply Chain</div>
                  <h2 className="text-2xl sm:text-3xl font-black">Procurement &amp; Sourcing Spend</h2>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>Live PO Value</div>
                  <div className="text-2xl font-black" style={{ color: 'var(--erp-primary)' }}>
                    {formatInDisplay(po.totalBase || procurementCharts.total_spend || 0, baseCurr)}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <PieDonutChart data={procurementCharts.by_status} title="PO Lifecycle" currency={displaySymbol} centerValue={String(po.total ?? procurementCharts.total_orders ?? 0)} centerSub="POs" isDonut />
                <PieDonutChart data={procurementCharts.by_category} title="Spend Categories" currency={displaySymbol} centerValue={String(pc.qualifiedSuppliers ?? procurementCharts.active_suppliers ?? 0)} centerSub="Suppliers" isDonut />
                <PieDonutChart data={procurementCharts.by_supplier} title="Top Suppliers" currency={displaySymbol} centerValue={procurementCharts.lead_time_days || '—'} centerSub="Avg Lead Time" isDonut />
              </div>
            </div>
          )}

          {/* Slide 4: Workforce & HR */}
          {current.id === 'hr' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--erp-primary)' }}>People &amp; Organization</div>
                  <h2 className="text-2xl sm:text-3xl font-black">Workforce, Appraisals &amp; Payroll</h2>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>Active Headcount</div>
                  <div className="text-2xl font-black" style={{ color: 'var(--erp-primary)' }}>
                    {d.activeEmployees ?? hrCharts.total_headcount ?? 0} Staff
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <PieDonutChart data={hrCharts.by_department} title="Department Headcount" centerValue={hrCharts.retention_rate || '—'} centerSub="Retention" isDonut />
                <PieDonutChart data={hrCharts.by_performance_band} title="Performance Bands" centerValue={hrCharts.avg_rating || '—'} centerSub="Avg Score" isDonut />
                <PieDonutChart data={hrCharts.by_payroll_cost} title="Compensation Mix" currency={displaySymbol} centerValue={formatInDisplay(hrCharts.monthly_payroll || 0, baseCurr)} centerSub="Monthly" isDonut />
              </div>
            </div>
          )}

          {/* Slide 5: Live Receivables / AR Aging */}
          {current.id === 'receivables' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--erp-primary)' }}>Cash &amp; Credit Risk</div>
                  <h2 className="text-2xl sm:text-3xl font-black">Live Buyer AR Aging</h2>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>Total Outstanding</div>
                  <div className="text-2xl font-black text-amber-600">
                    {formatInDisplay(agingSum.grandTotal || 0, baseCurr)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: '0–30 Days (Current)', val: agingSum.totalCurrent || 0, cls: 'text-emerald-600' },
                  { label: '31–60 Days', val: agingSum.total30Days || 0, cls: 'text-amber-600' },
                  { label: '61–90 Days', val: agingSum.total60Days || 0, cls: 'text-orange-600' },
                  { label: '90+ Days Overdue', val: agingSum.total90Plus || 0, cls: 'text-rose-600' },
                ].map((b) => (
                  <div
                    key={b.label}
                    className="rounded-xl border p-4"
                    style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
                  >
                    <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>{b.label}</div>
                    <div className={`text-xl font-black mt-1 ${b.cls}`}>{formatInDisplay(b.val, baseCurr)}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border overflow-hidden" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-left">
                    <tr>
                      <th className="px-4 py-3 font-bold">Customer</th>
                      <th className="px-4 py-3 font-bold text-right">0–30d</th>
                      <th className="px-4 py-3 font-bold text-right">31–60d</th>
                      <th className="px-4 py-3 font-bold text-right">61–90d</th>
                      <th className="px-4 py-3 font-bold text-right">90+d</th>
                      <th className="px-4 py-3 font-bold text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {agingRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center" style={{ color: 'var(--erp-text-muted)' }}>
                          No overdue or open receivables — all invoices settled.
                        </td>
                      </tr>
                    ) : (
                      agingRows.slice(0, 8).map((r) => (
                        <tr key={r.customer}>
                          <td className="px-4 py-2.5 font-bold">{r.customer}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatInDisplay(r.current_usd, r.currency || baseCurr)}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatInDisplay(r.days_30, r.currency || baseCurr)}</td>
                          <td className="px-4 py-2.5 text-right font-mono">{formatInDisplay(r.days_60, r.currency || baseCurr)}</td>
                          <td className="px-4 py-2.5 text-right font-mono text-rose-600 font-bold">{formatInDisplay(r.days_90_plus, r.currency || baseCurr)}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-black">{formatInDisplay(r.total, r.currency || baseCurr)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Slide Controls */}
      <div
        className="no-print px-5 py-3 border-t flex items-center justify-between gap-3 shrink-0"
        style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
      >
        <button
          type="button"
          onClick={() => setSlideIdx((i) => (i - 1 + total) % total)}
          className="px-3.5 py-2 rounded-lg border text-xs font-bold flex items-center gap-1 hover:opacity-90"
          style={{ borderColor: 'var(--erp-border)' }}
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Previous</span>
        </button>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {slides.map((s, idx) => {
            const active = idx === safeIdx;
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 transition-all shrink-0 ${
                  active ? 'text-white shadow-sm' : 'opacity-70 hover:opacity-100'
                }`}
                style={active ? { backgroundColor: 'var(--erp-primary)' } : { backgroundColor: 'var(--erp-surface-muted)' }}
              >
                <Icon className="w-3 h-3" />
                <span className="hidden md:inline">{s.title}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSlideIdx((i) => (i + 1) % total)}
          className="px-3.5 py-2 rounded-lg text-white text-xs font-bold flex items-center gap-1 shadow-sm"
          style={{ backgroundColor: 'var(--erp-primary)' }}
        >
          <span>Next</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

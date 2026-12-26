import React, { useCallback, useEffect, useState } from 'react';
import {
  FileText,
  Clock,
  Ship,
  Anchor,
  CheckCircle2,
  AlertCircle,
  Users,
  DollarSign,
  TrendingUp,
  Download,
  ArrowUpRight,
  RefreshCw,
  Boxes,
} from 'lucide-react';
import api from '../../services/api';
import { useCurrency } from '../../context/CurrencyContext';
import { useBusinessConfig } from '../../context/BusinessConfigContext';
import { PageHeader, Badge, Button, StatusPill } from '../ui';

export default function ImportDashboard({ onNavigate }) {
  const { displayCurrency, formatInDisplay } = useCurrency();
  const { isModuleEnabled } = useBusinessConfig();

  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    const data = await api.getImportDashboardSummary(selectedCategory, selectedYear);
    if (data) setSummary(data);
    setLoading(false);
  }, [selectedCategory, selectedYear]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const d = summary || {};
  const baseCurr = d.currency || 'USD';
  const whSales = d.warehouseSales || {};
  const po = d.purchaseOrders || {};
  const log = d.logistics || {};
  const inv = d.inventory || {};
  const pay = d.supplierPayments || {};
  const hubs = inv.hubs || [];
  const recentPOs = d.recentPOs || [];

  const go = (tab) => {
    if (!onNavigate) return;
    onNavigate(tab);
  };

  const exportSummaryCSV = () => {
    const rows = [
      ['Metric', 'Value', 'Category'],
      ['Warehouse Sales (Today)', `${whSales.todayMT ?? 0} MT`, 'Sales'],
      ['Warehouse Sales (This Month)', `${whSales.monthMT ?? 0} MT`, 'Sales'],
      ['Warehouse Sales (This Year)', `${whSales.yearMT ?? 0} MT`, 'Sales'],
      [`Direct Sales Invoiced (${displayCurrency})`, formatInDisplay(d.directSalesBase || 0, baseCurr), 'Sales'],
      ['Total Purchase Orders', String(po.total ?? 0), 'Procurement'],
      ['Pending Purchase Orders', String(po.pending ?? 0), 'Procurement'],
      [`Purchase Orders Value (${displayCurrency})`, formatInDisplay(po.totalBase || 0, baseCurr), 'Procurement'],
      ['Active Shipments', String(log.activeShipments ?? 0), 'Logistics'],
      ['Containers in Transit', String(log.containersInTransit ?? 0), 'Logistics'],
      ['Shipments Arrived', String(log.arrivedShipments ?? 0), 'Logistics'],
      ['Pending Customs Clearance', String(log.pendingCustoms ?? 0), 'Logistics'],
      ['Suppliers', String(d.suppliersCount ?? 0), 'Partners'],
      ['Inventory Stock (MT)', String(inv.totalStockMT ?? 0), 'Inventory'],
      [`Supplier Paid (${displayCurrency})`, formatInDisplay(pay.paidBase || 0, baseCurr), 'Supplier Payment'],
      [`Supplier Pending (${displayCurrency})`, formatInDisplay(pay.pendingBase || 0, baseCurr), 'Supplier Payment'],
      [`Supplier Overdue (${displayCurrency})`, formatInDisplay(pay.overdueBase || 0, baseCurr), 'Supplier Payment'],
      [`Supplier Advance (${displayCurrency})`, formatInDisplay(pay.advanceBase || 0, baseCurr), 'Supplier Payment'],
    ];
    const esc = (c) => {
      const s = String(c ?? '');
      return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
    };
    const csvContent = '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `import_dashboard_${selectedYear}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const currYear = new Date().getFullYear();

  const cards = [
    { label: 'Warehouse Sales — Today', value: `${Number(whSales.todayMT || 0).toLocaleString()} MT`, icon: FileText, color: 'text-blue-600 bg-blue-50', target: 'inventory' },
    { label: 'Warehouse Sales — Month', value: `${Number(whSales.monthMT || 0).toLocaleString()} MT`, icon: FileText, color: 'text-emerald-600 bg-emerald-50', target: 'inventory' },
    { label: `Warehouse Sales — ${selectedYear}`, value: `${Number(whSales.yearMT || 0).toLocaleString()} MT`, icon: FileText, color: 'text-rose-600 bg-rose-50', target: 'inventory' },
    { label: `Direct Sales Invoiced (${displayCurrency})`, value: formatInDisplay(d.directSalesBase || 0, baseCurr), icon: TrendingUp, color: 'text-teal-600 bg-teal-50', target: 'finance' },
    { label: 'Total Purchase Orders', value: String(po.total ?? 0), icon: FileText, color: 'text-indigo-600 bg-indigo-50', target: 'procurement' },
    { label: 'Pending Purchase Orders', value: String(po.pending ?? 0), icon: Clock, color: 'text-amber-600 bg-amber-50', target: 'procurement' },
    { label: 'Active Shipments', value: String(log.activeShipments ?? 0), icon: Ship, color: 'text-sky-600 bg-sky-50', target: isModuleEnabled('export') ? 'export' : 'operations' },
    { label: 'Containers in Transit', value: String(log.containersInTransit ?? 0), icon: Anchor, color: 'text-cyan-600 bg-cyan-50', target: isModuleEnabled('export') ? 'export' : 'operations' },
    { label: 'Shipments Arrived / Cleared', value: String(log.arrivedShipments ?? 0), icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50', target: 'operations' },
    { label: 'Pending Customs Clearance', value: String(log.pendingCustoms ?? 0), icon: AlertCircle, color: 'text-orange-600 bg-orange-50', target: 'operations' },
    { label: 'Registered Suppliers', value: String(d.suppliersCount ?? 0), icon: Users, color: 'text-purple-600 bg-purple-50', target: 'suppliers' },
    { label: `Inventory Stock (${Number(inv.totalStockMT || 0).toLocaleString()} MT)`, value: formatInDisplay(inv.totalValueBase || 0, baseCurr), icon: Boxes, color: 'text-blue-700 bg-blue-50', target: 'inventory' },
  ];

  const payCards = [
    { label: 'Supplier Paid', value: formatInDisplay(pay.paidBase || 0, baseCurr), cls: 'text-emerald-600' },
    { label: 'Supplier Pending', value: formatInDisplay(pay.pendingBase || 0, baseCurr), cls: 'text-amber-600' },
    { label: 'Supplier Overdue', value: formatInDisplay(pay.overdueBase || 0, baseCurr), cls: 'text-rose-600' },
    { label: 'Advance Paid', value: formatInDisplay(pay.advanceBase || 0, baseCurr), cls: 'text-blue-600' },
  ];

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto w-full min-w-0">
      {/* Header */}
      <PageHeader
        breadcrumbs={['Import', 'Dashboard']}
        title="Import & Supply Chain Dashboard"
        subtitle={`Live metrics from DuckDB · Display currency: ${displayCurrency} (base: ${baseCurr})`}
        badge={<Badge tone="success" dot>Live Data</Badge>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
              className="text-xs font-semibold border rounded-[6px] px-2.5 py-1.5"
            >
              <option value="ALL">All Categories</option>
              <option value="SPICES">Spices</option>
              <option value="GRAINS">Grains &amp; Coffee</option>
              <option value="FEED">Animal Feed</option>
              <option value="OIL">Edible Oils</option>
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
              className="text-xs font-semibold border rounded-[6px] px-2.5 py-1.5 tabular-nums"
            >
              <option value={String(currYear)}>FY {currYear}</option>
              <option value={String(currYear - 1)}>FY {currYear - 1}</option>
              <option value="ALL">All Years</option>
            </select>

            <Button variant="secondary" size="sm" icon={RefreshCw} loading={loading} onClick={loadData} title="Refresh live data" />
            <Button variant="secondary" size="sm" icon={Download} onClick={exportSummaryCSV}>
              Export CSV
            </Button>
          </div>
        }
      />

      {/* 12 Live Clickable KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => go(c.target)}
              className="text-left p-5 rounded-xl border shadow-sm hover:shadow-md transition-all flex items-center justify-between gap-3 group"
              style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
            >
              <div className="min-w-0">
                <div className="text-xl font-black truncate" style={{ color: 'var(--erp-text)' }}>
                  {loading ? '—' : c.value}
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wider mt-1 truncate" style={{ color: 'var(--erp-text-muted)' }}>
                  {c.label}
                </div>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${c.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Supplier Payments Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {payCards.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => go('accounts')}
            className="text-left p-4 rounded-xl border shadow-sm hover:shadow-md transition-all"
            style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase" style={{ color: 'var(--erp-text-muted)' }}>{p.label}</span>
              <DollarSign className="w-3.5 h-3.5 text-slate-400" />
            </div>
            <div className={`text-lg font-black mt-1 ${p.cls}`}>{loading ? '—' : p.value}</div>
          </button>
        ))}
      </div>

      {/* Live Hubs & Recent POs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border shadow-sm overflow-hidden" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
          <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--erp-border)' }}>
            <h2 className="text-xs font-black uppercase tracking-wider">Warehouse Hubs (Live Stock)</h2>
            <button type="button" onClick={() => go('inventory')} className="text-xs font-bold flex items-center gap-1" style={{ color: 'var(--erp-primary)' }}>
              Open <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {hubs.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--erp-text-muted)' }}>No warehouse inventory lots found.</div>
            ) : (
              hubs.map((h) => (
                <div key={h.warehouse} className="px-4 py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold">{h.warehouse}</div>
                    <div style={{ color: 'var(--erp-text-muted)' }}>{h.lots} lots • {h.qty_mt.toLocaleString()} MT</div>
                  </div>
                  <div className="font-mono font-bold">{formatInDisplay(h.value_base, baseCurr)}</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border shadow-sm overflow-hidden" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
          <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--erp-border)' }}>
            <h2 className="text-xs font-black uppercase tracking-wider">Recent Purchase Orders ({po.total ?? 0})</h2>
            <button type="button" onClick={() => go('procurement')} className="text-xs font-bold flex items-center gap-1" style={{ color: 'var(--erp-primary)' }}>
              Open <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {recentPOs.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--erp-text-muted)' }}>No purchase orders recorded for {selectedYear}.</div>
            ) : (
              recentPOs.map((r) => (
                <div key={r.id} className="px-4 py-3 flex items-center justify-between text-xs gap-2">
                  <div className="min-w-0">
                    <div className="font-bold truncate">{r.po_number || r.id} — {r.supplier_name}</div>
                    <div className="text-[11px] flex items-center gap-2 mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>
                      <span className="tabular-nums">{r.order_date}</span>
                      <StatusPill status={r.status} />
                    </div>
                  </div>
                  <div className="font-mono font-bold shrink-0">{formatInDisplay(r.grand_total, r.currency || baseCurr)}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

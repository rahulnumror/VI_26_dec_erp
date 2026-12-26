import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Truck, Plus, Search, Download, MapPin, Calendar, Container,
  CheckCircle2, Clock, User, FileText, X, Filter, Trash2
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFeedback, PageHeader, Button, KpiCard } from '../ui';
import { useCurrency } from '../../context/CurrencyContext';
import api from '../../services/api';

const mapEntry = (r) => ({
  id: r.id,
  date: r.date,
  driverName: r.driver_name || r.driverName || '',
  driverId: r.driver_id || r.driverId || '',
  driverEmail: r.driver_email || r.driverEmail || '',
  vehicleNo: r.vehicle_no || r.vehicleNo || '',
  containerNo: r.container_no || r.containerNo || '',
  blNo: r.bl_no || r.blNo || '',
  route: r.route || '',
  cargo: r.cargo || '',
  status: r.status || 'IN_TRANSIT',
  expensesUsd: Number(r.expenses_usd ?? r.expensesUsd ?? 0),
  currency: r.currency || 'USD',
});

export default function DriverEntryView() {
  const { user, normalizedRole, hasPermission } = useAuth();
  const feedback = useFeedback();
  const { displayCurrency, formatInDisplay, convert } = useCurrency();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    driverName: user?.name || '',
    vehicleNo: '',
    containerNo: '',
    blNo: '',
    route: '',
    cargo: '',
    expensesUsd: '120',
    status: 'IN_TRANSIT',
  });

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await api.getDriverEntries(statusFilter, search);
      setEntries(Array.isArray(rows) ? rows.map(mapEntry) : []);
    } catch {
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const canCreate = hasPermission('DRIVERENTRIES_CREATE') || hasPermission('DRIVERENTRIES_ACCESS_OWN');
  const isOwnOnly = normalizedRole === 'DRIVER' && !hasPermission('DRIVERENTRIES_ACCESS');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((item) => {
      if (isOwnOnly) {
        const userId = String(user?.employee_id || user?.id || '').toLowerCase();
        const userEmail = String(user?.email || '').toLowerCase();
        const userName = String(user?.name || '').toLowerCase();
        const matchesId = userId && String(item.driverId || '').toLowerCase() === userId;
        const matchesEmail = userEmail && String(item.driverEmail || '').toLowerCase() === userEmail;
        const matchesName = userName && String(item.driverName || '').toLowerCase() === userName;
        if (!matchesId && !matchesEmail && !matchesName) return false;
      }
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.driverName.toLowerCase().includes(q) ||
        item.vehicleNo.toLowerCase().includes(q) ||
        item.containerNo.toLowerCase().includes(q) ||
        item.route.toLowerCase().includes(q) ||
        item.cargo.toLowerCase().includes(q)
      );
    });
  }, [entries, search, statusFilter, isOwnOnly, user]);

  const handleAddTrip = async (e) => {
    e.preventDefault();
    const created = await api.createDriverEntry({
      date: form.date,
      driver_name: form.driverName || user?.name || 'Fleet Driver',
      vehicle_no: form.vehicleNo.toUpperCase(),
      container_no: form.containerNo.toUpperCase(),
      bl_no: form.blNo.toUpperCase() || 'PENDING-BL',
      route: form.route,
      cargo: form.cargo,
      status: form.status,
      expenses_usd: Number(form.expensesUsd) || 0,
      currency: 'USD',
    });
    if (created) {
      setShowAddModal(false);
      setForm({
        date: new Date().toISOString().slice(0, 10),
        driverName: user?.name || '',
        vehicleNo: '',
        containerNo: '',
        blNo: '',
        route: '',
        cargo: '',
        expensesUsd: '120',
        status: 'IN_TRANSIT',
      });
      feedback.success('Driver trip saved.');
      loadEntries();
    } else {
      feedback.error('Failed to save driver trip entry.');
    }
  };

  const handleStatusChange = async (id, nextStatus) => {
    const updated = await api.updateDriverEntry(id, { status: nextStatus });
    if (updated) loadEntries();
  };

  const handleDeleteEntry = async (id) => {
    const ok = await feedback.confirm({
      title: 'Delete driver trip',
      message: `Delete driver trip ${id}?`,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    const deleted = await api.deleteDriverEntry(id);
    if (deleted) {
      feedback.success('Driver trip deleted.');
      loadEntries();
    }
  };

  const handleExportCsv = () => {
    const headers = ['Trip ID', 'Date', 'Driver', 'Vehicle', 'Container', 'BL No', 'Route', 'Cargo', 'Trip Cost (USD)', 'Status'];
    const rows = filtered.map((r) => [
      r.id, r.date, `"${r.driverName}"`, r.vehicleNo, r.containerNo, r.blNo, `"${r.route}"`, `"${r.cargo}"`, r.expensesUsd, r.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SOILEX_Driver_Entries_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusBadge = (status) => {
    if (status === 'DELIVERED') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'IN_TRANSIT') return 'bg-blue-50 text-blue-700 border-blue-200';
    return 'bg-amber-50 text-amber-800 border-amber-200';
  };

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-full">
      {/* Header */}
      <PageHeader
        breadcrumbs={['Reports & Field', 'Driver Entry']}
        title="Fleet & Driver Haulage"
        subtitle="Track container haulage dispatches, gate-in logs, driver allowances, and port terminal transfers."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={handleExportCsv}>
              Export Log
            </Button>
            {canCreate && (
              <Button icon={Plus} onClick={() => setShowAddModal(true)}>
                New Driver Entry
              </Button>
            )}
          </>
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard label="Total Trips Logged" value={String(filtered.length)} icon={Truck} tone="primary" />
        <KpiCard label="Port Gate-In Delivered" value={String(filtered.filter((x) => x.status === 'DELIVERED').length)} icon={CheckCircle2} tone="success" />
        <KpiCard
          label={`Trip Expenses (${displayCurrency})`}
          value={formatInDisplay(filtered.reduce((acc, x) => acc + convert(x.expensesUsd || 0, x.currency || 'USD', displayCurrency), 0), displayCurrency)}
          icon={Clock}
          tone="warning"
        />
      </div>

      {/* Filter & Table Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center space-x-2">
            <Filter className="w-4 h-4 text-slate-400" />
            {['ALL', 'IN_TRANSIT', 'DELIVERED', 'PENDING_GATE_IN'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                  statusFilter === st
                    ? 'bg-[#0284C7] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search trip, driver, container..."
              className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-sky-500/30 focus:border-sky-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold text-slate-600 uppercase">
                <th className="px-5 py-3">Trip ID</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Driver &amp; Truck</th>
                <th className="px-4 py-3">Container / BL</th>
                <th className="px-4 py-3">Route &amp; Cargo</th>
                <th className="px-4 py-3">Expense ({displayCurrency})</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-400">Loading driver trip entries...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-8 text-center text-slate-400">No driver trip entries found.</td></tr>
              ) : filtered.map((row) => (
                <tr key={row.id} className="hover:bg-sky-50/30 transition-colors">
                  <td className="px-5 py-3.5 font-mono font-bold text-[#0284C7]">{row.id}</td>
                  <td className="px-4 py-3.5 text-slate-600 whitespace-nowrap">
                    <span className="inline-flex items-center space-x-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{row.date}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-bold text-slate-800 flex items-center space-x-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      <span>{row.driverName}</span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">{row.vehicleNo}</div>
                  </td>
                  <td className="px-4 py-3.5 font-mono">
                    <div className="font-bold text-slate-800 flex items-center space-x-1">
                      <Container className="w-3.5 h-3.5 text-sky-600" />
                      <span>{row.containerNo}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center space-x-1 mt-0.5">
                      <FileText className="w-3 h-3" />
                      <span>{row.blNo}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-slate-800 flex items-center space-x-1">
                      <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>{row.route}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{row.cargo}</div>
                  </td>
                  <td className="px-4 py-3.5 font-mono font-bold text-slate-800">
                    {formatInDisplay(row.expensesUsd, row.currency || 'USD')}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase ${statusBadge(row.status)}`}>
                      {row.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right space-x-1 whitespace-nowrap">
                    {row.status !== 'DELIVERED' && hasPermission('DRIVERENTRIES_EDIT') && (
                      <button
                        onClick={() => handleStatusChange(row.id, 'DELIVERED')}
                        className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded text-[10px] font-bold"
                      >
                        Deliver
                      </button>
                    )}
                    {hasPermission('DRIVERENTRIES_DELETE') && (
                      <button
                        onClick={() => handleDeleteEntry(row.id)}
                        title="Delete trip"
                        className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showAddModal && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0284C7] to-[#1D4ED8] text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Truck className="w-5 h-5" />
                <h3 className="font-bold text-sm uppercase">Log New Driver Trip Entry</h3>
              </div>
              <button onClick={() => setShowAddModal(false)} className="p-1 rounded-lg hover:bg-white/20">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddTrip} className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Trip Date</label>
                  <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Driver Name *</label>
                  <input type="text" required value={form.driverName} onChange={(e) => setForm({ ...form, driverName: e.target.value })} placeholder="e.g. Lê Văn Tài" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Truck / Plate No *</label>
                  <input type="text" required value={form.vehicleNo} onChange={(e) => setForm({ ...form, vehicleNo: e.target.value })} placeholder="51C-884.12" className="w-full px-3 py-2 border border-slate-300 rounded-lg uppercase font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Container No *</label>
                  <input type="text" required value={form.containerNo} onChange={(e) => setForm({ ...form, containerNo: e.target.value })} placeholder="MSCU-4829104" className="w-full px-3 py-2 border border-slate-300 rounded-lg uppercase font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Route (Origin → Port Terminal) *</label>
                <input type="text" required value={form.route} onChange={(e) => setForm({ ...form, route: e.target.value })} placeholder="Binh Duong Hub → Cat Lai Terminal" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Cargo Description *</label>
                  <input type="text" required value={form.cargo} onChange={(e) => setForm({ ...form, cargo: e.target.value })} placeholder="Black Pepper 550g/l (24 MT)" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Trip Expense (USD)</label>
                  <input type="number" min="0" value={form.expensesUsd} onChange={(e) => setForm({ ...form, expensesUsd: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono" />
                </div>
              </div>
              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-200">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border border-slate-300 rounded-lg font-bold text-slate-600">CANCEL</button>
                <button type="submit" className="px-5 py-2 bg-gradient-to-r from-[#0284C7] to-[#2563EB] hover:from-[#0369A1] hover:to-[#1D4ED8] text-white rounded-lg font-bold">SAVE TRIP ENTRY</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

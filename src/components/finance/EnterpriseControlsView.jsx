import React, { useState, useEffect } from 'react';
import {
  CheckSquare,
  TrendingUp,
  Ship,
  PackageCheck,
  Lock,
  Landmark,
  Trash2,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import api from '../../services/api';
import { useCurrency } from '../../context/CurrencyContext';

export default function EnterpriseControlsView() {
  const { baseCurrency, displayCurrency, formatInDisplay, formatMoney, currencies } = useCurrency();
  const [tab, setTab] = useState('three_way');
  const [toast, setToast] = useState(null);

  const [matchRows, setMatchRows] = useState([]);
  const [marginData, setMarginData] = useState({ baseCurrency: 'USD', portfolioCogsRatio: 0, totalRevenue: 0, totalMargin: 0, rows: [] });
  const [landedCosts, setLandedCosts] = useState([]);
  const [pos, setPos] = useState([]);
  const [batches, setBatches] = useState([]);
  const [recons, setRecons] = useState([]);
  const [periodLock, setPeriodLock] = useState({ lock_date: '', reason: '' });

  const [lcForm, setLcForm] = useState({ po_id: '', method: 'value', freight_cost: 0, insurance_cost: 0, customs_duty: 0, port_handling: 0, other_cost: 0 });
  const [batchForm, setBatchForm] = useState({ batch_no: '', item_code: '', item_name: '', warehouse_name: '', qty_mt: 0, mfg_date: '', expiry_date: '', supplier_name: '', qc_status: 'QUARANTINE' });
  const [fxForm, setFxForm] = useState({ currency: 'USD', amount: 10000, booking_rate: 0.79, settlement_rate: 0.81, direction: 'RECEIVABLE', reference_no: '', post_journal: false });
  const [fxResult, setFxResult] = useState(null);
  const [csvText, setCsvText] = useState('');

  const notify = (type, msg) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = async () => {
    const [m, mg, lc, poList, bt, rc, pl] = await Promise.all([
      api.getThreeWayMatch(),
      api.getShipmentMargin(),
      api.listLandedCosts(),
      api.getPurchaseOrders(),
      api.listBatches(),
      api.listReconciliation(),
      api.getPeriodLock(),
    ]);
    setMatchRows(m);
    setMarginData(mg);
    setLandedCosts(lc);
    setPos(Array.isArray(poList) ? poList : []);
    if (!lcForm.po_id && poList?.[0]?.id) setLcForm((f) => ({ ...f, po_id: poList[0].id }));
    setBatches(bt);
    setRecons(rc);
    setPeriodLock({ lock_date: pl?.lock_date || '', reason: pl?.reason || '' });
  };

  useEffect(() => {
    loadAll();
  }, []);

  const parseCsvLines = (raw) => {
    return raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.toLowerCase().startsWith('date,'))
      .map((line) => {
        const [dt, desc, amt, ref] = line.split(',').map((s) => (s || '').trim());
        return { date: dt, description: desc, amount: parseFloat(amt) || 0, reference_no: ref || '' };
      })
      .filter((l) => l.date && l.amount !== 0);
  };

  const tabs = [
    { id: 'three_way', label: '3-Way Match', icon: CheckSquare },
    { id: 'margin', label: 'Shipment Margin P&L', icon: TrendingUp },
    { id: 'landed', label: 'Landed Cost', icon: Ship },
    { id: 'batches', label: 'Batch & Expiry', icon: PackageCheck },
    { id: 'fx_lock', label: 'FX Gain/Loss & Lock', icon: Lock },
    { id: 'recon', label: 'Bank Reconciliation', icon: Landmark },
  ];

  return (
    <div className="space-y-5">
      {toast && (
        <div className={`px-4 py-2.5 rounded-xl border text-xs font-bold ${toast.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
          {toast.msg}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center space-x-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition ${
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
        <button type="button" onClick={loadAll} className="inline-flex items-center space-x-1 px-3 py-2 rounded-lg border bg-white text-xs font-bold hover:bg-slate-50">
          <RefreshCw className="w-3.5 h-3.5" /><span>Refresh</span>
        </button>
      </div>

      {/* 1. 3-Way Match */}
      {tab === 'three_way' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <div className="p-4 border-b">
            <h3 className="text-sm font-black uppercase text-slate-800">3-Way Match (PO ↔ GRN ↔ Payments)</h3>
            <p className="text-xs text-slate-500">Flags quantity shortages, missing GRNs, and overbilled Purchase Orders in real time.</p>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b">
              <tr>
                <th className="px-4 py-2.5">PO #</th>
                <th className="px-4 py-2.5">Supplier</th>
                <th className="px-4 py-2.5 text-right">Ordered Qty</th>
                <th className="px-4 py-2.5 text-right">Received Qty</th>
                <th className="px-4 py-2.5 text-right">PO Total</th>
                <th className="px-4 py-2.5 text-right">Billed / Paid</th>
                <th className="px-4 py-2.5 text-center">Match Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matchRows.map((r) => (
                <tr key={r.po_id}>
                  <td className="px-4 py-2.5 font-mono font-bold text-blue-700">{r.po_number}</td>
                  <td className="px-4 py-2.5 font-semibold">{r.supplier_name}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{r.ordered_qty}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{r.received_qty} ({r.grn_count} GRN)</td>
                  <td className="px-4 py-2.5 text-right font-mono font-bold">{formatMoney(r.po_total, r.currency)}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{formatMoney(r.billed_amount, r.currency)}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      r.match_status === 'MATCHED' ? 'bg-emerald-100 text-emerald-800' :
                      r.match_status === 'OVERBILLED' ? 'bg-rose-100 text-rose-800' :
                      r.match_status === 'QTY_VARIANCE' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                    }`}>{r.match_status.replace(/_/g, ' ')}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 2. Shipment Margin P&L */}
      {tab === 'margin' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-xl border">
              <div className="text-[10px] font-bold uppercase text-slate-400">Total Revenue ({displayCurrency})</div>
              <div className="text-xl font-black text-slate-900 mt-1">{formatInDisplay(marginData.totalRevenue || 0, marginData.baseCurrency || baseCurrency)}</div>
            </div>
            <div className="bg-white p-4 rounded-xl border">
              <div className="text-[10px] font-bold uppercase text-slate-400">Est. Portfolio Margin ({displayCurrency})</div>
              <div className="text-xl font-black text-emerald-700 mt-1">{formatInDisplay(marginData.totalMargin || 0, marginData.baseCurrency || baseCurrency)}</div>
            </div>
            <div className="bg-white p-4 rounded-xl border">
              <div className="text-[10px] font-bold uppercase text-slate-400">Live PO/SO Cost Ratio</div>
              <div className="text-xl font-black text-blue-700 mt-1">{marginData.portfolioCogsRatio || 0}%</div>
            </div>
          </div>
          <div className="bg-white rounded-2xl border overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-4 py-2.5">SO #</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5 text-right">Revenue</th>
                  <th className="px-4 py-2.5 text-right">Alloc. COGS</th>
                  <th className="px-4 py-2.5 text-right">Freight</th>
                  <th className="px-4 py-2.5 text-right">Net Margin</th>
                  <th className="px-4 py-2.5 text-right">Margin %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(marginData.rows || []).map((r) => (
                  <tr key={r.so_id}>
                    <td className="px-4 py-2.5 font-mono font-bold text-blue-700">{r.so_number}</td>
                    <td className="px-4 py-2.5 font-semibold">{r.customer_name}</td>
                    <td className="px-4 py-2.5 text-right font-mono">{formatInDisplay(r.revenue_base, marginData.baseCurrency)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-500">{formatInDisplay(r.allocated_cogs_base, marginData.baseCurrency)}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-amber-700">{formatInDisplay(r.freight_base, marginData.baseCurrency)}</td>
                    <td className={`px-4 py-2.5 text-right font-mono font-bold ${r.net_margin_base >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>{formatInDisplay(r.net_margin_base, marginData.baseCurrency)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold">{r.margin_pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Landed Cost Allocation */}
      {tab === 'landed' && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await api.createLandedCost(lcForm);
              if (res) {
                notify('ok', `Allocated landed cost on ${res.po_number}.`);
                loadAll();
              } else {
                notify('err', 'Failed to allocate landed cost (ensure PO has line items).');
              }
            }}
            className="bg-white rounded-2xl border p-4 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 text-xs items-end"
          >
            <div className="col-span-2">
              <label className="text-[10px] font-bold uppercase text-slate-500">Purchase Order</label>
              <select value={lcForm.po_id} onChange={(e) => setLcForm({ ...lcForm, po_id: e.target.value })} className="w-full mt-1 px-2.5 py-2 border rounded-lg">
                {pos.map((p) => <option key={p.id} value={p.id}>{p.po_number} — {p.supplier_name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Method</label>
              <select value={lcForm.method} onChange={(e) => setLcForm({ ...lcForm, method: e.target.value })} className="w-full mt-1 px-2.5 py-2 border rounded-lg">
                <option value="value">By Value</option>
                <option value="weight">By Qty/Weight</option>
                <option value="equal">Equal Split</option>
              </select>
            </div>
            {[['freight_cost', 'Freight'], ['insurance_cost', 'Insurance'], ['customs_duty', 'Duty'], ['port_handling', 'Port']].map(([k, lbl]) => (
              <div key={k}>
                <label className="text-[10px] font-bold uppercase text-slate-500">{lbl}</label>
                <input type="number" step="0.01" value={lcForm[k]} onChange={(e) => setLcForm({ ...lcForm, [k]: parseFloat(e.target.value) || 0 })} className="w-full mt-1 px-2.5 py-2 border rounded-lg font-mono" />
              </div>
            ))}
            <button type="submit" className="py-2 px-3 rounded-lg text-white font-bold" style={{ backgroundColor: 'var(--erp-primary)' }}>Allocate</button>
          </form>

          {landedCosts.map((lc) => (
            <div key={lc.id} className="bg-white rounded-2xl border p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-mono font-bold text-blue-700">{lc.po_number}</span>
                  <span className="ml-2 text-slate-500">Method: <strong>{lc.method}</strong> · Extra Charges: <strong>{formatMoney(lc.total_cost, lc.currency)}</strong></span>
                </div>
                <button type="button" onClick={async () => { await api.deleteLandedCost(lc.id); loadAll(); }} className="p-1 text-rose-600 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50 uppercase text-[10px] text-slate-500">
                  <tr>
                    <th className="px-3 py-1.5">Item</th>
                    <th className="px-3 py-1.5 text-right">Qty</th>
                    <th className="px-3 py-1.5 text-right">Base Unit</th>
                    <th className="px-3 py-1.5 text-right">Alloc. Extra</th>
                    <th className="px-3 py-1.5 text-right">Landed Unit Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(lc.allocations || []).map((a, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-1.5 font-semibold">{a.item_name}</td>
                      <td className="px-3 py-1.5 text-right font-mono">{a.quantity} {a.uom}</td>
                      <td className="px-3 py-1.5 text-right font-mono">{formatMoney(a.base_unit_cost, lc.currency)}</td>
                      <td className="px-3 py-1.5 text-right font-mono text-amber-700">+{formatMoney(a.allocated_extra, lc.currency)}</td>
                      <td className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700">{formatMoney(a.landed_unit_cost, lc.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}

      {/* 4. Batch / Lot & Expiry Tracking */}
      {tab === 'batches' && (
        <div className="bg-white rounded-2xl border p-4 space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await api.createBatch(batchForm);
              if (res) {
                notify('ok', `Batch ${res.batch_no} logged.`);
                setBatchForm({ batch_no: '', item_code: '', item_name: '', warehouse_name: '', qty_mt: 0, mfg_date: '', expiry_date: '', supplier_name: '', qc_status: 'QUARANTINE' });
                loadAll();
              }
            }}
            className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs bg-slate-50 p-3 rounded-xl border"
          >
            <input required placeholder="Batch / Lot #" value={batchForm.batch_no} onChange={(e) => setBatchForm({ ...batchForm, batch_no: e.target.value })} className="px-2.5 py-1.5 border rounded-lg bg-white font-mono" />
            <input required placeholder="Item Name" value={batchForm.item_name} onChange={(e) => setBatchForm({ ...batchForm, item_name: e.target.value })} className="px-2.5 py-1.5 border rounded-lg bg-white" />
            <input placeholder="Warehouse" value={batchForm.warehouse_name} onChange={(e) => setBatchForm({ ...batchForm, warehouse_name: e.target.value })} className="px-2.5 py-1.5 border rounded-lg bg-white" />
            <input type="number" step="0.1" placeholder="Qty MT" value={batchForm.qty_mt} onChange={(e) => setBatchForm({ ...batchForm, qty_mt: parseFloat(e.target.value) || 0 })} className="px-2.5 py-1.5 border rounded-lg bg-white font-mono" />
            <input type="date" title="Expiry Date" value={batchForm.expiry_date} onChange={(e) => setBatchForm({ ...batchForm, expiry_date: e.target.value })} className="px-2.5 py-1.5 border rounded-lg bg-white" />
            <button type="submit" className="px-3 py-1.5 rounded-lg text-white font-bold inline-flex items-center justify-center space-x-1" style={{ backgroundColor: 'var(--erp-primary)' }}>
              <Plus className="w-3.5 h-3.5" /><span>Add Lot</span>
            </button>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-3 py-2">Batch #</th>
                  <th className="px-3 py-2">Item</th>
                  <th className="px-3 py-2">Warehouse</th>
                  <th className="px-3 py-2 text-right">Qty (MT)</th>
                  <th className="px-3 py-2">Expiry</th>
                  <th className="px-3 py-2 text-center">QC</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2 font-mono font-bold text-blue-700">{b.batch_no}</td>
                    <td className="px-3 py-2 font-semibold">{b.item_name}</td>
                    <td className="px-3 py-2 text-slate-600">{b.warehouse_name}</td>
                    <td className="px-3 py-2 text-right font-mono">{b.qty_mt}</td>
                    <td className="px-3 py-2">
                      <span className="font-mono">{b.expiry_date || '—'}</span>
                      {b.expiry_flag === 'EXPIRED' && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-bold">EXPIRED</span>}
                      {b.expiry_flag === 'EXPIRING_SOON' && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">{b.days_to_expiry}d left</span>}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${b.qc_status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{b.qc_status}</span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" onClick={async () => { await api.deleteBatch(b.id); loadAll(); }} className="p-1 text-rose-600 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. FX Gain/Loss & Fiscal Period Lock */}
      {tab === 'fx_lock' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border p-5 space-y-3 text-xs">
            <h3 className="text-sm font-black uppercase text-slate-800">Realized FX Gain / Loss Calculator</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Currency</label>
                <select value={fxForm.currency} onChange={(e) => setFxForm({ ...fxForm, currency: e.target.value })} className="w-full mt-1 px-2.5 py-2 border rounded-lg">
                  {currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Type</label>
                <select value={fxForm.direction} onChange={(e) => setFxForm({ ...fxForm, direction: e.target.value })} className="w-full mt-1 px-2.5 py-2 border rounded-lg">
                  <option value="RECEIVABLE">Receivable (Invoice)</option>
                  <option value="PAYABLE">Payable (Bill)</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Invoice Amount</label>
                <input type="number" value={fxForm.amount} onChange={(e) => setFxForm({ ...fxForm, amount: parseFloat(e.target.value) || 0 })} className="w-full mt-1 px-2.5 py-2 border rounded-lg font-mono" />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Reference</label>
                <input value={fxForm.reference_no} onChange={(e) => setFxForm({ ...fxForm, reference_no: e.target.value })} placeholder="INV-001" className="w-full mt-1 px-2.5 py-2 border rounded-lg font-mono" />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Booking Rate → {baseCurrency}</label>
                <input type="number" step="0.0001" value={fxForm.booking_rate} onChange={(e) => setFxForm({ ...fxForm, booking_rate: parseFloat(e.target.value) || 0 })} className="w-full mt-1 px-2.5 py-2 border rounded-lg font-mono" />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500">Settlement Rate → {baseCurrency}</label>
                <input type="number" step="0.0001" value={fxForm.settlement_rate} onChange={(e) => setFxForm({ ...fxForm, settlement_rate: parseFloat(e.target.value) || 0 })} className="w-full mt-1 px-2.5 py-2 border rounded-lg font-mono" />
              </div>
            </div>
            <label className="flex items-center space-x-2 cursor-pointer">
              <input type="checkbox" checked={fxForm.post_journal} onChange={(e) => setFxForm({ ...fxForm, post_journal: e.target.checked })} />
              <span>Post balanced FX Gain/Loss entry to General Ledger</span>
            </label>
            <button
              type="button"
              onClick={async () => {
                const res = await api.computeFxGainLoss(fxForm);
                setFxResult(res);
                if (res?.postedJournalIds?.length) notify('ok', `Posted GL entries: ${res.postedJournalIds.join(', ')}`);
              }}
              className="w-full py-2 rounded-lg text-white font-bold"
              style={{ backgroundColor: 'var(--erp-primary)' }}
            >
              Compute {fxForm.post_journal ? '& Post' : 'FX Difference'}
            </button>
            {fxResult && (
              <div className="p-3 rounded-xl bg-slate-50 border space-y-1">
                <div className="flex justify-between"><span>Booked ({fxResult.baseCurrency}):</span><strong className="font-mono">{fxResult.bookedBase.toLocaleString()}</strong></div>
                <div className="flex justify-between"><span>Settled ({fxResult.baseCurrency}):</span><strong className="font-mono">{fxResult.settledBase.toLocaleString()}</strong></div>
                <div className={`flex justify-between pt-1 border-t font-black ${fxResult.realizedDiff >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                  <span>{fxResult.classification}:</span>
                  <span className="font-mono">{fxResult.realizedDiff >= 0 ? '+' : ''}{fxResult.realizedDiff.toLocaleString()} {fxResult.baseCurrency}</span>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border p-5 space-y-3 text-xs h-fit">
            <h3 className="text-sm font-black uppercase text-slate-800">Fiscal Period Lock</h3>
            <p className="text-slate-500">Blocks any back-dated Journal Entries or FX postings on or before the lock date.</p>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Lock Date (Inclusive)</label>
              <input type="date" value={periodLock.lock_date} onChange={(e) => setPeriodLock({ ...periodLock, lock_date: e.target.value })} className="w-full mt-1 px-3 py-2 border rounded-lg font-mono" />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-500">Reason / Audit Note</label>
              <input value={periodLock.reason} onChange={(e) => setPeriodLock({ ...periodLock, reason: e.target.value })} placeholder="e.g. FY2025-26 Closed & Audited" className="w-full mt-1 px-3 py-2 border rounded-lg" />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  const res = await api.setPeriodLock(periodLock);
                  if (res) notify('ok', `Period locked through ${res.lock_date || 'none'}.`);
                }}
                className="flex-1 py-2 rounded-lg text-white font-bold"
                style={{ backgroundColor: 'var(--erp-primary)' }}
              >
                Save Lock Date
              </button>
              <button
                type="button"
                onClick={async () => {
                  await api.setPeriodLock({ lock_date: '', reason: 'Unlocked' });
                  setPeriodLock({ lock_date: '', reason: '' });
                  notify('ok', 'Fiscal period unlocked.');
                }}
                className="px-4 py-2 rounded-lg border font-bold text-slate-600 hover:bg-slate-50"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Bank Statement CSV Reconciliation */}
      {tab === 'recon' && (
        <div className="bg-white rounded-2xl border p-5 space-y-4 text-xs">
          <div className="space-y-2">
            <h3 className="text-sm font-black uppercase text-slate-800">Bank Statement CSV Auto-Reconciliation</h3>
            <p className="text-slate-500">Paste CSV lines as <code>date,description,amount,reference</code> (negative = outflow). Matches automatically against live Invoices &amp; Payments.</p>
            <textarea
              rows={4}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"2026-12-20,Wire payment INV-001,25000,INV-001\n2026-12-21,Vendor transfer,-4200,ACC-PAY-001"}
              className="w-full p-3 border rounded-xl font-mono text-[11px]"
            />
            <button
              type="button"
              onClick={async () => {
                const lines = parseCsvLines(csvText);
                if (!lines.length) { notify('err', 'Paste at least one valid CSV line.'); return; }
                const res = await api.importBankStatement(lines);
                if (res) {
                  notify('ok', `Imported ${res.imported} line(s); auto-matched ${res.autoMatched}.`);
                  setCsvText('');
                  loadAll();
                }
              }}
              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-lg text-white font-bold"
              style={{ backgroundColor: 'var(--erp-primary)' }}
            >
              <Upload className="w-3.5 h-3.5" /><span>Import &amp; Auto-Match</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500 border-b">
                <tr>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Description / Ref</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Matched To</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recons.length === 0 ? (
                  <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-400">No bank statement lines imported yet.</td></tr>
                ) : recons.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-mono">{r.stmt_date}</td>
                    <td className="px-3 py-2"><strong>{r.description}</strong> <span className="font-mono text-slate-400">{r.reference_no}</span></td>
                    <td className={`px-3 py-2 text-right font-mono font-bold ${r.direction === 'INFLOW' ? 'text-emerald-700' : 'text-rose-700'}`}>{r.direction === 'OUTFLOW' ? '-' : '+'}{formatMoney(r.amount, r.currency)}</td>
                    <td className="px-3 py-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${r.match_status === 'UNMATCHED' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{r.match_status}</span>
                    </td>
                    <td className="px-3 py-2 font-mono text-blue-700">{r.matched_ref || '—'}</td>
                    <td className="px-3 py-2 text-right">
                      <button type="button" onClick={async () => { await api.deleteReconciliation(r.id); loadAll(); }} className="p-1 text-rose-600 hover:bg-rose-50 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

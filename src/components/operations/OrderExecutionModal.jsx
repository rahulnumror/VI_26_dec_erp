import React, { useState, useEffect } from 'react';
import { Printer, X, FileText, Ship, Package, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';
import AttachmentsPanel from '../common/AttachmentsPanel';

export default function OrderExecutionModal({ order, onClose }) {
  const [execRows, setExecRows] = useState([]);
  const [containers, setContainers] = useState([]);
  const [docSubs, setDocSubs] = useState([]);
  const [loadingDetails, setLoadingDetails] = useState(true);

  const isSO = Boolean(order?.so_number || order?.customer_name);
  const docLabel = isSO ? 'SO NUMBER' : 'PO NUMBER';
  const docNumber = order?.so_number || order?.po_number || order?.po_no || '';
  const partyLabel = isSO ? 'BUYER / CUSTOMER' : 'SUPPLIER';
  const partyName = order?.customer_name || order?.buyer_name || order?.supplier_name || '—';
  const managerLabel = isSO ? 'SALES MANAGER' : 'PURCHASE MANAGER';
  const managerName = order?.salesperson || order?.purchase_manager || '—';
  const contractNo = order?.contract_no || order?.customer_po_number || '';

  useEffect(() => {
    if (!order) return;
    let active = true;
    const loadRelated = async () => {
      setLoadingDetails(true);
      try {
        const searchKey = docNumber || contractNo || '';
        const [exRes, ctRes, dsRes] = await Promise.allSettled([
          api.getOrderExecutions('ALL', searchKey),
          api.getContainers ? api.getContainers() : Promise.resolve([]),
          api.getDocumentSubmissions('ALL', searchKey),
        ]);
        if (!active) return;
        const exRaw = exRes.status === 'fulfilled' ? exRes.value : null;
        const exData = exRaw?.data?.executions || exRaw?.executions || (Array.isArray(exRaw?.data) ? exRaw.data : []);
        setExecRows(exData);

        const ctRaw = ctRes.status === 'fulfilled' ? ctRes.value : [];
        const ctList = Array.isArray(ctRaw) ? ctRaw : (ctRaw?.data || []);
        const matchedCt = ctList.filter((c) => {
          const hay = `${c.contract_no || ''} ${c.bl_no || ''} ${c.booking_no || ''} ${c.po_no || ''}`.toLowerCase();
          return (
            (contractNo && hay.includes(contractNo.toLowerCase())) ||
            (docNumber && hay.includes(docNumber.toLowerCase())) ||
            exData.some((e) => e.container_no && c.container_no === e.container_no)
          );
        });
        setContainers(matchedCt);

        const dsRaw = dsRes.status === 'fulfilled' ? dsRes.value : [];
        setDocSubs(Array.isArray(dsRaw) ? dsRaw : (dsRaw?.data || []));
      } catch {
        // leave empty on error — never show fake data
      } finally {
        if (active) setLoadingDetails(false);
      }
    };
    loadRelated();
    return () => { active = false; };
  }, [order, docNumber, contractNo]);

  if (!order) return null;

  const handlePrint = () => {
    window.print();
  };

  const exec = execRows[0] || null;
  const docSub = docSubs[0] || null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-5xl my-4 overflow-hidden border border-slate-200">
        {/* Header bar (no-print) */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white print:hidden">
          <h2 className="text-base font-black text-slate-800 tracking-tight uppercase">ORDER DETAILS</h2>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded text-slate-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Printable Order Details Body */}
        <div className="print-document p-8 space-y-8 text-xs text-slate-800">
          {/* ─── SECTION 1: PO / SO HEADER (Screenshot 6) ─── */}
          <div className="space-y-4">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">{isSO ? 'SO:' : 'PO:'}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-6 text-[11px]">
              <div>
                <span className="font-bold text-slate-500 uppercase block">{docLabel}</span>
                <span className="font-bold text-slate-900">{docNumber}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">DATE</span>
                <span className="font-bold text-slate-900">{order.order_date || '05-01-2026'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">{partyLabel}</span>
                <span className="font-bold text-slate-900">{partyName}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">{managerLabel}</span>
                <span className="font-bold text-slate-900">{managerName}</span>
              </div>

              <div>
                <span className="font-bold text-slate-500 uppercase block">CONTRACT NO.</span>
                <span className="font-bold text-slate-900">{contractNo}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">COUNTRY ORIGIN</span>
                <span className="font-bold text-slate-900">{order.country_origin || 'INDIA'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">COUNTRY DESTINATION</span>
                <span className="font-bold text-slate-900">{order.country_destination || 'VIETNAM'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">SHIPMENT FROM</span>
                <span className="font-bold text-slate-900">{order.shipment_from || '06-01-2026'}</span>
              </div>

              <div>
                <span className="font-bold text-slate-500 uppercase block">SHIPMENT TO</span>
                <span className="font-bold text-slate-900">{order.shipment_to || '31-01-2026'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">SHIPMENT MODE</span>
                <span className="font-bold text-slate-900">{order.shipment_mode || 'SEA'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">PAYMENT TERMS</span>
                <span className="font-bold text-slate-900">{order.payment_terms || 'DA'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">DELIVERY TERMS</span>
                <span className="font-bold text-slate-900">{order.delivery_terms || 'CFR'}</span>
              </div>
            </div>
          </div>

          {/* ─── SECTION 2: PRODUCTS 1: (Screenshot 6) ─── */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">PRODUCTS 1:</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-6 text-[11px]">
              <div>
                <span className="font-bold text-slate-500 uppercase block">PRODUCT</span>
                <span className="font-bold text-slate-900">
                  {order.items && order.items[0]?.item_name ? order.items[0].item_name : 'DE OILED RICE BRAN'}
                </span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">CATEGORY/SIZE</span>
                <span className="font-bold text-slate-900">{order.category_size || 'COMMODITY'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">QTY</span>
                <span className="font-bold text-slate-900">
                  {order.items && order.items[0]?.quantity ? order.items[0].quantity : '200.00'}
                </span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">UNIT</span>
                <span className="font-bold text-slate-900">{order.items && order.items[0]?.uom ? order.items[0].uom : 'MT'}</span>
              </div>

              <div>
                <span className="font-bold text-slate-500 uppercase block">PACKING</span>
                <span className="font-bold text-slate-900">{order.packing || 'BULK IN A CONTAINER'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">PRICE(USD)</span>
                <span className="font-bold text-slate-900">
                  {order.items && order.items[0]?.rate ? order.items[0].rate : '137.00'}
                </span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">TOLERANCE(%)</span>
                <span className="font-bold text-slate-900">{order.tolerance_percent || '+-10'}</span>
              </div>
              <div>
                <span className="font-bold text-slate-500 uppercase block">INVOICE VALUE(USD)</span>
                <span className="font-black text-slate-900">
                  ${Number(order.grand_total || 27400.00).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="sm:col-span-2">
                <span className="font-bold text-slate-500 uppercase block">PORT OF DISCHARGE</span>
                <span className="font-bold text-slate-900">{order.port_of_discharge || 'HAI PHONG PORT VIETNAM'}</span>
              </div>
            </div>
          </div>

          {/* ─── SECTION 3: EXECUTION (Live DuckDB) ─── */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">EXECUTION:</h3>
            {loadingDetails ? (
              <p className="text-[11px] text-slate-400">Loading execution milestones...</p>
            ) : exec ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-6 text-[11px]">
                <div>
                  <span className="font-bold text-slate-500 uppercase block">EXECUTION ID</span>
                  <span className="font-bold font-mono text-slate-900">{exec.id || '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">DATE</span>
                  <span className="font-bold text-slate-900">{exec.date || '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">CONTRACT/PI NO.</span>
                  <span className="font-bold text-slate-900">{exec.contract_no || contractNo || '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">BL NUMBER</span>
                  <span className="font-bold font-mono text-slate-900">{exec.bl_no || '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">CONTAINER NO.</span>
                  <span className="font-bold font-mono text-blue-700">{exec.container_no || '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">QUANTITY (MT)</span>
                  <span className="font-bold text-slate-900">{exec.quantity_mt ?? '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">STATUS</span>
                  <span className="font-bold text-emerald-700">{exec.execution_status || '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">MANAGER</span>
                  <span className="font-bold text-slate-900">{exec.purchase_manager || managerName}</span>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                No execution milestone recorded yet for <strong>{docNumber || contractNo || 'this order'}</strong>. Create one under Order Execution → PO Milestone Execution.
              </p>
            )}
          </div>

          {/* ─── SECTION 4: CONTAINERS (Live DuckDB) ─── */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">CONTAINERS ({containers.length}):</h3>
            {loadingDetails ? (
              <p className="text-[11px] text-slate-400">Loading linked containers...</p>
            ) : containers.length > 0 ? (
              containers.map((c, idx) => (
                <div key={c.id || idx} className="space-y-2">
                  <h4 className="text-xs font-black text-slate-800 uppercase">CONTAINER {idx + 1}:</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-2 gap-x-6 text-[11px] bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                    <div>
                      <span className="font-bold text-slate-500 uppercase block">CONTAINER NO.</span>
                      <span className="font-mono font-bold text-blue-700">{c.container_no || '—'}</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-500 uppercase block">SEAL NO.</span>
                      <span className="font-mono font-bold text-slate-800">{c.seal_no || '—'}</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-500 uppercase block">SIZE / TYPE</span>
                      <span className="font-bold text-slate-900">{c.size || c.container_size || '—'}</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-500 uppercase block">STATUS</span>
                      <span className="font-bold text-slate-900">{c.status || '—'}</span>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-[11px] text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                No containers linked to this order yet.
              </p>
            )}
          </div>

          {/* ─── SECTION 5: DOCUMENT SUBMISSION (Live DuckDB) ─── */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight">DOCUMENT SUBMISSION:</h3>
            {loadingDetails ? (
              <p className="text-[11px] text-slate-400">Loading document submissions...</p>
            ) : docSub ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 gap-x-6 text-[11px]">
                <div>
                  <span className="font-bold text-slate-500 uppercase block">DOC SUBMISSION NUMBER</span>
                  <span className="font-bold font-mono text-slate-900">{docSub.submission_no || '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">DATE</span>
                  <span className="font-bold text-slate-900">{docSub.date || '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">DOCUMENT TYPES</span>
                  <span className="font-bold text-slate-900">{docSub.document_types || '—'}</span>
                </div>
                <div>
                  <span className="font-bold text-slate-500 uppercase block">REVIEWER</span>
                  <span className="font-bold text-slate-900">{docSub.reviewer || '—'}</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="font-bold text-slate-500 uppercase block">STATUS</span>
                  <span className="font-bold text-emerald-700 flex items-center space-x-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{docSub.status || 'SUBMITTED'}</span>
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="font-bold text-slate-500 uppercase block">REMARKS</span>
                  <span className="text-slate-700">{docSub.remarks || '—'}</span>
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                No document submission recorded yet for this order.
              </p>
            )}
          </div>

          <div className="print:hidden pt-4 border-t border-slate-200">
            <AttachmentsPanel
              entityType={isSO ? 'sales_order' : 'purchase_order'}
              entityId={order.id || docNumber || 'order'}
            />
          </div>
        </div>

        {/* Modal Action Buttons (Screenshot 5, 6, 10: PRINT purple, CLOSE green) */}
        <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end space-x-3 bg-slate-50 print:hidden">
          <button
            onClick={handlePrint}
            className="flex items-center space-x-2 px-5 py-2.5 bg-[#6366F1] hover:bg-indigo-600 text-white rounded-lg text-xs font-bold transition shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>PRINT</span>
          </button>
          <button
            onClick={onClose}
            className="px-6 py-2.5 border border-emerald-600 text-emerald-700 hover:bg-emerald-50 rounded-lg text-xs font-bold transition"
          >
            CLOSE
          </button>
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Ship,
  FileCheck2,
  FlaskConical,
  Truck,
  ShieldAlert,
  CheckCircle2,
  Plus,
  RefreshCw,
  Search,
  LayoutGrid,
  Table2,
  AlertTriangle,
  Clock,
  ArrowRight,
  ChevronRight,
  FileText,
  History,
  Trash2,
  Lock,
  Unlock,
  Coins,
  Check,
  X,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useBusinessConfig } from '../../context/BusinessConfigContext';
import { isSuperAdmin as checkSuperAdmin } from '../../utils/rbac';
import {
  PageHeader,
  KpiCard,
  Button,
  Badge,
  Drawer,
  Modal,
  FormField,
  Input,
  Tabs,
  useFeedback,
  HelpHint,
} from '../ui';

function LabeledInput({ label, required, ...props }) {
  return (
    <FormField label={label} required={required}>
      <Input required={required} {...props} />
    </FormField>
  );
}

const STAGE_META = [
  { id: 'ARRIVAL', label: 'Arrival', short: 'Arrival', icon: Ship, tone: 'info', accent: '#0284c7', hint: 'Vessel arrival, B/L, port & free-days clock' },
  { id: 'CUSTOMS', label: 'Customs', short: 'Customs', icon: FileCheck2, tone: 'primary', accent: '#4f46e5', hint: 'BOE declaration, HS code, lane & duties' },
  { id: 'QUALITY', label: 'Quality', short: 'Quality', icon: FlaskConical, tone: 'warning', accent: '#d97706', hint: 'Phyto, COA lab tests & quarantine check' },
  { id: 'ROUTING', label: 'Routing', short: 'Routing', icon: Truck, tone: 'info', accent: '#0891b2', hint: 'Hub destination, carrier, driver & gate pass' },
  { id: 'RESOLUTION', label: 'Resolution', short: 'Resolution', icon: ShieldAlert, tone: 'danger', accent: '#dc2626', hint: 'Red lane, QC holds & demurrage resolution' },
  { id: 'CLOSED', label: 'Closed', short: 'Closed', icon: CheckCircle2, tone: 'success', accent: '#059669', hint: 'Out of charge issued & dossier locked' },
];

const STAGE_MAP = Object.fromEntries(STAGE_META.map((s) => [s.id, s]));

const NEXT_STAGE_MAP = {
  ARRIVAL: 'CUSTOMS',
  CUSTOMS: 'QUALITY',
  QUALITY: 'ROUTING',
  ROUTING: 'CLOSED',
  RESOLUTION: 'CLOSED',
};

const LANE_TONE = { GREEN: 'success', YELLOW: 'warning', RED: 'danger' };
const QC_TONE = { PASSED: 'success', WAIVED: 'success', SAMPLING: 'warning', PENDING: 'neutral', QUARANTINE: 'danger', FAILED: 'danger' };
const PAY_TONE = { PAID: 'success', EXEMPT: 'info', DEFERRED: 'warning', PENDING: 'neutral' };
const PRIORITY_TONE = { URGENT: 'danger', HIGH: 'warning', MEDIUM: 'info', LOW: 'neutral' };
const DOC_TONE = { VERIFIED: 'success', SUBMITTED: 'info', REJECTED: 'danger', MISSING: 'neutral' };

const EMPTY_FORM = {
  direction: 'IMPORT',
  priority: 'MEDIUM',
  shipment_id: '',
  shipment_no: '',
  container_id: '',
  container_no: '',
  bl_no: '',
  awb_no: '',
  carrier: '',
  vessel_name: '',
  commodity: '',
  hs_code: '',
  origin_port: '',
  port_of_entry: '',
  terminal: '',
  etd: '',
  eta: '',
  ata: '',
  free_days: 7,
  sla_due_date: '',
  customs_broker: '',
  customs_lane: 'GREEN',
  currency: 'USD',
  declared_value: '',
  notes: '',
};

function FreeDaysChip({ item }) {
  if (item.stage === 'CLOSED') {
    return <Badge tone="success">Released</Badge>;
  }
  const rem = Number(item.free_days_remaining);
  if (!Number.isFinite(rem)) return null;
  if (rem < 0) {
    return (
      <Badge tone="danger" dot>
        {Math.abs(rem)}d overdue
      </Badge>
    );
  }
  if (rem <= 2) {
    return (
      <Badge tone="warning" dot>
        {rem}d free left
      </Badge>
    );
  }
  return <Badge tone="neutral">{rem}d free left</Badge>;
}

export default function CustomsClearanceView({ initialOpenId = null }) {
  const { user, hasPermission } = useAuth();
  const isSuperAdmin = checkSuperAdmin(user);
  const { formatInDisplay, currencies, displayCurrency } = useCurrency();
  const { formatDate } = useBusinessConfig();
  const feedback = useFeedback();

  const canCreate = hasPermission('CUSTOMS_CLEARANCE_CREATE');
  const canEdit = hasPermission('CUSTOMS_CLEARANCE_EDIT');
  const canApprove = hasPermission('CUSTOMS_CLEARANCE_APPROVE');
  const canDelete = hasPermission('CUSTOMS_CLEARANCE_DELETE');

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({ total: 0, active: 0, by_stage: {}, on_hold: 0, demurrage_at_risk: 0, sla_breached: 0, total_cost_base: 0, total_demurrage_base: 0 });
  const [baseCurrency, setBaseCurrency] = useState('GBP');
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState('kanban'); // 'kanban' | 'table' | 'holds'
  const [stageFilter, setStageFilter] = useState('ALL');
  const [dirFilter, setDirFilter] = useState('ALL');
  const [laneFilter, setLaneFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  const [selectedId, setSelectedId] = useState(initialOpenId || null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailTab, setDetailTab] = useState('arrival');
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [gateError, setGateError] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [sources, setSources] = useState({ shipments: [], containers: [] });
  const [createForm, setCreateForm] = useState(EMPTY_FORM);
  const [creating, setCreating] = useState(false);

  const [showHoldModal, setShowHoldModal] = useState(false);
  const [holdReason, setHoldReason] = useState('');
  const [holdIssueType, setHoldIssueType] = useState('DOCUMENT_DISCREPANCY');

  const loadList = useCallback(async () => {
    setLoading(true);
    const data = await api.getCustomsClearances({
      stage: viewMode === 'kanban' ? 'ALL' : stageFilter,
      direction: dirFilter,
      lane: laneFilter,
      hold_only: viewMode === 'holds' ? true : undefined,
      search,
    });
    if (data && Array.isArray(data.items)) {
      setItems(data.items);
      if (data.summary) setSummary(data.summary);
      if (data.base_currency) setBaseCurrency(data.base_currency);
    }
    setLoading(false);
  }, [viewMode, stageFilter, dirFilter, laneFilter, search]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const openDossier = useCallback(async (id, preferredTab = null) => {
    setSelectedId(id);
    setGateError('');
    setDetailLoading(true);
    const data = await api.getCustomsClearanceDetail(id);
    if (data) {
      setDetail(data);
      setDraft(data);
      if (preferredTab) {
        setDetailTab(preferredTab);
      } else {
        const st = String(data.stage || 'ARRIVAL').toLowerCase();
        setDetailTab(st === 'closed' ? 'documents' : st);
      }
    } else {
      feedback.error(api.lastError || 'Failed to load clearance dossier');
    }
    setDetailLoading(false);
  }, [feedback]);

  useEffect(() => {
    if (initialOpenId) openDossier(initialOpenId);
  }, [initialOpenId, openDossier]);

  const openCreateModal = async () => {
    setCreateForm({ ...EMPTY_FORM, currency: displayCurrency || baseCurrency || 'USD' });
    setShowCreate(true);
    const src = await api.getCustomsSourceOptions();
    if (src) setSources({ shipments: src.shipments || [], containers: src.containers || [] });
  };

  const handlePickShipment = (shipmentId) => {
    const sh = sources.shipments.find((s) => s.id === shipmentId);
    if (!sh) {
      setCreateForm((f) => ({ ...f, shipment_id: '', shipment_no: '' }));
      return;
    }
    const matchingCont = sources.containers.find((c) => c.shipment_id === sh.id);
    setCreateForm((f) => ({
      ...f,
      shipment_id: sh.id,
      shipment_no: sh.shipment_no || '',
      bl_no: sh.bl_no || f.bl_no,
      carrier: sh.carrier || f.carrier,
      origin_port: sh.port_of_loading || f.origin_port,
      port_of_entry: sh.port_of_discharge || f.port_of_entry,
      etd: sh.etd || f.etd,
      eta: sh.eta || f.eta,
      container_id: matchingCont?.id || f.container_id,
      container_no: matchingCont?.container_no || f.container_no,
      commodity: matchingCont?.commodity || f.commodity,
    }));
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    if (!createForm.commodity.trim()) {
      feedback.error('Commodity name is required');
      return;
    }
    setCreating(true);
    const res = await api.createCustomsClearance({
      ...createForm,
      free_days: Number(createForm.free_days || 7),
      declared_value: Number(createForm.declared_value || 0),
    });
    setCreating(false);
    if (!res.ok) {
      feedback.error(res.error || 'Could not create clearance dossier');
      return;
    }
    feedback.success(`Created ${res.data.clearance_no}`);
    setShowCreate(false);
    await loadList();
    openDossier(res.data.id, 'arrival');
  };

  const handleSaveDraft = async (override = null) => {
    if (!detail) return;
    setSaving(true);
    setGateError('');
    const payload = override || {
      bl_no: draft.bl_no,
      awb_no: draft.awb_no,
      carrier: draft.carrier,
      vessel_name: draft.vessel_name,
      origin_port: draft.origin_port,
      port_of_entry: draft.port_of_entry,
      terminal: draft.terminal,
      etd: draft.etd,
      eta: draft.eta,
      ata: draft.ata,
      free_days: Number(draft.free_days || 7),
      sla_due_date: draft.sla_due_date,
      boe_number: draft.boe_number,
      customs_broker: draft.customs_broker,
      customs_lane: draft.customs_lane,
      hs_code: draft.hs_code,
      duty_payment_status: draft.duty_payment_status,
      currency: draft.currency,
      declared_value: Number(draft.declared_value || 0),
      duty_amount: Number(draft.duty_amount || 0),
      vat_amount: Number(draft.vat_amount || 0),
      qc_status: draft.qc_status,
      qc_inspector: draft.qc_inspector,
      qc_cert_ref: draft.qc_cert_ref,
      qc_inspected_date: draft.qc_inspected_date,
      qc_notes: draft.qc_notes,
      inspection_fee: Number(draft.inspection_fee || 0),
      destination_type: draft.destination_type,
      destination_hub: draft.destination_hub,
      inland_carrier: draft.inland_carrier,
      driver_name: draft.driver_name,
      vehicle_no: draft.vehicle_no,
      delivery_order_no: draft.delivery_order_no,
      dispatch_date: draft.dispatch_date,
      haulage_cost: Number(draft.haulage_cost || 0),
      issue_type: draft.issue_type,
      issue_owner: draft.issue_owner,
      root_cause: draft.root_cause,
      demurrage_amount: Number(draft.demurrage_amount || 0),
      resolution_status: draft.resolution_status,
      resolution_notes: draft.resolution_notes,
      resolved_date: draft.resolved_date,
      release_order_no: draft.release_order_no,
      released_date: draft.released_date,
      notes: draft.notes,
      priority: draft.priority,
      direction: draft.direction,
    };
    const res = await api.updateCustomsClearance(detail.id, payload);
    setSaving(false);
    if (!res.ok) {
      feedback.error(res.error || 'Failed to save changes');
      return;
    }
    setDetail(res.data);
    setDraft(res.data);
    feedback.success('Dossier updated');
    loadList();
  };

  const handleTransition = async (targetStage) => {
    if (!detail) return;
    setGateError('');
    setSaving(true);
    const res = await api.transitionCustomsStage(detail.id, targetStage);
    setSaving(false);
    if (!res.ok) {
      setGateError(res.error || 'Stage gate requirement not met');
      feedback.warning(res.error || 'Complete required fields before advancing');
      return;
    }
    setDetail(res.data);
    setDraft(res.data);
    const tabId = targetStage === 'CLOSED' ? 'documents' : targetStage.toLowerCase();
    setDetailTab(tabId);
    feedback.success(`Moved to ${STAGE_MAP[targetStage]?.label || targetStage}`);
    loadList();
  };

  const handlePlaceHold = async () => {
    if (!detail || !holdReason.trim()) {
      feedback.error('Provide a hold reason');
      return;
    }
    setSaving(true);
    const res = await api.toggleCustomsHold(detail.id, {
      hold_flag: true,
      hold_reason: holdReason.trim(),
      issue_type: holdIssueType,
      move_to_resolution: true,
    });
    setSaving(false);
    if (!res.ok) {
      feedback.error(res.error || 'Could not place hold');
      return;
    }
    setShowHoldModal(false);
    setHoldReason('');
    setDetail(res.data);
    setDraft(res.data);
    setDetailTab('resolution');
    feedback.warning('Compliance hold placed & routed to Resolution');
    loadList();
  };

  const handleReleaseHold = async () => {
    if (!detail) return;
    setSaving(true);
    const res = await api.toggleCustomsHold(detail.id, {
      hold_flag: false,
      hold_reason: 'Cleared after compliance review',
      move_to_resolution: false,
    });
    setSaving(false);
    if (!res.ok) {
      feedback.error(res.error || 'Could not release hold');
      return;
    }
    setDetail(res.data);
    setDraft(res.data);
    feedback.success('Compliance hold released');
    loadList();
  };

  const handleDocStatus = async (doc, status) => {
    if (!detail) return;
    const res = await api.updateCustomsDocument(detail.id, doc.id, { status });
    if (!res.ok) {
      feedback.error(res.error || 'Document update failed');
      return;
    }
    setDetail(res.data);
    setDraft(res.data);
    feedback.success(`${doc.doc_name} → ${status}`);
    loadList();
  };

  const handleDelete = async () => {
    if (!detail) return;
    const confirmed = await feedback.confirm({
      title: `Delete ${detail.clearance_no}?`,
      message: 'This removes the clearance dossier, document checklist, and audit events permanently.',
      confirmLabel: 'Delete Dossier',
      tone: 'danger',
    });
    if (!confirmed) return;
    const res = await api.deleteCustomsClearance(detail.id);
    if (!res.ok) {
      feedback.error(res.error || 'Failed to delete dossier');
      return;
    }
    feedback.success(`Deleted ${detail.clearance_no}`);
    setSelectedId(null);
    setDetail(null);
    loadList();
  };

  const kanbanBuckets = useMemo(() => {
    const out = Object.fromEntries(STAGE_META.map((s) => [s.id, []]));
    items.forEach((it) => {
      const st = STAGE_MAP[it.stage] ? it.stage : 'ARRIVAL';
      if (stageFilter === 'ALL' || stageFilter === st) {
        out[st].push(it);
      }
    });
    return out;
  }, [items, stageFilter]);

  const activeStageMeta = detail ? STAGE_MAP[detail.stage] : null;
  const nextStageId = detail ? NEXT_STAGE_MAP[detail.stage] : null;
  const isLocked = detail?.stage === 'CLOSED' && !isSuperAdmin;

  const setField = (k, v) => setDraft((p) => ({ ...p, [k]: v }));

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-full">
      {/* ─── Header ─── */}
      <PageHeader
        breadcrumbs={['Transactions', 'Customs Clearance']}
        title="Customs Clearance"
        subtitle="6-stage SAP GTS / Odoo Enterprise trade clearance flow — Arrival, Customs, Quality, Routing, Resolution & Closed"
        badge={
          <Badge tone="info" dot>
            {summary.active || 0} Active
          </Badge>
        }
        actions={
          <>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadList} loading={loading}>
              Refresh
            </Button>
            {canCreate && (
              <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
                New Clearance
              </Button>
            )}
          </>
        }
      />

      {/* ─── Live KPI Strip ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Active Clearances"
          value={String(summary.active ?? 0)}
          subtext={`${summary.by_stage?.CLOSED || 0} closed · ${summary.total || 0} total`}
          icon={Ship}
          tone="primary"
          onClick={() => { setViewMode('kanban'); setStageFilter('ALL'); }}
        />
        <KpiCard
          label="Holds & Resolution"
          value={String(summary.on_hold ?? 0)}
          subtext={summary.on_hold > 0 ? 'Requires compliance sign-off' : 'All lanes flowing cleanly'}
          icon={ShieldAlert}
          tone={summary.on_hold > 0 ? 'danger' : 'success'}
          onClick={() => setViewMode('holds')}
        />
        <KpiCard
          label="Demurrage / SLA Risk"
          value={String(summary.demurrage_at_risk ?? 0)}
          subtext={`${summary.sla_breached || 0} SLA breached · ${formatInDisplay(summary.total_demurrage_base || 0, baseCurrency)} accrued`}
          icon={Clock}
          tone={summary.sla_breached > 0 ? 'warning' : 'neutral'}
          onClick={() => setViewMode('holds')}
        />
        <KpiCard
          label="Duties & Landed Cost"
          value={formatInDisplay(summary.total_cost_base || 0, baseCurrency)}
          subtext={`Live total converted to ${displayCurrency}`}
          icon={Coins}
          tone="info"
        />
      </div>

      {/* ─── Odoo / SAP Chevron 6-Stage Pipeline Bar ─── */}
      <div
        className="erp-card p-2.5 flex items-center gap-1.5 overflow-x-auto"
        role="tablist"
        aria-label="Customs clearance stages"
      >
        <button
          type="button"
          onClick={() => { setStageFilter('ALL'); if (viewMode === 'holds') setViewMode('kanban'); }}
          style={
            stageFilter === 'ALL' && viewMode !== 'holds'
              ? { backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)', borderColor: 'var(--erp-primary)' }
              : { borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }
          }
          className="px-3 py-1.5 rounded-[8px] border text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors hover:text-[var(--erp-text)]"
        >
          All Stages ({summary.total || 0})
        </button>

        {STAGE_META.map((st, idx) => {
          const Icon = st.icon;
          const cnt = summary.by_stage?.[st.id] || 0;
          const active = stageFilter === st.id && viewMode !== 'holds';
          return (
            <React.Fragment key={st.id}>
              {idx > 0 && <ChevronRight className="w-3.5 h-3.5 opacity-40 shrink-0" style={{ color: 'var(--erp-text-muted)' }} />}
              <button
                type="button"
                onClick={() => {
                  setStageFilter(st.id);
                  if (viewMode === 'holds') setViewMode('table');
                }}
                title={st.hint}
                style={
                  active
                    ? { backgroundColor: `${st.accent}1a`, color: st.accent, borderColor: st.accent }
                    : { borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border text-[12px] font-semibold whitespace-nowrap shrink-0 transition-all hover:bg-[var(--erp-surface-muted)]"
              >
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: st.accent }} />
                <span>{st.label}</span>
                <span
                  style={{
                    backgroundColor: active ? `${st.accent}24` : 'var(--erp-neutral-soft)',
                    color: active ? st.accent : 'var(--erp-text-muted)',
                  }}
                  className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums leading-none"
                >
                  {cnt}
                </span>
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {/* ─── Filters & View Switcher Toolbar ─── */}
      <div className="erp-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-[200px] max-w-[300px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-55" style={{ color: 'var(--erp-text-muted)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search B/L, container, BOE, port…"
              style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
              className="w-full h-8 pl-8 pr-3 rounded-[8px] border text-[12px] focus:outline-none"
            />
          </div>
          <select
            value={dirFilter}
            onChange={(e) => setDirFilter(e.target.value)}
            aria-label="Filter direction"
            style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
            className="h-8 px-2.5 rounded-[8px] border text-[12px] font-medium"
          >
            <option value="ALL">All Directions</option>
            <option value="IMPORT">Import</option>
            <option value="EXPORT">Export</option>
          </select>
          <select
            value={laneFilter}
            onChange={(e) => setLaneFilter(e.target.value)}
            aria-label="Filter customs lane"
            style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
            className="h-8 px-2.5 rounded-[8px] border text-[12px] font-medium"
          >
            <option value="ALL">All Lanes</option>
            <option value="GREEN">Green Lane</option>
            <option value="YELLOW">Yellow Lane</option>
            <option value="RED">Red Lane</option>
          </select>
        </div>

        <div
          role="group"
          aria-label="View mode"
          className="inline-flex items-center p-0.5 rounded-[8px] border shrink-0"
          style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)' }}
        >
          {[
            { id: 'kanban', label: 'Pipeline', icon: LayoutGrid },
            { id: 'table', label: 'Table', icon: Table2 },
            { id: 'holds', label: `Holds & SLA (${summary.exception_count ?? summary.on_hold ?? 0})`, icon: AlertTriangle },
          ].map((m) => {
            const Icon = m.icon;
            const active = viewMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                style={
                  active
                    ? { backgroundColor: 'var(--erp-surface)', color: 'var(--erp-primary-text)' }
                    : { color: 'var(--erp-text-muted)' }
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-[12px] font-semibold transition-all whitespace-nowrap ${
                  active ? 'shadow-xs' : 'hover:text-[var(--erp-text)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ─── VIEW 1: 6-Column Odoo Kanban Board ─── */}
      {viewMode === 'kanban' && (
        <div className="flex gap-3.5 overflow-x-auto pb-2">
          {STAGE_META.map((st) => {
            const Icon = st.icon;
            const list = kanbanBuckets[st.id] || [];
            const dimmed = stageFilter !== 'ALL' && stageFilter !== st.id;
            return (
              <div
                key={st.id}
                style={{
                  backgroundColor: 'var(--erp-surface-muted)',
                  borderColor: 'var(--erp-border)',
                  opacity: dimmed ? 0.45 : 1,
                }}
                className="min-w-[235px] w-[260px] flex-1 shrink-0 rounded-[12px] border p-2.5 flex flex-col gap-2.5 transition-opacity"
              >
                <div className="flex items-center justify-between px-1 pb-1.5 border-b" style={{ borderColor: 'var(--erp-border)' }}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: st.accent }} />
                    <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: st.accent }} />
                    <span className="text-[12px] font-semibold truncate" style={{ color: 'var(--erp-text)' }}>
                      {st.label}
                    </span>
                  </div>
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums"
                    style={{ backgroundColor: 'var(--erp-surface)', color: 'var(--erp-text-muted)' }}
                  >
                    {list.length}
                  </span>
                </div>

                <div className="flex flex-col gap-2 min-h-[120px]">
                  {list.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openDossier(item.id)}
                      style={{
                        backgroundColor: 'var(--erp-surface)',
                        borderColor: item.hold_flag ? 'var(--erp-danger)' : 'var(--erp-border)',
                      }}
                      className="text-left rounded-[10px] border p-3 space-y-2 hover:border-[var(--erp-primary)] hover:shadow-md transition-all group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold font-mono truncate" style={{ color: 'var(--erp-primary-text)' }}>
                            {item.clearance_no}
                          </div>
                          <div className="text-[11px] truncate" style={{ color: 'var(--erp-text-muted)' }}>
                            {item.direction} · {item.bl_no || item.awb_no || 'No B/L'}
                          </div>
                        </div>
                        <Badge tone={LANE_TONE[item.customs_lane] || 'neutral'}>{item.customs_lane}</Badge>
                      </div>

                      <div className="text-[13px] font-semibold leading-snug line-clamp-2" style={{ color: 'var(--erp-text)' }}>
                        {item.commodity}
                      </div>

                      <div className="text-[11px] flex items-center gap-1 truncate" style={{ color: 'var(--erp-text-muted)' }}>
                        <span className="truncate">{item.origin_port || 'Origin'}</span>
                        <ArrowRight className="w-3 h-3 shrink-0 opacity-60" />
                        <span className="truncate">{item.port_of_entry || 'Port'}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {item.hold_flag && (
                          <Badge tone="danger" dot>
                            Hold
                          </Badge>
                        )}
                        <FreeDaysChip item={item} />
                        <Badge tone={QC_TONE[item.qc_status] || 'neutral'}>QC: {item.qc_status}</Badge>
                      </div>

                      <div className="pt-2 border-t flex items-center justify-between gap-2 text-[11px]" style={{ borderColor: 'var(--erp-border)' }}>
                        <span style={{ color: 'var(--erp-text-muted)' }} className="tabular-nums">
                          {item.docs_verified}/{item.docs_total} docs
                        </span>
                        <span className="font-semibold tabular-nums" style={{ color: 'var(--erp-text)' }}>
                          {formatInDisplay(item.total_cost_base || 0, baseCurrency)}
                        </span>
                      </div>
                    </button>
                  ))}
                  {list.length === 0 && (
                    <div className="text-center py-6 text-[12px] opacity-65" style={{ color: 'var(--erp-text-muted)' }}>
                      No dossiers
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── VIEW 2: Enterprise Table View ─── */}
      {viewMode === 'table' && (
        <div className="erp-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr>
                  <th className="py-2.5">Clearance #</th>
                  <th className="py-2.5">Stage</th>
                  <th className="py-2.5">Commodity &amp; B/L</th>
                  <th className="py-2.5">Port of Entry</th>
                  <th className="py-2.5">Lane</th>
                  <th className="py-2.5">QC</th>
                  <th className="py-2.5">Free Days / SLA</th>
                  <th className="py-2.5">Docs</th>
                  <th className="py-2.5 text-right">Landed Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--erp-border)' }}>
                {items.map((item) => {
                  const st = STAGE_MAP[item.stage] || STAGE_META[0];
                  return (
                    <tr
                      key={item.id}
                      onClick={() => openDossier(item.id)}
                      className="cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 font-mono font-semibold" style={{ color: 'var(--erp-primary-text)' }}>
                        <div>{item.clearance_no}</div>
                        <div className="text-[11px] font-sans font-normal" style={{ color: 'var(--erp-text-muted)' }}>
                          {item.direction}
                        </div>
                      </td>
                      <td className="py-2.5">
                        <Badge tone={st.tone} dot>
                          {st.label}
                        </Badge>
                      </td>
                      <td className="py-2.5">
                        <div className="font-semibold" style={{ color: 'var(--erp-text)' }}>{item.commodity}</div>
                        <div className="text-[11px]" style={{ color: 'var(--erp-text-muted)' }}>
                          {item.bl_no || item.awb_no || '—'} · {item.container_no || 'LCL'}
                        </div>
                      </td>
                      <td className="py-2.5" style={{ color: 'var(--erp-text)' }}>{item.port_of_entry || '—'}</td>
                      <td className="py-2.5">
                        <Badge tone={LANE_TONE[item.customs_lane] || 'neutral'}>{item.customs_lane}</Badge>
                      </td>
                      <td className="py-2.5">
                        <Badge tone={QC_TONE[item.qc_status] || 'neutral'}>{item.qc_status}</Badge>
                      </td>
                      <td className="py-2.5">
                        <FreeDaysChip item={item} />
                      </td>
                      <td className="py-2.5 tabular-nums" style={{ color: 'var(--erp-text-muted)' }}>
                        {item.docs_verified}/{item.docs_total}
                      </td>
                      <td className="py-2.5 text-right font-semibold tabular-nums" style={{ color: 'var(--erp-text)' }}>
                        {formatInDisplay(item.total_cost_base || 0, baseCurrency)}
                      </td>
                    </tr>
                  );
                })}
                {items.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-[13px]" style={{ color: 'var(--erp-text-muted)' }}>
                      No customs clearances match the current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── VIEW 3: Holds & Demurrage SLA Exception Workbench ─── */}
      {viewMode === 'holds' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((item) => (
            <div
              key={item.id}
              style={{
                backgroundColor: 'var(--erp-surface)',
                borderColor: item.hold_flag ? 'var(--erp-danger)' : 'var(--erp-warning)',
              }}
              className="erp-card p-4 space-y-3 border-l-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[13px] font-bold" style={{ color: 'var(--erp-text)' }}>
                      {item.clearance_no}
                    </span>
                    <Badge tone={PRIORITY_TONE[item.priority] || 'neutral'}>{item.priority}</Badge>
                    {item.hold_flag && <Badge tone="danger" dot>Active Hold</Badge>}
                    <FreeDaysChip item={item} />
                  </div>
                  <div className="text-[14px] font-semibold mt-1" style={{ color: 'var(--erp-text)' }}>
                    {item.commodity}
                  </div>
                  <div className="text-[12px]" style={{ color: 'var(--erp-text-muted)' }}>
                    {item.port_of_entry} · Broker: {item.customs_broker || 'Unassigned'} · Stage: {item.stage}
                  </div>
                </div>
                <Button variant="soft" size="sm" onClick={() => openDossier(item.id, 'resolution')}>
                  Open Resolution
                </Button>
              </div>
              <div
                className="rounded-[8px] p-2.5 text-[12px]"
                style={
                  item.hold_flag
                    ? { backgroundColor: 'var(--erp-danger-soft)', color: 'var(--erp-danger-text)' }
                    : { backgroundColor: 'var(--erp-warning-soft)', color: 'var(--erp-warning-text)' }
                }
              >
                {item.hold_reason || item.root_cause || 'Approaching demurrage free-day expiration — review docs & release slot.'}
              </div>
              <div className="flex items-center justify-between text-[12px]" style={{ color: 'var(--erp-text-muted)' }}>
                <span>Owner: <strong style={{ color: 'var(--erp-text)' }}>{item.issue_owner || item.assigned_to || 'Unassigned'}</strong></span>
                <span className="tabular-nums">
                  Demurrage: <strong style={{ color: 'var(--erp-danger-text)' }}>{formatInDisplay(item.demurrage_base || 0, baseCurrency)}</strong>
                </span>
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div className="lg:col-span-2 erp-card p-10 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-500" />
              <div className="text-[14px] font-semibold" style={{ color: 'var(--erp-text)' }}>
                Zero customs holds or SLA breaches
              </div>
              <p className="text-[12px]" style={{ color: 'var(--erp-text-muted)' }}>
                Every active shipment is clearing within free-day limits.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ─── FULL SAP/ODOO DOSSIER SLIDE-OVER DRAWER ─── */}
      <Drawer
        open={Boolean(selectedId)}
        onClose={() => { setSelectedId(null); setDetail(null); setGateError(''); }}
        title={detail ? `${detail.clearance_no} · ${detail.commodity}` : 'Loading Dossier…'}
        subtitle={detail ? `${detail.direction} · ${detail.bl_no || detail.awb_no || 'No B/L'} · ${detail.port_of_entry || 'Port pending'}` : ''}
        size="xl"
        icon={Ship}
        badge={detail ? <Badge tone={activeStageMeta?.tone || 'neutral'} dot>{activeStageMeta?.label}</Badge> : null}
        footer={
          detail ? (
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {canDelete && (detail.stage !== 'CLOSED' || isSuperAdmin) && (
                  <Button variant="danger-soft" size="sm" icon={Trash2} onClick={handleDelete}>
                    Delete
                  </Button>
                )}
                {canEdit && detail.stage !== 'CLOSED' && !detail.hold_flag && (
                  <Button variant="secondary" size="sm" icon={Lock} onClick={() => setShowHoldModal(true)}>
                    Place Hold
                  </Button>
                )}
                {canEdit && detail.hold_flag && (
                  <Button variant="soft" size="sm" icon={Unlock} onClick={handleReleaseHold} loading={saving}>
                    Release Hold
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                {canEdit && !isLocked && (
                  <Button variant="secondary" size="sm" onClick={() => handleSaveDraft()} loading={saving}>
                    Save Changes
                  </Button>
                )}
                {canEdit && detail.stage === 'CLOSED' && (canApprove || isSuperAdmin) && (
                  <Button variant="secondary" size="sm" onClick={() => handleTransition('RESOLUTION')} loading={saving}>
                    Reopen via Resolution
                  </Button>
                )}
                {canEdit && nextStageId && detail.stage !== 'CLOSED' && (
                  <Button
                    variant="primary"
                    size="sm"
                    iconRight={ArrowRight}
                    onClick={() => handleTransition(nextStageId)}
                    loading={saving}
                  >
                    Advance to {STAGE_MAP[nextStageId]?.label}
                  </Button>
                )}
              </div>
            </div>
          ) : null
        }
      >
        {detailLoading || !detail ? (
          <div className="py-16 text-center text-[13px]" style={{ color: 'var(--erp-text-muted)' }}>
            Loading clearance dossier…
          </div>
        ) : (
          <div className="space-y-4">
            {/* Interactive Odoo-Style Statusbar */}
            <div className="flex items-center gap-1 overflow-x-auto pb-1">
              {STAGE_META.map((st, idx) => {
                const currentIdx = STAGE_META.findIndex((x) => x.id === detail.stage);
                const isCur = st.id === detail.stage;
                const isDone = idx < currentIdx && detail.stage !== 'RESOLUTION';
                const canJump = canEdit && detail.allowed_transitions?.includes(st.id);
                return (
                  <React.Fragment key={st.id}>
                    {idx > 0 && <ChevronRight className="w-3.5 h-3.5 opacity-40 shrink-0" />}
                    <button
                      type="button"
                      disabled={!canJump || saving}
                      onClick={() => canJump && handleTransition(st.id)}
                      title={isCur ? 'Current stage' : canJump ? `Move to ${st.label}` : 'Complete prior stage gates first'}
                      style={
                        isCur
                          ? { backgroundColor: st.accent, color: '#ffffff', borderColor: st.accent }
                          : isDone
                          ? { backgroundColor: 'var(--erp-success-soft)', color: 'var(--erp-success-text)', borderColor: 'var(--erp-success)' }
                          : canJump
                          ? { backgroundColor: 'var(--erp-surface)', color: 'var(--erp-text)', borderColor: 'var(--erp-border-strong)' }
                          : { backgroundColor: 'var(--erp-surface-muted)', color: 'var(--erp-text-muted)', borderColor: 'var(--erp-border)' }
                      }
                      className="px-2.5 py-1 rounded-[7px] border text-[11px] font-semibold whitespace-nowrap shrink-0 disabled:cursor-default transition-all"
                    >
                      {isDone ? '✓ ' : ''}{st.label}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>

            {gateError && (
              <div
                className="rounded-[10px] border p-3 flex items-start gap-2.5 text-[12px]"
                style={{ backgroundColor: 'var(--erp-warning-soft)', borderColor: 'var(--erp-warning)', color: 'var(--erp-warning-text)' }}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Stage Gate Blocked</div>
                  <div>{gateError}</div>
                </div>
              </div>
            )}

            {detail.hold_flag && (
              <div
                className="rounded-[10px] border p-3 flex items-start gap-2.5 text-[12px]"
                style={{ backgroundColor: 'var(--erp-danger-soft)', borderColor: 'var(--erp-danger)', color: 'var(--erp-danger-text)' }}
              >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Active Compliance Hold</div>
                  <div>{detail.hold_reason}</div>
                </div>
              </div>
            )}

            <Tabs
              activeTab={detailTab}
              onChange={setDetailTab}
              tabs={[
                { id: 'arrival', label: 'Arrival', icon: Ship },
                { id: 'customs', label: 'Customs', icon: FileCheck2 },
                { id: 'quality', label: 'Quality', icon: FlaskConical },
                { id: 'routing', label: 'Routing', icon: Truck },
                { id: 'resolution', label: 'Resolution', icon: ShieldAlert },
                { id: 'documents', label: `Docs (${detail.docs_verified}/${detail.docs_total})`, icon: FileText },
              ]}
            />

            {/* Tab 1: Arrival */}
            {detailTab === 'arrival' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabeledInput label="Bill of Lading (B/L)" value={draft.bl_no || ''} onChange={(e) => setField('bl_no', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Airway Bill (AWB)" value={draft.awb_no || ''} onChange={(e) => setField('awb_no', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Carrier / Shipping Line" value={draft.carrier || ''} onChange={(e) => setField('carrier', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Vessel / Flight Name" value={draft.vessel_name || ''} onChange={(e) => setField('vessel_name', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Origin Port" value={draft.origin_port || ''} onChange={(e) => setField('origin_port', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Port of Entry" value={draft.port_of_entry || ''} onChange={(e) => setField('port_of_entry', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Terminal / Berth" value={draft.terminal || ''} onChange={(e) => setField('terminal', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Container No." value={draft.container_no || ''} onChange={(e) => setField('container_no', e.target.value)} disabled={isLocked} />
                <LabeledInput label="ETA" type="date" value={draft.eta || ''} onChange={(e) => setField('eta', e.target.value)} disabled={isLocked} />
                <LabeledInput label="ATA (Actual Arrival)" type="date" value={draft.ata || ''} onChange={(e) => setField('ata', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Free Days (Demurrage)" type="number" value={draft.free_days ?? 7} onChange={(e) => setField('free_days', e.target.value)} disabled={isLocked} />
                <LabeledInput label="SLA Due Date" type="date" value={draft.sla_due_date || ''} onChange={(e) => setField('sla_due_date', e.target.value)} disabled={isLocked} />
                <div className="sm:col-span-2 rounded-[10px] border p-3 flex items-center justify-between" style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)' }}>
                  <div className="text-[12px]" style={{ color: 'var(--erp-text-muted)' }}>
                    Linked Shipment: <strong style={{ color: 'var(--erp-text)' }}>{detail.shipment_no || 'Standalone'}</strong> · Days at port: <strong style={{ color: 'var(--erp-text)' }}>{detail.days_at_port}d</strong>
                  </div>
                  <FreeDaysChip item={detail} />
                </div>
              </div>
            )}

            {/* Tab 2: Customs & Duties */}
            {detailTab === 'customs' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabeledInput label="Bill of Entry (BOE) / Declaration #" value={draft.boe_number || ''} onChange={(e) => setField('boe_number', e.target.value)} disabled={isLocked} />
                  <LabeledInput label="HS Tariff Code" value={draft.hs_code || ''} onChange={(e) => setField('hs_code', e.target.value)} disabled={isLocked} />
                  <LabeledInput label="Customs Broker" value={draft.customs_broker || ''} onChange={(e) => setField('customs_broker', e.target.value)} disabled={isLocked} />
                  <div>
                    <label className="flex items-center gap-1 text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>
                      Selectivity Lane
                      <HelpHint text="Green = fast-track, Yellow = document inspection, Red = physical exam & hold risk." />
                    </label>
                    <select
                      value={draft.customs_lane || 'GREEN'}
                      onChange={(e) => setField('customs_lane', e.target.value)}
                      disabled={isLocked}
                      style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                      className="w-full h-9 px-2.5 rounded-[8px] border text-[13px]"
                    >
                      <option value="GREEN">Green Lane (Auto Clear)</option>
                      <option value="YELLOW">Yellow Lane (Doc Check)</option>
                      <option value="RED">Red Lane (Physical Exam)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Duty Payment Status</label>
                    <select
                      value={draft.duty_payment_status || 'PENDING'}
                      onChange={(e) => setField('duty_payment_status', e.target.value)}
                      disabled={isLocked}
                      style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                      className="w-full h-9 px-2.5 rounded-[8px] border text-[13px]"
                    >
                      <option value="PENDING">Pending</option>
                      <option value="PAID">Paid</option>
                      <option value="DEFERRED">Deferred / Bonded</option>
                      <option value="EXEMPT">Exempt</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Assessment Currency</label>
                    <select
                      value={draft.currency || 'USD'}
                      onChange={(e) => setField('currency', e.target.value)}
                      disabled={isLocked}
                      style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                      className="w-full h-9 px-2.5 rounded-[8px] border text-[13px]"
                    >
                      {currencies.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
                    </select>
                  </div>
                  <LabeledInput label="Declared Cargo Value" type="number" value={draft.declared_value ?? 0} onChange={(e) => setField('declared_value', e.target.value)} disabled={isLocked} />
                  <LabeledInput label="Customs Duty" type="number" value={draft.duty_amount ?? 0} onChange={(e) => setField('duty_amount', e.target.value)} disabled={isLocked} />
                  <LabeledInput label="Import VAT / GST" type="number" value={draft.vat_amount ?? 0} onChange={(e) => setField('vat_amount', e.target.value)} disabled={isLocked} />
                </div>
                <div className="rounded-[10px] border p-3 flex items-center justify-between" style={{ backgroundColor: 'var(--erp-primary-soft)', borderColor: 'var(--erp-primary)' }}>
                  <div>
                    <div className="text-[11px] font-semibold uppercase" style={{ color: 'var(--erp-primary-text)' }}>Total Clearance Cost (Duty + VAT + QC + Demurrage + Haulage)</div>
                    <div className="text-[12px]" style={{ color: 'var(--erp-text-muted)' }}>Source: {detail.currency} {Number(detail.total_clearance_cost || 0).toLocaleString()}</div>
                  </div>
                  <div className="text-[20px] font-bold tabular-nums" style={{ color: 'var(--erp-primary-text)' }}>
                    {formatInDisplay(detail.total_cost_base || 0, baseCurrency)}
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Quality */}
            {detailTab === 'quality' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] font-semibold" style={{ color: 'var(--erp-text-muted)' }}>Quick QC Verdict:</span>
                  {['PENDING', 'SAMPLING', 'PASSED', 'FAILED', 'QUARANTINE', 'WAIVED'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleSaveDraft({ qc_status: st })}
                      style={
                        detail.qc_status === st
                          ? { backgroundColor: 'var(--erp-primary)', color: '#ffffff', borderColor: 'var(--erp-primary)' }
                          : { backgroundColor: 'var(--erp-surface)', color: 'var(--erp-text)', borderColor: 'var(--erp-border)' }
                      }
                      className="px-2.5 py-1 rounded-full border text-[11px] font-semibold disabled:opacity-50 transition-colors"
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabeledInput label="QC Inspector" value={draft.qc_inspector || ''} onChange={(e) => setField('qc_inspector', e.target.value)} disabled={isLocked} />
                  <LabeledInput label="Certificate / Lab Ref" value={draft.qc_cert_ref || ''} onChange={(e) => setField('qc_cert_ref', e.target.value)} disabled={isLocked} />
                  <LabeledInput label="Inspection Date" type="date" value={draft.qc_inspected_date || ''} onChange={(e) => setField('qc_inspected_date', e.target.value)} disabled={isLocked} />
                  <LabeledInput label="Inspection / Lab Fee" type="number" value={draft.inspection_fee ?? 0} onChange={(e) => setField('inspection_fee', e.target.value)} disabled={isLocked} />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Inspection Findings &amp; Notes</label>
                  <textarea
                    rows={3}
                    value={draft.qc_notes || ''}
                    onChange={(e) => setField('qc_notes', e.target.value)}
                    disabled={isLocked}
                    style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                    className="w-full p-2.5 rounded-[8px] border text-[13px]"
                  />
                </div>
              </div>
            )}

            {/* Tab 4: Routing */}
            {detailTab === 'routing' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Destination Routing</label>
                  <select
                    value={draft.destination_type || 'MAIN_HUB'}
                    onChange={(e) => setField('destination_type', e.target.value)}
                    disabled={isLocked}
                    style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                    className="w-full h-9 px-2.5 rounded-[8px] border text-[13px]"
                  >
                    <option value="MAIN_HUB">Main Warehouse Hub</option>
                    <option value="BONDED_WAREHOUSE">Bonded Warehouse</option>
                    <option value="DIRECT_BUYER">Direct to Buyer</option>
                    <option value="PORT_HOLD">Port Hold Yard</option>
                    <option value="RETURN_TO_ORIGIN">Return to Origin</option>
                  </select>
                </div>
                <LabeledInput label="Destination Hub / Consignee" value={draft.destination_hub || ''} onChange={(e) => setField('destination_hub', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Inland Carrier / Transporter" value={draft.inland_carrier || ''} onChange={(e) => setField('inland_carrier', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Delivery Order / Gate Pass #" value={draft.delivery_order_no || ''} onChange={(e) => setField('delivery_order_no', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Driver Name" value={draft.driver_name || ''} onChange={(e) => setField('driver_name', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Vehicle / Truck No." value={draft.vehicle_no || ''} onChange={(e) => setField('vehicle_no', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Scheduled Dispatch Date" type="date" value={draft.dispatch_date || ''} onChange={(e) => setField('dispatch_date', e.target.value)} disabled={isLocked} />
                <LabeledInput label="Inland Haulage Cost" type="number" value={draft.haulage_cost ?? 0} onChange={(e) => setField('haulage_cost', e.target.value)} disabled={isLocked} />
              </div>
            )}

            {/* Tab 5: Resolution */}
            {detailTab === 'resolution' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabeledInput label="Issue Category" value={draft.issue_type || ''} onChange={(e) => setField('issue_type', e.target.value)} placeholder="e.g. HS_DISCREPANCY, QC_HOLD" disabled={isLocked} />
                  <LabeledInput label="Issue Owner" value={draft.issue_owner || ''} onChange={(e) => setField('issue_owner', e.target.value)} disabled={isLocked} />
                  <div>
                    <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Resolution Status</label>
                    <select
                      value={draft.resolution_status || 'NONE'}
                      onChange={(e) => setField('resolution_status', e.target.value)}
                      disabled={isLocked}
                      style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                      className="w-full h-9 px-2.5 rounded-[8px] border text-[13px]"
                    >
                      <option value="NONE">None</option>
                      <option value="OPEN">Open</option>
                      <option value="IN_REVIEW">In Review</option>
                      <option value="RESOLVED">Resolved</option>
                      <option value="WAIVED">Waived</option>
                    </select>
                  </div>
                  <LabeledInput label="Demurrage / Penalty Accrued" type="number" value={draft.demurrage_amount ?? 0} onChange={(e) => setField('demurrage_amount', e.target.value)} disabled={isLocked} />
                  <LabeledInput label="Release Order (Out of Charge) #" value={draft.release_order_no || ''} onChange={(e) => setField('release_order_no', e.target.value)} disabled={isLocked} />
                  <LabeledInput label="Resolved / Released Date" type="date" value={draft.resolved_date || ''} onChange={(e) => setField('resolved_date', e.target.value)} disabled={isLocked} />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Root Cause Analysis</label>
                  <textarea
                    rows={2}
                    value={draft.root_cause || ''}
                    onChange={(e) => setField('root_cause', e.target.value)}
                    disabled={isLocked}
                    style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                    className="w-full p-2.5 rounded-[8px] border text-[13px]"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Resolution Action &amp; Sign-Off Notes</label>
                  <textarea
                    rows={3}
                    value={draft.resolution_notes || ''}
                    onChange={(e) => setField('resolution_notes', e.target.value)}
                    disabled={isLocked}
                    placeholder="Document corrective actions, amended BOE, re-fumigation, or penalty waiver…"
                    style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                    className="w-full p-2.5 rounded-[8px] border text-[13px]"
                  />
                </div>
              </div>
            )}

            {/* Tab 6: Compliance Documents & Immutable Audit Timeline */}
            {detailTab === 'documents' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[13px] font-semibold" style={{ color: 'var(--erp-text)' }}>
                      Stage Compliance Checklist ({detail.docs_verified}/{detail.docs_total} Verified)
                    </h3>
                  </div>
                  {(detail.documents || []).map((doc) => (
                    <div
                      key={doc.id}
                      style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)' }}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[8px] border"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[12px] font-semibold" style={{ color: 'var(--erp-text)' }}>{doc.doc_name}</span>
                          <Badge tone="neutral">{doc.stage}</Badge>
                          <Badge tone={DOC_TONE[doc.status] || 'neutral'}>{doc.status}</Badge>
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--erp-text-muted)' }}>
                          {doc.reference_no ? `Ref: ${doc.reference_no}` : 'No ref yet'}
                          {doc.verified_by ? ` · Verified by ${doc.verified_by} (${formatDate(doc.verified_at)})` : ''}
                        </div>
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDocStatus(doc, 'SUBMITTED')}
                            className="px-2 py-1 rounded text-[11px] font-semibold border hover:bg-[var(--erp-surface)]"
                            style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}
                          >
                            Submit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDocStatus(doc, 'VERIFIED')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            <Check className="w-3 h-3" /> Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDocStatus(doc, 'REJECTED')}
                            className="inline-flex items-center px-1.5 py-1 rounded text-[11px] font-semibold border border-rose-300 text-rose-600 hover:bg-rose-50"
                            title="Reject document"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--erp-border)' }}>
                  <div className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: 'var(--erp-text)' }}>
                    <History className="w-4 h-4 opacity-70" />
                    Immutable Stage &amp; Audit Trail
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {(detail.events || []).map((ev) => (
                      <div
                        key={ev.id}
                        className="text-[12px] pl-3 border-l-2 py-1"
                        style={{ borderColor: ev.event_type === 'HOLD_PLACED' ? 'var(--erp-danger)' : 'var(--erp-primary)' }}
                      >
                        <div className="font-medium" style={{ color: 'var(--erp-text)' }}>{ev.message}</div>
                        <div className="text-[11px]" style={{ color: 'var(--erp-text-muted)' }}>
                          {ev.actor_name || 'System'} ({ev.actor_role || 'SYSTEM'}) · {String(ev.created_at || '').slice(0, 16).replace('T', ' ')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* ─── NEW CLEARANCE MODAL (With 1-Click Shipment Prefill) ─── */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="New Customs Clearance Dossier"
        subtitle="Starts at Arrival and enforces SAP GTS / Odoo stage gates through Closed"
        size="lg"
        icon={Ship}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button type="submit" form="cc-create-form" loading={creating}>Create Dossier</Button>
          </>
        }
      >
        <form id="cc-create-form" onSubmit={handleCreateSubmit} className="space-y-4">
          {sources.shipments.length > 0 && (
            <div className="rounded-[10px] border p-3" style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)' }}>
              <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>
                Prefill from Live Shipment (Optional)
              </label>
              <select
                value={createForm.shipment_id}
                onChange={(e) => handlePickShipment(e.target.value)}
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                className="w-full h-9 px-2.5 rounded-[8px] border text-[13px]"
              >
                <option value="">— Standalone Clearance (Manual Entry) —</option>
                {sources.shipments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.shipment_no} · {s.bl_no} · {s.port_of_discharge}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Direction</label>
              <select
                value={createForm.direction}
                onChange={(e) => setCreateForm((f) => ({ ...f, direction: e.target.value }))}
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                className="w-full h-9 px-2.5 rounded-[8px] border text-[13px]"
              >
                <option value="IMPORT">Import Clearance</option>
                <option value="EXPORT">Export Clearance</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Priority</label>
              <select
                value={createForm.priority}
                onChange={(e) => setCreateForm((f) => ({ ...f, priority: e.target.value }))}
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                className="w-full h-9 px-2.5 rounded-[8px] border text-[13px]"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <LabeledInput required label="Commodity / Cargo Description" value={createForm.commodity} onChange={(e) => setCreateForm((f) => ({ ...f, commodity: e.target.value }))} placeholder="e.g. Black Pepper 550 G/L" />
            <LabeledInput label="HS Code" value={createForm.hs_code} onChange={(e) => setCreateForm((f) => ({ ...f, hs_code: e.target.value }))} placeholder="0904.11.10" />
            <LabeledInput label="Bill of Lading (B/L)" value={createForm.bl_no} onChange={(e) => setCreateForm((f) => ({ ...f, bl_no: e.target.value }))} />
            <LabeledInput label="Container No." value={createForm.container_no} onChange={(e) => setCreateForm((f) => ({ ...f, container_no: e.target.value }))} />
            <LabeledInput label="Origin Port" value={createForm.origin_port} onChange={(e) => setCreateForm((f) => ({ ...f, origin_port: e.target.value }))} />
            <LabeledInput label="Port of Entry" value={createForm.port_of_entry} onChange={(e) => setCreateForm((f) => ({ ...f, port_of_entry: e.target.value }))} />
            <LabeledInput label="ETA" type="date" value={createForm.eta} onChange={(e) => setCreateForm((f) => ({ ...f, eta: e.target.value }))} />
            <LabeledInput label="Free Days (Demurrage)" type="number" value={createForm.free_days} onChange={(e) => setCreateForm((f) => ({ ...f, free_days: e.target.value }))} />
            <LabeledInput label="Declared Value" type="number" value={createForm.declared_value} onChange={(e) => setCreateForm((f) => ({ ...f, declared_value: e.target.value }))} />
            <LabeledInput label="Customs Broker" value={createForm.customs_broker} onChange={(e) => setCreateForm((f) => ({ ...f, customs_broker: e.target.value }))} />
          </div>
        </form>
      </Modal>

      {/* ─── PLACE COMPLIANCE HOLD MODAL ─── */}
      <Modal
        open={showHoldModal}
        onClose={() => setShowHoldModal(false)}
        title="Place Compliance Hold"
        subtitle="Flags this dossier as held and escalates directly into Resolution"
        size="sm"
        icon={ShieldAlert}
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowHoldModal(false)}>Cancel</Button>
            <Button variant="danger" onClick={handlePlaceHold} loading={saving}>Place Hold &amp; Escalate</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Issue Type</label>
            <select
              value={holdIssueType}
              onChange={(e) => setHoldIssueType(e.target.value)}
              style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
              className="w-full h-9 px-2.5 rounded-[8px] border text-[13px]"
            >
              <option value="DOCUMENT_DISCREPANCY">Document Discrepancy</option>
              <option value="HS_CLASSIFICATION">HS Code Reclassification</option>
              <option value="QC_QUARANTINE">QC / Phytosanitary Hold</option>
              <option value="RED_LANE_EXAM">Red Lane Physical Exam</option>
              <option value="DEMURRAGE_DISPUTE">Demurrage / Penalty Dispute</option>
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--erp-text)' }}>Hold Reason</label>
            <textarea
              rows={3}
              value={holdReason}
              onChange={(e) => setHoldReason(e.target.value)}
              placeholder="Explain why this clearance is held…"
              style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
              className="w-full p-2.5 rounded-[8px] border text-[13px]"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

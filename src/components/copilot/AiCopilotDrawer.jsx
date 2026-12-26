import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  X,
  Send,
  Copy,
  Check,
  RotateCcw,
  ArrowUpRight,
  Database,
  TrendingUp,
  AlertTriangle,
  Inbox,
  Search,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useBusinessConfig } from '../../context/BusinessConfigContext';
import { useCurrency } from '../../context/CurrencyContext';

const QUICK_PROMPTS = [
  { id: 'brief', label: 'Executive Brief', prompt: 'Give me a live executive brief of revenue, spend, and orders.', icon: TrendingUp },
  { id: 'aging', label: 'Overdue AR', prompt: 'Check buyer receivables and overdue aging risk.', icon: AlertTriangle },
  { id: 'inbox', label: 'Pending Approvals', prompt: 'What approvals or customs items need attention right now?', icon: Inbox },
  { id: 'setup', label: 'Setup Status', prompt: 'Is our ERP fully configured and ready?', icon: CheckCircle2 },
];

export default function AiCopilotDrawer({ isOpen, onClose, onNavigate, onOpenInbox }) {
  const { user } = useAuth();
  const { branding } = useBusinessConfig();
  const { displayCurrency, formatInDisplay } = useCurrency();
  const companyLabel = branding?.company_short_name || branding?.company_name || 'ERP';

  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const endRef = useRef(null);

  const welcomeMessage = () => ({
    id: 'welcome',
    role: 'assistant',
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    title: `${companyLabel} Live AI Copilot`,
    text: `Hi ${user?.name || 'there'} — every answer I give is pulled directly from live DuckDB APIs with zero hardcoded figures. Ask about revenue, overdue AR, pending approvals, setup readiness, or type any buyer/order/SKU name to search.`,
    sources: [],
    metrics: [],
    items: [],
    cta: null,
  });

  const [messages, setMessages] = useState(() => [welcomeMessage()]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, thinking]);

  if (!isOpen) return null;

  const copyMsg = async (m) => {
    const body = [m.title, m.text, ...(m.items || []).map((i) => `• ${i.label}: ${i.detail}`)].filter(Boolean).join('\n');
    try {
      await navigator.clipboard.writeText(body);
      setCopiedId(m.id);
      setTimeout(() => setCopiedId(null), 1300);
    } catch {
      // ignore
    }
  };

  const runLiveIntent = async (queryText) => {
    const q = queryText.trim().toLowerCase();
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (q.includes('brief') || q.includes('revenue') || q.includes('sales') || q.includes('spend') || q.includes('summary') || q.includes('profit') || q.includes('kpi')) {
      const [sumRes, insRes] = await Promise.allSettled([
        api.getDashboardSummary(),
        api.getDashboardBusinessInsights(),
      ]);
      const sum = sumRes.status === 'fulfilled' ? sumRes.value : null;
      const ins = insRes.status === 'fulfilled' ? insRes.value : null;
      const baseCurr = sum?.currency || ins?.currency || 'USD';
      const billed = Number(sum?.salesInvoice?.totalBase || 0);
      const out = Number(sum?.salesInvoice?.outstandingBase || 0);
      const spend = Number(ins?.totals?.spend || 0);
      const netSpread = Number(ins?.totals?.net_margin || billed - spend);
      const topBuyer = ins?.top_buyers?.[0];
      const topSupplier = ins?.top_suppliers?.[0];
      return {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        time: nowTime,
        title: `Live Executive Brief (${displayCurrency})`,
        text: `Here is your live snapshot across ${sum?.salesOrders?.total ?? 0} sales orders and ${sum?.purchaseOrders?.total ?? 0} purchase orders.`,
        sources: ['GET /dashboard/executive-summary', 'GET /dashboard/business-insights'],
        metrics: [
          { label: 'Invoiced Revenue', value: formatInDisplay(billed, baseCurr) },
          { label: 'Outstanding AR', value: formatInDisplay(out, baseCurr) },
          { label: 'PO Commitments', value: formatInDisplay(spend, ins?.currency || baseCurr) },
          { label: 'Net Spread', value: formatInDisplay(netSpread, ins?.currency || baseCurr) },
        ],
        items: [
          topBuyer ? { label: 'Top Buyer', detail: `${topBuyer.name} (${topBuyer.share_pct}% share · ${formatInDisplay(topBuyer.billed, ins?.currency || baseCurr)})` } : null,
          topSupplier ? { label: 'Top Supplier', detail: `${topSupplier.name} (${topSupplier.share_pct}% share · ${formatInDisplay(topSupplier.spend, ins?.currency || baseCurr)})` } : null,
        ].filter(Boolean),
        cta: { label: 'Open Executive Dashboard', action: () => { onNavigate?.('main'); onClose(); } },
      };
    }

    if (q.includes('aging') || q.includes('overdue') || q.includes('receivable') || q.includes('due') || q.includes('ar')) {
      const ag = await api.getBuyerAgingReport();
      const baseCurr = ag?.currency || 'USD';
      const s = ag?.summary || {};
      const rows = Array.isArray(ag?.breakdown) ? ag.breakdown : [];
      return {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        time: nowTime,
        title: `Live Receivables & AR Aging (${displayCurrency})`,
        text: rows.length
          ? `${rows.length} customer account(s) currently carry an open balance of ${formatInDisplay(s.grandTotal || 0, baseCurr)}.`
          : 'All commercial invoices are settled — zero open receivables right now.',
        sources: ['GET /finance/buyer-aging'],
        metrics: [
          { label: '0–30 Days', value: formatInDisplay(s.totalCurrent || 0, baseCurr) },
          { label: '31–60 Days', value: formatInDisplay(s.total30Days || 0, baseCurr) },
          { label: '61–90+ Days', value: formatInDisplay((s.total60Days || 0) + (s.total90Plus || 0), baseCurr) },
          { label: 'Total Open', value: formatInDisplay(s.grandTotal || 0, baseCurr) },
        ],
        items: rows.slice(0, 5).map((r) => ({
          label: r.customer,
          detail: `${formatInDisplay(r.total || 0, r.currency || baseCurr)} open`,
        })),
        cta: { label: 'Open Buyer Aging Report', action: () => { onNavigate?.('finance', 'buyer_aging'); onClose(); } },
      };
    }

    if (q.includes('approval') || q.includes('pending') || q.includes('attention') || q.includes('inbox') || q.includes('customs') || q.includes('leave')) {
      const inb = await api.getApprovalInbox();
      const items = Array.isArray(inb?.items) ? inb.items : [];
      const c = inb?.counts || {};
      return {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        time: nowTime,
        title: 'Live Approval & Alerts Queue',
        text: items.length
          ? `There are ${items.length} live item(s) waiting for your review.`
          : 'Your approval inbox is completely clear — zero pending SOs, POs, leaves, or customs items.',
        sources: ['GET /workspace-ux/approval-inbox'],
        metrics: [
          { label: 'SO Pending', value: String(c.sales_order || 0) },
          { label: 'PO Pending', value: String(c.purchase_order || 0) },
          { label: 'Leave Requests', value: String(c.leave_request || 0) },
          { label: 'Customs Queue', value: String(c.container || 0) },
        ],
        items: items.slice(0, 5).map((it) => ({
          label: it.title,
          detail: `${it.subtitle} · ${it.status}`,
        })),
        cta: onOpenInbox
          ? { label: 'Open Approval Inbox', action: () => { onClose(); onOpenInbox(); } }
          : null,
      };
    }

    if (q.includes('setup') || q.includes('ready') || q.includes('onboard') || q.includes('config')) {
      const st = await api.getOnboardingStatus();
      const steps = Array.isArray(st?.steps) ? st.steps : [];
      return {
        id: `ai-${Date.now()}`,
        role: 'assistant',
        time: nowTime,
        title: 'ERP Setup Readiness Audit',
        text: `${st?.completed ?? 0} of ${st?.total ?? 0} setup milestones are live (${st?.percent ?? 0}%).`,
        sources: ['GET /workspace-ux/onboarding-status'],
        metrics: [],
        items: steps.map((s) => ({
          label: `${s.done ? '✓' : '○'} ${s.label}`,
          detail: s.detail || (s.done ? 'Configured' : 'Pending setup'),
        })),
        cta: { label: 'Open Settings Studio', action: () => { onNavigate?.('settings_studio'); onClose(); } },
      };
    }

    // Fallback: real live global search across DuckDB records!
    const hits = await api.globalSearch(queryText.trim());
    return {
      id: `ai-${Date.now()}`,
      role: 'assistant',
      time: nowTime,
      title: `Live Search: "${queryText.trim()}"`,
      text: hits.length
        ? `Found ${hits.length} matching live record(s) across the ERP database.`
        : `No live DuckDB records matched "${queryText.trim()}". Try "Executive Brief", "Overdue AR", "Pending Approvals", or a partner/order name.`,
      sources: ['GET /search'],
      metrics: [],
      items: hits.slice(0, 6).map((h) => ({
        label: h.title || h.code || h.name || h.id,
        detail: `${h.type || h.module || 'Record'}${h.subtitle ? ` · ${h.subtitle}` : ''}`,
      })),
      cta: hits.length ? { label: 'Open Dashboard', action: () => { onNavigate?.('main'); onClose(); } } : null,
    };
  };

  const submitQuery = async (text) => {
    const clean = String(text || '').trim();
    if (!clean || thinking) return;
    setInput('');
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: clean, time: nowTime }]);
    setThinking(true);
    try {
      const reply = await runLiveIntent(clean);
      setMessages((prev) => [...prev, reply]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          time: nowTime,
          title: 'Could not reach live ERP API',
          text: 'Make sure the backend server is running and your role has permission for that query.',
          sources: [],
          metrics: [],
          items: [],
          cta: null,
        },
      ]);
    } finally {
      setThinking(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] bg-slate-950/45 backdrop-blur-[5px] flex justify-end no-print erp-backdrop-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${companyLabel} AI Copilot`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--erp-surface) 97%, transparent)',
          borderColor: 'color-mix(in srgb, var(--erp-primary) 30%, var(--erp-border))',
          boxShadow: '-24px 0 64px rgba(2, 6, 23, 0.34)',
        }}
        className="erp-drawer-panel w-full max-w-[460px] h-full border-l backdrop-blur-2xl flex flex-col overflow-hidden"
      >
        {/* Sleek AI Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0f172a 0%, color-mix(in srgb, var(--erp-primary) 82%, #0f172a) 100%)',
          }}
          className="px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 erp-ai-glow">
              <Sparkles className="w-4 h-4 text-amber-300" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-display font-bold truncate">{companyLabel} Copilot</h2>
                <span className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-400/20 text-emerald-200 border border-emerald-300/30">
                  LIVE DATA
                </span>
              </div>
              <p className="text-[11px] text-white/75 truncate flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3 h-3 shrink-0" />
                Grounded in DuckDB · {user?.role || 'USER'} scope
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMessages([welcomeMessage()])}
              title="Reset conversation"
              aria-label="Reset conversation"
              className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Copilot"
              className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 1-Click Live Prompt Chips */}
        <div
          style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
          className="px-4 py-2.5 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
        >
          {QUICK_PROMPTS.map((qp) => {
            const Icon = qp.icon;
            return (
              <button
                key={qp.id}
                type="button"
                disabled={thinking}
                onClick={() => submitQuery(qp.prompt)}
                style={{
                  backgroundColor: 'var(--erp-surface)',
                  borderColor: 'var(--erp-border)',
                  color: 'var(--erp-text)',
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold hover:border-[var(--erp-primary)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Icon className="w-3 h-3" style={{ color: 'var(--erp-primary)' }} />
                <span>{qp.label}</span>
              </button>
            );
          })}
        </div>

        {/* Conversation Feed */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
              {m.role === 'user' ? (
                <div
                  style={{ backgroundColor: 'var(--erp-primary)', color: '#ffffff' }}
                  className="max-w-[85%] rounded-2xl rounded-br-sm px-3.5 py-2.5 text-xs leading-relaxed shadow-sm"
                >
                  {m.text}
                </div>
              ) : (
                <div
                  style={{
                    backgroundColor: 'var(--erp-surface-muted)',
                    borderColor: 'var(--erp-border)',
                  }}
                  className="w-full rounded-2xl rounded-bl-sm border p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--erp-primary)' }} />
                      <span className="text-xs font-bold truncate" style={{ color: 'var(--erp-text)' }}>
                        {m.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyMsg(m)}
                      title="Copy response"
                      aria-label="Copy response"
                      style={{ color: 'var(--erp-text-muted)' }}
                      className="p-1 rounded hover:bg-[var(--erp-surface)] shrink-0"
                    >
                      {copiedId === m.id ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed" style={{ color: 'var(--erp-text)' }}>
                    {m.text}
                  </p>

                  {Array.isArray(m.metrics) && m.metrics.length > 0 && (
                    <div className="grid grid-cols-2 gap-2">
                      {m.metrics.map((mt) => (
                        <div
                          key={mt.label}
                          style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
                          className="rounded-[9px] border px-2.5 py-2"
                        >
                          <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                            {mt.label}
                          </div>
                          <div className="text-[13px] font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--erp-text)' }}>
                            {mt.value}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {Array.isArray(m.items) && m.items.length > 0 && (
                    <div className="space-y-1.5">
                      {m.items.map((it, idx) => (
                        <div
                          key={`${it.label}-${idx}`}
                          style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
                          className="rounded-[8px] border px-2.5 py-2 text-[11px]"
                        >
                          <div className="font-bold" style={{ color: 'var(--erp-text)' }}>{it.label}</div>
                          <div className="mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>{it.detail}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {Array.isArray(m.sources) && m.sources.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <Database className="w-3 h-3 shrink-0" style={{ color: 'var(--erp-text-muted)' }} />
                      {m.sources.map((src) => (
                        <span
                          key={src}
                          style={{ backgroundColor: 'var(--erp-neutral-soft)', color: 'var(--erp-text-muted)' }}
                          className="px-1.5 py-0.5 rounded font-mono text-[9.5px]"
                        >
                          {src}
                        </span>
                      ))}
                    </div>
                  )}

                  {m.cta && (
                    <button
                      type="button"
                      onClick={m.cta.action}
                      style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] text-[11px] font-bold hover:opacity-85 transition-opacity"
                    >
                      <span>{m.cta.label}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
              <span className="text-[9.5px] mt-1 px-1 tabular-nums" style={{ color: 'var(--erp-text-muted)' }}>
                {m.time}
              </span>
            </div>
          ))}

          {thinking && (
            <div
              style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
              className="rounded-2xl border p-3.5 space-y-2"
            >
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--erp-primary-text)' }}>
                <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                <span>Querying live DuckDB APIs…</span>
              </div>
              <div className="h-2.5 w-3/4 rounded-full erp-ai-shimmer" />
              <div className="h-2.5 w-1/2 rounded-full erp-ai-shimmer" />
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuery(input);
          }}
          style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface)' }}
          className="p-3.5 border-t shrink-0"
        >
          <div
            style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)' }}
            className="flex items-center gap-2 rounded-[12px] border px-3 py-2 focus-within:border-[var(--erp-primary)] transition-colors"
          >
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--erp-text-muted)' }} />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about revenue, AR aging, approvals, or search…"
              style={{ color: 'var(--erp-text)' }}
              className="flex-1 bg-transparent text-xs focus:outline-none placeholder:opacity-65"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              aria-label="Send query"
              style={{ backgroundColor: 'var(--erp-primary)', color: '#ffffff' }}
              className="p-1.5 rounded-[8px] disabled:opacity-40 hover:opacity-90 transition-opacity shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center justify-between mt-1.5 px-1 text-[10px]" style={{ color: 'var(--erp-text-muted)' }}>
            <span>Press Enter to ask · Esc to close</span>
            <span>Shortcut: ⌘J</span>
          </div>
        </form>
      </div>
    </div>
  );
}

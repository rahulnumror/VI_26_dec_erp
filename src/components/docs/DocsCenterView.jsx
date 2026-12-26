import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  BookOpen,
  Search,
  Download,
  Printer,
  Copy,
  Check,
  Code2,
  ClipboardList,
  List,
  RefreshCw,
  X,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  ArrowRight,
  Clock,
  Shield,
  ShoppingCart,
  DollarSign,
  Warehouse,
  Truck,
  Users,
  UserCheck,
  Briefcase,
  Cpu,
  ThumbsUp,
  ThumbsDown,
  Sparkles,
  ExternalLink,
  Info,
  AlertTriangle,
  Lightbulb,
  AlertCircle,
  GitBranch,
  Layers,
  FileText,
  Home,
} from 'lucide-react';
import api from '../../services/api';
import { useBusinessConfig } from '../../context/BusinessConfigContext';
import EnhancementPlansPanel from './EnhancementPlansPanel';

/* ────────────────────── Helpers ────────────────────── */

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function readMinutes(wordCount) {
  const n = Math.max(1, Math.round((Number(wordCount) || 200) / 220));
  return `${n} min read`;
}

function highlightMatch(text, query) {
  if (!query || !text) return text;
  const q = query.trim();
  if (!q) return text;
  const idx = text.toLowerCase().indexOf(q.toLowerCase());
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="bg-amber-200/80 text-slate-900 rounded px-0.5">{text.slice(idx, idx + q.length)}</mark>
      {text.slice(idx + q.length)}
    </>
  );
}

/* ────────────────────── Role Guides & Workflows ────────────────────── */

const ROLE_GUIDES = [
  {
    id: 'admin',
    title: 'Executive & Admin',
    desc: 'Branding, module flags, RBAC roles, multi-currency FX & PDF templates.',
    icon: Shield,
    color: '#7c3aed',
    bg: 'bg-violet-50',
    docPath: 'sops/ADMIN_AND_SETTINGS_STUDIO_SOP.md',
    moduleTab: 'settings_studio',
    moduleLabel: 'Settings Studio',
  },
  {
    id: 'sales',
    title: 'Sales & Export',
    desc: 'Proforma Invoices, Sales Orders, buyer quotes, contracts & shipments.',
    icon: Briefcase,
    color: '#0284c7',
    bg: 'bg-sky-50',
    docPath: 'sops/SALES_TEAM_SOP.md',
    moduleTab: 'finance',
    moduleLabel: 'Finance & SO',
  },
  {
    id: 'purchase',
    title: 'Procurement',
    desc: 'Supplier PIs, Purchase Orders, production plans & GRN intake.',
    icon: ShoppingCart,
    color: '#059669',
    bg: 'bg-emerald-50',
    docPath: 'sops/PURCHASE_TEAM_SOP.md',
    moduleTab: 'procurement',
    moduleLabel: 'Procurement',
  },
  {
    id: 'finance',
    title: 'Finance & Accounts',
    desc: 'Invoices, GL, debit/credit notes, buyer aging, vouchers & bank files.',
    icon: DollarSign,
    color: '#d97706',
    bg: 'bg-amber-50',
    docPath: 'sops/FINANCE_AND_ACCOUNTS_SOP.md',
    moduleTab: 'accounts',
    moduleLabel: 'Accounts',
  },
  {
    id: 'warehouse',
    title: 'Warehouse & QC',
    desc: 'Stock ledgers, batch grading, damage logs & lab quality inspections.',
    icon: Warehouse,
    color: '#0891b2',
    bg: 'bg-cyan-50',
    docPath: 'sops/WAREHOUSE_AND_QC_SOP.md',
    moduleTab: 'inventory',
    moduleLabel: 'Inventory',
  },
  {
    id: 'ops',
    title: 'Operations & Fleet',
    desc: 'Container packing, loading slips, AWB/BL documents & driver logs.',
    icon: Truck,
    color: '#4f46e5',
    bg: 'bg-indigo-50',
    docPath: 'sops/OPERATIONS_AND_DRIVER_SOP.md',
    moduleTab: 'operations',
    moduleLabel: 'Operations',
  },
  {
    id: 'hr',
    title: 'HR & Payroll',
    desc: 'Recruitment, employee files, leave quotas, timesheets & salary runs.',
    icon: Users,
    color: '#db2777',
    bg: 'bg-pink-50',
    docPath: 'sops/HR_AND_ADMIN_SOP.md',
    moduleTab: 'hr_dashboard',
    moduleLabel: 'HR Center',
  },
  {
    id: 'ess',
    title: 'Employee Portal',
    desc: 'Self-service attendance, leave requests, tasks & payslip PDFs.',
    icon: UserCheck,
    color: '#0d9488',
    bg: 'bg-teal-50',
    docPath: 'sops/EMPLOYEE_SELF_SERVICE_SOP.md',
    moduleTab: 'employee_portal',
    moduleLabel: 'My Portal',
  },
  {
    id: 'dev',
    title: 'Developers & IT',
    desc: 'Architecture, DuckDB → PostgreSQL migration, REST APIs & security.',
    icon: Cpu,
    color: '#334155',
    bg: 'bg-slate-100',
    docPath: 'technical/00_ARCHITECTURE_OVERVIEW.md',
    moduleTab: 'masters',
    moduleLabel: 'System Masters',
  },
];

const WORKFLOW_CHAINS = [
  {
    id: 'o2c',
    label: 'Order-to-Cash (O2C)',
    subtitle: 'Export & commercial revenue lifecycle',
    steps: ['Proforma Invoice', 'Sales Order', 'Loading & BL', 'Tax Invoice', 'Payment Receipt', 'Buyer Aging'],
    docPath: 'technical/03_TRADE_PROCUREMENT_AND_OPERATIONS.md',
    badgeColor: '#0284c7',
  },
  {
    id: 'p2p',
    label: 'Procure-to-Pay (P2P)',
    subtitle: 'Sourcing through inventory & settlement',
    steps: ['Supplier PI', 'Purchase Order', 'Production Plan', 'GRN Stock-In', 'Payable Entry', 'Voucher PDF'],
    docPath: 'sops/PURCHASE_TEAM_SOP.md',
    badgeColor: '#059669',
  },
  {
    id: 'h2r',
    label: 'Hire-to-Retire (H2R)',
    subtitle: 'Workforce lifecycle & statutory payroll',
    steps: ['Job Requisition', 'Onboarding', 'Attendance & Leave', 'Timesheets', 'Payroll Run', 'Payslip PDF'],
    docPath: 'technical/06_HR_PAYROLL_ASSETS_AND_WORKSPACE.md',
    badgeColor: '#db2777',
  },
];

/* ────────────────────── Rich Safe Markdown Renderer ────────────────────── */

function renderInline(text, keyPrefix = 'i') {
  if (!text) return null;
  const parts = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIdx = 0;
  let match;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) parts.push(text.slice(lastIdx, match.index));
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={`${keyPrefix}-${idx++}`} className="font-bold text-slate-900">{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-${idx++}`}
          className="px-1.5 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 text-slate-800 border border-slate-200/80"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={`${keyPrefix}-${idx++}`} className="italic">{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[')) {
      const m = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (m) {
        const [, label, href] = m;
        const safeHref = /^(https?:\/\/|mailto:|#)/i.test(href) ? href : '#';
        parts.push(
          <a
            key={`${keyPrefix}-${idx++}`}
            href={safeHref}
            target={safeHref.startsWith('http') ? '_blank' : undefined}
            rel={safeHref.startsWith('http') ? 'noreferrer' : undefined}
            className="underline decoration-dotted underline-offset-2 font-semibold"
            style={{ color: 'var(--erp-primary)' }}
          >
            {label}
          </a>
        );
      } else {
        parts.push(token);
      }
    }
    lastIdx = match.index + token.length;
  }
  if (lastIdx < text.length) parts.push(text.slice(lastIdx));
  return parts;
}

function CodeBlock({ lang, code }) {
  const [copied, setCopied] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const isMermaid = String(lang || '').toLowerCase() === 'mermaid';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (isMermaid && !showRaw) {
    const edges = code
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.includes('-->') || l.includes('->'));
    return (
      <div className="my-5 rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-sky-50/40 p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center space-x-2 text-[11px] font-bold uppercase tracking-wider text-slate-600">
            <GitBranch className="w-3.5 h-3.5" style={{ color: 'var(--erp-primary)' }} />
            <span>Architecture Flow Diagram</span>
          </div>
          <button
            type="button"
            onClick={() => setShowRaw(true)}
            className="text-[10px] font-bold text-slate-500 hover:text-slate-800 underline"
          >
            View source
          </button>
        </div>
        <div className="space-y-2">
          {edges.length > 0 ? (
            edges.map((edge, i) => {
              const cleaned = edge.replace(/\[|\]|"/g, '');
              const parts = cleaned.split(/--+>/).map((s) => s.trim());
              return (
                <div key={i} className="flex flex-wrap items-center gap-2 text-xs">
                  {parts.map((node, ni) => (
                    <React.Fragment key={ni}>
                      <span className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 shadow-2xs font-semibold text-slate-800">
                        {node}
                      </span>
                      {ni < parts.length - 1 && (
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--erp-primary)' }} />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              );
            })
          ) : (
            <pre className="text-[11px] font-mono text-slate-700 overflow-x-auto">{code}</pre>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="my-4 rounded-xl border border-slate-700/60 bg-slate-900 text-slate-100 overflow-hidden shadow-xs">
      <div className="flex items-center justify-between px-3.5 py-1.5 bg-slate-800/90 border-b border-slate-700/60 text-[10px] font-mono uppercase text-slate-300">
        <span>{lang || 'text'}</span>
        <div className="flex items-center space-x-3">
          {isMermaid && (
            <button type="button" onClick={() => setShowRaw(false)} className="hover:text-white underline">
              Diagram
            </button>
          )}
          <button type="button" onClick={handleCopy} className="inline-flex items-center space-x-1 hover:text-white transition">
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>
      <pre className="p-3.5 text-[11.5px] leading-relaxed overflow-x-auto font-mono">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function Callout({ kind, text }) {
  const styles = {
    NOTE: { bg: 'bg-sky-50/90', border: 'border-sky-200', bar: 'border-l-sky-500', text: 'text-sky-900', icon: Info, label: 'Note' },
    TIP: { bg: 'bg-emerald-50/90', border: 'border-emerald-200', bar: 'border-l-emerald-500', text: 'text-emerald-900', icon: Lightbulb, label: 'Tip' },
    IMPORTANT: { bg: 'bg-violet-50/90', border: 'border-violet-200', bar: 'border-l-violet-500', text: 'text-violet-900', icon: Sparkles, label: 'Important' },
    WARNING: { bg: 'bg-amber-50/90', border: 'border-amber-200', bar: 'border-l-amber-500', text: 'text-amber-900', icon: AlertTriangle, label: 'Warning' },
    CAUTION: { bg: 'bg-rose-50/90', border: 'border-rose-200', bar: 'border-l-rose-500', text: 'text-rose-900', icon: AlertCircle, label: 'Caution' },
  };
  const cfg = styles[kind] || styles.NOTE;
  const Icon = cfg.icon;
  return (
    <div className={`my-4 p-3.5 rounded-r-xl border ${cfg.border} border-l-4 ${cfg.bar} ${cfg.bg} ${cfg.text} text-xs flex items-start space-x-2.5`}>
      <Icon className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="space-y-0.5">
        {kind && <div className="font-black uppercase text-[10px] tracking-wider">{cfg.label}</div>}
        <div className="leading-relaxed">{renderInline(text)}</div>
      </div>
    </div>
  );
}

function MarkdownView({ markdown }) {
  const blocks = useMemo(() => {
    const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      if (line.trim().startsWith('```')) {
        const lang = line.trim().slice(3).trim();
        const codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i++;
        }
        i++;
        out.push({ type: 'code', lang, code: codeLines.join('\n') });
        continue;
      }

      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
        out.push({ type: 'hr' });
        i++;
        continue;
      }

      const hm = line.match(/^(#{1,4})\s+(.*)$/);
      if (hm) {
        out.push({ type: 'heading', level: hm[1].length, text: hm[2].trim(), id: slugify(hm[2]) });
        i++;
        continue;
      }

      if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/.test(lines[i + 1])) {
        const parseRow = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
        const headers = parseRow(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
          rows.push(parseRow(lines[i]));
          i++;
        }
        out.push({ type: 'table', headers, rows });
        continue;
      }

      if (line.trim().startsWith('>')) {
        const qLines = [];
        while (i < lines.length && lines[i].trim().startsWith('>')) {
          qLines.push(lines[i].trim().replace(/^>\s?/, ''));
          i++;
        }
        const joined = qLines.join(' ');
        const am = joined.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
        if (am) {
          out.push({ type: 'callout', kind: am[1].toUpperCase(), text: am[2] });
        } else {
          out.push({ type: 'callout', kind: null, text: joined });
        }
        continue;
      }

      if (/^\s*[-*]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
          i++;
        }
        out.push({ type: 'ul', items });
        continue;
      }

      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
          i++;
        }
        out.push({ type: 'ol', items });
        continue;
      }

      if (!line.trim()) {
        i++;
        continue;
      }

      const pLines = [line.trim()];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith('#') &&
        !lines[i].trim().startsWith('```') &&
        !lines[i].trim().startsWith('>') &&
        !/^\s*[-*]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !/^\s*([-*_])\1{2,}\s*$/.test(lines[i])
      ) {
        pLines.push(lines[i].trim());
        i++;
      }
      out.push({ type: 'p', text: pLines.join(' ') });
    }
    return out;
  }, [markdown]);

  return (
    <div className="space-y-3 text-[13.5px] leading-[1.7] max-w-[78ch]" style={{ color: 'var(--erp-text)' }}>
      {blocks.map((b, idx) => {
        if (b.type === 'code') return <CodeBlock key={idx} lang={b.lang} code={b.code} />;
        if (b.type === 'hr') return <hr key={idx} className="my-6" style={{ borderColor: 'var(--erp-border)' }} />;
        if (b.type === 'callout') return <Callout key={idx} kind={b.kind} text={b.text} />;
        if (b.type === 'heading') {
          const Tag = `h${Math.min(b.level, 4)}`;
          const cls =
            b.level === 1
              ? 'text-2xl sm:text-3xl font-black tracking-tight pb-3 border-b mb-4'
              : b.level === 2
              ? 'text-lg font-extrabold tracking-tight pt-6 pb-1.5 border-b group flex items-center gap-2'
              : b.level === 3
              ? 'text-sm font-extrabold pt-4 tracking-tight text-slate-900'
              : 'text-xs font-bold pt-2 uppercase tracking-wider text-slate-600';
          return (
            <Tag
              key={idx}
              id={b.id}
              data-doc-heading={b.level === 2 || b.level === 3 ? b.id : undefined}
              className={`${cls} scroll-mt-24`}
              style={b.level <= 2 ? { borderColor: 'var(--erp-border)' } : undefined}
            >
              <span>{renderInline(b.text, `h-${idx}`)}</span>
              {b.level === 2 && (
                <a
                  href={`#${b.id}`}
                  className="opacity-0 group-hover:opacity-60 text-slate-400 font-normal text-sm transition"
                  aria-label="Section link"
                >
                  #
                </a>
              )}
            </Tag>
          );
        }
        if (b.type === 'table') {
          return (
            <div key={idx} className="my-4 overflow-x-auto rounded-xl border shadow-2xs" style={{ borderColor: 'var(--erp-border)' }}>
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100/90 text-slate-700 font-bold uppercase text-[10px] tracking-wider">
                    {b.headers.map((h, hi) => (
                      <th key={hi} className="px-3.5 py-2.5 border-b border-slate-200 whitespace-nowrap">
                        {renderInline(h, `th-${idx}-${hi}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {b.rows.map((row, ri) => (
                    <tr key={ri} className="hover:bg-sky-50/40 transition-colors">
                      {row.map((cell, ci) => (
                        <td key={ci} className="px-3.5 py-2.5 align-top leading-relaxed">
                          {renderInline(cell, `td-${idx}-${ri}-${ci}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (b.type === 'ul') {
          return (
            <ul key={idx} className="list-disc pl-5 space-y-1.5">
              {b.items.map((item, li) => {
                const chk = item.match(/^\[([ xX])\]\s+(.*)$/);
                if (chk) {
                  const checked = chk[1].toLowerCase() === 'x';
                  return (
                    <li key={li} className="list-none -ml-5 flex items-start space-x-2">
                      <input type="checkbox" readOnly checked={checked} className="mt-1.5 accent-emerald-600 rounded" />
                      <span className={checked ? 'line-through opacity-70' : ''}>
                        {renderInline(chk[2], `chk-${idx}-${li}`)}
                      </span>
                    </li>
                  );
                }
                return <li key={li}>{renderInline(item, `ul-${idx}-${li}`)}</li>;
              })}
            </ul>
          );
        }
        if (b.type === 'ol') {
          return (
            <ol key={idx} className="space-y-2.5 my-3">
              {b.items.map((item, li) => (
                <li key={li} className="flex items-start space-x-3">
                  <span
                    className="w-6 h-6 rounded-full text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 shadow-2xs"
                    style={{ backgroundColor: 'var(--erp-primary)' }}
                  >
                    {li + 1}
                  </span>
                  <div className="flex-1 pt-0.5">{renderInline(item, `ol-${idx}-${li}`)}</div>
                </li>
              ))}
            </ol>
          );
        }
        return <p key={idx}>{renderInline(b.text, `p-${idx}`)}</p>;
      })}
    </div>
  );
}

/* ────────────────────── Main Documentation Portal ────────────────────── */

export default function DocsCenterView({ onNavigate }) {
  const { branding } = useBusinessConfig();
  const [sections, setSections] = useState([]);
  const [docs, setDocs] = useState([]);
  const [selectedPath, setSelectedPath] = useState(null); // null => Home Portal Hub
  const [centerTab, setCenterTab] = useState('docs'); // 'docs' | 'enhancements'
  const [activeDoc, setActiveDoc] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState({ master: true, sops: true, technical: true });
  const [activeHeadingId, setActiveHeadingId] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);
  const [feedbackMap, setFeedbackMap] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('erp_docs_feedback_v1') || '{}');
    } catch {
      return {};
    }
  });

  // Global Cmd+K Search Palette
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [activeHitIdx, setActiveHitIdx] = useState(0);
  const searchInputRef = useRef(null);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const data = await api.getDocsList();
      setSections(Array.isArray(data?.sections) ? data.sections : []);
      setDocs(Array.isArray(data?.documents) ? data.documents : []);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  // Load selected article
  useEffect(() => {
    if (!selectedPath) {
      setActiveDoc(null);
      return;
    }
    let mounted = true;
    setLoadingDoc(true);
    api.getDocContent(selectedPath).then((doc) => {
      if (mounted) {
        setActiveDoc(doc);
        setLoadingDoc(false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
    return () => { mounted = false; };
  }, [selectedPath]);

  // Keyboard shortcut Cmd+K / Ctrl+K
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  // Debounced live full-text search
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const hits = await api.searchDocs(q);
      setSearchResults(Array.isArray(hits) ? hits : []);
      setActiveHitIdx(0);
      setSearching(false);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Table of Contents + Scroll-Spy
  const toc = useMemo(() => {
    if (!activeDoc?.content) return [];
    const items = [];
    let inCode = false;
    for (const line of activeDoc.content.split('\n')) {
      if (line.trim().startsWith('```')) {
        inCode = !inCode;
        continue;
      }
      if (inCode) continue;
      const m = line.match(/^(#{2,3})\s+(.*)$/);
      if (m) items.push({ level: m[1].length, text: m[2].trim(), id: slugify(m[2]) });
    }
    return items;
  }, [activeDoc]);

  useEffect(() => {
    if (!toc.length) return;
    const onScroll = () => {
      let current = toc[0].id;
      for (const item of toc) {
        const el = document.getElementById(item.id);
        if (el && el.getBoundingClientRect().top <= 140) {
          current = item.id;
        }
      }
      setActiveHeadingId(current);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [toc]);

  // Prev / Next doc navigation
  const { prevDoc, nextDoc } = useMemo(() => {
    const idx = docs.findIndex((d) => d.path === selectedPath);
    if (idx < 0) return { prevDoc: null, nextDoc: null };
    return {
      prevDoc: idx > 0 ? docs[idx - 1] : null,
      nextDoc: idx < docs.length - 1 ? docs[idx + 1] : null,
    };
  }, [docs, selectedPath]);

  const totalWords = useMemo(
    () => docs.reduce((sum, d) => sum + (Number(d.wordCount) || 0), 0),
    [docs]
  );

  const groupedDocs = useMemo(() => {
    const map = { master: [], sops: [], technical: [] };
    docs.forEach((d) => {
      if (!map[d.section]) map[d.section] = [];
      map[d.section].push(d);
    });
    return map;
  }, [docs]);

  const openDoc = (path) => {
    setSelectedPath(path);
    setSearchOpen(false);
    setSearchQuery('');
  };

  const handleFeedback = (path, val) => {
    const next = { ...feedbackMap, [path]: val };
    setFeedbackMap(next);
    try {
      localStorage.setItem('erp_docs_feedback_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleCopyDoc = async () => {
    if (!activeDoc?.content) return;
    try {
      await navigator.clipboard.writeText(activeDoc.content);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1800);
    } catch {
      // ignore
    }
  };

  const companyLabel = branding?.company_short_name || branding?.company_name || 'ERP';

  return (
    <div className="max-w-[1440px] mx-auto p-4 sm:p-6 space-y-5">
      {/* ─── TOP PORTAL BAR ─── */}
      <div
        className="rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print shadow-2xs"
        style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
      >
        {/* Breadcrumbs */}
        <div className="flex items-center space-x-2 text-xs min-w-0">
          <button
            type="button"
            onClick={() => { setCenterTab('docs'); setSelectedPath(null); }}
            className="inline-flex items-center space-x-1.5 font-bold hover:underline shrink-0"
            style={{ color: centerTab === 'docs' && !selectedPath ? 'var(--erp-primary)' : 'var(--erp-text-muted)' }}
          >
            <Home className="w-3.5 h-3.5" />
            <span>{companyLabel} Docs</span>
          </button>
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={() => setCenterTab('enhancements')}
            style={
              centerTab === 'enhancements'
                ? { backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }
                : { color: 'var(--erp-text-muted)' }
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold hover:bg-[var(--erp-surface-muted)] transition-colors shrink-0"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Enhancement Plans &amp; Dev Notes</span>
          </button>
          {centerTab === 'docs' && activeDoc && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
              <span className="text-slate-500 font-medium hidden sm:inline shrink-0">{activeDoc.sectionLabel}</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300 hidden sm:inline shrink-0" />
              <span className="font-bold truncate" style={{ color: 'var(--erp-text)' }}>{activeDoc.title}</span>
            </>
          )}
        </div>

        {/* Cmd+K Search Trigger + Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-lg border bg-slate-50 hover:bg-slate-100 text-xs text-slate-500 min-w-[190px] sm:min-w-[240px] justify-between transition"
            style={{ borderColor: 'var(--erp-border)' }}
          >
            <span className="inline-flex items-center space-x-1.5">
              <Search className="w-3.5 h-3.5" />
              <span>Search documentation…</span>
            </span>
            <kbd className="text-[10px] font-mono bg-white border border-slate-200 rounded px-1.5 py-0.5 text-slate-500">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={loadList}
            title="Refresh docs from disk"
            className="p-2 rounded-lg border hover:bg-slate-50"
            style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ─── ENHANCEMENT PLANS & DEV LEARNING LOG TAB ─── */}
      {centerTab === 'enhancements' ? (
        <EnhancementPlansPanel />
      ) : !selectedPath ? (
        <div className="space-y-6">
          {/* Hero Banner */}
          <div
            className="rounded-3xl p-7 sm:p-10 text-white relative overflow-hidden shadow-md"
            style={{
              background: `linear-gradient(135deg, var(--erp-primary) 0%, #0f172a 100%)`,
            }}
          >
            <div className="relative z-10 max-w-2xl space-y-4">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-[11px] font-bold tracking-wide">
                <Sparkles className="w-3.5 h-3.5" />
                <span>v2026.12 · {docs.length} Live Guides · {totalWords.toLocaleString()} words</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight leading-tight">
                {companyLabel} Knowledge Base &amp; Documentation
              </h1>
              <p className="text-sm text-white/85 leading-relaxed">
                Step-by-step operating procedures, end-to-end ERP workflows, multi-currency &amp; PDF guides, and developer API specifications — synced directly from your repository.
              </p>

              {/* Hero Search Input */}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="w-full max-w-xl flex items-center justify-between px-4 py-3.5 rounded-xl bg-white text-slate-500 text-sm shadow-lg hover:shadow-xl transition"
              >
                <span className="flex items-center space-x-2.5">
                  <Search className="w-4 h-4 text-slate-400" />
                  <span>Try searching &ldquo;currency&rdquo;, &ldquo;proforma&rdquo;, &ldquo;payroll&rdquo;, &ldquo;PDF&rdquo;…</span>
                </span>
                <kbd className="text-[11px] font-mono bg-slate-100 border border-slate-200 rounded px-2 py-0.5 text-slate-500">
                  ⌘K
                </kbd>
              </button>

              {/* Quick Start Pills */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="text-white/70 font-semibold">Popular:</span>
                {[
                  { label: 'Master User SOP', path: 'ERP_MASTER_USER_SOP.md' },
                  { label: 'Settings & FX', path: 'technical/02_SETTINGS_STUDIO_CURRENCY_AND_PDF.md' },
                  { label: 'Architecture', path: 'technical/00_ARCHITECTURE_OVERVIEW.md' },
                ].map((q) => (
                  <button
                    key={q.path}
                    type="button"
                    onClick={() => openDoc(q.path)}
                    className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 font-semibold transition"
                  >
                    {q.label} →
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Choose Your Role Grid */}
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-black tracking-tight uppercase" style={{ color: 'var(--erp-text)' }}>
                Choose Your Role Guide
              </h2>
              <p className="text-xs" style={{ color: 'var(--erp-text-muted)' }}>
                Jump straight to the SOP playbook and live workspace designed for your department.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {ROLE_GUIDES.map((role) => {
                const Icon = role.icon;
                return (
                  <div
                    key={role.id}
                    className="rounded-2xl border p-5 flex flex-col justify-between hover:shadow-md transition-all group"
                    style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
                  >
                    <div className="space-y-2.5">
                      <div className={`w-10 h-10 rounded-xl ${role.bg} flex items-center justify-center`}>
                        <Icon className="w-5 h-5" style={{ color: role.color }} />
                      </div>
                      <h3 className="text-sm font-extrabold" style={{ color: 'var(--erp-text)' }}>
                        {role.title}
                      </h3>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--erp-text-muted)' }}>
                        {role.desc}
                      </p>
                    </div>
                    <div className="flex items-center justify-between pt-4 mt-4 border-t text-[11px] font-bold" style={{ borderColor: 'var(--erp-border)' }}>
                      <button
                        type="button"
                        onClick={() => openDoc(role.docPath)}
                        className="inline-flex items-center space-x-1 hover:underline"
                        style={{ color: 'var(--erp-primary)' }}
                      >
                        <span>Read Guide</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                      {onNavigate && (
                        <button
                          type="button"
                          onClick={() => onNavigate(role.moduleTab)}
                          className="inline-flex items-center space-x-1 text-slate-500 hover:text-slate-900"
                        >
                          <span>{role.moduleLabel}</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Core End-to-End ERP Workflows */}
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-black tracking-tight uppercase" style={{ color: 'var(--erp-text)' }}>
                Core Business Workflows
              </h2>
              <p className="text-xs" style={{ color: 'var(--erp-text-muted)' }}>
                End-to-end document chains across modules — from initial request to settled ledger.
              </p>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {WORKFLOW_CHAINS.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => openDoc(wf.docPath)}
                  className="text-left rounded-2xl border p-5 hover:shadow-md transition-all space-y-3"
                  style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-extrabold" style={{ color: 'var(--erp-text)' }}>{wf.label}</div>
                      <div className="text-[11px]" style={{ color: 'var(--erp-text-muted)' }}>{wf.subtitle}</div>
                    </div>
                    <GitBranch className="w-4 h-4 shrink-0" style={{ color: wf.badgeColor }} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {wf.steps.map((s, si) => (
                      <React.Fragment key={s}>
                        <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                          {s}
                        </span>
                        {si < wf.steps.length - 1 && (
                          <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Complete Documentation Library by Section */}
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black tracking-tight uppercase" style={{ color: 'var(--erp-text)' }}>
                Browse Full Library ({docs.length} Documents)
              </h2>
            </div>

            {loadingList ? (
              <div className="py-12 text-center text-sm text-slate-400">Loading documentation library…</div>
            ) : (
              sections.map((sec) => {
                const list = groupedDocs[sec.id] || [];
                const SecIcon = sec.id === 'sops' ? ClipboardList : sec.id === 'technical' ? Code2 : BookOpen;
                return (
                  <div key={sec.id} className="space-y-2.5">
                    <div className="flex items-center space-x-2 text-xs font-black uppercase tracking-wider text-slate-500">
                      <SecIcon className="w-4 h-4" style={{ color: 'var(--erp-primary)' }} />
                      <span>{sec.label} ({list.length})</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {list.map((d) => (
                        <button
                          key={d.path}
                          type="button"
                          onClick={() => openDoc(d.path)}
                          className="text-left rounded-xl border p-4 hover:shadow-sm hover:border-sky-300 transition-all space-y-1.5"
                          style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-extrabold leading-snug" style={{ color: 'var(--erp-text)' }}>
                              {d.title}
                            </span>
                            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          </div>
                          {d.excerpt && (
                            <p className="text-[11px] line-clamp-2 leading-relaxed" style={{ color: 'var(--erp-text-muted)' }}>
                              {d.excerpt}
                            </p>
                          )}
                          <div className="flex items-center justify-between pt-1.5 text-[10px] text-slate-400 font-mono">
                            <span className="truncate">{d.filename}</span>
                            <span className="shrink-0 inline-flex items-center space-x-1">
                              <Clock className="w-3 h-3" />
                              <span>{readMinutes(d.wordCount)}</span>
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* ─── VIEW 2: 3-PANE ENTERPRISE ARTICLE READER ─── */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Hierarchical Tree Navigation */}
          <aside
            className="lg:col-span-3 rounded-2xl border p-3.5 space-y-2 lg:sticky lg:top-20 max-h-[82vh] overflow-y-auto no-print"
            style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
          >
            <button
              type="button"
              onClick={() => setSelectedPath(null)}
              className="w-full flex items-center space-x-2 px-2.5 py-2 rounded-lg text-xs font-bold hover:bg-slate-100/80 mb-1"
              style={{ color: 'var(--erp-primary)' }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Guides &amp; Role Hub</span>
            </button>

            {sections.map((sec) => {
              const isOpen = expandedGroups[sec.id] !== false;
              const items = groupedDocs[sec.id] || [];
              return (
                <div key={sec.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => setExpandedGroups((g) => ({ ...g, [sec.id]: !isOpen }))}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider text-slate-500 hover:bg-slate-100/70"
                  >
                    <span>{sec.label} ({items.length})</span>
                    {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </button>
                  {isOpen && (
                    <div className="space-y-0.5 pl-1.5 border-l border-slate-200/80 ml-3">
                      {items.map((d) => {
                        const active = selectedPath === d.path;
                        return (
                          <button
                            key={d.path}
                            type="button"
                            onClick={() => openDoc(d.path)}
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11.5px] leading-snug transition ${
                              active
                                ? 'text-white font-bold shadow-2xs'
                                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
                            }`}
                            style={active ? { backgroundColor: 'var(--erp-primary)' } : undefined}
                          >
                            {d.title}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </aside>

          {/* Center Article Content */}
          <article
            className="lg:col-span-7 rounded-2xl border p-6 sm:p-9 min-h-[70vh] print-document shadow-2xs"
            style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
          >
            {loadingDoc ? (
              <div className="py-24 text-center text-sm text-slate-400">Loading guide…</div>
            ) : !activeDoc ? (
              <div className="py-24 text-center text-sm text-slate-400">Document not found.</div>
            ) : (
              <div>
                {/* Meta & Actions Toolbar */}
                <div
                  className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-6 border-b text-[11px] no-print"
                  style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase text-white"
                      style={{ backgroundColor: 'var(--erp-primary)' }}
                    >
                      {activeDoc.sectionLabel}
                    </span>
                    <span className="inline-flex items-center space-x-1">
                      <Clock className="w-3 h-3" />
                      <span>{readMinutes(activeDoc.wordCount)}</span>
                    </span>
                    <span>· {activeDoc.wordCount?.toLocaleString()} words</span>
                    <span>· Updated {activeDoc.updatedAt ? new Date(activeDoc.updatedAt).toLocaleDateString() : '—'}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyDoc}
                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md border text-[10.5px] font-bold hover:bg-slate-50"
                      style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                    >
                      {copiedAll ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedAll ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => api.downloadDoc(activeDoc.path, activeDoc.filename)}
                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md border text-[10.5px] font-bold hover:bg-slate-50"
                      style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-text)' }}
                    >
                      <Download className="w-3 h-3" />
                      <span>.md</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-md text-white text-[10.5px] font-bold"
                      style={{ backgroundColor: 'var(--erp-primary)' }}
                    >
                      <Printer className="w-3 h-3" />
                      <span>Print / PDF</span>
                    </button>
                  </div>
                </div>

                <MarkdownView markdown={activeDoc.content} />

                {/* Feedback Widget */}
                <div
                  className="mt-10 pt-5 border-t flex flex-wrap items-center justify-between gap-3 no-print"
                  style={{ borderColor: 'var(--erp-border)' }}
                >
                  <div className="text-xs font-bold" style={{ color: 'var(--erp-text)' }}>
                    Was this guide helpful?
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => handleFeedback(activeDoc.path, 'up')}
                      className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                        feedbackMap[activeDoc.path] === 'up'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>Yes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFeedback(activeDoc.path, 'down')}
                      className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                        feedbackMap[activeDoc.path] === 'down'
                          ? 'bg-rose-50 border-rose-300 text-rose-700'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                      }`}
                    >
                      <ThumbsDown className="w-3.5 h-3.5" />
                      <span>Needs update</span>
                    </button>
                    {feedbackMap[activeDoc.path] && (
                      <span className="text-[11px] text-slate-400 font-medium">Thanks for the feedback!</span>
                    )}
                  </div>
                </div>

                {/* Previous / Next Navigation */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5 no-print">
                  {prevDoc ? (
                    <button
                      type="button"
                      onClick={() => openDoc(prevDoc.path)}
                      className="text-left p-3.5 rounded-xl border hover:border-sky-300 hover:bg-sky-50/40 transition"
                      style={{ borderColor: 'var(--erp-border)' }}
                    >
                      <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center space-x-1">
                        <ArrowLeft className="w-3 h-3" />
                        <span>Previous</span>
                      </div>
                      <div className="text-xs font-bold mt-1 truncate" style={{ color: 'var(--erp-text)' }}>{prevDoc.title}</div>
                    </button>
                  ) : <div />}
                  {nextDoc ? (
                    <button
                      type="button"
                      onClick={() => openDoc(nextDoc.path)}
                      className="text-right p-3.5 rounded-xl border hover:border-sky-300 hover:bg-sky-50/40 transition"
                      style={{ borderColor: 'var(--erp-border)' }}
                    >
                      <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center justify-end space-x-1">
                        <span>Next</span>
                        <ArrowRight className="w-3 h-3" />
                      </div>
                      <div className="text-xs font-bold mt-1 truncate" style={{ color: 'var(--erp-text)' }}>{nextDoc.title}</div>
                    </button>
                  ) : <div />}
                </div>
              </div>
            )}
          </article>

          {/* Right Sticky Scroll-Spy Table of Contents */}
          <aside
            className="hidden lg:block lg:col-span-2 rounded-2xl border p-3.5 lg:sticky lg:top-20 no-print"
            style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
          >
            <div className="flex items-center space-x-1.5 text-[10px] font-black uppercase tracking-wider mb-2.5 text-slate-500">
              <List className="w-3.5 h-3.5" />
              <span>On This Page</span>
            </div>
            {toc.length === 0 ? (
              <p className="text-[11px] text-slate-400">No subsections</p>
            ) : (
              <nav className="space-y-0.5 max-h-[70vh] overflow-y-auto text-[11px] border-l border-slate-200 pl-2">
                {toc.map((item, idx) => {
                  const isAct = activeHeadingId === item.id;
                  return (
                    <a
                      key={`${item.id}-${idx}`}
                      href={`#${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        const el = document.getElementById(item.id);
                        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }}
                      className={`block py-1 transition leading-snug ${
                        item.level === 3 ? 'pl-2.5 text-[10.5px]' : ''
                      } ${isAct ? 'font-bold -ml-[9px] pl-[7px] border-l-2' : 'text-slate-500 hover:text-slate-900'}`}
                      style={isAct ? { color: 'var(--erp-primary)', borderLeftColor: 'var(--erp-primary)' } : undefined}
                    >
                      {item.text}
                    </a>
                  );
                })}
              </nav>
            )}
          </aside>
        </div>
      )}

      {/* ─── COMMAND PALETTE SEARCH MODAL (⌘K / Ctrl+K) ─── */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[150] bg-slate-900/50 backdrop-blur-xs flex items-start justify-center pt-[12vh] p-4 no-print"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden"
            style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center px-4 py-3 border-b" style={{ borderColor: 'var(--erp-border)' }}>
              <Search className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  const list = searchQuery.trim() ? searchResults : docs.slice(0, 6);
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveHitIdx((i) => Math.min(list.length - 1, i + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveHitIdx((i) => Math.max(0, i - 1));
                  } else if (e.key === 'Enter' && list[activeHitIdx]) {
                    openDoc(list[activeHitIdx].path);
                  }
                }}
                placeholder="Search workflows, SOPs, API routes, error codes…"
                className="w-full bg-transparent text-sm focus:outline-none"
                style={{ color: 'var(--erp-text)' }}
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
              {searching ? (
                <div className="py-10 text-center text-xs text-slate-400">Searching all documentation…</div>
              ) : (searchQuery.trim() ? searchResults : docs.slice(0, 6)).length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No matches found for &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                (searchQuery.trim() ? searchResults : docs.slice(0, 6)).map((item, idx) => (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => openDoc(item.path)}
                    onMouseEnter={() => setActiveHitIdx(idx)}
                    className={`w-full text-left p-3 rounded-xl transition ${
                      idx === activeHitIdx ? 'bg-sky-50 border border-sky-200' : 'border border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold" style={{ color: 'var(--erp-text)' }}>
                        {highlightMatch(item.title, searchQuery)}
                      </span>
                      <span className="text-[10px] font-bold uppercase text-slate-400 shrink-0">
                        {item.sectionLabel}
                      </span>
                    </div>
                    {(item.snippet || item.excerpt) && (
                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                        {highlightMatch(item.snippet || item.excerpt, searchQuery)}
                      </p>
                    )}
                    {item.hitCount && (
                      <div className="text-[10px] font-mono mt-1" style={{ color: 'var(--erp-primary)' }}>
                        {item.hitCount} match{item.hitCount === 1 ? '' : 'es'} · {item.path}
                      </div>
                    )}
                  </button>
                ))
              )}
            </div>

            <div className="px-4 py-2 border-t bg-slate-50/70 flex items-center justify-between text-[10px] text-slate-500" style={{ borderColor: 'var(--erp-border)' }}>
              <span>Use <kbd className="font-mono border bg-white px-1 rounded">↑</kbd> <kbd className="font-mono border bg-white px-1 rounded">↓</kbd> to navigate, <kbd className="font-mono border bg-white px-1 rounded">↵</kbd> to open</span>
              <span><kbd className="font-mono border bg-white px-1 rounded">ESC</kbd> to close</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

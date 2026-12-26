import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  X,
  ArrowRight,
  Home,
  DollarSign,
  ShoppingCart,
  Package,
  Users,
  Warehouse,
  Truck,
  BookOpen,
  Palette,
  BarChart2,
  CreditCard,
  FileText,
  Layers,
  UserCheck,
  Calendar,
  Blocks,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import api from '../../services/api';

const QUICK_NAV = [
  { id: 'nav_main', type: 'Navigate', title: 'Executive Dashboard', subtitle: 'Live KPIs & Presentation Deck', tab: 'main', icon: Home },
  { id: 'nav_import', type: 'Navigate', title: 'Import Dashboard', subtitle: 'Live import analytics & PO pipeline', tab: 'import_dashboard', icon: BarChart2 },
  { id: 'nav_finance', type: 'Navigate', title: 'Finance & Sales Orders', subtitle: 'SOs, Invoices, GL, Aging & Notes', tab: 'finance', icon: DollarSign },
  { id: 'nav_controls', type: 'Navigate', title: 'Controls & Trade Analytics', subtitle: '3-Way Match, Margin P&L, Landed Cost, Batches, FX & Recon', tab: 'finance', subTab: 'controls', icon: BarChart2 },
  { id: 'nav_procurement', type: 'Navigate', title: 'Procurement & Production', subtitle: 'Supplier PIs, POs, GRNs & Plans', tab: 'procurement', icon: ShoppingCart },
  { id: 'nav_accounts', type: 'Navigate', title: 'Accounts & Payments', subtitle: 'Payment vouchers & bank settlements', tab: 'accounts', icon: CreditCard },
  { id: 'nav_inventory', type: 'Navigate', title: 'Warehouse & Inventory', subtitle: 'Live stock balances & movements', tab: 'inventory', icon: Warehouse },
  { id: 'nav_ops', type: 'Navigate', title: 'Operations & Loading', subtitle: 'Executions, Loading Slips & Claims', tab: 'operations', icon: Truck },
  { id: 'nav_customs', type: 'Navigate', title: 'Customs Clearance', subtitle: 'Arrival, Customs, Quality, Routing, Resolution & Closed', tab: 'customs_clearance', icon: FileText },
  { id: 'nav_products', type: 'Navigate', title: 'Product Catalog', subtitle: 'Commodities, SKUs & specs', tab: 'products', icon: Package },
  { id: 'nav_hr', type: 'Navigate', title: 'HR & Employees', subtitle: 'Directory, attendance & payroll', tab: 'employees', icon: Users },
  { id: 'nav_portal', type: 'Navigate', title: 'Employee Self-Service Portal', subtitle: 'Leaves, attendance & payslips', tab: 'employee_portal', icon: UserCheck },
  { id: 'nav_reports', type: 'Navigate', title: 'Reports & Client Audits', subtitle: 'Revenue analytics & access audit trail', tab: 'reports', icon: FileText },
  { id: 'nav_masters', type: 'Navigate', title: 'System Masters', subtitle: '15 editable enterprise master tables', tab: 'masters', icon: Layers },
  { id: 'nav_calendar', type: 'Navigate', title: 'Calendar & Events', subtitle: 'Schedules & team deadlines', tab: 'calendar', icon: Calendar },
  { id: 'nav_studio', type: 'Navigate', title: 'Settings & Branding Studio', subtitle: 'Branding, currencies, PDF & modules', tab: 'settings_studio', icon: Palette },
  { id: 'nav_builder', type: 'Navigate', title: 'Low-Code App Builder', subtitle: 'Forms, symbols, workflows, buttons & variants', tab: 'builder', icon: Blocks },
  { id: 'nav_docs', type: 'Navigate', title: 'Documentation & SOP Center', subtitle: 'Role guides, workflows & API specs', tab: 'docs', icon: BookOpen },
];

export default function CommandPalette({ open, onClose, onSelect, canDev = false, publishedApps = [] }) {
  const { density, toggleDensity, theme, setTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [liveResults, setLiveResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setLiveResults([]);
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setLiveResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const [erpHits, docHits] = await Promise.allSettled([
        api.globalSearch(q),
        canDev ? api.searchDocs(q) : Promise.resolve([]),
      ]);
      const combined = [];
      if (erpHits.status === 'fulfilled' && Array.isArray(erpHits.value)) {
        combined.push(...erpHits.value);
      }
      if (docHits.status === 'fulfilled' && Array.isArray(docHits.value)) {
        docHits.value.slice(0, 4).forEach((d) => {
          combined.push({
            type: 'Doc',
            id: `doc-${d.path}`,
            title: d.title,
            subtitle: d.sectionLabel || d.path,
            tab: 'docs',
            subTab: null,
          });
        });
      }
      setLiveResults(combined);
      setActiveIdx(0);
      setSearching(false);
    }, 180);
    return () => clearTimeout(timer);
  }, [query, open, canDev]);

  const navMatches = useMemo(() => {
    const customEntries = (Array.isArray(publishedApps) ? publishedApps : []).map((a) => ({
      id: `capp_${a.entity_key}`,
      type: 'App',
      title: a.label,
      subtitle: a.description || `Custom ERP app (${a.entity_key})`,
      tab: `custom_app:${a.entity_key}`,
      icon: Blocks,
    }));
    const quickActions = [
      {
        id: 'act_density',
        type: 'Action',
        title: density === 'compact' ? 'Switch to Comfortable Density' : 'Switch to Compact Density',
        subtitle: 'Toggle enterprise table row height & card spacing',
        action: () => toggleDensity(),
        icon: Layers,
      },
      {
        id: 'act_dark',
        type: 'Action',
        title: theme === 'obsidian' ? 'Switch to Ocean Blue (Light)' : 'Switch to Midnight Dark Mode',
        subtitle: 'Toggle low-glare dark workspace',
        action: () => setTheme(theme === 'obsidian' ? 'aurora' : 'obsidian'),
        icon: Palette,
      },
    ];
    const allowedNav = [
      ...QUICK_NAV.filter((n) => (n.tab === 'docs' || n.tab === 'builder' ? canDev : true)),
      ...customEntries,
      ...quickActions,
    ];
    const q = query.trim().toLowerCase();
    if (!q) return allowedNav.slice(0, 8);
    return allowedNav.filter(
      (n) => n.title.toLowerCase().includes(q) || n.subtitle.toLowerCase().includes(q)
    );
  }, [query, canDev, publishedApps, density, theme, toggleDensity, setTheme]);

  const items = useMemo(() => [...navMatches, ...liveResults], [navMatches, liveResults]);

  if (!open) return null;

  const choose = (item) => {
    if (item && typeof item.action === 'function') {
      item.action();
      onClose();
      return;
    }
    if (item && item.tab) {
      onSelect(item.tab, item.subTab || null);
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[220] bg-slate-900/55 backdrop-blur-xs flex items-start justify-center pt-[10vh] p-4 no-print"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center px-4 py-3 border-b" style={{ borderColor: 'var(--erp-border)' }}>
          <Search className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIdx((i) => Math.min(items.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && items[activeIdx]) {
                choose(items[activeIdx]);
              }
            }}
            placeholder="Jump to module, or search SOs, POs, Invoices, Products, People, Docs…"
            className="w-full bg-transparent text-sm focus:outline-none"
            style={{ color: 'var(--erp-text)' }}
          />
          <button type="button" onClick={onClose} className="p-1 rounded text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {items.length === 0 && !searching && (
            <div className="py-10 text-center text-xs text-slate-400">
              No matching modules or records for &ldquo;{query}&rdquo;.
            </div>
          )}
          {items.map((item, idx) => {
            const Icon = item.icon || ArrowRight;
            const active = idx === activeIdx;
            return (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                onClick={() => choose(item)}
                onMouseEnter={() => setActiveIdx(idx)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition ${
                  active ? 'bg-sky-50 border border-sky-200' : 'border border-transparent hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0 text-slate-600">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate" style={{ color: 'var(--erp-text)' }}>
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">{item.subtitle}</div>
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 shrink-0">
                  {item.type}
                </span>
              </button>
            );
          })}
          {searching && (
            <div className="py-3 text-center text-[11px] text-slate-400">Searching live ERP records…</div>
          )}
        </div>

        <div className="px-4 py-2 border-t bg-slate-50/70 flex items-center justify-between text-[10px] text-slate-500" style={{ borderColor: 'var(--erp-border)' }}>
          <span><kbd className="font-mono bg-white border px-1 rounded">↑</kbd> <kbd className="font-mono bg-white border px-1 rounded">↓</kbd> navigate · <kbd className="font-mono bg-white border px-1 rounded">↵</kbd> open</span>
          <span><kbd className="font-mono bg-white border px-1 rounded">⌘K</kbd> global ERP search · <kbd className="font-mono bg-white border px-1 rounded">ESC</kbd> close</span>
        </div>
      </div>
    </div>
  );
}

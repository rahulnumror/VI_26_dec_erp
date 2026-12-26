import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  RefreshCw,
  Coins,
  BookOpen,
  Search,
  Blocks,
  Code2,
  Settings,
  KeyRound,
  Rows3,
  AlignJustify,
  Plus,
  Bell,
  FileText,
  ShoppingCart,
  Receipt,
  Users,
  Package,
  CheckSquare,
  CalendarClock,
  Check,
  UserRoundCog,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useTheme } from '../../context/ThemeContext';
import { useFeedback, Modal, Button, Input } from '../ui';
import { getDefaultLandingTab, isSuperAdmin } from '../../utils/rbac';
import api from '../../services/api';

const DEFAULT_ACCOUNTS = [
  { label: 'Executive Admin', email: 'admin@soilexlifescience.com', role: 'ADMIN', secondaryRoles: '' },
  { label: 'Platform Developer', email: 'dev@soilexlifescience.com', role: 'DEVELOPER', secondaryRoles: '' },
  { label: 'Priya Nair', email: 'priya.n@soilexlifescience.com', role: 'HR', secondaryRoles: '' },
  { label: 'Rajesh Sharma', email: 'rajesh.s@soilexlifescience.com', role: 'QC', secondaryRoles: '' },
  { label: 'Hoàng Minh', email: 'operations@ivicl.com', role: 'OPERATIONS', secondaryRoles: '' },
  { label: 'Vũ Quốc Khánh', email: 'cfo@ivicl.com', role: 'CFO', secondaryRoles: '' },
  { label: 'Minh Anh', email: 'sales@ivicl.com', role: 'SALES', secondaryRoles: '' },
  { label: 'Vũ Thị Hoan', email: 'hoan.vu@soilexlifescience.com', role: 'EMPLOYEE', secondaryRoles: '' },
];

function formatRoleLabel(role, secondaryRoles) {
  const fmt = (r) =>
    String(r || '')
      .trim()
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(/\b(Hr|Qc|Cfo|Erp|Iv|Pi|Po|Gl|It)\b/g, (m) => m.toUpperCase());
  const primary = fmt(role || 'USER');
  const secList = String(secondaryRoles || '')
    .split(',')
    .map((s) => fmt(s))
    .filter(Boolean);
  return secList.length > 0 ? `${primary} · ${secList.join(', ')}` : primary;
}

export default function Navbar({
  activeTab,
  currentModule,
  subLabel = '',
  onSelectModule,
  onOpenSearch,
  canDev = false,
  devMode = false,
  onToggleDevMode,
  onOpenInbox,
  inboxCount = 0,
  canGoBack = false,
  canGoForward = false,
  onGoBack,
  onGoForward,
}) {
  const { user, switchUser, logout, hasPermission } = useAuth();
  const { density, toggleDensity } = useTheme();
  const feedback = useFeedback();
  const canSwitchAccount = isSuperAdmin(user);
  const canQuickCreate = hasPermission('QUICK_CREATE_ACCESS');
  const canInbox = hasPermission('APPROVAL_INBOX_ACCESS');
  const { currencies, displayCurrency, setDisplayCurrency, syncRates, syncing, getRate, baseCurrency } = useCurrency();

  const [openMenu, setOpenMenu] = useState(null); // null | 'quick' | 'currency' | 'account'
  const [accountQuery, setAccountQuery] = useState('');
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [pwdForm, setPwdForm] = useState({ current: '', next: '', confirm: '' });
  const [pwdMsg, setPwdMsg] = useState(null);
  const [availableAccounts, setAvailableAccounts] = useState(DEFAULT_ACCOUNTS);
  const [isSwitching, setIsSwitching] = useState(false);

  const quickMenuRef = useRef(null);
  const currencyMenuRef = useRef(null);
  const accountMenuRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      const inQuick = quickMenuRef.current?.contains(e.target);
      const inCurr = currencyMenuRef.current?.contains(e.target);
      const inAcct = accountMenuRef.current?.contains(e.target);
      if (!inQuick && !inCurr && !inAcct) setOpenMenu(null);
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    if (openMenu !== 'account') setAccountQuery('');
  }, [openMenu]);

  const handleSyncFx = async () => {
    const res = await syncRates();
    if (res?.ok && res?.data?.synced) {
      feedback.success(`FX rates synced (${res.data.updatedCount} pairs)`);
    } else {
      feedback.error(res?.data?.message || res?.error || 'FX sync failed');
    }
  };

  const loadUsers = useCallback(async () => {
    if (!canSwitchAccount) return;
    try {
      const data = await api.getAvailableUsers();
      if (Array.isArray(data) && data.length > 0) {
        setAvailableAccounts(
          data.map((u) => ({
            label: u.name || u.email,
            email: u.email,
            role: u.role || 'EMPLOYEE',
            secondaryRoles: u.secondary_roles || '',
            inactive: String(u.status || 'ACTIVE').toUpperCase() === 'INACTIVE',
          }))
        );
      }
    } catch {
      // Keep fallback accounts
    }
  }, [canSwitchAccount]);

  useEffect(() => {
    loadUsers();
    const handleUpdate = () => loadUsers();
    window.addEventListener('soilex:employee_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('soilex:employee_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [loadUsers]);

  const handleSwitchAccount = async (targetEmail) => {
    if (!targetEmail || targetEmail === user?.email || isSwitching) return;
    setIsSwitching(true);
    try {
      const res = await switchUser(targetEmail);
      if (res?.success) {
        setOpenMenu(null);
        onSelectModule(getDefaultLandingTab(res.user));
      }
    } finally {
      setIsSwitching(false);
    }
  };

  const filteredAccounts = useMemo(() => {
    const q = accountQuery.trim().toLowerCase();
    if (!q) return availableAccounts;
    return availableAccounts.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        String(a.role || '').toLowerCase().includes(q)
    );
  }, [availableAccounts, accountQuery]);

  const displayName = user?.fullName || user?.name || user?.email?.split('@')[0] || 'User';
  const shortDisplayName = displayName.replace(/\s*\([^)]*\)\s*$/, '').trim() || displayName;
  const roleLabel = formatRoleLabel(user?.role, user?.secondary_roles);
  const initials =
    displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'U';

  const currRate = displayCurrency === baseCurrency ? 1 : getRate(baseCurrency, displayCurrency);

  return (
    <header
      style={{
        backgroundColor: 'var(--erp-navbar-bg)',
        borderColor: 'var(--erp-border)',
        height: 'var(--erp-topbar-h)',
      }}
      className="sticky top-0 z-40 backdrop-blur-xl border-b px-4 sm:px-5 flex min-[1400px]:grid min-[1400px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center justify-between gap-3 min-w-0 w-full max-w-full transition-colors"
    >
      {/* ─── ZONE 1 (LEFT): Orientation — Back/Forward & Context Title ─── */}
      <div className="flex items-center gap-2 min-w-0 shrink min-[1400px]:justify-self-start">
        {(onGoBack || onGoForward) && (
          <>
            <div className="inline-flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={onGoBack}
                disabled={!canGoBack}
                title="Back (Alt+←)"
                aria-label="Go back"
                className="inline-flex items-center justify-center w-7 h-7 rounded-[7px] hover:bg-[var(--erp-surface-muted)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                style={{ color: 'var(--erp-text-muted)' }}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onGoForward}
                disabled={!canGoForward}
                title="Forward (Alt+→)"
                aria-label="Go forward"
                className="inline-flex items-center justify-center w-7 h-7 rounded-[7px] hover:bg-[var(--erp-surface-muted)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                style={{ color: 'var(--erp-text-muted)' }}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <span className="hidden sm:block w-px h-4 shrink-0" style={{ backgroundColor: 'var(--erp-border)' }} />
          </>
        )}

        <div className="min-w-0 hidden sm:flex items-center gap-2">
          <h1
            className="text-[14px] font-semibold tracking-[-0.01em] truncate"
            style={{ color: 'var(--erp-text)' }}
            title={subLabel ? `${currentModule} · ${subLabel}` : currentModule}
          >
            {currentModule}
          </h1>
          {subLabel && (
            <span
              className="hidden xl:inline-flex items-center gap-1.5 text-[12px] font-medium truncate shrink-0"
              style={{ color: 'var(--erp-text-muted)' }}
            >
              <span className="opacity-45">/</span>
              <span className="truncate max-w-[140px]">{subLabel}</span>
            </span>
          )}
          {canDev && devMode && (
            <button
              type="button"
              onClick={() => onSelectModule?.('builder')}
              title="Dev Mode is ON — click to open Low-Code Builder"
              className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-violet-500/12 text-violet-600 dark:text-violet-300 border border-violet-500/25 hover:bg-violet-500/20 transition-colors shrink-0"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-pulse" />
              Dev
            </button>
          )}
        </div>
      </div>

      {/* ─── ZONE 2 (CENTER): Symmetrical Command Search Hub (xl+) ─── */}
      <div className="hidden xl:flex items-center justify-center flex-1 min-[1400px]:flex-none min-w-0 px-2">
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            title="Search ERP records and modules (Cmd+K)"
            className="flex items-center justify-between gap-3 h-8 px-3 rounded-[8px] border text-[12px] transition-all w-full max-w-[300px] min-[1400px]:w-[320px] hover:border-[var(--erp-border-strong)] hover:bg-[var(--erp-surface)]"
            style={{
              borderColor: 'var(--erp-border)',
              backgroundColor: 'var(--erp-surface-muted)',
              color: 'var(--erp-text-muted)',
            }}
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 shrink-0 opacity-75" />
              <span className="truncate">Search records…</span>
            </span>
            <kbd
              style={{
                backgroundColor: 'var(--erp-surface)',
                borderColor: 'var(--erp-border)',
                color: 'var(--erp-text-muted)',
              }}
              className="text-[11px] font-mono border rounded px-1.5 py-0.5 leading-none shrink-0"
            >
              ⌘K
            </kbd>
          </button>
        )}
      </div>

      {/* ─── ZONE 3 (RIGHT): Primary Create · Currency · Inbox | Account ─── */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-[1400px]:justify-self-end relative z-10">
        {/* Compact search icon only below xl */}
        {onOpenSearch && (
          <button
            type="button"
            onClick={onOpenSearch}
            title="Search ERP records and modules (Cmd+K)"
            aria-label="Open global search"
            className="xl:hidden inline-flex items-center justify-center w-8 h-8 rounded-[8px] border hover:bg-[var(--erp-surface-muted)] transition-colors shrink-0"
            style={{
              borderColor: 'var(--erp-border)',
              backgroundColor: 'var(--erp-surface-muted)',
              color: 'var(--erp-text-muted)',
            }}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        )}

        {/* 1. Primary Quick-Create Action (+ New) */}
        {canQuickCreate && (
          <div className="relative shrink-0" ref={quickMenuRef}>
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'quick' ? null : 'quick'))}
              aria-haspopup="menu"
              aria-expanded={openMenu === 'quick'}
              title="Quick-create a record"
              style={{ backgroundColor: 'var(--erp-primary)', color: '#ffffff' }}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[8px] text-[12px] font-semibold hover:opacity-90 transition-opacity shadow-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">New</span>
            </button>
            {openMenu === 'quick' && (
              <div
                role="menu"
                style={{
                  backgroundColor: 'var(--erp-surface)',
                  borderColor: 'var(--erp-border)',
                  boxShadow: '0 16px 40px rgba(15, 23, 42, 0.18)',
                }}
                className="absolute right-0 top-full mt-2 w-56 rounded-[12px] border p-1.5 z-50"
              >
                <div
                  className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--erp-text-muted)' }}
                >
                  Quick Create
                </div>
                {[
                  { label: 'Sales Order', tab: 'finance', subTab: 'sales_orders', icon: FileText },
                  { label: 'Commercial Invoice', tab: 'finance', subTab: 'invoices', icon: Receipt },
                  { label: 'Purchase Order', tab: 'procurement', subTab: 'purchase_orders', icon: ShoppingCart },
                  { label: 'Customs Clearance', tab: 'customs_clearance', subTab: null, icon: FileText },
                  { label: 'Buyer / Partner', tab: 'buyers', subTab: null, icon: Users },
                  { label: 'Product SKU', tab: 'products', subTab: null, icon: Package },
                  { label: 'Workspace Task', tab: 'todo', subTab: null, icon: CheckSquare },
                  { label: 'Leave Request', tab: 'attendance', subTab: null, icon: CalendarClock },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectModule?.(item.tab, item.subTab);
                        setOpenMenu(null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[8px] text-[13px] font-medium hover:bg-[var(--erp-surface-muted)] transition-colors text-left"
                      style={{ color: 'var(--erp-text)' }}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--erp-primary)' }} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 2. Clean Currency Popover */}
        <div className="relative hidden md:block shrink-0" ref={currencyMenuRef}>
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'currency' ? null : 'currency'))}
            aria-haspopup="menu"
            aria-expanded={openMenu === 'currency'}
            aria-label="Display Currency"
            title={
              displayCurrency === baseCurrency
                ? `Base currency: ${baseCurrency}`
                : `1 ${baseCurrency} = ${currRate.toFixed(4)} ${displayCurrency}`
            }
            style={{
              borderColor: openMenu === 'currency' ? 'var(--erp-primary)' : 'var(--erp-border)',
              backgroundColor: openMenu === 'currency' ? 'var(--erp-primary-soft)' : 'transparent',
              color: openMenu === 'currency' ? 'var(--erp-primary-text)' : 'var(--erp-text)',
            }}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[8px] border text-[12px] font-semibold transition-colors hover:bg-[var(--erp-surface-muted)] hover:border-[var(--erp-border-strong)]"
          >
            <Coins className="w-3.5 h-3.5 opacity-65 shrink-0" />
            <span className="tabular-nums">{displayCurrency}</span>
            <ChevronDown className="w-3 h-3 opacity-55 shrink-0" />
          </button>

          {openMenu === 'currency' && (
            <div
              role="menu"
              style={{
                backgroundColor: 'var(--erp-surface)',
                borderColor: 'var(--erp-border)',
                boxShadow: '0 16px 40px rgba(15, 23, 42, 0.18)',
              }}
              className="absolute right-0 top-full mt-2 w-60 rounded-[12px] border p-1.5 z-50"
            >
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                  Display Currency
                </span>
                <span className="text-[10px] font-mono" style={{ color: 'var(--erp-text-muted)' }}>
                  Base: {baseCurrency}
                </span>
              </div>
              <div className="max-h-56 overflow-y-auto space-y-0.5 px-0.5">
                {currencies.map((c) => {
                  const active = c.code === displayCurrency;
                  const rate = c.code === baseCurrency ? 1 : getRate(baseCurrency, c.code);
                  return (
                    <button
                      key={c.code}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setDisplayCurrency(c.code);
                        setOpenMenu(null);
                      }}
                      style={
                        active
                          ? { backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }
                          : { color: 'var(--erp-text)' }
                      }
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] text-left text-xs hover:bg-[var(--erp-surface-muted)] transition-colors"
                    >
                      <div className="min-w-0">
                        <span className="font-bold">{c.code}</span>
                        {c.name && (
                          <span className="ml-1.5 text-[10.5px] opacity-65 truncate">{c.name}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-mono tabular-nums opacity-65">
                          {c.code === baseCurrency ? 'Base' : rate.toFixed(2)}
                        </span>
                        {active && <Check className="w-3.5 h-3.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="mt-1 pt-1 border-t" style={{ borderColor: 'var(--erp-border)' }}>
                <button
                  type="button"
                  onClick={handleSyncFx}
                  disabled={syncing}
                  style={{ color: 'var(--erp-primary-text)' }}
                  className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[8px] text-[11.5px] font-semibold hover:bg-[var(--erp-primary-soft)] disabled:opacity-50 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Syncing FX rates…' : 'Sync live FX rates'}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 3. Unified Approval & Alerts Inbox Bell */}
        {canInbox && onOpenInbox && (
          <button
            type="button"
            onClick={onOpenInbox}
            aria-label="Open approval inbox"
            title={`Approval & Alerts Inbox (${inboxCount} pending)`}
            style={{
              backgroundColor: inboxCount > 0 ? 'var(--erp-warning-soft)' : 'transparent',
              borderColor: inboxCount > 0 ? 'var(--erp-warning)' : 'var(--erp-border)',
              color: inboxCount > 0 ? 'var(--erp-warning-text)' : 'var(--erp-text-muted)',
            }}
            className="relative inline-flex items-center justify-center w-8 h-8 rounded-[8px] border hover:bg-[var(--erp-surface-muted)] hover:text-[var(--erp-text)] transition-colors shrink-0"
          >
            <Bell className="w-3.5 h-3.5" />
            {inboxCount > 0 && (
              <span
                style={{ backgroundColor: '#ef4444', color: '#ffffff' }}
                className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full text-[11px] font-semibold flex items-center justify-center tabular-nums leading-none"
              >
                {inboxCount > 99 ? '99+' : inboxCount}
              </span>
            )}
          </button>
        )}

        {/* Hairline separator before Account anchor */}
        <span className="hidden sm:block w-px h-5 mx-0.5 shrink-0" style={{ backgroundColor: 'var(--erp-border)' }} />

        {/* 4. Single Unified Account Menu (zero duplicate role labels!) */}
        <div className="relative shrink-0" ref={accountMenuRef}>
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'account' ? null : 'account'))}
            aria-haspopup="menu"
            aria-expanded={openMenu === 'account'}
            aria-label={`Account menu — ${displayName}`}
            title={`${displayName} · ${roleLabel}`}
            style={{
              borderColor: openMenu === 'account' ? 'var(--erp-primary)' : 'var(--erp-border)',
              backgroundColor: openMenu === 'account' ? 'var(--erp-primary-soft)' : 'var(--erp-surface)',
              color: 'var(--erp-text)',
            }}
            className="inline-flex items-center gap-2 pl-1 pr-2 py-1 h-8 rounded-full border hover:border-[var(--erp-border-strong)] transition-colors shrink-0"
          >
            <span className="relative shrink-0">
              <span
                className={`w-6 h-6 rounded-full text-white text-[9.5px] font-extrabold flex items-center justify-center ${
                  canDev && devMode ? 'ring-2 ring-violet-500/60 ring-offset-1' : ''
                }`}
                style={{ backgroundColor: 'var(--erp-primary)' }}
              >
                {initials}
              </span>
              {canDev && devMode && (
                <span className="w-2 h-2 rounded-full bg-violet-500 border border-white absolute -bottom-0.5 -right-0.5" />
              )}
            </span>
            <span className="hidden sm:inline text-[12px] font-semibold max-w-[132px] truncate">
              {shortDisplayName}
            </span>
            <ChevronDown className="w-3 h-3 opacity-60 shrink-0" />
          </button>

          {openMenu === 'account' && (
            <div
              role="menu"
              style={{
                backgroundColor: 'var(--erp-surface)',
                borderColor: 'var(--erp-border)',
                boxShadow: '0 20px 48px rgba(15, 23, 42, 0.22)',
              }}
              className="absolute right-0 top-full mt-2 w-72 max-h-[82vh] overflow-y-auto rounded-[14px] border p-2 z-50 space-y-2"
            >
              {/* Identity Header (single dynamic role pill lives here) */}
              <div
                className="flex items-start gap-2.5 p-2.5 rounded-[10px] border"
                style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)' }}
              >
                <span
                  className="w-9 h-9 rounded-full text-white text-xs font-extrabold flex items-center justify-center shrink-0 shadow-xs"
                  style={{ backgroundColor: 'var(--erp-primary)' }}
                >
                  {initials}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-bold truncate" style={{ color: 'var(--erp-text)' }}>
                    {displayName}
                  </div>
                  <div className="text-[10.5px] truncate" style={{ color: 'var(--erp-text-muted)' }}>
                    {user?.email}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span
                      style={{
                        backgroundColor: 'var(--erp-primary-soft)',
                        color: 'var(--erp-primary-text)',
                      }}
                      className="inline-flex items-center px-2 py-0.5 rounded-full text-[9.5px] font-bold tracking-wide"
                    >
                      {roleLabel}
                    </span>
                    {canDev && devMode && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-violet-500/15 text-violet-600 dark:text-violet-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
                        Dev On
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Layout Density Segmented Control */}
              <div className="px-1">
                <div className="flex items-center justify-between gap-2 px-1.5 py-1">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--erp-text-muted)' }}>
                    Table Density
                  </span>
                  <div
                    role="group"
                    aria-label="Toggle table density"
                    className="inline-flex items-center p-0.5 rounded-[8px] border"
                    style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
                  >
                    {[
                      { id: 'cozy', label: 'Cozy', icon: AlignJustify },
                      { id: 'compact', label: 'Compact', icon: Rows3 },
                    ].map((opt) => {
                      const active = density === opt.id;
                      const Icon = opt.icon;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (!active) toggleDensity();
                          }}
                          style={
                            active
                              ? { backgroundColor: 'var(--erp-surface)', color: 'var(--erp-primary-text)' }
                              : { color: 'var(--erp-text-muted)' }
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-[6px] text-[10.5px] font-semibold transition-all ${
                            active ? 'shadow-xs' : 'hover:text-[var(--erp-text)]'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Developer Tools (Admin & Developer roles only) */}
              {canDev && (
                <div className="pt-1.5 border-t space-y-0.5" style={{ borderColor: 'var(--erp-border)' }}>
                  <div className="flex items-center justify-between px-2 py-1.5 rounded-[8px] hover:bg-[var(--erp-surface-muted)] transition-colors">
                    <div className="flex items-center gap-2 min-w-0">
                      <Code2 className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                      <div>
                        <div className="text-[11.5px] font-semibold leading-tight" style={{ color: 'var(--erp-text)' }}>
                          Developer Mode
                        </div>
                        <div className="text-[9.5px]" style={{ color: 'var(--erp-text-muted)' }}>
                          Builder &amp; docs in sidebar
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleDevMode && onToggleDevMode(!devMode)}
                      className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                        devMode ? 'bg-violet-600 justify-end' : 'bg-slate-300 dark:bg-slate-600 justify-start'
                      }`}
                      aria-label="Toggle Developer Mode"
                      aria-pressed={devMode}
                    >
                      <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                    </button>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectModule?.('builder');
                      setOpenMenu(null);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-[8px] text-left text-[11.5px] font-medium transition-colors ${
                      activeTab === 'builder' ? 'bg-violet-500/12 text-violet-700 dark:text-violet-300' : 'hover:bg-[var(--erp-surface-muted)]'
                    }`}
                    style={activeTab === 'builder' ? undefined : { color: 'var(--erp-text)' }}
                  >
                    <Blocks className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                    <span>Low-Code Builder</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectModule?.('docs');
                      setOpenMenu(null);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-[8px] text-left text-[11.5px] font-medium transition-colors ${
                      activeTab === 'docs' ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300' : 'hover:bg-[var(--erp-surface-muted)]'
                    }`}
                    style={activeTab === 'docs' ? undefined : { color: 'var(--erp-text)' }}
                  >
                    <BookOpen className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span>Docs &amp; SOP Center</span>
                  </button>

                  {isSuperAdmin(user) && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectModule?.('settings_studio');
                        setOpenMenu(null);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-[8px] text-left text-[11.5px] font-medium transition-colors ${
                        activeTab === 'settings_studio' ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300' : 'hover:bg-[var(--erp-surface-muted)]'
                      }`}
                      style={activeTab === 'settings_studio' ? undefined : { color: 'var(--erp-text)' }}
                    >
                      <Settings className="w-3.5 h-3.5 opacity-70 shrink-0" />
                      <span>Settings Studio</span>
                    </button>
                  )}
                </div>
              )}

              {/* Switch Account / Role (Demo & Super Admin only) */}
              {canSwitchAccount && (
                <div className="pt-1.5 border-t space-y-1.5" style={{ borderColor: 'var(--erp-border)' }}>
                  <div className="flex items-center gap-1.5 px-2">
                    <UserRoundCog className="w-3.5 h-3.5 opacity-65" style={{ color: 'var(--erp-text-muted)' }} />
                    <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                      Switch Account
                    </span>
                  </div>
                  {availableAccounts.length > 5 && (
                    <div className="px-1.5">
                      <input
                        type="text"
                        value={accountQuery}
                        onChange={(e) => setAccountQuery(e.target.value)}
                        placeholder="Filter users or roles…"
                        style={{
                          backgroundColor: 'var(--erp-surface-muted)',
                          borderColor: 'var(--erp-border)',
                          color: 'var(--erp-text)',
                        }}
                        className="w-full px-2.5 py-1 rounded-[7px] border text-[11px] focus:outline-none focus:border-[var(--erp-primary)]"
                      />
                    </div>
                  )}
                  <div className="max-h-48 overflow-y-auto space-y-0.5 px-0.5 pb-1">
                    {filteredAccounts.map((acc) => {
                      const isCurrent = acc.email === user?.email;
                      return (
                        <button
                          key={acc.email}
                          type="button"
                          disabled={isSwitching}
                          onClick={() => handleSwitchAccount(acc.email)}
                          style={
                            isCurrent
                              ? { backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }
                              : { color: 'var(--erp-text)' }
                          }
                          className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-[7px] text-left text-[11px] hover:bg-[var(--erp-surface-muted)] disabled:opacity-50 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold truncate flex items-center gap-1">
                              <span className="truncate">{acc.label}</span>
                              {acc.inactive && (
                                <span className="text-[9px] font-bold text-rose-500 shrink-0">OFF</span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              style={{
                                backgroundColor: isCurrent ? 'rgba(255,255,255,0.65)' : 'var(--erp-surface-muted)',
                                color: isCurrent ? 'var(--erp-primary-text)' : 'var(--erp-text-muted)',
                              }}
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide"
                            >
                              {acc.role}
                            </span>
                            {isCurrent && <Check className="w-3 h-3" />}
                          </div>
                        </button>
                      );
                    })}
                    {filteredAccounts.length === 0 && (
                      <div className="text-center py-2 text-[11px]" style={{ color: 'var(--erp-text-muted)' }}>
                        No matching accounts
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Account Actions */}
              <div className="pt-1.5 border-t space-y-0.5" style={{ borderColor: 'var(--erp-border)' }}>
                <button
                  type="button"
                  role="menuitem"
                  title="Change My Password"
                  onClick={() => {
                    setOpenMenu(null);
                    setPwdForm({ current: '', next: '', confirm: '' });
                    setPwdMsg(null);
                    setShowPwdModal(true);
                  }}
                  style={{ color: 'var(--erp-text)' }}
                  className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-[8px] text-[11.5px] font-medium hover:bg-[var(--erp-surface-muted)] transition-colors text-left"
                >
                  <KeyRound className="w-3.5 h-3.5 opacity-70 shrink-0" />
                  <span>Change Password</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  title="Sign Out"
                  onClick={() => {
                    setOpenMenu(null);
                    logout();
                  }}
                  className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-[8px] text-[11.5px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors text-left"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={showPwdModal}
        onClose={() => setShowPwdModal(false)}
        title="Change Password"
        subtitle="Update your corporate ERP account credentials"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowPwdModal(false)}>Cancel</Button>
            <Button type="submit" form="navbar-pwd-form">Update Password</Button>
          </>
        }
      >
        <form
          id="navbar-pwd-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (pwdForm.next.length < 8) return setPwdMsg({ type: 'err', msg: 'New password must be at least 8 characters.' });
            if (pwdForm.next !== pwdForm.confirm) return setPwdMsg({ type: 'err', msg: 'New passwords do not match.' });
            const res = await api.changePassword(pwdForm.current, pwdForm.next);
            if (!res) return setPwdMsg({ type: 'err', msg: api.lastError || 'Failed to update password.' });
            feedback.success('Password updated successfully!');
            setPwdForm({ current: '', next: '', confirm: '' });
            setPwdMsg(null);
            setShowPwdModal(false);
          }}
          className="space-y-3"
        >
          {pwdMsg && (
            <div
              style={{
                backgroundColor: pwdMsg.type === 'ok' ? 'var(--erp-success-soft)' : 'var(--erp-danger-soft)',
                color: pwdMsg.type === 'ok' ? 'var(--erp-success-text)' : 'var(--erp-danger-text)',
                borderColor: pwdMsg.type === 'ok' ? 'var(--erp-success)' : 'var(--erp-danger)',
              }}
              className="p-2.5 rounded-[6px] text-xs font-medium border"
            >
              {pwdMsg.msg}
            </div>
          )}
          <Input required type="password" placeholder="Current password" value={pwdForm.current} onChange={(e) => setPwdForm((p) => ({ ...p, current: e.target.value }))} />
          <Input required type="password" placeholder="New password (min 8 chars)" value={pwdForm.next} onChange={(e) => setPwdForm((p) => ({ ...p, next: e.target.value }))} />
          <Input required type="password" placeholder="Confirm new password" value={pwdForm.confirm} onChange={(e) => setPwdForm((p) => ({ ...p, confirm: e.target.value }))} />
        </form>
      </Modal>
    </header>
  );
}

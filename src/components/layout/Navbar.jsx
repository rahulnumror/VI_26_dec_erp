import React, { useState, useEffect, useCallback, useRef } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useTheme } from '../../context/ThemeContext';
import { useFeedback, Modal, Button, Input } from '../ui';
import { getDefaultLandingTab, isSuperAdmin } from '../../utils/rbac';
import api from '../../services/api';

const DEFAULT_ACCOUNTS = [
  { label: 'Executive Admin (ADMIN)', email: 'admin@soilexlifescience.com', role: 'ADMIN' },
  { label: 'Platform Developer (DEVELOPER)', email: 'dev@soilexlifescience.com', role: 'DEVELOPER' },
  { label: 'Priya Nair (HR)', email: 'priya.n@soilexlifescience.com', role: 'HR' },
  { label: 'Rajesh Sharma (QC)', email: 'rajesh.s@soilexlifescience.com', role: 'QC' },
  { label: 'Hoàng Minh (OPERATIONS)', email: 'operations@ivicl.com', role: 'OPERATIONS' },
  { label: 'Vũ Quốc Khánh (CFO)', email: 'cfo@ivicl.com', role: 'CFO' },
  { label: 'Minh Anh (SALES)', email: 'sales@ivicl.com', role: 'SALES' },
  { label: 'Vũ Thị Hoan (EMPLOYEE)', email: 'hoan.vu@soilexlifescience.com', role: 'EMPLOYEE' },
];

export default function Navbar({
  activeTab,
  currentModule,
  onSelectModule,
  onOpenSearch,
  isSidebarCollapsed,
  onToggleSidebar,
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
  const { user, authConfig, switchUser, logout, hasPermission } = useAuth();
  const { density, toggleDensity } = useTheme();
  const feedback = useFeedback();
  const canSwitchAccount = Boolean(authConfig?.allowDemoSwitch || isSuperAdmin(user));
  const canQuickCreate = hasPermission('QUICK_CREATE_ACCESS');
  const canInbox = hasPermission('APPROVAL_INBOX_ACCESS');
  const { currencies, displayCurrency, setDisplayCurrency, syncRates, syncing, getRate, baseCurrency } = useCurrency();

  const [showDevMenu, setShowDevMenu] = useState(false);
  const [showQuickMenu, setShowQuickMenu] = useState(false);
  const [showPwdModal, setShowPwdModal] = useState(false);
  const [pwdForm, setPwdForm] = useState({ current: '', next: '', confirm: '' });
  const [pwdMsg, setPwdMsg] = useState(null);
  const [availableAccounts, setAvailableAccounts] = useState(DEFAULT_ACCOUNTS);
  const [isSwitching, setIsSwitching] = useState(false);

  const devMenuRef = useRef(null);
  const quickMenuRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (devMenuRef.current && !devMenuRef.current.contains(e.target)) setShowDevMenu(false);
      if (quickMenuRef.current && !quickMenuRef.current.contains(e.target)) setShowQuickMenu(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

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
          data.map((u) => {
            const roleUpper = (u.role || 'EMPLOYEE').toUpperCase();
            const secRoles = u.secondary_roles ? `+${u.secondary_roles}` : '';
            const statusTag = String(u.status || 'ACTIVE').toUpperCase() === 'INACTIVE' ? ' [INACTIVE]' : '';
            return {
              label: `${u.name} (${roleUpper}${secRoles})${statusTag}`,
              email: u.email,
              role: u.role,
            };
          })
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

  const handleSwitchAccount = async (e) => {
    const targetEmail = e.target.value;
    if (!targetEmail || targetEmail === user?.email) return;
    setIsSwitching(true);
    try {
      const res = await switchUser(targetEmail);
      if (res?.success) {
        onSelectModule(getDefaultLandingTab(res.user));
      }
    } finally {
      setIsSwitching(false);
    }
  };

  const displayName = user?.fullName || user?.name || user?.email?.split('@')[0] || 'User';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'U';
  const readableModule = String(currentModule || 'WORKSPACE')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bErp\b/g, 'ERP')
    .replace(/\bHr\b/g, 'HR')
    .replace(/\bGl\b/g, 'GL')
    .replace(/\bSop\b/g, 'SOP');

  return (
    <header
      style={{ backgroundColor: 'var(--erp-navbar-bg)', borderColor: 'var(--erp-border)', height: 'var(--erp-topbar-h)' }}
      className="sticky top-0 z-40 backdrop-blur-xl border-b px-4 sm:px-5 flex items-center justify-between gap-3 min-w-0 w-full max-w-full transition-colors"
    >
      {/* ─── LEFT: History Back/Forward, Crisp Page Title & Command Search ─── */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {(onGoBack || onGoForward) && (
          <div
            className="inline-flex items-center rounded-[8px] border shrink-0 overflow-hidden"
            style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
          >
            <button
              type="button"
              onClick={onGoBack}
              disabled={!canGoBack}
              title="Back (Alt+←)"
              aria-label="Go back"
              className="p-1.5 hover:bg-[var(--erp-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              style={{ color: 'var(--erp-text)' }}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="w-[1px] h-4" style={{ backgroundColor: 'var(--erp-border)' }} />
            <button
              type="button"
              onClick={onGoForward}
              disabled={!canGoForward}
              title="Forward (Alt+→)"
              aria-label="Go forward"
              className="p-1.5 hover:bg-[var(--erp-surface)] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
              style={{ color: 'var(--erp-text)' }}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="min-w-0 hidden sm:flex items-center gap-2 shrink-0">
          <h1
            className="text-[13px] font-bold tracking-tight whitespace-nowrap"
            style={{ color: 'var(--erp-text)' }}
          >
            {readableModule}
          </h1>
          {canDev && devMode && (
            <span className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-700 border border-violet-200 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-pulse" />
              Dev Mode
            </span>
          )}
        </div>

        {/* Clean Global Search Trigger (crisp icon below 1400px, full pill on wide screens) */}
        {onOpenSearch && (
          <>
            <button
              type="button"
              onClick={onOpenSearch}
              title="Search ERP records and modules (Cmd+K)"
              aria-label="Open global search"
              className="min-[1400px]:hidden inline-flex items-center justify-center w-8 h-8 rounded-[7px] border bg-slate-50/80 hover:bg-white text-slate-500 transition-colors shrink-0"
              style={{ borderColor: 'var(--erp-border)' }}
            >
              <Search className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenSearch}
              title="Search ERP records and modules (Cmd+K)"
              className="hidden min-[1400px]:flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border bg-slate-50/80 hover:bg-white text-xs text-slate-400 hover:text-slate-600 transition-all min-w-[160px] w-full max-w-[220px] ml-1"
              style={{ borderColor: 'var(--erp-border)' }}
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate text-[11.5px]">Search records…</span>
              </span>
              <kbd className="text-[10px] font-mono bg-white border border-slate-200 rounded px-1.5 py-0.5 text-slate-400 shrink-0">
                ⌘K
              </kbd>
            </button>
          </>
        )}

        {/* Global + New Quick-Create Button (gated by QUICK_CREATE_ACCESS) */}
        {canQuickCreate && (
          <div className="relative shrink-0" ref={quickMenuRef}>
            <button
              type="button"
              onClick={() => setShowQuickMenu((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={showQuickMenu}
              title="Quick-create a record from anywhere"
              style={{ backgroundColor: 'var(--erp-primary)', color: '#ffffff' }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[7px] text-[11.5px] font-bold hover:opacity-90 transition-opacity shadow-xs shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline">New</span>
            </button>
            {showQuickMenu && (
              <div
                role="menu"
                style={{
                  backgroundColor: 'var(--erp-surface)',
                  borderColor: 'var(--erp-border)',
                  boxShadow: '0 14px 36px rgba(15, 23, 42, 0.16)',
                }}
                className="absolute left-0 top-full mt-2 w-56 rounded-[10px] border p-1.5 z-50"
              >
                <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                  Quick Create
                </div>
                {[
                  { label: 'Sales Order', tab: 'finance', subTab: 'sales_orders', icon: FileText },
                  { label: 'Commercial Invoice', tab: 'finance', subTab: 'invoices', icon: Receipt },
                  { label: 'Purchase Order', tab: 'procurement', subTab: 'purchase_orders', icon: ShoppingCart },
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
                        setShowQuickMenu(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[7px] text-xs font-medium hover:bg-[var(--erp-surface-muted)] transition-colors text-left"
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
      </div>

      {/* ─── RIGHT: Calm, Business-Focused Controls ─── */}
      <div className="flex items-center gap-2 shrink-0 relative z-10 bg-transparent">
        {/* Unified Approval & Alerts Inbox Bell (gated by APPROVAL_INBOX_ACCESS) */}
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
            className="relative inline-flex items-center justify-center p-1.5 rounded-[7px] border hover:bg-[var(--erp-surface-muted)] transition-colors shrink-0"
          >
            <Bell className="w-3.5 h-3.5" />
            {inboxCount > 0 && (
              <span
                style={{ backgroundColor: '#ef4444', color: '#ffffff' }}
                className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full text-[9.5px] font-bold flex items-center justify-center tabular-nums leading-none"
              >
                {inboxCount > 99 ? '99+' : inboxCount}
              </span>
            )}
          </button>
        )}

        {/* Currency Pill */}
        <div
          className="relative hidden md:flex items-center gap-1 rounded-lg border bg-slate-50/70 px-2 py-1"
          style={{ borderColor: 'var(--erp-border)' }}
        >
          <Coins className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <select
            value={displayCurrency}
            onChange={(e) => setDisplayCurrency(e.target.value)}
            aria-label="Display Currency"
            title={
              displayCurrency === baseCurrency
                ? `Base currency: ${baseCurrency}`
                : `1 ${baseCurrency} = ${getRate(baseCurrency, displayCurrency).toFixed(4)} ${displayCurrency}`
            }
            className="text-[11px] font-bold bg-transparent text-slate-700 focus:outline-none cursor-pointer"
          >
            {currencies.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleSyncFx}
            disabled={syncing}
            title="Sync live FX rates"
            className="p-0.5 rounded hover:bg-[var(--erp-surface-muted)] disabled:opacity-50"
            style={{ color: 'var(--erp-text-muted)' }}
          >
            <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Density Toggle (Cozy / Compact layout spacing across tables & cards) */}
        <button
          type="button"
          onClick={toggleDensity}
          title={
            density === 'compact'
              ? 'Compact view active — click to switch to Cozy spacing'
              : 'Cozy view active — click to switch to Compact spacing'
          }
          aria-label="Toggle table density"
          style={{
            backgroundColor: density === 'compact' ? 'var(--erp-primary-soft)' : 'transparent',
            color: density === 'compact' ? 'var(--erp-primary-text)' : 'var(--erp-text-muted)',
            borderColor: density === 'compact' ? 'var(--erp-primary)' : 'var(--erp-border)',
          }}
          className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1.5 rounded-[6px] border text-[11px] font-semibold hover:bg-[var(--erp-surface-muted)] transition-colors shrink-0"
        >
          {density === 'compact' ? <Rows3 className="w-3.5 h-3.5" /> : <AlignJustify className="w-3.5 h-3.5" />}
          <span className="hidden 2xl:inline">{density === 'compact' ? 'Compact' : 'Cozy'}</span>
        </button>

        {/* Dev Mode Menu — STRICTLY visible only to Admin & Developer roles */}
        {canDev && (
          <div className="relative shrink-0" ref={devMenuRef}>
            <button
              type="button"
              onClick={() => setShowDevMenu((v) => !v)}
              title="Developer Tools & Low-Code Mode"
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-all ${
                devMode
                  ? 'bg-violet-50 border-violet-300 text-violet-800 shadow-2xs'
                  : 'bg-slate-50/70 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Code2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Dev</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${devMode ? 'bg-violet-500' : 'bg-slate-300'}`}
              />
            </button>

            {showDevMenu && (
              <div
                style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}
                className="absolute right-0 mt-2 w-60 rounded-xl border shadow-xl p-2 z-50 space-y-1"
              >
                <div className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-50/90 border border-slate-100">
                  <div>
                    <div className="text-[11px] font-bold text-slate-800">Developer Mode</div>
                    <div className="text-[10px] text-slate-500">Show builder &amp; docs in sidebar</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleDevMode && onToggleDevMode(!devMode)}
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                      devMode ? 'bg-violet-600 justify-end' : 'bg-slate-300 justify-start'
                    }`}
                    aria-label="Toggle Developer Mode"
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                  </button>
                </div>

                <div className="pt-1 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectModule('builder');
                      setShowDevMenu(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-semibold transition-colors ${
                      activeTab === 'builder'
                        ? 'bg-violet-50 text-violet-800'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Blocks className="w-4 h-4 text-violet-600 shrink-0" />
                    <div>
                      <div>Low-Code Builder</div>
                      <div className="text-[10px] font-normal text-slate-400">Forms, workflows &amp; buttons</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectModule('docs');
                      setShowDevMenu(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-semibold transition-colors ${
                      activeTab === 'docs'
                        ? 'bg-violet-50 text-violet-800'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <BookOpen className="w-4 h-4 text-sky-600 shrink-0" />
                    <div>
                      <div>Docs &amp; SOP Center</div>
                      <div className="text-[10px] font-normal text-slate-400">Guides, specs &amp; change log</div>
                    </div>
                  </button>

                  {isSuperAdmin(user) && (
                    <button
                      type="button"
                      onClick={() => {
                        onSelectModule('settings_studio');
                        setShowDevMenu(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-semibold transition-colors ${
                        activeTab === 'settings_studio'
                          ? 'bg-sky-50 text-sky-800'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Settings className="w-4 h-4 text-slate-500 shrink-0" />
                      <div>
                        <div>Settings Studio</div>
                        <div className="text-[10px] font-normal text-slate-400">Branding, modules &amp; PDFs</div>
                      </div>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Subtle Role Switcher (Demo / Super Admin only) */}
        {canSwitchAccount && (
          <div className="relative hidden xl:block shrink-0">
            <select
              value={user?.email || ''}
              onChange={handleSwitchAccount}
              disabled={isSwitching}
              aria-label="Switch Account"
              className="text-[11px] font-semibold text-slate-700 bg-slate-50/70 hover:bg-white border rounded-lg px-2.5 py-1.5 pr-6 focus:outline-none cursor-pointer appearance-none max-w-[190px] truncate"
              style={{ borderColor: 'var(--erp-border)' }}
            >
              {availableAccounts.map((acc) => (
                <option key={acc.email} value={acc.email}>
                  {acc.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        )}

        {/* User Divider + Clean Profile Chip */}
        <div className="h-5 w-px bg-slate-200 hidden sm:block mx-0.5" />

        <button
          type="button"
          onClick={() => onSelectModule(getDefaultLandingTab(user))}
          className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-slate-100/80 transition-colors shrink-0"
          title={`${displayName} (${user?.role || 'USER'})`}
        >
          <span
            className="w-7 h-7 rounded-full text-white text-[10px] font-extrabold flex items-center justify-center shrink-0 shadow-xs"
            style={{ backgroundColor: 'var(--erp-primary)' }}
          >
            {initials}
          </span>
          <div className="hidden lg:flex flex-col text-left leading-tight">
            <span className="text-[11px] font-bold text-slate-800 max-w-[120px] truncate">
              {displayName}
            </span>
            <span className="text-[9.5px] font-semibold text-slate-400 uppercase tracking-wide">
              {user?.role || 'USER'}
            </span>
          </div>
        </button>

        {/* Change Password */}
        <button
          type="button"
          onClick={() => { setPwdForm({ current: '', next: '', confirm: '' }); setPwdMsg(null); setShowPwdModal(true); }}
          title="Change My Password"
          className="p-1.5 text-slate-400 hover:text-sky-700 hover:bg-sky-50 rounded-lg transition-colors shrink-0"
        >
          <KeyRound className="w-4 h-4" />
        </button>

        {/* Sign Out */}
        <button
          type="button"
          onClick={logout}
          title="Sign Out"
          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0"
        >
          <LogOut className="w-4 h-4" />
        </button>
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

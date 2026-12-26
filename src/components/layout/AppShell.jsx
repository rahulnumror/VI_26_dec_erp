import React, { useState, useEffect } from 'react';
import Sidebar from './Sidebar';
import Navbar from './Navbar';
import MainDashboard from '../dashboard/MainDashboard';
import ImportDashboard from '../dashboard/ImportDashboard';
import HrDashboard from '../hr/HrDashboard';
import EmployeeList from '../employees/EmployeeList';
import TradeView from '../trade/TradeView';
import RealtimeCalendar from '../calendar/RealtimeCalendar';
import ProductCatalog from '../products/ProductCatalog';
import PartnersView from '../partners/PartnersView';
import AttendanceView from '../attendance/AttendanceView';
import PayrollView from '../payroll/PayrollView';
import TodoPlanner from '../workspace/TodoPlanner';
import ReportsView from '../analytics/ReportsView';
import MastersAdminView from '../admin/MastersAdminView';
import UserManagementView from '../admin/UserManagementView';
import SettingsStudioView from '../admin/SettingsStudioView';
import LowCodeStudioView from '../admin/LowCodeStudioView';
import CustomAppRunnerView from '../apps/CustomAppRunnerView';
import DocsCenterView from '../docs/DocsCenterView';
import api from '../../services/api';
import { useBusinessConfig } from '../../context/BusinessConfigContext';
import RecruitmentView from '../recruitment/RecruitmentView';
import PerformanceView from '../performance/PerformanceView';
import EmployeePortal from '../portal/EmployeePortal';
import { useAuth } from '../../context/AuthContext';
import { getDefaultLandingTab, canUseDevMode } from '../../utils/rbac';
import ErrorBoundary from '../common/ErrorBoundary';
import ProcurementView from '../procurement/ProcurementView';
import FinanceView from '../finance/FinanceView';
import AssetManagement from '../assets/AssetManagement';
import WarehouseInventory from '../inventory/WarehouseInventory';
import OrderExecutionView from '../operations/OrderExecutionView';
import CustomsClearanceView from '../customs/CustomsClearanceView';
import ProformaInvoiceView from '../trade/ProformaInvoiceView';
import TransactionsView from '../transactions/TransactionsView';
import AccountsView from '../accounts/AccountsView';
import DriverEntryView from '../operations/DriverEntryView';
import AiCopilotDrawer from '../copilot/AiCopilotDrawer';
import CommandPalette from './CommandPalette';
import ApprovalInboxDrawer from './ApprovalInboxDrawer';
import RecordQuickViewDrawer from './RecordQuickViewDrawer';
import { Sparkles } from 'lucide-react';

export default function AppShell() {
  const { user, normalizedRole, permissions, canAccessTab, hasPermission } = useAuth();
  const { branding, isModuleEnabled, getMenuLabel } = useBusinessConfig();
  const [activeTab, setActiveTab] = useState(() => getDefaultLandingTab(user));
  const [activeSubTab, setActiveSubTab] = useState(null);
  const inferLensFromRole = (role) => {
    const r = String(role || '').toUpperCase();
    if (r === 'SALES') return 'SALES';
    if (r === 'PURCHASE' || r === 'IMPORT_PURCHASE') return 'PROCUREMENT';
    if (r === 'ACCOUNTANT' || r === 'CFO' || r === 'ACCOUNT_PAYMENT' || r === 'ACCOUNT_EXPENSE') return 'FINANCE';
    if (r === 'WAREHOUSE_MANAGER' || r === 'OPERATIONS') return 'WAREHOUSE';
    return 'EXECUTIVE';
  };
  const [dashboardLens, setDashboardLens] = useState(() => inferLensFromRole(normalizedRole));
  const [historyState, setHistoryState] = useState(() => ({
    items: [{ tab: getDefaultLandingTab(user), subTab: null }],
    index: 0,
  }));
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 1200;
    }
    return false;
  });
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  const [isInboxOpen, setIsInboxOpen] = useState(false);
  const [inboxCount, setInboxCount] = useState(0);
  const [previewTarget, setPreviewTarget] = useState(null);
  const [publishedApps, setPublishedApps] = useState([]);
  const canDev = canUseDevMode(user);
  const canInbox = hasPermission('APPROVAL_INBOX_ACCESS');
  const recentKey = `erp_recent_tabs_v1_${user?.id || user?.email || 'default'}`;
  const [recentTabs, setRecentTabs] = useState(() => {
    try {
      const raw = localStorage.getItem(recentKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!user || !canInbox) {
      setInboxCount(0);
      return;
    }
    let mounted = true;
    api.getApprovalInbox().then((res) => {
      if (mounted && res && typeof res.total === 'number') setInboxCount(res.total);
    });
    return () => { mounted = false; };
  }, [user?.id, canInbox]);

  useEffect(() => {
    const onOpenDrawer = (e) => {
      if (e?.detail?.entityType && e?.detail?.entityId) {
        setPreviewTarget({ entityType: e.detail.entityType, entityId: e.detail.entityId });
      }
    };
    window.addEventListener('erp:open_record_drawer', onOpenDrawer);
    return () => window.removeEventListener('erp:open_record_drawer', onOpenDrawer);
  }, []);

  useEffect(() => {
    if (!user) {
      setPublishedApps([]);
      return;
    }
    let active = true;
    const loadPub = async () => {
      const list = await api.listPublishedApps();
      if (active) setPublishedApps(Array.isArray(list) ? list : []);
    };
    loadPub();
    const onPubUpdate = () => loadPub();
    window.addEventListener('erp:published_apps_updated', onPubUpdate);
    return () => {
      active = false;
      window.removeEventListener('erp:published_apps_updated', onPubUpdate);
    };
  }, [user?.id, user?.role, user?.secondary_roles, user?.status]);
  const [devMode, setDevMode] = useState(() => {
    try {
      return localStorage.getItem('erp_dev_mode_enabled') === 'true';
    } catch {
      return false;
    }
  });
  const effectiveDevMode = canDev && devMode;

  const handleToggleDevMode = (nextVal) => {
    if (!canDev) return;
    const val = typeof nextVal === 'boolean' ? nextVal : !devMode;
    setDevMode(val);
    try {
      localStorage.setItem('erp_dev_mode_enabled', val ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    const onGlobalKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j' && isModuleEnabled('ai_copilot')) {
        e.preventDefault();
        setIsCopilotOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        setIsSidebarCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024 && !isSidebarCollapsed) {
        setIsSidebarCollapsed(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isSidebarCollapsed]);

  useEffect(() => {
    setDashboardLens(inferLensFromRole(normalizedRole));
    if (user && !canAccessTab(activeTab)) {
      setActiveTab(getDefaultLandingTab(user));
      setActiveSubTab(null);
    }
  }, [user?.id, user?.role, user?.secondary_roles, user?.status]);

  const handleSelectTab = (tab, subTab = null) => {
    if ((tab === 'docs' || tab === 'builder') && canDev && !devMode) {
      handleToggleDevMode(true);
    }
    setActiveTab(tab);
    setActiveSubTab(subTab);
    setHistoryState((prev) => {
      const sliced = prev.items.slice(0, prev.index + 1);
      const last = sliced[sliced.length - 1];
      if (last && last.tab === tab && (last.subTab || null) === (subTab || null)) {
        return prev;
      }
      const nextItems = [...sliced, { tab, subTab }].slice(-30);
      return { items: nextItems, index: nextItems.length - 1 };
    });
    if (tab) {
      setRecentTabs((prev) => {
        const next = [tab, ...prev.filter((t) => t !== tab)].slice(0, 5);
        try { localStorage.setItem(recentKey, JSON.stringify(next)); } catch {}
        return next;
      });
    }
  };

  const canGoBack = historyState.index > 0;
  const canGoForward = historyState.index < historyState.items.length - 1;

  const handleGoBack = () => {
    setHistoryState((prev) => {
      if (prev.index <= 0) return prev;
      const nextIdx = prev.index - 1;
      const entry = prev.items[nextIdx];
      if (entry) {
        setActiveTab(entry.tab);
        setActiveSubTab(entry.subTab || null);
      }
      return { ...prev, index: nextIdx };
    });
  };

  const handleGoForward = () => {
    setHistoryState((prev) => {
      if (prev.index >= prev.items.length - 1) return prev;
      const nextIdx = prev.index + 1;
      const entry = prev.items[nextIdx];
      if (entry) {
        setActiveTab(entry.tab);
        setActiveSubTab(entry.subTab || null);
      }
      return { ...prev, index: nextIdx };
    });
  };

  useEffect(() => {
    const onAltArrow = (e) => {
      if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleGoBack();
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleGoForward();
      }
    };
    window.addEventListener('keydown', onAltArrow);
    return () => window.removeEventListener('keydown', onAltArrow);
  }, []);

  const formatSubTabLabel = (subTab) => {
    if (!subTab) return '';
    return String(subTab)
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(/\b(Pi|Po|Qc|Bl|Awb|Hr|Bi|Wh|Gl|Ar|Ap|Grn|F&F|Sop|Iam|Erp)\b/gi, (m) => m.toUpperCase());
  };

  const getModuleTitle = (tab) => {
    if (String(tab || '').startsWith('custom_app:')) {
      const ekey = String(tab).slice('custom_app:'.length);
      const hit = publishedApps.find((a) => a.entity_key === ekey);
      return hit?.label || formatSubTabLabel(ekey);
    }
    const custom = branding?.menu_labels?.[tab];
    if (custom && String(custom).trim()) return String(custom).trim();
    const lensTitles = {
      EXECUTIVE: 'Executive Overview',
      SALES: 'Sales Overview',
      PROCUREMENT: 'Procurement Overview',
      FINANCE: 'Finance Overview',
      WAREHOUSE: 'Warehouse Overview',
    };
    switch (tab) {
      case 'employee_portal': return 'Self-Service Portal';
      case 'main': return lensTitles[dashboardLens] || 'Executive Overview';
      case 'import_dashboard': return 'Import Dashboard';
      case 'hr_dashboard':
      case 'hr_dashboard_tab': return 'HR Dashboard';
      case 'employees': return 'Employee Directory';
      case 'export': return 'Export Ops';
      case 'procurement': return 'Procurement';
      case 'finance':
      case 'sales_orders': return 'Finance & GL';
      case 'import': return 'Import Ops';
      case 'transactions': return 'Transactions';
      case 'accounts': return 'Accounts';
      case 'proforma_invoice': return 'Proforma Invoices';
      case 'attendance': return 'Attendance & Leave';
      case 'payroll': return 'Payroll';
      case 'assets': return 'Assets';
      case 'inventory': return 'Inventory';
      case 'operations': return 'Operations';
      case 'customs_clearance': return 'Customs Clearance';
      case 'buyers': return 'Buyers & Consignees';
      case 'suppliers': return 'Suppliers';
      case 'brokers': return 'Trade Brokers';
      case 'products': return 'Product Catalog';
      case 'masters': return 'System Masters';
      case 'reports': return 'Reports & BI';
      case 'visits': return 'Client Visits';
      case 'driver_entry': return 'Fleet & Haulage';
      case 'todo': return 'Tasks & Board';
      case 'next_7_days': return 'Next 7 Days';
      case 'calendar': return 'Calendar';
      case 'my_day': return 'My Day';
      case 'workspace': return 'Workspace';
      case 'user_mgmt': return 'User Management';
      case 'settings_studio': return 'Settings Studio';
      case 'builder': return 'Low-Code Builder';
      case 'docs': return 'Docs & SOP';
      case 'recruitment': return 'Recruitment';
      case 'performance': return 'Performance';
      default: return branding?.company_name || 'Workspace';
    }
  };

  const renderContent = () => {
    if (String(user?.status || 'ACTIVE').toUpperCase() === 'INACTIVE') {
      return (
        <div className="p-8 max-w-xl mx-auto my-12 bg-white rounded-xl border border-rose-200 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center mx-auto text-xl font-bold">
            ⛔
          </div>
          <h2 className="text-base font-bold text-slate-900 uppercase tracking-wide">
            Account Inactive (Status: No)
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            User <strong>{user?.name}</strong> (<code>{user?.email}</code> • Assigned Role: <strong>{normalizedRole}</strong>) is currently marked <strong>INACTIVE</strong>. All ERP module permissions are suspended until an <strong>ADMIN</strong> sets Status to <strong>ACTIVE</strong> in <strong>User Management → Users</strong>.
          </p>
        </div>
      );
    }

    const isCustomAppTab = String(activeTab || '').startsWith('custom_app:');
    if (!isCustomAppTab && !canAccessTab(activeTab)) {
      const safeLanding = getDefaultLandingTab(user);
      return (
        <div className="p-8 max-w-xl mx-auto my-12 bg-white rounded-xl border border-amber-200 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto text-xl font-bold">
            🔒
          </div>
          <h2 className="text-base font-bold text-slate-900 uppercase tracking-wide">
            Role-Based Access Restriction
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Your active role (<strong>{normalizedRole}</strong> • Department: <strong>{user?.department || 'General'}</strong>,{' '}
            <span className="font-mono">{permissions?.length || 0}</span> permission(s)) does not authorize access to{' '}
            <strong className="uppercase">{getModuleTitle(activeTab)}</strong>. Contact an <strong>ADMIN</strong> in{' '}
            <strong>User Management → Roles</strong> to grant permissions for this module.
          </p>
          <div className="flex items-center justify-center space-x-3 pt-2">
            <button
              onClick={() => handleSelectTab(safeLanding)}
              className="px-4 py-2 bg-[#1E40AF] hover:bg-blue-800 text-white rounded-lg text-xs font-bold transition-colors shadow-sm"
            >
              Open My Department Workspace
            </button>
            <button
              onClick={() => handleSelectTab('employee_portal')}
              className="px-4 py-2 border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold transition-colors"
            >
              Self-Service Portal
            </button>
          </div>
        </div>
      );
    }

    if (!isCustomAppTab && activeTab !== 'docs' && activeTab !== 'builder' && activeTab !== 'settings_studio' && activeTab !== 'user_mgmt' && activeTab !== 'masters' && activeTab !== 'main' && activeTab !== 'employee_portal') {
      const tabToModuleFlag = {
        import_dashboard: 'import_dashboard',
        import: 'import',
        export: 'export',
        proforma_invoice: 'proforma_invoice',
        procurement: 'procurement',
        operations: 'operations',
        customs_clearance: 'customs_clearance',
        inventory: 'inventory',
        finance: 'finance',
        sales_orders: 'finance',
        transactions: 'transactions',
        accounts: 'accounts',
        products: 'products',
        buyers: 'partners',
        suppliers: 'partners',
        brokers: 'partners',
        hr_dashboard: 'hr',
        hr_dashboard_tab: 'hr',
        employees: 'hr',
        attendance: 'hr',
        payroll: 'payroll',
        assets: 'assets',
        performance: 'performance',
        recruitment: 'recruitment',
        reports: 'reports',
        visits: 'visits',
        driver_entry: 'driver_entry',
        todo: 'workspace',
        my_day: 'workspace',
        next_7_days: 'workspace',
        workspace: 'workspace',
        calendar: 'calendar',
      };
      const modFlag = tabToModuleFlag[activeTab];
      if (modFlag && !isModuleEnabled(modFlag)) {
        return (
          <div className="p-8 max-w-xl mx-auto my-12 rounded-xl border text-center space-y-3" style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)' }}>
            <h2 className="text-base font-bold uppercase tracking-wide" style={{ color: 'var(--erp-text)' }}>
              Module Disabled
            </h2>
            <p className="text-xs" style={{ color: 'var(--erp-text-muted)' }}>
              The <strong>{modFlag.replace(/_/g, ' ')}</strong> module is currently turned off in <strong>Settings Studio → Modules &amp; HR Quotas</strong>.
            </p>
            <button
              type="button"
              onClick={() => handleSelectTab('settings_studio')}
              className="px-4 py-2 text-white rounded-lg text-xs font-bold"
              style={{ backgroundColor: 'var(--erp-primary)' }}
            >
              Open Settings Studio
            </button>
          </div>
        );
      }
    }

    if (isCustomAppTab) {
      return <CustomAppRunnerView entityKey={String(activeTab).slice('custom_app:'.length)} />;
    }

    switch (activeTab) {
      case 'employee_portal':
        return <EmployeePortal onNavigate={handleSelectTab} />;
      case 'calendar':
        return <RealtimeCalendar />;
      case 'main':
        return <MainDashboard onNavigate={handleSelectTab} onLensChange={setDashboardLens} />;
      case 'import_dashboard':
        return <ImportDashboard onNavigate={handleSelectTab} />;
      case 'hr_dashboard':
      case 'hr_dashboard_tab':
        return <HrDashboard onNavigate={handleSelectTab} />;
      case 'employees':
        return <EmployeeList />;
      case 'export':
        return <TradeView type="export" initialTab={activeSubTab} />;
      case 'procurement':
        return <ProcurementView initialSubTab={activeSubTab} />;
      case 'finance':
      case 'sales_orders':
        return <FinanceView initialSubTab={activeSubTab} />;
      case 'import':
        return <TradeView type="import" initialTab={activeSubTab} />;
      case 'proforma_invoice':
        return <ProformaInvoiceView initialTab={activeSubTab} />;
      case 'transactions':
        return <TransactionsView initialTab={activeSubTab} />;
      case 'accounts':
        return <AccountsView initialTab={activeSubTab} />;
      case 'products':
        return <ProductCatalog />;
      case 'buyers':
        return <PartnersView defaultType="BUYER" />;
      case 'suppliers':
        return <PartnersView defaultType="SUPPLIER" />;
      case 'brokers':
        return <PartnersView defaultType="BROKER" />;
      case 'attendance':
        return <AttendanceView />;
      case 'payroll':
        return <PayrollView />;
      case 'assets':
        return <AssetManagement />;
      case 'inventory':
        return <WarehouseInventory initialTab={activeSubTab} />;
      case 'operations':
        return <OrderExecutionView initialTab={activeSubTab} />;
      case 'customs_clearance':
        return <CustomsClearanceView initialOpenId={activeSubTab} />;
      case 'todo':
      case 'next_7_days':
      case 'workspace':
        return <TodoPlanner isMyDay={false} />;
      case 'my_day':
        return <TodoPlanner isMyDay={true} />;
      case 'reports':
        return <ReportsView isVisits={false} initialSubTab={activeSubTab} />;
      case 'visits':
        return <ReportsView isVisits={true} initialSubTab={activeSubTab} />;
      case 'driver_entry':
        return <DriverEntryView />;
      case 'masters':
        return <MastersAdminView viewType="masters" initialTab={activeSubTab} />;
      case 'user_mgmt':
        return <UserManagementView initialSubTab={activeSubTab || 'permissions'} onSwitchSuccess={(u) => handleSelectTab(getDefaultLandingTab(u))} />;
      case 'settings_studio':
        return <SettingsStudioView />;
      case 'builder':
        return <LowCodeStudioView onNavigate={handleSelectTab} />;
      case 'docs':
        return <DocsCenterView onNavigate={handleSelectTab} />;
      case 'recruitment':
        return <RecruitmentView onNavigate={handleSelectTab} />;
      case 'performance':
        return <PerformanceView onNavigate={handleSelectTab} />;
      default:
        return <MainDashboard onNavigate={handleSelectTab} />;
    }
  };

  return (
    <div style={{ backgroundColor: 'var(--erp-bg)' }} className="min-h-screen flex w-full max-w-full overflow-x-clip transition-colors duration-200">
      {/* Sidebar Navigation */}
      <Sidebar 
        activeTab={activeTab}
        activeSubTab={activeSubTab}
        onSelectTab={handleSelectTab}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        canDev={canDev}
        devMode={effectiveDevMode}
        publishedApps={publishedApps}
        recentTabs={recentTabs}
      />

      {/* Main Content Area — exact viewport remainder so horizontal bars & Tabs never overflow */}
      <div
        style={{
          marginLeft: isSidebarCollapsed ? '72px' : '258px',
          width: isSidebarCollapsed ? 'calc(100% - 72px)' : 'calc(100% - 258px)',
        }}
        className="flex flex-col min-h-screen min-w-0 max-w-full overflow-x-clip transition-all duration-300"
      >
        <Navbar 
          activeTab={activeTab}
          currentModule={getModuleTitle(activeTab)}
          subLabel={formatSubTabLabel(activeSubTab)}
          onSelectModule={handleSelectTab}
          onOpenSearch={() => setIsPaletteOpen(true)}
          canDev={canDev}
          devMode={effectiveDevMode}
          onToggleDevMode={handleToggleDevMode}
          onOpenInbox={() => setIsInboxOpen(true)}
          inboxCount={inboxCount}
          canGoBack={canGoBack}
          canGoForward={canGoForward}
          onGoBack={handleGoBack}
          onGoForward={handleGoForward}
        />

        <main className="flex-1 min-w-0 w-full max-w-full overflow-x-clip">
          <ErrorBoundary
            key={`${activeTab}-${activeSubTab || 'root'}`}
            fallbackMessage="An unexpected issue occurred while rendering this module. You can reload or navigate back to the home overview."
            onNavigateHome={() => handleSelectTab(getDefaultLandingTab(user))}
          >
            {renderContent()}
          </ErrorBoundary>
        </main>
      </div>

      {/* Floating AI Copilot Trigger Pill (controlled by Settings Studio module flag) */}
      {isModuleEnabled('ai_copilot') && (
      <div className="fixed bottom-5 right-5 z-40 no-print">
        <button
          onClick={() => setIsCopilotOpen(true)}
          style={{ background: 'linear-gradient(135deg, var(--erp-primary-hover) 0%, var(--erp-primary) 100%)' }}
          className="group flex items-center space-x-2.5 px-4 py-2.5 text-white rounded-full shadow-lg hover:shadow-xl hover:scale-105 transition-all border border-sky-300/40"
          title="Open Executive AI Copilot"
        >
          <div className="w-6 h-6 rounded-full bg-amber-400/20 text-amber-300 flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5 animate-pulse" />
          </div>
          <div className="flex flex-col text-left">
            <span className="text-xs font-bold tracking-wide flex items-center gap-1.5">
              {branding?.company_short_name || 'ERP'} Copilot
              <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-400/20 text-amber-300 font-mono font-normal">
                AI
              </span>
            </span>
            <span className="text-[9px] text-blue-200">
              {user?.role === 'ADMIN' ? 'Executive Clearance' : `${user?.role || 'User'} Scope`}
            </span>
          </div>
        </button>
      </div>
      )}

      {/* AI Copilot Drawer */}
      <AiCopilotDrawer
        isOpen={isCopilotOpen}
        onClose={() => setIsCopilotOpen(false)}
        onNavigate={handleSelectTab}
        onOpenInbox={() => setIsInboxOpen(true)}
      />

      {/* Global ERP Command Palette (Cmd+K / Ctrl+K) */}
      <CommandPalette
        open={isPaletteOpen}
        onClose={() => setIsPaletteOpen(false)}
        onSelect={handleSelectTab}
        canDev={canDev}
        publishedApps={publishedApps}
      />

      {/* Unified Approval & Alerts Inbox Drawer */}
      <ApprovalInboxDrawer
        isOpen={isInboxOpen}
        onClose={() => setIsInboxOpen(false)}
        onNavigate={handleSelectTab}
        onOpenPreview={(t) => setPreviewTarget(t)}
        onInboxChanged={(cnt) => setInboxCount(cnt)}
      />

      {/* Slide-Over Record Quick-View Drawer with Embedded Activity Timeline */}
      <RecordQuickViewDrawer
        target={previewTarget}
        onClose={() => setPreviewTarget(null)}
        onNavigate={handleSelectTab}
      />
    </div>
  );
}

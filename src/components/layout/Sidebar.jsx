import React, { useState, useEffect } from 'react';
import { useBusinessConfig } from '../../context/BusinessConfigContext';
import { Palette, BookOpen, Blocks, Star, Clock, X } from 'lucide-react';
import {
  Home,
  ShoppingCart,
  FileText,
  DollarSign,
  BarChart2,
  Handshake,
  Users,
  User,
  UserPlus,
  Fingerprint,
  Receipt,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Boxes,
  ListChecks,
  Car,
  Gauge,
  Calendar,
  CalendarCheck,
  CalendarDays,
  Building2,
  ShieldCheck,
  Ship,
  FileSpreadsheet,
  Warehouse,
  UserCheck,
  CheckSquare,
  Sun,
  UserCog,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

function SectionDivider({ label, isCollapsed, collapsible = false, open = true, onToggle }) {
  if (isCollapsed) {
    return <div data-group-header="true" className="my-2 mx-3 border-t border-slate-200/80" />;
  }
  const toTitle = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(/\b(Pi|Po|Qc|Bl|Awb|Hr|Bi|Wh|Okrs|Grn|F&F|Sop|Iam)\b/g, (m) => m.toUpperCase());
  if (collapsible && onToggle) {
    return (
      <button
        type="button"
        data-group-header="true"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 pt-3 pb-1 px-2.5 select-none group rounded-md hover:bg-[var(--erp-surface-muted)] transition-colors"
      >
        <span className="text-[10.5px] font-bold tracking-[0.04em] text-slate-400 group-hover:text-[var(--erp-text)] transition-colors">
          {toTitle(label)}
        </span>
        {open ? (
          <ChevronDown className="w-3 h-3 text-slate-400 group-hover:text-[var(--erp-text)]" />
        ) : (
          <ChevronRight className="w-3 h-3 text-slate-400 group-hover:text-[var(--erp-text)]" />
        )}
      </button>
    );
  }
  return (
    <div data-group-header="true" className="flex items-center space-x-2 pt-3.5 pb-1 px-3 select-none">
      <span className="text-[10.5px] font-bold tracking-[0.04em] text-slate-400">
        {toTitle(label)}
      </span>
      <span className="flex-1 h-[1px] bg-slate-200/70" />
    </div>
  );
}

function SoliexBrandLogo({ isCollapsed }) {
  const { branding } = useBusinessConfig();
  const brandName = branding?.company_name || 'Your Company ERP';
  const tagline = branding?.tagline || 'ENTERPRISE ERP';
  const logoUrl = branding?.logo_url;
  return (
    <div className="flex items-center justify-center space-x-2.5 min-w-0">
      <div
        style={{ background: 'linear-gradient(135deg, var(--erp-accent) 0%, var(--erp-primary) 100%)' }}
        className="w-9 h-9 rounded-xl flex items-center justify-center shadow-sm ring-2 ring-sky-100 shrink-0 overflow-hidden transition-transform duration-200 group-hover:scale-105"
      >
        {logoUrl ? (
          <img src={logoUrl} alt={brandName} className="w-full h-full object-contain bg-white p-0.5" />
        ) : (
          <span className="text-white font-black text-xs tracking-tight">
            {(branding?.company_short_name || brandName.slice(0, 2)).slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>
      {!isCollapsed && (
        <div className="flex flex-col text-left leading-tight min-w-0">
          <span className="text-[14px] font-bold tracking-[-0.01em] truncate" style={{ color: 'var(--erp-primary)' }}>
            {brandName}
          </span>
          <span className="text-[11px] font-medium truncate mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>
            {tagline}
          </span>
        </div>
      )}
    </div>
  );
}

export default function Sidebar({
  activeTab,
  activeSubTab,
  onSelectTab,
  isCollapsed,
  onToggleCollapse,
  canDev = false,
  devMode = false,
  publishedApps = [],
  recentTabs = [],
}) {
  const { user, normalizedRole, canAccessTab, hasPermission, hasAnyPermission } = useAuth();
  const canPersonalize = hasPermission('SIDEBAR_FAVORITES_ACCESS');
  const favStorageKey = `erp_pinned_tabs_v1_${user?.id || user?.email || 'default'}`;
  const [pinnedTabs, setPinnedTabs] = useState(() => {
    try {
      const raw = localStorage.getItem(favStorageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      const raw = localStorage.getItem(favStorageKey);
      setPinnedTabs(raw ? JSON.parse(raw) : []);
    } catch {
      setPinnedTabs([]);
    }
  }, [favStorageKey]);

  const formatTabName = (tabId) => {
    const labels = {
      main: 'Dashboard',
      import_dashboard: 'Import Dash',
      finance: 'Finance & GL',
      procurement: 'Procurement',
      accounts: 'Accounts',
      transactions: 'Transactions',
      inventory: 'Inventory',
      operations: 'Operations',
      customs_clearance: 'Customs Clearance',
      export: 'Export Hub',
      proforma_invoice: 'Proforma Inv',
      buyers: 'Buyers',
      suppliers: 'Suppliers',
      brokers: 'Brokers',
      products: 'Products',
      hr_dashboard: 'HR Dashboard',
      employees: 'Employees',
      attendance: 'Attendance',
      payroll: 'Payroll',
      assets: 'Assets',
      reports: 'Reports',
      todo: 'Todo Desk',
      calendar: 'Calendar',
      my_day: 'My Day',
      settings_studio: 'Settings',
      masters: 'Masters',
      user_management: 'IAM / Roles',
      builder: 'Low-Code',
      docs: 'Docs & SOP',
    };
    if (String(tabId || '').startsWith('custom_app:')) return tabId.slice(11).replace(/_/g, ' ');
    return labels[tabId] || String(tabId || '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  };

  const togglePinCurrent = () => {
    if (!activeTab) return;
    setPinnedTabs((prev) => {
      const next = prev.includes(activeTab)
        ? prev.filter((t) => t !== activeTab)
        : [activeTab, ...prev].slice(0, 6);
      try { localStorage.setItem(favStorageKey, JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const [hoverTip, setHoverTip] = useState(null); // { title, desc, group, links, top, left }
  const hideTipTimerRef = React.useRef(null);
  const [moduleFilter, setModuleFilter] = useState('');
  const [openGroups, setOpenGroups] = useState(() => {
    try {
      const raw = localStorage.getItem('erp_sidebar_groups_v1');
      return raw ? JSON.parse(raw) : { TRANSACTION: true, REPORTS: false, HR: false, TASK: false, MASTER: false, USER_MGMT: false };
    } catch {
      return { TRANSACTION: true, REPORTS: false, HR: false, TASK: false, MASTER: false, USER_MGMT: false };
    }
  });
  const toggleGroup = (gKey) => {
    setOpenGroups((prev) => {
      const next = { ...prev, [gKey]: !prev[gKey] };
      try { localStorage.setItem('erp_sidebar_groups_v1', JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const navRef = React.useRef(null);
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const q = moduleFilter.trim().toLowerCase();
    const btns = nav.querySelectorAll('button');
    btns.forEach((btn) => {
      if (btn.hasAttribute('data-group-header')) return;
      if (!q) {
        btn.removeAttribute('data-filter-hidden');
        return;
      }
      const txt = (btn.textContent || '').toLowerCase();
      if (txt.includes(q)) btn.removeAttribute('data-filter-hidden');
      else btn.setAttribute('data-filter-hidden', 'true');
    });
  }, [moduleFilter, openGroups, isCollapsed]);
  const isCurrentPinned = pinnedTabs.includes(activeTab);

  const SIDEBAR_HOVER_INFO = {
    DASHBOARDS: {
      title: 'Executive Dashboards',
      group: 'Overview',
      desc: 'Live KPIs, Executive Brief, revenue trends, partner concentration & module pulse cards.',
      links: [
        { label: 'Executive Overview', tab: 'main' },
        { label: 'Import Dashboard', tab: 'import_dashboard' },
      ],
    },
    'IMPORT OPS': {
      title: 'Import Operations',
      group: 'Transactions',
      desc: 'Purchase orders, warehouse inventory, order executions, claims & import analytics.',
      links: [
        { label: 'Import Dashboard', tab: 'import_dashboard' },
        { label: 'Purchase Orders', tab: 'procurement', subTab: 'purchase_orders' },
        { label: 'Warehouse Inventory', tab: 'inventory' },
      ],
    },
    'EXPORT OPS': {
      title: 'Export Operations',
      group: 'Transactions',
      desc: 'Export contracts, proforma invoices (PI), sales orders & outbound dispatch.',
      links: [
        { label: 'Export Hub', tab: 'export' },
        { label: 'Proforma Invoices', tab: 'proforma_invoice' },
        { label: 'Sales Orders', tab: 'finance', subTab: 'sales_orders' },
      ],
    },
    IMPORT: {
      title: 'Import Operations',
      group: 'Transactions',
      desc: 'Purchase orders, warehouse inventory, order executions, claims & import analytics.',
      links: [
        { label: 'Import Dashboard', tab: 'import_dashboard' },
        { label: 'Purchase Orders', tab: 'procurement', subTab: 'purchase_orders' },
        { label: 'Warehouse Inventory', tab: 'inventory' },
      ],
    },
    EXPORT: {
      title: 'Export Operations',
      group: 'Transactions',
      desc: 'Export contracts, proforma invoices (PI), sales orders & outbound dispatch.',
      links: [
        { label: 'Export Hub', tab: 'export' },
        { label: 'Proforma Invoices', tab: 'proforma_invoice' },
        { label: 'Sales Orders', tab: 'finance', subTab: 'sales_orders' },
      ],
    },
    TRANSACTIONS: {
      title: 'Transactions & Ledger',
      group: 'Finance',
      desc: 'Day-to-day financial entries, vouchers & transaction history.',
      links: [{ label: 'All Transactions', tab: 'transactions' }],
    },
    ACCOUNTS: {
      title: 'Accounts & Payments',
      group: 'Finance',
      desc: 'Receivables, payables, bank settlements, advance payments & expenses.',
      links: [
        { label: 'Accounts & Payments', tab: 'accounts' },
        { label: 'Buyer Aging Report', tab: 'finance', subTab: 'buyer_aging' },
        { label: 'Chart of Accounts & GL', tab: 'finance', subTab: 'general_ledger' },
      ],
    },
    REPORTS: { title: 'Reports & Analytics', group: 'Insights', desc: 'Business intelligence summaries, shipment status & audit trails.', links: [{ label: 'Open Reports', tab: 'reports' }] },
    VISITS: { title: 'Client & Field Visits', group: 'CRM', desc: 'Log buyer/supplier meetings, follow-ups & visit notes.', links: [{ label: 'Open Visits', tab: 'visits' }] },
    'DRIVER ENTRY': { title: 'Driver & Fleet Entry', group: 'Logistics', desc: 'Trucking logs, trip sheets, loading slips & fleet dispatches.', links: [{ label: 'Open Driver Entry', tab: 'driver_entry' }] },
    'HR DASHBOARD': { title: 'HR & Workforce Dashboard', group: 'HR', desc: 'Headcount, retention, appraisal bands & compensation mix.', links: [{ label: 'HR Overview', tab: 'hr_dashboard' }] },
    EMPLOYEES: { title: 'Employee Directory', group: 'HR', desc: 'Staff profiles, departments, designations, recruitment & performance.', links: [{ label: 'Directory', tab: 'employees' }, { label: 'Recruitment', tab: 'recruitment' }] },
    ATTENDANCE: { title: 'Attendance & Leaves', group: 'HR', desc: 'Daily logs, overtime, leave balances & pending leave requests.', links: [{ label: 'Attendance & Leaves', tab: 'attendance' }] },
    PAYROLL: { title: 'Payroll & Salary Slips', group: 'HR', desc: 'Monthly payroll runs, allowances, deductions & downloadable payslips.', links: [{ label: 'Open Payroll', tab: 'payroll' }] },
    ASSETS: { title: 'Asset Management', group: 'HR', desc: 'Company hardware, vehicles, handover receipts & depreciation.', links: [{ label: 'Open Assets', tab: 'assets' }] },
    'TODO DASHBOARD': { title: 'Todo Dashboard', group: 'Workspace', desc: 'Personal and team tasks, deadlines & priorities.', links: [{ label: 'Todo Desk', tab: 'todo' }] },
    'MY DAY': { title: 'My Day', group: 'Workspace', desc: 'Focused daily checklist for tasks due today.', links: [{ label: 'Open My Day', tab: 'my_day' }] },
    'NEXT 7 DAYS': { title: 'Next 7 Days', group: 'Workspace', desc: 'Upcoming week planner for tasks and milestones.', links: [{ label: 'Next 7 Days', tab: 'next_7_days' }] },
    WORKSPACE: { title: 'Team Workspaces', group: 'Workspace', desc: 'Shared project boards and collaborative task lists.', links: [{ label: 'Open Workspace', tab: 'workspace' }] },
    'MY CALENDAR': { title: 'Calendar & Events', group: 'Workspace', desc: 'Schedules, shipment ETAs, meetings & team deadlines.', links: [{ label: 'Open Calendar', tab: 'calendar' }] },
    BUYERS: { title: 'Buyers & Consignees', group: 'Masters', desc: 'Customer directory, credit terms, contacts & order history.', links: [{ label: 'View Buyers', tab: 'buyers' }] },
    SUPPLIERS: { title: 'Suppliers & Farms', group: 'Masters', desc: 'Qualified vendor directory, origins & procurement records.', links: [{ label: 'View Suppliers', tab: 'suppliers' }] },
    BROKERS: { title: 'Trade Brokers', group: 'Masters', desc: 'Broker contacts, commission records & trade links.', links: [{ label: 'View Brokers', tab: 'brokers' }] },
    PRODUCTS: { title: 'Product Catalog', group: 'Masters', desc: 'SKUs, commodities, HS codes, specs & pricing.', links: [{ label: 'Open Catalog', tab: 'products' }] },
    MASTERS: { title: 'System Masters', group: 'Masters', desc: 'Ports, currencies, warehouses, departments & reference tables.', links: [{ label: 'Open Masters', tab: 'masters' }] },
    'USER MANAGEMENT': {
      title: 'Users, Roles & Permissions',
      group: 'Admin',
      desc: 'Create IAM accounts, assign RBAC roles & manage granular permissions.',
      links: [
        { label: 'Permissions', tab: 'user_mgmt', subTab: 'permissions' },
        { label: 'Roles', tab: 'user_mgmt', subTab: 'roles' },
        { label: 'Users', tab: 'user_mgmt', subTab: 'users' },
      ],
    },
    'SETTINGS STUDIO': { title: 'Settings & Branding Studio', group: 'Config', desc: 'Company name, logo, colors, theme, currencies, PDF layout & module flags.', links: [{ label: 'Open Settings', tab: 'settings_studio' }] },
    'CUSTOMS CLEARANCE': { title: 'Customs Clearance', group: 'Transactions', desc: '6-stage trade flow: Arrival, Customs, Quality, Routing, Resolution & Closed.', links: [{ label: 'Open Pipeline', tab: 'customs_clearance' }] },
    'LOW-CODE STUDIO': { title: 'Low-Code App Builder', group: 'Dev', desc: 'Build custom forms, fields, workflows, buttons & published sidebar apps.', links: [{ label: 'Open Builder', tab: 'builder' }] },
    'DOCS & SOP': { title: 'Docs & SOP Center', group: 'Dev', desc: 'Role guides, step-by-step SOPs, workflows & Enhancement Plans.', links: [{ label: 'Open Docs', tab: 'docs' }] },
  };

  const cancelHideTip = () => {
    if (hideTipTimerRef.current) {
      clearTimeout(hideTipTimerRef.current);
      hideTipTimerRef.current = null;
    }
  };
  const scheduleHideTip = () => {
    cancelHideTip();
    hideTipTimerRef.current = setTimeout(() => setHoverTip(null), 150);
  };

  const handleNavMouseOver = (e) => {
    // Only pop out the floating flyout when the sidebar is collapsed to icons.
    // When expanded, all modules and sub-menus live inline so nothing blocks the main workspace.
    if (!isCollapsed) {
      setHoverTip(null);
      return;
    }
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.closest('[role="tooltip"]')) {
      cancelHideTip();
      return;
    }
    const raw = (btn.getAttribute('title') || btn.textContent || '').replace(/\s+/g, ' ').trim();
    if (!raw || raw.length > 48) return;
    const info = SIDEBAR_HOVER_INFO[raw.toUpperCase()];
    if (!info) return;
    cancelHideTip();
    const rect = btn.getBoundingClientRect();
    const clampedTop = Math.min(Math.max(12, rect.top), window.innerHeight - 190);
    setHoverTip({
      title: info.title,
      group: info.group,
      desc: info.desc,
      links: info.links || [],
      top: clampedTop,
      left: rect.right + 10,
    });
  };
  const { isModuleEnabled } = useBusinessConfig();
  const isInactiveUser = String(user?.status || 'ACTIVE').toUpperCase() === 'INACTIVE';
  const isAdmin =
    !isInactiveUser &&
    (normalizedRole === 'ADMIN' ||
      normalizedRole === 'IV_ADMIN' ||
      String(user?.secondary_roles || '')
        .toUpperCase()
        .split(',')
        .map((s) => s.trim())
        .some((s) => s === 'ADMIN' || s === 'IV_ADMIN'));
  const isMinimalSelfService =
    !isInactiveUser &&
    !isAdmin &&
    ['EMPLOYEE', 'DRIVER'].includes(normalizedRole) &&
    !String(user?.secondary_roles || '').trim();

  const isAllowed = (perms) => {
    if (isInactiveUser) return false;
    if (isAdmin) return true;
    if (!perms || perms.length === 0) return true;
    return hasAnyPermission(perms);
  };

  // Start clean & compact matching the 3 reference snips; auto-expand active group when clicked
  const [openDropdowns, setOpenDropdowns] = useState({
    import: false,
    export: false,
    transactions: false,
    accounts: false,
    reports: false,
    employees: false,
    attendance: false,
    payroll: false,
    assets: false,
    workspace: false,
    products: false,
    masters: false,
    user_mgmt: activeTab === 'user_mgmt',
  });

  useEffect(() => {
    if (activeTab === 'user_mgmt') {
      setOpenDropdowns((prev) => ({ ...prev, user_mgmt: true }));
    } else if (activeTab === 'masters') {
      setOpenDropdowns((prev) => ({ ...prev, masters: true }));
    } else if (activeTab === 'transactions') {
      setOpenDropdowns((prev) => ({ ...prev, transactions: true }));
    } else if (activeTab === 'accounts') {
      setOpenDropdowns((prev) => ({ ...prev, accounts: true }));
    }
  }, [activeTab]);

  const [openNested, setOpenNested] = useState({
    imp_purchase: true,
    imp_operation: false,
    imp_sales: false,
    imp_inventory: false,
    imp_account: false,
    exp_sales: true,
    exp_purchase: true,
    exp_qc: false,
    exp_ops: false,
    exp_accounts: false,
    acc_export: true,
    acc_import: false,
  });

  const toggleDropdown = (key, e) => {
    if (e) e.stopPropagation();
    if (isCollapsed) onToggleCollapse();
    setOpenDropdowns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleNested = (key, e) => {
    if (e) e.stopPropagation();
    if (isCollapsed) onToggleCollapse();
    setOpenNested((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleItemClick = (tabId, subTabId = null) => {
    if (isCollapsed) onToggleCollapse();
    onSelectTab(tabId, subTabId);
  };

  // ─── TRANSACTION SUBMENUS ───────────────────────────────────────
  const importSections = [
    { id: 'import_dashboard', label: 'DASHBOARD', icon: BarChart2, target: 'import_dashboard', subTab: null, isLeaf: true, perms: ['IMPORTDASHBOARDS_ACCESS'] },
    { id: 'imp_purchase', label: 'PURCHASE', icon: ShoppingCart, isLeaf: false, items: [{ id: 'imp_po', label: 'PURCHASE ORDER', target: 'procurement', subTab: 'purchase_orders', perms: ['IMPORTPURCHASEORDERS_ACCESS', 'EXPORTPURCHASEORDERS_ACCESS'] }] },
    {
      id: 'imp_operation',
      label: 'OPERATION',
      icon: Ship,
      isLeaf: false,
      items: [
        { id: 'imp_exec', label: 'EXECUTION', target: 'operations', subTab: 'executions', perms: ['ORDEREXECUTIONS_ACCESS', 'IMPORTEXECUTIONS_ACCESS'] },
        { id: 'imp_doc', label: 'DOCUMENT SUBMISSION', target: 'operations', subTab: 'documents', perms: ['ORDERDOCUMENTSUBMISSIONS_ACCESS', 'IMPORTDOCUMENTSUBMISSIONS_ACCESS'] },
      ],
    },
    {
      id: 'imp_sales',
      label: 'SALES',
      icon: FileText,
      isLeaf: false,
      items: [
        { id: 'imp_claim', label: 'DELIVERY CLAIM', target: 'operations', subTab: 'claims', perms: ['EXPORTINVOICECLAIMS_ACCESS', 'IMPORTCLAIMS_ACCESS'] },
        { id: 'imp_del_note', label: 'DELIVERY NOTE', target: 'inventory', subTab: 'delivery_note', perms: ['WHDELIVERIES_ACCESS'] },
        { id: 'imp_invoice', label: 'SALES INVOICE', target: 'finance', subTab: 'invoices', perms: ['ACCOUNTRECEIVABLES_ACCESS', 'SALESORDERS_ACCESS'] },
      ],
    },
    {
      id: 'imp_inventory',
      label: 'INVENTORY',
      icon: Warehouse,
      isLeaf: false,
      items: [
        { id: 'imp_stock', label: 'CURRENT STOCK & LOTS', target: 'inventory', subTab: 'stock', perms: ['WAREHOUSES_ACCESS', 'STOCKLOTS_ACCESS'] },
        { id: 'imp_stock_in', label: 'STOCK IN (GRN)', target: 'inventory', subTab: 'stock_in', perms: ['STOCKIN_GRN_ACCESS'] },
        { id: 'imp_wh_delivery', label: 'WH DELIVERY', target: 'inventory', subTab: 'delivery', perms: ['WHDELIVERIES_ACCESS'] },
        { id: 'imp_wh_return', label: 'WH DELIVERY RETURN', target: 'inventory', subTab: 'returns', perms: ['WHDELIVERYRETURNS_ACCESS'] },
        { id: 'imp_wh_note', label: 'WH DELIVERY NOTE', target: 'inventory', subTab: 'delivery_note', perms: ['WHDELIVERIES_ACCESS'] },
        { id: 'imp_damage', label: 'WAREHOUSE DAMAGE & LOSS', target: 'inventory', subTab: 'damages', perms: ['WHDAMAGELOSS_ACCESS'] },
      ],
    },
    {
      id: 'imp_account',
      label: 'ACCOUNT',
      icon: DollarSign,
      isLeaf: false,
      items: [
        { id: 'imp_cr_note', label: 'IMPORT CREDIT NOTE', target: 'finance', subTab: 'notes', perms: ['ACCOUNTRECEIVABLES_ACCESS', 'ACCOUNTPAYABLES_ACCESS'] },
        { id: 'imp_dr_note', label: 'IMPORT DEBIT NOTE', target: 'finance', subTab: 'notes', perms: ['ACCOUNTRECEIVABLES_ACCESS', 'ACCOUNTPAYABLES_ACCESS'] },
        { id: 'imp_pay', label: 'IMPORT PAYMENTS', target: 'finance', subTab: 'payments', perms: ['ACCOUNTPAYABLES_ACCESS', 'PAYMENTLEDGERS_ACCESS'] },
        { id: 'imp_supp_pay', label: 'SUPPLIER PAYMENTS', target: 'finance', subTab: 'payments', perms: ['ACCOUNTPAYABLES_ACCESS', 'PAYMENTLEDGERVENDORS_ACCESS'] },
        { id: 'imp_ledger', label: 'LEDGER SUPPLIER', target: 'finance', subTab: 'general_ledger', perms: ['PAYMENTLEDGERS_ACCESS', 'PAYMENTLEDGERVENDORS_ACCESS'] },
      ],
    },
    { id: 'imp_expense', label: 'EXPENSE', icon: Receipt, target: 'masters', subTab: 'expense_categories', isLeaf: true, perms: ['EXPENSECATEGORYS_ACCESS'] },
    { id: 'imp_reports', label: 'REPORTS', icon: BarChart2, target: 'reports', subTab: null, isLeaf: true, perms: ['REPORTS_ACCESS'] },
  ];

  const exportSections = [
    { id: 'exp_sales_dash', label: 'SALES DASHBOARD', icon: BarChart2, target: 'main', subTab: null, isLeaf: true, perms: ['EXPORTSALESDASHBOARDS_ACCESS', 'EXPORTDASHBOARDS_ACCESS'] },
    { id: 'exp_purch_dash', label: 'PURCHASE DASHBOARD', icon: ShoppingCart, target: 'procurement', subTab: 'dashboard', isLeaf: true, perms: ['EXPORTPURCHASEDASHBOARDS_ACCESS'] },
    { id: 'exp_ops_dash', label: 'OPERATION DASHBOARD', icon: Ship, target: 'operations', subTab: 'executions', isLeaf: true, perms: ['EXPORTOPERATIONDASHBOARDS_ACCESS'] },
    { id: 'exp_admin_dash', label: 'ADMIN DASHBOARD', icon: Home, target: 'main', subTab: null, isLeaf: true, perms: ['ROLES_ACCESS'] },
    {
      id: 'exp_sales',
      label: 'SALES',
      icon: FileText,
      isLeaf: false,
      items: [
        { id: 'exp_pi', label: 'PROFORMA INVOICE', target: 'proforma_invoice', subTab: 'list', perms: ['EXPORTPIS_ACCESS', 'EXPORTPIS_CREATE'] },
        { id: 'exp_pi_confirm', label: 'PI CONFIRM', target: 'proforma_invoice', subTab: 'confirm', perms: ['EXPORTPIS_CONFIRM_ACCESS', 'EXPORTPIS_ACCESS'] },
        { id: 'exp_so', label: 'SALES ORDERS', target: 'finance', subTab: 'sales_orders', perms: ['SALESORDERS_ACCESS'] },
      ],
    },
    {
      id: 'exp_purchase',
      label: 'PURCHASE',
      icon: ShoppingCart,
      isLeaf: false,
      items: [
        { id: 'exp_pi_purchase', label: 'PI FOR PURCHASE', target: 'procurement', subTab: 'pi_purchase', perms: ['EXPORTPIPURCHASES_ACCESS'] },
        { id: 'exp_po', label: 'PURCHASE ORDER', target: 'procurement', subTab: 'purchase_orders', perms: ['EXPORTPURCHASEORDERS_ACCESS', 'EXPORTPURCHASEORDERS_ACCESS_OWN'] },
        { id: 'exp_prod_plan', label: 'PRODUCTION PLAN', target: 'procurement', subTab: 'production_plan', perms: ['EXPORTPRODUCTIONS_ACCESS', 'EXPORTCONFIRMPRODUCTIONS_ACCESS'] },
      ],
    },
    {
      id: 'exp_qc',
      label: 'QC',
      icon: ShieldCheck,
      isLeaf: false,
      items: [
        { id: 'exp_qc_inspect', label: 'QC INSPECTION', target: 'masters', subTab: 'qc_parties', perms: ['EXPORTLOADINGQCS_ACCESS'] },
        { id: 'exp_qc_reports', label: 'QC REPORTS', target: 'reports', subTab: null, perms: ['EXPORTLOADINGQCS_ACCESS'] },
      ],
    },
    {
      id: 'exp_ops',
      label: 'OPERATIONS',
      icon: Ship,
      isLeaf: false,
      items: [
        { id: 'exp_booking', label: 'CONTAINER BOOKING', target: 'export', subTab: 'SHIPMENTS', perms: ['EXPORTCONTAINERBOOKS_ACCESS', 'EXPORTCONTAINERBOOKS_ACCESS_OWN'] },
        { id: 'exp_bl', label: 'BL MANIFEST', target: 'export', subTab: 'SHIPMENTS', perms: ['EXPORTINVOICES_ACCESS', 'ORDEREXECUTIONS_ACCESS'] },
        { id: 'exp_tracking', label: 'SHIPPING TRACKING', target: 'export', subTab: 'CONTAINERS', perms: ['EXPORTDISPATCHPLANS_ACCESS', 'EXPORTCONTAINERBOOKS_ACCESS'] },
        { id: 'exp_loading', label: 'LOADING & PACKING', target: 'operations', subTab: 'loading', perms: ['EXPORTINVOICEPACKINGS_ACCESS', 'EXPORTLOADINGQCS_ACCESS', 'ORDEREXECUTIONS_ACCESS'] },
      ],
    },
    { id: 'exp_final_doc', label: 'FINAL DOCUMENT', icon: FileText, target: 'operations', subTab: 'documents', isLeaf: true, perms: ['ORDERDOCUMENTSUBMISSIONS_ACCESS', 'EXPORTINVOICES_ACCESS'] },
    { id: 'exp_awb_doc', label: 'AWB DOCUMENT', icon: FileSpreadsheet, target: 'operations', subTab: 'documents', isLeaf: true, perms: ['EXPORTINVOICEAWBDOCUMENTS_ACCESS'] },
  ];

  const transactionItems = [
    { id: 'tx_ledger', label: 'LEDGER', target: 'transactions', subTab: 'GENERAL', perms: ['PAYMENTLEDGERS_ACCESS'] },
    { id: 'tx_emp_ledger', label: 'EMPLOYEE LEDGER', target: 'transactions', subTab: 'EMPLOYEE', perms: ['PAYMENTLEDGEREMPLOYEES_ACCESS'] },
    { id: 'tx_vnd_ledger', label: 'VENDOR LEDGER', target: 'transactions', subTab: 'VENDOR', perms: ['PAYMENTLEDGERVENDORS_ACCESS'] },
    { id: 'tx_byr_ledger', label: 'BUYER LEDGER', target: 'transactions', subTab: 'BUYER', perms: ['PAYMENTLEDGERBUYERS_ACCESS'] },
    { id: 'tx_sup_ledger', label: 'SUPPLIER LEDGER', target: 'transactions', subTab: 'SUPPLIER', perms: ['PAYMENTLEDGERVENDORS_ACCESS', 'ACCOUNTPAYABLES_ACCESS'] },
    { id: 'tx_emp_expense', label: 'EMPLOYEE EXPENSE', target: 'transactions', subTab: 'EMPLOYEE_EXPENSE', perms: ['EXPENSES_ACCESS'] },
    { id: 'tx_off_expense', label: 'OFFICE EXPENSE', target: 'transactions', subTab: 'OFFICE_EXPENSE', perms: ['EXPENSEOFFICES_ACCESS'] },
    { id: 'tx_sal_payment', label: 'SALARY PAYMENT', target: 'transactions', subTab: 'SALARY_PAYMENT', perms: ['PAYROLLSALARYPAYMENTS_ACCESS', 'PAYROLLSALARYS_ACCESS'] },
  ];

  const accountsSections = [
    {
      id: 'acc_import',
      label: 'IMPORT',
      isLeaf: false,
      items: [
        { id: 'acc_imp_exp', label: 'EXPENSE', target: 'accounts', subTab: 'IMPORT_EXPENSE', perms: ['EXPENSES_ACCESS', 'EXPENSEOFFICES_ACCESS', 'ACCOUNTS_EXPORT_EXPENSES_ACCESS'] },
        { id: 'acc_imp_pay', label: 'IMPORT PAYMENTS', target: 'accounts', subTab: 'IMPORT_PAYMENTS', perms: ['ACCOUNTPAYABLES_ACCESS', 'ACCOUNTS_EXPORT_ALL_PAYMENT_ACCESS'] },
      ],
    },
    {
      id: 'acc_export',
      label: 'EXPORT',
      isLeaf: false,
      items: [
        { id: 'acc_exp_expense', label: 'EXPENSE', target: 'accounts', subTab: 'EXPORT_EXPENSE', perms: ['ACCOUNTS_EXPORT_EXPENSES_ACCESS', 'EXPORTPIEXPENSES_ACCESS'] },
        { id: 'acc_exp_rec', label: 'INVOICE RECEIVABLE', target: 'accounts', subTab: 'INVOICE_RECEIVABLE', perms: ['ACCOUNTS_EXPORT_INVOICE_RECEIVABLE_ACCESS', 'ACCOUNTRECEIVABLES_ACCESS'] },
        { id: 'acc_exp_adv_pi', label: 'ADVANCE PAYMENT PI', target: 'accounts', subTab: 'ADVANCE_PAYMENT_PI', perms: ['ACCOUNTS_EXPORT_ADVANCE_PAYMENT_PI_ACCESS'] },
        { id: 'acc_exp_pur_pay', label: 'PURCHASE PAYABLE', target: 'accounts', subTab: 'PURCHASE_PAYABLE', perms: ['ACCOUNTS_EXPORT_PURCHASE_PAYABLE_ACCESS', 'ACCOUNTPAYABLES_ACCESS'] },
        { id: 'acc_exp_adv_po', label: 'ADVANCE PAYMENT PO', target: 'accounts', subTab: 'ADVANCE_PAYMENT_PO', perms: ['ACCOUNTS_EXPORT_ADVANCE_PAYMENT_PO_ACCESS'] },
        { id: 'acc_exp_truck', label: 'TRUCKING PAYMENT', target: 'accounts', subTab: 'TRUCKING_PAYMENT', perms: ['ACCOUNTS_EXPORT_TRUCKING_PAYMENT_ACCESS'] },
        { id: 'acc_exp_cnt', label: 'CONTAINER PAYMENT', target: 'accounts', subTab: 'CONTAINER_PAYMENT', perms: ['ACCOUNTS_EXPORT_CONTAINER_PAYMENT_ACCESS'] },
        { id: 'acc_exp_all', label: 'ALL PAYMENT', target: 'accounts', subTab: 'ALL_PAYMENT', perms: ['ACCOUNTS_EXPORT_ALL_PAYMENT_ACCESS'] },
      ],
    },
  ];

  const masterSections = [
    { id: 'company_profile', label: 'COMPANY PROFILE', target: 'masters', subTab: 'company_profile', perms: ['COMMON_MASTERS_ACCESS', 'EXPORTERS_ACCESS'] },
    { id: 'branches', label: 'BRANCH', target: 'masters', subTab: 'branches', perms: ['BRANCHS_ACCESS'] },
    { id: 'vendors', label: 'VENDORS', target: 'masters', subTab: 'vendors', perms: ['VENDORS_ACCESS'] },
    { id: 'warehouses', label: 'WAREHOUSE', target: 'masters', subTab: 'warehouses', perms: ['WAREHOUSES_ACCESS'] },
    { id: 'transporters', label: 'TRANSPORTERS', target: 'masters', subTab: 'transporters', perms: ['TRANSPORTERS_ACCESS'] },
    { id: 'qc_parties', label: 'QC PARTY', target: 'masters', subTab: 'qc_parties', perms: ['EXPORTLOADINGQCS_ACCESS'] },
    { id: 'notify_parties', label: 'NOTIFY PARTY', target: 'masters', subTab: 'notify_parties', perms: ['COMMON_MASTERS_ACCESS'] },
    { id: 'locations', label: 'LOCATION', target: 'masters', subTab: 'locations', perms: ['COMMON_MASTERS_ACCESS', 'BRANCHS_ACCESS'] },
    { id: 'expense_categories', label: 'EXPENSE CATEGORY', target: 'masters', subTab: 'expense_categories', perms: ['EXPENSECATEGORYS_ACCESS'] },
    { id: 'ports', label: 'PORTMASTERS', target: 'masters', subTab: 'ports', perms: ['PORTMASTERS_ACCESS'] },
    { id: 'payees', label: 'PAYMENT PAYEE', target: 'masters', subTab: 'payees', perms: ['PAYMENTPAYEES_ACCESS'] },
    { id: 'banks', label: 'BANKS', target: 'masters', subTab: 'banks', perms: ['BANKMASTERS_ACCESS'] },
    { id: 'modules', label: 'MODULES', target: 'masters', subTab: 'settings', perms: ['ROLES_ACCESS'] },
    { id: 'countries', label: 'COUNTRY', target: 'masters', subTab: 'countries', perms: ['COMMON_MASTERS_ACCESS'] },
  ];

  const visibleImportSections = isModuleEnabled('import')
    ? importSections
        .filter((sec) => {
          if (sec.id === 'import_dashboard' && !isModuleEnabled('import_dashboard')) return false;
          if (sec.id === 'imp_purchase' && !isModuleEnabled('procurement')) return false;
          if (sec.id === 'imp_operation' && !isModuleEnabled('operations')) return false;
          if (sec.id === 'imp_inventory' && !isModuleEnabled('inventory')) return false;
          if (sec.id === 'imp_reports' && !isModuleEnabled('reports')) return false;
          return true;
        })
        .map((sec) => (sec.isLeaf ? (isAllowed(sec.perms) ? sec : null) : { ...sec, items: sec.items.filter((s) => isAllowed(s.perms)) }))
        .filter((sec) => sec && (sec.isLeaf || sec.items.length > 0))
    : [];

  const visibleExportSections = isModuleEnabled('export')
    ? exportSections
        .filter((sec) => {
          if (sec.id === 'exp_purch_dash' && !isModuleEnabled('procurement')) return false;
          if (sec.id === 'exp_ops_dash' && !isModuleEnabled('operations')) return false;
          if (sec.id === 'exp_purchase' && !isModuleEnabled('procurement')) return false;
          if (sec.id === 'exp_ops' && !isModuleEnabled('operations')) return false;
          return true;
        })
        .map((sec) => {
          if (sec.isLeaf) return isAllowed(sec.perms) ? sec : null;
          let filteredItems = sec.items.filter((s) => isAllowed(s.perms));
          if (sec.id === 'exp_sales' && !isModuleEnabled('proforma_invoice')) {
            filteredItems = filteredItems.filter((s) => s.target !== 'proforma_invoice');
          }
          return { ...sec, items: filteredItems };
        })
        .filter((sec) => sec && (sec.isLeaf || sec.items.length > 0))
    : [];

  const visibleMasterSections = masterSections.filter((sec) => isAllowed(sec.perms));
  const visibleTransactionItems = isModuleEnabled('transactions')
    ? transactionItems.filter((sec) => isAllowed(sec.perms))
    : [];
  const visibleAccountsSections = isModuleEnabled('accounts')
    ? accountsSections
        .filter((sec) => {
          if (sec.id === 'acc_import' && !isModuleEnabled('import')) return false;
          if (sec.id === 'acc_export' && !isModuleEnabled('export')) return false;
          return true;
        })
        .map((sec) => ({ ...sec, items: sec.items.filter((s) => isAllowed(s.perms)) }))
        .filter((sec) => sec.items.length > 0)
    : [];

  const employeeMenuGroups = [
    {
      label: 'SELF-SERVICE & MY DESK',
      items: [
        { id: 'employee_portal', label: 'MY HOURS & PORTAL', icon: UserCheck },
        { id: 'todo', label: 'TODO DASHBOARD', icon: CheckSquare },
        { id: 'calendar', label: 'MY CALENDAR', icon: Calendar },
        { id: 'my_day', label: 'MY DAY', icon: Sun },
        { id: 'driver_entry', label: 'DRIVER ENTRY', icon: Car },
      ],
    },
    {
      label: 'WORKFORCE DIRECTORY',
      items: [{ id: 'employees', label: 'EMPLOYEES', icon: Users }],
    },
  ];

  const isImportActive =
    activeTab === 'import_dashboard' ||
    (activeTab === 'procurement' && activeSubTab === 'purchase_orders') ||
    (activeTab === 'operations' && ['executions', 'documents', 'claims'].includes(activeSubTab)) ||
    activeTab === 'inventory' ||
    (activeTab === 'finance' && ['notes', 'payments'].includes(activeSubTab));

  const isExportActive =
    activeTab === 'export' ||
    activeTab === 'proforma_invoice' ||
    (activeTab === 'finance' && activeSubTab === 'sales_orders');

  const showReportsSection =
    (isModuleEnabled('reports') && (isAdmin || canAccessTab('reports'))) ||
    (isModuleEnabled('visits') && (isAdmin || canAccessTab('visits'))) ||
    (isModuleEnabled('driver_entry') && (isAdmin || canAccessTab('driver_entry')));
  const showHrSection =
    isModuleEnabled('hr') &&
    (isAdmin ||
      canAccessTab('hr_dashboard') ||
      canAccessTab('employees') ||
      canAccessTab('attendance') ||
      (isModuleEnabled('payroll') && canAccessTab('payroll')) ||
      (isModuleEnabled('assets') && canAccessTab('assets')));
  const showTaskSection =
    (isModuleEnabled('workspace') &&
      (isAdmin || canAccessTab('todo') || canAccessTab('my_day') || canAccessTab('next_7_days') || canAccessTab('workspace'))) ||
    (isModuleEnabled('calendar') && (isAdmin || canAccessTab('calendar')));
  const showMasterSection =
    (isModuleEnabled('partners') && (isAdmin || canAccessTab('buyers') || canAccessTab('suppliers') || canAccessTab('brokers'))) ||
    (isModuleEnabled('products') && (isAdmin || canAccessTab('products'))) ||
    visibleMasterSections.length > 0;
  const showUserMgmtSection = isAdmin || hasPermission('PERMISSIONS_ACCESS') || hasPermission('ROLES_ACCESS') || hasPermission('USERS_ACCESS');

  const navItemClass = (isActive) =>
    `w-full flex items-center justify-between px-3 py-2 rounded-[9px] text-[12.5px] transition-all duration-150 ${
      isActive
        ? 'bg-[var(--erp-primary-soft)] text-[var(--erp-primary-text)] font-semibold shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--erp-primary)_22%,transparent)]'
        : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 font-medium'
    } ${isCollapsed ? 'justify-center px-2' : ''}`;

  const iconClass = (isActive) =>
    `w-[17px] h-[17px] shrink-0 transition-transform duration-150 ${
      isActive ? 'text-[var(--erp-primary)] scale-105' : 'text-[var(--erp-primary)] opacity-90'
    }`;

  return (
    <aside
      onMouseOver={handleNavMouseOver}
      onMouseLeave={scheduleHideTip}
      onClick={(e) => {
        if (!e.target.closest('[role="tooltip"]')) setHoverTip(null);
      }}
      style={{ backgroundColor: 'var(--erp-sidebar-bg)', borderColor: 'var(--erp-border)' }}
      className={`fixed top-0 left-0 h-screen backdrop-blur-xl border-r z-50 flex flex-col transition-all duration-300 shadow-[2px_0_24px_rgba(15,23,42,0.06)] ${
        isCollapsed ? 'w-[72px]' : 'w-[258px]'
      }`}
    >
      {/* ─── 1. BRAND APP ICON (Click App Icon to Expand / Collapse · ⌘\) ─────────── */}
      <div
        className={`flex items-center px-3.5 relative shrink-0 border-b ${isCollapsed ? 'justify-center' : 'justify-start'}`}
        style={{ height: 'var(--erp-topbar-h)', borderColor: 'var(--erp-border)' }}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          className={`flex items-center group focus:outline-none min-w-0 w-full rounded-[10px] py-1 px-1 hover:bg-[var(--erp-surface-muted)] transition-colors ${
            isCollapsed ? 'justify-center' : 'justify-start'
          }`}
          title={isCollapsed ? 'Expand sidebar (⌘\\)' : 'Collapse sidebar (⌘\\)'}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <SoliexBrandLogo isCollapsed={isCollapsed} />
        </button>
      </div>

      {/* ─── 2. SCROLLABLE NAVIGATION (Market-Leader Accordions + Filter) ────── */}
      {!isCollapsed && !isInactiveUser && (
        <div className="px-2.5 pt-2 pb-1 shrink-0">
          <input
            type="text"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            placeholder="Filter modules…"
            aria-label="Filter sidebar modules"
            style={{
              backgroundColor: 'var(--erp-surface-muted)',
              borderColor: 'var(--erp-border)',
              color: 'var(--erp-text)',
            }}
            className="w-full border rounded-[8px] px-2.5 py-1.5 text-[11.5px] focus:outline-none focus:border-[var(--erp-primary)]"
          />
        </div>
      )}
      <nav ref={navRef} className="flex-1 overflow-y-auto pb-4 px-2.5 space-y-0.5" data-sidebar-filter={moduleFilter.trim().toLowerCase() || undefined}>
        {isInactiveUser && (
          <div className="p-3 m-1 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 space-y-1">
            <div className="text-[11px] font-black uppercase">Account Inactive</div>
            {!isCollapsed && (
              <p className="text-[10px] leading-relaxed text-rose-700">
                Status is <strong>INACTIVE</strong>. Access for <strong>{normalizedRole}</strong> is suspended.
              </p>
            )}
          </div>
        )}

        {!isInactiveUser && isMinimalSelfService && (
          employeeMenuGroups.map((group, idx) => (
            <div key={idx} className="space-y-0.5">
              <SectionDivider label={group.label} isCollapsed={isCollapsed} />
              {group.items
                .filter((it) => canAccessTab(it.id))
                .map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleItemClick(item.id)}
                      title={isCollapsed ? item.label : undefined}
                      className={navItemClass(isActive)}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <Icon className={iconClass(isActive)} />
                        {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">{item.label}</span>}
                      </div>
                    </button>
                  );
                })}
            </div>
          ))
        )}

        {!isInactiveUser && !isMinimalSelfService && (
          <>
            {/* ─── PINNED FAVORITES & RECENTS (gated by SIDEBAR_FAVORITES_ACCESS) ─── */}
            {canPersonalize && !isCollapsed && (
              <div className="mb-2 pb-2 border-b space-y-1.5" style={{ borderColor: 'var(--erp-border)' }}>
                <div className="flex items-center justify-between px-2.5 pt-0.5">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: 'var(--erp-text-muted)' }}>
                    <Star className="w-3 h-3 text-amber-500" /> Pinned
                  </span>
                  <button
                    type="button"
                    onClick={togglePinCurrent}
                    title={isCurrentPinned ? 'Unpin current screen' : 'Pin current screen to top'}
                    style={{
                      color: isCurrentPinned ? '#d97706' : 'var(--erp-text-muted)',
                      backgroundColor: isCurrentPinned ? 'var(--erp-warning-soft)' : 'transparent',
                    }}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold hover:bg-[var(--erp-surface-muted)] transition-colors"
                  >
                    <Star className={`w-2.5 h-2.5 ${isCurrentPinned ? 'fill-amber-500' : ''}`} />
                    {isCurrentPinned ? 'Pinned' : 'Pin page'}
                  </button>
                </div>

                {pinnedTabs.length > 0 && (
                  <div className="flex flex-wrap gap-1 px-2">
                    {pinnedTabs.map((tid) => (
                      <span
                        key={tid}
                        style={{
                          backgroundColor: activeTab === tid ? 'var(--erp-primary-soft)' : 'var(--erp-surface-muted)',
                          color: activeTab === tid ? 'var(--erp-primary-text)' : 'var(--erp-text)',
                        }}
                        className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full text-[10.5px] font-semibold"
                      >
                        <button type="button" onClick={() => handleItemClick(tid)} className="truncate max-w-[110px]">
                          {formatTabName(tid)}
                        </button>
                        <button
                          type="button"
                          aria-label={`Unpin ${formatTabName(tid)}`}
                          onClick={() => {
                            const next = pinnedTabs.filter((x) => x !== tid);
                            setPinnedTabs(next);
                            try { localStorage.setItem(favStorageKey, JSON.stringify(next)); } catch {}
                          }}
                          className="opacity-60 hover:opacity-100"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {recentTabs.filter((t) => t !== activeTab).length > 0 && (
                  <div className="px-2 pt-0.5 flex flex-wrap items-center gap-1">
                    <Clock className="w-2.5 h-2.5 shrink-0 mr-0.5" style={{ color: 'var(--erp-text-muted)' }} />
                    {recentTabs.filter((t) => t !== activeTab).slice(0, 4).map((tid) => (
                      <button
                        key={tid}
                        type="button"
                        onClick={() => handleItemClick(tid)}
                        style={{ color: 'var(--erp-text-muted)' }}
                        className="text-[10px] font-medium hover:text-[var(--erp-primary)] hover:underline truncate max-w-[82px]"
                      >
                        {formatTabName(tid)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ─── TOP ITEM: DASHBOARDS ─────────────────────────────── */}
            {(isAdmin || canAccessTab('main') || canAccessTab('import_dashboard')) && (
              <button
                onClick={() => handleItemClick('main')}
                title={isCollapsed ? 'DASHBOARDS' : undefined}
                className={navItemClass(activeTab === 'main')}
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <Home className={iconClass(activeTab === 'main')} />
                  {!isCollapsed && (
                    <span className="truncate tracking-wide text-[12px]">Dashboards</span>
                  )}
                </div>
              </button>
            )}

            {/* ─── SECTION: TRANSACTION ─────────────────────────────── */}
            {(visibleImportSections.length > 0 ||
              visibleExportSections.length > 0 ||
              visibleTransactionItems.length > 0 ||
              visibleAccountsSections.length > 0) && (
              <div className="space-y-0.5" data-group-collapsed={!isCollapsed && !moduleFilter.trim() && openGroups.TRANSACTION === false ? 'true' : 'false'}>
                <SectionDivider label="TRANSACTION" isCollapsed={isCollapsed} collapsible open={openGroups.TRANSACTION !== false || Boolean(moduleFilter.trim())} onToggle={() => toggleGroup('TRANSACTION')} />

                {/* IMPORT > */}
                {visibleImportSections.length > 0 && (
                  <div>
                    <button
                      onClick={(e) => toggleDropdown('import', e)}
                      title={isCollapsed ? 'IMPORT' : undefined}
                      className={navItemClass(isImportActive && !openDropdowns.import)}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <ShoppingCart className={iconClass(isImportActive || openDropdowns.import)} />
                        {!isCollapsed && <span className="truncate tracking-wide text-[12px]">Import Ops</span>}
                      </div>
                      {!isCollapsed && (
                        openDropdowns.import ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    {!isCollapsed && openDropdowns.import && (
                      <div className="mt-0.5 pl-2.5 pr-1 space-y-0.5 border-l-2 border-sky-200 ml-4 py-1">
                        {visibleImportSections.map((sec) => {
                          if (sec.isLeaf) {
                            const isLeafActive = activeTab === sec.target && (!sec.subTab || activeSubTab === sec.subTab);
                            return (
                              <button
                                key={sec.id}
                                onClick={() => handleItemClick(sec.target, sec.subTab)}
                                className={`w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                                  isLeafActive
                                    ? 'bg-sky-100/80 text-sky-950 font-bold'
                                    : 'text-slate-600 hover:bg-sky-50/70 hover:text-sky-800'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isLeafActive ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                                <span className="truncate">{sec.label}</span>
                              </button>
                            );
                          }
                          const isNestedOpen = !!openNested[sec.id];
                          return (
                            <div key={sec.id} className="space-y-0.5">
                              <button
                                onClick={(e) => toggleNested(sec.id, e)}
                                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-slate-700 hover:bg-sky-50/70"
                              >
                                <div className="flex items-center space-x-2">
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                  <span>{sec.label}</span>
                                </div>
                                {isNestedOpen ? <ChevronDown className="w-3 h-3 text-slate-400" /> : <ChevronRight className="w-3 h-3 text-slate-400" />}
                              </button>
                              {isNestedOpen && (
                                <div className="pl-3.5 pr-1 space-y-0.5 border-l border-sky-100 ml-3">
                                  {sec.items.map((sub) => {
                                    const isSubActive = activeTab === sub.target && activeSubTab === sub.subTab;
                                    return (
                                      <button
                                        key={sub.id}
                                        onClick={() => handleItemClick(sub.target, sub.subTab)}
                                        className={`w-full flex items-center space-x-2 px-2 py-1.5 rounded text-[11px] font-medium transition-all ${
                                          isSubActive ? 'bg-sky-100 text-sky-950 font-bold' : 'text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        <span className={`w-1 h-1 rounded-full ${isSubActive ? 'bg-[#0284C7]' : 'bg-slate-300'}`} />
                                        <span className="truncate">{sub.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* EXPORT > */}
                {visibleExportSections.length > 0 && (
                  <div>
                    <button
                      onClick={(e) => toggleDropdown('export', e)}
                      title={isCollapsed ? 'EXPORT' : undefined}
                      className={navItemClass(isExportActive && !openDropdowns.export)}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <FileText className={iconClass(isExportActive || openDropdowns.export)} />
                        {!isCollapsed && <span className="truncate tracking-wide text-[12px]">Export Ops</span>}
                      </div>
                      {!isCollapsed && (
                        openDropdowns.export ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    {!isCollapsed && openDropdowns.export && (
                      <div className="mt-0.5 pl-2.5 pr-1 space-y-0.5 border-l-2 border-sky-200 ml-4 py-1">
                        {visibleExportSections.map((sec) => {
                          if (sec.isLeaf) {
                            const isLeafActive = activeTab === sec.target && (!sec.subTab || activeSubTab === sec.subTab);
                            return (
                              <button
                                key={sec.id}
                                onClick={() => handleItemClick(sec.target, sec.subTab)}
                                className={`w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                                  isLeafActive ? 'bg-sky-100/80 text-sky-950 font-bold' : 'text-slate-600 hover:bg-sky-50/70'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isLeafActive ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                                <span className="truncate">{sec.label}</span>
                              </button>
                            );
                          }
                          const isNestedOpen = !!openNested[sec.id];
                          return (
                            <div key={sec.id} className="space-y-0.5">
                              <button
                                onClick={(e) => toggleNested(sec.id, e)}
                                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-slate-700 hover:bg-sky-50/70"
                              >
                                <div className="flex items-center space-x-2">
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                  <span>{sec.label}</span>
                                </div>
                                {isNestedOpen ? <ChevronDown className="w-3 h-3 text-slate-400" /> : <ChevronRight className="w-3 h-3 text-slate-400" />}
                              </button>
                              {isNestedOpen && (
                                <div className="pl-3.5 pr-1 space-y-0.5 border-l border-sky-100 ml-3">
                                  {sec.items.map((sub) => {
                                    const isSubActive = activeTab === sub.target && activeSubTab === sub.subTab;
                                    return (
                                      <button
                                        key={sub.id}
                                        onClick={() => handleItemClick(sub.target, sub.subTab)}
                                        className={`w-full flex items-center space-x-2 px-2 py-1.5 rounded text-[11px] font-medium transition-all ${
                                          isSubActive ? 'bg-sky-100 text-sky-950 font-bold' : 'text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        <span className={`w-1 h-1 rounded-full ${isSubActive ? 'bg-[#0284C7]' : 'bg-slate-300'}`} />
                                        <span className="truncate">{sub.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* CUSTOMS CLEARANCE (SAP GTS / Odoo 6-Stage Flow) */}
                {isModuleEnabled('customs_clearance') && isAllowed(['CUSTOMS_CLEARANCE_ACCESS']) && (
                  <button
                    type="button"
                    onClick={() => handleItemClick('customs_clearance')}
                    title={isCollapsed ? 'CUSTOMS CLEARANCE' : undefined}
                    aria-current={activeTab === 'customs_clearance' ? 'page' : undefined}
                    className={navItemClass(activeTab === 'customs_clearance')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Ship className={iconClass(activeTab === 'customs_clearance')} />
                      {!isCollapsed && <span className="truncate tracking-wide text-[12px]">Customs Clearance</span>}
                    </div>
                  </button>
                )}

                {/* TRANSACTIONS [1] > */}
                {visibleTransactionItems.length > 0 && (
                  <div>
                    <button
                      onClick={(e) => toggleDropdown('transactions', e)}
                      title={isCollapsed ? 'TRANSACTIONS' : undefined}
                      className={navItemClass(activeTab === 'transactions' && !openDropdowns.transactions)}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <span
                          style={{ backgroundColor: 'var(--erp-primary)' }}
                          className="w-[18px] h-[14px] rounded-[3px] text-white text-[9px] font-black flex items-center justify-center shrink-0"
                        >
                          $=
                        </span>
                        {!isCollapsed && <span className="truncate tracking-wide text-[12px]">Transactions</span>}
                      </div>
                      {!isCollapsed && (
                        openDropdowns.transactions ? <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </button>
                    {!isCollapsed && openDropdowns.transactions && (
                      <div className="mt-0.5 pl-2.5 pr-1 space-y-0.5 border-l-2 border-sky-200 ml-4 py-1">
                        {visibleTransactionItems.map((sec) => {
                          const isSecActive = activeTab === 'transactions' && activeSubTab === sec.subTab;
                          return (
                            <button
                              key={sec.id}
                              onClick={() => handleItemClick(sec.target, sec.subTab)}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                                isSecActive ? 'bg-sky-100/80 text-sky-950 font-bold' : 'text-slate-600 hover:bg-sky-50/70'
                              }`}
                            >
                              <div className="flex items-center space-x-2 truncate">
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isSecActive ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                                <span className="truncate uppercase">{sec.label}</span>
                              </div>
                              {sec.badge && (
                                <span
                                  style={{ backgroundColor: 'var(--erp-badge-bg)', color: 'var(--erp-badge-text)' }}
                                  className="w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0"
                                >
                                  {sec.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* ACCOUNTS > */}
                {visibleAccountsSections.length > 0 && (
                  <div>
                    <button
                      onClick={(e) => toggleDropdown('accounts', e)}
                      title={isCollapsed ? 'ACCOUNTS' : undefined}
                      className={navItemClass(activeTab === 'accounts' && !openDropdowns.accounts)}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <FileSpreadsheet className={iconClass(activeTab === 'accounts' || openDropdowns.accounts)} />
                        {!isCollapsed && <span className="truncate tracking-wide text-[12px]">Accounts</span>}
                      </div>
                      {!isCollapsed && (
                        openDropdowns.accounts ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    {!isCollapsed && openDropdowns.accounts && (
                      <div className="mt-0.5 pl-2.5 pr-1 space-y-1 border-l-2 border-sky-200 ml-4 py-1">
                        {visibleAccountsSections.map((sec) => {
                          const isNestedOpen = !!openNested[sec.id];
                          return (
                            <div key={sec.id} className="space-y-0.5">
                              <button
                                onClick={(e) => toggleNested(sec.id, e)}
                                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] font-bold text-slate-700 hover:bg-sky-50/70 uppercase"
                              >
                                <div className="flex items-center space-x-2">
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                  <span>{sec.label}</span>
                                </div>
                                {isNestedOpen ? <ChevronDown className="w-3 h-3 text-slate-400" /> : <ChevronRight className="w-3 h-3 text-slate-400" />}
                              </button>
                              {isNestedOpen && (
                                <div className="pl-3.5 pr-1 space-y-0.5 border-l border-sky-100 ml-3">
                                  {sec.items.map((sub) => {
                                    const isSubActive = activeTab === 'accounts' && activeSubTab === sub.subTab;
                                    return (
                                      <button
                                        key={sub.id}
                                        onClick={() => handleItemClick('accounts', sub.subTab)}
                                        className={`w-full flex items-center space-x-2 px-2 py-1.5 rounded text-[11px] font-medium transition-all ${
                                          isSubActive ? 'bg-sky-100 text-sky-950 font-bold' : 'text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        <span className={`w-1 h-1 rounded-full ${isSubActive ? 'bg-[#0284C7]' : 'bg-slate-300'}`} />
                                        <span className="truncate uppercase">{sub.label}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ─── SECTION: REPORTS ─────────────────────────────────── */}
            {showReportsSection && (
              <div className="space-y-0.5" data-group-collapsed={!isCollapsed && !moduleFilter.trim() && openGroups.REPORTS !== true ? 'true' : 'false'}>
                <SectionDivider label="REPORTS" isCollapsed={isCollapsed} collapsible open={Boolean(openGroups.REPORTS || moduleFilter.trim())} onToggle={() => toggleGroup('REPORTS')} />

                {isModuleEnabled('reports') && (isAdmin || canAccessTab('reports')) && (
                  <div>
                    <button
                      onClick={(e) => {
                        toggleDropdown('reports', e);
                        handleItemClick('reports');
                      }}
                      title={isCollapsed ? 'REPORTS' : undefined}
                      className={navItemClass(activeTab === 'reports')}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <BarChart2 className={iconClass(activeTab === 'reports')} />
                        {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">REPORTS</span>}
                      </div>
                      {!isCollapsed && (
                        openDropdowns.reports ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    {!isCollapsed && openDropdowns.reports && (
                      <div className="mt-0.5 pl-2.5 pr-1 space-y-0.5 border-l-2 border-sky-200 ml-4 py-1">
                        <button
                          onClick={() => handleItemClick('reports', 'analytics')}
                          className="w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-sky-50/70"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7]" />
                          <span className="truncate uppercase">BI &amp; EXPORT REPORTS</span>
                        </button>
                        <button
                          onClick={() => handleItemClick('reports', 'shipment_status')}
                          className="w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-sky-50/70"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                          <span className="truncate uppercase">SHIPMENT STATUS</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {isModuleEnabled('visits') && (isAdmin || canAccessTab('visits')) && (
                  <button
                    onClick={() => handleItemClick('visits')}
                    title={isCollapsed ? 'VISITS' : undefined}
                    className={navItemClass(activeTab === 'visits')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Handshake className={iconClass(activeTab === 'visits')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">VISITS</span>}
                    </div>
                  </button>
                )}

                {isModuleEnabled('driver_entry') && (isAdmin || canAccessTab('driver_entry')) && (
                  <button
                    onClick={() => handleItemClick('driver_entry')}
                    title={isCollapsed ? 'DRIVER ENTRY' : undefined}
                    className={navItemClass(activeTab === 'driver_entry')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Car className={iconClass(activeTab === 'driver_entry')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">DRIVER ENTRY</span>}
                    </div>
                  </button>
                )}
              </div>
            )}

            {/* ─── SECTION: HR MANAGEMENT ───────────────────────────── */}
            {showHrSection && (
              <div className="space-y-0.5" data-group-collapsed={!isCollapsed && !moduleFilter.trim() && openGroups.HR !== true ? 'true' : 'false'}>
                <SectionDivider label="HR MANAGEMENT" isCollapsed={isCollapsed} collapsible open={Boolean(openGroups.HR || moduleFilter.trim())} onToggle={() => toggleGroup('HR')} />

                {(isAdmin || canAccessTab('hr_dashboard')) && (
                  <button
                    onClick={() => handleItemClick('hr_dashboard')}
                    title={isCollapsed ? 'HR DASHBOARD' : undefined}
                    className={navItemClass(activeTab === 'hr_dashboard' || activeTab === 'hr_dashboard_tab')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Gauge className={iconClass(activeTab === 'hr_dashboard' || activeTab === 'hr_dashboard_tab')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">HR DASHBOARD</span>}
                    </div>
                  </button>
                )}

                {(isAdmin || canAccessTab('employees')) && (
                  <div>
                    <button
                      onClick={(e) => {
                        toggleDropdown('employees', e);
                        handleItemClick('employees');
                      }}
                      title={isCollapsed ? 'EMPLOYEES' : undefined}
                      className={navItemClass(activeTab === 'employees' || activeTab === 'performance' || activeTab === 'recruitment')}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <User className={iconClass(activeTab === 'employees')} />
                        {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">EMPLOYEES</span>}
                      </div>
                      {!isCollapsed && (
                        openDropdowns.employees ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    {!isCollapsed && openDropdowns.employees && (
                      <div className="mt-0.5 pl-2.5 pr-1 space-y-0.5 border-l-2 border-sky-200 ml-4 py-1">
                        <button
                          onClick={() => handleItemClick('employees')}
                          className={`w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold ${
                            activeTab === 'employees' ? 'bg-sky-100/80 text-sky-950 font-bold' : 'text-slate-600 hover:bg-sky-50/70'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${activeTab === 'employees' ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                          <span className="truncate uppercase">EMPLOYEE DIRECTORY</span>
                        </button>
                        {isModuleEnabled('performance') && (
                        <button
                          onClick={() => handleItemClick('performance')}
                          className={`w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold ${
                            activeTab === 'performance' ? 'bg-sky-100/80 text-sky-950 font-bold' : 'text-slate-600 hover:bg-sky-50/70'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${activeTab === 'performance' ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                          <span className="truncate uppercase">PERFORMANCE &amp; OKRS</span>
                        </button>
                        )}
                        {isModuleEnabled('recruitment') && (
                        <button
                          onClick={() => handleItemClick('recruitment')}
                          className={`w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold ${
                            activeTab === 'recruitment' ? 'bg-sky-100/80 text-sky-950 font-bold' : 'text-slate-600 hover:bg-sky-50/70'
                          }`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${activeTab === 'recruitment' ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                          <span className="truncate uppercase">RECRUITMENT</span>
                        </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {(isAdmin || canAccessTab('attendance')) && (
                  <button
                    onClick={() => handleItemClick('attendance')}
                    title={isCollapsed ? 'ATTENDANCE' : undefined}
                    className={navItemClass(activeTab === 'attendance')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Fingerprint className={iconClass(activeTab === 'attendance')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">ATTENDANCE</span>}
                    </div>
                    {!isCollapsed && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                  </button>
                )}

                {isModuleEnabled('payroll') && (isAdmin || canAccessTab('payroll')) && (
                  <button
                    onClick={() => handleItemClick('payroll')}
                    title={isCollapsed ? 'PAYROLL' : undefined}
                    className={navItemClass(activeTab === 'payroll')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Receipt className={iconClass(activeTab === 'payroll')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">PAYROLL</span>}
                    </div>
                    {!isCollapsed && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                  </button>
                )}

                {isModuleEnabled('assets') && (isAdmin || canAccessTab('assets')) && (
                  <button
                    onClick={() => handleItemClick('assets')}
                    title={isCollapsed ? 'ASSETS' : undefined}
                    className={navItemClass(activeTab === 'assets')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Building2 className={iconClass(activeTab === 'assets')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">ASSETS</span>}
                    </div>
                    {!isCollapsed && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                  </button>
                )}
              </div>
            )}

            {/* ─── SECTION: TASK MANAGEMENT ─────────────────────────── */}
            {showTaskSection && (
              <div className="space-y-0.5" data-group-collapsed={!isCollapsed && !moduleFilter.trim() && openGroups.TASK !== true ? 'true' : 'false'}>
                <SectionDivider label="TASK MANAGEMENT" isCollapsed={isCollapsed} collapsible open={Boolean(openGroups.TASK || moduleFilter.trim())} onToggle={() => toggleGroup('TASK')} />

                {isModuleEnabled('workspace') && (isAdmin || canAccessTab('todo')) && (
                  <button
                    onClick={() => handleItemClick('todo')}
                    title={isCollapsed ? 'TODO DASHBOARD' : undefined}
                    className={navItemClass(activeTab === 'todo')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Gauge className={iconClass(activeTab === 'todo')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">TODO DASHBOARD</span>}
                    </div>
                  </button>
                )}

                {isModuleEnabled('workspace') && (isAdmin || canAccessTab('my_day')) && (
                  <button
                    onClick={() => handleItemClick('my_day')}
                    title={isCollapsed ? 'MY DAY' : undefined}
                    className={navItemClass(activeTab === 'my_day')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <CalendarCheck className={iconClass(activeTab === 'my_day')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">MY DAY</span>}
                    </div>
                  </button>
                )}

                {isModuleEnabled('workspace') && (isAdmin || canAccessTab('next_7_days')) && (
                  <button
                    onClick={() => handleItemClick('next_7_days')}
                    title={isCollapsed ? 'NEXT 7 DAYS' : undefined}
                    className={navItemClass(activeTab === 'next_7_days')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <CalendarDays className={iconClass(activeTab === 'next_7_days')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">NEXT 7 DAYS</span>}
                    </div>
                  </button>
                )}

                {isModuleEnabled('workspace') && (isAdmin || canAccessTab('workspace')) && (
                  <div>
                    <button
                      onClick={() => handleItemClick('workspace')}
                      title={isCollapsed ? 'WORKSPACE' : undefined}
                      className={navItemClass(activeTab === 'workspace')}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <FileText className={iconClass(activeTab === 'workspace')} />
                        {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">WORKSPACE</span>}
                      </div>
                      {!isCollapsed && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                    </button>
                  </div>
                )}

                {isModuleEnabled('calendar') && (isAdmin || canAccessTab('calendar')) && (
                  <button
                    onClick={() => handleItemClick('calendar')}
                    title={isCollapsed ? 'MY CALENDAR' : undefined}
                    className={navItemClass(activeTab === 'calendar')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Calendar className={iconClass(activeTab === 'calendar')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">MY CALENDAR</span>}
                    </div>
                  </button>
                )}
              </div>
            )}

            {/* ─── SECTION: MASTER ──────────────────────────────────── */}
            {showMasterSection && (
              <div className="space-y-0.5" data-group-collapsed={!isCollapsed && !moduleFilter.trim() && openGroups.MASTER !== true ? 'true' : 'false'}>
                <SectionDivider label="MASTER" isCollapsed={isCollapsed} collapsible open={Boolean(openGroups.MASTER || moduleFilter.trim())} onToggle={() => toggleGroup('MASTER')} />

                {isModuleEnabled('partners') && (isAdmin || canAccessTab('buyers')) && (
                  <button
                    onClick={() => handleItemClick('buyers')}
                    title={isCollapsed ? 'BUYERS' : undefined}
                    className={navItemClass(activeTab === 'buyers')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Handshake className={iconClass(activeTab === 'buyers')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">BUYERS</span>}
                    </div>
                  </button>
                )}

                {isModuleEnabled('partners') && (isAdmin || canAccessTab('suppliers')) && (
                  <button
                    onClick={() => handleItemClick('suppliers')}
                    title={isCollapsed ? 'SUPPLIERS' : undefined}
                    className={navItemClass(activeTab === 'suppliers')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <Users className={iconClass(activeTab === 'suppliers')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">SUPPLIERS</span>}
                    </div>
                  </button>
                )}

                {isModuleEnabled('partners') && (isAdmin || canAccessTab('brokers')) && (
                  <button
                    onClick={() => handleItemClick('brokers')}
                    title={isCollapsed ? 'BROKERS' : undefined}
                    className={navItemClass(activeTab === 'brokers')}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <UserPlus className={iconClass(activeTab === 'brokers')} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">BROKERS</span>}
                    </div>
                  </button>
                )}

                {isModuleEnabled('products') && (isAdmin || canAccessTab('products')) && (
                  <div>
                    <button
                      onClick={(e) => {
                        toggleDropdown('products', e);
                        handleItemClick('products');
                      }}
                      title={isCollapsed ? 'PRODUCTS' : undefined}
                      className={navItemClass(activeTab === 'products')}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <Boxes className={iconClass(activeTab === 'products')} />
                        {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">PRODUCTS</span>}
                      </div>
                      {!isCollapsed && (
                        openDropdowns.products ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    {!isCollapsed && openDropdowns.products && (
                      <div className="mt-0.5 pl-2.5 pr-1 space-y-0.5 border-l-2 border-sky-200 ml-4 py-1">
                        <button
                          onClick={() => handleItemClick('products')}
                          className={`w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold ${
                            activeTab === 'products' ? 'bg-sky-100/80 text-sky-950 font-bold' : 'text-slate-600 hover:bg-sky-50/70'
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7]" />
                          <span className="truncate uppercase">SPICES &amp; COMMODITIES</span>
                        </button>
                        <button
                          onClick={() => handleItemClick('inventory', 'stock')}
                          className="w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-sky-50/70"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                          <span className="truncate uppercase">STOCK &amp; LOTS</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {visibleMasterSections.length > 0 && (
                  <div>
                    <button
                      onClick={(e) => toggleDropdown('masters', e)}
                      title={isCollapsed ? 'MASTERS' : undefined}
                      className={navItemClass(activeTab === 'masters' && !openDropdowns.masters)}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <ListChecks className={iconClass(activeTab === 'masters' || openDropdowns.masters)} />
                        {!isCollapsed && <span className="truncate tracking-wide uppercase text-[11.5px]">MASTERS</span>}
                      </div>
                      {!isCollapsed && (
                        openDropdowns.masters ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                      )}
                    </button>
                    {!isCollapsed && openDropdowns.masters && (
                      <div className="mt-0.5 pl-2.5 pr-1 space-y-0.5 border-l-2 border-sky-200 ml-4 py-1">
                        {visibleMasterSections.map((sec) => {
                          const isSecActive = activeTab === 'masters' && activeSubTab === sec.subTab;
                          return (
                            <button
                              key={sec.id}
                              onClick={() => handleItemClick(sec.target, sec.subTab)}
                              className={`w-full flex items-center space-x-2 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                                isSecActive ? 'bg-sky-100/80 text-sky-950 font-bold' : 'text-slate-600 hover:bg-sky-50/70'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isSecActive ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                              <span className="truncate">{sec.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ─── SECTION: USER MANAGEMENT ─────────────────────────── */}
            {showUserMgmtSection && (
              <div className="space-y-0.5 pb-2" data-group-collapsed={!isCollapsed && !moduleFilter.trim() && openGroups.USER_MGMT !== true ? 'true' : 'false'}>
                <SectionDivider label="USER MANAGEMENT" isCollapsed={isCollapsed} collapsible open={Boolean(openGroups.USER_MGMT || moduleFilter.trim())} onToggle={() => toggleGroup('USER_MGMT')} />

                <div>
                  <button
                    onClick={(e) => toggleDropdown('user_mgmt', e)}
                    title={isCollapsed ? 'USER MANAGEMENT' : undefined}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[11.5px] font-bold transition-all ${
                      openDropdowns.user_mgmt
                        ? 'bg-[var(--erp-primary)] text-white shadow-sm'
                        : activeTab === 'user_mgmt'
                        ? 'bg-[var(--erp-primary-soft)] text-[var(--erp-primary-text)] border-l-[3px] border-[var(--erp-primary)]'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                    } ${isCollapsed ? 'justify-center px-2' : ''}`}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <UserCog className={`w-[17px] h-[17px] shrink-0 ${openDropdowns.user_mgmt ? 'text-white' : 'text-[var(--erp-primary)]'}`} />
                      {!isCollapsed && <span className="truncate tracking-wide uppercase">USER MANAGEMENT</span>}
                    </div>
                    {!isCollapsed && (
                      openDropdowns.user_mgmt ? <ChevronDown className="w-3.5 h-3.5 text-white/90" /> : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>

                  {!isCollapsed && openDropdowns.user_mgmt && (
                    <div className="mt-1 pl-2.5 pr-1 space-y-0.5 border-l-2 border-sky-200 ml-4 py-1">
                      {(isAdmin || hasPermission('PERMISSIONS_ACCESS')) && (
                        <button
                          onClick={() => handleItemClick('user_mgmt', 'permissions')}
                          className={`w-full flex items-center space-x-2.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                            activeTab === 'user_mgmt' && (!activeSubTab || activeSubTab === 'permissions')
                              ? 'bg-sky-100/90 text-sky-950 font-bold'
                              : 'text-slate-600 hover:bg-sky-50/70'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full shrink-0 ${activeTab === 'user_mgmt' && (!activeSubTab || activeSubTab === 'permissions') ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                          <span className="truncate uppercase">PERMISSIONS</span>
                        </button>
                      )}
                      {(isAdmin || hasPermission('ROLES_ACCESS')) && (
                        <button
                          onClick={() => handleItemClick('user_mgmt', 'roles')}
                          className={`w-full flex items-center space-x-2.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                            activeTab === 'user_mgmt' && activeSubTab === 'roles'
                              ? 'bg-sky-100/90 text-sky-950 font-bold'
                              : 'text-slate-600 hover:bg-sky-50/70'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full shrink-0 ${activeTab === 'user_mgmt' && activeSubTab === 'roles' ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                          <span className="truncate uppercase">ROLES</span>
                        </button>
                      )}
                      {(isAdmin || hasPermission('USERS_ACCESS')) && (
                        <button
                          onClick={() => handleItemClick('user_mgmt', 'users')}
                          className={`w-full flex items-center space-x-2.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                            activeTab === 'user_mgmt' && activeSubTab === 'users'
                              ? 'bg-sky-100/90 text-sky-950 font-bold'
                              : 'text-slate-600 hover:bg-sky-50/70'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full shrink-0 ${activeTab === 'user_mgmt' && activeSubTab === 'users' ? 'bg-[#0284C7]' : 'bg-slate-400'}`} />
                          <span className="truncate uppercase">USERS</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}

        {/* ─── PUBLISHED LOW-CODE CUSTOM APPS (Visible to Authorized Business Users) ─── */}
        {!isInactiveUser && Array.isArray(publishedApps) && publishedApps.length > 0 && (
          <div className="space-y-0.5 pt-1">
            {Object.entries(
              publishedApps.reduce((acc, app) => {
                const grp = String(app.sidebar_group || 'CUSTOM APPS').toUpperCase();
                if (!acc[grp]) acc[grp] = [];
                acc[grp].push(app);
                return acc;
              }, {})
            ).map(([grpLabel, apps]) => (
              <div key={grpLabel} className="space-y-0.5">
                <SectionDivider label={grpLabel} isCollapsed={isCollapsed} />
                {apps.map((app) => {
                  const tabId = `custom_app:${app.entity_key}`;
                  const isActive = activeTab === tabId;
                  return (
                    <button
                      key={app.entity_key}
                      type="button"
                      onClick={() => handleItemClick(tabId, null)}
                      title={isCollapsed ? app.label : app.description || app.label}
                      className={navItemClass(isActive)}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <Blocks className={iconClass(isActive)} />
                        {!isCollapsed && (
                          <span className="truncate tracking-wide uppercase text-[11.5px]">
                            {app.label}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </nav>

      {/* ─── 3. CLEAN MINIMAL FOOTER (Dev Tools hidden unless Dev Mode is ON) ─── */}
      {isCollapsed ? (
        <div
          style={{ borderColor: 'var(--erp-border)' }}
          className="px-2 py-2.5 border-t bg-slate-50/40 flex flex-col items-center space-y-1.5 shrink-0"
        >
          {canDev && devMode && (
            <>
              <button
                type="button"
                onClick={() => handleItemClick('builder', null)}
                title="Low-Code App Builder (Dev Mode)"
                className={`p-2 rounded-lg transition-all ${
                  activeTab === 'builder' ? 'text-white shadow-sm' : 'text-violet-600 hover:bg-violet-50'
                }`}
                style={activeTab === 'builder' ? { backgroundColor: '#7c3aed' } : undefined}
              >
                <Blocks className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleItemClick('docs', null)}
                title="Docs & SOPs (Dev Mode)"
                className={`p-2 rounded-lg transition-all ${
                  activeTab === 'docs' ? 'text-white shadow-sm' : 'text-sky-600 hover:bg-sky-50'
                }`}
                style={activeTab === 'docs' ? { backgroundColor: 'var(--erp-primary)' } : undefined}
              >
                <BookOpen className="w-4 h-4" />
              </button>
            </>
          )}
          {(isAdmin || hasPermission('ROLES_EDIT')) && (
            <button
              type="button"
              onClick={() => handleItemClick('settings_studio', null)}
              title="Settings Studio"
              className={`p-2 rounded-lg transition-all ${
                activeTab === 'settings_studio' ? 'text-white shadow-sm' : 'text-slate-500 hover:bg-slate-100'
              }`}
              style={activeTab === 'settings_studio' ? { backgroundColor: 'var(--erp-primary)' } : undefined}
            >
              <Palette className="w-4 h-4" />
            </button>
          )}
        </div>
      ) : (
        <div
          style={{ borderColor: 'var(--erp-border)' }}
          className="px-3 py-2.5 border-t bg-slate-50/40 space-y-1.5 shrink-0"
        >
          {canDev && devMode && (
            <div className="p-1.5 rounded-xl bg-violet-50/60 border border-violet-200/70 space-y-0.5 mb-1">
              <div className="flex items-center justify-between px-2 py-0.5">
                <span className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-violet-700">
                  Dev Mode
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-pulse" />
              </div>
              <button
                type="button"
                onClick={() => handleItemClick('builder', null)}
                className={`w-full flex items-center space-x-2.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  activeTab === 'builder'
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'text-violet-900 hover:bg-violet-100/80'
                }`}
              >
                <Blocks className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Low-Code Builder</span>
              </button>
              <button
                type="button"
                onClick={() => handleItemClick('docs', null)}
                className={`w-full flex items-center space-x-2.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                  activeTab === 'docs'
                    ? 'text-white shadow-xs'
                    : 'text-slate-700 hover:bg-violet-100/60'
                }`}
                style={activeTab === 'docs' ? { backgroundColor: 'var(--erp-primary)' } : undefined}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Docs &amp; SOPs</span>
              </button>
            </div>
          )}

          {(isAdmin || hasPermission('ROLES_EDIT')) && (
            <button
              type="button"
              onClick={() => handleItemClick('settings_studio', null)}
              className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-[11px] font-bold tracking-wide transition-all ${
                activeTab === 'settings_studio'
                  ? 'text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              style={activeTab === 'settings_studio' ? { backgroundColor: 'var(--erp-primary)' } : undefined}
            >
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Settings Studio</span>
            </button>
          )}

          <div className="flex items-center justify-between px-1 pt-0.5 text-[10px] text-slate-400 font-medium">
            <span className="truncate">{isAdmin ? 'Admin Access' : normalizedRole}</span>
            <span className="flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 erp-live-dot" />
              <span>Live</span>
            </span>
          </div>
        </div>
      )}

      {/* Interactive Floating Flyout Menu (ONLY when collapsed to icon rail) */}
      {isCollapsed && hoverTip && (
        <div
          role="tooltip"
          onMouseEnter={cancelHideTip}
          onMouseLeave={scheduleHideTip}
          style={{
            top: `${hoverTip.top}px`,
            left: `${hoverTip.left}px`,
            backgroundColor: 'var(--erp-surface-raised)',
            borderColor: 'var(--erp-border-strong)',
            boxShadow: '0 16px 40px rgba(15, 23, 42, 0.22)',
          }}
          className="fixed z-[160] w-64 rounded-[12px] border p-3 pointer-events-auto space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12.5px] font-bold" style={{ color: 'var(--erp-text)' }}>
              {hoverTip.title}
            </span>
            <span
              style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
              className="px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wider shrink-0"
            >
              {hoverTip.group}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--erp-text-muted)' }}>
            {hoverTip.desc}
          </p>
          {hoverTip.links && hoverTip.links.length > 0 && (
            <div className="pt-2 border-t flex flex-col gap-0.5" style={{ borderColor: 'var(--erp-border)' }}>
              {hoverTip.links.map((lk) => (
                <button
                  key={`${lk.tab}-${lk.subTab || 'root'}`}
                  type="button"
                  onClick={() => {
                    handleItemClick(lk.tab, lk.subTab || null);
                    setHoverTip(null);
                  }}
                  style={{ color: 'var(--erp-primary-text)' }}
                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-[7px] text-[11.5px] font-semibold hover:bg-[var(--erp-primary-soft)] transition-colors text-left"
                >
                  <span>{lk.label}</span>
                  <ChevronRight className="w-3 h-3 opacity-70" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

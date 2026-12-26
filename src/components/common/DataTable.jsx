import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Search,
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  Plus,
  Inbox,
  X,
  SlidersHorizontal,
  Check,
  Bookmark,
  BookmarkPlus,
  Trash2,
} from 'lucide-react';

export default function DataTable({
  columns = [],
  data = [],
  loading = false,
  keyField = 'id',
  title = 'Data Export',
  searchable = true,
  searchPlaceholder = 'Search records...',
  initialSort = { key: null, direction: 'asc' },
  initialPageSize = 10,
  pageSizeOptions = [10, 25, 50, 100],
  onRowClick = null,
  actions = null,
  emptyTitle = 'No records found',
  emptySubtitle = 'There are no entries matching your search or filter criteria.',
  emptyIcon: EmptyIcon = Inbox,
  onAdd = null,
  addLabel = 'Add Record',
  exportable = true,
  onExport = null,
  selectable = false,
  onSelectionChange = null,
  bulkActions = null,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState(initialSort);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [showSaveView, setShowSaveView] = useState(false);
  const [newViewName, setNewViewName] = useState('');
  const colMenuRef = useRef(null);

  const storageKey = useMemo(
    () => `erp_cols_v1_${String(title || 'table').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    [title]
  );
  const viewsStorageKey = useMemo(
    () => `erp_views_v1_${String(title || 'table').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
    [title]
  );

  const [savedViews, setSavedViews] = useState(() => {
    try {
      const raw = localStorage.getItem(viewsStorageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(viewsStorageKey);
      setSavedViews(raw ? JSON.parse(raw) : []);
    } catch {
      setSavedViews([]);
    }
    setStatusFilter('ALL');
  }, [viewsStorageKey]);

  const statusChips = useMemo(() => {
    const counts = new Map();
    for (const row of data || []) {
      const raw = row?.status;
      if (typeof raw === 'string' && raw.trim() && raw.length <= 28) {
        const key = raw.trim().toUpperCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    }
    if (counts.size < 2 || counts.size > 6) return [];
    return Array.from(counts.entries()).map(([key, count]) => ({
      id: key,
      label: key.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()),
      count,
    }));
  }, [data]);

  const persistViews = (next) => {
    setSavedViews(next);
    try { localStorage.setItem(viewsStorageKey, JSON.stringify(next)); } catch {}
  };

  const handleSaveView = () => {
    const clean = newViewName.trim();
    if (!clean) return;
    const preset = {
      id: `vw-${Date.now()}`,
      name: clean,
      searchTerm,
      statusFilter,
      hiddenCols,
      pageSize,
    };
    persistViews([...savedViews.filter((v) => v.name.toLowerCase() !== clean.toLowerCase()), preset]);
    setNewViewName('');
    setShowSaveView(false);
  };

  const applySavedView = (v) => {
    setSearchTerm(v.searchTerm || '');
    setStatusFilter(v.statusFilter || 'ALL');
    setHiddenCols(Array.isArray(v.hiddenCols) ? v.hiddenCols : []);
    if (v.pageSize) setPageSize(Number(v.pageSize));
    setCurrentPage(1);
  };

  const [hiddenCols, setHiddenCols] = useState(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setHiddenCols(raw ? JSON.parse(raw) : []);
    } catch {
      setHiddenCols([]);
    }
  }, [storageKey]);

  useEffect(() => {
    if (!colMenuOpen) return;
    const onOutside = (e) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target)) setColMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [colMenuOpen]);

  const toggleColumn = (colKey) => {
    setHiddenCols((prev) => {
      const next = prev.includes(colKey) ? prev.filter((k) => k !== colKey) : [...prev, colKey];
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols.includes(c.key) || c.key === 'actions'),
    [columns, hiddenCols]
  );

  const handleSort = (key, sortable = true) => {
    if (!sortable) return;
    setSortConfig((prev) => {
      if (prev.key === key) {
        if (prev.direction === 'asc') return { key, direction: 'desc' };
        return { key: null, direction: 'asc' };
      }
      return { key, direction: 'asc' };
    });
  };

  const filteredData = useMemo(() => {
    let list = data;
    if (statusFilter !== 'ALL') {
      list = list.filter((row) => String(row?.status || '').trim().toUpperCase() === statusFilter);
    }
    if (!searchTerm.trim()) return list;
    const term = searchTerm.toLowerCase();
    return list.filter((row) =>
      columns.some((col) => {
        const val = typeof col.exportValue === 'function' ? col.exportValue(row) : row[col.key];
        if (val === null || val === undefined || typeof val === 'object') return false;
        return String(val).toLowerCase().includes(term);
      })
    );
  }, [data, searchTerm, statusFilter, columns]);

  const sortedData = useMemo(() => {
    if (!sortConfig.key) return filteredData;
    return [...filteredData].sort((a, b) => {
      const aVal = a[sortConfig.key];
      const bVal = b[sortConfig.key];
      if (aVal === null || aVal === undefined) return 1;
      if (bVal === null || bVal === undefined) return -1;
      const aNum = typeof aVal === 'number' ? aVal : Number(String(aVal).replace(/[$,₹₫€£,\s]/g, ''));
      const bNum = typeof bVal === 'number' ? bVal : Number(String(bVal).replace(/[$,₹₫€£,\s]/g, ''));
      if (String(aVal).trim() !== '' && String(bVal).trim() !== '' && !Number.isNaN(aNum) && !Number.isNaN(bNum)) {
        return sortConfig.direction === 'asc' ? aNum - bNum : bNum - aNum;
      }
      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();
      if (aStr < bStr) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aStr > bStr) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  }, [filteredData, sortConfig]);

  const totalEntries = sortedData.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(1);
  }, [totalPages, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
    setSelectedKeys(new Set());
  }, [title, searchTerm]);

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalEntries);
  const paginatedData = sortedData.slice(startIndex, endIndex);

  const toggleAllVisible = () => {
    const keys = paginatedData.map((r, i) => r[keyField] ?? `row-${startIndex + i}`);
    const allSelected = keys.length > 0 && keys.every((k) => selectedKeys.has(k));
    const next = new Set(selectedKeys);
    keys.forEach((k) => (allSelected ? next.delete(k) : next.add(k)));
    setSelectedKeys(next);
    if (onSelectionChange) onSelectionChange(Array.from(next));
  };

  const toggleOne = (key) => {
    const next = new Set(selectedKeys);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelectedKeys(next);
    if (onSelectionChange) onSelectionChange(Array.from(next));
  };

  const handleExportCSV = () => {
    if (onExport) return onExport(sortedData);
    if (!sortedData || sortedData.length === 0) return;
    const exportCols = visibleColumns.filter(
      (col) => !col.excludeFromExport && String(col.key || '').toLowerCase() !== 'actions'
    );
    const csvCell = (raw) => {
      const s = raw === null || raw === undefined ? '' : typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
      const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const headers = exportCols.map((col) =>
      csvCell(typeof col.header === 'string' ? col.header : col.exportLabel || col.key || '')
    );
    const rows = sortedData.map((row) =>
      exportCols.map((col) => csvCell(typeof col.exportValue === 'function' ? col.exportValue(row) : row[col.key])).join(',')
    );
    const blob = new Blob(['\uFEFF' + [headers.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(title || 'export').toLowerCase().replace(/[^a-z0-9]/g, '_')}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;
    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      let start = Math.max(1, currentPage - 2);
      const end = Math.min(totalPages, start + maxVisible - 1);
      if (end - start < maxVisible - 1) start = Math.max(1, end - maxVisible + 1);
      for (let i = start; i <= end; i++) pages.push(i);
    }
    return pages;
  };

  const toggleableCols = columns.filter((c) => c.key && c.key !== 'actions');

  return (
    <div
      style={{
        backgroundColor: 'var(--erp-surface)',
        borderColor: 'var(--erp-border)',
        boxShadow: 'var(--erp-card-shadow)',
      }}
      className="rounded-[10px] border overflow-hidden flex flex-col w-full max-w-full"
    >
      {/* ─── Command Bar Toolbar ─── */}
      <div
        style={{ borderColor: 'var(--erp-border)' }}
        className="px-3.5 py-2.5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      >
        <div className="flex items-center gap-2.5 flex-wrap">
          {searchable && (
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: 'var(--erp-text-muted)' }} />
              <input
                type="text"
                placeholder={searchPlaceholder}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  backgroundColor: 'var(--erp-surface-muted)',
                  borderColor: 'var(--erp-border)',
                  color: 'var(--erp-text)',
                }}
                className="w-full border rounded-[6px] pl-8 pr-7 py-1.5 text-xs focus:outline-none transition-colors"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-[var(--erp-border)]"
                  style={{ color: 'var(--erp-text-muted)' }}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {selectable && selectedKeys.size > 0 && (
            <div
              style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[6px] text-[11px] font-semibold"
            >
              <span className="tabular-nums">{selectedKeys.size} selected</span>
              {bulkActions}
              <button type="button" onClick={() => setSelectedKeys(new Set())} className="underline text-[10px] opacity-80 hover:opacity-100">
                Clear
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap self-end sm:self-center">
          {actions}

          {/* Save Current Table View Preset */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSaveView((v) => !v)}
              title="Save current search, filter, and columns as a view"
              style={{
                backgroundColor: showSaveView ? 'var(--erp-primary-soft)' : 'var(--erp-surface)',
                borderColor: showSaveView ? 'var(--erp-primary)' : 'var(--erp-border)',
                color: showSaveView ? 'var(--erp-primary-text)' : 'var(--erp-text)',
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border rounded-[6px] text-[11px] font-semibold hover:bg-[var(--erp-surface-muted)] transition-colors"
            >
              <BookmarkPlus className="w-3.5 h-3.5" style={{ color: showSaveView ? 'var(--erp-primary)' : 'var(--erp-text-muted)' }} />
              <span className="hidden lg:inline">Save View</span>
            </button>
            {showSaveView && (
              <div
                style={{
                  backgroundColor: 'var(--erp-surface-raised)',
                  borderColor: 'var(--erp-border)',
                  boxShadow: 'var(--erp-popover-shadow)',
                }}
                className="absolute right-0 mt-1.5 w-60 rounded-[10px] border p-2.5 z-40 space-y-2"
              >
                <div className="text-[10.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                  Save Table View
                </div>
                <input
                  type="text"
                  value={newViewName}
                  onChange={(e) => setNewViewName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveView()}
                  placeholder="e.g. Pending Approvals"
                  style={{
                    backgroundColor: 'var(--erp-surface-muted)',
                    borderColor: 'var(--erp-border)',
                    color: 'var(--erp-text)',
                  }}
                  className="w-full border rounded-[6px] px-2.5 py-1.5 text-xs focus:outline-none"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSaveView(false)}
                    className="px-2 py-1 text-[11px] font-semibold rounded"
                    style={{ color: 'var(--erp-text-muted)' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveView}
                    style={{ backgroundColor: 'var(--erp-primary)', color: '#ffffff' }}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-[6px]"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}
          </div>

          <select
            value={pageSize}
            aria-label="Rows per page"
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            style={{
              backgroundColor: 'var(--erp-surface)',
              borderColor: 'var(--erp-border)',
              color: 'var(--erp-text)',
            }}
            className="border rounded-[6px] px-2 py-1.5 text-[11px] font-semibold cursor-pointer tabular-nums focus:outline-none"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt} / page
              </option>
            ))}
          </select>

          {toggleableCols.length > 2 && (
            <div className="relative" ref={colMenuRef}>
              <button
                type="button"
                onClick={() => setColMenuOpen((v) => !v)}
                title="Customize visible columns"
                style={{
                  backgroundColor: 'var(--erp-surface)',
                  borderColor: 'var(--erp-border)',
                  color: 'var(--erp-text)',
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border rounded-[6px] text-[11px] font-semibold hover:bg-[var(--erp-surface-muted)] transition-colors"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" style={{ color: 'var(--erp-text-muted)' }} />
                <span className="hidden md:inline">Columns</span>
              </button>
              {colMenuOpen && (
                <div
                  style={{
                    backgroundColor: 'var(--erp-surface-raised)',
                    borderColor: 'var(--erp-border)',
                    boxShadow: 'var(--erp-popover-shadow)',
                  }}
                  className="absolute right-0 mt-1.5 w-52 rounded-[10px] border p-1.5 z-40 max-h-64 overflow-y-auto"
                >
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--erp-text-muted)' }}>
                    Visible Columns
                  </div>
                  {toggleableCols.map((col) => {
                    const checked = !hiddenCols.includes(col.key);
                    return (
                      <button
                        key={col.key}
                        type="button"
                        onClick={() => toggleColumn(col.key)}
                        className="w-full flex items-center justify-between px-2 py-1.5 rounded-[6px] text-xs hover:bg-[var(--erp-surface-muted)] transition-colors text-left"
                        style={{ color: 'var(--erp-text)' }}
                      >
                        <span className="truncate">{typeof col.header === 'string' ? col.header : col.key}</span>
                        {checked && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--erp-primary)' }} />}
                      </button>
                    );
                  })}
                  {hiddenCols.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setHiddenCols([]);
                        try { localStorage.removeItem(storageKey); } catch {}
                      }}
                      className="w-full mt-1 pt-1.5 border-t text-[11px] font-semibold text-center py-1"
                      style={{ borderColor: 'var(--erp-border)', color: 'var(--erp-primary)' }}
                    >
                      Reset Columns
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {exportable && (
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={loading || totalEntries === 0}
              title="Export filtered records to CSV"
              style={{
                backgroundColor: 'var(--erp-surface)',
                borderColor: 'var(--erp-border)',
                color: 'var(--erp-text)',
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border rounded-[6px] text-[11px] font-semibold hover:bg-[var(--erp-surface-muted)] transition-colors disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" style={{ color: 'var(--erp-text-muted)' }} />
              <span>CSV</span>
            </button>
          )}

          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              style={{ backgroundColor: 'var(--erp-primary)', color: '#ffffff' }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[6px] text-[11px] font-semibold hover:opacity-90 transition-opacity shadow-xs whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{String(addLabel).replace(/^\+\s*/, '')}</span>
            </button>
          )}
        </div>
      </div>

      {/* ─── Quick Filter Pills & Saved Table Views Row ─── */}
      {(statusChips.length > 0 || savedViews.length > 0) && (
        <div
          style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
          className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {statusChips.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => { setStatusFilter('ALL'); setCurrentPage(1); }}
                  style={
                    statusFilter === 'ALL'
                      ? { backgroundColor: 'var(--erp-primary)', color: '#ffffff' }
                      : { backgroundColor: 'var(--erp-surface)', color: 'var(--erp-text-muted)', borderColor: 'var(--erp-border)' }
                  }
                  className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors"
                >
                  All ({data.length})
                </button>
                {statusChips.map((chip) => {
                  const active = statusFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => { setStatusFilter(chip.id); setCurrentPage(1); }}
                      style={
                        active
                          ? { backgroundColor: 'var(--erp-primary)', color: '#ffffff', borderColor: 'var(--erp-primary)' }
                          : { backgroundColor: 'var(--erp-surface)', color: 'var(--erp-text)', borderColor: 'var(--erp-border)' }
                      }
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors hover:border-[var(--erp-primary)]"
                    >
                      {chip.label} <span className="opacity-75 tabular-nums">({chip.count})</span>
                    </button>
                  );
                })}
              </>
            )}
          </div>

          {savedViews.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1" style={{ color: 'var(--erp-text-muted)' }}>
                <Bookmark className="w-3 h-3" /> Views:
              </span>
              {savedViews.map((v) => (
                <span
                  key={v.id}
                  style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary-text)' }}
                  className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full text-[10.5px] font-semibold"
                >
                  <button type="button" onClick={() => applySavedView(v)} className="hover:underline">
                    {v.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete view ${v.name}`}
                    onClick={() => persistViews(savedViews.filter((x) => x.id !== v.id))}
                    className="p-0.5 rounded-full hover:bg-black/10"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ─── Grid Body ─── */}
      <div className="overflow-x-auto min-h-[220px] w-full">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10">
            <tr style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)' }} className="border-b">
              {selectable && (
                <th style={{ padding: 'var(--erp-cell-py) var(--erp-cell-px)' }} className="w-9">
                  <input
                    type="checkbox"
                    aria-label="Select all visible rows"
                    checked={
                      paginatedData.length > 0 &&
                      paginatedData.every((r, i) => selectedKeys.has(r[keyField] ?? `row-${startIndex + i}`))
                    }
                    onChange={toggleAllVisible}
                    className="rounded cursor-pointer"
                  />
                </th>
              )}
              {visibleColumns.map((col) => {
                const isSorted = sortConfig.key === col.key;
                const isSortable = col.sortable !== false;
                const alignCls = col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left';
                return (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key, isSortable)}
                    style={{
                      padding: 'calc(var(--erp-cell-py) + 1px) var(--erp-cell-px)',
                      color: isSorted ? 'var(--erp-primary-text)' : 'var(--erp-text-muted)',
                    }}
                    className={`text-[10.5px] font-semibold uppercase tracking-[0.04em] select-none whitespace-nowrap ${alignCls} ${
                      col.width || ''
                    } ${isSortable ? 'cursor-pointer hover:opacity-80' : ''}`}
                  >
                    <div className={`inline-flex items-center gap-1 ${col.align === 'right' ? 'justify-end' : col.align === 'center' ? 'justify-center' : 'justify-start'}`}>
                      <span>{col.header}</span>
                      {isSortable && (
                        <span className="shrink-0">
                          {isSorted ? (
                            sortConfig.direction === 'asc' ? (
                              <ChevronUp className="w-3.5 h-3.5" style={{ color: 'var(--erp-primary)' }} />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--erp-primary)' }} />
                            )
                          ) : (
                            <ChevronsUpDown className="w-3 h-3 opacity-35" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={i} style={{ borderColor: 'var(--erp-border)' }} className="border-b last:border-b-0">
                  {selectable && <td style={{ padding: 'var(--erp-cell-py) var(--erp-cell-px)' }}><div className="erp-skeleton h-3.5 w-3.5" /></td>}
                  {visibleColumns.map((col, j) => (
                    <td key={j} style={{ padding: 'var(--erp-cell-py) var(--erp-cell-px)' }}>
                      <div className="erp-skeleton h-3.5 w-3/4" />
                    </td>
                  ))}
                </tr>
              ))
            ) : paginatedData.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length + (selectable ? 1 : 0)} className="px-6 py-14 text-center">
                  <div className="flex flex-col items-center justify-center gap-2.5 max-w-sm mx-auto">
                    <div
                      style={{ backgroundColor: 'var(--erp-surface-muted)', borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}
                      className="w-11 h-11 rounded-[10px] border flex items-center justify-center"
                    >
                      <EmptyIcon className="w-5 h-5" />
                    </div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--erp-text)' }}>{emptyTitle}</p>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--erp-text-muted)' }}>{emptySubtitle}</p>
                    {onAdd && (
                      <button
                        type="button"
                        onClick={onAdd}
                        style={{ backgroundColor: 'var(--erp-primary)', color: '#ffffff' }}
                        className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[6px] text-xs font-semibold hover:opacity-90"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{String(addLabel).replace(/^\+\s*/, '')}</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              paginatedData.map((row, rowIdx) => {
                const keyVal = row[keyField] ?? `row-${startIndex + rowIdx}`;
                const isSelected = selectedKeys.has(keyVal);
                const isClickable = !!onRowClick;
                return (
                  <tr
                    key={keyVal}
                    onClick={() => isClickable && onRowClick(row)}
                    style={{
                      borderColor: 'var(--erp-border)',
                      color: 'var(--erp-text)',
                      backgroundColor: isSelected ? 'var(--erp-primary-soft)' : undefined,
                      fontSize: 'var(--erp-font-table)',
                    }}
                    className={`border-b last:border-b-0 transition-colors ${
                      isClickable ? 'cursor-pointer' : ''
                    } hover:bg-[var(--erp-row-hover)]`}
                  >
                    {selectable && (
                      <td
                        style={{ padding: 'var(--erp-cell-py) var(--erp-cell-px)' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleOne(keyVal)}
                          className="rounded cursor-pointer"
                        />
                      </td>
                    )}
                    {visibleColumns.map((col) => {
                      const val = row[col.key];
                      const alignCls =
                        col.align === 'right'
                          ? 'text-right tabular-nums'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left';
                      return (
                        <td
                          key={col.key}
                          style={{ padding: 'var(--erp-cell-py) var(--erp-cell-px)' }}
                          className={`${alignCls} ${col.numeric ? 'tabular-nums' : ''} ${col.width || ''}`}
                        >
                          {col.render ? col.render(val, row, startIndex + rowIdx) : val ?? '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* ─── Footer & Pagination ─── */}
      {!loading && totalEntries > 0 && (
        <div
          style={{ borderColor: 'var(--erp-border)', backgroundColor: 'var(--erp-surface-muted)' }}
          className="px-3.5 py-2 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]"
        >
          <div style={{ color: 'var(--erp-text-muted)' }} className="font-medium tabular-nums">
            Showing <strong style={{ color: 'var(--erp-text)' }}>{startIndex + 1}</strong>–
            <strong style={{ color: 'var(--erp-text)' }}>{endIndex}</strong> of{' '}
            <strong style={{ color: 'var(--erp-text)' }}>{totalEntries}</strong>
            {searchTerm && <span className="italic ml-1">(filtered from {data.length})</span>}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1 self-end sm:self-center">
              {[
                { icon: ChevronsLeft, label: 'First Page', disabled: currentPage === 1, onClick: () => setCurrentPage(1) },
                { icon: ChevronLeft, label: 'Previous Page', disabled: currentPage === 1, onClick: () => setCurrentPage((p) => Math.max(1, p - 1)) },
              ].map((b) => {
                const Icon = b.icon;
                return (
                  <button
                    key={b.label}
                    type="button"
                    onClick={b.onClick}
                    disabled={b.disabled}
                    title={b.label}
                    style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}
                    className="p-1.5 rounded-[6px] border hover:bg-[var(--erp-surface-muted)] disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}

              {getPageNumbers().map((pageNum) => {
                const active = currentPage === pageNum;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setCurrentPage(pageNum)}
                    style={
                      active
                        ? { backgroundColor: 'var(--erp-primary)', color: '#ffffff', borderColor: 'var(--erp-primary)' }
                        : { backgroundColor: 'var(--erp-surface)', color: 'var(--erp-text-muted)', borderColor: 'var(--erp-border)' }
                    }
                    className="w-7 h-7 rounded-[6px] text-[11px] font-semibold border tabular-nums hover:opacity-90"
                  >
                    {pageNum}
                  </button>
                );
              })}

              {[
                { icon: ChevronRight, label: 'Next Page', disabled: currentPage === totalPages, onClick: () => setCurrentPage((p) => Math.min(totalPages, p + 1)) },
                { icon: ChevronsRight, label: 'Last Page', disabled: currentPage === totalPages, onClick: () => setCurrentPage(totalPages) },
              ].map((b) => {
                const Icon = b.icon;
                return (
                  <button
                    key={b.label}
                    type="button"
                    onClick={b.onClick}
                    disabled={b.disabled}
                    title={b.label}
                    style={{ backgroundColor: 'var(--erp-surface)', borderColor: 'var(--erp-border)', color: 'var(--erp-text-muted)' }}
                    className="p-1.5 rounded-[6px] border hover:bg-[var(--erp-surface-muted)] disabled:opacity-35 disabled:cursor-not-allowed"
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

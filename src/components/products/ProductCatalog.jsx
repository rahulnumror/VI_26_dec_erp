import React, { useState, useEffect } from 'react';
import { 
  Wheat, 
  Search, 
  Filter, 
  Plus, 
  Download, 
  Box, 
  TrendingUp, 
  AlertTriangle, 
  Tag, 
  PackageCheck,
  Pencil,
  Trash2,
  X
} from 'lucide-react';
import api from '../../services/api';
import CustomFieldsPanel from '../common/CustomFieldsPanel';
import DataTable from '../common/DataTable';

const FALLBACK_PRODUCTS = [
  { id: 'SP-001', name: 'Aniseed / Anise Cigar', category: 'Whole Spices', grade: 'Grade A Premium', origin: 'Vietnam / India', stockMT: 140, priceMT: '$3,800', packaging: '25kg Jute Bag', status: 'In Stock' },
  { id: 'SP-002', name: 'Black Pepper 550 G/L', category: 'Whole Spices', grade: 'Export Quality', origin: 'Kerala / Vietnam', stockMT: 420, priceMT: '$6,400', packaging: '50kg PP Bag', status: 'In Stock' },
  { id: 'SP-003', name: 'Green Cardamom 8mm+', category: 'Whole Spices', grade: 'Bold Green', origin: 'Guatemala / India', stockMT: 35, priceMT: '$22,500', packaging: '10kg Vacuum Carton', status: 'Low Stock' },
  { id: 'SP-004', name: 'Nutmeg & Javitri (Mace)', category: 'Whole Spices', grade: 'Sound Clean', origin: 'Indonesia / India', stockMT: 85, priceMT: '$8,900', packaging: '25kg Kraft Bag', status: 'In Stock' },
  { id: 'AG-101', name: 'Perfumed Rice DT 8', category: 'Commodities & Grains', grade: '5% Broken Sortex', origin: 'Vietnam', stockMT: 1200, priceMT: '$610', packaging: '50kg PP Bag', status: 'In Stock' },
  { id: 'AG-102', name: 'Indian Aromatic Tea (Dooars)', category: 'Commodities & Grains', grade: 'BOP / BP Grade', origin: 'West Bengal, India', stockMT: 210, priceMT: '$2,850', packaging: '35kg Paper Sacks', status: 'In Stock' },
  { id: 'FD-201', name: 'Rice DDGS 45% Protein', category: 'Animal Feed Ingredients', grade: 'Feed Grade', origin: 'India', stockMT: 3400, priceMT: '$285', packaging: 'Bulk / Loose in Container', status: 'In Stock' },
  { id: 'FD-202', name: 'Soybean Meal De-hulled', category: 'Animal Feed Ingredients', grade: '48% Protein Non-GMO', origin: 'India', stockMT: 2800, priceMT: '$460', packaging: '50kg Bag / Bulk', status: 'In Stock' },
];

const mapProduct = (p) => ({
  id: p.id,
  name: p.name,
  category: p.category,
  grade: p.grade,
  origin: p.origin,
  stockMT: p.stock_mt ?? p.stockMT,
  priceMT: p.price_mt ?? p.priceMT,
  packaging: p.packaging,
  status: p.status,
});

export default function ProductCatalog() {
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editProduct, setEditProduct] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState(null);

  const [products, setProducts] = useState(FALLBACK_PRODUCTS);

  const notify = (type, msg) => {
    setNotification({ type, msg });
    setTimeout(() => setNotification(null), 3500);
  };

  const refreshProducts = async () => {
    const data = await api.getProducts();
    if (data && data.length > 0) {
      setProducts(data.map(mapProduct));
    }
  };

  useEffect(() => {
    refreshProducts();
  }, []);

  const [newProd, setNewProd] = useState({
    name: '',
    category: 'Whole Spices',
    grade: 'Grade A',
    origin: 'India',
    stockMT: 100,
    priceMT: '$1,000',
    packaging: '50kg PP Bag'
  });

  const filteredProducts = products.filter(p => {
    const matchesCat = activeCategory === 'ALL' || p.category === activeCategory;
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.origin.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newProd.name) return;
    setSaving(true);
    try {
      const result = await api.createProduct({
        name: newProd.name,
        category: newProd.category,
        grade: newProd.grade,
        origin: newProd.origin,
        stock_mt: Number(newProd.stockMT),
        price_mt: newProd.priceMT,
        packaging: newProd.packaging,
        status: 'In Stock',
      });

      if (result) {
        notify('success', `"${result.name}" added to catalog.`);
        await refreshProducts();
      } else {
        // Fallback: add locally
        const created = {
          id: `PRD-${Date.now().toString().slice(-4)}`,
          ...newProd,
          status: 'In Stock'
        };
        setProducts(prev => [...prev, created]);
        notify('success', 'Product added locally.');
      }
      setShowAddModal(false);
      setNewProd({ name: '', category: 'Whole Spices', grade: 'Grade A', origin: 'India', stockMT: 100, priceMT: '$1,000', packaging: '50kg PP Bag' });
    } catch {
      notify('error', 'Failed to add product.');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (product) => {
    setEditProduct({ ...product });
    setShowEditModal(true);
  };

  const handleEditProduct = async (e) => {
    e.preventDefault();
    if (!editProduct.name) return;
    setSaving(true);
    try {
      const result = await api.updateProduct(editProduct.id, {
        name: editProduct.name,
        category: editProduct.category,
        grade: editProduct.grade,
        origin: editProduct.origin,
        stock_mt: Number(editProduct.stockMT),
        price_mt: editProduct.priceMT,
        packaging: editProduct.packaging,
        status: editProduct.status,
      });

      if (result) {
        notify('success', `"${editProduct.name}" updated successfully.`);
      } else {
        // Fallback: update locally
        setProducts(prev => prev.map(p => p.id === editProduct.id ? editProduct : p));
        notify('success', 'Product updated locally.');
      }
      await refreshProducts();
      setShowEditModal(false);
      setEditProduct(null);
    } catch {
      notify('error', 'Failed to update product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (id) => {
    setSaving(true);
    try {
      const result = await api.deleteProduct(id);
      if (result !== null) {
        notify('success', 'Product deleted successfully.');
      } else {
        setProducts(prev => prev.filter(p => p.id !== id));
        notify('success', 'Product removed locally.');
      }
      await refreshProducts();
    } catch {
      notify('error', 'Failed to delete product.');
    } finally {
      setSaving(false);
      setDeleteConfirmId(null);
    }
  };

  return (
    <div className="p-6 space-y-6">
      {/* Notification Banner */}
      {notification && (
        <div className={`fixed top-4 right-4 z-[9999] flex items-center space-x-2 px-4 py-3 rounded-lg shadow-lg border text-xs font-bold transition-all ${notification.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
          <span>{notification.type === 'success' ? '✓' : '✕'}</span>
          <span>{notification.msg}</span>
        </div>
      )}

      {/* Top Banner */}
      <div className="erp-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5">
        <div className="flex items-center space-x-3.5">
          <div
            className="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--erp-primary-soft)', color: 'var(--erp-primary)' }}
          >
            <Wheat className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-display font-bold tracking-tight" style={{ color: 'var(--erp-text)' }}>
              Product Catalog &amp; Commodities
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--erp-text-muted)' }}>
              Certified export stocks · Real-time tonnage, moisture grades &amp; contract pricing
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => {
              if (!products.length) return;
              const headers = ['ID', 'Name', 'Category', 'Origin', 'Grade', 'Stock', 'Price/MT', 'Status'];
              const esc = (v) => {
                const s = String(v ?? '');
                return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
              };
              const rows = products.map((p) =>
                [p.id, p.name, p.category, p.origin, p.grade, p.stockMT ?? p.stock_mt ?? '', p.priceMT ?? p.price_mt ?? '', p.status].map(esc).join(',')
              );
              const blob = new Blob(['\uFEFF' + [headers.map(esc).join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `product_catalog_${new Date().toISOString().split('T')[0]}.csv`;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              URL.revokeObjectURL(url);
            }}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-white border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-md shadow-sm transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>EXPORT CATALOG</span>
          </button>
          <button 
            onClick={() => setShowAddModal(true)}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-[#1E40AF] hover:bg-blue-800 text-white text-xs font-semibold rounded-md shadow-sm transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#FDE68A]" />
            <span>ADD PRODUCT</span>
          </button>
        </div>
      </div>

      {/* Inventory KPI Summary (computed dynamically from live products) */}
      {(() => {
        const parseQty = (p) => {
          const raw = p.stock_mt ?? p.stockMT ?? 0;
          const n = parseFloat(String(raw).replace(/[^0-9.-]/g, ''));
          return Number.isNaN(n) ? 0 : n;
        };
        const totalStock = products.reduce((acc, p) => acc + parseQty(p), 0);
        const categoriesMap = {};
        products.forEach((p) => {
          const cat = String(p.category || 'General');
          categoriesMap[cat] = (categoriesMap[cat] || 0) + parseQty(p);
        });
        const topCats = Object.entries(categoriesMap).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const cards = [
          { label: 'TOTAL STOCK VOLUME', val: `${totalStock.toLocaleString()} MT`, sub: `${products.length} Active SKUs`, icon: Box, color: 'text-[#1E40AF]' },
          ...topCats.map(([cat, qty], idx) => ({
            label: cat.toUpperCase(),
            val: `${qty.toLocaleString()} MT`,
            sub: `${products.filter((p) => String(p.category || 'General') === cat).length} SKUs`,
            icon: idx === 0 ? Wheat : idx === 1 ? PackageCheck : TrendingUp,
            color: idx === 0 ? 'text-[#D97706]' : idx === 1 ? 'text-[#1E40AF]' : 'text-purple-700',
          })),
        ];
        return (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map((c) => {
              const IconComp = c.icon;
              return (
                <div key={c.label} className="bg-white p-4 rounded-lg border border-[#E2E8F0] shadow-card">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500 uppercase truncate">{c.label}</span>
                    <IconComp className={`w-4 h-4 shrink-0 ${c.color}`} />
                  </div>
                  <p className="text-2xl font-black text-slate-900 mt-2">{c.val}</p>
                  <span className="text-[11px] font-semibold text-slate-500">{c.sub}</span>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Main Table Card */}
      <DataTable
        columns={[
          {
            key: 'id',
            header: 'PRODUCT SKU',
            render: (val) => <span className="font-mono font-bold text-[#1E40AF]">{val}</span>
          },
          {
            key: 'name',
            header: 'COMMODITY NAME',
            render: (val) => <strong className="text-slate-900">{val}</strong>
          },
          {
            key: 'category',
            header: 'CATEGORY',
            render: (val) => <span className="text-slate-600 text-xs">{val}</span>
          },
          {
            key: 'grade',
            header: 'GRADE & SPEC',
            render: (val) => <span className="font-semibold text-slate-700">{val}</span>
          },
          {
            key: 'origin',
            header: 'ORIGIN',
            render: (val) => <span className="text-slate-700">{val}</span>
          },
          {
            key: 'stockMT',
            header: 'STOCK (MT)',
            align: 'right',
            render: (val) => <span className="font-mono font-bold text-slate-900">{val} MT</span>
          },
          {
            key: 'priceMT',
            header: 'INDICATIVE FOB',
            align: 'right',
            render: (val) => <span className="font-mono font-bold text-slate-900">{val}</span>
          },
          {
            key: 'packaging',
            header: 'PACKAGING',
            render: (val) => <span className="text-slate-500 text-xs">{val}</span>
          },
          {
            key: 'status',
            header: 'STATUS',
            align: 'center',
            render: (val) => (
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                val === 'In Stock' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' :
                'bg-amber-100 text-[#B45309] border border-amber-200'
              }`}>
                {val}
              </span>
            )
          },
          {
            key: 'actions',
            header: 'ACTIONS',
            sortable: false,
            align: 'center',
            render: (_, p) => (
              <div className="flex items-center justify-center space-x-1">
                <button
                  onClick={() => openEditModal(p)}
                  title="Edit Product"
                  className="p-1.5 rounded hover:bg-amber-100 text-[#D97706] transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {deleteConfirmId === p.id ? (
                  <div className="flex items-center space-x-1">
                    <button
                      onClick={() => handleDeleteProduct(p.id)}
                      disabled={saving}
                      className="px-2 py-1 bg-red-600 text-white rounded text-[10px] font-bold hover:bg-red-700 disabled:opacity-50"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => setDeleteConfirmId(null)}
                      className="px-2 py-1 border border-slate-200 text-slate-600 rounded text-[10px] font-bold hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setDeleteConfirmId(p.id)}
                    title="Delete Product"
                    className="p-1.5 rounded hover:bg-red-100 text-red-500 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )
          }
        ]}
        data={filteredProducts}
        title="Commodity_Product_Catalog"
        searchPlaceholder="Search commodity SKU, name, grade, origin..."
        onAdd={() => setShowAddModal(true)}
        addLabel="+ Add Commodity SKU"
        actions={
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {['ALL', 'Whole Spices', 'Commodities & Grains', 'Animal Feed Ingredients'].map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 py-1 rounded text-xs font-bold transition-all ${
                  activeCategory === cat
                    ? 'bg-[#1E40AF] text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        }
      />


      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 uppercase">Add Commodity SKU to Catalog</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddProduct} className="space-y-4 text-xs">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Commodity / Spice Name *</label>
                <input 
                  type="text"
                  required
                  placeholder="e.g. Clove Whole Lal Pari / Jasmine Rice"
                  value={newProd.name}
                  onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                  className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Category</label>
                  <select 
                    value={newProd.category}
                    onChange={(e) => setNewProd({ ...newProd, category: e.target.value })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  >
                    <option value="Whole Spices">Whole Spices</option>
                    <option value="Commodities & Grains">Commodities &amp; Grains</option>
                    <option value="Animal Feed Ingredients">Animal Feed Ingredients</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Grade / Quality</label>
                  <input 
                    type="text"
                    placeholder="e.g. Grade A / Sortex Clean"
                    value={newProd.grade}
                    onChange={(e) => setNewProd({ ...newProd, grade: e.target.value })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Origin</label>
                <input 
                  type="text"
                  placeholder="e.g. India / Vietnam"
                  value={newProd.origin}
                  onChange={(e) => setNewProd({ ...newProd, origin: e.target.value })}
                  className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Stock Quantity (MT)</label>
                  <input 
                    type="number"
                    value={newProd.stockMT}
                    onChange={(e) => setNewProd({ ...newProd, stockMT: Number(e.target.value) })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Indicative Price ($/MT)</label>
                  <input 
                    type="text"
                    value={newProd.priceMT}
                    onChange={(e) => setNewProd({ ...newProd, priceMT: e.target.value })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Packaging</label>
                <input 
                  type="text"
                  placeholder="e.g. 50kg PP Bag"
                  value={newProd.packaging}
                  onChange={(e) => setNewProd({ ...newProd, packaging: e.target.value })}
                  className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                />
              </div>

              {editProduct?.id && (
                <CustomFieldsPanel entityType="product" entityId={editProduct.id} />
              )}

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 border border-[#E2E8F0] rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 bg-[#1E40AF] text-white rounded-md text-xs font-semibold hover:bg-blue-800 shadow-sm disabled:opacity-60">
                  {saving ? 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {showEditModal && editProduct && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900 uppercase">Edit Product — {editProduct.id}</h3>
              <button onClick={() => { setShowEditModal(false); setEditProduct(null); }} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditProduct} className="space-y-4 text-xs">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Commodity / Spice Name *</label>
                <input 
                  type="text"
                  required
                  value={editProduct.name}
                  onChange={(e) => setEditProduct({ ...editProduct, name: e.target.value })}
                  className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Category</label>
                  <select 
                    value={editProduct.category}
                    onChange={(e) => setEditProduct({ ...editProduct, category: e.target.value })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  >
                    <option value="Whole Spices">Whole Spices</option>
                    <option value="Commodities & Grains">Commodities &amp; Grains</option>
                    <option value="Animal Feed Ingredients">Animal Feed Ingredients</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Grade / Quality</label>
                  <input 
                    type="text"
                    value={editProduct.grade}
                    onChange={(e) => setEditProduct({ ...editProduct, grade: e.target.value })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Origin</label>
                <input 
                  type="text"
                  value={editProduct.origin}
                  onChange={(e) => setEditProduct({ ...editProduct, origin: e.target.value })}
                  className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Stock Quantity (MT)</label>
                  <input 
                    type="number"
                    value={editProduct.stockMT}
                    onChange={(e) => setEditProduct({ ...editProduct, stockMT: Number(e.target.value) })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Indicative Price ($/MT)</label>
                  <input 
                    type="text"
                    value={editProduct.priceMT}
                    onChange={(e) => setEditProduct({ ...editProduct, priceMT: e.target.value })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Packaging</label>
                  <input 
                    type="text"
                    value={editProduct.packaging}
                    onChange={(e) => setEditProduct({ ...editProduct, packaging: e.target.value })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">Status</label>
                  <select 
                    value={editProduct.status}
                    onChange={(e) => setEditProduct({ ...editProduct, status: e.target.value })}
                    className="w-full bg-white border border-[#E2E8F0] rounded-md px-3 py-2 text-xs focus:outline-none focus:border-[#1E40AF] font-medium"
                  >
                    <option value="In Stock">In Stock</option>
                    <option value="Low Stock">Low Stock</option>
                    <option value="Out of Stock">Out of Stock</option>
                  </select>
                </div>
              </div>

              {editProduct?.id && (
                <CustomFieldsPanel entityType="product" entityId={editProduct.id} />
              )}

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => { setShowEditModal(false); setEditProduct(null); }} className="px-4 py-2 border border-[#E2E8F0] rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-50">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-4 py-2 bg-[#1E40AF] text-white rounded-md text-xs font-semibold hover:bg-blue-800 shadow-sm disabled:opacity-60">
                  {saving ? 'Saving...' : 'Update Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

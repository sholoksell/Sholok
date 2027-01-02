import { useState, useEffect, useCallback } from 'react';
import {
  Plus, Search, Pencil, Trash2, ToggleLeft, ToggleRight,
  ChevronLeft, ChevronRight, CheckCircle2, X, Filter, RotateCcw,
  Zap, ArrowLeft, Check, Package, Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import api from '@/lib/axios';
import { bdInputs, bdIso, formatBd } from '@/lib/bdTime';

function imgUrl(thumb: string | null | undefined): string | null {
  if (!thumb) return null;
  if (/^(https?:|data:|blob:)/i.test(thumb)) return thumb;
  return thumb.startsWith('/') ? thumb : `/${thumb}`;
}

interface FlashSale {
  id: number; title: string; description: string;
  discountType: 'percentage' | 'fixed'; discountValue: number;
  startDate: string; endDate: string; minPurchaseAmount: number;
  badge: string; isActive: boolean; status: string; productCount: number;
  createdAt: string;
}

interface ApiProduct {
  id: number; name: string; sku: string;
  regularPrice: number; salePrice: number | null;
  stock: number; lowStockThreshold: number;
  thumbnail: string | null; status: string;
  brandName: string; categoryId: number | null;
  categoryName: string; mainCategoryName: string; subCategoryName: string;
}

interface Category { id: number; name: string; parent_id: number | null; level: number; }
interface Brand { id: number; name: string; }
interface Meta { categories: Category[]; brands: Brand[]; mainCategoryCount: number; }

interface ProdFilters {
  name: string; sku: string;
  mainCategoryId: string; subcategoryId: string; thirdCategoryId: string; fourthCategoryId: string;
  brandId: string; status: string; priceMin: string; priceMax: string; stockAvailability: string;
}

const EMPTY_PROD_FILTERS: ProdFilters = {
  name: '', sku: '', mainCategoryId: '', subcategoryId: '', thirdCategoryId: '', fourthCategoryId: '',
  brandId: '', status: '', priceMin: '', priceMax: '', stockAvailability: '',
};

interface ProductConfig {
  productId: number;
  flashSalePrice: string;
  flashSaleQuantity: string;
  perCustomerLimit: string;
}

interface FormState {
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  productIds: number[];
  productConfigs: ProductConfig[];
}

const EMPTY_FORM: FormState = {
  title: '', startDate: '', endDate: '', startTime: '', endTime: '',
  productIds: [], productConfigs: [],
};

function fmtPrice(n: number) {
  return '৳' + n.toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

const errorText = (e: unknown, fallback: string) =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;

function saleBadge(sale: FlashSale) {
  const colorMap: Record<string, string> = {
    active: 'bg-green-500', scheduled: 'bg-blue-500', expired: 'bg-gray-400', inactive: 'bg-orange-400',
  };
  return (
    <span className={`inline-flex items-center gap-1 text-xs text-white font-semibold px-2 py-0.5 rounded-full ${colorMap[sale.status] ?? 'bg-gray-400'}`}>
      {sale.status.charAt(0).toUpperCase() + sale.status.slice(1)}
    </span>
  );
}

type ActiveView = 'list' | 'selectProducts' | 'configure' | 'review' | 'success';

// ── Step Progress Bar ──────────────────────────────────────────────
function StepProgress({ step }: { step: 1 | 2 | 3 }) {
  const done = (n: number) => step > n;
  const active = (n: number) => step === n;
  const circleCls = (n: number) =>
    done(n) ? 'bg-green-500 text-white' : active(n) ? 'bg-gray-900 text-white' : 'bg-gray-200 text-gray-500';
  const lineCls = (n: number) => done(n) ? 'bg-amber-400' : 'bg-gray-200';
  const labelCls = (n: number) => active(n) ? 'font-semibold text-gray-900' : 'font-medium text-gray-400';
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-6 py-4 mb-6 flex items-center">
      <div className="flex items-center gap-2 shrink-0">
        <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${circleCls(1)}`}>
          {done(1) ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : '01'}
        </div>
        <span className={`text-sm ${labelCls(1)}`}>Select Products</span>
      </div>
      <div className={`flex-1 h-0.5 mx-4 max-w-[90px] ${lineCls(1)}`} />
      <div className="flex items-center gap-2 shrink-0">
        <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${circleCls(2)}`}>
          {done(2) ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : '02'}
        </div>
        <span className={`text-sm ${labelCls(2)}`}>Configure Flash Sale</span>
      </div>
      <div className={`flex-1 h-0.5 mx-4 max-w-[90px] ${lineCls(2)}`} />
      <div className="flex items-center gap-2 shrink-0">
        <div className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs ${circleCls(3)}`}>
          {done(3) ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : '03'}
        </div>
        <span className={`text-sm ${labelCls(3)}`}>Review Campaign</span>
      </div>
    </div>
  );
}

// ── Page Header (shared across workflow steps) ─────────────────────
function WorkflowHeader({ onBack, editingId }: { onBack: () => void; editingId: number | null }) {
  return (
    <div className="bg-white border-b border-gray-200 shadow-sm mb-0">
      <div className="max-w-[1500px] mx-auto px-6 py-3 flex items-center gap-3">
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 transition-colors">
          <ArrowLeft className="w-4 h-4" /> Flash Sales
        </button>
        <span className="text-gray-300">›</span>
        <div className="flex items-center gap-1.5">
          <Zap className="w-4 h-4 fill-amber-400 text-amber-400" />
          <span className="text-sm font-semibold text-gray-900">
            {editingId ? `Edit Flash Sale #${editingId}` : 'New Flash Sale'}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function FlashSales() {
  const [sales, setSales] = useState<FlashSale[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('list');
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [selectedProductsMap, setSelectedProductsMap] = useState<Record<number, ApiProduct>>({});

  const [meta, setMeta] = useState<Meta>({ categories: [], brands: [], mainCategoryCount: 0 });
  const [filters, setFilters] = useState<ProdFilters>(EMPTY_PROD_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<ProdFilters>(EMPTY_PROD_FILTERS);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [products, setProducts] = useState<ApiProduct[]>([]);
  const [prodLoading, setProdLoading] = useState(false);
  const [prodTotal, setProdTotal] = useState(0);
  const [prodPage, setProdPage] = useState(1);
  const [configErrors, setConfigErrors] = useState<Record<string, string>>({});

  const [deleteTarget, setDeleteTarget] = useState<FlashSale | null>(null);

  const PROD_LIMIT = 24;
  const LIMIT = 20;
  const totalPages = Math.ceil(total / LIMIT);

  const fetchSales = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/flash-sales', {
        params: { search, status: statusFilter, page, limit: LIMIT },
      });
      setSales(data.items ?? []);
      setTotal(data.total ?? 0);
    } catch (e) { alert(errorText(e, 'Could not load flash sales')); }
    finally { setLoading(false); }
  }, [search, statusFilter, page]);

  useEffect(() => { fetchSales(); }, [fetchSales]);

  const fetchProducts = useCallback(async (f: ProdFilters, pg: number) => {
    setProdLoading(true);
    try {
      const { data } = await api.get('/flash-sales/products', {
        params: { ...f, page: pg, limit: PROD_LIMIT },
      });
      setProducts(data.items ?? []);
      setProdTotal(data.total ?? 0);
    } catch { /* ignore */ }
    finally { setProdLoading(false); }
  }, []);

  const fetchMeta = useCallback(async () => {
    try {
      const { data } = await api.get('/flash-sales/meta');
      setMeta(data);
    } catch { /* ignore */ }
  }, []);

  const mainCategories = meta.categories.filter(c => c.level === 1);
  const subCategories  = filters.mainCategoryId ? meta.categories.filter(c => c.parent_id === Number(filters.mainCategoryId)) : [];
  const thirdCategories = filters.subcategoryId ? meta.categories.filter(c => c.parent_id === Number(filters.subcategoryId)) : [];
  const fourthCategories = filters.thirdCategoryId ? meta.categories.filter(c => c.parent_id === Number(filters.thirdCategoryId)) : [];

  const openCreate = async () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setSelectedProductsMap({});
    setFilters(EMPTY_PROD_FILTERS);
    setAppliedFilters(EMPTY_PROD_FILTERS);
    setProducts([]);
    setProdPage(1);
    setActiveView('selectProducts');
    await fetchMeta();
    await fetchProducts(EMPTY_PROD_FILTERS, 1);
  };

  const openEdit = async (sale: FlashSale) => {
    setEditingId(sale.id);
    try {
      const { data } = await api.get(`/flash-sales/${sale.id}`);
      const sd = data.startDate ? bdInputs(data.startDate) : { date: '', time: '' };
      const ed = data.endDate ? bdInputs(data.endDate) : { date: '', time: '' };

      const existingProducts = data.products ?? [];
      const pIds = existingProducts.map((p: { id: number }) => p.id);
      const pConfigs: ProductConfig[] = existingProducts.map((p: {
        id: number; flashSalePrice: number; flashSaleQuantity: number; perCustomerLimit: number;
      }) => ({
        productId: p.id,
        flashSalePrice: String(p.flashSalePrice || ''),
        flashSaleQuantity: String(p.flashSaleQuantity || ''),
        perCustomerLimit: String(p.perCustomerLimit || 1),
      }));

      const pMap: Record<number, ApiProduct> = {};
      existingProducts.forEach((p: {
        id: number; name: string; sku: string; regularPrice: number;
        salePrice: number | null; stock: number; thumbnail: string | null;
      }) => {
        pMap[p.id] = {
          id: p.id, name: p.name, sku: p.sku,
          regularPrice: p.regularPrice, salePrice: p.salePrice,
          stock: p.stock, thumbnail: p.thumbnail || null,
          lowStockThreshold: 5, status: 'active', brandName: '',
          categoryId: null, categoryName: '', mainCategoryName: '', subCategoryName: '',
        };
      });
      setSelectedProductsMap(pMap);

      setForm({
        title: data.title,
        startDate: sd.date,
        endDate: ed.date,
        startTime: sd.time,
        endTime: ed.time,
        productIds: pIds,
        productConfigs: pConfigs,
      });
      setFilters(EMPTY_PROD_FILTERS);
      setAppliedFilters(EMPTY_PROD_FILTERS);
      setProducts([]);
      setProdPage(1);
      setActiveView('selectProducts');
      await fetchMeta();
      await fetchProducts(EMPTY_PROD_FILTERS, 1);
    } catch (e) { alert(errorText(e, 'Could not open this flash sale')); }
  };

  const goToConfigure = () => {
    const pConfigs: ProductConfig[] = form.productIds.map(id => {
      const existing = form.productConfigs.find(c => c.productId === id);
      if (existing) return existing;
      const p = selectedProductsMap[id];
      const price = p ? Math.round(Number(p.salePrice ?? p.regularPrice) * 0.8) : 0;
      return {
        productId: id,
        flashSalePrice: p ? String(price) : '',
        flashSaleQuantity: p ? String(Math.min(10, p.stock)) : '10',
        perCustomerLimit: '2',
      };
    });
    setForm(f => ({ ...f, productConfigs: pConfigs }));
    setConfigErrors({});
    setActiveView('configure');
  };

  const validateConfigure = () => {
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = 'Campaign name is required';
    if (!form.startDate) errs.startDate = 'Start date is required';
    if (!form.startTime) errs.startTime = 'Start time is required';
    if (!form.endDate) errs.endDate = 'End date is required';
    if (!form.endTime) errs.endTime = 'End time is required';

    if (form.startDate && form.startTime && form.endDate && form.endTime) {
      const startDT = `${form.startDate}T${form.startTime}`;
      const endDT = `${form.endDate}T${form.endTime}`;
      if (startDT >= endDT)
        errs.endTime = 'End date/time must be after start date/time';
    }

    form.productConfigs.forEach((cfg, i) => {
      const product = selectedProductsMap[cfg.productId];
      const current = product ? Number(product.salePrice || product.regularPrice) : 0;
      if (!cfg.flashSalePrice || Number(cfg.flashSalePrice) <= 0)
        errs[`price_${i}`] = 'Enter a valid flash sale price';
      else if (current > 0 && Number(cfg.flashSalePrice) >= current)
        errs[`price_${i}`] = `Must be below the current price ৳${current}`;
      if (!cfg.flashSaleQuantity || Number(cfg.flashSaleQuantity) <= 0)
        errs[`qty_${i}`] = 'Enter a valid quantity';
      if (!cfg.perCustomerLimit || Number(cfg.perCustomerLimit) <= 0)
        errs[`limit_${i}`] = 'Enter a valid limit';
    });
    setConfigErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const save = async () => {
    if (!form.startDate || !form.startTime || !form.endDate || !form.endTime) return;
    const startDate = bdIso(form.startDate, form.startTime);
    const endDate = bdIso(form.endDate, form.endTime);
    const payload = {
      title: form.title.trim(),
      description: '',
      discountType: 'fixed',
      discountValue: 0,
      startDate, endDate,
      minPurchaseAmount: 0,
      badge: '',
      // editing must not switch a deactivated sale back on
      ...(editingId ? {} : { isActive: true }),
      products: form.productConfigs.map(c => ({
        productId: c.productId,
        flashSalePrice: Number(c.flashSalePrice),
        flashSaleQuantity: Number(c.flashSaleQuantity),
        perCustomerLimit: Number(c.perCustomerLimit),
      })),
    };
    try {
      if (editingId) {
        await api.put(`/flash-sales/${editingId}`, payload);
      } else {
        await api.post('/flash-sales', payload);
      }
      setActiveView('success');
      fetchSales();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Error saving flash sale';
      alert(msg);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/flash-sales/${deleteTarget.id}`);
      setDeleteTarget(null);
      fetchSales();
    } catch (e: unknown) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Cannot delete';
      alert(msg);
      setDeleteTarget(null);
    }
  };

  const toggleStatus = async (sale: FlashSale) => {
    try {
      await api.patch(`/flash-sales/${sale.id}/status`, { isActive: !sale.isActive });
      fetchSales();
    } catch (e) { alert(errorText(e, 'Could not change the status')); }
  };

  const [viewing, setViewing] = useState<(FlashSale & { products: { id: number; name: string; regularPrice: number; salePrice: number | null; flashSalePrice: number; flashSaleQuantity: number; stock: number }[] }) | null>(null);
  const openView = async (sale: FlashSale) => {
    try {
      const { data } = await api.get(`/flash-sales/${sale.id}`);
      setViewing(data);
    } catch (e) { alert(errorText(e, 'Could not load this flash sale')); }
  };

  const toggleProduct = (id: number, productData?: ApiProduct) => {
    setForm(f => ({
      ...f,
      productIds: f.productIds.includes(id) ? f.productIds.filter(x => x !== id) : [...f.productIds, id],
    }));
    if (productData && !form.productIds.includes(id)) {
      setSelectedProductsMap(m => ({ ...m, [id]: productData }));
    }
  };

  const removeSelected = (id: number) => {
    setForm(f => ({ ...f, productIds: f.productIds.filter(x => x !== id) }));
  };

  const applyFilters = () => {
    setAppliedFilters({ ...filters });
    setProdPage(1);
    fetchProducts(filters, 1);
  };

  const resetFilters = () => {
    setFilters(EMPTY_PROD_FILTERS);
    setAppliedFilters(EMPTY_PROD_FILTERS);
    setProdPage(1);
    fetchProducts(EMPTY_PROD_FILTERS, 1);
  };

  const setF = (key: keyof ProdFilters, val: string) => {
    setFilters(f => {
      const next = { ...f, [key]: val };
      if (key === 'mainCategoryId') { next.subcategoryId = ''; next.thirdCategoryId = ''; next.fourthCategoryId = ''; }
      if (key === 'subcategoryId') { next.thirdCategoryId = ''; next.fourthCategoryId = ''; }
      if (key === 'thirdCategoryId') { next.fourthCategoryId = ''; }
      return next;
    });
  };

  const updateConfig = (idx: number, key: keyof ProductConfig, val: string) => {
    setForm(f => {
      const updated = [...f.productConfigs];
      updated[idx] = { ...updated[idx], [key]: val };
      return { ...f, productConfigs: updated };
    });
  };

  const prodTotalPages = Math.ceil(prodTotal / PROD_LIMIT);

  // ── Select Products Step (full page) ─────────────────────────────
  const renderSelectProducts = () => (
    <div className="min-h-screen bg-gray-50/80">
      <WorkflowHeader onBack={() => setActiveView('list')} editingId={editingId} />

      <div className="max-w-[1500px] mx-auto px-6 pt-6 pb-16">
        <div className="mb-5">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Zap className="w-6 h-6 fill-amber-400 text-amber-400" />
            {editingId ? 'Edit Flash Sale' : 'Create Flash Sale'}
          </h1>
          <p className="text-gray-500 text-sm mt-0.5">Pick products to include in this flash sale, then configure pricing and schedule.</p>
        </div>

        <StepProgress step={1} />

        <div className="flex gap-5 items-start">
          {/* Left: filters + products */}
          <div className="flex-1 min-w-0">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 mb-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-gray-400" />
                  <span className="font-semibold text-sm">Product Filters</span>
                  {prodTotal > 0 && <span className="text-xs text-gray-400">· {prodTotal} products</span>}
                </div>
                <button onClick={() => setShowMoreFilters(v => !v)} className="text-xs text-purple-600 underline hover:no-underline">
                  {showMoreFilters ? 'Fewer filters' : 'More filters'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2 mb-2">
                <div className="col-span-2">
                  <Label className="text-xs mb-1 block text-gray-500">Product Name</Label>
                  <Input placeholder="Search name..." value={filters.name} onChange={e => setF('name', e.target.value)} onKeyDown={e => e.key === 'Enter' && applyFilters()} className="h-8 text-xs" />
                </div>
                <div>
                  <Label className="text-xs mb-1 block text-gray-500">SKU / Product ID</Label>
                  <Input placeholder="ID or SKU..." value={filters.sku} onChange={e => setF('sku', e.target.value)} onKeyDown={e => e.key === 'Enter' && applyFilters()} className="h-8 text-xs" />
                </div>
                <div>
                  <Label className="text-xs mb-1 block text-gray-500">Main Category</Label>
                  <Select value={filters.mainCategoryId || '__all__'} onValueChange={v => setF('mainCategoryId', v === '__all__' ? '' : v)}>
                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                    <SelectContent position="popper" className="max-h-72 overflow-y-auto">
                      <SelectItem value="__all__">All categories</SelectItem>
                      {mainCategories.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {showMoreFilters && (
                <div className="grid grid-cols-4 gap-2 mb-2">
                  <div>
                    <Label className="text-xs mb-1 block text-gray-500">Subcategory</Label>
                    <Select value={filters.subcategoryId || '__all__'} onValueChange={v => setF('subcategoryId', v === '__all__' ? '' : v)} disabled={!filters.mainCategoryId}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                      <SelectContent position="popper" className="max-h-72 overflow-y-auto">
                        <SelectItem value="__all__">All subcategories</SelectItem>
                        {subCategories.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block text-gray-500">3rd Level</Label>
                    <Select value={filters.thirdCategoryId || '__all__'} onValueChange={v => setF('thirdCategoryId', v === '__all__' ? '' : v)} disabled={!filters.subcategoryId}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                      <SelectContent position="popper" className="max-h-72 overflow-y-auto">
                        <SelectItem value="__all__">All 3rd level</SelectItem>
                        {thirdCategories.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block text-gray-500">4th Level</Label>
                    <Select value={filters.fourthCategoryId || '__all__'} onValueChange={v => setF('fourthCategoryId', v === '__all__' ? '' : v)} disabled={!filters.thirdCategoryId}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                      <SelectContent position="popper" className="max-h-72 overflow-y-auto">
                        <SelectItem value="__all__">All 4th level</SelectItem>
                        {fourthCategories.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block text-gray-500">Brand</Label>
                    <Select value={filters.brandId || '__all__'} onValueChange={v => setF('brandId', v === '__all__' ? '' : v)}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="All brands" /></SelectTrigger>
                      <SelectContent position="popper" className="max-h-72 overflow-y-auto">
                        <SelectItem value="__all__">All brands</SelectItem>
                        {meta.brands.map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block text-gray-500">Stock</Label>
                    <Select value={filters.stockAvailability || '__all__'} onValueChange={v => setF('stockAvailability', v === '__all__' ? '' : v)}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                      <SelectContent position="popper" className="max-h-72 overflow-y-auto">
                        <SelectItem value="__all__">All stock</SelectItem>
                        <SelectItem value="in_stock">In Stock</SelectItem>
                        <SelectItem value="low_stock">Low Stock</SelectItem>
                        <SelectItem value="out_of_stock">Out of Stock</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block text-gray-500">Min Price (৳)</Label>
                    <Input placeholder="Min" value={filters.priceMin} onChange={e => setF('priceMin', e.target.value)} className="h-8 text-xs" type="number" />
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block text-gray-500">Max Price (৳)</Label>
                    <Input placeholder="Max" value={filters.priceMax} onChange={e => setF('priceMax', e.target.value)} className="h-8 text-xs" type="number" />
                  </div>
                  <div>
                    <Label className="text-xs mb-1 block text-gray-500">Status</Label>
                    <Select value={filters.status || '__all__'} onValueChange={v => setF('status', v === '__all__' ? '' : v)}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="All" /></SelectTrigger>
                      <SelectContent position="popper" className="max-h-72 overflow-y-auto">
                        <SelectItem value="__all__">All status</SelectItem>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="published">Published</SelectItem>
                        <SelectItem value="draft">Draft</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
              <div className="flex gap-2 items-center">
                <Button size="sm" className="bg-purple-600 hover:bg-purple-700 text-white h-8 px-4 text-xs" onClick={applyFilters}>
                  <Search className="w-3 h-3 mr-1" /> Search
                </Button>
                <Button size="sm" variant="outline" className="h-8 text-xs" onClick={resetFilters}>
                  <RotateCcw className="w-3 h-3 mr-1" /> Reset
                </Button>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
              {prodLoading ? (
                <div className="flex items-center justify-center h-40 text-gray-400">Loading products...</div>
              ) : products.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-40 gap-2 text-gray-400">
                  <Search className="w-8 h-8 opacity-30" />
                  <p className="text-sm">No products found</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
                  {products.map(p => {
                    const selected = form.productIds.includes(p.id);
                    const thumb = imgUrl(p.thumbnail);
                    const stock = p.stock;
                    const stockBadge = stock <= 0 ? 'bg-red-100 text-red-600' : stock <= p.lowStockThreshold ? 'bg-orange-100 text-orange-600' : 'bg-green-100 text-green-700';
                    const stockText = stock <= 0 ? 'Out of stock' : stock <= p.lowStockThreshold ? `Low · ${stock}` : `In stock · ${stock}`;
                    return (
                      <div key={p.id}
                        className={`border rounded-lg p-3 text-sm transition-all cursor-pointer select-none ${selected ? 'border-purple-500 bg-purple-50 ring-1 ring-purple-300' : 'hover:border-gray-300 border-gray-200'}`}
                        onClick={() => toggleProduct(p.id, p)}>
                        <div className="flex items-start gap-2.5">
                          <div className={`mt-0.5 w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 ${selected ? 'bg-purple-600 border-purple-600' : 'border-gray-300'}`}>
                            {selected && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                          </div>
                          {thumb ? (
                            <img src={thumb} alt={p.name} className="w-10 h-10 object-cover rounded border shrink-0"
                              onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                          ) : (
                            <div className="w-10 h-10 bg-gray-100 rounded border flex items-center justify-center shrink-0 text-gray-400 text-xs font-bold">?</div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="font-medium truncate text-sm">{p.name}</div>
                            <div className="text-xs text-gray-400">#{p.id} · {p.sku}</div>
                            <div className="text-xs text-gray-400 truncate">{p.mainCategoryName}{p.subCategoryName ? ' › ' + p.subCategoryName : ''}</div>
                            <div className="flex items-center gap-2 mt-1 flex-wrap">
                              <span className="font-semibold text-sm text-gray-900">{fmtPrice(p.regularPrice)}</span>
                              {p.salePrice && <span className="text-purple-600 font-semibold text-sm">{fmtPrice(p.salePrice)}</span>}
                              <span className={`text-xs px-1.5 py-0.5 rounded-full ${stockBadge}`}>{stockText}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {prodTotalPages > 1 && (
                <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
                  <span className="text-xs text-gray-400">Page {prodPage} of {prodTotalPages}</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="h-8 w-8 p-0" disabled={prodPage === 1}
                      onClick={() => { setProdPage(p => p - 1); fetchProducts(appliedFilters, prodPage - 1); }}>
                      <ChevronLeft className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant="outline" className="h-8 w-8 p-0" disabled={prodPage === prodTotalPages}
                      onClick={() => { setProdPage(p => p + 1); fetchProducts(appliedFilters, prodPage + 1); }}>
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Selected Products panel */}
          <div className="w-[360px] shrink-0">
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm sticky top-4">
              <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-purple-600" />
                  <span className="font-semibold text-sm">Selected Products</span>
                  {form.productIds.length > 0 && (
                    <span className="bg-purple-600 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                      {form.productIds.length}
                    </span>
                  )}
                </div>
                {form.productIds.length > 0 && (
                  <button onClick={() => setForm(f => ({ ...f, productIds: [] }))} className="text-xs text-red-500 hover:text-red-700 transition-colors">
                    Clear all
                  </button>
                )}
              </div>

              {form.productIds.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 px-4 text-center text-gray-400">
                  <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
                    <Package className="w-6 h-6 opacity-50" />
                  </div>
                  <p className="text-sm font-medium text-gray-500">No products selected</p>
                  <p className="text-xs mt-1">Click products on the left to add them to this flash sale.</p>
                </div>
              ) : (
                <div className="max-h-[60vh] overflow-y-auto divide-y divide-gray-50">
                  {form.productIds.map(id => {
                    const p = selectedProductsMap[id];
                    const thumb = p ? imgUrl(p.thumbnail) : null;
                    return (
                      <div key={id} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
                        {thumb ? (
                          <img src={thumb} alt={p?.name} className="w-10 h-10 object-cover rounded-lg border shrink-0"
                            onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                        ) : (
                          <div className="w-10 h-10 bg-gray-100 rounded-lg border flex items-center justify-center shrink-0 text-gray-400 text-xs">?</div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm truncate text-gray-900">{p?.name ?? `Product #${id}`}</div>
                          <div className="text-xs text-gray-400">#{id}{p?.sku ? ` · ${p.sku}` : ''}</div>
                          {p && <div className="text-xs font-semibold text-gray-800 mt-0.5">{fmtPrice(p.regularPrice)}</div>}
                        </div>
                        <button
                          onClick={() => removeSelected(id)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-gray-300 hover:text-red-500 transition-colors shrink-0"
                          title="Remove"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="p-4 border-t border-gray-100">
                <Button
                  className="w-full bg-gray-900 hover:bg-gray-800 text-white font-semibold"
                  disabled={form.productIds.length === 0}
                  onClick={goToConfigure}
                >
                  Configure Flash Sale <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
                {form.productIds.length === 0 && (
                  <p className="text-xs text-gray-400 text-center mt-2">Select at least one product to continue</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // ── Configure Step (full page) ─────────────────────────────────
  const renderConfigure = () => {
    const totalQty = form.productConfigs.reduce((s, c) => s + (Number(c.flashSaleQuantity) || 0), 0);
    const startLabel = form.startDate && form.startTime ? formatBd(bdIso(form.startDate, form.startTime)) : '—';
    const endLabel = form.endDate && form.endTime ? formatBd(bdIso(form.endDate, form.endTime)) : '—';

    return (
      <div className="min-h-screen bg-gray-50/80">
        <WorkflowHeader onBack={() => setActiveView('list')} editingId={editingId} />

        <div className="max-w-[1500px] mx-auto px-6 pt-6 pb-16">
          <div className="mb-5">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Zap className="w-6 h-6 fill-amber-400 text-amber-400" />
              {editingId ? 'Edit Flash Sale' : 'Create Flash Sale'}
            </h1>
            <p className="text-gray-500 text-sm mt-0.5">Set the schedule, flash pricing, and stock allocation for each product.</p>
          </div>

          <StepProgress step={2} />

          <div className="flex gap-6 items-start">
            {/* Left: form content */}
            <div className="flex-1 min-w-0">
              {/* Campaign Schedule */}
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 mb-5">
                <h2 className="text-base font-semibold mb-4 text-gray-900">Campaign Schedule <span className="text-xs font-normal text-gray-500">(Bangladesh time, UTC+06:00)</span></h2>
                <div className="grid grid-cols-5 gap-4">
                  <div>
                    <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">Campaign Name</Label>
                    <Input
                      placeholder="e.g. Summer Mega Flash Sale"
                      value={form.title}
                      onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                      className={configErrors.title ? 'border-red-400' : ''}
                    />
                    {configErrors.title && <p className="text-xs text-red-500 mt-1">{configErrors.title}</p>}
                  </div>
                  <div>
                    <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">Start Date</Label>
                    <Input
                      type="date"
                      value={form.startDate}
                      onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))}
                      className={configErrors.startDate ? 'border-red-400' : ''}
                    />
                    {configErrors.startDate && <p className="text-xs text-red-500 mt-1">{configErrors.startDate}</p>}
                  </div>
                  <div>
                    <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">Start Time</Label>
                    <Input
                      type="time"
                      value={form.startTime}
                      onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))}
                      className={configErrors.startTime ? 'border-red-400' : ''}
                    />
                    {configErrors.startTime && <p className="text-xs text-red-500 mt-1">{configErrors.startTime}</p>}
                  </div>
                  <div>
                    <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">End Date</Label>
                    <Input
                      type="date"
                      value={form.endDate}
                      min={form.startDate || undefined}
                      onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))}
                      className={configErrors.endDate ? 'border-red-400' : ''}
                    />
                    {configErrors.endDate && <p className="text-xs text-red-500 mt-1">{configErrors.endDate}</p>}
                  </div>
                  <div>
                    <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">End Time</Label>
                    <Input
                      type="time"
                      value={form.endTime}
                      onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))}
                      className={configErrors.endTime ? 'border-red-400' : ''}
                    />
                    {configErrors.endTime && <p className="text-xs text-red-500 mt-1">{configErrors.endTime}</p>}
                  </div>
                </div>
              </div>

              {/* Per-product pricing cards */}
              {form.productConfigs.map((cfg, idx) => {
                const p = selectedProductsMap[cfg.productId];
                const originalPrice = p ? Number(p.regularPrice) : 0;
                const flashPrice = Number(cfg.flashSalePrice) || 0;
                const discount = originalPrice > 0 && flashPrice > 0 && flashPrice < originalPrice
                  ? Math.round(((originalPrice - flashPrice) / originalPrice) * 100)
                  : 0;
                const totalStock = p ? Number(p.stock) : 0;
                const flashQty = Number(cfg.flashSaleQuantity) || 0;
                const normalStock = Math.max(0, totalStock - flashQty);
                const flashPct = totalStock > 0 ? Math.min(100, Math.round((flashQty / totalStock) * 100)) : 0;
                const thumb = p ? imgUrl(p.thumbnail) : null;
                return (
                  <div key={cfg.productId} className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 mb-5">
                    <div className="flex items-center gap-3 mb-5">
                      {thumb ? (
                        <img src={thumb} alt={p?.name} className="w-10 h-10 object-cover rounded-lg border"
                          onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                      ) : (
                        <div className="w-10 h-10 bg-gray-100 rounded-lg border flex items-center justify-center text-gray-400">
                          <Zap className="w-5 h-5" />
                        </div>
                      )}
                      <div>
                        <div className="font-semibold text-gray-900">{p?.name ?? `Product #${cfg.productId}`}</div>
                        <div className="text-sm text-gray-500">{p?.sku ?? ''}</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-4 mb-5">
                      <div>
                        <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">Original Price</Label>
                        <Input value={p ? fmtPrice(originalPrice) : ''} disabled className="bg-gray-50 text-gray-800 font-semibold cursor-not-allowed" />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">Flash Sale Price</Label>
                        <Input
                          type="number" min="0" placeholder="Enter price"
                          value={cfg.flashSalePrice}
                          onChange={e => updateConfig(idx, 'flashSalePrice', e.target.value)}
                          className={configErrors[`price_${idx}`] ? 'border-red-400' : ''}
                        />
                        {configErrors[`price_${idx}`] && <p className="text-xs text-red-500 mt-1">{configErrors[`price_${idx}`]}</p>}
                      </div>
                      <div>
                        <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">Product Stock</Label>
                        <Input value={p ? String(p.stock) : ''} disabled className="bg-gray-50 text-gray-600 cursor-not-allowed" />
                      </div>
                      <div>
                        <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">Flash Sale Qty</Label>
                        <Input
                          type="number" min="1" placeholder="e.g. 100"
                          value={cfg.flashSaleQuantity}
                          onChange={e => updateConfig(idx, 'flashSaleQuantity', e.target.value)}
                          className={configErrors[`qty_${idx}`] ? 'border-red-400' : ''}
                        />
                        {configErrors[`qty_${idx}`] && <p className="text-xs text-red-500 mt-1">{configErrors[`qty_${idx}`]}</p>}
                      </div>
                      <div>
                        <Label className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2 block">Per Customer</Label>
                        <Input
                          type="number" min="1" placeholder="e.g. 2"
                          value={cfg.perCustomerLimit}
                          onChange={e => updateConfig(idx, 'perCustomerLimit', e.target.value)}
                          className={configErrors[`limit_${idx}`] ? 'border-red-400' : ''}
                        />
                        {configErrors[`limit_${idx}`] && <p className="text-xs text-red-500 mt-1">{configErrors[`limit_${idx}`]}</p>}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <div className="text-sm font-semibold text-gray-700 mb-2">Price snapshot</div>
                        <div className="flex items-baseline gap-3 mb-1">
                          <span className="text-sm text-gray-600 line-through">Original price</span>
                          <span className="text-base text-gray-600 line-through font-medium">{p ? fmtPrice(originalPrice) : '—'}</span>
                        </div>
                        <div className="flex items-center gap-3 mb-2">
                          <span className="text-sm text-gray-500">Flash sale price</span>
                          <span className="text-xl font-bold text-gray-900">{flashPrice > 0 ? fmtPrice(flashPrice) : '—'}</span>
                          {discount > 0 && (
                            <span className="bg-green-100 text-green-700 text-xs font-semibold px-2 py-0.5 rounded-full">{discount}% OFF</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-400">Original Price is captured when the Flash Sale is created.</p>
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-gray-700 mb-2">Stock allocation</div>
                        <div className="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden mb-3">
                          <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${flashPct}%` }} />
                        </div>
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          <div><div className="text-gray-500 mb-0.5">Total stock</div><div className="font-semibold text-gray-900">{totalStock}</div></div>
                          <div><div className="text-gray-500 mb-0.5">Flash alloc.</div><div className="font-semibold text-indigo-600">{flashQty}</div></div>
                          <div><div className="text-gray-500 mb-0.5">Normal stock</div><div className="font-semibold text-gray-900">{normalStock}</div></div>
                          <div><div className="text-gray-500 mb-0.5">Per customer</div><div className="font-semibold text-gray-900">{Number(cfg.perCustomerLimit) || 0}</div></div>
                        </div>
                        <p className="text-xs text-gray-400 mt-2">Flash Sale quantity is held separately from normal selling stock.</p>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div className="flex items-center justify-between pt-2">
                <button onClick={() => setActiveView('selectProducts')} className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 transition-colors">
                  <ArrowLeft className="w-4 h-4" /> Back to Products
                </button>
                <Button
                  className="bg-gray-900 hover:bg-gray-800 text-white px-6"
                  onClick={() => { if (validateConfigure()) setActiveView('review'); }}
                >
                  Review Campaign <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
            </div>

            {/* Right: Campaign summary sidebar */}
            <div className="w-72 shrink-0">
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 sticky top-4">
                <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  <Zap className="w-4 h-4 fill-amber-400 text-amber-400" /> Campaign Summary
                </h3>
                <div className="space-y-4">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">Campaign Name</div>
                    <div className="text-sm font-medium text-gray-900 break-words">
                      {form.title || <span className="text-gray-400 italic">Not set</span>}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">Start</div>
                    <div className="text-sm text-gray-800">{startLabel}</div>
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">End</div>
                    <div className="text-sm text-gray-800">{endLabel}</div>
                  </div>
                  <div className="border-t border-gray-100 pt-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">Products</span>
                      <span className="font-bold text-gray-900 text-sm">{form.productConfigs.length}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">Total Flash Qty</span>
                      <span className="font-bold text-gray-900 text-sm">{totalQty}</span>
                    </div>
                  </div>
                  <div className="bg-amber-50 rounded-lg p-3 text-xs text-amber-800 border border-amber-100">
                    <strong>Review before publishing.</strong> All fields are required. End date/time must be after start date/time.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ── Review Step (full page) ───────────────────────────────────
  const renderReview = () => {
    const startLabel = form.startDate && form.startTime ? formatBd(bdIso(form.startDate, form.startTime)) : '—';
    const endLabel = form.endDate && form.endTime ? formatBd(bdIso(form.endDate, form.endTime)) : '—';
    const totalQty = form.productConfigs.reduce((s, c) => s + (Number(c.flashSaleQuantity) || 0), 0);

    return (
      <div className="min-h-screen bg-gray-50/80">
        <WorkflowHeader onBack={() => setActiveView('list')} editingId={editingId} />

        <div className="max-w-[1500px] mx-auto px-6 pt-6 pb-16">
          <div className="mb-5">
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Zap className="w-6 h-6 fill-amber-400 text-amber-400" />
              {editingId ? 'Edit Flash Sale' : 'Create Flash Sale'}
            </h1>
            <p className="text-gray-500 text-sm mt-0.5">Review all details before publishing. You can go back to make changes.</p>
          </div>

          <StepProgress step={3} />

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 mb-5">
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              {[
                { label: 'CAMPAIGN', value: form.title || '—' },
                { label: 'START', value: startLabel },
                { label: 'END', value: endLabel },
                { label: 'PRODUCTS / QTY', value: `${form.productConfigs.length} products · ${totalQty} units` },
              ].map(chip => (
                <div key={chip.label}>
                  <div className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1">{chip.label}</div>
                  <div className="font-semibold text-gray-900 text-sm">{chip.value}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden mb-6">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Product</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Original Price</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Flash Price</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Quantity</th>
                  <th className="text-left px-6 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Customer Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {form.productConfigs.map(cfg => {
                  const p = selectedProductsMap[cfg.productId];
                  const thumb = p ? imgUrl(p.thumbnail) : null;
                  const origPrice = p ? Number(p.regularPrice) : 0;
                  const flashPrice = Number(cfg.flashSalePrice) || 0;
                  const discount = origPrice > 0 && flashPrice > 0 && flashPrice < origPrice
                    ? Math.round(((origPrice - flashPrice) / origPrice) * 100) : 0;
                  return (
                    <tr key={cfg.productId}>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {thumb ? (
                            <img src={thumb} alt={p?.name} className="w-8 h-8 object-cover rounded border shrink-0"
                              onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                          ) : (
                            <div className="w-8 h-8 bg-gray-100 rounded border flex items-center justify-center text-xs text-gray-400 shrink-0">⚡</div>
                          )}
                          <div>
                            <div className="font-medium text-gray-900">{p?.name ?? `Product #${cfg.productId}`}</div>
                            {p?.sku && <div className="text-xs text-gray-400">{p.sku}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-600 line-through text-sm">{p ? fmtPrice(origPrice) : '—'}</td>
                      <td className="px-6 py-4">
                        <div className="font-semibold text-gray-900">{cfg.flashSalePrice ? fmtPrice(Number(cfg.flashSalePrice)) : '—'}</div>
                        {discount > 0 && <div className="text-xs text-green-600 font-medium">{discount}% OFF</div>}
                      </td>
                      <td className="px-6 py-4 text-gray-700">{cfg.flashSaleQuantity || '—'}</td>
                      <td className="px-6 py-4 text-gray-700">{cfg.perCustomerLimit || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between">
            <button onClick={() => setActiveView('configure')} className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 transition-colors">
              <ArrowLeft className="w-4 h-4" /> Back to Configure
            </button>
            <Button className="bg-gray-900 hover:bg-gray-800 text-white px-6 font-semibold" onClick={save}>
              <Zap className="w-4 h-4 mr-1.5 fill-amber-400 text-amber-400" />
              {editingId ? 'Save Changes' : 'Publish Flash Sale'}
            </Button>
          </div>
        </div>
      </div>
    );
  };

  // ── Success ───────────────────────────────────────────────────
  const renderSuccess = () => (
    <div className="min-h-screen bg-gray-50/80 flex items-center justify-center">
      <div className="bg-white rounded-xl border shadow-sm p-10 max-w-md w-full text-center">
        <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
          <CheckCircle2 className="w-9 h-9 text-green-600" />
        </div>
        <h3 className="text-xl font-bold mb-2">{editingId ? 'Flash Sale Updated!' : 'Flash Sale Published!'}</h3>
        <p className="text-gray-500 mb-6">
          {editingId ? 'Your flash sale has been updated successfully.' : 'Your new flash sale is live. It will activate at the scheduled start time.'}
        </p>
        <Button className="bg-gray-900 hover:bg-gray-800 text-white" onClick={() => setActiveView('list')}>
          Back to Flash Sales
        </Button>
      </div>
    </div>
  );

  // ── List ──────────────────────────────────────────────────────
  const renderList = () => (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Flash Sales</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Create time-limited discount sales for your products</p>
        </div>
        <Button className="bg-purple-600 hover:bg-purple-700 text-white" onClick={openCreate}>
          <Plus className="w-4 h-4 mr-2" /> New Flash Sale
        </Button>
      </div>
      <div className="flex gap-3 mb-5">
        <Input placeholder="Search flash sales..." value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} className="max-w-xs" />
        <Select value={statusFilter || '__all__'} onValueChange={v => { setStatusFilter(v === '__all__' ? '' : v); setPage(1); }}>
          <SelectTrigger className="w-40"><SelectValue placeholder="All Status" /></SelectTrigger>
          <SelectContent position="popper" className="max-h-72 overflow-y-auto">
            <SelectItem value="__all__">All Status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="scheduled">Scheduled</SelectItem>
            <SelectItem value="expired">Expired</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {loading ? (
        <div className="flex items-center justify-center h-40 text-muted-foreground">Loading...</div>
      ) : sales.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-56 gap-3 text-muted-foreground">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center">
            <Plus className="w-8 h-8 opacity-40" />
          </div>
          <p className="font-medium">No flash sales yet</p>
          <p className="text-sm">Create your first flash sale to get started</p>
          <Button variant="outline" onClick={openCreate}>Create Flash Sale</Button>
        </div>
      ) : (
        <div className="rounded-lg border border-border overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Title</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Products</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Period</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground">Status</th>
                <th className="text-right px-4 py-3 font-semibold text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sales.map(sale => (
                <tr key={sale.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-medium flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                      {sale.title}
                    </div>
                    {sale.badge && <Badge variant="outline" className="text-xs mt-0.5">{sale.badge}</Badge>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{sale.productCount}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    <div className="text-xs">{formatBd(sale.startDate)}</div>
                    <div className="text-xs">→ {formatBd(sale.endDate)}</div>
                  </td>
                  <td className="px-4 py-3">{saleBadge(sale)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <button title={sale.isActive ? 'Deactivate' : 'Activate'} className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" onClick={() => toggleStatus(sale)}>
                        {sale.isActive ? <ToggleRight className="w-4 h-4 text-green-600" /> : <ToggleLeft className="w-4 h-4" />}
                      </button>
                      <button title="View details" className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" onClick={() => openView(sale)}>
                        <Eye className="w-4 h-4" />
                      </button>
                      <button title="Edit" className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors" onClick={() => openEdit(sale)}>
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button title="Delete" className="p-1.5 rounded hover:bg-red-50 text-muted-foreground hover:text-red-600 transition-colors" onClick={() => setDeleteTarget(sale)}>
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="w-4 h-4" /></Button>
          <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
          <Button size="sm" variant="outline" disabled={page === totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="w-4 h-4" /></Button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {activeView === 'list' && renderList()}
      {activeView === 'selectProducts' && renderSelectProducts()}
      {activeView === 'configure' && renderConfigure()}
      {activeView === 'review' && renderReview()}
      {activeView === 'success' && renderSuccess()}

      <AlertDialog open={!!viewing} onOpenChange={open => { if (!open) setViewing(null); }}>
        <AlertDialogContent className="max-w-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>{viewing?.title}</AlertDialogTitle>
            <AlertDialogDescription>
              {viewing && `${viewing.status.toUpperCase()} · ${formatBd(viewing.startDate)} → ${formatBd(viewing.endDate)} (Bangladesh time)`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="max-h-[50vh] overflow-y-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted-foreground"><th className="py-1">Product</th><th>Regular</th><th>Flash price</th><th>Qty</th><th>Stock</th></tr></thead>
              <tbody>
                {viewing?.products.map(p => (
                  <tr key={p.id} className="border-t">
                    <td className="py-1 pr-2">{p.name}</td><td>{fmtPrice(p.regularPrice)}</td><td>{p.flashSalePrice ? fmtPrice(p.flashSalePrice) : '—'}</td><td>{p.flashSaleQuantity}</td><td>{p.stock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <AlertDialogFooter><AlertDialogCancel>Close</AlertDialogCancel></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={open => { if (!open) setDeleteTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Flash Sale?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete "{deleteTarget?.title}". Active sales cannot be deleted.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={confirmDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

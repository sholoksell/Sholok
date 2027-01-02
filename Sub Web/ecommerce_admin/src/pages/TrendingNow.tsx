import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  TrendingUp, Package, FolderTree, CalendarDays, Boxes,
  Search, SlidersHorizontal, RotateCcw, ChevronLeft, ChevronRight,
  Plus, Trash2, GripVertical, History, Upload, CheckCircle2,
  AlertTriangle, X, Settings, RefreshCw, ArrowUp, ArrowDown,
  Check, ChevronDown, ArrowUpDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import api from '@/lib/axios';
import { formatBd } from '@/lib/bdTime';

interface Category { id: number; name: string; parent_id: number | null; level: number; }
interface Brand { id: number; name: string; }
interface Product {
  id: number; name: string; sku: string;
  regularPrice: number; salePrice: number | null;
  stock: number; lowStockThreshold: number;
  thumbnail: string | null; status: string;
  brandName: string; categoryId: number | null;
  categoryName: string; mainCategoryName: string; subCategoryName: string;
  isSelected?: boolean;
}
interface SelectionItem {
  selectionId: number; productId: number; displayOrder: number;
  isPublished: boolean; addedAt: string; publishedAt: string | null;
  product: Product;
}
interface Meta {
  categories: Category[]; brands: Brand[];
  mainCategoryCount: number; maxDisplay: number; totalProducts: number;
}
interface HistoryEntry {
  id: number; action: string; product_count: number;
  published_count: number; details: string; created_at: string;
}
interface ProdFilters {
  name: string; sku: string;
  mainCategoryId: string; subcategoryId: string;
  thirdCategoryId: string; fourthCategoryId: string;
  brandId: string; status: string;
  priceMin: string; priceMax: string; stockAvailability: string;
}
const emptyFilters = (): ProdFilters => ({
  name: '', sku: '', mainCategoryId: '', subcategoryId: '',
  thirdCategoryId: '', fourthCategoryId: '', brandId: '',
  status: '', priceMin: '', priceMax: '', stockAvailability: '',
});

const money = (n: number) => '৳ ' + n.toLocaleString('en-BD');
function stockStatus(p: Product) {
  if (p.stock <= 0) return { label: 'Out of Stock', cls: 'bg-red-100 text-red-700' };
  if (p.stock <= (p.lowStockThreshold || 5)) return { label: 'Low Stock', cls: 'bg-amber-100 text-amber-700' };
  return { label: 'In Stock', cls: 'bg-green-100 text-green-700' };
}
function imgUrl(path: string | null) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return 'https://shopping.sholok.com' + (path.startsWith('/') ? '' : '/') + path;
}

const PROD_LIMIT = 12;

export default function TrendingNow() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [selection, setSelection] = useState<SelectionItem[]>([]);
  const [toast, setToast] = useState('');
  const [toastOk, setToastOk] = useState(true);
  const [loading, setLoading] = useState(true);
  const [maxDisplay, setMaxDisplay] = useState(18);
  const [configOpen, setConfigOpen] = useState(false);
  const [configVal, setConfigVal] = useState('18');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [publishConfirm, setPublishConfirm] = useState(false);
  const [bulkRemConfirm, setBulkRemConfirm] = useState(false);
  const [selChecked, setSelChecked] = useState<number[]>([]);
  const [reorderMode, setReorderMode] = useState(false);
  const [dragItem, setDragItem] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [prodTotal, setProdTotal] = useState(0);
  const [prodPage, setProdPage] = useState(1);
  const [prodLoading, setProdLoading] = useState(false);
  const [filters, setFilters] = useState<ProdFilters>(emptyFilters());
  const [applied, setApplied] = useState<ProdFilters>(emptyFilters());
  const [showAdv, setShowAdv] = useState(false);
  const [catChecked, setCatChecked] = useState<number[]>([]);
  const toastRef = useRef<ReturnType<typeof setTimeout>>();

  function showToast(msg: string, ok = true) {
    setToast(msg); setToastOk(ok);
    clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToast(''), 3500);
  }

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, sRes] = await Promise.all([
        api.get('/trending-now/meta'),
        api.get('/trending-now'),
      ]);
      setMeta(mRes.data);
      const md = mRes.data.maxDisplay ?? 18;
      setMaxDisplay(md); setConfigVal(String(md));
      setSelection(sRes.data.items);
    } catch { showToast('Failed to load data', false); }
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const loadProds = useCallback(async (f: ProdFilters, pg: number) => {
    setProdLoading(true);
    try {
      const p: Record<string, string | number> = { page: pg, limit: PROD_LIMIT };
      if (f.name) p.name = f.name;
      if (f.sku) p.sku = f.sku;
      if (f.mainCategoryId) p.mainCategoryId = f.mainCategoryId;
      if (f.subcategoryId) p.subcategoryId = f.subcategoryId;
      if (f.thirdCategoryId) p.thirdCategoryId = f.thirdCategoryId;
      if (f.fourthCategoryId) p.fourthCategoryId = f.fourthCategoryId;
      if (f.brandId) p.brandId = f.brandId;
      if (f.status) p.status = f.status;
      if (f.priceMin) p.priceMin = f.priceMin;
      if (f.priceMax) p.priceMax = f.priceMax;
      if (f.stockAvailability) p.stockAvailability = f.stockAvailability;
      const res = await api.get('/trending-now/products', { params: p });
      setProducts(res.data.items); setProdTotal(res.data.total);
    } catch { showToast('Failed to load products', false); }
    setProdLoading(false);
  }, []);

  useEffect(() => { loadProds(applied, prodPage); }, [applied, prodPage, loadProds]);

  const selIds = new Set(selection.map(s => s.productId));
  const cats = meta?.categories ?? [];
  const mainCats = cats.filter(c => c.level === 1);
  const subCats = filters.mainCategoryId ? cats.filter(c => c.parent_id === Number(filters.mainCategoryId)) : [];
  const thirdCats = filters.subcategoryId ? cats.filter(c => c.parent_id === Number(filters.subcategoryId)) : [];
  const fourthCats = filters.thirdCategoryId ? cats.filter(c => c.parent_id === Number(filters.thirdCategoryId)) : [];

  function setF(key: keyof ProdFilters, val: string) {
    setFilters(prev => {
      const n = { ...prev, [key]: val };
      if (key === 'mainCategoryId') { n.subcategoryId = ''; n.thirdCategoryId = ''; n.fourthCategoryId = ''; }
      if (key === 'subcategoryId') { n.thirdCategoryId = ''; n.fourthCategoryId = ''; }
      if (key === 'thirdCategoryId') { n.fourthCategoryId = ''; }
      return n;
    });
  }
  function applyF() { setApplied({ ...filters }); setProdPage(1); setCatChecked([]); }
  function resetF() { const e = emptyFilters(); setFilters(e); setApplied(e); setProdPage(1); setCatChecked([]); }

  async function addProduct(productId: number) {
    if (selection.length >= maxDisplay) { showToast('Selection is full (max ' + maxDisplay + ')', false); return; }
    try {
      await api.post('/trending-now/select', { productId });
      await loadAll(); loadProds(applied, prodPage);
      showToast('Product added to Trending Now');
    } catch (e: any) { showToast(e?.response?.data?.message || 'Failed to add', false); }
  }
  async function removeProduct(productId: number) {
    try {
      await api.delete('/trending-now/select/' + productId);
      await loadAll(); loadProds(applied, prodPage);
      setSelChecked(p => p.filter(x => x !== productId));
      showToast('Removed from Trending Now');
    } catch { showToast('Failed to remove', false); }
  }
  async function bulkAdd() {
    if (!catChecked.length) return;
    try {
      const r = await api.post('/trending-now/bulk-select', { productIds: catChecked });
      await loadAll(); loadProds(applied, prodPage); setCatChecked([]);
      showToast('Added ' + r.data.added + ' products' + (r.data.skipped ? ' (' + r.data.skipped + ' skipped)' : ''));
    } catch (e: any) { showToast(e?.response?.data?.message || 'Bulk add failed', false); }
  }
  async function bulkRemove() {
    try {
      await api.delete('/trending-now/bulk-select', { data: { productIds: selChecked } });
      await loadAll(); loadProds(applied, prodPage); setSelChecked([]); setBulkRemConfirm(false);
      showToast('Products removed');
    } catch { showToast('Bulk remove failed', false); }
  }
  async function toggleVisible(item: SelectionItem) {
    try {
      await api.post('/trending-now/' + (item.isPublished ? 'unpublish/' : 'publish/') + item.productId);
      await loadAll();
      showToast(item.isPublished ? 'Hidden from the storefront' : 'Now showing on the storefront');
    } catch (e: any) { showToast(e?.response?.data?.message || 'Could not change the status', false); }
  }
  function handleDragStart(id: number) { setDragItem(id); }
  function handleDragOver(e: React.DragEvent, id: number) { e.preventDefault(); setDragOver(id); }
  async function handleDrop(targetId: number) {
    if (dragItem === null || dragItem === targetId) { setDragItem(null); setDragOver(null); return; }
    const ids = selection.map(s => s.productId);
    const fi = ids.indexOf(dragItem), ti = ids.indexOf(targetId);
    if (fi < 0 || ti < 0) { setDragItem(null); setDragOver(null); return; }
    const n = [...ids]; n.splice(fi, 1); n.splice(ti, 0, dragItem);
    setSelection(prev => { const m = new Map(prev.map(s => [s.productId, s])); return n.map((pid, i) => ({ ...m.get(pid)!, displayOrder: i + 1 })); });
    setDragItem(null); setDragOver(null);
    try { await api.post('/trending-now/reorder', { productIds: n }); showToast('Order updated'); }
    catch { loadAll(); showToast('Reorder failed', false); }
  }
  async function moveItem(pid: number, dir: 'up' | 'down') {
    const ids = selection.map(s => s.productId);
    const idx = ids.indexOf(pid);
    if (dir === 'up' && idx <= 0) return;
    if (dir === 'down' && idx >= ids.length - 1) return;
    const ni = dir === 'up' ? idx - 1 : idx + 1;
    const n = [...ids]; [n[idx], n[ni]] = [n[ni], n[idx]];
    setSelection(prev => { const m = new Map(prev.map(s => [s.productId, s])); return n.map((p, i) => ({ ...m.get(p)!, displayOrder: i + 1 })); });
    try { await api.post('/trending-now/reorder', { productIds: n }); }
    catch { loadAll(); }
  }
  async function doPublish() {
    setPublishConfirm(false);
    try {
      const r = await api.post('/trending-now/publish');
      await loadAll(); showToast('Published ' + r.data.published + ' products to Trending Now');
    } catch { showToast('Publish failed', false); }
  }
  async function saveConfig() {
    const v = Number(configVal);
    if (!v || v < 1 || v > 50) { showToast('Enter 1–50', false); return; }
    try { await api.put('/trending-now/config', { maxDisplay: v }); setMaxDisplay(v); setConfigOpen(false); showToast('Display limit saved'); }
    catch { showToast('Config save failed', false); }
  }
  async function openHistory() {
    try { const r = await api.get('/trending-now/history'); setHistory(r.data.items); setHistoryOpen(true); }
    catch { showToast('Could not load history', false); }
  }

  const publishedCnt = selection.filter(s => s.isPublished).length;
  const coveredCats = new Set(selection.map(s => s.product.mainCategoryName).filter(Boolean)).size;
  const lastPub = [...selection].filter(s => s.publishedAt).sort((a, b) => new Date(b.publishedAt!).getTime() - new Date(a.publishedAt!).getTime())[0];
  const totalMains = meta?.mainCategoryCount ?? 14;
  const below12 = selection.length < 12;
  const prodPages = Math.max(1, Math.ceil(prodTotal / PROD_LIMIT));

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="text-center">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-4" />
        <p className="text-muted-foreground">Loading Trending Now Management…</p>
      </div>
    </div>
  );

  return (
    <div className="p-6 space-y-6">
      {toast && (
        <div className={'fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-white text-sm font-medium ' + (toastOk ? 'bg-green-600' : 'bg-red-600')}>
          {toastOk ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          {toast}
        </div>
      )}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><TrendingUp className="h-6 w-6 text-primary" />Trending Now Management</h1>
          <p className="text-muted-foreground text-sm mt-1">Curate the Trending Now section shown on the SHOLOK homepage</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => { loadAll(); loadProds(applied, prodPage); }}><RefreshCw className="h-4 w-4 mr-1" />Refresh</Button>
          <Button variant="outline" size="sm" onClick={openHistory}><History className="h-4 w-4 mr-1" />History</Button>
          <Button variant="outline" size="sm" onClick={() => setConfigOpen(true)}><Settings className="h-4 w-4 mr-1" />Limit: {maxDisplay}</Button>
          <Button onClick={() => setPublishConfirm(true)} disabled={selection.length === 0}><Upload className="h-4 w-4 mr-1" />Publish Changes</Button>
        </div>
      </div>
      {below12 && (
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-800 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Only {selection.length} products selected. Minimum 12 recommended for best display.</span>
        </div>
      )}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { icon: TrendingUp, label: 'Selected', value: selection.length + ' / ' + maxDisplay, note: below12 ? 'Below recommended min' : 'Within range', warn: below12 },
          { icon: CheckCircle2, label: 'Published', value: publishedCnt, note: publishedCnt > 0 ? 'Live on homepage' : 'Not published', good: publishedCnt > 0 },
          { icon: Boxes, label: 'Available Slots', value: maxDisplay - selection.length, note: 'Room for more' },
          { icon: FolderTree, label: 'Categories', value: coveredCats + ' / ' + totalMains, note: 'Diverse collection' },
          { icon: CalendarDays, label: 'Last Published', value: lastPub ? formatBd(lastPub.publishedAt).split(', ')[0].slice(0, 6) : '—', note: lastPub ? formatBd(lastPub.publishedAt).split(', ')[1] : 'Never published' },
        ].map((c, i) => (
          <div key={i} className="bg-card border rounded-lg p-4 space-y-1">
            <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium uppercase tracking-wide"><c.icon className="h-4 w-4" />{c.label}</div>
            <div className={'text-2xl font-bold ' + (c.warn ? 'text-amber-600' : c.good ? 'text-green-600' : '')}>{c.value}</div>
            <div className="text-xs text-muted-foreground">{c.note}</div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="border rounded-lg bg-card overflow-hidden flex flex-col" style={{ minHeight: '600px' }}>
          <div className="p-4 border-b">
            <h2 className="font-semibold text-base flex items-center gap-2"><Package className="h-4 w-4" />Product Catalog <span className="text-xs text-muted-foreground font-normal">({prodTotal} products)</span></h2>
          </div>
          <div className="p-4 border-b space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Search by name…" value={filters.name} onChange={e => setF('name', e.target.value)} onKeyDown={e => e.key === 'Enter' && applyF()} />
              <Input placeholder="SKU…" value={filters.sku} onChange={e => setF('sku', e.target.value)} onKeyDown={e => e.key === 'Enter' && applyF()} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select value={filters.mainCategoryId || '__all__'} onValueChange={v => setF('mainCategoryId', v === '__all__' ? '' : v)}>
                <SelectTrigger><SelectValue placeholder="Main Category" /></SelectTrigger>
                <SelectContent>{[<SelectItem key="__all__" value="__all__">All Categories</SelectItem>, ...mainCats.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)]}</SelectContent>
              </Select>
              <Select value={filters.subcategoryId || '__all__'} onValueChange={v => setF('subcategoryId', v === '__all__' ? '' : v)} disabled={!filters.mainCategoryId}>
                <SelectTrigger><SelectValue placeholder="Subcategory" /></SelectTrigger>
                <SelectContent>{[<SelectItem key="__all__" value="__all__">All Subcategories</SelectItem>, ...subCats.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)]}</SelectContent>
              </Select>
              <Select value={filters.thirdCategoryId || '__all__'} onValueChange={v => setF('thirdCategoryId', v === '__all__' ? '' : v)} disabled={!filters.subcategoryId}>
                <SelectTrigger><SelectValue placeholder="3rd Level" /></SelectTrigger>
                <SelectContent>{[<SelectItem key="__all__" value="__all__">All 3rd Level</SelectItem>, ...thirdCats.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)]}</SelectContent>
              </Select>
              <Select value={filters.fourthCategoryId || '__all__'} onValueChange={v => setF('fourthCategoryId', v === '__all__' ? '' : v)} disabled={!filters.thirdCategoryId}>
                <SelectTrigger><SelectValue placeholder="4th Level" /></SelectTrigger>
                <SelectContent>{[<SelectItem key="__all__" value="__all__">All 4th Level</SelectItem>, ...fourthCats.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)]}</SelectContent>
              </Select>
            </div>
            <button type="button" onClick={() => setShowAdv(v => !v)} className="text-xs text-primary flex items-center gap-1 hover:underline">
              <SlidersHorizontal className="h-3 w-3" />{showAdv ? 'Hide' : 'More'} Filters<ChevronDown className={'h-3 w-3 transition-transform ' + (showAdv ? 'rotate-180' : '')} />
            </button>
            {showAdv && (
              <div className="grid grid-cols-2 gap-2">
                <Select value={filters.brandId || '__all__'} onValueChange={v => setF('brandId', v === '__all__' ? '' : v)}>
                  <SelectTrigger><SelectValue placeholder="Brand" /></SelectTrigger>
                  <SelectContent>{[<SelectItem key="__all__" value="__all__">All Brands</SelectItem>, ...(meta?.brands ?? []).map(b => <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>)]}</SelectContent>
                </Select>
                <Select value={filters.status || '__all__'} onValueChange={v => setF('status', v === '__all__' ? '' : v)}>
                  <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All Statuses</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Min Price" type="number" value={filters.priceMin} onChange={e => setF('priceMin', e.target.value)} />
                <Input placeholder="Max Price" type="number" value={filters.priceMax} onChange={e => setF('priceMax', e.target.value)} />
                <Select value={filters.stockAvailability || '__all__'} onValueChange={v => setF('stockAvailability', v === '__all__' ? '' : v)}>
                  <SelectTrigger><SelectValue placeholder="Stock" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">Any Stock</SelectItem>
                    <SelectItem value="in_stock">In Stock</SelectItem>
                    <SelectItem value="low_stock">Low Stock</SelectItem>
                    <SelectItem value="out_of_stock">Out of Stock</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={applyF} disabled={prodLoading}><Search className="h-3 w-3 mr-1" />Search</Button>
              <Button size="sm" variant="outline" onClick={resetF}><RotateCcw className="h-3 w-3 mr-1" />Reset</Button>
              {catChecked.length > 0 && (
                <Button size="sm" onClick={bulkAdd} disabled={selection.length >= maxDisplay} className="ml-auto">
                  <Plus className="h-3 w-3 mr-1" />Add {catChecked.length} Selected
                </Button>
              )}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            {prodLoading ? (
              <div className="flex justify-center py-8"><div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary" /></div>
            ) : products.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground"><Package className="h-10 w-10 mx-auto mb-2 opacity-30" /><p>No products found</p></div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {products.map(p => {
                  const isSel = selIds.has(p.id);
                  const isCatCk = catChecked.includes(p.id);
                  const st = stockStatus(p);
                  const img = imgUrl(p.thumbnail);
                  return (
                    <div key={p.id} className={'border rounded-lg p-3 text-sm transition-all ' + (isSel ? 'border-primary bg-primary/5' : 'hover:border-muted-foreground/40')}>
                      <div className="flex items-start gap-2">
                        <input type="checkbox" className="mt-1 shrink-0" checked={isCatCk} onChange={e => setCatChecked(prev => e.target.checked ? [...prev, p.id] : prev.filter(x => x !== p.id))} />
                        {img ? (
                          <img src={img} alt={p.name} className="w-12 h-12 object-cover rounded border shrink-0" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
                        ) : (
                          <div className="w-12 h-12 bg-muted rounded border flex items-center justify-center shrink-0"><Package className="h-4 w-4 text-muted-foreground" /></div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">{p.name}</div>
                          <div className="text-xs text-muted-foreground">#{p.id} · {p.sku}</div>
                          <div className="text-xs text-muted-foreground truncate">{p.mainCategoryName}{p.subCategoryName ? ' › ' + p.subCategoryName : ''}</div>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className="font-semibold">{money(p.regularPrice)}</span>
                            {p.salePrice && <span className="text-primary font-semibold">{money(p.salePrice)}</span>}
                            <span className={'text-xs px-1.5 py-0.5 rounded-full font-medium ' + st.cls}>{st.label}</span>
                            {isSel && <span className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded-full font-medium flex items-center gap-0.5"><Check className="h-3 w-3" />Selected</span>}
                          </div>
                        </div>
                      </div>
                      <div className="mt-2">
                        {isSel ? (
                          <Button size="sm" variant="outline" className="w-full text-xs h-7 text-red-600 border-red-200" onClick={() => removeProduct(p.id)}><X className="h-3 w-3 mr-1" />Remove</Button>
                        ) : (
                          <Button size="sm" className="w-full text-xs h-7" disabled={selection.length >= maxDisplay} onClick={() => addProduct(p.id)}><Plus className="h-3 w-3 mr-1" />Add to Trending</Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {prodPages > 1 && (
            <div className="flex items-center justify-between p-3 border-t">
              <span className="text-xs text-muted-foreground">Page {prodPage} / {prodPages} · {prodTotal} total</span>
              <div className="flex gap-1">
                <Button size="icon" variant="outline" className="h-7 w-7" disabled={prodPage <= 1} onClick={() => setProdPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                <Button size="icon" variant="outline" className="h-7 w-7" disabled={prodPage >= prodPages} onClick={() => setProdPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          )}
        </div>
        <div className="border rounded-lg bg-card overflow-hidden flex flex-col" style={{ minHeight: '600px' }}>
          <div className="p-4 border-b flex items-center justify-between">
            <h2 className="font-semibold text-base flex items-center gap-2"><TrendingUp className="h-4 w-4" />Selected Products <Badge variant="secondary">{selection.length} / {maxDisplay}</Badge></h2>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setReorderMode(v => !v)}><ArrowUpDown className="h-3 w-3 mr-1" />{reorderMode ? 'Done' : 'Reorder'}</Button>
              {selChecked.length > 0 && <Button size="sm" variant="outline" className="h-7 text-xs text-red-600 border-red-200" onClick={() => setBulkRemConfirm(true)}><Trash2 className="h-3 w-3 mr-1" />Remove {selChecked.length}</Button>}
            </div>
          </div>
          {selection.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-muted-foreground">
              <TrendingUp className="h-12 w-12 mb-3 opacity-30" />
              <p className="font-medium">No products selected yet</p>
              <p className="text-sm">Add products from the catalog on the left</p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 border-b sticky top-0">
                  <tr>
                    <th className="p-2 text-left w-8"><input type="checkbox" checked={selChecked.length === selection.length} onChange={e => setSelChecked(e.target.checked ? selection.map(s => s.productId) : [])} /></th>
                    {reorderMode && <th className="p-2 text-left w-16">#</th>}
                    <th className="p-2 text-left">Product</th>
                    <th className="p-2 text-left w-20">Price</th>
                    <th className="p-2 text-left w-16">Stock</th>
                    <th className="p-2 text-right w-10"></th>
                  </tr>
                </thead>
                <tbody>
                  {selection.map((item, idx) => {
                    const p = item.product;
                    const st = stockStatus(p);
                    const img = imgUrl(p.thumbnail);
                    const isCk = selChecked.includes(item.productId);
                    return (
                      <tr key={item.productId} className={'border-b hover:bg-muted/20 ' + (dragOver === item.productId ? 'bg-primary/10' : '')} draggable={reorderMode} onDragStart={() => handleDragStart(item.productId)} onDragOver={e => handleDragOver(e, item.productId)} onDrop={() => handleDrop(item.productId)}>
                        <td className="p-2"><input type="checkbox" checked={isCk} onChange={e => setSelChecked(prev => e.target.checked ? [...prev, item.productId] : prev.filter(x => x !== item.productId))} /></td>
                        {reorderMode && (
                          <td className="p-2">
                            <div className="flex items-center gap-0.5">
                              <span className="text-xs text-muted-foreground w-4 shrink-0">{idx + 1}</span>
                              <div className="flex flex-col">
                                <Button size="icon" variant="ghost" className="h-4 w-4 p-0" disabled={idx === 0} onClick={() => moveItem(item.productId, 'up')}><ArrowUp className="h-3 w-3" /></Button>
                                <Button size="icon" variant="ghost" className="h-4 w-4 p-0" disabled={idx === selection.length - 1} onClick={() => moveItem(item.productId, 'down')}><ArrowDown className="h-3 w-3" /></Button>
                              </div>
                              <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
                            </div>
                          </td>
                        )}
                        <td className="p-2">
                          <div className="flex items-center gap-2">
                            {img ? <img src={img} alt={p.name} className="w-8 h-8 object-cover rounded border shrink-0" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} /> : <div className="w-8 h-8 bg-muted rounded border flex items-center justify-center shrink-0"><Package className="h-3 w-3 text-muted-foreground" /></div>}
                            <div className="min-w-0">
                              <div className="font-medium truncate max-w-[130px]">{p.name}</div>
                              <div className="text-xs text-muted-foreground">{p.sku}</div>
                              <button type="button" onClick={() => toggleVisible(item)} title={item.isPublished ? 'Deactivate: hide from the storefront' : 'Activate: show on the storefront'}
                                className={'text-xs px-1 rounded border ' + (item.isPublished ? 'bg-green-100 text-green-700 border-green-200' : 'bg-gray-100 text-gray-600 border-gray-200')}>
                                {item.isPublished ? 'Active' : 'Hidden'}
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="p-2 text-xs"><div>{money(p.regularPrice)}</div>{p.salePrice && <div className="text-primary">{money(p.salePrice)}</div>}</td>
                        <td className="p-2"><span className={'text-xs px-1.5 py-0.5 rounded-full ' + st.cls}>{st.label}</span></td>
                        <td className="p-2 text-right"><Button size="icon" variant="ghost" className="h-7 w-7 text-red-500 hover:text-red-700" onClick={() => removeProduct(item.productId)}><Trash2 className="h-3 w-3" /></Button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="p-3 border-t flex items-center justify-between bg-muted/20">
            <span className="text-xs text-muted-foreground">{publishedCnt > 0 ? publishedCnt + ' of ' + selection.length + ' published' : selection.length > 0 ? 'Draft — not yet published' : 'Empty selection'}</span>
            <Button size="sm" onClick={() => setPublishConfirm(true)} disabled={selection.length === 0} className="h-7 text-xs"><Upload className="h-3 w-3 mr-1" />Publish Now</Button>
          </div>
        </div>
      </div>
      <AlertDialog open={publishConfirm} onOpenChange={setPublishConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish Trending Now?</AlertDialogTitle>
            <AlertDialogDescription>This will publish {selection.length} selected products to the SHOLOK homepage Trending Now section. Active/published products only will appear. This is immediately live.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doPublish}>Publish Now</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={bulkRemConfirm} onOpenChange={setBulkRemConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {selChecked.length} products?</AlertDialogTitle>
            <AlertDialogDescription>These products will be removed from the Trending Now selection.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600" onClick={bulkRemove}>Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={configOpen} onOpenChange={setConfigOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Display Limit</DialogTitle><DialogDescription>Max products shown in Trending Now section (1–50)</DialogDescription></DialogHeader>
          <div className="space-y-4 py-2">
            <div><Label>Max Display (default 18)</Label><Input type="number" min={1} max={50} value={configVal} onChange={e => setConfigVal(e.target.value)} className="mt-1" /></div>
            <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setConfigOpen(false)}>Cancel</Button><Button onClick={saveConfig}>Save</Button></div>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Update History</DialogTitle><DialogDescription>Recent changes to the Trending Now selection</DialogDescription></DialogHeader>
          <div className="space-y-2 mt-2">
            {history.length === 0 ? (
              <p className="text-muted-foreground text-center py-4">No history yet</p>
            ) : history.map(h => (
              <div key={h.id} className="flex items-start gap-3 p-3 border rounded-lg">
                <TrendingUp className="h-4 w-4 text-primary mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium capitalize">{h.action.replace(/_/g, ' ')}</span>
                    {h.product_count > 0 && <Badge variant="secondary">{h.product_count} products</Badge>}
                    {h.published_count > 0 && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">{h.published_count} published</span>}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">{formatBd(h.created_at)}</div>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

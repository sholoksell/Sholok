import { useCallback, useEffect, useMemo, useState } from 'react';
import axios, { AxiosInstance } from 'axios';
import { toast } from 'sonner';
import { Plus, Pencil, Copy, Trash2, Eye, Power, Pause, Play, Percent, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import adminApi from '@/lib/axios';
import { bdInputs, bdIso, formatBd } from '@/lib/bdTime';

type Discount = any; // shape comes from GET /discounts
type Options = { products: any[]; categories: any[]; brands: any[]; customers: any[]; sellers: any[]; groups: string[]; seller: boolean };

const taka = (n: number | null | undefined) => n == null ? '—' : `৳${Number(n).toLocaleString('en-BD', { maximumFractionDigits: 2 })}`;
const valueText = (d: { valueType: string; value: number }) => d.valueType === 'percentage' ? `${d.value}%` : taka(d.value);
const STATUS: Record<string, [string, string]> = {
  draft: ['Draft', 'bg-slate-100 text-slate-700'], scheduled: ['Scheduled', 'bg-blue-100 text-blue-700'], active: ['Active', 'bg-green-100 text-green-700'],
  inactive: ['Inactive', 'bg-gray-200 text-gray-700'], paused: ['Paused', 'bg-amber-100 text-amber-800'], expired: ['Expired', 'bg-red-100 text-red-700'],
  usage_limit_reached: ['Usage Limit Reached', 'bg-purple-100 text-purple-700'],
};
const KINDS: Record<string, string> = { all: 'Store-wide', product: 'Product-wise', category: 'Category-wise', brand: 'Brand-wise', customer: 'Customer-wise', group: 'Customer group' };
const GROUP_NAMES: Record<string, string> = { regular: 'Regular', wholesale: 'Wholesale', vip: 'VIP', dealer: 'Dealer', loyalty: 'Loyalty members' };
const FUNDING: Record<string, string> = { sholok: 'Sholok Funded', seller: 'Seller Funded', shared: 'Shared Discount' };
const StatusBadge = ({ s }: { s: string }) => <Badge variant="outline" className={`border-0 whitespace-nowrap ${STATUS[s]?.[1]}`}>{STATUS[s]?.[0] || s}</Badge>;
const selectClass = 'h-10 rounded-md border border-input bg-background px-3 text-sm';
const errorText = (e: any) => e?.response?.data?.message || 'Something went wrong. Please try again.';

function Pager({ page, limit, total, onPage }: { page: number; limit: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <div className="flex items-center justify-between pt-3 text-sm text-muted-foreground">
      <span>{total} record{total === 1 ? '' : 's'} · page {page} of {pages}</span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="w-4 h-4" /></Button>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight className="w-4 h-4" /></Button>
      </div>
    </div>
  );
}

const Loading = () => <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>;

// ── list ────────────────────────────────────────────────────────────────────

function DiscountList({ client, statuses, refresh, onView, onEdit, onAction }: {
  client: AxiosInstance; statuses?: string; refresh: number;
  onView: (d: Discount) => void; onEdit: (d: Discount) => void; onAction: (d: Discount, action: string) => void;
}) {
  const [f, setF] = useState({ search: '', valueType: '', kind: '', status: '', product: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const set = (k: string, v: string) => { setF(x => ({ ...x, [k]: v })); setPage(1); };

  useEffect(() => {
    const timer = setTimeout(() => {
      client.get('', { params: { ...f, status: f.status || statuses || '', page, limit: 10 } })
        .then(r => setData(r.data)).catch(e => { toast.error(errorText(e)); setData({ discounts: [], total: 0, page: 1, limit: 10 }); });
    }, 250);
    return () => clearTimeout(timer);
  }, [client, f, page, statuses, refresh]);

  return (
    <Card>
      <CardContent className="pt-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <Input className="w-52" placeholder="Search name or ID" value={f.search} onChange={e => set('search', e.target.value)} />
          <Input className="w-44" placeholder="Product name" value={f.product} onChange={e => set('product', e.target.value)} />
          <select className={selectClass} value={f.valueType} onChange={e => set('valueType', e.target.value)} aria-label="Discount type">
            <option value="">All types</option><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option>
          </select>
          <select className={selectClass} value={f.kind} onChange={e => set('kind', e.target.value)} aria-label="Target">
            <option value="">All targets</option>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          {!statuses && (
            <select className={selectClass} value={f.status} onChange={e => set('status', e.target.value)} aria-label="Status">
              <option value="">All statuses</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
            </select>
          )}
          <Input type="date" className="w-40" value={f.from} onChange={e => set('from', e.target.value)} aria-label="From date" />
          <Input type="date" className="w-40" value={f.to} onChange={e => set('to', e.target.value)} aria-label="To date" />
        </div>
        {!data ? <Loading /> : data.discounts.length === 0 ? <p className="text-center text-muted-foreground py-10">No discounts found.</p> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>
                <TableHead>ID</TableHead><TableHead>Name</TableHead><TableHead>Discount</TableHead><TableHead>Provider</TableHead>
                <TableHead>Schedule (Bangladesh time)</TableHead><TableHead>Used</TableHead><TableHead>Priority</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead>
              </TableRow></TableHeader>
              <TableBody>{data.discounts.map((d: Discount) => (
                <TableRow key={d.id}>
                  <TableCell>#{d.id}</TableCell>
                  <TableCell><p className="font-medium">{d.name}</p><p className="text-xs text-muted-foreground">{KINDS[d.kind]} · by {d.createdBy}</p></TableCell>
                  <TableCell className="font-semibold">{valueText(d)}</TableCell>
                  <TableCell><p>{d.provider === 'seller' ? d.sellerName || 'Seller' : 'Sholok'}</p><p className="text-xs text-muted-foreground">{FUNDING[d.funding]}</p></TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{formatBd(d.startsAt)}<br />→ {formatBd(d.endsAt)}</TableCell>
                  <TableCell>{d.usedCount}{d.maxUsage ? ` / ${d.maxUsage}` : ''}</TableCell>
                  <TableCell>{d.priority}</TableCell>
                  <TableCell><StatusBadge s={d.status} /></TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" title="View details" onClick={() => onView(d)}><Eye className="w-4 h-4" /></Button>
                      {data.canEdit && <>
                        <Button variant="ghost" size="icon" title="Edit" onClick={() => onEdit(d)}><Pencil className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="icon" title="Duplicate" onClick={() => onAction(d, 'duplicate')}><Copy className="w-4 h-4" /></Button>
                        {d.state === 'published' && <Button variant="ghost" size="icon" title="Pause" onClick={() => onAction(d, 'pause')}><Pause className="w-4 h-4" /></Button>}
                        {d.state === 'paused' && <Button variant="ghost" size="icon" title="Resume" onClick={() => onAction(d, 'resume')}><Play className="w-4 h-4" /></Button>}
                        {['draft', 'inactive'].includes(d.state)
                          ? <Button variant="ghost" size="icon" title="Activate" onClick={() => onAction(d, 'activate')}><Power className="w-4 h-4 text-green-600" /></Button>
                          : <Button variant="ghost" size="icon" title="Deactivate" onClick={() => onAction(d, 'deactivate')}><Power className="w-4 h-4 text-amber-600" /></Button>}
                        <Button variant="ghost" size="icon" title="Delete" onClick={() => onAction(d, 'delete')}><Trash2 className="w-4 h-4 text-red-600" /></Button>
                      </>}
                    </div>
                  </TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </div>
        )}
        {data && <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />}
      </CardContent>
    </Card>
  );
}

// ── create / edit ───────────────────────────────────────────────────────────

const emptyForm = () => {
  const now = new Date();
  const start = bdInputs(now.toISOString()), end = bdInputs(new Date(now.getTime() + 7 * 86400000).toISOString());
  return {
    name: '', description: '', valueType: 'percentage', value: '', provider: 'sholok', vendorId: '', includeSellerProducts: false,
    funding: 'sholok', sellerShare: '50', customerScope: 'all', productIds: [] as number[], categoryIds: [] as number[], brandIds: [] as number[],
    customerIds: [] as number[], groups: [] as string[], startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time,
    minPurchase: '', maxDiscount: '', maxUsage: '', usagePerCustomer: '', priority: '100', stackable: false, withCoupon: true, withFlash: false,
  };
};

const fromDiscount = (d: Discount) => {
  const s = bdInputs(d.startsAt), e = bdInputs(d.endsAt), t = (v: any) => v == null ? '' : String(v);
  return {
    ...emptyForm(), ...d, value: String(d.value), vendorId: t(d.vendorId), sellerShare: d.funding === 'shared' ? String(d.sellerShare) : '50',
    startDate: s.date, startTime: s.time, endDate: e.date, endTime: e.time, minPurchase: t(d.minPurchase), maxDiscount: t(d.maxDiscount),
    maxUsage: t(d.maxUsage), usagePerCustomer: t(d.usagePerCustomer), priority: String(d.priority),
  };
};

function Picker({ label, items, selected, onChange, hint }: { label: string; items: { id: any; label: string; note?: string }[]; selected: any[]; onChange: (v: any[]) => void; hint?: string }) {
  const [q, setQ] = useState('');
  const shown = items.filter(i => i.label.toLowerCase().includes(q.toLowerCase())).slice(0, 200);
  const toggle = (id: any) => onChange(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]);
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm"><span className="font-medium">{label}</span><span className="text-muted-foreground">{selected.length} selected{selected.length > 0 && <button type="button" className="ml-2 underline" onClick={() => onChange([])}>clear</button>}</span></div>
      <Input placeholder={`Search ${label.toLowerCase()}`} value={q} onChange={e => setQ(e.target.value)} />
      <div className="border rounded-md h-40 overflow-y-auto p-2 space-y-1">
        {shown.length === 0 ? <p className="text-sm text-muted-foreground">Nothing to show.</p> : shown.map(i => (
          <label key={i.id} className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={selected.includes(i.id)} onChange={() => toggle(i.id)} />
            <span className="flex-1 whitespace-pre">{i.label}</span><span className="text-xs text-muted-foreground">{i.note}</span>
          </label>
        ))}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const Field = ({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) => (
  <label className="space-y-1 block"><span className="text-sm font-medium">{label}{required && <span className="text-red-600"> *</span>}</span>{children}</label>
);
const Step = ({ n, title, children }: { n: number; title: string; children: React.ReactNode }) => (
  <Card><CardHeader className="pb-3"><CardTitle className="text-base">{n}. {title}</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">{children}</CardContent></Card>
);

function DiscountForm({ client, options, editing, onDone, onCancel }: { client: AxiosInstance; options: Options; editing: Discount | null; onDone: () => void; onCancel: () => void }) {
  const [f, setF] = useState<any>(() => editing ? fromDiscount(editing) : emptyForm());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: string, v: any) => { setF((x: any) => ({ ...x, [k]: v })); setError(''); };
  const seller = options.seller;

  // category tree as an indented list
  const categories = useMemo(() => {
    const children = new Map<number | null, any[]>();
    for (const c of options.categories) children.set(c.parent_id, [...(children.get(c.parent_id) || []), c]);
    const out: { id: number; label: string }[] = [];
    const walk = (parent: number | null, depth: number) => { for (const c of children.get(parent) || []) { out.push({ id: c.id, label: `${'   '.repeat(depth)}${c.name}` }); if (depth < 6) walk(c.id, depth + 1); } };
    walk(null, 0);
    return out;
  }, [options.categories]);
  const products = options.products.filter(p => f.provider !== 'seller' || seller || !f.vendorId || p.vendor_id === Number(f.vendorId));

  const example = (() => {
    const p = options.products.find(x => x.id === f.productIds[0]) || products[0];
    const value = Number(f.value);
    if (!p || !(value > 0)) return null;
    const sale = Number(p.sale_price), regular = Number(p.regular_price);
    const price = sale > 0 && sale < regular ? sale : regular;
    let off = f.valueType === 'percentage' ? price * value / 100 : Math.min(value, price);
    if (Number(f.maxDiscount) > 0) off = Math.min(off, Number(f.maxDiscount));
    off = Math.round(off * 100) / 100;
    return `Example — ${p.name}: ${taka(price)} − ${taka(off)} = ${taka(price - off)}`;
  })();

  const save = async (publish: boolean) => {
    if (!f.name.trim()) return setError('Discount name is required.');
    if (!(Number(f.value) > 0)) return setError('Discount value must be greater than zero.');
    if (f.valueType === 'percentage' && Number(f.value) > 100) return setError('A percentage discount cannot be more than 100.');
    if (!f.startDate || !f.startTime || !f.endDate || !f.endTime) return setError('Start and end date and time are required.');
    if (bdIso(f.endDate, f.endTime) <= bdIso(f.startDate, f.startTime)) return setError('The end must be after the start.');
    setBusy(true);
    const body = { ...f, publish, startsAt: bdIso(f.startDate, f.startTime), endsAt: bdIso(f.endDate, f.endTime) };
    try {
      if (editing) await client.put(`/${editing.id}`, body); else await client.post('', body);
      toast.success(editing ? 'Discount updated' : publish ? 'Discount published' : 'Draft saved');
      onDone();
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };

  const all = !f.productIds.length && !f.categoryIds.length && !f.brandIds.length;
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{editing ? `Edit discount #${editing.id}` : 'Create discount'}</h2>
      <Step n={1} title="Basics and value">
        <Field label="Discount name" required><Input value={f.name} maxLength={150} onChange={e => set('name', e.target.value)} placeholder="Eid Special Offer" /></Field>
        <Field label="Description (optional)"><Textarea rows={2} value={f.description} onChange={e => set('description', e.target.value)} /></Field>
        <Field label="Discount type" required>
          <select className={`${selectClass} w-full`} value={f.valueType} onChange={e => set('valueType', e.target.value)}><option value="percentage">Percentage (%)</option><option value="fixed">Fixed amount (৳ per unit)</option></select>
        </Field>
        <Field label={f.valueType === 'percentage' ? 'Percentage' : 'Amount (৳)'} required><Input type="number" min="0" step="0.01" value={f.value} onChange={e => set('value', e.target.value)} /></Field>
        {example && <p className="text-sm text-green-700 md:col-span-2">{example}</p>}
      </Step>

      <Step n={2} title="Provider and funding">
        {seller ? <p className="text-sm md:col-span-2">This discount applies to your own products and is funded by your store.</p> : <>
          <Field label="Discount provider">
            <select className={`${selectClass} w-full`} value={f.provider} onChange={e => { set('provider', e.target.value); set('productIds', []); }}><option value="sholok">Sholok</option><option value="seller">Seller</option></select>
          </Field>
          {f.provider === 'seller' ? (
            <Field label="Seller" required>
              <select className={`${selectClass} w-full`} value={f.vendorId} onChange={e => { set('vendorId', e.target.value); set('productIds', []); }}>
                <option value="">Select seller</option>{options.sellers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
          ) : (
            <label className="flex items-center gap-2 text-sm self-end pb-2"><input type="checkbox" checked={f.includeSellerProducts} onChange={e => set('includeSellerProducts', e.target.checked)} />Also apply to sellers’ products</label>
          )}
          <Field label="Funding source">
            <select className={`${selectClass} w-full`} value={f.funding} onChange={e => set('funding', e.target.value)}>{Object.entries(FUNDING).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </Field>
          {f.funding === 'shared' && <Field label="Seller’s share (%)"><Input type="number" min="1" max="99" value={f.sellerShare} onChange={e => set('sellerShare', e.target.value)} /></Field>}
        </>}
      </Step>

      <Step n={3} title="Applicable products">
        <Picker label="Products" items={products.map(p => ({ id: p.id, label: p.name, note: `#${p.id}` }))} selected={f.productIds} onChange={v => set('productIds', v)} />
        <Picker label="Categories" items={categories} selected={f.categoryIds} onChange={v => set('categoryIds', v)} hint="A category includes its subcategories." />
        <Picker label="Brands" items={options.brands.map(b => ({ id: b.id, label: b.name }))} selected={f.brandIds} onChange={v => set('brandIds', v)} />
        <p className={`text-sm self-center ${all ? 'text-amber-700 font-medium' : 'text-muted-foreground'}`}>
          {all ? 'Nothing selected: this discount applies to EVERY product of the provider.' : 'Applies to any product matched by one of the selections.'}
        </p>
      </Step>

      <Step n={4} title="Eligible customers">
        <Field label="Who can use it">
          <select className={`${selectClass} w-full`} value={f.customerScope} onChange={e => set('customerScope', e.target.value)}>
            <option value="all">All customers</option>{!seller && <option value="specific">Specific customers</option>}<option value="groups">Customer groups / VIP / Loyalty</option>
          </select>
        </Field>
        {f.customerScope === 'specific' && <Picker label="Customers" items={options.customers.map(c => ({ id: c.id, label: c.name, note: c.phone || c.email }))} selected={f.customerIds} onChange={v => set('customerIds', v)} />}
        {f.customerScope === 'groups' && <Picker label="Groups" items={options.groups.map(g => ({ id: g, label: GROUP_NAMES[g] }))} selected={f.groups} onChange={v => set('groups', v)} hint="Loyalty members are customers who have earned reward points." />}
      </Step>

      <Step n={5} title="Schedule (Bangladesh time, UTC+06:00)">
        <Field label="Start date and time" required><div className="flex gap-2"><Input type="date" value={f.startDate} onChange={e => set('startDate', e.target.value)} /><Input type="time" value={f.startTime} onChange={e => set('startTime', e.target.value)} /></div></Field>
        <Field label="End date and time" required><div className="flex gap-2"><Input type="date" value={f.endDate} onChange={e => set('endDate', e.target.value)} /><Input type="time" value={f.endTime} onChange={e => set('endTime', e.target.value)} /></div></Field>
      </Step>

      <Step n={6} title="Limits (all optional)">
        <Field label="Minimum purchase amount (৳)"><Input type="number" min="0" value={f.minPurchase} onChange={e => set('minPurchase', e.target.value)} /></Field>
        <Field label="Maximum discount per order (৳)"><Input type="number" min="0" value={f.maxDiscount} onChange={e => set('maxDiscount', e.target.value)} /></Field>
        <Field label="Maximum total usage (orders)"><Input type="number" min="1" value={f.maxUsage} onChange={e => set('maxUsage', e.target.value)} /></Field>
        <Field label="Usage limit per customer"><Input type="number" min="1" value={f.usagePerCustomer} onChange={e => set('usagePerCustomer', e.target.value)} /></Field>
      </Step>

      <Step n={7} title="Priority and combining">
        <Field label="Priority (1 is highest)"><Input type="number" min="1" value={f.priority} onChange={e => set('priority', e.target.value)} /></Field>
        <div className="space-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.stackable} onChange={e => set('stackable', e.target.checked)} />Can combine with other discounts</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.withCoupon} onChange={e => set('withCoupon', e.target.checked)} />Can be used with a coupon</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.withFlash} onChange={e => set('withFlash', e.target.checked)} />Can be combined with a Flash Sale price</label>
          <p className="text-xs text-muted-foreground">The store-wide switches in Settings &amp; Rules must also allow it.</p>
        </div>
      </Step>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2 justify-end">
        <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
        {(!editing || editing.state === 'draft') && <Button variant="secondary" onClick={() => save(false)} disabled={busy}>Save as draft</Button>}
        <Button onClick={() => save(!editing || editing.state === 'draft')} disabled={busy}>{busy ? 'Saving…' : !editing || editing.state === 'draft' ? 'Publish' : 'Save changes'}</Button>
      </div>
    </div>
  );
}

// ── details ─────────────────────────────────────────────────────────────────

const LABELS: Record<string, string> = {
  name: 'Name', description: 'Description', valueType: 'Type', value: 'Value', provider: 'Provider', sellerName: 'Seller', funding: 'Funding', sellerShare: 'Seller share',
  customerScope: 'Customers', productIds: 'Products', categoryIds: 'Categories', brandIds: 'Brands', customerIds: 'Customer list', groups: 'Groups',
  startsAt: 'Start', endsAt: 'End', minPurchase: 'Minimum purchase', maxDiscount: 'Maximum discount', maxUsage: 'Usage limit', usagePerCustomer: 'Per customer',
  priority: 'Priority', stackable: 'Stackable', withCoupon: 'With coupon', withFlash: 'With flash sale', state: 'State', includeSellerProducts: 'Includes seller products',
};
const show = (k: string, v: any) => v == null || v === '' ? '—' : k === 'startsAt' || k === 'endsAt' ? formatBd(v) : Array.isArray(v) ? (v.join(', ') || '—') : String(v);

function Details({ client, id, onClose }: { client: AxiosInstance; id: number | null; onClose: () => void }) {
  const [data, setData] = useState<any>(null);
  useEffect(() => { setData(null); if (id) client.get(`/${id}`).then(r => setData(r.data)).catch(e => { toast.error(errorText(e)); onClose(); }); }, [client, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = data?.discount;
  return (
    <Dialog open={!!id} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{d ? d.name : 'Discount details'}</DialogTitle></DialogHeader>
        {!d ? <Loading /> : <div className="space-y-4 text-sm">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            {[['Discount ID', `#${d.id}`], ['Status', <StatusBadge key="s" s={d.status} />], ['Discount', valueText(d)], ['Target', KINDS[d.kind]],
              ['Provider', d.provider === 'seller' ? 'Seller' : 'Sholok'], ['Seller', d.sellerName || '—'], ['Funding', `${FUNDING[d.funding]}${d.funding === 'shared' ? ` (seller ${d.sellerShare}%)` : ''}`],
              ['Created by', `${d.createdBy} (${d.createdByRole})`], ['Start', formatBd(d.startsAt)], ['End', formatBd(d.endsAt)],
              ['Applicable products', d.productNames.length ? d.productNames.join(', ') : d.categoryIds.length || d.brandIds.length ? `By category/brand (${d.categoryIds.length} / ${d.brandIds.length})` : 'All products of the provider'],
              ['Used', `${d.usedCount}${d.maxUsage ? ` of ${d.maxUsage}` : ''}`], ['Minimum purchase', taka(d.minPurchase)], ['Maximum discount', taka(d.maxDiscount)],
              ['Last modified by', d.lastModifiedBy], ['Last modified', formatBd(d.lastModifiedAt)]].map(([k, v]: any) => (
              <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="font-medium break-words">{v}</dd></div>
            ))}
          </dl>
          <div>
            <h3 className="font-semibold mb-2">Activity history</h3>
            <ul className="space-y-2">
              {data.history.map((h: any) => {
                const changes = h.before && h.after ? Object.keys(LABELS).filter(k => JSON.stringify(h.before[k]) !== JSON.stringify(h.after[k])) : [];
                return (
                  <li key={h.id} className="border rounded-md p-2">
                    <p><span className="font-medium capitalize">{h.action}</span> by {h.actorName}{h.actorType === 'vendor' ? ' (seller)' : ''} · {formatBd(h.at)}</p>
                    {changes.map(k => <p key={k} className="text-xs text-muted-foreground">{LABELS[k]}: {show(k, h.before[k])} → {show(k, h.after[k])}</p>)}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>}
      </DialogContent>
    </Dialog>
  );
}

// ── overview, usage, reports, rules ─────────────────────────────────────────

function useStats(client: AxiosInstance, refresh: number) {
  const [stats, setStats] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); client.get('/stats').then(r => setStats(r.data)).catch(e => { setFailed(true); toast.error(errorText(e)); }); }, [client, refresh]);
  return { stats, failed };
}

function ReportTable({ rows, title }: { rows: any[]; title: string }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="overflow-x-auto">
        {!rows.length ? <p className="text-sm text-muted-foreground">No orders have used a discount yet.</p> : (
          <Table>
            <TableHeader><TableRow><TableHead>Discount</TableHead><TableHead>Orders</TableHead><TableHead>Customers</TableHead><TableHead>Discount given</TableHead><TableHead>Sholok</TableHead><TableHead>Seller</TableHead><TableHead>Order value</TableHead></TableRow></TableHeader>
            <TableBody>{rows.map(r => (
              <TableRow key={r.discountId}>
                <TableCell>{r.name}{r.deleted && <span className="text-xs text-muted-foreground"> (deleted)</span>}</TableCell>
                <TableCell>{r.orders}</TableCell><TableCell>{r.customers}</TableCell><TableCell>{taka(r.amount)}</TableCell><TableCell>{taka(r.sholokAmount)}</TableCell><TableCell>{taka(r.sellerAmount)}</TableCell><TableCell>{taka(r.revenue)}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function Overview({ client, refresh }: { client: AxiosInstance; refresh: number }) {
  const { stats, failed } = useStats(client, refresh);
  if (failed) return <p className="text-sm text-red-600">Statistics could not be loaded.</p>;
  if (!stats) return <Loading />;
  const t = stats.totals;
  const tiles = [['Total discounts', t.total], ['Active', t.active], ['Scheduled', t.scheduled], ['Inactive', t.inactive + t.paused], ['Expired', t.expired + t.usageLimitReached],
    ['Total usage', t.usage], ['Total discount amount', taka(t.amount)], ['Sholok funded', taka(t.sholokFunded)], ['Seller funded', taka(t.sellerFunded)], ['Shared discounts', taka(t.shared)]];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 grid-cols-2 md:grid-cols-5">
        {tiles.map(([label, value]) => <Card key={label as string}><CardContent className="pt-4"><p className="text-xs text-muted-foreground">{label}</p><p className="text-2xl font-bold">{value}</p></CardContent></Card>)}
      </div>
      <ReportTable title="Most used discounts" rows={stats.mostUsed} />
      <ReportTable title="Best performing discounts (by order value)" rows={stats.bestPerforming} />
    </div>
  );
}

function Reports({ client, refresh }: { client: AxiosInstance; refresh: number }) {
  const { stats, failed } = useStats(client, refresh);
  if (failed) return <p className="text-sm text-red-600">Reports could not be loaded.</p>;
  if (!stats) return <Loading />;
  const download = () => {
    const rows = [['Discount', 'Orders', 'Customers', 'Amount', 'Sholok funded', 'Seller funded', 'Order value'],
      ...stats.report.map((r: any) => [r.name, r.orders, r.customers, r.amount, r.sholokAmount, r.sellerAmount, r.revenue ?? ''])];
    const csv = rows.map(r => r.map((c: any) => `"${String(c).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = 'discount-report.csv'; a.click(); URL.revokeObjectURL(a.href);
  };
  const t = stats.totals;
  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <p className="text-sm">Funding — Sholok <b>{taka(t.sholokFunded)}</b> · Seller <b>{taka(t.sellerFunded)}</b> · on shared discounts <b>{taka(t.shared)}</b></p>
        <Button variant="outline" size="sm" onClick={download} disabled={!stats.report.length}>Download CSV</Button>
      </div>
      <ReportTable title="Discount-wise order report (cancelled orders excluded)" rows={stats.report} />
    </div>
  );
}

function Usage({ client, refresh }: { client: AxiosInstance; refresh: number }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  useEffect(() => { client.get('/usages', { params: { page } }).then(r => setData(r.data)).catch(e => { toast.error(errorText(e)); setData({ usages: [], total: 0, page: 1, limit: 20 }); }); }, [client, page, refresh]);
  if (!data) return <Loading />;
  return (
    <Card><CardContent className="pt-4 overflow-x-auto">
      {!data.usages.length ? <p className="text-center text-muted-foreground py-10">No discount has been used yet.</p> : (
        <Table>
          <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Discount</TableHead><TableHead>Amount</TableHead><TableHead>Funding</TableHead><TableHead>Order total</TableHead><TableHead>State</TableHead></TableRow></TableHeader>
          <TableBody>{data.usages.map((u: any) => (
            <TableRow key={u.id}>
              <TableCell className="whitespace-nowrap">{formatBd(u.usedAt)}</TableCell><TableCell>{u.orderNumber || '—'}</TableCell><TableCell>{u.customerName || '—'}</TableCell>
              <TableCell>{u.discountName}</TableCell><TableCell>{taka(u.amount)}</TableCell>
              <TableCell className="text-xs">Sholok {taka(u.sholokAmount)}<br />Seller {taka(u.sellerAmount)}</TableCell>
              <TableCell>{taka(u.orderTotal)}</TableCell><TableCell>{u.status === 'applied' ? u.orderStatus : 'reversed'}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>
      )}
      <Pager page={data.page} limit={data.limit} total={data.total} onPage={setPage} />
    </CardContent></Card>
  );
}

function Rules({ client, refresh, bump }: { client: AxiosInstance; refresh: number; bump: () => void }) {
  const [settings, setSettings] = useState<any>(null);
  const [conflicts, setConflicts] = useState<any[] | null>(null);
  const [live, setLive] = useState<Discount[]>([]);
  useEffect(() => {
    client.get('/settings').then(r => setSettings(r.data)).catch(e => toast.error(errorText(e)));
    client.get('/conflicts').then(r => setConflicts(r.data.conflicts)).catch(() => setConflicts([]));
    client.get('', { params: { status: 'active,scheduled', limit: 100 } }).then(r => setLive([...r.data.discounts].sort((a, b) => a.priority - b.priority))).catch(() => setLive([]));
  }, [client, refresh]);
  if (!settings) return <Loading />;
  const toggle = (k: string, v: boolean) => setSettings((s: any) => ({ ...s, [k]: v }));
  const save = () => client.put('/settings', settings).then(() => { toast.success('Rules saved'); bump(); }).catch(e => toast.error(errorText(e)));
  const setPriority = (d: Discount, value: string) => {
    if (Number(value) === d.priority) return;
    client.post(`/${d.id}/priority`, { priority: Number(value) }).then(() => { toast.success('Priority updated'); bump(); }).catch(e => toast.error(errorText(e)));
  };
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Combining rules (whole store)</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {[['allowStacking', 'Several discounts may apply to the same product (only discounts marked “can combine”)'],
            ['allowWithCoupon', 'Discounts may be used together with a coupon'],
            ['allowWithFlash', 'Discounts may be added on top of a Flash Sale price (otherwise the lower of the two prices applies)']].map(([k, label]) => (
            <label key={k} className="flex items-center gap-2"><input type="checkbox" disabled={!settings.canEdit} checked={settings[k]} onChange={e => toggle(k, e.target.checked)} />{label}</label>
          ))}
          {settings.canEdit && <Button size="sm" onClick={save}>Save rules</Button>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Priority order (1 is highest; equal priority → bigger saving wins)</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {!live.length ? <p className="text-sm text-muted-foreground">No active or scheduled discounts.</p> : live.map(d => (
            <div key={`${d.id}-${d.priority}`} className="flex items-center gap-3 text-sm">
              <Input type="number" min="1" className="w-24" defaultValue={d.priority} onBlur={e => setPriority(d, e.target.value)} aria-label={`Priority of ${d.name}`} />
              <span className="flex-1">{d.name} · {valueText(d)}</span><StatusBadge s={d.status} />
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Overlapping discounts</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-sm">
          {!conflicts ? <Loading /> : !conflicts.length ? <p className="text-muted-foreground">No overlaps between active or scheduled discounts.</p> : conflicts.map((c, i) => (
            <p key={i}>“{c.a.name}” and “{c.b.name}” can hit the same product — {c.a.stackable && c.b.stackable && settings.allowStacking ? 'both apply (stacking)' : c.winner ? `“${c.winner}” wins by priority` : 'the bigger saving wins'}.</p>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

// ── page ────────────────────────────────────────────────────────────────────

const sellerClient = () => {
  const c = axios.create({ baseURL: '/admin-api/vendor-discounts' });
  c.interceptors.request.use(cfg => { cfg.headers.Authorization = `Bearer ${localStorage.getItem('vendor_token')}`; return cfg; });
  return c;
};
const adminClient = () => {
  // same interceptors as the rest of the admin panel, pointed at /discounts
  return new Proxy(adminApi, { get: (t: any, key: string) => ['get', 'post', 'put', 'delete'].includes(key) ? (url: string, ...rest: any[]) => t[key](`/discounts${url}`, ...rest) : t[key] }) as AxiosInstance;
};

const CONFIRM: Record<string, [string, string]> = {
  activate: ['Activate', 'Customers will get this price as soon as its schedule allows.'],
  deactivate: ['Deactivate', 'It stops applying to new orders immediately.'],
  pause: ['Pause', 'It stops applying until you resume it.'],
  resume: ['Resume', 'It starts applying again.'],
  duplicate: ['Duplicate', 'A draft copy will be created.'],
  delete: ['Delete', 'It is removed from the lists. Past orders and history are kept.'],
};

export default function Discounts({ seller = false }: { seller?: boolean }) {
  const client = useMemo(() => seller ? sellerClient() : adminClient(), [seller]);
  const [tab, setTab] = useState('overview');
  const [refresh, setRefresh] = useState(0);
  const [options, setOptions] = useState<Options | null>(null);
  const [editing, setEditing] = useState<Discount | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [viewing, setViewing] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<{ d: Discount; action: string } | null>(null);
  const bump = useCallback(() => setRefresh(n => n + 1), []);

  useEffect(() => { client.get('/options').then(r => setOptions(r.data)).catch(e => toast.error(errorText(e))); }, [client, formKey]);

  const openForm = (d: Discount | null) => { setEditing(d); setFormKey(k => k + 1); setTab('create'); };
  const run = async () => {
    if (!confirm) return;
    const { d, action } = confirm;
    setConfirm(null);
    try {
      if (action === 'delete') await client.delete(`/${d.id}`); else await client.post(`/${d.id}/${action}`);
      toast.success(`${CONFIRM[action][0]} done`);
      bump();
    } catch (e) { toast.error(errorText(e)); }
  };
  const list = (statuses?: string) => (
    <DiscountList client={client} statuses={statuses} refresh={refresh} onView={d => setViewing(d.id)} onEdit={openForm} onAction={(d, action) => setConfirm({ d, action })} />
  );
  const tabs = [['overview', 'Overview'], ['all', 'All Discounts'], ['create', 'Create Discount'], ['scheduled', 'Scheduled'], ['active', 'Active'],
    ['paused', 'Inactive / Paused'], ['expired', 'Expired'], ['usage', 'Usage History'], ['reports', 'Reports & Analytics'], ['rules', 'Settings & Rules']];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Percent className="w-6 h-6" />Discount Management</h1>
          <p className="text-sm text-muted-foreground">Marketing &amp; Promotions · all times are Bangladesh time</p>
        </div>
        <Button onClick={() => openForm(null)}><Plus className="w-4 h-4 mr-1" />New discount</Button>
      </div>
      <Tabs value={tab} onValueChange={v => { if (v === 'create') openForm(null); else setTab(v); }}>
        <TabsList className="flex flex-wrap h-auto justify-start">{tabs.map(([v, l]) => <TabsTrigger key={v} value={v}>{l}</TabsTrigger>)}</TabsList>
        <TabsContent value="overview"><Overview client={client} refresh={refresh} /></TabsContent>
        <TabsContent value="all">{list()}</TabsContent>
        <TabsContent value="create">{options ? <DiscountForm key={formKey} client={client} options={options} editing={editing} onCancel={() => setTab('all')} onDone={() => { bump(); setTab('all'); }} /> : <Loading />}</TabsContent>
        <TabsContent value="scheduled">{list('scheduled')}</TabsContent>
        <TabsContent value="active">{list('active')}</TabsContent>
        <TabsContent value="paused">{list('inactive,paused')}</TabsContent>
        <TabsContent value="expired">{list('expired,usage_limit_reached')}</TabsContent>
        <TabsContent value="usage"><Usage client={client} refresh={refresh} /></TabsContent>
        <TabsContent value="reports"><Reports client={client} refresh={refresh} /></TabsContent>
        <TabsContent value="rules"><Rules client={client} refresh={refresh} bump={bump} /></TabsContent>
      </Tabs>
      <Details client={client} id={viewing} onClose={() => setViewing(null)} />
      <AlertDialog open={!!confirm} onOpenChange={v => !v && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm && `${CONFIRM[confirm.action][0]} “${confirm.d.name}”?`}</AlertDialogTitle>
            <AlertDialogDescription>{confirm && CONFIRM[confirm.action][1]}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={run}>{confirm && CONFIRM[confirm.action][0]}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, Copy, GripVertical, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { bdIso, formatBd } from '@/lib/bdTime';
import { errorText, sliderApi, type HistoryEntry, type Settings, type SettingsResponse, type Slide, type State } from '@/components/topslider/api';
import { Choice, Confirm, DevicePreview, Field, StateBadge, Toggle, useUnsavedGuard } from '@/components/topslider/shared';
import SlideEditor from '@/components/topslider/SlideEditor';

const STATES: State[] = ['published', 'draft', 'inactive', 'scheduled', 'expired'];

function Overview({ slides, settings, reload }: { slides: Slide[]; settings: SettingsResponse; reload: () => Promise<void> }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | State>('all');
  const [dragging, setDragging] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Slide | null>(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const count = (s: State) => slides.filter((x) => x.state === s).length;
  const q = query.trim().toLowerCase();
  const shown = slides.filter((s) => (filter === 'all' || s.state === filter)
    && (!q || [s.name, s.heading, s.headingBn, s.tagline].some((v) => v?.toLowerCase().includes(q))));

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await action(); await reload(); toast.success(done); } catch (e) { toast.error(errorText(e)); await reload(); } finally { setBusy(false); }
  };
  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= slides.length || from === to) return;
    const ids = slides.map((s) => s.id!);
    ids.splice(to, 0, ...ids.splice(from, 1));
    run(() => sliderApi.reorder(ids), 'Order saved.');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {([['all', 'Total slides', slides.length], ...STATES.map((s) => [s, s[0].toUpperCase() + s.slice(1), count(s)])] as [string, string, number][]).map(([key, label, value]) => (
          <button key={key} type="button" onClick={() => setFilter(key as 'all' | State)} aria-pressed={filter === key}
            className={`rounded-xl border bg-card p-4 text-left ${filter === key ? 'ring-2 ring-primary' : ''}`}>
            <p className="text-2xl font-bold">{value}</p>
            <p className="text-xs text-muted-foreground">{label}</p>
          </button>
        ))}
      </div>

      {!settings.settings.enabled && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          The top slider is switched off in Global Settings, so the shop homepage does not show it.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Search slides" placeholder="Search by name or heading…" value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-xs" />
        <select aria-label="Filter by status" value={filter} onChange={(e) => setFilter(e.target.value as 'all' | State)} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
          <option value="all">All statuses</option>
          {STATES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
        </select>
        <Button asChild className="ml-auto"><Link to="/top-slider/new"><Plus className="mr-1.5 h-4 w-4" />Add new slide</Link></Button>
      </div>

      {!shown.length ? (
        <Card><CardContent className="py-14 text-center text-muted-foreground">
          {slides.length ? 'No slides match your search.' : 'No slides yet. Add the first one.'}
        </CardContent></Card>
      ) : (
        <ul className="space-y-2">
          {shown.map((s) => {
            const index = slides.indexOf(s);
            return (
              <li key={s.id} data-slide={s.name} draggable={!busy}
                onDragStart={(e) => { setDragging(index); e.dataTransfer.effectAllowed = 'move'; }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); if (dragging !== null) reorder(dragging, index); setDragging(null); }}
                className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3">
                <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground" aria-hidden="true" />
                <div className="flex flex-col">
                  <button type="button" aria-label={`Move ${s.name} up`} disabled={busy || index === 0} onClick={() => reorder(index, index - 1)} className="disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                  <button type="button" aria-label={`Move ${s.name} down`} disabled={busy || index === slides.length - 1} onClick={() => reorder(index, index + 1)} className="disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                </div>
                <span className="w-6 text-center text-sm font-semibold">{index + 1}</span>
                <img src={s.desktopImage} alt="" loading="lazy" className="h-14 w-28 rounded-md border object-cover" style={{ objectPosition: s.focalPoint }} />
                <div className="min-w-[180px] flex-1">
                  <p className="font-semibold">{s.name}</p>
                  <p className="text-xs text-muted-foreground">{s.heading}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.startAt || s.endAt ? `${s.startAt ? formatBd(s.startAt) : 'Now'} → ${s.endAt ? formatBd(s.endAt) : 'No expiry'} · ` : ''}
                    Updated {formatBd(s.updatedAt)}{s.updatedBy ? ` by ${s.updatedBy}` : ''}
                  </p>
                </div>
                <StateBadge state={s.state!} />
                <label className="flex items-center gap-2 text-xs">
                  <Switch aria-label={`${s.name} enabled`} checked={s.status === 'active'} disabled={busy}
                    onCheckedChange={(on) => run(() => sliderApi.status(s.id!, on ? 'active' : 'inactive'), on ? 'Slide enabled.' : 'Slide disabled.')} />
                  {s.status === 'active' ? 'On' : 'Off'}
                </label>
                {s.state !== 'published' && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => sliderApi.status(s.id!, 'active', true), 'Published.')}>Publish</Button>
                )}
                <Button size="icon" variant="ghost" aria-label={`Edit ${s.name}`} onClick={() => navigate(`/top-slider/${s.id}`)}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" aria-label={`Duplicate ${s.name}`} disabled={busy} onClick={() => run(() => sliderApi.duplicate(s.id!), 'Copy created as a draft.')}><Copy className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" aria-label={`Delete ${s.name}`} className="text-destructive" onClick={() => setDeleting(s)}><Trash2 className="h-4 w-4" /></Button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">Drag a row (or use the arrows) to change the order on the shop.</p>

      <Confirm open={!!deleting} title={`Delete “${deleting?.name}”?`} body="The slide leaves the shop at once. Its images are kept and you can restore it from History."
        action="Delete slide" onClose={() => setDeleting(null)}
        onConfirm={() => { const s = deleting!; setDeleting(null); run(() => sliderApi.remove(s.id!), 'Slide deleted.'); }} />
    </div>
  );
}

const DEFAULTS: Settings = {
  enabled: true, autoplay: true, autoplayInterval: 6, transitionSpeed: 700, transition: 'per-slide',
  showArrows: true, showDots: true, pauseOnHover: true, pauseOnTouch: true, infiniteLoop: true,
};

function GlobalSettings({ current, slides, reload }: { current: SettingsResponse; slides: Slide[]; reload: () => Promise<void> }) {
  const [draft, setDraft] = useState<Settings>(current.settings);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  useEffect(() => setDraft(current.settings), [current]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(current.settings);
  const guard = useUnsavedGuard(dirty, navigate);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setDraft((d) => ({ ...d, [k]: v }));

  async function save() {
    setBusy(true);
    try { await sliderApi.saveSettings(draft); await reload(); toast.success('Settings saved. The shop uses them from the next page load.'); }
    catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card><CardContent className="space-y-3 pt-6">
        <Toggle id="enabled" label="Show the top slider on the homepage" checked={draft.enabled} onChange={(v) => set('enabled', v)} />
        <Toggle id="autoplay" label="Autoplay" hint="Visitors who ask their device for reduced motion never get autoplay." checked={draft.autoplay} onChange={(v) => set('autoplay', v)} />
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Autoplay interval (seconds)" htmlFor="autoplayInterval"><Input id="autoplayInterval" type="number" min={2} max={30} value={draft.autoplayInterval} onChange={(e) => set('autoplayInterval', Number(e.target.value))} /></Field>
          <Field label="Transition speed (ms)" htmlFor="transitionSpeed"><Input id="transitionSpeed" type="number" min={200} max={1500} step={100} value={draft.transitionSpeed} onChange={(e) => set('transitionSpeed', Number(e.target.value))} /></Field>
          <Choice id="globalTransition" label="Transition" value={draft.transition} options={[['per-slide', 'Each slide’s own'], ['fade', 'Fade'], ['slide', 'Slide']]} onChange={(v) => set('transition', v as Settings['transition'])} />
        </div>
        <Toggle id="showArrows" label="Show arrows" hint="Arrows are for tablet and desktop; phones swipe." checked={draft.showArrows} onChange={(v) => set('showArrows', v)} />
        <Toggle id="showDots" label="Show dots" checked={draft.showDots} onChange={(v) => set('showDots', v)} />
        <Toggle id="pauseOnHover" label="Pause on mouse hover" checked={draft.pauseOnHover} onChange={(v) => set('pauseOnHover', v)} />
        <Toggle id="pauseOnTouch" label="Pause on touch" hint="Autoplay resumes 10 seconds after the touch." checked={draft.pauseOnTouch} onChange={(v) => set('pauseOnTouch', v)} />
        <Toggle id="infiniteLoop" label="Infinite loop" checked={draft.infiniteLoop} onChange={(v) => set('infiniteLoop', v)} />
        <div className="flex flex-wrap gap-2 pt-2">
          <Button disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save settings'}</Button>
          <Button variant="outline" disabled={!dirty} onClick={() => setDraft(current.settings)}>Discard changes</Button>
          <Button variant="ghost" onClick={() => setDraft(DEFAULTS)}>Load defaults</Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {dirty ? '● Unsaved changes' : current.updatedAt ? `Last saved ${formatBd(current.updatedAt)} by ${current.updatedBy}` : 'Using the default settings'}
        </p>
      </CardContent></Card>
      <Card><CardContent className="pt-6"><DevicePreview slides={slides.filter((s) => s.state === 'published')} settings={draft} /></CardContent></Card>
      {guard.dialog}
    </div>
  );
}

function Preview({ slides, settings }: { slides: Slide[]; settings: Settings }) {
  const [when, setWhen] = useState('');
  const [drafts, setDrafts] = useState(false);
  const at = when ? new Date(bdIso(when.slice(0, 10), when.slice(11, 16))).getTime() : Date.now();
  const list = slides.filter((s) => (drafts || s.status === 'active')
    && (!s.startAt || new Date(s.startAt).getTime() <= at) && (!s.endAt || new Date(s.endAt).getTime() > at));
  return (
    <Card><CardContent className="space-y-4 pt-6">
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Show the shop as it will be at (Bangladesh time)" htmlFor="previewAt" hint="Leave empty for right now.">
          <Input id="previewAt" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        </Field>
        <Toggle id="includeHidden" label="Include draft and inactive" checked={drafts} onChange={setDrafts} />
        <p className="text-sm text-muted-foreground">{list.length} slide{list.length === 1 ? '' : 's'}</p>
      </div>
      <DevicePreview slides={list} settings={settings} />
    </CardContent></Card>
  );
}

function History({ reload }: { reload: () => Promise<void> }) {
  const [rows, setRows] = useState<HistoryEntry[] | null>(null);
  const [restoring, setRestoring] = useState<HistoryEntry | null>(null);
  const load = useCallback(() => sliderApi.history().then(setRows).catch((e) => { toast.error(errorText(e)); setRows([]); }), []);
  useEffect(() => { load(); }, [load]);
  if (!rows) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  return (
    <Card><CardContent className="pt-6">
      {!rows.length ? <p className="py-10 text-center text-muted-foreground">No changes yet.</p> : (
        <ul className="divide-y">
          {rows.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="w-48 text-muted-foreground">{formatBd(h.createdAt)}</span>
              <span className="w-32 font-medium capitalize">{h.action.replace('status:', 'set ')}</span>
              <span className="flex-1">{h.label}</span>
              <span className="text-muted-foreground">{h.adminName}</span>
              {h.restorable && h.action !== 'create' && h.action !== 'duplicate'
                ? <Button size="sm" variant="outline" onClick={() => setRestoring(h)}>Restore previous</Button>
                : <span className="w-[118px]" />}
            </li>
          ))}
        </ul>
      )}
      <Confirm open={!!restoring} title="Restore the earlier version?" body={`“${restoring?.label}” goes back to how it was before this change. A deleted slide returns as a draft.`}
        action="Restore" onClose={() => setRestoring(null)}
        onConfirm={async () => {
          const h = restoring!; setRestoring(null);
          try { await sliderApi.restore(h.id); await reload(); await load(); toast.success('Restored.'); } catch (e) { toast.error(errorText(e)); }
        }} />
    </CardContent></Card>
  );
}

export default function TopSliderPage() {
  const [slides, setSlides] = useState<Slide[] | null>(null);
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [failed, setFailed] = useState('');

  const reload = useCallback(async () => {
    try {
      const [list, current] = await Promise.all([sliderApi.list(), sliderApi.settings()]);
      setSlides(list); setSettings(current); setFailed('');
    } catch (e) {
      setFailed(errorText(e, 'Could not load the slider.'));
    }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const tabs: [string, string][] = [['/top-slider', 'Slides'], ['/top-slider/new', 'Add new'], ['/top-slider/settings', 'Global settings'], ['/top-slider/preview', 'Preview'], ['/top-slider/history', 'History']];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Top Slider Management</h1>
        <p className="text-sm text-muted-foreground">Marketing · the large banner at the top of shopping.sholok.com</p>
      </div>
      <nav className="flex flex-wrap gap-1 border-b" aria-label="Top slider sections">
        {tabs.map(([to, label]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => `-mb-px border-b-2 px-4 py-2 text-sm font-medium ${isActive ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>{label}</NavLink>
        ))}
      </nav>
      {failed ? (
        <Card><CardContent className="space-y-3 py-14 text-center">
          <p className="text-destructive">{failed}</p>
          <Button variant="outline" onClick={reload}>Try again</Button>
        </CardContent></Card>
      ) : !slides || !settings ? (
        <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
      ) : (
        <Routes>
          <Route index element={<Overview slides={slides} settings={settings} reload={reload} />} />
          <Route path="new" element={<SlideEditor settings={settings.settings} total={slides.length} onSaved={reload} />} />
          <Route path="settings" element={<GlobalSettings current={settings} slides={slides} reload={reload} />} />
          <Route path="preview" element={<Preview slides={slides} settings={settings.settings} />} />
          <Route path="history" element={<History reload={reload} />} />
          <Route path=":id" element={<SlideEditor settings={settings.settings} total={slides.length} onSaved={reload} />} />
        </Routes>
      )}
    </div>
  );
}

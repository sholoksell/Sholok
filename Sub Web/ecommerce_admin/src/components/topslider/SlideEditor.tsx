import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatBd, bdIso } from '@/lib/bdTime';
import { blankSlide, errorText, optimizeImage, sliderApi, toLocalInput, type Cta, type ImageMeta, type Settings, type Slide, type Status } from './api';
import { Choice, ColorInput, Confirm, DevicePreview, Field, StateBadge, Toggle, useUnsavedGuard } from './shared';

const POSITIONS: [string, string][] = ['left top', 'center top', 'right top', 'left center', 'center', 'right center', 'left bottom', 'center bottom', 'right bottom']
  .map((v) => [v, v[0].toUpperCase() + v.slice(1)]);
const ICONS: [string, string][] = [['none', 'No icon'], ['arrow-right', 'Arrow'], ['shopping-bag', 'Shopping bag'], ['sparkles', 'Sparkles'], ['tag', 'Tag'], ['heart', 'Heart'], ['star', 'Star'], ['zap', 'Lightning'], ['gift', 'Gift']];

const describe = (m: ImageMeta | null) => (m ? `${m.width} × ${m.height}px · ${(m.size / 1024).toFixed(0)} KB` : '');

function ImageField({ id, label, hint, url, meta, error, onChange }:
  { id: string; label: string; hint: string; url: string; meta: ImageMeta | null; error?: string; onChange: (url: string, meta: ImageMeta | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function take(file?: File) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return void toast.error('Only JPG, PNG and WebP images are supported.');
    if (file.size > 15 * 1024 * 1024) return void toast.error('The image is too large (15 MB maximum before optimisation).');
    setBusy(true);
    try {
      const result = await sliderApi.upload(await optimizeImage(file));
      onChange(result.url, { width: result.width, height: result.height, size: result.size });
      toast.success(`${label} uploaded. Save the slide to use it.`);
    } catch (e) {
      toast.error(errorText(e, 'The image could not be uploaded.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
        className={`rounded-lg border-2 border-dashed p-3 ${over ? 'border-primary bg-primary/5' : 'border-input'}`}
      >
        {url && <img src={url} alt="" className="mb-2 max-h-40 w-full rounded object-contain" />}
        {url && meta && <p className="mb-2 text-center text-xs text-muted-foreground">{describe(meta)}</p>}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <UploadCloud className="mr-1.5 h-4 w-4" />}
            {busy ? 'Uploading…' : url ? 'Replace image' : 'Choose or drop image'}
          </Button>
          {url && <Button type="button" variant="ghost" size="sm" onClick={() => onChange('', null)}>Remove</Button>}
        </div>
        <input ref={input} id={id} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
          onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
    </Field>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <Card>
    <CardHeader className="pb-3"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
    <CardContent className="space-y-4">{children}</CardContent>
  </Card>
);

export default function SlideEditor({ settings, total, onSaved }: { settings: Settings; total: number; onSaved: () => Promise<void> }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Slide | null>(id ? null : blankSlide(total + 1));
  const [saved, setSaved] = useState<string>(() => (id ? '' : JSON.stringify(blankSlide(total + 1))));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = (s: Slide) => {
    const local = { ...s, startAt: toLocalInput(s.startAt) || null, endAt: toLocalInput(s.endAt) || null };
    setDraft(local);
    setSaved(JSON.stringify(local));
    setErrors({});
  };

  useEffect(() => {
    if (!id) { const b = blankSlide(total + 1); setDraft(b); setSaved(JSON.stringify(b)); setErrors({}); return; }
    setDraft(null);
    sliderApi.get(Number(id)).then(load).catch((e) => { toast.error(errorText(e, 'Slide not found.')); navigate('/top-slider'); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const dirty = !!draft && JSON.stringify(draft) !== saved;
  const guard = useUnsavedGuard(dirty, navigate);

  if (!draft) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  const set = <K extends keyof Slide>(key: K, value: Slide[K]) => setDraft((d) => (d ? { ...d, [key]: value } : d));
  const setButton = (i: 0 | 1, patch: Partial<Cta>) => setDraft((d) => {
    if (!d) return d;
    const buttons = [...d.buttons] as [Cta, Cta];
    buttons[i] = { ...buttons[i], ...patch };
    return { ...d, buttons };
  });
  const textInput = (key: keyof Slide, label: string, max: number, area = false) => (
    <Field label={label} htmlFor={key} error={errors[key]}>
      {area
        ? <Textarea id={key} rows={2} maxLength={max} value={String(draft[key] ?? '')} onChange={(e) => set(key, e.target.value as never)} />
        : <Input id={key} maxLength={max} value={String(draft[key] ?? '')} onChange={(e) => set(key, e.target.value as never)} />}
    </Field>
  );
  const numberInput = (key: keyof Slide, label: string, min: number, max: number) => (
    <Field label={label} htmlFor={key}>
      <Input id={key} type="number" min={min} max={max} value={Number(draft[key])} onChange={(e) => set(key, Number(e.target.value) as never)} />
    </Field>
  );

  async function save(mode: 'keep' | 'draft' | 'publish' | 'schedule') {
    const next: Slide = { ...draft! };
    const now = Date.now();
    const at = (v: string | null) => (v ? new Date(bdIso(v.slice(0, 10), v.slice(11, 16))).getTime() : null);
    if (mode === 'draft') next.status = 'draft';
    if (mode === 'publish') {
      next.status = 'active';
      if ((at(next.startAt) ?? 0) > now) next.startAt = null;
      if (next.endAt && at(next.endAt)! <= now) next.endAt = null;
    }
    if (mode === 'schedule') {
      if (!next.startAt || at(next.startAt)! <= now) {
        setErrors({ startAt: 'Choose a start date and time in the future to schedule.' });
        toast.error('Choose a future start time first.');
        document.getElementById('startAt')?.focus();
        return;
      }
      next.status = 'active';
    }
    setBusy(true);
    try {
      const result = id ? await sliderApi.update(Number(id), next, draft!.updatedAt) : await sliderApi.create(next);
      await onSaved();
      load(result);
      toast.success(result.state === 'published' ? 'Saved. The slide is live on the shop.'
        : result.state === 'scheduled' ? `Saved. Goes live ${formatBd(result.startAt)}.` : `Saved as ${result.state}.`);
      if (!id) navigate(`/top-slider/${result.id}`, { replace: true });
    } catch (e) {
      const data = (e as { response?: { data?: { errors?: Record<string, string> } } }).response?.data;
      setErrors(data?.errors || {});
      toast.error(errorText(e, 'The slide could not be saved.'));
      const first = Object.keys(data?.errors || {})[0];
      if (first) document.getElementById(first === 'desktopImage' ? 'desktop-image' : first)?.scrollIntoView({ block: 'center' });
    } finally {
      setBusy(false);
    }
  }

  async function duplicate() {
    setBusy(true);
    try {
      const copy = await sliderApi.duplicate(Number(id));
      await onSaved();
      toast.success('Copy created as a draft.');
      navigate(`/top-slider/${copy.id}`);
    } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); }
  }

  async function remove() {
    setConfirmDelete(false);
    try {
      await sliderApi.remove(Number(id));
      await onSaved();
      toast.success('Slide deleted. You can restore it from History.');
      navigate('/top-slider');
    } catch (e) { toast.error(errorText(e)); }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button type="button" variant="ghost" size="sm" className="-ml-2" onClick={() => guard.ask('/top-slider')}><ArrowLeft className="mr-1.5 h-4 w-4" />All slides</Button>
          <h2 className="text-xl font-semibold">{id ? 'Edit slide' : 'Add new slide'} {draft.state && <StateBadge state={draft.state} />}</h2>
          {draft.updatedAt && <p className="text-xs text-muted-foreground">Last saved {formatBd(draft.updatedAt)}{draft.updatedBy ? ` by ${draft.updatedBy}` : ''}</p>}
        </div>
        <p className="text-sm font-medium" role="status">{busy ? 'Saving…' : dirty ? '● Unsaved changes' : id ? '✓ All changes saved' : ''}</p>
      </div>

      <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4 2xl:order-1">
          <Section title="Content">
            <Field label="Slide name (only admins see it, must be unique)" htmlFor="name" error={errors.name}>
              <Input id="name" maxLength={150} value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Eid Campaign" />
            </Field>
            <div className="grid gap-4 md:grid-cols-2">
              {textInput('tagline', 'Promotional badge (English)', 60)}
              {textInput('taglineBn', 'Promotional badge (বাংলা)', 90)}
              {textInput('heading', 'Main heading (English)', 120)}
              {textInput('headingBn', 'Main heading (বাংলা)', 160)}
              {textInput('subheading', 'Subtitle (English)', 220, true)}
              {textInput('subheadingBn', 'Subtitle (বাংলা)', 300, true)}
              {textInput('description', 'Description (English)', 300, true)}
              {textInput('descriptionBn', 'Description (বাংলা)', 400, true)}
            </div>
            <p className="text-xs text-muted-foreground">Empty বাংলা fields show the English text. Subtitle shows on tablet and desktop, description on desktop.</p>
          </Section>

          <Section title="Images">
            <div className="grid gap-4 md:grid-cols-2">
              <div id="desktop-image">
                <ImageField id="desktopImage" label="Desktop image" hint="Recommended 1920 × 1075px (the desktop box is 1072 × 600)." url={draft.desktopImage} meta={draft.desktopImageMeta} error={errors.desktopImage}
                  onChange={(url, meta) => setDraft((d) => d && { ...d, desktopImage: url, desktopImageMeta: meta })} />
              </div>
              <ImageField id="mobileImage" label="Mobile image (optional)" hint="Recommended 750 × 560px. Without it the desktop image is used." url={draft.mobileImage} meta={draft.mobileImageMeta} error={errors.mobileImage}
                onChange={(url, meta) => setDraft((d) => d && { ...d, mobileImage: url, mobileImageMeta: meta })} />
            </div>
            {textInput('altText', 'Image description for screen readers', 200)}
            <div className="grid gap-4 md:grid-cols-3">
              <Choice id="focalPoint" label="Image position" value={draft.focalPoint} options={POSITIONS} onChange={(v) => set('focalPoint', v)} />
              <Choice id="imageFit" label="Image fit" value={draft.imageFit} options={[['cover', 'Cover (fill the box)'], ['contain', 'Contain (whole image)']]} onChange={(v) => set('imageFit', v as Slide['imageFit'])} />
              <ColorInput id="backgroundColor" label="Background color" value={draft.backgroundColor} onChange={(v) => set('backgroundColor', v)} />
            </div>
            <Toggle id="overlayEnabled" label="Color overlay over the image" checked={draft.overlayEnabled} onChange={(v) => set('overlayEnabled', v)} />
            {draft.overlayEnabled && (
              <div className="grid gap-4 md:grid-cols-2">
                <ColorInput id="overlayColor" label="Overlay color" value={draft.overlayColor} onChange={(v) => set('overlayColor', v)} />
                <Field label={`Overlay opacity: ${draft.overlayOpacity}%`} htmlFor="overlayOpacity">
                  <input id="overlayOpacity" type="range" min={0} max={100} value={draft.overlayOpacity} onChange={(e) => set('overlayOpacity', Number(e.target.value))} className="w-full" />
                </Field>
              </div>
            )}
          </Section>

          <Section title="Text layout">
            <div className="grid gap-4 md:grid-cols-2">
              <Choice id="textAlign" label="Horizontal alignment" value={draft.textAlign} options={[['left', 'Left'], ['center', 'Center'], ['right', 'Right']]} onChange={(v) => set('textAlign', v as Slide['textAlign'])} />
              <Choice id="verticalAlign" label="Vertical position" value={draft.verticalAlign} options={[['top', 'Top'], ['center', 'Center'], ['bottom', 'Bottom']]} onChange={(v) => set('verticalAlign', v as Slide['verticalAlign'])} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <ColorInput id="headingColor" label="Heading color" value={draft.headingColor} onChange={(v) => set('headingColor', v)} />
              <ColorInput id="taglineColor" label="Badge color" value={draft.taglineColor} onChange={(v) => set('taglineColor', v)} />
              <ColorInput id="subheadingColor" label="Subtitle color" value={draft.subheadingColor} onChange={(v) => set('subheadingColor', v)} />
              {numberInput('headingFontSize', 'Heading size (px)', 24, 88)}
              {numberInput('subheadingFontSize', 'Subtitle size (px)', 12, 32)}
              {numberInput('textMaxWidth', 'Text width (px)', 280, 900)}
            </div>
          </Section>

          {([0, 1] as const).map((i) => {
            const b = draft.buttons[i];
            const p = `button${i + 1}`;
            return (
              <Section key={i} title={`Button ${i + 1}`}>
                <Toggle id={`${p}Enabled`} label={`Show button ${i + 1}`} checked={b.enabled} onChange={(v) => setButton(i, { enabled: v })} />
                {b.enabled && (
                  <>
                    <div className="grid gap-4 md:grid-cols-2">
                      <Field label="Text (English)" htmlFor={`${p}Text`} error={errors[`${p}Text`]}><Input id={`${p}Text`} maxLength={40} value={b.text} onChange={(e) => setButton(i, { text: e.target.value })} /></Field>
                      <Field label="Text (বাংলা)" htmlFor={`${p}TextBn`}><Input id={`${p}TextBn`} maxLength={60} value={b.textBn} onChange={(e) => setButton(i, { textBn: e.target.value })} /></Field>
                    </div>
                    <Field label="Destination URL" htmlFor={`${p}Link`} error={errors[`${p}Link`]} hint="A shop page such as /category/baby-care, or a full https:// address">
                      <Input id={`${p}Link`} value={b.link} onChange={(e) => setButton(i, { link: e.target.value })} />
                    </Field>
                    <div className="grid gap-4 md:grid-cols-4">
                      <Choice id={`${p}Target`} label="Opens in" value={b.target} options={[['same', 'Same tab'], ['new', 'New tab']]} onChange={(v) => setButton(i, { target: v as Cta['target'] })} />
                      <Choice id={`${p}Style`} label="Style" value={b.style} options={[['primary', 'Filled'], ['secondary', 'Filled (secondary)'], ['outline', 'Outline']]} onChange={(v) => setButton(i, { style: v as Cta['style'] })} />
                      <Choice id={`${p}Icon`} label="Icon" value={b.icon} options={ICONS} onChange={(v) => setButton(i, { icon: v })} />
                      <Choice id={`${p}IconPos`} label="Icon side" value={b.iconPosition} options={[['left', 'Left'], ['right', 'Right']]} onChange={(v) => setButton(i, { iconPosition: v as Cta['iconPosition'] })} />
                    </div>
                    <div className="grid gap-4 md:grid-cols-4">
                      <ColorInput id={`${p}Bg`} label="Background" value={b.backgroundColor} onChange={(v) => setButton(i, { backgroundColor: v })} />
                      <ColorInput id={`${p}Fg`} label="Text" value={b.textColor} onChange={(v) => setButton(i, { textColor: v })} />
                      <ColorInput id={`${p}HoverBg`} label="Hover background" value={b.hoverBackgroundColor} onChange={(v) => setButton(i, { hoverBackgroundColor: v })} />
                      <ColorInput id={`${p}HoverFg`} label="Hover text" value={b.hoverTextColor} onChange={(v) => setButton(i, { hoverTextColor: v })} />
                    </div>
                  </>
                )}
              </Section>
            );
          })}

          <Section title="Animation">
            <div className="grid gap-4 md:grid-cols-3">
              <Choice id="transition" label="Slide transition" value={draft.transition} options={[['fade', 'Fade'], ['slide', 'Slide']]} onChange={(v) => set('transition', v as Slide['transition'])} />
              <Choice id="textAnimation" label="Text animation" value={draft.textAnimation} options={[['fade-in', 'Fade in'], ['slide-up', 'Slide up'], ['slide-left', 'Slide left'], ['none', 'None']]} onChange={(v) => set('textAnimation', v as Slide['textAnimation'])} />
              <Choice id="buttonAnimation" label="Button animation" value={draft.buttonAnimation} options={[['fade-in', 'Fade in'], ['slide-up', 'Slide up'], ['none', 'None']]} onChange={(v) => set('buttonAnimation', v as Slide['buttonAnimation'])} />
              {numberInput('animationDuration', 'Duration (ms)', 0, 2000)}
              {numberInput('animationDelay', 'Delay (ms)', 0, 2000)}
            </div>
          </Section>

          <Section title="Publishing">
            <div className="grid gap-4 md:grid-cols-2">
              <Choice id="status" label="Status" value={draft.status} options={[['draft', 'Draft (hidden)'], ['active', 'Active'], ['inactive', 'Inactive (hidden)']]} onChange={(v) => set('status', v as Status)} />
              {numberInput('position', 'Display position (1 = first)', 1, total + (id ? 0 : 1))}
              <Field label="Start (Bangladesh time, optional)" htmlFor="startAt" error={errors.startAt}>
                <Input id="startAt" type="datetime-local" value={draft.startAt ?? ''} onChange={(e) => set('startAt', e.target.value || null)} />
              </Field>
              <Field label="Expiry (Bangladesh time, optional)" htmlFor="endAt" error={errors.endAt}>
                <Input id="endAt" type="datetime-local" value={draft.endAt ?? ''} onChange={(e) => set('endAt', e.target.value || null)} />
              </Field>
            </div>
          </Section>
        </div>

        <div className="min-w-0 space-y-3 2xl:sticky 2xl:top-4 2xl:order-2">
          <Card><CardContent className="pt-4">
            <p className="mb-2 text-sm font-semibold">Live preview (before publishing)</p>
            <DevicePreview slides={[draft]} settings={{ ...settings, autoplay: false }} />
          </CardContent></Card>
          <Card><CardContent className="flex flex-wrap gap-2 pt-4">
            <Button type="button" disabled={busy} onClick={() => save('publish')}>Publish now</Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => save('draft')}>Save as draft</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => save('schedule')}>Schedule</Button>
            <Button type="button" variant="outline" disabled={busy || !dirty} onClick={() => save('keep')}>Save changes</Button>
            <Button type="button" variant="ghost" disabled={!dirty} onClick={() => setDraft(JSON.parse(saved))}>Reset</Button>
            {id && <Button type="button" variant="ghost" disabled={busy || dirty} title={dirty ? 'Save first' : undefined} onClick={duplicate}>Duplicate</Button>}
            {id && <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>Delete</Button>}
          </CardContent></Card>
        </div>
      </div>

      <Confirm open={confirmDelete} title={`Delete “${draft.name}”?`} body="The slide leaves the shop at once. Its images are kept and you can restore it from History."
        action="Delete slide" onClose={() => setConfirmDelete(false)} onConfirm={remove} />
      {guard.dialog}
    </div>
  );
}

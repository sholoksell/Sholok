import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import TopSlider from './TopSlider';
import type { Device, Settings, Slide, State } from './api';

// The slider's real size on the shop homepage at each breakpoint.
const SIZES: Record<Device, { width: number; height: number }> = {
  desktop: { width: 1072, height: 600 },
  tablet: { width: 640, height: 280 },
  mobile: { width: 373, height: 280 },
};

export function DevicePreview({ slides, settings, language = 'en', initial = 'desktop' }:
  { slides: Slide[]; settings: Settings; language?: string; initial?: Device }) {
  const [device, setDevice] = useState<Device>(initial);
  const [lang, setLang] = useState(language);
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return undefined;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const size = SIZES[device];
  const scale = Math.min(1, (width || size.width) / size.width);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1">
        {([['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone]] as const).map(([value, Icon]) => (
          <Button key={value} type="button" size="sm" variant={device === value ? 'secondary' : 'ghost'} aria-pressed={device === value} onClick={() => setDevice(value)}>
            <Icon className="mr-1.5 h-4 w-4" /><span className="capitalize">{value}</span>
          </Button>
        ))}
        <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')}>
          {lang === 'bn' ? 'বাংলা' : 'English'}
        </Button>
      </div>
      <div ref={box} className="w-full overflow-hidden">
        <div className="mx-auto" style={{ width: size.width * scale, height: size.height * scale }}>
          <div style={{ width: size.width, height: size.height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            {slides.length ? (
              <TopSlider key={device} slides={slides} language={lang} forceMobile={device === 'mobile'} onNavigate={false}
                settings={{ ...settings, showArrows: settings.showArrows && device !== 'mobile' }}
                className="h-full w-full rounded-xl" />
            ) : (
              <div className="grid h-full place-items-center rounded-xl bg-muted text-muted-foreground">Nothing to show</div>
            )}
          </div>
        </div>
      </div>
      <p className="text-center text-xs text-muted-foreground">
        {size.width} × {size.height}px, the size on the shop at {device} width
      </p>
    </div>
  );
}

const STATE_STYLE: Record<State, string> = {
  published: 'bg-emerald-100 text-emerald-800', scheduled: 'bg-blue-100 text-blue-800',
  draft: 'bg-amber-100 text-amber-800', inactive: 'bg-gray-200 text-gray-700', expired: 'bg-red-100 text-red-800',
};

export const StateBadge = ({ state }: { state: State }) => (
  <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATE_STYLE[state]}`}>{state}</span>
);

export function Field({ label, htmlFor, error, hint, children }:
  { label: string; htmlFor: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? <p className="text-xs font-medium text-destructive" role="alert">{error}</p>
        : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export const Choice = ({ id, label, value, options, onChange, disabled }:
  { id: string; label: string; value: string; options: [string, string][]; onChange: (v: string) => void; disabled?: boolean }) => (
  <Field label={label} htmlFor={id}>
    <select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-50">
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  </Field>
);

export const ColorInput = ({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) => (
  <Field label={label} htmlFor={id}>
    <div className="flex items-center gap-2 rounded-md border border-input px-2 py-1">
      <input id={id} type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-8 w-10 cursor-pointer border-0 bg-transparent" />
      <span className="font-mono text-xs">{value}</span>
    </div>
  </Field>
);

export const Toggle = ({ id, label, hint, checked, onChange }:
  { id: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <div className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
    <div>
      <Label htmlFor={id} className="cursor-pointer">{label}</Label>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
    <Switch id={id} checked={checked} onCheckedChange={onChange} />
  </div>
);

export function Confirm({ open, title, body, action, onConfirm, onClose }:
  { open: boolean; title: string; body: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{body}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Warns before unsaved edits are lost: tab close/refresh, and clicks on any in-app link.
 * (The app uses BrowserRouter, which has no route blocker.)
 */
export function useUnsavedGuard(dirty: boolean, go: (to: string) => void) {
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => {
    if (!dirty) return undefined;
    const unload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    const click = (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest?.('a[href^="/"]');
      if (!link || link.getAttribute('target') === '_blank' || link.closest('.ts-root')) return;
      e.preventDefault();
      e.stopPropagation();
      setPending(link.getAttribute('href'));
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', click, true); };
  }, [dirty]);
  const dialog = (
    <Confirm open={pending !== null} title="Discard unsaved changes?" body="Your edits on this page have not been saved."
      action="Discard changes" onClose={() => setPending(null)} onConfirm={() => { const to = pending!; setPending(null); go(to); }} />
  );
  return { dialog, ask: (to: string) => (dirty ? setPending(to) : go(to)) };
}

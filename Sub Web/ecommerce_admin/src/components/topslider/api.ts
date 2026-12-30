import api from '@/lib/axios';
import { bdInputs } from '@/lib/bdTime';

export type Status = 'draft' | 'active' | 'inactive';
export type State = 'draft' | 'inactive' | 'scheduled' | 'expired' | 'published';
export type Device = 'desktop' | 'tablet' | 'mobile';

export interface Cta {
  enabled: boolean; text: string; textBn: string; link: string;
  icon: string; iconPosition: 'left' | 'right'; style: 'primary' | 'secondary' | 'outline';
  backgroundColor: string; textColor: string; hoverBackgroundColor: string; hoverTextColor: string;
  target: 'same' | 'new';
}

export interface ImageMeta { width: number; height: number; size: number }

export interface Slide {
  id?: number; name: string; status: Status; state?: State; position: number;
  startAt: string | null; endAt: string | null;
  tagline: string; taglineBn: string; heading: string; headingBn: string;
  subheading: string; subheadingBn: string; description: string; descriptionBn: string;
  desktopImage: string; mobileImage: string;
  desktopImageMeta: ImageMeta | null; mobileImageMeta: ImageMeta | null;
  altText: string; focalPoint: string; imageFit: 'cover' | 'contain'; backgroundColor: string;
  overlayEnabled: boolean; overlayColor: string; overlayOpacity: number;
  textAlign: 'left' | 'center' | 'right'; verticalAlign: 'top' | 'center' | 'bottom';
  headingColor: string; taglineColor: string; subheadingColor: string;
  headingFontSize: number; subheadingFontSize: number; textMaxWidth: number;
  buttons: [Cta, Cta];
  transition: 'fade' | 'slide';
  textAnimation: 'fade-in' | 'slide-up' | 'slide-left' | 'none';
  buttonAnimation: 'fade-in' | 'slide-up' | 'none';
  animationDuration: number; animationDelay: number;
  createdAt?: string; updatedAt?: string; updatedBy?: string;
}

export interface Settings {
  enabled: boolean; autoplay: boolean; autoplayInterval: number; transitionSpeed: number;
  transition: 'per-slide' | 'fade' | 'slide';
  showArrows: boolean; showDots: boolean; pauseOnHover: boolean; pauseOnTouch: boolean; infiniteLoop: boolean;
}

export interface SettingsResponse { settings: Settings; updatedAt: string | null; updatedBy: string }
export interface HistoryEntry { id: number; action: string; slideId: number | null; label: string; adminName: string; createdAt: string; restorable: boolean }

const cta = (primary: boolean): Cta => ({
  enabled: primary, text: primary ? 'Shop Now' : 'Explore More', textBn: '', link: primary ? '/categories' : '',
  icon: primary ? 'arrow-right' : 'none', iconPosition: 'right', style: primary ? 'primary' : 'outline',
  backgroundColor: '#5D0096', textColor: primary ? '#FFFFFF' : '#5D0096',
  hoverBackgroundColor: '#45006F', hoverTextColor: '#FFFFFF', target: 'same',
});

export const blankSlide = (position: number): Slide => ({
  name: '', status: 'draft', position, startAt: null, endAt: null,
  tagline: '', taglineBn: '', heading: '', headingBn: '', subheading: '', subheadingBn: '', description: '', descriptionBn: '',
  desktopImage: '', mobileImage: '', desktopImageMeta: null, mobileImageMeta: null,
  altText: '', focalPoint: 'right center', imageFit: 'cover', backgroundColor: '#F3E8FF',
  overlayEnabled: true, overlayColor: '#FFFFFF', overlayOpacity: 18,
  textAlign: 'left', verticalAlign: 'center', headingColor: '#3B0764', taglineColor: '#D31710', subheadingColor: '#4B5563',
  headingFontSize: 52, subheadingFontSize: 18, textMaxWidth: 560,
  buttons: [cta(true), cta(false)],
  transition: 'fade', textAnimation: 'slide-up', buttonAnimation: 'fade-in', animationDuration: 600, animationDelay: 100,
});

/** Stored instant -> value for <input type="datetime-local"> in Bangladesh time. */
export const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  if (!/(Z|[+-]\d\d:\d\d)$/.test(iso)) return iso; // already a local value
  const { date, time } = bdInputs(iso);
  return `${date}T${time}`;
};

export const errorText = (e: unknown, fallback = 'Something went wrong.') =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

export const sliderApi = {
  list: () => api.get<{ slides: Slide[] }>('/top-slider/slides').then((r) => r.data.slides),
  get: (id: number) => api.get<Slide>(`/top-slider/slides/${id}`).then((r) => r.data),
  create: (s: Slide) => api.post<Slide>('/top-slider/slides', s).then((r) => r.data),
  update: (id: number, s: Slide, baseUpdatedAt?: string) => api.put<Slide>(`/top-slider/slides/${id}`, { ...s, baseUpdatedAt }).then((r) => r.data),
  remove: (id: number) => api.delete(`/top-slider/slides/${id}`),
  duplicate: (id: number) => api.post<Slide>(`/top-slider/slides/${id}/duplicate`).then((r) => r.data),
  status: (id: number, status: Status, publishNow = false) => api.patch<Slide>(`/top-slider/slides/${id}/status`, { status, publishNow }).then((r) => r.data),
  reorder: (ids: number[]) => api.put<{ slides: Slide[] }>('/top-slider/reorder', { ids }).then((r) => r.data.slides),
  settings: () => api.get<SettingsResponse>('/top-slider/settings').then((r) => r.data),
  saveSettings: (s: Settings) => api.put<SettingsResponse>('/top-slider/settings', s).then((r) => r.data),
  history: () => api.get<{ history: HistoryEntry[] }>('/top-slider/history').then((r) => r.data.history),
  restore: (id: number) => api.post(`/top-slider/history/${id}/restore`),
  upload: (file: File) => {
    const form = new FormData();
    form.append('image', file);
    return api.post<{ url: string } & ImageMeta>('/top-slider/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data);
  },
};

/** Shrinks oversized artwork in the browser before upload; returns the original if that is not smaller. */
export async function optimizeImage(file: File, maxWidth = 1920): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  if (scale === 1 && file.size <= 600 * 1024) return file;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/webp', 0.86));
  if (!blob || blob.type !== 'image/webp' || (scale === 1 && blob.size >= file.size)) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
}

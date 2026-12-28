// All sale times are Bangladesh time (Asia/Dhaka, UTC+06:00, no daylight saving).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');
const shift = (value: string | number | Date) => new Date(new Date(value).getTime() + 6 * 3600000);

/** DD MMM YYYY, hh:mm AM/PM */
export function formatBd(value: string | number | Date | null | undefined): string {
  if (!value) return '—';
  const d = shift(value);
  const h = d.getUTCHours();
  return `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(h % 12 || 12)}:${pad(d.getUTCMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Values for <input type="date"> and <input type="time">. */
export function bdInputs(value: string) {
  const iso = shift(value).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export const bdIso = (date: string, time: string) => `${date}T${time}:00+06:00`;

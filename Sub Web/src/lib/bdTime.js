// All sale times are Bangladesh time (Asia/Dhaka, UTC+06:00, no daylight saving).
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n) => String(n).padStart(2, '0');
const shift = (value) => new Date(new Date(value).getTime() + 6 * 3600000);

/** DD MMM YYYY, hh:mm AM/PM */
export function formatBd(value) {
  if (!value) return '';
  const d = shift(value);
  const h = d.getUTCHours();
  return `${pad(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(h % 12 || 12)}:${pad(d.getUTCMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** 104950 paise -> "₹1,049.50". With { whole: true } -> "₹1,050". */
export function formatINR(paise, { whole = false } = {}) {
  if (!Number.isFinite(paise)) return '';
  const rupees = paise / 100;
  return (whole ? inrWhole : inr).format(rupees);
}

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function unitLabel(count, unit) {
  return `${count} ${unit}s`;
}

/**
 * "just now", "5 minutes ago", "in 1 hour", "2 days ago"; 7+ days -> "12 Dec".
 * `now` is injected (a Date or epoch ms) so the UI and tests share one clock.
 */
export function formatRelative(date, now) {
  const then = date instanceof Date ? date.getTime() : Number(date);
  const ref = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(then) || !Number.isFinite(ref)) return '';
  const diff = ref - then;
  const abs = Math.abs(diff);
  if (abs < 45 * 1000) return 'just now';
  if (abs >= 7 * DAY) return shortDate.format(new Date(then));

  let label;
  if (abs < HOUR) label = unitLabel(Math.max(1, Math.round(abs / MINUTE)), 'minute');
  else if (abs < DAY) label = unitLabel(Math.floor(abs / HOUR), 'hour');
  else label = unitLabel(Math.floor(abs / DAY), 'day');

  return diff >= 0 ? `${label} ago` : `in ${label}`;
}

/** "25-30 min" label for delivery estimates given in minutes. */
export function formatEta(minMinutes, maxMinutes) {
  if (maxMinutes == null || maxMinutes === minMinutes) return `${minMinutes} min`;
  return `${minMinutes}-${maxMinutes} min`;
}

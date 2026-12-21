// Time in Europe/London, random tokens, hashing and form helpers.

const TZ = 'Europe/London';

const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

function londonParts(ms: number) {
  const p = Object.fromEntries(partsFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, s: +p.second };
}

/** Milliseconds London is ahead of UTC at a moment (0 or 1 hour). */
function londonOffset(ms: number): number {
  const p = londonParts(ms);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(ms / 1000) * 1000;
}

/** Midnight on the 1st of this month, London time. Care minutes reset then. */
export function monthStart(now = Date.now()): number {
  const p = londonParts(now);
  const guess = Date.UTC(p.y, p.m - 1, 1);
  return guess - londonOffset(guess);
}

/** Midnight London time on a "2026-12-21" day. Null if it isn't a real date. */
export function fromIsoDay(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  if (Number.isNaN(guess)) return null;
  return guess - londonOffset(guess);
}

/** "2026-12-21" in London, for date inputs. */
export function isoDay(ms: number): string {
  const p = londonParts(ms);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

/** Midnight London time today (or on the day of `ms`). */
export const dayStart = (ms = Date.now()) => fromIsoDay(isoDay(ms))!;

/** Midnight London time, `n` days after the day of `ms`. */
export function addDays(ms: number, n: number): number {
  const p = londonParts(ms);
  return fromIsoDay(isoDay(Date.UTC(p.y, p.m - 1, p.d + n, 12)))!;
}

/** Whole days from today to `ms` (negative if it's past). */
export const daysFromToday = (ms: number) => Math.round((dayStart(ms) - dayStart()) / 86_400_000);

export const monthName = (now = Date.now()) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, month: 'long' }).format(new Date(now));

/** "15 Dec 2026, 14:05" */
export const when = (ms: number) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(ms));

/** "15 Dec 2026" */
export const dayYear = (ms: number) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(ms));

/** "15 Dec" */
export const day = (ms: number) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' }).format(new Date(ms));

export function randomToken(bytes = 32): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 320;

export function field(form: FormData, name: string, max: number): string {
  const v = form.get(name);
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

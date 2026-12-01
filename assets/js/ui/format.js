/**
 * Dates and counts as the site shows them.
 *
 * Times are Bangladesh time (Asia/Dhaka, UTC+6 all year) whatever the
 * visitor's own clock says, and the zone is written next to them: the site is
 * about Bangladesh, and events such as shutdowns are reported in local time.
 * Counts use en-US separators (1,371) whatever the browser's language, so a
 * German or Bengali browser doesn't show 1.371 or Bengali digits.
 */

export const TIME_ZONE = 'Asia/Dhaka';
export const ZONE_LABEL = 'Dhaka time';

function partsOf(ts, month) {
  const d = ts instanceof Date ? ts : new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE, hourCycle: 'h23',
    day: 'numeric', month, year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).formatToParts(d);
  return Object.fromEntries(parts.map(p => [p.type, p.value]));
}

/**
 * "1 Dec 2026, 09:20" in Dhaka time. Options: `year: false` drops the year
 * ("1 Dec, 09:20"), `zone: true` adds " Dhaka time", `long: true` spells the
 * month out (for screen readers). Invalid input comes back unchanged.
 */
export function formatDate(ts, { year = true, zone = false, long = false } = {}) {
  const p = partsOf(ts, long ? 'long' : 'short');
  if (!p) return String(ts);
  const date = year ? `${p.day} ${p.month} ${p.year}` : `${p.day} ${p.month}`;
  return `${date}, ${p.hour}:${p.minute}${zone ? ` ${ZONE_LABEL}` : ''}`;
}

/** A count with thousands separators: 1371 -> "1,371". */
export const formatCount = (n) => Number(n || 0).toLocaleString('en-US');

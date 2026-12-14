/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Format a Date or ISO timestamp into a local calendar YYYY-MM-DD string
 * so date-to-date sales filters match the store's local timezone (e.g. IST).
 */
export function toLocalDateKey(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) {
    return typeof input === 'string' ? input.slice(0, 10) : '';
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getTodayLocalDateKey(): string {
  return toLocalDateKey(new Date());
}

export function getDaysAgoLocalDateKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return toLocalDateKey(d);
}

/**
 * Inclusive local date-to-date check (fromDate <= itemDate <= toDate).
 * If either bound is empty, that side is unbounded.
 */
export function isWithinDateRange(
  isoDate: string,
  fromDate: string,
  toDate: string
): boolean {
  const key = toLocalDateKey(isoDate);
  if (!key) return false;
  if (fromDate && key < fromDate) return false;
  if (toDate && key > toDate) return false;
  return true;
}

/**
 * Format YYYY-MM-DD into readable short label (e.g. "14 Dec 2026").
 */
export function formatShortDateLabel(dateKey: string): string {
  if (!dateKey) return '';
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

/**
 * Convert an ISO timestamp to an HTML datetime-local value (YYYY-MM-DDTHH:mm)
 * in the user's local timezone.
 */
export function toDateTimeLocalValue(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

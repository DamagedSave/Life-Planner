// dates.js — local-date helpers. All dates are "YYYY-MM-DD" strings in the phone's local time.
// Kept free of the DOM so the data module and tests can use it too.

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Today (or a given Date) as "YYYY-MM-DD" in local time.
export function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Moves a date key by a number of days (can be negative).
export function shiftDateKey(key, days) {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d + days));
}

// Weekday of a date key: 0 = Sunday … 6 = Saturday (same as Date#getDay).
export function weekdayOfKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

// Short local date label, e.g. "Sun 27 Dec".
export function todayLabel(date = new Date()) {
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

// Day + short month for a date key, e.g. "29 Nov". Returns "" when invalid.
export function shortDateLabel(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key ?? ''));
  if (!match) return '';
  const month = MONTHS[Number(match[2]) - 1];
  const day = Number(match[3]);
  if (!month || day < 1 || day > 31) return '';
  return `${day} ${month}`;
}

// Weekday + day + month for a date key, e.g. "Tue 29 Dec". Returns "" when invalid.
export function dayLabel(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key ?? ''));
  if (!match) return '';
  const month = MONTHS[Number(match[2]) - 1];
  const day = Number(match[3]);
  if (!month || day < 1 || day > 31) return '';
  return `${WEEKDAYS[weekdayOfKey(key)]} ${day} ${month}`;
}

// Turns a stored date "2027-06-30" into "30 Jun 2027". Returns "" when invalid.
export function formatDateKey(key) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key ?? ''));
  if (!match) return '';
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return '';
  return `${Number(match[3])} ${month} ${match[1]}`;
}

// Label for a task due date: "Today", "Tomorrow", "Overdue · 25 Dec 2026", or "30 Jun 2027".
export function dueLabel(key, today = dateKey()) {
  if (!key) return '';
  if (key === today) return 'Today';
  if (key === shiftDateKey(today, 1)) return 'Tomorrow';
  if (key < today) return `Overdue · ${formatDateKey(key)}`;
  return formatDateKey(key);
}

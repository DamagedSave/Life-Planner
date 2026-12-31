// ui.js — shared parts used by every screen: icons, helpers, dialogs,
// and the appearance (title + highlight colour) helpers.

import { ACCENTS } from './store.js';

const svg = (inner) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ` +
  `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

export const icons = {
  dashboard: svg(
    '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/>' +
    '<rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'
  ),
  tasks: svg(
    '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>'
  ),
  habits: svg(
    '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/>' +
    '<path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>'
  ),
  notes: svg(
    '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>' +
    '<path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>'
  ),
  food: svg(
    '<path d="M5 3v6a2 2 0 0 0 4 0V3"/><path d="M7 11v10"/>' +
    '<path d="M18 21V3a5 5 0 0 0-4 5v5h4"/>'
  ),
  settings: svg(
    '<circle cx="12" cy="12" r="3"/>' +
    '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'
  ),
  back: svg('<path d="m15 18-6-6 6-6"/>'),
  forward: svg('<path d="m9 18 6-6-6-6"/>'),
  plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  edit: svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
  trash: svg(
    '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/>' +
    '<path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>'
  ),
  check: svg('<path d="m5 12 5 5L20 7"/>'),
  close: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  target: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  chevron: svg('<path d="m6 9 6 6 6-6"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4"/><path d="M16 3v4"/><path d="M3 10h18"/>'),
  trend: svg('<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>'),
  download: svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  upload: svg('<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/>'),
  copy: svg('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  star: svg('<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/>'),
};

// Emoji choices for life areas (no icon library needed).
export const AREA_EMOJIS = [
  '💪', '❤️', '💼', '💰', '✈️', '🌱',
  '🎯', '📚', '🏠', '🧘', '🎨', '🎵',
  '🍎', '😴', '🧠', '👥', '⚽', '✨',
];

// Makes text safe to put inside HTML.
export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// Date helpers live in dates.js so data logic can use them without the UI.
// Re-exported here for screens that already import from ui.js.
export { todayLabel, formatDateKey } from './dates.js';

/* ---------- Date field: three styled selects so every phone looks the same ---------- */

const DATE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateWrap(root, id) {
  return root.querySelector(`[data-date-field="${id}"]`);
}

// Keep the day list right for the chosen month and year (28, 29, 30 or 31 days).
function rebuildDateDays(wrap) {
  const daySel = wrap.querySelector('[data-date-part="day"]');
  const month = Number(wrap.querySelector('[data-date-part="month"]').value);
  const year = Number(wrap.querySelector('[data-date-part="year"]').value);
  const current = daySel.value;
  const max = month && year ? new Date(year, month, 0).getDate() : 31;
  const keep = current && Number(current) > max ? String(max).padStart(2, '0') : current;
  let html = '<option value="">Day</option>';
  for (let i = 1; i <= max; i += 1) {
    const n = String(i).padStart(2, '0');
    html += `<option value="${n}"${n === keep ? ' selected' : ''}>${i}</option>`;
  }
  daySel.innerHTML = html;
}

export function dateField(id, value = '') {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  const [year, month, day] = match ? [match[1], match[2], match[3]] : ['', '', ''];
  const thisYear = new Date().getFullYear();
  const years = [];
  for (let y = thisYear - 2; y <= thisYear + 10; y += 1) years.push(y);
  if (year && !years.includes(Number(year))) years.push(Number(year));
  years.sort((a, b) => a - b);

  let days = '<option value="">Day</option>';
  for (let i = 1; i <= 31; i += 1) {
    const n = String(i).padStart(2, '0');
    days += `<option value="${n}"${n === day ? ' selected' : ''}>${i}</option>`;
  }
  let months = '<option value="">Month</option>';
  DATE_MONTHS.forEach((name, index) => {
    const num = String(index + 1).padStart(2, '0');
    months += `<option value="${num}"${num === month ? ' selected' : ''}>${name}</option>`;
  });
  let yearOptions = '<option value="">Year</option>';
  years.forEach((y) => {
    yearOptions += `<option value="${y}"${String(y) === year ? ' selected' : ''}>${y}</option>`;
  });

  return `
    <div class="date-field" data-date-field="${esc(id)}" role="group" aria-label="Date">
      <select class="input date-part" data-date-part="day" aria-label="Day">${days}</select>
      <select class="input date-part" data-date-part="month" aria-label="Month">${months}</select>
      <select class="input date-part" data-date-part="year" aria-label="Year">${yearOptions}</select>
    </div>`;
}

export function setDateField(root, id, value = '') {
  const wrap = dateWrap(root, id);
  if (!wrap) return;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  const [year, month, day] = match ? [match[1], match[2], match[3]] : ['', '', ''];
  wrap.querySelector('[data-date-part="month"]').value = month;
  wrap.querySelector('[data-date-part="year"]').value = year;
  rebuildDateDays(wrap);
  wrap.querySelector('[data-date-part="day"]').value = day;
}

// The chosen date as "YYYY-MM-DD", or '' until day, month and year are all picked.
export function readDateField(root, id) {
  const wrap = dateWrap(root, id);
  if (!wrap) return '';
  const year = wrap.querySelector('[data-date-part="year"]').value;
  const month = wrap.querySelector('[data-date-part="month"]').value;
  const day = wrap.querySelector('[data-date-part="day"]').value;
  if (!year || !month || !day) return '';
  const check = new Date(Number(year), Number(month) - 1, Number(day));
  if (check.getFullYear() !== Number(year) || check.getMonth() !== Number(month) - 1 || check.getDate() !== Number(day)) {
    return '';
  }
  return `${year}-${month}-${day}`;
}

export function mountDateField(root, id, { onChange } = {}) {
  const wrap = dateWrap(root, id);
  if (!wrap) return;
  rebuildDateDays(wrap);
  wrap.querySelectorAll('select').forEach((select) => {
    select.addEventListener('change', () => {
      if (select.dataset.datePart !== 'day') rebuildDateDays(wrap);
      if (typeof onChange === 'function') onChange(readDateField(root, id));
    });
  });
}

/* ---------- Appearance (title + highlight colour) ---------- */

// Applies the title, theme and highlight colour to the whole app (header brand + colours).
export function applyAppearance(appearance) {
  const root = document.documentElement;
  const light = appearance.theme === 'light';
  root.dataset.theme = light ? 'light' : 'dark';
  const rootStyle = root.style;
  rootStyle.setProperty('--accent', appearance.accent.hex);
  rootStyle.setProperty('--accent-rgb', appearance.accent.rgb);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', light ? '#F4F2ED' : '#09090B');

  const brand = document.querySelector('.brand');
  if (brand) {
    brand.setAttribute('aria-label', `${appearance.title}, go to dashboard`);
    const label = brand.querySelector('.brand-title');
    if (label) label.textContent = appearance.title;
  }
}

// The colour choices for the highlight colour picker.
export function accentSwatches(selectedId) {
  return ACCENTS.map((accent) => {
    const on = accent.id === selectedId;
    return `
      <button type="button" class="swatch${on ? ' selected' : ''}" data-accent="${esc(accent.id)}" role="radio" aria-checked="${on}" style="--swatch:${esc(accent.hex)}">
        <span class="swatch-dot" aria-hidden="true"></span>
        <span class="swatch-name">${esc(accent.name)}</span>
      </button>`;
  }).join('');
}

// The page title for the browser tab: "Tasks · Wifey's 2027".
export function pageTitle(title, pageName) {
  if (!pageName || pageName === 'dashboard') return title;
  return `${pageName[0].toUpperCase()}${pageName.slice(1)} · ${title}`;
}

/* ---------- Dialogs ---------- */

let activeDialog = null;

function onDialogKey(event) {
  if (event.key === 'Escape') closeDialog();
}

// Shows a dialog in the middle of the screen (bottom sheet on phones).
// Returns the backdrop element; the dialog box is backdrop.querySelector('.dialog').
export function openDialog(html, { label = 'Dialog' } = {}) {
  closeDialog();
  const wrap = document.createElement('div');
  wrap.className = 'dialog-backdrop';
  wrap.innerHTML = `<div class="dialog" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('dialog-open');
  activeDialog = wrap;
  wrap.addEventListener('click', (event) => {
    if (event.target === wrap) closeDialog();
  });
  document.addEventListener('keydown', onDialogKey);
  const focusable = wrap.querySelector(
    'input:not([type="radio"]):not([disabled]), textarea, select, button:not([disabled])'
  );
  focusable?.focus();
  return wrap;
}

export function closeDialog() {
  if (!activeDialog) return;
  activeDialog.remove();
  activeDialog = null;
  document.body.classList.remove('dialog-open');
  document.removeEventListener('keydown', onDialogKey);
}

// A yes/no dialog. Calls onConfirm after the user confirms.
export function confirmDialog({ title, text = '', confirmLabel = 'Confirm', danger = false, onConfirm }) {
  const wrap = openDialog(`
    <h2 class="dialog-title">${esc(title)}</h2>
    ${text ? `<p class="dialog-text">${esc(text)}</p>` : ''}
    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button>
      <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="ok">${esc(confirmLabel)}</button>
    </div>`, { label: title });
  wrap.querySelector('[data-act="cancel"]').addEventListener('click', closeDialog);
  wrap.querySelector('[data-act="ok"]').addEventListener('click', () => {
    closeDialog();
    onConfirm();
  });
}

// Shown when saving to localStorage fails (storage full or blocked).
export function showSaveError() {
  const wrap = openDialog(`
    <h2 class="dialog-title">Could not save</h2>
    <p class="dialog-text">Your phone storage may be full, or your browser blocks saving data. Free some space and try again.</p>
    <div class="dialog-actions">
      <button type="button" class="btn btn-primary" data-act="ok">OK</button>
    </div>`, { label: 'Could not save' });
  wrap.querySelector('[data-act="ok"]').addEventListener('click', closeDialog);
}

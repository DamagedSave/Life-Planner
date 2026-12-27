// ui.js — shared parts used by every screen: icons, helpers, dialogs, placeholder cards,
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
  settings: svg(
    '<circle cx="12" cy="12" r="3"/>' +
    '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'
  ),
  back: svg('<path d="m15 18-6-6 6-6"/>'),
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
  download: svg('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  upload: svg('<path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 21h14"/>'),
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

/* ---------- Appearance (title + highlight colour) ---------- */

// Applies the title and highlight colour to the whole app (header brand + colours).
export function applyAppearance(appearance) {
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--accent', appearance.accent.hex);
  rootStyle.setProperty('--accent-rgb', appearance.accent.rgb);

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

// A card that says what will live on this screen and in which phase.
export function placeholderCard({ icon, title, text, phase }) {
  return `
    <section class="card">
      <div class="placeholder-head">
        <span class="placeholder-icon">${icons[icon] ?? ''}</span>
        <span class="chip">${esc(phase)}</span>
      </div>
      <h2 class="card-title">${esc(title)}</h2>
      <p class="card-text">${esc(text)}</p>
    </section>`;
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

// notes.js — the Notes tab (month-grouped list + search) and the full-screen note editor.
// Routes handled here: #/notes  #/note/<id>

import { load, update, newId, sortedAreas, findArea, weeklyReviewTemplate, weekRangeText } from './store.js';
import { icons, esc, confirmDialog, showSaveError } from './ui.js';
import { dateKey, shiftDateKey } from './dates.js';

const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let searchQuery = '';

function previewLine(body) {
  const line = String(body ?? '').split('\n').map((part) => part.trim()).find(Boolean) ?? '';
  return line.length > 110 ? line.slice(0, 109).trimEnd() + '…' : line;
}

function shortDate(ts) {
  const date = new Date(ts ?? Date.now());
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]}`;
}

function stampLabel(ts) {
  const date = new Date(ts ?? Date.now());
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}, ${hh}:${mm}`;
}

/* ---------- Notes list ---------- */

function noteCard(note, data) {
  const title = (note.title ?? '').trim();
  const area = note.areaId ? findArea(data, note.areaId) : null;
  const preview = previewLine(note.body);
  return `
    <a class="note-card" href="#/note/${esc(note.id)}">
      <div class="note-card-top">
        <h3 class="note-title${title ? '' : ' note-untitled'}">${esc(title || 'Untitled note')}</h3>
        <span class="note-date">${esc(shortDate(note.updatedAt))}</span>
      </div>
      ${preview ? `<p class="note-preview">${esc(preview)}</p>` : ''}
      ${area ? `<span class="chip">${esc(area.icon)} ${esc(area.name)}</span>` : ''}
    </a>`;
}

function notesListHtml(data, query) {
  if (data.notes.length === 0) {
    return `
      <section class="card empty-card">
        <span class="placeholder-icon">${icons.notes}</span>
        <h2 class="card-title">No notes yet</h2>
        <p class="card-text">Tap New note to write an idea, a journal entry or a plan.</p>
      </section>`;
  }

  const q = query.trim().toLowerCase();
  const notes = [...data.notes]
    .filter((note) => !q
      || (note.title ?? '').toLowerCase().includes(q)
      || (note.body ?? '').toLowerCase().includes(q))
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));

  if (notes.length === 0) {
    return `<section class="card empty-card"><p class="card-text">No notes match “${esc(query.trim())}”.</p></section>`;
  }

  // Group by month of last edit, newest month first.
  const groups = new Map();
  notes.forEach((note) => {
    const date = new Date(note.updatedAt ?? Date.now());
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const label = `${MONTHS_FULL[date.getMonth()]} ${date.getFullYear()}`;
    if (!groups.has(key)) groups.set(key, { label, notes: [] });
    groups.get(key).notes.push(note);
  });

  return [...groups.values()].map((group) => `
    <section class="note-group">
      <h2 class="section-label">${esc(group.label)}</h2>
      <div class="note-list">${group.notes.map((note) => noteCard(note, data)).join('')}</div>
    </section>`).join('');
}

// Creates the weekly review note for the last 7 days, or opens today's if it exists.
export function openWeeklyReview() {
  const data = load();
  if (!data) return;
  const today = dateKey();
  const start = shiftDateKey(today, -6);
  const existing = data.notes.find((note) => note.reviewStart === start && note.reviewEnd === today);
  if (existing) {
    location.hash = `#/note/${existing.id}`;
    return;
  }
  const review = weeklyReviewTemplate(data, today);
  const id = newId();
  const ok = update((d) => {
    d.notes.unshift({
      id,
      title: review.title,
      body: review.body,
      areaId: null,
      updatedAt: Date.now(),
      reviewStart: review.reviewStart,
      reviewEnd: review.reviewEnd,
    });
  });
  if (!ok) {
    showSaveError();
    return;
  }
  location.hash = `#/note/${id}`;
}

export function notesView() {
  const data = load();
  if (!data) {
    location.replace('#/setup');
    return null;
  }
  searchQuery = '';
  const today = dateKey();
  const weekLabel = weekRangeText(shiftDateKey(today, -6), today);

  const searchBox = data.notes.length > 0
    ? `<div class="search-wrap">
        <span class="search-icon" aria-hidden="true">${icons.search}</span>
        <input id="notes-search" class="input search-input" type="search" placeholder="Search notes" aria-label="Search notes" autocomplete="off">
      </div>`
    : '';

  return `
    <div class="screen-head">
      <h1 class="screen-title">Notes</h1>
      <button type="button" class="btn btn-primary btn-compact" id="new-note-btn">${icons.plus} New note</button>
    </div>
    <button type="button" class="btn btn-ghost btn-block" id="weekly-review-btn">${icons.calendar} Weekly review · ${esc(weekLabel)}</button>
    ${searchBox}
    <div id="notes-results" class="notes-results">${notesListHtml(data, searchQuery)}</div>`;
}

export function mountNotes(root) {
  root.onclick = (event) => {
    if (event.target.closest('#weekly-review-btn')) {
      openWeeklyReview();
      return;
    }
    if (!event.target.closest('#new-note-btn')) return;
    const id = newId();
    const ok = update((d) => {
      d.notes.unshift({ id, title: '', body: '', areaId: null, updatedAt: Date.now() });
    });
    if (!ok) {
      showSaveError();
      return;
    }
    location.hash = `#/note/${id}`;
  };

  // Search filters the list without redrawing the whole screen (keeps the cursor in the box).
  const search = root.querySelector('#notes-search');
  if (search) {
    search.addEventListener('input', () => {
      searchQuery = search.value;
      const box = root.querySelector('#notes-results');
      const data = load();
      if (box && data) box.innerHTML = notesListHtml(data, searchQuery);
    });
  }
}

/* ---------- Note editor: #/note/<id> ---------- */

export function noteEditorView(noteId) {
  const data = load();
  if (!data) {
    location.replace('#/setup');
    return null;
  }
  const note = data.notes.find((n) => n.id === noteId);
  if (!note) {
    location.replace('#/notes');
    return null;
  }
  const areas = sortedAreas(data);

  return `
    <div class="topbar">
      <a class="icon-btn" href="#/notes" aria-label="Back to notes">${icons.back}</a>
      <div class="topbar-actions">
        <button type="button" class="icon-btn danger" id="delete-note-btn" aria-label="Delete note">${icons.trash}</button>
      </div>
    </div>

    <p class="note-stamp" id="note-stamp">Edited ${esc(stampLabel(note.updatedAt))}</p>

    <input id="note-title" class="input note-title-input" maxlength="120" placeholder="Title" aria-label="Note title" autocomplete="off" value="${esc(note.title ?? '')}">

    <select id="note-area" class="input note-area-select" aria-label="Tag a life area">
      <option value="">No area</option>
      ${areas.map((area) => `<option value="${esc(area.id)}"${area.id === note.areaId ? ' selected' : ''}>${esc(area.icon)} ${esc(area.name)}</option>`).join('')}
    </select>

    <textarea id="note-body" class="input note-body" rows="12" placeholder="Start writing…" aria-label="Note body">${esc(note.body ?? '')}</textarea>

    <p class="saved-note" id="note-status" aria-live="polite"></p>`;
}

export function mountNoteEditor(root, noteId) {
  const titleEl = root.querySelector('#note-title');
  const bodyEl = root.querySelector('#note-body');
  const areaEl = root.querySelector('#note-area');
  const statusEl = root.querySelector('#note-status');
  const stampEl = root.querySelector('#note-stamp');

  // Saves as you type.
  function save(patch) {
    const now = Date.now();
    const ok = update((d) => {
      const note = d.notes.find((n) => n.id === noteId);
      if (!note) return;
      Object.assign(note, patch, { updatedAt: now });
    });
    statusEl.textContent = ok ? 'Saved' : 'Could not save. Your phone storage may be full.';
    statusEl.classList.toggle('error', !ok);
    if (ok) stampEl.textContent = `Edited ${stampLabel(now)}`;
  }

  titleEl.addEventListener('input', () => save({ title: titleEl.value }));
  bodyEl.addEventListener('input', () => save({ body: bodyEl.value }));
  areaEl.addEventListener('change', () => save({ areaId: areaEl.value || null }));

  root.onclick = (event) => {
    if (!event.target.closest('#delete-note-btn')) return;
    const title = titleEl.value.trim();
    confirmDialog({
      title: title ? `Delete "${title}"?` : 'Delete this note?',
      text: 'This note will be removed. This cannot be undone.',
      confirmLabel: 'Delete note',
      danger: true,
      onConfirm: () => {
        const ok = update((d) => {
          d.notes = d.notes.filter((n) => n.id !== noteId);
        });
        if (!ok) {
          showSaveError();
          return;
        }
        location.hash = '#/notes';
      },
    });
  };
}

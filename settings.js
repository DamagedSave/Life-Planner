// settings.js — the Settings tab: export, import, reset, install help and app info.
// Route handled here: #/settings

import {
  load, save, clear, update, emptyData, validatePlanner, getAppearance, setAppearance,
  foodDefaultTarget, setFoodDefaultTarget, FOOD_MIN_TARGET, FOOD_MAX_TARGET, foodCsv,
  setLastBackup, lastBackupAgo, APP_VERSION, DEFAULT_TITLE,
} from './store.js';
import {
  icons, esc, openDialog, closeDialog, confirmDialog, showSaveError, accentSwatches, applyAppearance,
} from './ui.js';
import { dateKey } from './dates.js';
import { canInstall, isStandalone, promptInstall } from './install.js';

function foodCount(data) {
  return Array.isArray(data?.food?.items) ? data.food.items.length : 0;
}

function dataSummary(data) {
  const base = `${data.areas.length} areas · ${data.goals.length} goals · ${data.tasks.length} tasks · ${data.habits.length} habits · ${data.notes.length} notes`;
  const food = foodCount(data);
  return food > 0 ? `${base} · ${food} food items` : base;
}

export function settingsView() {
  const data = load();
  const app = getAppearance(data);
  const installed = isStandalone();
  const installReady = canInstall();

  return `
    <h1 class="screen-title">Settings</h1>
    <p class="screen-sub">Appearance, backup, reset and app info.</p>

    <section class="card" aria-label="Appearance">
      <h2 class="card-title">Appearance</h2>
      <p class="card-text">Make the app yours. Change the title, theme and highlight colour.</p>
      <div class="field mt-12">
        <label for="app-title-input">App title</label>
        <input id="app-title-input" class="input" maxlength="40" autocomplete="off" spellcheck="false" value="${esc(app.title)}" placeholder="${esc(DEFAULT_TITLE)}">
        <p class="field-help">Shown at the top of the app. For example: Sam's 2027</p>
      </div>
      <p class="help-title">Theme</p>
      <div class="theme-switch" role="radiogroup" aria-label="Theme">
        <button type="button" class="theme-opt${app.theme === 'dark' ? ' selected' : ''}" data-theme-choice="dark" role="radio" aria-checked="${app.theme === 'dark'}">Dark</button>
        <button type="button" class="theme-opt${app.theme === 'light' ? ' selected' : ''}" data-theme-choice="light" role="radio" aria-checked="${app.theme === 'light'}">Light</button>
      </div>
      <p class="field-help">Light is easier to read in bright rooms. Dark stays as it is.</p>
      <p class="help-title">Highlight colour</p>
      <div class="swatches" role="radiogroup" aria-label="Highlight colour">${accentSwatches(app.accent.id)}</div>
    </section>

    <section class="card" aria-label="Food">
      <h2 class="card-title">Food</h2>
      <p class="card-text">The daily calorie target for new days. Days that already have food keep the target they had.</p>
      <div class="field mt-12">
        <label for="food-target-input">Daily calorie target</label>
        <input id="food-target-input" class="input" type="number" inputmode="numeric" min="${FOOD_MIN_TARGET}" max="${FOOD_MAX_TARGET}" step="1" value="${foodDefaultTarget(data)}">
        <p class="field-help">Whole number from 500 to 10,000 kcal. Change one day by tapping its target on the Food screen.</p>
        <p class="field-error" id="food-target-error" hidden></p>
      </div>
      <div class="settings-actions">
        <button type="button" class="btn btn-primary btn-block" id="food-target-save">Save target</button>
      </div>
      <p class="saved-note" id="food-target-status" aria-live="polite"></p>
      <p class="field-help">All food ever logged as a spreadsheet file, one row per item: Date, Meal, Food, Amount, Calories each, Total calories.</p>
      <div class="settings-actions">
        <button type="button" class="btn btn-ghost btn-block" id="food-csv-btn">${icons.download} Export food CSV</button>
      </div>
      <p class="saved-note" id="food-csv-status" aria-live="polite"></p>
    </section>

    <section class="card" aria-label="Backup">
      <h2 class="card-title">Backup</h2>
      <p class="card-text">Save a backup file of everything on this device, or load a backup from a file.</p>
      <p class="backup-last" id="last-backup-line">Last backup: ${esc(lastBackupAgo(data))}</p>
      <div class="settings-actions">
        <button type="button" class="btn btn-primary btn-block" id="export-btn">${icons.download} Export data</button>
        <button type="button" class="btn btn-ghost btn-block" id="import-btn">${icons.upload} Import data</button>
        <input type="file" id="import-file" accept=".json,application/json" hidden>
      </div>
      <p class="saved-note" id="export-status" aria-live="polite"></p>
    </section>

    <section class="card" aria-label="Data on this device">
      <h2 class="card-title">Data on this device</h2>
      <p class="card-text">${esc(data ? dataSummary(data) : 'No saved data yet.')}</p>
      <dl class="meta-list">
        <div><dt>App version</dt><dd>${esc(APP_VERSION)}</dd></div>
      </dl>
    </section>

    <section class="card" aria-label="How to install">
      <div class="card-head">
        <h2 class="card-title">How to install</h2>
        ${installed ? '<span class="chip chip-ok">Installed</span>' : ''}
      </div>
      <p class="card-text">${installed ? 'You are using the home-screen app. It works offline.' : 'Open your planner link, then add it to your home screen. It then opens like an app and works offline.'}</p>
      ${installReady ? `<div class="settings-actions"><button type="button" class="btn btn-primary btn-block" id="install-btn">${icons.download} Install app</button></div>` : ''}
      <p class="help-title">iPhone (Safari)</p>
      <ul class="help-list">
        <li>Tap the Share button.</li>
        <li>Tap “Add to Home Screen”, then “Add”.</li>
      </ul>
      <p class="help-title">Android (Chrome)</p>
      <ul class="help-list">
        <li>Tap the menu (three dots).</li>
        <li>Tap “Install app” or “Add to Home screen”.</li>
      </ul>
    </section>

    <section class="card" aria-label="Reset">
      <h2 class="card-title">Reset</h2>
      <p class="card-text">Remove all areas, goals, tasks, habits, notes and food from this device. Export a backup first if you may want them later.</p>
      <div class="settings-actions">
        <button type="button" class="btn btn-danger-ghost btn-block" id="reset-btn">${icons.trash} Reset all data</button>
      </div>
    </section>`;
}

/* ---------- Export ---------- */

// Starts a file download in the browser.
function downloadFile(filename, text, type) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportData() {
  if (!load()) return;
  const now = Date.now();
  // Record the backup time first, so the backup file carries the same time.
  if (!update((d) => setLastBackup(d, now))) {
    showSaveError();
    return;
  }
  const data = load();
  if (!data) return;

  const payload = { app: 'sams-2027', format: 1, exportedAt: new Date(now).toISOString(), data };
  const filename = `sams-2027-backup-${dateKey()}.json`;
  downloadFile(filename, JSON.stringify(payload, null, 2), 'application/json');

  const line = document.getElementById('last-backup-line');
  if (line) line.textContent = `Last backup: ${lastBackupAgo(data)}`;
  const status = document.getElementById('export-status');
  if (status) status.textContent = `Backup downloaded: ${filename}`;
}

/* ---------- Food CSV export ---------- */

function exportFoodCsv() {
  const data = load();
  if (!data) return;
  const status = document.getElementById('food-csv-status');
  const count = Array.isArray(data?.food?.items) ? data.food.items.length : 0;
  if (count === 0) {
    if (status) status.textContent = 'No food logged yet. Nothing to export.';
    return;
  }
  const filename = `sams-2027-food-${dateKey()}.csv`;
  downloadFile(filename, `\uFEFF${foodCsv(data)}`, 'text/csv;charset=utf-8');
  if (status) status.textContent = `Food CSV downloaded: ${filename} (${count} ${count === 1 ? 'item' : 'items'})`;
}

/* ---------- Import ---------- */

// Returns { data } when the file is a good backup, or { error } with a reason.
function parseBackup(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    return { error: 'This file is not valid JSON. Choose a backup file made by Sam\'s 2027.' };
  }

  let raw = null;
  if (parsed && typeof parsed === 'object' && parsed.app === 'sams-2027' && parsed.data && typeof parsed.data === 'object') {
    raw = parsed.data;
  } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && Array.isArray(parsed.areas)) {
    raw = parsed; // a plan object saved without the backup wrapper
  }
  if (!raw) return { error: 'This file is not a Sam\'s 2027 backup.' };

  const problem = validatePlanner(raw);
  if (problem) return { error: problem };

  const data = emptyData();
  ['areas', 'goals', 'tasks', 'habits', 'notes'].forEach((key) => {
    data[key] = raw[key];
  });
  data.habitLog = raw.habitLog;
  if (raw.habitTicks && typeof raw.habitTicks === 'object' && !Array.isArray(raw.habitTicks)) data.habitTicks = raw.habitTicks;
  if (raw.appearance && typeof raw.appearance === 'object') data.appearance = { ...raw.appearance };
  if (typeof raw.lastBackupAt === 'number' && Number.isFinite(raw.lastBackupAt) && raw.lastBackupAt > 0) {
    data.lastBackupAt = raw.lastBackupAt;
  }
  if (raw.food && typeof raw.food === 'object' && !Array.isArray(raw.food)) {
    data.food = {
      defaultTarget: raw.food.defaultTarget,
      targets: { ...raw.food.targets },
      items: raw.food.items.map((item) => ({ ...item })),
      favourites: Array.isArray(raw.food.favourites) ? raw.food.favourites.map((fav) => ({ ...fav })) : [],
    };
  }
  return { data };
}

function showImportError(message) {
  const wrap = openDialog(`
    <h2 class="dialog-title">Import failed</h2>
    <p class="dialog-text">${esc(message)}</p>
    <p class="dialog-text">Your current data was not changed.</p>
    <div class="dialog-actions">
      <button type="button" class="btn btn-primary" data-act="ok">OK</button>
    </div>`, { label: 'Import failed' });
  wrap.querySelector('[data-act="ok"]').addEventListener('click', closeDialog);
}

function handleImportFile(file) {
  if (!file) return;

  file.text().then((text) => {
    const result = parseBackup(text);
    if (result.error) {
      showImportError(result.error);
      return;
    }

    const d = result.data;
    const food = foodCount(d);
    const counts = `${d.areas.length} areas, ${d.goals.length} goals, ${d.tasks.length} tasks, ${d.habits.length} habits and ${d.notes.length} notes${food > 0 ? `, plus ${food} food items` : ''}`;

    confirmDialog({
      title: 'Replace all current data?',
      text: `This backup has ${counts}. Your current data on this device will be replaced. This cannot be undone.`,
      confirmLabel: 'Replace data',
      danger: true,
      onConfirm: () => {
        if (!save(d)) {
          showSaveError();
          return;
        }
        location.hash = '#/dashboard';
      },
    });
  }).catch(() => showImportError('The file could not be read.'));
}

/* ---------- Reset (two confirms) ---------- */

function resetAll() {
  confirmDialog({
    title: 'Reset all data?',
    text: 'This removes all your areas, goals, tasks, habits, notes and food from this device.',
    confirmLabel: 'Continue',
    danger: true,
    onConfirm: () => {
      confirmDialog({
        title: 'Are you sure?',
        text: 'This cannot be undone. Export a backup first if you may want your data later.',
        confirmLabel: 'Delete everything',
        danger: true,
        onConfirm: () => {
          clear();
          location.hash = '#/setup';
        },
      });
    },
  });
}

/* ---------- Mount ---------- */

// Puts the new title / colour on screen at once, without redrawing the whole screen.
function applyLive(root, data) {
  const appearance = getAppearance(data);
  applyAppearance(appearance);
  document.title = `Settings · ${appearance.title}`;
  root.querySelectorAll('.swatch').forEach((btn) => {
    const on = btn.dataset.accent === appearance.accent.id;
    btn.classList.toggle('selected', on);
    btn.setAttribute('aria-checked', String(on));
  });
  root.querySelectorAll('.theme-opt').forEach((btn) => {
    const on = btn.dataset.themeChoice === appearance.theme;
    btn.classList.toggle('selected', on);
    btn.setAttribute('aria-checked', String(on));
  });
}

export function mountSettings(root) {
  const fileInput = root.querySelector('#import-file');
  const titleInput = root.querySelector('#app-title-input');
  const foodInput = root.querySelector('#food-target-input');
  const foodError = root.querySelector('#food-target-error');
  const foodStatus = root.querySelector('#food-target-status');

  const clearFoodMessage = () => {
    foodError.hidden = true;
    foodError.textContent = '';
    foodStatus.textContent = '';
  };
  foodInput.addEventListener('input', clearFoodMessage);
  root.querySelector('#food-target-save').addEventListener('click', () => {
    const raw = foodInput.value.trim();
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || value < FOOD_MIN_TARGET || value > FOOD_MAX_TARGET) {
      foodError.textContent = `Enter a whole number from ${FOOD_MIN_TARGET.toLocaleString('en-GB')} to ${FOOD_MAX_TARGET.toLocaleString('en-GB')} kcal.`;
      foodError.hidden = false;
      foodStatus.textContent = '';
      foodInput.focus();
      return;
    }
    if (!update((d) => setFoodDefaultTarget(d, value))) {
      showSaveError();
      return;
    }
    foodError.hidden = true;
    foodInput.value = String(value);
    foodStatus.textContent = 'Saved. New days will use this target.';
  });

  if (titleInput) {
    titleInput.addEventListener('input', () => {
      if (!update((data) => setAppearance(data, { title: titleInput.value }))) {
        showSaveError();
        return;
      }
      applyLive(root, load());
    });
  }

  root.onclick = (event) => {
    const themeOpt = event.target.closest('[data-theme-choice]');
    if (themeOpt) {
      if (!update((data) => setAppearance(data, { theme: themeOpt.dataset.themeChoice }))) {
        showSaveError();
        return;
      }
      applyLive(root, load());
      return;
    }
    const swatch = event.target.closest('[data-accent]');
    if (swatch) {
      if (!update((data) => setAppearance(data, { accent: swatch.dataset.accent }))) {
        showSaveError();
        return;
      }
      applyLive(root, load());
      return;
    }
    if (event.target.closest('#export-btn')) {
      exportData();
      return;
    }
    if (event.target.closest('#food-csv-btn')) {
      exportFoodCsv();
      return;
    }
    if (event.target.closest('#import-btn')) {
      fileInput.value = '';
      fileInput.click();
      return;
    }
    if (event.target.closest('#install-btn')) {
      const button = event.target.closest('#install-btn');
      promptInstall().then(() => button.remove());
      return;
    }
    if (event.target.closest('#reset-btn')) resetAll();
  };

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    handleImportFile(file);
  });
}

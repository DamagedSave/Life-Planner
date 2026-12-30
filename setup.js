// setup.js — first-run setup.
// Step 1: make it yours (title + highlight colour) and pick 2–8 life areas (presets or your own).
// Step 2: add a first goal, or skip. Nothing is saved until the end of step 2.

import {
  emptyData, save, newId, MAX_AREAS, ACCENTS, DEFAULT_TITLE, setAppearance,
} from './store.js';
import {
  icons, esc, showSaveError, accentSwatches, applyAppearance,
  dateField, mountDateField, readDateField,
} from './ui.js';
import { openAreaDialog } from './goals.js';

const PRESETS = [
  { name: 'Health', icon: '💪' },
  { name: 'Career', icon: '💼' },
  { name: 'Finances', icon: '💰' },
  { name: 'Relationships', icon: '❤️' },
  { name: 'Travel', icon: '✈️' },
  { name: 'Personal Growth', icon: '🌱' },
];

let step = 1;
let picked = [];   // [{ name, icon }] in the order the user picked them
let customs = [];  // areas the user typed in
let appTitle = ''; // raw title typed in step 1 ('' means the default)
let accentId = ACCENTS[0].id;

// The title and accent to show right now while setup is in progress.
function liveAppearance() {
  const accent = ACCENTS.find((item) => item.id === accentId) || ACCENTS[0];
  return { title: appTitle.trim() || DEFAULT_TITLE, accent };
}

function allChoices() {
  return [...PRESETS, ...customs];
}

function isPicked(name) {
  return picked.some((area) => area.name === name);
}

export function setupView() {
  return '<div id="setup-root" class="setup"></div>';
}

export function mountSetup(root) {
  step = 1;
  picked = [];
  customs = [];
  appTitle = '';
  accentId = ACCENTS[0].id;
  applyAppearance(liveAppearance());
  paint(root);
}

function paint(root) {
  if (step === 1) paintStep1(root);
  else paintStep2(root);
}

/* ---------- Step 1: pick life areas ---------- */

function paintStep1(root) {
  const atMax = picked.length >= MAX_AREAS;

  const tiles = allChoices().map((choice) => {
    const on = isPicked(choice.name);
    const disabled = !on && atMax;
    return `
      <button type="button" class="preset${on ? ' selected' : ''}" data-pick="${esc(choice.name)}" aria-pressed="${on}"${disabled ? ' disabled' : ''}>
        <span class="preset-emoji" aria-hidden="true">${esc(choice.icon)}</span>
        <span class="preset-name">${esc(choice.name)}</span>
        <span class="preset-check" aria-hidden="true">${icons.check}</span>
      </button>`;
  }).join('');

  const countNote = picked.length < 2
    ? ` · pick at least 2`
    : (picked.length >= MAX_AREAS ? ' · maximum reached' : '');

  root.innerHTML = `
    <p class="setup-step">Step 1 of 2</p>
    <h1 class="screen-title" id="setup-welcome">Welcome to ${esc(liveAppearance().title)}</h1>
    <p class="screen-sub">Pick the areas of your life you want to grow. Pick 2 to ${MAX_AREAS}. You can change them later.</p>

    <section class="card setup-personal" aria-label="Make it yours">
      <h2 class="card-title">Make it yours</h2>
      <div class="field">
        <label for="setup-title">App title</label>
        <input id="setup-title" class="input" maxlength="40" autocomplete="off" spellcheck="false" value="${esc(appTitle)}" placeholder="${esc(DEFAULT_TITLE)}">
        <p class="field-help">For example: Sam's 2027</p>
      </div>
      <p class="help-title">Highlight colour</p>
      <div class="swatches" role="radiogroup" aria-label="Highlight colour">${accentSwatches(accentId)}</div>
    </section>

    <div class="preset-grid">${tiles}</div>

    <button type="button" class="btn btn-ghost btn-block" id="setup-add-custom"${atMax ? ' disabled' : ''}>${icons.plus} Add your own area</button>

    <p class="setup-count">${picked.length} of ${MAX_AREAS} selected${countNote}</p>

    <div class="setup-footer">
      <button type="button" class="btn btn-primary btn-block" id="setup-next"${picked.length < 2 ? ' disabled' : ''}>Continue</button>
    </div>`;

  const titleInput = root.querySelector('#setup-title');
  titleInput.addEventListener('input', () => {
    appTitle = titleInput.value;
    root.querySelector('#setup-welcome').textContent = `Welcome to ${liveAppearance().title}`;
    applyAppearance(liveAppearance());
  });

  root.querySelectorAll('[data-accent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      accentId = btn.dataset.accent;
      applyAppearance(liveAppearance());
      root.querySelectorAll('[data-accent]').forEach((other) => {
        const on = other === btn;
        other.classList.toggle('selected', on);
        other.setAttribute('aria-checked', String(on));
      });
    });
  });

  root.querySelectorAll('[data-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.pick;
      const index = picked.findIndex((area) => area.name === name);
      if (index >= 0) {
        picked.splice(index, 1);
      } else if (picked.length < MAX_AREAS) {
        const choice = allChoices().find((c) => c.name === name);
        if (choice) picked.push({ name: choice.name, icon: choice.icon });
      }
      paint(root);
    });
  });

  root.querySelector('#setup-add-custom').addEventListener('click', () => {
    openAreaDialog({
      existingNames: allChoices().map((c) => c.name),
      onSave: ({ name, icon }) => {
        customs.push({ name, icon });
        if (picked.length < MAX_AREAS) picked.push({ name, icon });
        paint(root);
      },
    });
  });

  root.querySelector('#setup-next').addEventListener('click', () => {
    if (picked.length < 2) return;
    step = 2;
    paint(root);
  });
}

/* ---------- Step 2: add the first goal ---------- */

function paintStep2(root) {
  root.innerHTML = `
    <p class="setup-step">Step 2 of 2</p>
    <h1 class="screen-title">Add your first goal</h1>
    <p class="screen-sub">Give one goal a home. You can add more goals at any time.</p>

    <form id="setup-goal-form" class="form-stack" novalidate>
      <div class="field">
        <label for="sg-title">Goal title</label>
        <input id="sg-title" class="input" maxlength="80" autocomplete="off" placeholder="e.g. Run a half marathon">
        <p class="field-error" data-error hidden></p>
      </div>

      <div class="field">
        <label for="sg-area">Life area</label>
        <select id="sg-area" class="input">
          ${picked.map((area, index) => `<option value="${index}">${esc(area.icon)} ${esc(area.name)}</option>`).join('')}
        </select>
      </div>

      <div class="field">
        <label for="sg-why">Why this matters <span class="optional">(optional)</span></label>
        <textarea id="sg-why" class="input" rows="3" maxlength="500" placeholder="How will this goal improve your year?"></textarea>
      </div>

      <div class="field">
        <span class="field-label">Target date <span class="optional">(optional)</span></span>
        ${dateField('sg-target', '')}
      </div>

      <div class="setup-footer">
        <button type="submit" class="btn btn-primary btn-block">Save goal</button>
        <button type="button" class="btn btn-ghost btn-block" id="setup-skip">Skip for now</button>
        <button type="button" class="btn btn-link btn-block" id="setup-back">Back</button>
      </div>
    </form>`;

  const titleInput = root.querySelector('#sg-title');
  titleInput.focus();
  mountDateField(root, 'sg-target');

  root.querySelector('#setup-back').addEventListener('click', () => {
    step = 1;
    paint(root);
  });

  root.querySelector('#setup-skip').addEventListener('click', () => finish(null));

  root.querySelector('#setup-goal-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const errorEl = root.querySelector('[data-error]');
    const title = titleInput.value.trim().replace(/\s+/g, ' ');
    if (!title) {
      errorEl.textContent = 'Give your goal a title, or choose Skip for now.';
      errorEl.hidden = false;
      titleInput.focus();
      return;
    }
    finish({
      areaIndex: Number(root.querySelector('#sg-area').value),
      title,
      why: root.querySelector('#sg-why').value.trim(),
      targetDate: readDateField(root, 'sg-target'),
    });
  });
}

/* ---------- Save everything and go to the dashboard ---------- */

function finish(firstGoal) {
  const data = emptyData();
  data.areas = picked.map((area, index) => ({
    id: newId(),
    name: area.name,
    icon: area.icon,
    order: index,
  }));

  const homeArea = firstGoal ? data.areas[firstGoal.areaIndex] : null;
  if (firstGoal && homeArea) {
    data.goals.push({
      id: newId(),
      areaId: homeArea.id,
      title: firstGoal.title,
      why: firstGoal.why,
      targetDate: firstGoal.targetDate,
      milestones: [],
      notes: '',
      createdAt: Date.now(),
    });
  }

  if (appTitle.trim() || accentId !== ACCENTS[0].id) {
    setAppearance(data, { title: appTitle.trim(), accent: accentId });
  }

  if (!save(data)) {
    showSaveError();
    return;
  }
  location.hash = '#/dashboard';
}

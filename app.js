// app.js — start-up and router for Sam's 2027.
//
// Routes look like "#/name" or "#/name/<id>".
// To add a screen: add an entry to `routes` below.
//   view(...params)        -> returns the screen HTML (called on every visit)
//   mount(root, ...params) -> optional; runs after the HTML is in the page, for click/input handlers
//   tab: '<id>'            -> highlights that bottom tab;  gear: true -> highlights the settings gear
//   bare: true             -> hides the tab bar and settings gear (used by setup)
//
// Screens call render({ keepScroll: true }) after a change to redraw the current screen
// without jumping to the top. Add focus: '<css selector>' to put the cursor back in a field.

import {
  load, hasData, getAppearance, findArea, MAX_AREAS, goalProgress, bestStreak, habitDoneSet,
  foodDayStatus, weekRangeText,
} from './store.js';
import { icons, esc, todayLabel, applyAppearance, pageTitle } from './ui.js';
import { dateKey, shiftDateKey, weekdayOfKey } from './dates.js';
import { renderWheel } from './wheel.js';
import { openAddArea, areaView, mountArea, goalRouteView, mountGoalRoute } from './goals.js';
import { setupView, mountSetup } from './setup.js';
import { tasksView, mountTasks, tasksForToday, taskRow, toggleTask, openTaskDialog } from './tasks.js';
import {
  habitsView, mountHabits, monthGrid, toggleHabitDay, applyMonthGridScroll, rememberMonthGridScroll,
} from './habits.js';
import { notesView, mountNotes, noteEditorView, mountNoteEditor, openWeeklyReview } from './notes.js';
import { foodView, mountFood } from './food.js';
import { settingsView, mountSettings } from './settings.js';
import { captureWheel, playWheelTransition } from './wheel-anim.js';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { id: 'tasks', label: 'Tasks', icon: 'tasks' },
  { id: 'habits', label: 'Habits', icon: 'habits' },
  { id: 'notes', label: 'Notes', icon: 'notes' },
  { id: 'food', label: 'Food', icon: 'food' },
];

const app = document.getElementById('app');
let view;

/* ---------- Shell: header + view + tab bar ---------- */

function buildShell() {
  app.innerHTML = `
    <header class="app-header">
      <a class="brand" href="#/dashboard" aria-label="Sam's 2027, go to dashboard">
        <span class="brand-dot" aria-hidden="true"></span>
        <span class="brand-title">Sam's 2027</span>
      </a>
      <div class="header-right">
        <span class="date-label">${esc(todayLabel())}</span>
        <a class="icon-btn" id="settings-link" href="#/settings" aria-label="Settings">${icons.settings}</a>
      </div>
    </header>

    <main id="view" tabindex="-1"></main>

    <nav class="tabbar" aria-label="Main">
      ${TABS.map((tab) => `
        <a class="tab" data-tab="${tab.id}" href="#/${tab.id}">
          <span class="tab-icon">${icons[tab.icon]}</span>
          <span>${tab.label}</span>
        </a>`).join('')}
    </nav>`;

  view = document.getElementById('view');
}

/* ---------- Dashboard ---------- */

function fmtDash(value) {
  return Number(value).toLocaleString('en-GB');
}

// Slim row on the main dashboard: today's calories, tap to open the Food tab.
function foodTodayRow(data, today) {
  const status = foodDayStatus(data, today);
  const over = status.over > 0;
  const pct = Math.min(100, Math.round((status.used / status.target) * 100));
  const side = over ? `${fmtDash(status.over)} over` : `${fmtDash(status.left)} left`;
  const aria = `Calories today: ${fmtDash(status.used)} of ${fmtDash(status.target)} kcal, ${side}. Open Food.`;
  return `
    <a class="card dash-food" href="#/food" aria-label="${esc(aria)}">
      <span class="dash-food-info">
        <span class="dash-food-label">Calories today</span>
        <span class="dash-food-numbers"><strong class="${over ? 'over' : ''}">${fmtDash(status.used)}</strong> of ${fmtDash(status.target)} kcal</span>
      </span>
      <span class="dash-food-side${over ? ' over' : ''}">${side}</span>
      <span class="dash-food-bar" aria-hidden="true"><span class="dash-food-fill${over ? ' over' : ''}" style="width:${pct}%"></span></span>
    </a>`;
}

// Sunday card on the main dashboard: opens the weekly review note.
function reviewDayCard(today) {
  const label = weekRangeText(shiftDateKey(today, -6), today);
  return `
    <section class="card dash-review" aria-label="Weekly review">
      <div class="card-head">
        <h2 class="card-title">Week in review</h2>
        <span class="card-count">Sunday</span>
      </div>
      <p class="card-text">Look back at your last 7 days of tasks, habits and food.</p>
      <button type="button" class="btn btn-ghost btn-block dash-review-btn" id="dash-review-btn">${icons.calendar} Weekly review · ${esc(label)}</button>
    </section>`;
}

// Easter egg: five quick taps on the hub centre of the root wheel show a small note under the wheel.
// The note stays for the rest of the session and is hidden again after a reload.
const HUB_TAP_COUNT = 5;
const HUB_TAP_GAP_MS = 1500;
let hubTaps = 0;
let hubLastTapAt = 0;
let hubNoteSeen = false;

// #/dashboard          -> root wheel (app title in the middle, areas around it)
// #/dashboard/<areaId> -> focus wheel (that area in the middle, its goals around it)
function dashboardView(areaId) {
  const data = load();
  const focus = areaId ? findArea(data, areaId) : null;
  if (areaId && !focus) history.replaceState(null, '', '#/dashboard');

  const today = dateKey();
  const areaCount = data.areas.length;

  const addArea = areaCount < MAX_AREAS
    ? `<button type="button" class="btn btn-ghost btn-compact" id="add-area-btn">${icons.plus} Add area</button>`
    : `<p class="wheel-max">${MAX_AREAS} areas is the maximum. Delete one to add another.</p>`;

  // Under the wheel: the root view offers "Add area"; the focus view offers "Add goal" and the area page.
  const wheelActions = focus
    ? `<div class="wheel-actions">
        <a class="btn btn-primary btn-compact" href="#/goal/new/${esc(focus.id)}">${icons.plus} Add goal</a>
        <a class="btn btn-ghost btn-compact" href="#/area/${esc(focus.id)}">${icons.edit} Area details</a>
      </div>`
    : `<div class="wheel-actions">${addArea}</div>`;

  const todayTasks = tasksForToday(data, today);
  const todayBody = todayTasks.length
    ? `<div class="list">${todayTasks.map((task) => taskRow(task, { today, data })).join('')}</div>`
    : '<p class="card-text">Nothing due today. Add a task to get started.</p>';

  const goals = data.goals;
  const average = goals.length
    ? Math.round(goals.reduce((sum, goal) => sum + goalProgress(goal), 0) / goals.length)
    : null;
  const doneToday = data.tasks.filter((t) => t.done && t.completedOn === today).length;
  const best = data.habits.reduce(
    (max, habit) => Math.max(max, bestStreak(habit, habitDoneSet(data, habit.id), today)),
    0
  );
  const hubNote = focus
    ? ''
    : `<p class="wheel-easter" id="wheel-easter"${hubNoteSeen ? '' : ' hidden'}>Built with love for the two at the centre. Emma and Natasha.</p>`;
  const now = new Date();
  const habitGrid = !focus && data.habits.length
    ? monthGrid(data.habits, data, now.getFullYear(), now.getMonth(), today)
    : '';

  return `
    <section class="card card-glow hero" aria-label="${focus ? `${esc(focus.name)} goals` : 'Goal hub'}">
      ${renderWheel(data, focus ? focus.id : null)}
      ${wheelActions}
    </section>

    ${hubNote}

    <section class="card" aria-label="Today">
      <div class="row-between">
        <h2 class="card-title">Today</h2>
        <a class="link-more" href="#/tasks">All tasks →</a>
      </div>
      ${todayBody}
      <button type="button" class="btn btn-ghost btn-block mt-12" id="dash-add-task-btn">${icons.plus} Add task</button>
    </section>

    ${!focus ? foodTodayRow(data, today) : ''}
    ${!focus && weekdayOfKey(today) === 0 ? reviewDayCard(today) : ''}

    ${habitGrid}

    <div class="stats-strip" role="group" aria-label="Your stats">
      <div class="stat">
        <span class="stat-value">${goals.length}</span>
        <span class="stat-label">Goals</span>
      </div>
      <div class="stat">
        <span class="stat-value"><span class="stat-icon">${icons.trend}</span>${average == null ? '—' : `${average}%`}</span>
        <span class="stat-label">Avg progress</span>
      </div>
      <div class="stat">
        <span class="stat-value">${doneToday}</span>
        <span class="stat-label">Done today</span>
      </div>
      <div class="stat">
        <span class="stat-value"><span class="stat-icon" aria-hidden="true">🔥</span>${best}</span>
        <span class="stat-label">Best streak</span>
      </div>
    </div>`;
}

function mountDashboard(root) {
  root.onclick = (event) => {
    const hub = event.target.closest('.wheel-centre');
    if (hub && !hub.classList.contains('wheel-centre-link')) {
      const now = Date.now();
      hubTaps = now - hubLastTapAt <= HUB_TAP_GAP_MS ? hubTaps + 1 : 1;
      hubLastTapAt = now;
      if (hubTaps >= HUB_TAP_COUNT && !hubNoteSeen) {
        hubTaps = 0;
        hubNoteSeen = true;
        const note = root.querySelector('#wheel-easter');
        if (note) note.hidden = false;
      }
      return;
    }
    if (event.target.closest('#add-area-btn')) {
      openAddArea();
      return;
    }
    if (event.target.closest('#dash-add-task-btn')) {
      openTaskDialog({ defaultDue: dateKey() });
      return;
    }
    if (event.target.closest('#dash-review-btn')) {
      openWeeklyReview();
      return;
    }
    const toggle = event.target.closest('[data-task-toggle]');
    if (toggle) {
      if (toggleTask(toggle.dataset.taskToggle)) render({ keepScroll: true });
      return;
    }
    const habitCell = event.target.closest('[data-habit-cell]');
    if (habitCell) {
      rememberMonthGridScroll(root);
      if (toggleHabitDay(habitCell.dataset.habitCell, habitCell.dataset.date)) render({ keepScroll: true });
      return;
    }
    const edit = event.target.closest('[data-task-edit]');
    if (edit) openTaskDialog({ taskId: edit.dataset.taskEdit });
  };
  applyMonthGridScroll(root);
}

/* ---------- Route table ---------- */

const routes = {
  setup: { view: setupView, mount: mountSetup, bare: true },
  dashboard: { view: dashboardView, mount: mountDashboard, tab: 'dashboard' },
  area: { view: areaView, mount: mountArea, tab: 'dashboard' },
  goal: { view: goalRouteView, mount: mountGoalRoute, tab: 'dashboard' },
  tasks: { view: tasksView, mount: mountTasks, tab: 'tasks' },
  habits: { view: habitsView, mount: mountHabits, tab: 'habits' },
  notes: { view: notesView, mount: mountNotes, tab: 'notes' },
  note: { view: noteEditorView, mount: mountNoteEditor, tab: 'notes' },
  food: { view: foodView, mount: mountFood, tab: 'food' },
  settings: { view: settingsView, mount: mountSettings, gear: true },
};

/* ---------- Router ---------- */

function hasRoute(name) {
  return Object.prototype.hasOwnProperty.call(routes, name);
}

// "#/goal/abc/edit" -> { name: 'goal', params: ['abc', 'edit'] }
function parseHash() {
  const path = location.hash.replace(/^#\/?/, '');
  const parts = path.split('/').filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part);
    } catch (err) {
      return part;
    }
  });
  return { name: parts[0] || '', params: parts.slice(1) };
}

function setActive(route) {
  document.querySelectorAll('.tab').forEach((tab) => {
    const on = tab.dataset.tab === route.tab;
    tab.classList.toggle('active', on);
    if (on) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });

  const gear = document.getElementById('settings-link');
  const on = Boolean(route.gear);
  gear.classList.toggle('active', on);
  if (on) gear.setAttribute('aria-current', 'page');
  else gear.removeAttribute('aria-current');
}

export function render(options = {}) {
  let { name, params } = parseHash();

  if (!hasRoute(name)) {
    // No hash, or an unknown path: go to the dashboard.
    history.replaceState(null, '', '#/dashboard');
    name = 'dashboard';
    params = [];
  }

  // First run: no saved data means the user goes through setup first.
  const saved = hasData();
  if (!saved && name !== 'setup') {
    history.replaceState(null, '', '#/setup');
    name = 'setup';
    params = [];
  } else if (saved && name === 'setup') {
    history.replaceState(null, '', '#/dashboard');
    name = 'dashboard';
    params = [];
  }

  // Apply the saved title and highlight colour before the screen is drawn.
  const appearance = getAppearance(saved ? load() : null);
  applyAppearance(appearance);

  const route = routes[name];
  const html = route.view(...params);
  if (html == null) return; // the view sent the user to another screen

  const scrollY = window.scrollY;
  app.classList.toggle('bare', Boolean(route.bare));

  // Dashboard -> dashboard: save the old wheel so the new one can animate in (see wheel-anim.js).
  const wheelMove = name === 'dashboard' && Boolean(view.querySelector('.wheel-svg'));
  if (wheelMove) captureWheel(view);

  view.innerHTML = html;
  if (typeof route.mount === 'function') route.mount(view, ...params);
  if (wheelMove) playWheelTransition(view);

  setActive(route);
  document.querySelector('.date-label').textContent = todayLabel();
  document.title = pageTitle(appearance.title, name);

  if (options.keepScroll) window.scrollTo(0, scrollY);
  else window.scrollTo(0, 0);

  if (options.focus) {
    const target = view.querySelector(options.focus);
    if (target) target.focus({ preventScroll: true });
  }
}

buildShell();
render();
window.addEventListener('hashchange', () => render());

// Make the app installable and usable offline: cache every app file in a service worker.
// The service worker only runs on https or localhost, so file:// and plain http skip it.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker not registered:', err));
  });
}

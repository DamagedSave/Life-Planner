// store.js — data module for Sam's 2027.
// All data lives in localStorage under one key, as a single JSON object.
// Screens read with load(), change data with update(), and save with save().
//
// Example change from a screen:
//   update((data) => { data.tasks.push({ id: newId(), title, done: false }); });

import { dateKey, shiftDateKey, weekdayOfKey } from './dates.js';

export const STORAGE_KEY = 'lifePlanner.v1';
export const SCHEMA_VERSION = 1;
export const MAX_AREAS = 8;
export const APP_VERSION = '0.14.0';
export const APP_PHASE = 14;

// Title and highlight colour. The user can change both in Appearance.
export const DEFAULT_TITLE = "Sam's 2027";
export const ACCENTS = [
  { id: 'orange', name: 'Orange', hex: '#FF7A1A', rgb: '255, 122, 26' },
  { id: 'gold', name: 'Gold', hex: '#F7B733', rgb: '247, 183, 51' },
  { id: 'green', name: 'Green', hex: '#48D17A', rgb: '72, 209, 122' },
  { id: 'teal', name: 'Teal', hex: '#1FBFAE', rgb: '31, 191, 174' },
  { id: 'blue', name: 'Blue', hex: '#5B8DEF', rgb: '91, 141, 239' },
  { id: 'purple', name: 'Purple', hex: '#A855F7', rgb: '168, 85, 247' },
  { id: 'pink', name: 'Pink', hex: '#FF6B9D', rgb: '255, 107, 157' },
  { id: 'red', name: 'Red', hex: '#FF5A5A', rgb: '255, 90, 90' },
];

// The shape of an empty planner. Sections are filled in by later phases.
export function emptyData() {
  return {
    version: SCHEMA_VERSION,
    areas: [],
    goals: [],
    tasks: [],
    habits: [],
    habitLog: {},
    habitTicks: {},
    notes: [],
  };
}

// Shape check so bad or old data cannot crash the app. Used by load() and by import.
// Returns null when the data is usable, or a short reason string when it is not.
export function validatePlanner(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'The data is not an object.';
  if (typeof data.version !== 'number') return 'The data has no version number.';
  if (data.version > SCHEMA_VERSION) return 'This backup was made by a newer version of the app.';
  if (!data.habitLog || typeof data.habitLog !== 'object' || Array.isArray(data.habitLog)) {
    return 'The habit history is missing or damaged.';
  }
  if (data.habitTicks !== undefined && (!data.habitTicks || typeof data.habitTicks !== 'object' || Array.isArray(data.habitTicks))) {
    return 'The habit progress is damaged.';
  }
  if (data.appearance !== undefined) {
    const look = data.appearance;
    if (!look || typeof look !== 'object' || Array.isArray(look)) return 'The appearance settings are damaged.';
    if ((look.title !== undefined && typeof look.title !== 'string')
      || (look.accent !== undefined && typeof look.accent !== 'string')) {
      return 'The appearance settings are damaged.';
    }
  }
  for (const key of ['areas', 'goals', 'tasks', 'habits', 'notes']) {
    if (!Array.isArray(data[key])) return `The ${key} list is missing.`;
    if (data[key].some((item) => !item || typeof item !== 'object' || typeof item.id !== 'string')) {
      return `The ${key} list has a damaged entry.`;
    }
  }
  for (const goal of data.goals) {
    if (goal.metric !== undefined && goal.metric !== null && !validMetric(goal.metric)) {
      return 'A goal\'s number progress is damaged.';
    }
  }
  return null;
}

function isValid(data) {
  return validatePlanner(data) === null;
}

// Returns the saved data, or null when nothing is saved or the data is bad.
export function load() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Could not read saved data:', err);
    return null;
  }
  if (!raw) return null;
  try {
    const data = JSON.parse(raw);
    if (!isValid(data)) return null;
    // Data from a newer app version cannot be read safely.
    if (data.version > SCHEMA_VERSION) {
      console.warn('Saved data is from a newer version of the app:', data.version);
      return null;
    }
    return { ...emptyData(), ...data };
  } catch (err) {
    console.warn('Saved data is not valid JSON:', err);
    return null;
  }
}

// Saves the whole planner object. Returns true on success.
export function save(data) {
  const payload = { ...data, version: SCHEMA_VERSION };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch (err) {
    console.warn('Could not save data:', err);
    return false;
  }
}

// Loads the data (or empty data), runs your change function on it, then saves.
// Returns true when the save worked. Use this for every change in the app.
export function update(mutator) {
  const data = load() ?? emptyData();
  mutator(data);
  return save(data);
}

// Removes all saved data (used by the reset action in Phase 7).
export function clear() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn('Could not clear saved data:', err);
  }
}

// True when there is saved data on this device.
export function hasData() {
  return load() !== null;
}

// Builds a new id. crypto.randomUUID is not on every older phone browser.
export function newId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

/* ---------- Areas and goals (read-only helpers) ---------- */

// Areas in wheel order.
export function sortedAreas(data) {
  return [...data.areas].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function findArea(data, id) {
  return data.areas.find((area) => area.id === id) ?? null;
}

export function findGoal(data, id) {
  return data.goals.find((goal) => goal.id === id) ?? null;
}

export function goalsForArea(data, areaId) {
  return data.goals.filter((goal) => goal.areaId === areaId);
}

// The number tracker of a number goal: { start, target, current, unit }.
// Returns null for a milestone goal, or when the saved tracker is not usable.
function validMetric(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return false;
  if (![m.start, m.target, m.current].every((n) => typeof n === 'number' && Number.isFinite(n))) return false;
  if (m.start === m.target) return false;
  return m.unit === undefined || typeof m.unit === 'string';
}

export function goalMetric(goal) {
  const m = goal?.metric;
  if (!validMetric(m)) return null;
  return { start: m.start, target: m.target, current: m.current, unit: typeof m.unit === 'string' ? m.unit : '' };
}

export function isMetricGoal(goal) {
  return goalMetric(goal) !== null;
}

// Progress of a number from start to target, as 0–100. Works when the target is lower (e.g. losing weight).
export function metricProgress(metric) {
  const span = metric.target - metric.start;
  if (span === 0) return 0;
  const ratio = (metric.current - metric.start) / span;
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100);
}

// How far the current number still is from the target. 0 when the target is reached or passed.
export function metricRemaining(metric) {
  const dir = Math.sign(metric.target - metric.start);
  return Math.max(0, Math.round((metric.target - metric.current) * dir * 100) / 100);
}

// A number with its unit: "£2,400", "85 kg", "12". Unit symbols such as £, $, € go in front.
export function formatMetric(value, unit = '') {
  const num = Number(value);
  const text = Number.isFinite(num) ? num.toLocaleString('en-GB', { maximumFractionDigits: 2 }) : '—';
  const u = String(unit ?? '').trim();
  if (!u) return text;
  return /^[^A-Za-z0-9]+$/.test(u) ? `${u}${text}` : `${text} ${u}`;
}

// Checked milestones / all milestones, as a whole number 0–100.
// Number goals use how far the current number has moved from start to target.
export function goalProgress(goal) {
  const metric = goalMetric(goal);
  if (metric) return metricProgress(metric);
  const milestones = goal.milestones ?? [];
  if (milestones.length === 0) return 0;
  const done = milestones.filter((m) => m.done).length;
  return Math.round((done / milestones.length) * 100);
}

// Average progress of the area's goals, or null when the area has no goals.
export function areaProgress(data, areaId) {
  const goals = goalsForArea(data, areaId);
  if (goals.length === 0) return null;
  const total = goals.reduce((sum, goal) => sum + goalProgress(goal), 0);
  return Math.round(total / goals.length);
}

/* ---------- Habits (read-only helpers) ---------- */

// The days a habit was ticked, as a Set of "YYYY-MM-DD" keys.
export function habitDoneSet(data, habitId) {
  const list = data.habitLog?.[habitId];
  return new Set(Array.isArray(list) ? list : []);
}

// Where the history starts: the habit's creation day, or the earliest ticked day
// if the user back-ticked days before that in the monthly grid.
function habitLowerKey(habit, done) {
  const created = habit.createdAt ? dateKey(new Date(habit.createdAt)) : dateKey();
  let lower = created;
  done.forEach((key) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(key) && key < lower) lower = key;
  });
  return lower;
}

// Current streak: the run of scheduled days done, ending today.
// If today is not done yet (or not a scheduled day), the run ends on the last scheduled day before today.
export function currentStreak(habit, done, today = dateKey()) {
  const days = habit.days ?? [];
  if (days.length === 0) return 0;
  const lower = habitLowerKey(habit, done);
  const scheduled = (key) => days.includes(weekdayOfKey(key));

  let cursor = today;
  if (!(scheduled(cursor) && done.has(cursor))) cursor = shiftDateKey(cursor, -1);

  let count = 0;
  while (cursor >= lower) {
    if (scheduled(cursor)) {
      if (done.has(cursor)) count += 1;
      else break;
    }
    cursor = shiftDateKey(cursor, -1);
  }
  return count;
}

// Best streak: the longest run of scheduled days done in the habit's history.
export function bestStreak(habit, done, today = dateKey()) {
  const days = habit.days ?? [];
  if (days.length === 0) return 0;
  let cursor = habitLowerKey(habit, done);
  let run = 0;
  let best = 0;
  while (cursor <= today) {
    if (days.includes(weekdayOfKey(cursor))) {
      if (done.has(cursor)) {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    cursor = shiftDateKey(cursor, 1);
  }
  return best;
}

/* ---------- Habit targets and parts ---------- */

// What a habit needs to count as done for the day: 1 for a plain habit,
// the daily target for a count habit ("8 glasses a day"), or the number of parts for a parts habit.
export function habitNeed(habit) {
  const parts = Array.isArray(habit.parts) ? habit.parts.filter((part) => part && part.id).length : 0;
  if (parts > 0) return parts;
  const target = Number(habit.target);
  if (Number.isFinite(target) && target >= 2) return Math.floor(Math.min(target, 20));
  return 1;
}

// The ticks a habit can have: part ids for a parts habit, or 0..need-1 for a count habit.
function validTicks(habit) {
  if (Array.isArray(habit.parts) && habit.parts.length > 0) return new Set(habit.parts.map((part) => part.id));
  const set = new Set();
  for (let i = 0; i < habitNeed(habit); i += 1) set.add(i);
  return set;
}

// The ticked parts (or pip numbers) for a habit on a day. A completed day means every tick is in.
export function habitTicksFor(data, habit, key, done = habitDoneSet(data, habit.id)) {
  const need = habitNeed(habit);
  if (need <= 1) return [];
  const valid = validTicks(habit);
  if (done.has(key)) return [...valid];
  const raw = data.habitTicks?.[habit.id]?.[key];
  const list = Array.isArray(raw) ? raw.filter((tick) => valid.has(tick)) : [];
  return list.slice(0, need - 1);
}

// How far a habit is on a day: { need, count, done }. A partial day never reaches need.
export function habitProgress(data, habit, key, done = habitDoneSet(data, habit.id)) {
  const need = habitNeed(habit);
  const isDone = done.has(key);
  const count = isDone ? need : habitTicksFor(data, habit, key, done).length;
  return { need, count, done: isDone };
}

/* ---------- Appearance (title + highlight colour) ---------- */

// The raw title and accent id saved in the data. Either may be empty.
function rawAppearance(data) {
  const a = data && data.appearance && typeof data.appearance === 'object' ? data.appearance : {};
  return {
    title: typeof a.title === 'string' ? a.title : '',
    accent: typeof a.accent === 'string' ? a.accent : '',
  };
}

// The title and accent to show. Empty or unknown values fall back to the defaults.
export function getAppearance(data) {
  const raw = rawAppearance(data);
  const title = raw.title.trim().slice(0, 40) || DEFAULT_TITLE;
  const accent = ACCENTS.find((item) => item.id === raw.accent) || ACCENTS[0];
  return { title, accent };
}

// Saves a change to the appearance settings. patch: { title?, accent? }
export function setAppearance(data, patch) {
  const next = rawAppearance(data);
  if (typeof patch.title === 'string') next.title = patch.title.slice(0, 40);
  if (typeof patch.accent === 'string') next.accent = patch.accent;
  data.appearance = next;
}

// Splits the title for the wheel centre: "Wifey's 2027" -> ["Wifey's", "2027"].
export function titleParts(title) {
  const clean = String(title ?? '').trim() || DEFAULT_TITLE;
  const words = clean.split(/\s+/);
  if (words.length > 1 && /^\d{4}$/.test(words[words.length - 1])) {
    return [words.slice(0, -1).join(' '), words[words.length - 1]];
  }
  return [clean];
}

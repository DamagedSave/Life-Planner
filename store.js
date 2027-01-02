// store.js — data module for Sam's 2027.
// All data lives in localStorage under one key, as a single JSON object.
// Screens read with load(), change data with update(), and save with save().
//
// Example change from a screen:
//   update((data) => { data.tasks.push({ id: newId(), title, done: false }); });

import { dateKey, shiftDateKey, shortDateLabel, weekdayOfKey } from './dates.js';

export const STORAGE_KEY = 'lifePlanner.v1';
export const SCHEMA_VERSION = 1;
export const MAX_AREAS = 8;
export const APP_VERSION = '0.29.0';
export const APP_PHASE = 29;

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

// Food and calories: meals in chart stack order, target limits, and the empty food block.
export const FOOD_MEALS = [
  { id: 'breakfast', name: 'Breakfast' },
  { id: 'lunch', name: 'Lunch' },
  { id: 'dinner', name: 'Dinner' },
  { id: 'snack', name: 'Snacks' },
  { id: 'drinks', name: 'Drinks' },
];
export const FOOD_DEFAULT_TARGET = 2000;
export const FOOD_MIN_TARGET = 500;
export const FOOD_MAX_TARGET = 10000;
export const FOOD_MAX_KCAL = 20000;
export const FOOD_MAX_AMOUNT = 99;

function emptyFood() {
  return { defaultTarget: FOOD_DEFAULT_TARGET, targets: {}, items: [], favourites: [] };
}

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
    food: emptyFood(),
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
      || (look.accent !== undefined && typeof look.accent !== 'string')
      || (look.theme !== undefined && look.theme !== 'dark' && look.theme !== 'light')) {
      return 'The appearance settings are damaged.';
    }
  }
  if (data.lastBackupAt !== undefined && (typeof data.lastBackupAt !== 'number'
    || !Number.isFinite(data.lastBackupAt) || data.lastBackupAt <= 0)) {
    return 'The last backup date is damaged.';
  }
  if (data.food !== undefined && !validFood(data.food)) return 'The food log is damaged.';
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
  for (const habit of data.habits) {
    if (habit.pauses !== undefined && !validHabitPauses(habit.pauses)) {
      return 'A habit\'s pause history is damaged.';
    }
    if (habit.challenge !== undefined && !validChallenge(habit.challenge)) {
      return 'A habit\'s challenge dates are damaged.';
    }
  }
  return null;
}

const HABIT_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Pause history on a habit: [{ start: 'YYYY-MM-DD', end: 'YYYY-MM-DD' | null }].
// An open pause (no end yet) means the habit is paused now. Old habits have none.
function validHabitPauses(pauses) {
  if (!Array.isArray(pauses)) return false;
  let open = 0;
  for (const pause of pauses) {
    if (!pause || typeof pause !== 'object' || Array.isArray(pause)) return false;
    if (typeof pause.start !== 'string' || !HABIT_DATE_RE.test(pause.start)) return false;
    if (pause.end === null || pause.end === undefined) {
      open += 1;
    } else if (typeof pause.end !== 'string' || !HABIT_DATE_RE.test(pause.end) || pause.end < pause.start) {
      return false;
    }
  }
  return open <= 1;
}

// A challenge is a habit with fixed dates: { start, end }, both included.
// Old habits have none. A challenge can be up to 366 days long.
function validChallenge(challenge) {
  if (!challenge || typeof challenge !== 'object' || Array.isArray(challenge)) return false;
  if (typeof challenge.start !== 'string' || !HABIT_DATE_RE.test(challenge.start)) return false;
  if (typeof challenge.end !== 'string' || !HABIT_DATE_RE.test(challenge.end)) return false;
  if (challenge.end < challenge.start) return false;
  return dayDiffKeys(challenge.start, challenge.end) <= 365;
}

const FOOD_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isTargetNumber(value) {
  return typeof value === 'number' && Number.isInteger(value)
    && value >= FOOD_MIN_TARGET && value <= FOOD_MAX_TARGET;
}

// Shape check for the optional food block (old data has none and stays valid).
function validFood(food) {
  if (!food || typeof food !== 'object' || Array.isArray(food)) return false;
  if (!isTargetNumber(food.defaultTarget)) return false;
  const targets = food.targets;
  if (!targets || typeof targets !== 'object' || Array.isArray(targets)) return false;
  if (!Object.entries(targets).every(([key, value]) => FOOD_DATE_RE.test(key) && isTargetNumber(value))) {
    return false;
  }
  if (!Array.isArray(food.items)) return false;
  if (food.favourites !== undefined) {
    if (!Array.isArray(food.favourites)) return false;
    const good = food.favourites.every((fav) => fav && typeof fav === 'object' && !Array.isArray(fav)
      && typeof fav.name === 'string' && fav.name.trim() !== ''
      && typeof fav.kcal === 'number' && Number.isInteger(fav.kcal)
      && fav.kcal >= 1 && fav.kcal <= FOOD_MAX_KCAL
      && FOOD_MEALS.some((meal) => meal.id === fav.meal));
    if (!good) return false;
  }
  return food.items.every((item) => item && typeof item === 'object' && !Array.isArray(item)
    && typeof item.id === 'string' && item.id !== ''
    && FOOD_DATE_RE.test(item.date)
    && FOOD_MEALS.some((meal) => meal.id === item.meal)
    && typeof item.name === 'string' && item.name.trim() !== ''
    && typeof item.kcal === 'number' && Number.isInteger(item.kcal)
    && item.kcal >= 1 && item.kcal <= FOOD_MAX_KCAL
    && (item.amount === undefined || (typeof item.amount === 'number' && Number.isInteger(item.amount)
      && item.amount >= 1 && item.amount <= FOOD_MAX_AMOUNT))
    && (item.createdAt === undefined || typeof item.createdAt === 'number'));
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
  if (m.history !== undefined && (!Array.isArray(m.history) || !m.history.every(validMetricPoint))) return false;
  return m.unit === undefined || typeof m.unit === 'string';
}

const METRIC_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// One saved history point: a date key and the current number on that day.
function validMetricPoint(point) {
  return Boolean(point) && typeof point === 'object' && !Array.isArray(point)
    && typeof point.date === 'string' && METRIC_DATE_RE.test(point.date)
    && typeof point.value === 'number' && Number.isFinite(point.value);
}

export function goalMetric(goal) {
  const m = goal?.metric;
  if (!validMetric(m)) return null;
  return { start: m.start, target: m.target, current: m.current, unit: typeof m.unit === 'string' ? m.unit : '' };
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

// Saved history points for a number goal, oldest first, one value per day.
function cleanMetricHistory(history) {
  const byDate = new Map();
  if (Array.isArray(history)) {
    history.forEach((point) => {
      if (validMetricPoint(point)) byDate.set(point.date, { date: point.date, value: point.value });
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// History for a number goal's chart. With nothing saved yet it starts at the
// starting value on the goal's creation day and ends at the current value today.
export function metricHistory(goal, today = dateKey()) {
  const m = goal?.metric;
  if (!validMetric(m)) return [];
  const saved = cleanMetricHistory(m.history);
  if (saved.length > 0) return saved;
  const createdKey = typeof goal.createdAt === 'number' && Number.isFinite(goal.createdAt)
    ? dateKey(new Date(goal.createdAt)) : today;
  const startKey = createdKey <= today ? createdKey : today;
  if (startKey === today) return [{ date: today, value: m.current }];
  return [{ date: startKey, value: m.start }, { date: today, value: m.current }];
}

// Saves a new current number and adds one history point for today.
// A second save on the same day replaces that day's point.
export function recordMetricPoint(goal, value, today = dateKey()) {
  const m = goal?.metric;
  if (!validMetric(m) || typeof value !== 'number' || !Number.isFinite(value)) return false;
  const points = metricHistory(goal, today).filter((point) => point.date !== today);
  points.push({ date: today, value });
  points.sort((a, b) => a.date.localeCompare(b.date));
  m.history = points;
  m.current = value;
  return true;
}

// Applies a fresh tracker from the goal form, keeping the saved history and
// adding today's point when the current number changed.
export function applyGoalMetric(goal, fresh, today = dateKey()) {
  const old = goal ? goalMetric(goal) : null;
  const saved = old && Array.isArray(goal.metric.history) ? goal.metric.history : undefined;
  if (old && old.current !== fresh.current) {
    const holder = { metric: { ...fresh, ...(saved ? { history: saved } : {}) } };
    recordMetricPoint(holder, fresh.current, today);
    return holder.metric;
  }
  return { ...fresh, ...(saved ? { history: saved } : {}) };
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

// Pauses saved on a habit, oldest first. Each pause is { start, end }; end is
// null while the habit is still paused.
export function habitPauses(habit) {
  return Array.isArray(habit?.pauses) ? habit.pauses.filter((pause) => pause && pause.start) : [];
}

// True while the habit is paused (Pause tapped, Resume not tapped yet).
export function habitIsPaused(habit) {
  return habitPauses(habit).some((pause) => !pause.end);
}

// True when the date falls inside a pause. Paused days act like rest days:
// they never break a streak and are left out of done rates.
export function habitPausedOn(habit, key) {
  return habitPauses(habit).some((pause) => key >= pause.start && (!pause.end || key <= pause.end));
}

// Whole days from one date key to another (to - from).
function dayDiffKeys(from, to) {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

// A challenge is a habit with a fixed date range: { start, end }, both included.
export function isChallenge(habit) {
  return Boolean(habit && habit.challenge
    && typeof habit.challenge.start === 'string' && typeof habit.challenge.end === 'string');
}

// Challenge numbers for a day: status (upcoming / active / finished), the
// countdown, and the done rate over scheduled days so far. While active it
// counts from the start date to today; once finished it covers the whole run.
// Rest days and paused days are left out, as for habits.
export function challengeStats(habit, data, today = dateKey()) {
  if (!isChallenge(habit)) return null;
  const { start, end } = habit.challenge;
  const status = today < start ? 'upcoming' : today > end ? 'finished' : 'active';
  const total = dayDiffKeys(start, end) + 1;
  const done = habitDoneSet(data, habit.id);
  const days = habit.days ?? [];
  let scheduled = 0;
  let count = 0;
  if (status !== 'upcoming') {
    const lastKey = status === 'active' ? today : end;
    let cursor = start;
    let guard = 0;
    while (cursor <= lastKey && cursor <= end && guard < 400) {
      if (days.includes(weekdayOfKey(cursor)) && !habitPausedOn(habit, cursor)) {
        scheduled += 1;
        if (done.has(cursor)) count += 1;
      }
      cursor = shiftDateKey(cursor, 1);
      guard += 1;
    }
  }
  const day = status === 'upcoming' ? 0 : status === 'finished' ? total : dayDiffKeys(start, today) + 1;
  const daysLeft = status === 'active' ? dayDiffKeys(today, end) : 0;
  return {
    start,
    end,
    status,
    total,
    day,
    daysLeft,
    done: count,
    scheduled,
    percent: scheduled > 0 ? Math.round((count / scheduled) * 100) : 0,
  };
}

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
  const scheduled = (key) => days.includes(weekdayOfKey(key)) && !habitPausedOn(habit, key);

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
    if (days.includes(weekdayOfKey(cursor)) && !habitPausedOn(habit, cursor)) {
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

// Done rate for the current calendar month: scheduled days from the 1st (or the
// day the habit started, if later) up to today. Rest days and paused days are
// left out. percent is null when there were no scheduled days yet.
export function habitMonthRate(habit, data, today = dateKey()) {
  const done = habitDoneSet(data, habit.id);
  const days = habit.days ?? [];
  const firstKey = `${today.slice(0, 8)}01`;
  const lower = habitLowerKey(habit, done);
  const startKey = lower > firstKey ? lower : firstKey;
  let scheduled = 0;
  let count = 0;
  let cursor = startKey;
  let guard = 0;
  while (cursor <= today && guard < 40) {
    if (days.includes(weekdayOfKey(cursor)) && !habitPausedOn(habit, cursor)) {
      scheduled += 1;
      if (done.has(cursor)) count += 1;
    }
    cursor = shiftDateKey(cursor, 1);
    guard += 1;
  }
  return { done: count, scheduled, percent: scheduled > 0 ? Math.round((count / scheduled) * 100) : null };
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

// The raw title, accent id and theme saved in the data. Any may be empty.
function rawAppearance(data) {
  const a = data && data.appearance && typeof data.appearance === 'object' ? data.appearance : {};
  return {
    title: typeof a.title === 'string' ? a.title : '',
    accent: typeof a.accent === 'string' ? a.accent : '',
    theme: a.theme === 'dark' || a.theme === 'light' ? a.theme : '',
  };
}

// The title, accent and theme to show. Empty or unknown values fall back to the defaults.
export function getAppearance(data) {
  const raw = rawAppearance(data);
  const title = raw.title.trim().slice(0, 40) || DEFAULT_TITLE;
  const accent = ACCENTS.find((item) => item.id === raw.accent) || ACCENTS[0];
  const theme = raw.theme === 'light' ? 'light' : 'dark';
  return { title, accent, theme };
}

// Saves a change to the appearance settings. patch: { title?, accent?, theme? }
export function setAppearance(data, patch) {
  const next = rawAppearance(data);
  if (typeof patch.title === 'string') next.title = patch.title.slice(0, 40);
  if (typeof patch.accent === 'string') next.accent = patch.accent;
  if (patch.theme === 'dark' || patch.theme === 'light') next.theme = patch.theme;
  if (!next.theme) delete next.theme;
  data.appearance = next;
}

/* ---------- Backup reminder helpers ---------- */

// When a backup file was last exported (ms time), or null when none was saved yet.
export function lastBackupAt(data) {
  const value = data?.lastBackupAt;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

// Records the time of a backup file export.
export function setLastBackup(data, time = Date.now()) {
  data.lastBackupAt = time;
}

// How long ago the last backup was made: "never", "today", "yesterday" or "12 days ago".
export function lastBackupAgo(data, today = dateKey()) {
  const at = lastBackupAt(data);
  if (at === null) return 'never';
  const days = dayDiffKeys(dateKey(new Date(at)), today);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

/* ---------- Food and calories ---------- */

// The food block, filled with defaults when missing (old data and old backups).
function foodBlock(data) {
  const food = data?.food;
  if (food && typeof food === 'object' && !Array.isArray(food)) return food;
  return emptyFood();
}

// The food block made safe to write to: missing parts get their empty values.
function ensureFood(data) {
  if (!data.food || typeof data.food !== 'object' || Array.isArray(data.food)) data.food = emptyFood();
  const food = data.food;
  if (!food.targets || typeof food.targets !== 'object' || Array.isArray(food.targets)) food.targets = {};
  if (!Array.isArray(food.items)) food.items = [];
  if (!Array.isArray(food.favourites)) food.favourites = [];
  if (!isTargetNumber(food.defaultTarget)) food.defaultTarget = FOOD_DEFAULT_TARGET;
  return food;
}

// The default daily target from Settings.
export function foodDefaultTarget(data) {
  const value = foodBlock(data).defaultTarget;
  return isTargetNumber(value) ? value : FOOD_DEFAULT_TARGET;
}

// The target for one day: the day's own saved target, or the default when it has none yet.
export function foodDayTarget(data, date) {
  const saved = foodBlock(data).targets?.[date];
  return isTargetNumber(saved) ? saved : foodDefaultTarget(data);
}

// The food items for one day, oldest first.
export function foodDayItems(data, date) {
  const items = Array.isArray(data?.food?.items) ? data.food.items : [];
  return items.filter((item) => item.date === date)
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

// How many of the item were eaten: the saved amount, or 1 when missing (older items).
export function foodItemAmount(item) {
  const value = item?.amount;
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= FOOD_MAX_AMOUNT ? value : 1;
}

// Calories for one saved row: kcal each × amount.
export function foodItemKcal(item) {
  return (Number.isFinite(item?.kcal) ? item.kcal : 0) * foodItemAmount(item);
}

// Total calories for one day.
export function foodDayTotal(data, date) {
  return foodDayItems(data, date).reduce((sum, item) => sum + foodItemKcal(item), 0);
}

// Calories per meal for one day: { breakfast, lunch, dinner, snack }.
export function foodMealTotals(data, date) {
  const totals = {};
  FOOD_MEALS.forEach((meal) => { totals[meal.id] = 0; });
  foodDayItems(data, date).forEach((item) => {
    if (totals[item.meal] !== undefined) totals[item.meal] += foodItemKcal(item);
  });
  return totals;
}

// One day against its target: { used, target, left, over }. Only one of left / over is above zero.
export function foodDayStatus(data, date) {
  const used = foodDayTotal(data, date);
  const target = foodDayTarget(data, date);
  return { used, target, left: Math.max(0, target - used), over: Math.max(0, used - target) };
}

// Adds a food item. The first food on a day saves the current default as that day's target,
// so later changes to the default never rewrite historic days.
export function addFoodItem(data, item) {
  const food = ensureFood(data);
  food.items.push(item);
  if (!isTargetNumber(food.targets[item.date])) food.targets[item.date] = food.defaultTarget;
}

// Saves one day's own target. Returns false when the number is out of range.
export function setFoodDayTarget(data, date, value) {
  if (!isTargetNumber(value)) return false;
  ensureFood(data).targets[date] = value;
  return true;
}

// Saves the default daily target from Settings. Days with their own target do not change.
export function setFoodDefaultTarget(data, value) {
  if (!isTargetNumber(value)) return false;
  ensureFood(data).defaultTarget = value;
  return true;
}

// Recent foods for the quick-add chips: newest first, one per name (last calories and meal kept).
export function recentFoods(data, limit = 8) {
  const items = Array.isArray(data?.food?.items) ? [...data.food.items] : [];
  items.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  const seen = new Set();
  const list = [];
  for (const item of items) {
    const key = item.name.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ name: item.name, kcal: item.kcal, meal: item.meal });
    if (list.length >= limit) break;
  }
  return list;
}

// Favourite foods saved by the user, in saved order. Empty for old data.
export function favouriteFoods(data) {
  const list = foodBlock(data).favourites;
  if (!Array.isArray(list)) return [];
  return list
    .filter((fav) => fav && typeof fav === 'object' && typeof fav.name === 'string')
    .map((fav) => ({ name: fav.name, kcal: fav.kcal, meal: fav.meal }));
}

// True when a favourite with this name (ignoring capitals and extra spaces) is saved.
export function isFavouriteFood(data, name) {
  const key = foodNameKey(name);
  if (!key) return false;
  return favouriteFoods(data).some((fav) => foodNameKey(fav.name) === key);
}

// Adds a favourite (same name is replaced), or removes it when it is already saved.
// Returns true when the food is now a favourite, false when it was removed.
// Callers check the name, calories and meal before calling this.
export function toggleFavouriteFood(data, entry) {
  const food = ensureFood(data);
  const name = String(entry?.name ?? '').trim().replace(/\s+/g, ' ');
  const key = foodNameKey(name);
  const index = food.favourites.findIndex((fav) => foodNameKey(fav?.name) === key);
  if (index >= 0) {
    food.favourites.splice(index, 1);
    return false;
  }
  food.favourites.push({ name, kcal: entry.kcal, meal: entry.meal });
  return true;
}

// All food ever logged as CSV text, one row per item, oldest day first.
// Columns: Date, Meal, Food, Amount, Calories each, Total calories.
export function foodCsv(data) {
  const items = Array.isArray(data?.food?.items) ? [...data.food.items] : [];
  items.sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const cell = (value) => {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  const mealName = (id) => FOOD_MEALS.find((meal) => meal.id === id)?.name ?? id;
  const rows = [['Date', 'Meal', 'Food', 'Amount', 'Calories each', 'Total calories']];
  items.forEach((item) => {
    rows.push([item.date, mealName(item.meal), item.name, foodItemAmount(item), item.kcal, foodItemKcal(item)]);
  });
  return `${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

/* ---------- Food breakdown (read-only helpers) ---------- */

// The date keys for a range ending today, oldest first: the last `range` days including today.
export function foodRangeDays(range, today = dateKey()) {
  const count = Math.max(1, Math.floor(Number(range)) || 1);
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) keys.push(shiftDateKey(today, -i));
  return keys;
}

// Name key for grouping the same food: ignores capitals and extra spaces.
function foodNameKey(name) {
  return String(name ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

// Share of the budget as a fraction (0 when the budget is zero).
function foodShare(kcal, budget) {
  return budget > 0 ? kcal / budget : 0;
}

// Totals for a range of days (oldest first). Only days with food count.
export function foodRangeSummary(data, keys) {
  let budget = 0;
  let spent = 0;
  let loggedDays = 0;
  keys.forEach((key) => {
    const items = foodDayItems(data, key);
    if (items.length === 0) return;
    loggedDays += 1;
    budget += foodDayTarget(data, key);
    spent += items.reduce((sum, item) => sum + foodItemKcal(item), 0);
  });
  return {
    budget,
    spent,
    left: Math.max(0, budget - spent),
    over: Math.max(0, spent - budget),
    loggedDays,
    totalDays: keys.length,
    average: loggedDays ? Math.round(spent / loggedDays) : 0,
  };
}

// Calories per meal for a range, biggest first. Meals with no food are left out.
export function foodMealBreakdown(data, keys) {
  const totals = {};
  FOOD_MEALS.forEach((meal) => { totals[meal.id] = { kcal: 0, items: 0 }; });
  keys.forEach((key) => {
    foodDayItems(data, key).forEach((item) => {
      if (!totals[item.meal]) return;
      totals[item.meal].kcal += foodItemKcal(item);
      totals[item.meal].items += 1;
    });
  });
  const budget = foodRangeSummary(data, keys).budget;
  return FOOD_MEALS
    .map((meal, order) => ({ id: meal.id, name: meal.name, order, kcal: totals[meal.id].kcal, items: totals[meal.id].items }))
    .filter((row) => row.kcal > 0)
    .sort((a, b) => b.kcal - a.kcal || a.order - b.order)
    .map((row) => ({ meal: row.id, name: row.name, kcal: row.kcal, items: row.items, share: foodShare(row.kcal, budget) }));
}

// Top foods for a range, up to `limit` per meal, biggest first.
// Names are grouped ignoring capitals and extra spaces; the newest spelling is shown.
export function foodTopFoods(data, keys, limit = 5) {
  const budget = foodRangeSummary(data, keys).budget;
  const rangeSet = new Set(keys);
  const items = Array.isArray(data?.food?.items) ? data.food.items : [];
  const rowsByMeal = {};
  FOOD_MEALS.forEach((meal) => { rowsByMeal[meal.id] = new Map(); });

  // Newest first, so the first spelling seen for a name is the one shown.
  items.filter((item) => rangeSet.has(item.date))
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    .forEach((item) => {
      const rows = rowsByMeal[item.meal];
      const key = foodNameKey(item.name);
      if (!rows || !key) return;
      const row = rows.get(key) || { name: item.name.trim().replace(/\s+/g, ' '), kcal: 0, times: 0 };
      row.kcal += foodItemKcal(item);
      row.times += 1;
      rows.set(key, row);
    });

  const out = {};
  FOOD_MEALS.forEach((meal) => {
    out[meal.id] = [...rowsByMeal[meal.id].values()]
      .sort((a, b) => b.kcal - a.kcal || b.times - a.times || a.name.localeCompare(b.name))
      .slice(0, limit)
      .map((row) => ({ ...row, share: foodShare(row.kcal, budget) }));
  });
  return out;
}

// Day rows for a range, newest first: { date, used, target, left, over, logged }.
export function foodRangeDayRows(data, keys) {
  return [...keys].reverse().map((date) => {
    const items = foodDayItems(data, date);
    const used = items.reduce((sum, item) => sum + foodItemKcal(item), 0);
    const target = foodDayTarget(data, date);
    return {
      date,
      used,
      target,
      left: Math.max(0, target - used),
      over: Math.max(0, used - target),
      logged: items.length > 0,
    };
  });
}

/* ---------- Weekly review (read-only helpers + note template) ---------- */

// A window label for a date range: "25–31 Dec", "27 Dec – 2 Jan", "28 Dec 2026 – 3 Jan 2027".
export function weekRangeText(startKey, endKey) {
  const startLabel = shortDateLabel(startKey);
  const endLabel = shortDateLabel(endKey);
  if (!startLabel || !endLabel) return '';
  const [sd, sm] = startLabel.split(' ');
  const [ed, em] = endLabel.split(' ');
  const sy = startKey.slice(0, 4);
  const ey = endKey.slice(0, 4);
  if (sy !== ey) return `${sd} ${sm} ${sy} – ${ed} ${em} ${ey}`;
  if (sm === em) return `${sd}–${ed} ${em}`;
  return `${sd} ${sm} – ${ed} ${em}`;
}

// The date keys from start to end, both included.
function rangeDateKeys(startKey, endKey) {
  const keys = [];
  let cursor = startKey;
  let guard = 0;
  while (cursor <= endKey && guard < 400) {
    keys.push(cursor);
    cursor = shiftDateKey(cursor, 1);
    guard += 1;
  }
  return keys;
}

// Numbers for the weekly review over an inclusive window: tasks completed,
// habit days done out of scheduled days, and food totals for logged days.
export function weekReviewStats(data, startKey, endKey) {
  const keys = rangeDateKeys(startKey, endKey);
  const inRange = (key) => typeof key === 'string' && key >= startKey && key <= endKey;
  const tasksDone = data.tasks.filter((task) => task.done && inRange(task.completedOn)).length;

  const habits = data.habits.map((habit) => {
    const done = habitDoneSet(data, habit.id);
    const days = habit.days ?? [];
    const challenge = isChallenge(habit) ? habit.challenge : null;
    const createdKey = challenge
      ? challenge.start
      : (typeof habit.createdAt === 'number' && Number.isFinite(habit.createdAt)
        ? dateKey(new Date(habit.createdAt)) : startKey);
    let scheduled = 0;
    let count = 0;
    keys.forEach((key) => {
      if (key < createdKey) return;
      if (challenge && key > challenge.end) return;
      if (!days.includes(weekdayOfKey(key)) || habitPausedOn(habit, key)) return;
      scheduled += 1;
      if (done.has(key)) count += 1;
    });
    return { name: habit.name, done: count, scheduled };
  }).filter((row) => row.scheduled > 0);
  const habitDone = habits.reduce((sum, row) => sum + row.done, 0);
  const habitScheduled = habits.reduce((sum, row) => sum + row.scheduled, 0);

  const food = foodRangeSummary(data, keys);
  return {
    startKey,
    endKey,
    keys,
    tasksDone,
    habits,
    habitDone,
    habitScheduled,
    habitPercent: habitScheduled > 0 ? Math.round((habitDone / habitScheduled) * 100) : null,
    foodLoggedDays: food.loggedDays,
    foodSpent: food.spent,
    foodBudget: food.budget,
    foodLeft: food.left,
    foodOver: food.over,
    foodAverage: food.average,
  };
}

// A ready-to-edit note for the last 7 days including today.
export function weeklyReviewTemplate(data, today = dateKey()) {
  const endKey = today;
  const startKey = shiftDateKey(today, -6);
  const label = weekRangeText(startKey, endKey);
  const stats = weekReviewStats(data, startKey, endKey);
  const num = (value) => Number(value).toLocaleString('en-GB');
  const dayCount = (n) => `${n} day${n === 1 ? '' : 's'}`;
  const lines = [];

  lines.push(`Last 7 days: ${label}`, '');
  lines.push('Tasks');
  lines.push(`• ${stats.tasksDone} done`, '');
  lines.push('Habits');
  if (stats.habits.length === 0) {
    lines.push(data.habits.length > 0 ? '• No scheduled habit days in these 7 days' : '• No habits yet');
  } else {
    stats.habits.forEach((row) => lines.push(`• ${row.name}: ${row.done} of ${dayCount(row.scheduled)}`));
    lines.push(`• All habits: ${stats.habitDone} of ${stats.habitScheduled} scheduled ${stats.habitScheduled === 1 ? 'day' : 'days'} (${stats.habitPercent}%)`);
  }
  lines.push('', 'Food');
  if (stats.foodLoggedDays === 0) {
    lines.push('• No food logged in these 7 days');
  } else {
    lines.push(`• ${stats.foodLoggedDays} of 7 days logged`);
    lines.push(`• Average ${num(stats.foodAverage)} kcal per logged day`);
    const budgetNote = stats.foodOver > 0 ? `${num(stats.foodOver)} over` : `${num(stats.foodLeft)} left`;
    lines.push(`• ${num(stats.foodSpent)} of ${num(stats.foodBudget)} kcal budget (${budgetNote})`);
  }
  lines.push('', 'What went well?', '', "What is next week's focus?", '');

  return {
    title: `Week in review · ${label}`,
    body: lines.join('\n'),
    label,
    reviewStart: startKey,
    reviewEnd: endKey,
  };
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

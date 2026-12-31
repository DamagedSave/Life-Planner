// habits.js — the Habits tab: habit cards, streaks and the monthly grid.
// Route handled here: #/habits

import {
  load, update, newId, sortedAreas, findArea, habitDoneSet, currentStreak, bestStreak,
  habitNeed, habitProgress, habitTicksFor, habitMonthRate, habitIsPaused, habitPausedOn,
  isChallenge, challengeStats, weekRangeText,
} from './store.js';
import {
  icons, esc, openDialog, closeDialog, confirmDialog, showSaveError,
  dateField, readDateField, mountDateField,
} from './ui.js';
import { dateKey, shiftDateKey, weekdayOfKey, shortDateLabel } from './dates.js';
import { render } from './app.js';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const PICKER_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon … Sun for pickers and labels
const MONTH_NAMES_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function scheduleLabel(days = []) {
  const sorted = [...new Set(days)].sort((a, b) => PICKER_ORDER.indexOf(a) - PICKER_ORDER.indexOf(b));
  if (sorted.length === 7) return 'Every day';
  if (sorted.length === 0) return 'No days set';
  return sorted.map((day) => DAY_NAMES[day]).join(', ');
}

function dayWord(n) {
  return `${n} day${n === 1 ? '' : 's'}`;
}

/* ---------- Habit cards ---------- */

// Today's count pips (count habit) or named part chips (parts habit). Empty for plain habits and rest days.
function habitExtra(habit, data, today, scheduledToday, done) {
  const need = habitNeed(habit);
  if (need <= 1 || !scheduledToday) return '';
  const prog = habitProgress(data, habit, today, done);
  const count = prog.count;
  const countLabel = `<span class="habit-count">${count} of ${need}</span>`;

  if (habit.parts?.length) {
    const ticked = new Set(habitTicksFor(data, habit, today, done));
    const chips = habit.parts.map((part) => {
      const on = ticked.has(part.id);
      return `<button type="button" class="habit-part${on ? ' on' : ''}" data-habit-part="${esc(habit.id)}" data-part="${esc(part.id)}" aria-pressed="${on}"><span class="habit-part-check" aria-hidden="true">${icons.check}</span><span class="habit-part-name">${esc(part.name)}</span></button>`;
    }).join('');
    return `
      <div class="habit-parts" role="group" aria-label="${esc(habit.name)} parts for today">
        ${chips}
        ${countLabel}
      </div>`;
  }

  let pips = '';
  for (let i = 0; i < need; i += 1) {
    const on = i < count;
    const pipLabel = on ? `Lower to ${i} of ${need}` : `Tick ${i + 1} of ${need}`;
    pips += `<button type="button" class="habit-pip${on ? ' on' : ''}" data-habit-pip="${esc(habit.id)}" data-pip="${i}" aria-pressed="${on}" aria-label="${pipLabel}: ${esc(habit.name)}"></button>`;
  }
  return `
    <div class="habit-pips" role="group" aria-label="${esc(habit.name)} count for today">
      <span class="habit-pips-row">${pips}</span>
      ${countLabel}
    </div>`;
}

// Tick button, Resume button or Rest day label at the top right of a card.
function todayControl(habit, { paused, scheduledToday, doneToday, need, isParts, upcomingLabel = '' }) {
  if (paused) return `<button type="button" class="habit-resume-btn" data-habit-resume="${esc(habit.id)}" aria-label="Resume ${esc(habit.name)}">Resume</button>`;
  if (upcomingLabel) return `<span class="habit-rest">${esc(upcomingLabel)}</span>`;
  if (!scheduledToday) return '<span class="habit-rest">Rest day</span>';
  let actionLabel = doneToday ? 'Mark as not done today' : 'Mark as done today';
  if (need > 1) {
    if (doneToday) actionLabel = 'Clear today';
    else actionLabel = isParts ? 'Mark all parts done today' : 'Tick one more for today';
  }
  return `<button type="button" class="check-btn habit-today-btn" role="checkbox" aria-checked="${doneToday}" data-habit-today="${esc(habit.id)}" aria-label="${actionLabel}: ${esc(habit.name)}"><span class="check-box">${icons.check}</span></button>`;
}

function habitCard(habit, data, today) {
  const done = habitDoneSet(data, habit.id);
  const days = habit.days ?? [];
  const paused = habitIsPaused(habit);
  const scheduledToday = days.includes(weekdayOfKey(today)) && !habitPausedOn(habit, today);
  const doneToday = done.has(today);
  const current = currentStreak(habit, done, today);
  const best = bestStreak(habit, done, today);
  const area = habit.areaId ? findArea(data, habit.areaId) : null;
  const meta = `${scheduleLabel(days)}${area ? ` · ${area.icon} ${area.name}` : ''}`;
  const need = habitNeed(habit);
  const isParts = Boolean(habit.parts?.length);
  const rate = habitMonthRate(habit, data, today);
  const rateText = rate.percent == null
    ? 'No scheduled days yet this month'
    : `${rate.done} of ${rate.scheduled} scheduled ${rate.scheduled === 1 ? 'day' : 'days'} · ${rate.percent}%`;
  const control = todayControl(habit, { paused, scheduledToday, doneToday, need, isParts });

  return `
    <section class="card habit-card${paused ? ' habit-paused' : ''}" data-habit-card="${esc(habit.id)}">
      <div class="habit-top">
        <button type="button" class="habit-open" data-habit-edit="${esc(habit.id)}">
          <div class="habit-name-row"><h2 class="habit-name">${esc(habit.name)}</h2>${paused ? '<span class="habit-paused-badge">Paused</span>' : ''}</div>
          <p class="habit-meta">${esc(meta)}</p>
        </button>
        ${control}
      </div>
      ${paused ? '' : habitExtra(habit, data, today, scheduledToday, done)}
      <div class="habit-streaks">
        <span class="streak">🔥 ${dayWord(current)}</span>
        <span class="streak-dim">Best: ${dayWord(best)}</span>
      </div>
      <div class="habit-foot">
        <p class="habit-rate">${esc(rateText)}</p>
        ${paused ? '' : `<button type="button" class="habit-pause-btn" data-habit-pause="${esc(habit.id)}" aria-label="Pause ${esc(habit.name)}">Pause</button>`}
      </div>
    </section>`;
}

/* ---------- Challenge cards ---------- */

function challengeCard(habit, data, today) {
  const stats = challengeStats(habit, data, today);
  const done = habitDoneSet(data, habit.id);
  const days = habit.days ?? [];
  const paused = habitIsPaused(habit);
  const active = stats.status === 'active';
  const upcoming = stats.status === 'upcoming';
  const scheduledToday = active && days.includes(weekdayOfKey(today)) && !habitPausedOn(habit, today);
  const doneToday = done.has(today);
  const current = currentStreak(habit, done, today);
  const best = bestStreak(habit, done, today);
  const area = habit.areaId ? findArea(data, habit.areaId) : null;
  const range = stats.start === stats.end ? shortDateLabel(stats.start) : weekRangeText(stats.start, stats.end);
  const meta = `${scheduleLabel(days)} · ${range}${area ? ` · ${area.icon} ${area.name}` : ''}`;
  const need = habitNeed(habit);
  const isParts = Boolean(habit.parts?.length);
  const control = todayControl(habit, {
    paused, scheduledToday, doneToday, need, isParts,
    upcomingLabel: upcoming ? 'Upcoming' : '',
  });

  let line;
  if (upcoming) line = `Starts ${shortDateLabel(stats.start)} · ${dayWord(stats.total)}`;
  else if (stats.daysLeft > 0) line = `Day ${stats.day} of ${stats.total} · ${dayWord(stats.daysLeft)} left`;
  else line = `Day ${stats.total} of ${stats.total} · Last day`;

  let rateText;
  if (upcoming) rateText = 'Not started yet';
  else if (stats.scheduled === 0) rateText = 'No scheduled days yet';
  else rateText = `${stats.done} of ${stats.scheduled} scheduled ${stats.scheduled === 1 ? 'day' : 'days'} done`;

  return `
    <section class="card habit-card challenge-card${paused ? ' habit-paused' : ''}" data-habit-card="${esc(habit.id)}" data-challenge="1">
      <div class="habit-top">
        <button type="button" class="habit-open" data-habit-edit="${esc(habit.id)}">
          <div class="habit-name-row"><h2 class="habit-name">${esc(habit.name)}</h2><span class="habit-challenge-badge">Challenge</span>${paused ? '<span class="habit-paused-badge">Paused</span>' : ''}</div>
          <p class="habit-meta">${esc(meta)}</p>
        </button>
        ${control}
      </div>
      ${!paused && active ? habitExtra(habit, data, today, scheduledToday, done) : ''}
      <div class="challenge-progress">
        <div class="challenge-line">
          <span class="challenge-count">${esc(line)}</span>
          <span class="challenge-pct">${stats.percent}%</span>
        </div>
        <span class="challenge-bar" aria-hidden="true"><span class="challenge-fill" style="width:${stats.percent}%"></span></span>
        <p class="habit-rate">${esc(rateText)}</p>
      </div>
      <div class="habit-foot">
        <span class="habit-rate"><span aria-hidden="true">🔥</span> ${dayWord(current)} · Best: ${dayWord(best)}</span>
        ${paused ? '' : `<button type="button" class="habit-pause-btn" data-habit-pause="${esc(habit.id)}" aria-label="Pause ${esc(habit.name)}">Pause</button>`}
      </div>
    </section>`;
}

function finishedChallengeRow(habit, data, today) {
  const stats = challengeStats(habit, data, today);
  const range = stats.start === stats.end ? shortDateLabel(stats.start) : weekRangeText(stats.start, stats.end);
  const result = stats.scheduled > 0
    ? `${stats.done} of ${stats.scheduled} ${stats.scheduled === 1 ? 'day' : 'days'} · ${stats.percent}%`
    : 'No scheduled days';
  return `
    <button type="button" class="challenge-finished-row" data-habit-edit="${esc(habit.id)}" aria-label="${esc(habit.name)}: ${esc(result)}. Open to see or delete.">
      <span class="challenge-finished-name">${esc(habit.name)}</span>
      <span class="challenge-finished-meta">${esc(range)} · ${esc(result)}</span>
    </button>`;
}

/* ---------- This month grid ---------- */

export function monthGrid(habits, data, year, month, today) {
  // Challenges join the grid only while they run; finished and upcoming ones
  // live in the Challenges section instead.
  const shown = habits.filter((habit) => !isChallenge(habit) || challengeStats(habit, data, today).status === 'active');
  if (shown.length === 0) return '';
  const totalDays = new Date(year, month + 1, 0).getDate();
  const dayKeys = Array.from({ length: totalDays }, (_, i) => dateKey(new Date(year, month, i + 1)));

  const headCells = dayKeys.map((key, i) =>
    `<th class="day-num${key === today ? ' is-today' : ''}" scope="col">${i + 1}</th>`).join('');

  const rows = shown.map((habit) => {
    const done = habitDoneSet(data, habit.id);
    const days = habit.days ?? [];
    const challenge = isChallenge(habit) ? habit.challenge : null;
    const cells = dayKeys.map((key) => {
      const scheduled = days.includes(weekdayOfKey(key));
      const paused = habitPausedOn(habit, key);
      const inRange = !challenge || (key >= challenge.start && key <= challenge.end);
      const isFuture = key > today;
      const isDone = done.has(key);
      const prog = scheduled && inRange && !paused && !isFuture && !isDone ? habitProgress(data, habit, key, done) : null;
      const isPartial = Boolean(prog && prog.count > 0);
      let cls = 'hcell';
      if (!scheduled || paused || !inRange) cls += ' off';
      else if (isFuture) cls += ' future';
      else if (isDone) cls += ' done';
      else if (isPartial) cls += ' partial';
      if (key === today && scheduled && !paused && inRange) cls += ' today';
      const disabled = !scheduled || paused || !inRange || isFuture;
      const state = paused ? 'paused' : !inRange ? 'outside challenge' : !scheduled ? 'not scheduled' : isFuture ? 'future day' : isDone ? 'done' : isPartial ? `${prog.count} of ${prog.need} done` : 'not done';
      return `<td><button type="button" class="${cls}" data-habit-cell="${esc(habit.id)}" data-date="${key}" aria-label="${esc(habit.name)}, ${key}: ${state}"${disabled ? ' disabled' : ''}></button></td>`;
    }).join('');
    return `<tr><th class="habit-col" scope="row">${esc(habit.name)}</th>${cells}</tr>`;
  }).join('');

  return `
    <section class="card" aria-label="This month habit grid">
      <div class="card-head">
        <h2 class="card-title">This month</h2>
        <span class="card-count">${MONTH_NAMES_LONG[month]} ${year}</span>
      </div>
      <div class="habit-grid-wrap">
        <table class="habit-grid">
          <thead>
            <tr><th class="habit-col" scope="col"><span class="sr-only">Habit</span></th>${headCells}</tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
}

// Habits in the order shown today: 1) scheduled today, not done, 2) scheduled
// today, done, 3) rest day, 4) paused. The saved order stays inside each group.
export function habitsForToday(habits, data, today) {
  const weekday = weekdayOfKey(today);
  return habits
    .map((habit, index) => {
      const paused = habitIsPaused(habit);
      const scheduled = !paused && (habit.days ?? []).includes(weekday);
      const done = scheduled && habitDoneSet(data, habit.id).has(today);
      const group = paused ? 3 : !scheduled ? 2 : done ? 1 : 0;
      return { habit, index, group };
    })
    .sort((a, b) => a.group - b.group || a.index - b.index)
    .map((entry) => entry.habit);
}

// The month grid keeps its place across redraws: saved before a tick, put back after.
let savedGridScroll = null;

export function rememberMonthGridScroll(root) {
  const wrap = root.querySelector('.habit-grid-wrap');
  if (wrap) savedGridScroll = wrap.scrollLeft;
}

// Open the grid with today at the right edge (8 px in), unless a saved spot exists.
export function applyMonthGridScroll(root) {
  const wrap = root.querySelector('.habit-grid-wrap');
  if (!wrap) return;
  if (savedGridScroll != null) {
    wrap.scrollLeft = savedGridScroll;
    savedGridScroll = null;
    return;
  }
  const todayCell = wrap.querySelector('th.day-num.is-today');
  if (!todayCell) return;
  const wrapRect = wrap.getBoundingClientRect();
  const cellRect = todayCell.getBoundingClientRect();
  const rightInContent = cellRect.right - wrapRect.left + wrap.scrollLeft;
  const max = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
  wrap.scrollLeft = Math.min(max, Math.max(0, rightInContent - wrap.clientWidth + 8));
}

function cardPositions(root) {
  const map = new Map();
  root.querySelectorAll('.habit-list [data-habit-card]').forEach((card) => {
    map.set(card.dataset.habitCard, card.getBoundingClientRect());
  });
  return map;
}

// Stretch goal: the ticked card glows, then glides to its new place in the list.
function playHabitMoves(root, before, tickedId) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '255, 122, 26';
  root.querySelectorAll('.habit-list [data-habit-card]').forEach((card) => {
    const prev = before.get(card.dataset.habitCard);
    if (!prev) return;
    const next = card.getBoundingClientRect();
    const dy = prev.top - next.top;
    const moved = Math.abs(dy) > 1;
    const glow = card.dataset.habitCard === tickedId;
    if (!moved && !glow) return;
    const clear = { boxShadow: '0 0 0 0 rgba(0, 0, 0, 0)' };
    const bright = { boxShadow: `0 0 0 2px rgb(${rgb}), 0 0 26px rgba(${rgb}, .6)` };
    let frames;
    if (moved && glow) {
      frames = [
        { transform: `translateY(${dy}px)`, ...clear, offset: 0 },
        { transform: `translateY(${dy}px)`, ...bright, offset: 0.35 },
        { transform: 'translateY(0)', ...bright, offset: 0.75 },
        { transform: 'translateY(0)', ...clear, offset: 1 },
      ];
    } else if (moved) {
      frames = [
        { transform: `translateY(${dy}px)`, offset: 0 },
        { transform: 'translateY(0)', offset: 1 },
      ];
    } else {
      frames = [
        { ...clear, offset: 0 },
        { ...bright, offset: 0.4 },
        { ...clear, offset: 1 },
      ];
    }
    if (moved) card.style.zIndex = '2';
    const duration = moved ? 650 : 520;
    const anim = card.animate(frames, { duration, easing: 'ease-in-out' });
    const tidy = () => { card.style.zIndex = ''; };
    anim.addEventListener('finish', tidy);
    anim.addEventListener('cancel', tidy);
    setTimeout(tidy, duration + 60);
  });
}

/* ---------- Screen: #/habits ---------- */

export function habitsView() {
  const data = load();
  if (!data) {
    location.replace('#/setup');
    return null;
  }
  const today = dateKey();
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const all = data.habits;
  const normal = all.filter((habit) => !isChallenge(habit));
  const challengeRows = all
    .filter((habit) => isChallenge(habit))
    .map((habit) => ({ habit, stats: challengeStats(habit, data, today) }));
  const running = challengeRows.filter((row) => row.stats.status !== 'finished');
  const finished = challengeRows.filter((row) => row.stats.status === 'finished');

  const addHabit = `<button type="button" class="btn btn-primary btn-compact" id="add-habit-btn">${icons.plus} New habit</button>`;
  const addChallenge = `<button type="button" class="btn btn-ghost btn-compact" id="add-challenge-btn">${icons.plus} New challenge</button>`;
  const head = `<div class="screen-head"><h1 class="screen-title">Habits</h1><div class="head-actions">${addChallenge}${addHabit}</div></div>`;

  if (all.length === 0) {
    return `
      ${head}
      <section class="card empty-card">
        <span class="placeholder-icon">${icons.habits}</span>
        <h2 class="card-title">No habits yet</h2>
        <p class="card-text">Add a daily habit, or start a challenge with an end date, tick it each day, and watch your streaks grow.</p>
      </section>`;
  }

  const challengeSection = challengeRows.length ? `
    <div class="challenge-section">
      <div class="section-head">
        <h2 class="section-label">Challenges</h2>
        ${running.length ? `<span class="card-count">${running.length}</span>` : ''}
      </div>
      ${running.length ? `<div class="habit-list">${running.map(({ habit }) => challengeCard(habit, data, today)).join('')}</div>` : ''}
      ${finished.length ? `
        <details class="card details challenge-finished">
          <summary>
            <span class="details-title">Finished</span>
            <span class="details-right">
              <span class="card-count">${finished.length}</span>
              <span class="details-chevron">${icons.chevron}</span>
            </span>
          </summary>
          <div class="challenge-finished-list">${finished.map(({ habit }) => finishedChallengeRow(habit, data, today)).join('')}</div>
        </details>` : ''}
    </div>` : '';

  return `
    ${head}
    ${monthGrid(all, data, year, month, today)}
    ${challengeSection}
    ${normal.length ? `<div class="habit-list">${habitsForToday(normal, data, today).map((habit) => habitCard(habit, data, today)).join('')}</div>` : ''}`;
}

export function mountHabits(root) {
  applyMonthGridScroll(root);
  const redraw = (tickedId) => {
    rememberMonthGridScroll(root);
    const before = cardPositions(root);
    render({ keepScroll: true });
    playHabitMoves(root, before, tickedId);
  };
  root.onclick = (event) => {
    if (event.target.closest('#add-habit-btn')) {
      openHabitDialog();
      return;
    }
    if (event.target.closest('#add-challenge-btn')) {
      openHabitDialog({ challenge: true });
      return;
    }

    const pauseBtn = event.target.closest('[data-habit-pause]');
    if (pauseBtn) {
      if (setHabitPaused(pauseBtn.dataset.habitPause, true)) render({ keepScroll: true });
      return;
    }

    const resumeBtn = event.target.closest('[data-habit-resume]');
    if (resumeBtn) {
      if (setHabitPaused(resumeBtn.dataset.habitResume, false)) render({ keepScroll: true });
      return;
    }

    const todayBtn = event.target.closest('[data-habit-today]');
    if (todayBtn) {
      const id = todayBtn.dataset.habitToday;
      if (stepHabitToday(id)) redraw(id);
      return;
    }

    const pip = event.target.closest('[data-habit-pip]');
    if (pip) {
      const id = pip.dataset.habitPip;
      if (setCountPip(id, Number(pip.dataset.pip))) redraw(id);
      return;
    }

    const part = event.target.closest('[data-habit-part]');
    if (part) {
      const id = part.dataset.habitPart;
      if (togglePart(id, part.dataset.part)) redraw(id);
      return;
    }

    const cell = event.target.closest('[data-habit-cell]');
    if (cell) {
      const id = cell.dataset.habitCell;
      const key = cell.dataset.date;
      if (toggleHabitDay(id, key)) redraw(key === dateKey() ? id : null);
      return;
    }

    const edit = event.target.closest('[data-habit-edit]');
    if (edit) openHabitDialog({ habitId: edit.dataset.habitEdit });
  };
}

/* ---------- Ticking a day ---------- */

// Every tick for a habit: part ids for a parts habit, 0..need-1 for a count or plain habit.
function allTicks(habit) {
  if (habit.parts?.length) return habit.parts.map((part) => part.id);
  return Array.from({ length: habitNeed(habit) }, (_, i) => i);
}

// Saves the ticks for a habit day. When every tick is in, the day is marked done.
function saveTicks(habitId, key, ticks) {
  const today = dateKey();
  const data = load();
  if (!data) return false;
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit) return false;
  // Only scheduled days, and never future, paused or out-of-range days.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key > today) return false;
  if (isChallenge(habit)) {
    const { start, end } = habit.challenge;
    if (key < start || key > end) return false;
    if (end < today) return false; // a finished challenge takes no more ticks
  }
  if (habitPausedOn(habit, key)) return false;
  if (!(habit.days ?? []).includes(weekdayOfKey(key))) return false;

  const need = habitNeed(habit);
  const ticked = ticks.slice(0, need);
  const ok = update((d) => {
    const target = d.habits.find((h) => h.id === habitId);
    if (!target) return;
    if (!d.habitTicks[habitId]) d.habitTicks[habitId] = {};
    const set = habitDoneSet(d, habitId);
    if (ticked.length >= need) {
      set.add(key);
      delete d.habitTicks[habitId][key];
    } else {
      set.delete(key);
      if (ticked.length === 0) delete d.habitTicks[habitId][key];
      else d.habitTicks[habitId][key] = ticked;
    }
    if (Object.keys(d.habitTicks[habitId]).length === 0) delete d.habitTicks[habitId];
    d.habitLog[habitId] = [...set].sort();
  });
  if (!ok) showSaveError();
  return ok;
}

// Tap on the big today button.
//   plain habit: done <-> not done
//   count habit: add one more, or clear the day when it is done
//   parts habit: mark all parts done, or clear the day when it is done
function stepHabitToday(habitId) {
  const data = load();
  const habit = data && data.habits.find((h) => h.id === habitId);
  if (!habit) return false;
  const today = dateKey();
  const done = habitDoneSet(data, habit.id);
  if (habitNeed(habit) <= 1) return saveTicks(habitId, today, done.has(today) ? [] : allTicks(habit));
  if (done.has(today)) return saveTicks(habitId, today, []);
  if (habit.parts?.length) return saveTicks(habitId, today, allTicks(habit));
  const count = habitTicksFor(data, habit, today, done).length + 1;
  return saveTicks(habitId, today, allTicks(habit).slice(0, count));
}

// Tap a pip of a count habit (0-based): fills up to and including it, or lowers the count to it.
function setCountPip(habitId, index) {
  const data = load();
  const habit = data && data.habits.find((h) => h.id === habitId);
  if (!habit) return false;
  const today = dateKey();
  const done = habitDoneSet(data, habit.id);
  const count = habitProgress(data, habit, today, done).count;
  const next = index < count ? index : index + 1;
  return saveTicks(habitId, today, allTicks(habit).slice(0, next));
}

// Tap a part chip of a parts habit: ticks or unticks that part for today.
function togglePart(habitId, partId) {
  const data = load();
  const habit = data && data.habits.find((h) => h.id === habitId);
  if (!habit) return false;
  const today = dateKey();
  const done = habitDoneSet(data, habit.id);
  const ticks = habitTicksFor(data, habit, today, done);
  const next = ticks.includes(partId) ? ticks.filter((id) => id !== partId) : [...ticks, partId];
  return saveTicks(habitId, today, next);
}

// Tap a grid cell: done <-> not done (a partial day becomes done).
export function toggleHabitDay(habitId, key) {
  const data = load();
  const habit = data && data.habits.find((h) => h.id === habitId);
  if (!habit) return false;
  const done = habitDoneSet(data, habitId);
  return saveTicks(habitId, key, done.has(key) ? [] : allTicks(habit));
}

/* ---------- Pausing a habit ---------- */

// Pause starts today. Resume ends the pause yesterday, so the resume day counts
// normally and paused days show like rest days. Pausing and resuming on the same
// day leaves no pause at all.
export function setHabitPaused(habitId, pause) {
  const today = dateKey();
  const ok = update((d) => {
    const habit = d.habits.find((h) => h.id === habitId);
    if (!habit) return;
    const pauses = Array.isArray(habit.pauses) ? habit.pauses : [];
    if (pause) {
      if (!habitIsPaused(habit)) pauses.push({ start: today, end: null });
    } else {
      const open = [...pauses].reverse().find((entry) => entry && entry.start && !entry.end);
      if (!open) return;
      const yesterday = shiftDateKey(today, -1);
      if (open.start > yesterday) {
        habit.pauses = pauses.filter((entry) => entry !== open);
        if (habit.pauses.length === 0) delete habit.pauses;
        return;
      }
      open.end = yesterday;
    }
    if (pauses.length) habit.pauses = pauses;
  });
  if (!ok) showSaveError();
  return ok;
}

/* ---------- Habit dialog: add / edit ---------- */

function openHabitDialog({ habitId = null, challenge = false } = {}) {
  const data = load();
  if (!data) return;
  const habit = habitId ? data.habits.find((h) => h.id === habitId) : null;
  if (habitId && !habit) return;

  const editing = Boolean(habit);
  const challengeMode = editing ? isChallenge(habit) : Boolean(challenge);
  const title = editing
    ? (challengeMode ? 'Edit challenge' : 'Edit habit')
    : (challengeMode ? 'New challenge' : 'New habit');
  const startValue = challengeMode ? (editing ? habit.challenge.start : dateKey()) : '';
  const endValue = challengeMode && editing ? habit.challenge.end : '';
  const selectedDays = new Set(editing ? (habit.days ?? []) : [0, 1, 2, 3, 4, 5, 6]);
  const selectedArea = editing ? (habit.areaId ?? '') : '';
  const areas = sortedAreas(data);
  let habitType = 'simple';
  if (editing) {
    if (habit.parts?.length) habitType = 'parts';
    else if (habitNeed(habit) > 1) habitType = 'count';
  }

  const wrap = openDialog(`
    <h2 class="dialog-title">${title}</h2>
    <form id="habit-form" novalidate>
      <div class="form-stack">
        <div class="field">
          <label for="habit-name">${challengeMode ? 'Challenge' : 'Habit'}</label>
          <input id="habit-name" class="input" maxlength="40" autocomplete="off" placeholder="${challengeMode ? 'e.g. Dry January' : 'e.g. Morning run'}" value="${esc(habit?.name ?? '')}">
          <p class="field-error" data-error hidden></p>
        </div>
        ${challengeMode ? `<div class="field" id="challenge-dates-field">
          <span class="field-label">Dates</span>
          <div class="date-rows">
            <div class="date-col">
              <span class="field-sub">Start</span>
              ${dateField('challenge-start', startValue)}
            </div>
            <div class="date-col">
              <span class="field-sub">End</span>
              ${dateField('challenge-end', endValue)}
            </div>
          </div>
          <p class="field-help">Runs from the start date to the end date, both included. Up to 366 days.</p>
          <p class="field-error" data-dates-error hidden></p>
        </div>` : ''}
        <div class="field">
          <label id="habit-days-label">Days</label>
          <div class="day-picker" role="group" aria-labelledby="habit-days-label">
            ${PICKER_ORDER.map((day) => `<button type="button" class="day-chip${selectedDays.has(day) ? ' selected' : ''}" data-day="${day}" aria-pressed="${selectedDays.has(day)}">${DAY_NAMES[day]}</button>`).join('')}
          </div>
          <p class="field-error" data-days-error hidden></p>
        </div>
        <div class="field">
          <label for="habit-area">Life area <span class="optional">(optional)</span></label>
          <select id="habit-area" class="input">
            <option value="">No area</option>
            ${areas.map((area) => `<option value="${esc(area.id)}"${area.id === selectedArea ? ' selected' : ''}>${esc(area.icon)} ${esc(area.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label id="habit-type-label">How do you tick it?</label>
          <div class="day-picker" role="group" aria-labelledby="habit-type-label">
            <button type="button" class="day-chip${habitType === 'simple' ? ' selected' : ''}" data-type="simple" aria-pressed="${habitType === 'simple'}">Simple</button>
            <button type="button" class="day-chip${habitType === 'count' ? ' selected' : ''}" data-type="count" aria-pressed="${habitType === 'count'}">Count</button>
            <button type="button" class="day-chip${habitType === 'parts' ? ' selected' : ''}" data-type="parts" aria-pressed="${habitType === 'parts'}">Checklist</button>
          </div>
        </div>
        <div class="field" id="habit-target-field"${habitType === 'count' ? '' : ' hidden'}>
          <label for="habit-target">Daily target</label>
          <input id="habit-target" class="input" type="number" inputmode="numeric" min="2" max="20" step="1" value="${editing && habit.target ? esc(habit.target) : 8}">
          <p class="field-help">How many ticks count as done for the day. For example: 8 glasses of water.</p>
          <p class="field-error" data-target-error hidden></p>
        </div>
        <div class="field" id="habit-parts-field"${habitType === 'parts' ? '' : ' hidden'}>
          <label for="habit-parts">Parts <span class="optional">(one per line)</span></label>
          <textarea id="habit-parts" class="input" rows="3" maxlength="400" placeholder="Bicep curls&#10;Chest press&#10;Push-ups">${esc((habit?.parts ?? []).map((p) => p.name).join('\n'))}</textarea>
          <p class="field-help">Up to 10 parts. Each part is ticked on its own; the day is done when all are ticked.</p>
          <p class="field-error" data-parts-error hidden></p>
        </div>
        ${editing ? `<div class="field" id="habit-pause-field">
          <span class="field-label">Pause</span>
          <button type="button" class="btn btn-ghost btn-block" data-act="pause">${habitIsPaused(habit) ? 'Resume habit' : 'Pause habit'}</button>
          <p class="field-help">${habitIsPaused(habit) ? 'Resume starts the habit again from today. Paused days count like rest days, so streaks stay safe.' : 'Pausing starts today. The habit stays in the list, dimmed, and paused days count like rest days so streaks stay safe.'}</p>
        </div>` : ''}
      </div>
      <div class="dialog-actions dialog-actions-gap">
        ${editing ? '<button type="button" class="btn btn-danger-ghost" data-act="delete">Delete</button>' : ''}
        <button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Save' : (challengeMode ? 'Add challenge' : 'Add habit')}</button>
      </div>
    </form>`, { label: title });

  const form = wrap.querySelector('#habit-form');
  const nameInput = wrap.querySelector('#habit-name');
  const errorEl = wrap.querySelector('[data-error]');
  const daysError = wrap.querySelector('[data-days-error]');
  const targetField = wrap.querySelector('#habit-target-field');
  const partsField = wrap.querySelector('#habit-parts-field');
  const targetInput = wrap.querySelector('#habit-target');
  const partsInput = wrap.querySelector('#habit-parts');
  const targetError = wrap.querySelector('[data-target-error]');
  const partsError = wrap.querySelector('[data-parts-error]');
  const datesError = wrap.querySelector('[data-dates-error]');

  if (challengeMode) {
    mountDateField(wrap, 'challenge-start');
    mountDateField(wrap, 'challenge-end');
  }

  wrap.querySelector('[data-act="cancel"]').addEventListener('click', closeDialog);

  wrap.querySelector('[data-act="pause"]')?.addEventListener('click', () => {
    closeDialog();
    if (setHabitPaused(habit.id, !habitIsPaused(habit))) render({ keepScroll: true });
  });

  wrap.querySelectorAll('.day-chip[data-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      habitType = btn.dataset.type;
      wrap.querySelectorAll('.day-chip[data-type]').forEach((other) => {
        const on = other === btn;
        other.classList.toggle('selected', on);
        other.setAttribute('aria-pressed', String(on));
      });
      targetField.hidden = habitType !== 'count';
      partsField.hidden = habitType !== 'parts';
      targetError.hidden = true;
      partsError.hidden = true;
    });
  });

  wrap.querySelectorAll('.day-chip[data-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const day = Number(btn.dataset.day);
      if (selectedDays.has(day)) selectedDays.delete(day);
      else selectedDays.add(day);
      const on = selectedDays.has(day);
      btn.classList.toggle('selected', on);
      btn.setAttribute('aria-pressed', String(on));
      if (selectedDays.size > 0) daysError.hidden = true;
    });
  });

  wrap.querySelector('[data-act="delete"]')?.addEventListener('click', () => {
    closeDialog();
    confirmDialog({
      title: `Delete "${habit.name}"?`,
      text: 'Its whole tick history will be removed. This cannot be undone.',
      confirmLabel: 'Delete habit',
      danger: true,
      onConfirm: () => {
        const ok = update((d) => {
          d.habits = d.habits.filter((h) => h.id !== habit.id);
          delete d.habitLog[habit.id];
        });
        if (!ok) {
          showSaveError();
          return;
        }
        render({ keepScroll: true });
      },
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nameInput.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      errorEl.textContent = 'Give this habit a name.';
      errorEl.hidden = false;
      nameInput.focus();
      return;
    }
    if (selectedDays.size === 0) {
      daysError.textContent = 'Pick at least one day.';
      daysError.hidden = false;
      return;
    }
    const days = [...selectedDays].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
    const areaId = wrap.querySelector('#habit-area').value || null;

    let challengeValue = null;
    if (challengeMode) {
      datesError.hidden = true;
      const start = readDateField(wrap, 'challenge-start');
      const end = readDateField(wrap, 'challenge-end');
      const fail = (message) => {
        datesError.textContent = message;
        datesError.hidden = false;
      };
      if (!start && !end) { fail('Pick a start and an end date.'); return; }
      if (!start) { fail('Pick a start date.'); return; }
      if (!end) { fail('Pick an end date.'); return; }
      if (end < start) { fail('The end date must be on or after the start date.'); return; }
      const length = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1;
      if (length > 366) { fail('Keep a challenge to 366 days or fewer.'); return; }
      challengeValue = { start, end };
    }

    let targetValue = null;
    let partsValue = null;
    if (habitType === 'count') {
      const value = Number(targetInput.value);
      if (!Number.isInteger(value) || value < 2 || value > 20) {
        targetError.textContent = 'Pick a daily target from 2 to 20.';
        targetError.hidden = false;
        targetInput.focus();
        return;
      }
      targetValue = value;
    } else if (habitType === 'parts') {
      const names = partsInput.value.split('\n')
        .map((line) => line.trim().replace(/\s+/g, ' '))
        .filter(Boolean)
        .map((line) => line.slice(0, 40));
      if (names.length === 0) {
        partsError.textContent = 'Add at least one part, one per line.';
        partsError.hidden = false;
        partsInput.focus();
        return;
      }
      if (names.length > 10) {
        partsError.textContent = 'Use 10 parts or fewer.';
        partsError.hidden = false;
        partsInput.focus();
        return;
      }
      const oldByName = new Map((habit?.parts ?? []).map((part) => [part.name, part.id]));
      const used = new Set();
      partsValue = names.map((partName) => {
        let partId = oldByName.get(partName);
        if (!partId || used.has(partId)) partId = newId();
        used.add(partId);
        return { id: partId, name: partName };
      });
    }

    let ok;
    if (editing) {
      ok = update((d) => {
        const target = d.habits.find((h) => h.id === habit.id);
        if (!target) return;
        target.name = name;
        target.days = days;
        target.areaId = areaId;
        if (challengeValue) target.challenge = challengeValue;
        delete target.target;
        delete target.parts;
        if (habitType === 'count') target.target = targetValue;
        if (habitType === 'parts') target.parts = partsValue;
        // Partial ticks no longer fit a simple habit; completed days stay.
        if (habitType === 'simple' && d.habitTicks) delete d.habitTicks[habit.id];
      });
    } else {
      ok = update((d) => {
        const fresh = { id: newId(), name, days, areaId, createdAt: Date.now() };
        if (challengeValue) fresh.challenge = challengeValue;
        if (habitType === 'count') fresh.target = targetValue;
        if (habitType === 'parts') fresh.parts = partsValue;
        d.habits.push(fresh);
      });
    }

    if (!ok) {
      showSaveError();
      return;
    }
    closeDialog();
    render({ keepScroll: true });
  });

  return wrap;
}

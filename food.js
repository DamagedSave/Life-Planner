// food.js — the Food tab: daily calories against a target, the food dialog,
// the day target dialog and the past-day view.
// Routes handled here: #/food (today)  #/food/7  #/food/14  #/food/<date>

import {
  load, update, newId, FOOD_MEALS, FOOD_MIN_TARGET, FOOD_MAX_TARGET, FOOD_MAX_KCAL,
  foodDefaultTarget, foodDayTarget, foodDayItems, foodDayStatus, foodMealTotals,
  addFoodItem, setFoodDayTarget, recentFoods,
} from './store.js';
import {
  icons, esc, openDialog, closeDialog, confirmDialog, showSaveError,
} from './ui.js';
import { dateKey, shiftDateKey, dayLabel, weekdayOfKey } from './dates.js';
import { render } from './app.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function fmt(value) {
  return Number(value).toLocaleString('en-GB');
}

// The meal to pick when the user does not choose one: by the time of day.
function mealForNow() {
  const hour = new Date().getHours();
  if (hour < 11) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 17) return 'snack';
  return 'dinner';
}

// True when key is a real calendar date.
function realDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/* ---------- Food screen parts ---------- */

function summaryCard(data, date) {
  const status = foodDayStatus(data, date);
  const over = status.over > 0;
  return `
    <section class="card food-summary" aria-label="Calories for this day">
      <p class="food-summary-line">
        <span class="food-used${over ? ' over' : ''}">${fmt(status.used)}</span>
        <span class="food-of">of <button type="button" class="food-target-btn" id="day-target-btn" aria-label="Change the calorie target for this day">${fmt(status.target)}</button> kcal</span>
      </p>
      <p class="food-summary-status${over ? ' over' : ''}">${over ? `${fmt(status.over)} over target` : `${fmt(status.left)} left`}</p>
      <p class="food-hint">Tap the target number to change it for this day.</p>
    </section>`;
}

function mealSections(data, date) {
  const items = foodDayItems(data, date);
  return FOOD_MEALS.map((meal) => {
    const mealItems = items.filter((item) => item.meal === meal.id);
    const total = mealItems.reduce((sum, item) => sum + item.kcal, 0);
    const rows = mealItems.map((item) => `
      <button type="button" class="food-row" data-food-edit="${esc(item.id)}">
        <span class="food-row-name">${esc(item.name)}</span>
        <span class="food-row-kcal">${fmt(item.kcal)}</span>
      </button>`).join('');
    return `
      <section class="card food-meal" aria-label="${esc(meal.name)}">
        <div class="card-head">
          <h2 class="card-title">${esc(meal.name)}</h2>
          ${total > 0 ? `<span class="card-count">${fmt(total)} kcal</span>` : ''}
        </div>
        <div class="list">
          ${rows}
          <button type="button" class="food-add-row" data-food-add="${esc(meal.id)}" aria-label="Add food to ${esc(meal.name)}">${icons.plus} Add food</button>
        </div>
      </section>`;
  }).join('');
}

/* ---------- Chart: stacked meal columns against the target ---------- */

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function weekdayLetter(key) {
  return WEEKDAY_LETTERS[weekdayOfKey(key)];
}

// The days shown in the chart: today only, or the last 7 / 14 days ending today.
function chartKeys(range, today) {
  const count = range === '7' ? 7 : range === '14' ? 14 : 1;
  if (count === 1) return [today];
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) keys.push(shiftDateKey(today, -i));
  return keys;
}

// True when the multi-day chart can draw the default target line inside its scale.
function showsDefaultLine(data, keys) {
  const fallback = foodDefaultTarget(data);
  return keys.some((key) => foodDayItems(data, key).length > 0 && foodDayTarget(data, key) >= fallback);
}

function legendHtml(data, today, multi, lineNote) {
  const totals = multi ? null : foodMealTotals(data, today);
  const items = FOOD_MEALS.map((meal, index) => {
    const kcal = totals ? `<span class="meal-legend-kcal">${fmt(totals[meal.id])}</span>` : '';
    return `<span class="meal-legend-item"><span class="meal-dot meal-${index}" aria-hidden="true"></span><span>${esc(meal.name)}</span>${kcal}</span>`;
  }).join('');
  const note = lineNote
    ? `<p class="food-chart-note">Dashed line: default target ${fmt(foodDefaultTarget(data))} kcal</p>`
    : '';
  return `<div class="meal-legend">${items}</div>${note}`;
}

// One wide column for today: the meal stack inside the target height.
function singleDayChart(data, today) {
  const status = foodDayStatus(data, today);
  const totals = foodMealTotals(data, today);
  const over = status.over > 0;
  const W = 340;
  const topY = 44;
  const baseY = 176;
  const PH = baseY - topY;
  const barW = 84;
  const x = (W - barW) / 2;
  const r = 12;
  const clipId = 'food-clip-single';

  let body = `<line x1="8" y1="${topY}" x2="${W - 8}" y2="${topY}" class="food-target-line"/>`;
  body += `<rect x="${x}" y="${topY}" width="${barW}" height="${PH}" rx="${r}" class="food-chart-track"/>`;

  if (over) {
    body += `<rect x="${x}" y="${topY}" width="${barW}" height="${PH}" rx="${r}" class="food-chart-over"/>`;
  } else {
    let cursor = baseY;
    let segments = '';
    FOOD_MEALS.forEach((meal, index) => {
      const kcal = totals[meal.id];
      if (kcal <= 0) return;
      const h = (kcal / status.target) * PH;
      cursor -= h;
      segments += `<rect x="${x}" y="${(cursor + 1).toFixed(1)}" width="${barW}" height="${Math.max(1, h - 1).toFixed(1)}" class="food-seg-${index}"/>`;
    });
    body += `<clipPath id="${clipId}"><rect x="${x}" y="${topY}" width="${barW}" height="${PH}" rx="${r}"/></clipPath>`;
    body += `<g clip-path="url(#${clipId})">${segments}</g>`;
  }

  const totalLabel = over
    ? `<text x="${W / 2}" y="20" text-anchor="middle" class="food-chart-total over">${fmt(status.used)} kcal</text>`
      + `<text x="${W / 2}" y="35" text-anchor="middle" class="food-chart-over-label">+${fmt(status.over)} over</text>`
    : `<text x="${W / 2}" y="30" text-anchor="middle" class="food-chart-total">${fmt(status.used)} kcal</text>`;
  const targetLabel = `<text x="${W - 8}" y="${topY - 7}" text-anchor="end" class="food-chart-target-label">Target ${fmt(status.target)}</text>`;

  return `<svg class="food-chart" viewBox="0 0 ${W} 196" role="img" aria-label="Calories used today: ${fmt(status.used)} of ${fmt(status.target)} kcal${over ? `, ${fmt(status.over)} over` : ''}">${body}${totalLabel}${targetLabel}</svg>`;
}

// Columns for the last 7 or 14 days on one shared scale. Empty days stay blank.
function multiDayChart(data, keys, today) {
  const W = 340;
  const n = keys.length;
  const topY = 40;
  const baseY = 176;
  const PH = baseY - topY;
  const H = n === 14 ? 212 : 198;
  const left = 4;
  const plotW = W - 8;
  const slot = plotW / n;
  const barW = n === 7 ? 30 : 14;
  const rx = n === 7 ? 6 : 4;

  const days = keys.map((key) => {
    const items = foodDayItems(data, key);
    return {
      key,
      has: items.length > 0,
      used: items.reduce((sum, item) => sum + item.kcal, 0),
      target: foodDayTarget(data, key),
    };
  });
  const maxTarget = Math.max(1, ...days.filter((day) => day.has).map((day) => day.target));

  let body = '';
  const defaultTarget = foodDefaultTarget(data);
  if (defaultTarget <= maxTarget) {
    const lineY = (baseY - (defaultTarget / maxTarget) * PH).toFixed(1);
    body += `<line x1="${left}" y1="${lineY}" x2="${W - left}" y2="${lineY}" class="food-target-line"/>`;
  }

  days.forEach((day, index) => {
    const cx = left + slot * index + slot / 2;
    const x = cx - barW / 2;
    const barH = (day.target / maxTarget) * PH;
    const y = baseY - barH;

    const labels = [`<text x="${cx.toFixed(1)}" y="${baseY + 16}" text-anchor="middle" class="food-day-label${day.key === today ? ' today' : ''}">${weekdayLetter(day.key)}</text>`];
    if (n === 14) {
      labels.push(`<text x="${cx.toFixed(1)}" y="${baseY + 27}" text-anchor="middle" class="food-day-num">${Number(day.key.slice(8))}</text>`);
    }

    if (!day.has) {
      body += `<text x="${cx.toFixed(1)}" y="${baseY - 5}" text-anchor="middle" class="food-day-empty">–</text>`;
      body += labels.join('');
      return;
    }

    // 14 narrow columns have no room for thousands commas, so their labels stay plain and small.
    const sizeClass = n === 14 ? 'tiny' : 'small';
    const labelNum = (value) => (n === 14 ? String(value) : fmt(value));
    const over = day.used > day.target;
    let col = `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="${rx}" class="food-chart-track"/>`;

    if (over) {
      col += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="${rx}" class="food-chart-over"/>`;
      col += `<text x="${cx.toFixed(1)}" y="${(y - 17).toFixed(1)}" text-anchor="middle" class="food-chart-total ${sizeClass}">${labelNum(day.used)}</text>`;
      col += `<text x="${cx.toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" class="food-chart-over-label ${sizeClass}">+${labelNum(day.used - day.target)}</text>`;
    } else {
      const totals = foodMealTotals(data, day.key);
      const clipId = `food-clip-${index}`;
      let cursor = baseY;
      let segments = '';
      FOOD_MEALS.forEach((meal, mealIndex) => {
        const kcal = totals[meal.id];
        if (kcal <= 0) return;
        const h = (kcal / maxTarget) * PH;
        cursor -= h;
        segments += `<rect x="${x.toFixed(1)}" y="${(cursor + 1).toFixed(1)}" width="${barW}" height="${Math.max(1, h - 1).toFixed(1)}" class="food-seg-${mealIndex}"/>`;
      });
      col += `<clipPath id="${clipId}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="${rx}"/></clipPath>`;
      col += `<g clip-path="url(#${clipId})">${segments}</g>`;
      col += `<text x="${cx.toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="middle" class="food-chart-total ${sizeClass}">${labelNum(day.used)}</text>`;
    }

    body += `<a href="#/food/${day.key}" class="food-day-link" aria-label="Open ${esc(dayLabel(day.key))}: ${fmt(day.used)} of ${fmt(day.target)} kcal">${col}${labels.join('')}</a>`;
  });

  return `<svg class="food-chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="Calories for the last ${n} days">${body}</svg>`;
}

function chartCard(data, today, range) {
  const keys = chartKeys(range, today);
  const multi = keys.length > 1;
  const hasToday = foodDayItems(data, today).length > 0;

  let graphic;
  if (!multi && !hasToday) {
    graphic = '<p class="food-chart-empty">Nothing logged today yet. Add food above to start the column.</p>';
  } else if (multi) {
    graphic = multiDayChart(data, keys, today);
  } else {
    graphic = singleDayChart(data, today);
  }

  return `
    <section class="card food-chart-card" aria-label="Calories chart">
      <div class="seg food-range" role="tablist" aria-label="Chart range">
        <a href="#/food" role="tab" aria-selected="${!multi}" class="${!multi ? 'active' : ''}">Today</a>
        <a href="#/food/7" role="tab" aria-selected="${range === '7'}" class="${range === '7' ? 'active' : ''}">7 days</a>
        <a href="#/food/14" role="tab" aria-selected="${range === '14'}" class="${range === '14' ? 'active' : ''}">14 days</a>
      </div>
      ${graphic}
      ${multi || hasToday ? legendHtml(data, today, multi, multi && showsDefaultLine(data, keys)) : ''}
    </section>`;
}

function todayView(data, today, range) {
  const hasAnyFood = data.food.items.length > 0;
  const body = hasAnyFood
    ? chartCard(data, today, range)
    : '<p class="food-empty">No food logged yet. Add your first item above.</p>';

  return `
    <div class="screen-head">
      <h1 class="screen-title">Food</h1>
      <button type="button" class="btn btn-primary btn-compact" id="food-add-btn">${icons.plus} Add food</button>
    </div>
    ${summaryCard(data, today)}
    ${body}
    ${mealSections(data, today)}`;
}

function dayView(data, key, today) {
  const isToday = key === today;
  return `
    <div class="topbar">
      <a class="icon-btn" href="#/food" aria-label="Back to today">${icons.back}</a>
      <div class="topbar-actions">
        ${isToday ? '' : '<a class="btn btn-ghost btn-compact" href="#/food">Today</a>'}
      </div>
    </div>
    <div class="day-nav">
      <button type="button" class="icon-btn" data-food-step="-1" aria-label="Previous day">${icons.back}</button>
      <h1 class="day-nav-title">${esc(isToday ? 'Today' : dayLabel(key))}</h1>
      <button type="button" class="icon-btn" data-food-step="1" aria-label="Next day"${isToday ? ' disabled' : ''}>${icons.forward}</button>
    </div>
    ${summaryCard(data, key)}
    ${mealSections(data, key)}`;
}

/* ---------- Food item dialog (add / edit) ---------- */

function openFoodDialog({ itemId = null, date = dateKey(), meal = null } = {}) {
  const data = load();
  if (!data) return;

  const item = itemId ? data.food.items.find((entry) => entry.id === itemId) : null;
  if (itemId && !item) return;

  const editing = Boolean(item);
  const day = editing ? item.date : date;
  const title = editing ? 'Edit food' : 'Add food';
  let chosenMeal = editing ? item.meal : (meal || mealForNow());
  const recents = editing ? [] : recentFoods(data, 8);

  const recentsField = recents.length ? `
        <div class="field" id="food-recents-wrap">
          <span class="field-label">Recent foods</span>
          <div class="quick-row">
            ${recents.map((recent, index) => `<button type="button" class="quick-chip recent-chip" data-recent="${index}"><span>${esc(recent.name)}</span><span class="recent-kcal">${fmt(recent.kcal)}</span></button>`).join('')}
          </div>
        </div>` : '';

  const wrap = openDialog(`
    <h2 class="dialog-title">${title}</h2>
    <form id="food-form" novalidate>
      <div class="form-stack">
        ${recentsField}
        <div class="field">
          <label for="food-name">Food</label>
          <input id="food-name" class="input" maxlength="80" autocomplete="off" placeholder="e.g. Chicken salad" value="${esc(item?.name ?? '')}">
        </div>
        <div class="field">
          <label for="food-kcal">Calories (kcal)</label>
          <input id="food-kcal" class="input" type="number" inputmode="numeric" min="1" max="${FOOD_MAX_KCAL}" step="1" placeholder="e.g. 520" value="${editing ? esc(item.kcal) : ''}">
        </div>
        <div class="field">
          <span class="field-label" id="food-meal-label">Meal</span>
          <div class="quick-row" role="group" aria-labelledby="food-meal-label">
            ${FOOD_MEALS.map((entry) => `<button type="button" class="quick-chip${entry.id === chosenMeal ? ' selected' : ''}" data-meal="${entry.id}" aria-pressed="${entry.id === chosenMeal}">${esc(entry.name)}</button>`).join('')}
          </div>
        </div>
        <p class="field-error" data-error hidden></p>
      </div>
      <div class="dialog-actions dialog-actions-gap">
        ${editing ? '<button type="button" class="btn btn-danger-ghost" data-act="delete">Delete</button>' : ''}
        <button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Save' : 'Add food'}</button>
      </div>
    </form>`, { label: title });

  const form = wrap.querySelector('#food-form');
  const nameEl = wrap.querySelector('#food-name');
  const kcalEl = wrap.querySelector('#food-kcal');
  const errorEl = wrap.querySelector('[data-error]');
  const recentsWrap = wrap.querySelector('#food-recents-wrap');

  function showError(message, field) {
    errorEl.textContent = message;
    errorEl.hidden = false;
    field.focus();
  }

  function selectMeal(id) {
    chosenMeal = id;
    wrap.querySelectorAll('[data-meal]').forEach((chip) => {
      const on = chip.dataset.meal === id;
      chip.classList.toggle('selected', on);
      chip.setAttribute('aria-pressed', String(on));
    });
  }

  wrap.querySelectorAll('[data-meal]').forEach((chip) => {
    chip.addEventListener('click', () => selectMeal(chip.dataset.meal));
  });

  // Recent chips only show while the food name is empty.
  function syncRecents() {
    if (recentsWrap) recentsWrap.hidden = nameEl.value.trim() !== '';
  }
  nameEl.addEventListener('input', syncRecents);

  wrap.querySelectorAll('[data-recent]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const recent = recents[Number(chip.dataset.recent)];
      nameEl.value = recent.name;
      kcalEl.value = String(recent.kcal);
      selectMeal(recent.meal);
      syncRecents();
      kcalEl.focus();
    });
  });

  errorEl.hidden = true;
  wrap.querySelector('[data-act="cancel"]').addEventListener('click', closeDialog);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nameEl.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      showError('Give this food a name.', nameEl);
      return;
    }
    const rawKcal = kcalEl.value.trim();
    const kcal = Number(rawKcal);
    if (!/^\d+$/.test(rawKcal) || kcal < 1 || kcal > FOOD_MAX_KCAL) {
      showError(`Enter the calories as a whole number from 1 to ${fmt(FOOD_MAX_KCAL)}.`, kcalEl);
      return;
    }

    let ok;
    if (editing) {
      ok = update((d) => {
        const target = d.food.items.find((entry) => entry.id === item.id);
        if (!target) return;
        target.name = name;
        target.kcal = kcal;
        target.meal = chosenMeal;
      });
    } else {
      ok = update((d) => {
        addFoodItem(d, { id: newId(), date: day, meal: chosenMeal, name, kcal, createdAt: Date.now() });
      });
    }
    if (!ok) {
      showSaveError();
      return;
    }
    closeDialog();
    render({ keepScroll: true });
  });

  wrap.querySelector('[data-act="delete"]')?.addEventListener('click', () => {
    closeDialog();
    confirmDialog({
      title: 'Delete this food?',
      text: `“${item.name}” (${fmt(item.kcal)} kcal) will be removed.`,
      confirmLabel: 'Delete food',
      danger: true,
      onConfirm: () => {
        const ok = update((d) => {
          d.food.items = d.food.items.filter((entry) => entry.id !== item.id);
        });
        if (!ok) {
          showSaveError();
          return;
        }
        render({ keepScroll: true });
      },
    });
  });
}

/* ---------- Day target dialog ---------- */

function openDayTargetDialog(date, isToday) {
  const data = load();
  if (!data) return;

  const current = foodDayTarget(data, date);
  const fallback = foodDefaultTarget(data);
  const label = isToday ? 'today' : dayLabel(date);
  const title = `Target for ${label}`;

  const wrap = openDialog(`
    <h2 class="dialog-title">${esc(title)}</h2>
    <form id="day-target-form" novalidate>
      <div class="form-stack">
        <div class="field">
          <label for="day-target-input">Calories (kcal)</label>
          <input id="day-target-input" class="input" type="number" inputmode="numeric" min="${FOOD_MIN_TARGET}" max="${FOOD_MAX_TARGET}" step="1" value="${current}">
          <p class="field-help">Whole number from ${fmt(FOOD_MIN_TARGET)} to ${fmt(FOOD_MAX_TARGET)} kcal. Only this day changes.</p>
          <p class="field-error" data-error hidden></p>
        </div>
        <button type="button" class="btn-linklike" data-act="reset">Reset to default (${fmt(fallback)})</button>
      </div>
      <div class="dialog-actions dialog-actions-gap">
        <button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save</button>
      </div>
    </form>`, { label: title });

  const form = wrap.querySelector('#day-target-form');
  const input = wrap.querySelector('#day-target-input');
  const errorEl = wrap.querySelector('[data-error]');

  wrap.querySelector('[data-act="cancel"]').addEventListener('click', closeDialog);

  function saveTarget(value) {
    if (!update((d) => setFoodDayTarget(d, date, value))) {
      showSaveError();
      return;
    }
    closeDialog();
    render({ keepScroll: true });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const raw = input.value.trim();
    const value = Number(raw);
    if (!/^\d+$/.test(raw) || value < FOOD_MIN_TARGET || value > FOOD_MAX_TARGET) {
      errorEl.textContent = `Enter a whole number from ${fmt(FOOD_MIN_TARGET)} to ${fmt(FOOD_MAX_TARGET)} kcal.`;
      errorEl.hidden = false;
      input.focus();
      return;
    }
    saveTarget(value);
  });

  wrap.querySelector('[data-act="reset"]').addEventListener('click', () => saveTarget(fallback));
}

/* ---------- Screen view + mount ---------- */

export function foodView(param) {
  const data = load();
  if (!data) {
    location.replace('#/setup');
    return null;
  }
  const today = dateKey();

  if (param && DATE_RE.test(param)) {
    if (!realDate(param) || param > today) {
      location.replace('#/food');
      return null;
    }
    return dayView(data, param, today);
  }

  const range = param === '7' || param === '14' ? param : '1';
  return todayView(data, today, range);
}

export function mountFood(root, param) {
  const today = dateKey();
  const date = param && DATE_RE.test(param) ? param : today;

  root.onclick = (event) => {
    if (event.target.closest('#food-add-btn')) {
      openFoodDialog({ date: today });
      return;
    }
    const add = event.target.closest('[data-food-add]');
    if (add) {
      openFoodDialog({ date, meal: add.dataset.foodAdd });
      return;
    }
    const edit = event.target.closest('[data-food-edit]');
    if (edit) {
      openFoodDialog({ itemId: edit.dataset.foodEdit });
      return;
    }
    if (event.target.closest('#day-target-btn')) {
      openDayTargetDialog(date, date === today);
      return;
    }
    const step = event.target.closest('[data-food-step]');
    if (step) {
      const next = shiftDateKey(date, Number(step.dataset.foodStep));
      if (next <= today) location.hash = `#/food/${next}`;
    }
  };
}

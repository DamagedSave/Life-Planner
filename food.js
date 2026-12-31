// food.js — the Food tab: daily calories against a target, the food dialog,
// the day target dialog and the past-day view.
// Routes handled here: #/food (today)  #/food/7  #/food/14  #/food/<date>

import {
  load, update, newId, FOOD_MEALS, FOOD_MIN_TARGET, FOOD_MAX_TARGET, FOOD_MAX_KCAL, FOOD_MAX_AMOUNT,
  foodDefaultTarget, foodDayTarget, foodDayItems, foodDayStatus, foodMealTotals,
  foodItemAmount, foodItemKcal,
  addFoodItem, setFoodDayTarget, recentFoods,
  favouriteFoods, isFavouriteFood, toggleFavouriteFood,
  foodRangeDays, foodRangeSummary, foodRangeDayRows, foodMealBreakdown, foodTopFoods,
} from './store.js';
import {
  icons, esc, openDialog, closeDialog, confirmDialog, showSaveError,
} from './ui.js';
import { dateKey, shiftDateKey, dayLabel, shortDateLabel, weekdayOfKey } from './dates.js';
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
    const total = mealItems.reduce((sum, item) => sum + foodItemKcal(item), 0);
    const rows = mealItems.map((item) => {
      const amount = foodItemAmount(item);
      return `
      <button type="button" class="food-row" data-food-edit="${esc(item.id)}">
        <span class="food-row-name">${esc(item.name)}${amount > 1 ? ` <span class="food-row-qty">×${amount}</span>` : ''}</span>
        <span class="food-row-kcal">${fmt(foodItemKcal(item))}</span>
      </button>`;
    }).join('');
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

// Button that copies items from the day before the shown day. Off when that day has no food.
function copyButtonHtml(data, date, today) {
  const prev = shiftDateKey(date, -1);
  const label = date === today ? 'Copy yesterday' : `Copy from ${shortDateLabel(prev)}`;
  const none = foodDayItems(data, prev).length === 0;
  return `<button type="button" class="btn btn-ghost btn-block" id="food-copy-btn"${none ? ' disabled' : ''}>${icons.copy} ${esc(label)}</button>`;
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
      used: items.reduce((sum, item) => sum + foodItemKcal(item), 0),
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
    ${copyButtonHtml(data, today, today)}
    ${body}
    <a class="btn btn-ghost btn-block" href="#/food/breakdown">${icons.trend} Breakdown · 7 / 30 / 90 days</a>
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
    ${copyButtonHtml(data, key, today)}
    ${mealSections(data, key)}`;
}

/* ---------- Breakdown screen (7 / 30 / 90 days) ---------- */

const BREAKDOWN_RANGES = ['7', '30', '90'];

function breakdownSummaryCard(summary) {
  const over = summary.over > 0;
  return `
    <section class="card food-summary" aria-label="Range summary">
      <p class="food-summary-line">
        <span class="food-used${over ? ' over' : ''}">${fmt(summary.spent)}</span>
        <span class="food-of">of ${fmt(summary.budget)} kcal</span>
      </p>
      <p class="food-summary-status${over ? ' over' : ''}">${over ? `${fmt(summary.over)} over budget` : `${fmt(summary.left)} left`}</p>
      <div class="stats-strip breakdown-stats" role="group" aria-label="Range stats">
        <div class="stat">
          <span class="stat-value">${fmt(summary.average)}</span>
          <span class="stat-label">Avg / logged day</span>
        </div>
        <div class="stat">
          <span class="stat-value">${summary.loggedDays}/${summary.totalDays}</span>
          <span class="stat-label">Days logged</span>
        </div>
        <div class="stat">
          <span class="stat-value">${fmt(summary.budget)}</span>
          <span class="stat-label">Budget</span>
        </div>
      </div>
    </section>`;
}

// Running totals for each day in the range: empty days hold both flat.
function cumulativePoints(data, keys) {
  const budget = [];
  const spend = [];
  let b = 0;
  let s = 0;
  keys.forEach((key) => {
    const items = foodDayItems(data, key);
    if (items.length > 0) {
      b += foodDayTarget(data, key);
      s += items.reduce((sum, item) => sum + foodItemKcal(item), 0);
    }
    budget.push(b);
    spend.push(s);
  });
  return { budget, spend };
}

// Which days get a label under the chart, by range, so labels never crowd.
function axisLabelIndexes(keys, range) {
  const n = keys.length;
  if (range === '7') return keys.map((_, i) => i);
  if (range === '30') return [0, 7, 14, 21, n - 1];
  const marks = [0];
  for (let i = 1; i < n; i += 1) {
    if (keys[i].slice(0, 7) !== keys[i - 1].slice(0, 7)) marks.push(i);
  }
  // Keep month marks clear of the today label at the right edge.
  return [...marks.filter((i) => i === 0 || n - 1 - i >= 8), n - 1];
}

// Two running-total lines: budget (dashed) and spent (accent), with red where spend is ahead.
function cumulativeChart(data, keys, today, range) {
  const n = keys.length;
  const { budget, spend } = cumulativePoints(data, keys);
  const endBudget = budget[n - 1];
  const endSpend = spend[n - 1];
  const over = endSpend > endBudget;
  const maxVal = Math.max(1, endBudget, endSpend);
  const W = 340;
  const left = 6;
  const plotW = W - left * 2;
  const baseY = 174;
  const PH = 126;
  const x = (i) => left + (i / (n - 1)) * plotW;
  const y = (value) => baseY - (value / maxVal) * PH;

  let body = `<line x1="${left}" y1="${y(maxVal / 2).toFixed(1)}" x2="${W - left}" y2="${y(maxVal / 2).toFixed(1)}" class="bd-grid"/>`;

  // Shade the gap between the lines: accent while spend is under budget, red while it is over.
  const poly = (points, isOver) => {
    const text = points.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
    body += `<polygon points="${text}" class="${isOver ? 'bd-area-over' : 'bd-area'}"/>`;
  };
  for (let i = 0; i < n - 1; i += 1) {
    const x0 = x(i);
    const x1 = x(i + 1);
    const yb0 = y(budget[i]);
    const yb1 = y(budget[i + 1]);
    const ys0 = y(spend[i]);
    const ys1 = y(spend[i + 1]);
    const gap0 = spend[i] - budget[i];
    const gap1 = spend[i + 1] - budget[i + 1];
    if (gap0 <= 0 && gap1 <= 0) {
      poly([[x0, yb0], [x1, yb1], [x1, ys1], [x0, ys0]], false);
    } else if (gap0 >= 0 && gap1 >= 0) {
      poly([[x0, yb0], [x1, yb1], [x1, ys1], [x0, ys0]], true);
    } else {
      // The lines cross inside this day: split the shade at the crossing point.
      const t = gap0 / (gap0 - gap1);
      const xm = x0 + (x1 - x0) * t;
      const ym = y(budget[i] + (budget[i + 1] - budget[i]) * t);
      if (gap0 > 0) {
        poly([[x0, yb0], [xm, ym], [x0, ys0]], true);
        poly([[xm, ym], [x1, yb1], [x1, ys1]], false);
      } else {
        poly([[x0, yb0], [xm, ym], [x0, ys0]], false);
        poly([[xm, ym], [x1, yb1], [x1, ys1]], true);
      }
    }
  }

  const linePoints = (values) => values.map((value, i) => `${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(' ');
  body += `<polyline points="${linePoints(budget)}" class="bd-line-budget"/>`;
  body += `<polyline points="${linePoints(spend)}" class="bd-line-spend"/>`;

  body += `<text x="${left}" y="15" class="bd-label-spend${over ? ' over' : ''}">Spent ${fmt(endSpend)}</text>`;
  body += `<text x="${W - left}" y="15" text-anchor="end" class="bd-label-budget">Budget ${fmt(endBudget)}</text>`;

  axisLabelIndexes(keys, range).forEach((i) => {
    // Weekday letters are narrow enough to sit centred on their point; dates at the edges align inward.
    const anchor = range === '7' || (i !== 0 && i !== n - 1) ? 'middle' : i === 0 ? 'start' : 'end';
    const text = range === '7' ? weekdayLetter(keys[i]) : shortDateLabel(keys[i]);
    body += `<text x="${x(i).toFixed(1)}" y="${baseY + 16}" text-anchor="${anchor}" class="food-day-label${keys[i] === today ? ' today' : ''}">${esc(text)}</text>`;
  });

  return `<svg class="food-chart bd-chart" viewBox="0 0 ${W} 198" role="img" aria-label="Budget ${fmt(endBudget)} kcal and spent ${fmt(endSpend)} kcal over the last ${n} days">${body}</svg>`;
}

function breakdownChartCard(data, keys, today, range) {
  return `
    <section class="card" aria-label="Budget and spent chart">
      <div class="card-head">
        <h2 class="card-title">Budget vs spent</h2>
        <span class="card-count">Last ${range} days</span>
      </div>
      ${cumulativeChart(data, keys, today, range)}
    </section>`;
}

// A share of the budget as a label: one decimal under 10%, whole numbers above.
function fmtShare(share) {
  const pct = share * 100;
  if (pct >= 10) return `${Math.round(pct)}%`;
  const oneDp = Math.round(pct * 10) / 10;
  return oneDp >= 10 ? '10%' : `${oneDp.toFixed(1)}%`;
}

// Bar width in % of the card: the share of budget, capped at a full bar.
function shareWidth(share) {
  return Math.min(100, share * 100).toFixed(1);
}

function mealIndex(mealId) {
  return FOOD_MEALS.findIndex((meal) => meal.id === mealId);
}

// By-meal rows, biggest first: name, kcal, share of budget and a bar.
function breakdownMealsCard(rows) {
  const items = rows.map((row) => {
    const index = mealIndex(row.meal);
    return `
      <div class="bd-row">
        <div class="bd-row-top">
          <span class="bd-row-name"><span class="meal-dot meal-${index}" aria-hidden="true"></span>${esc(row.name)}</span>
          <span class="bd-row-value">${fmt(row.kcal)} kcal</span>
        </div>
        <div class="bd-row-bar"><span class="bd-fill meal-bg-${index}" style="width:${shareWidth(row.share)}%"></span></div>
        <div class="bd-row-sub">${fmtShare(row.share)} of budget</div>
      </div>`;
  }).join('');

  return `
    <section class="card" aria-label="By meal">
      <div class="card-head">
        <h2 class="card-title">By meal</h2>
        <span class="card-count">Share of budget</span>
      </div>
      <div class="bd-rows">${items}</div>
    </section>`;
}

// Up to five foods per meal, in the same biggest-first meal order.
function breakdownTopFoodsCard(mealRows, topFoods) {
  const groups = mealRows.map((mealRow) => {
    const foods = topFoods[mealRow.meal] || [];
    if (foods.length === 0) return '';
    const index = mealIndex(mealRow.meal);
    const items = foods.map((food) => `
      <div class="bd-row">
        <div class="bd-row-top">
          <span class="bd-row-name">${esc(food.name)}</span>
          <span class="bd-row-value">${fmt(food.kcal)} kcal</span>
        </div>
        <div class="bd-row-bar"><span class="bd-fill meal-bg-${index}" style="width:${shareWidth(food.share)}%"></span></div>
        <div class="bd-row-sub">${fmtShare(food.share)} of budget · ${food.times} ${food.times === 1 ? 'time' : 'times'}</div>
      </div>`).join('');
    return `
      <div class="bd-group">
        <div class="bd-group-head">
          <span class="bd-group-name"><span class="meal-dot meal-${index}" aria-hidden="true"></span>${esc(mealRow.name)}</span>
          <span class="card-count">${fmt(mealRow.kcal)} kcal</span>
        </div>
        <div class="bd-rows">${items}</div>
      </div>`;
  }).join('');
  if (!groups) return '';

  return `
    <section class="card" aria-label="Top foods by meal">
      <div class="card-head">
        <h2 class="card-title">Top foods</h2>
        <span class="card-count">Top 5 per meal</span>
      </div>
      ${groups}
    </section>`;
}

// Every day in the range, newest first. Each row opens that day.
function breakdownDaysCard(rows) {
  const items = rows.map((row) => {
    if (!row.logged) {
      return `
        <a class="bd-day bd-day-empty" href="#/food/${row.date}">
          <span class="bd-day-info">
            <span class="bd-day-date">${esc(dayLabel(row.date))}</span>
            <span class="bd-day-nums">No food logged</span>
          </span>
        </a>`;
    }
    const over = row.over > 0;
    const pct = Math.min(100, Math.round((row.used / row.target) * 100));
    return `
      <a class="bd-day" href="#/food/${row.date}">
        <span class="bd-day-info">
          <span class="bd-day-date">${esc(dayLabel(row.date))}</span>
          <span class="bd-day-nums">${fmt(row.used)} of ${fmt(row.target)} kcal</span>
        </span>
        <span class="bd-day-status${over ? ' over' : ''}">${over ? `${fmt(row.over)} over` : `${fmt(row.left)} left`}</span>
        <span class="bd-day-bar"><span class="bd-day-fill${over ? ' over' : ''}" style="width:${pct}%"></span></span>
      </a>`;
  }).join('');

  return `
    <section class="card bd-days-card" aria-label="Days">
      <div class="card-head">
        <h2 class="card-title">Days</h2>
        <span class="card-count">${rows.length}</span>
      </div>
      <div class="bd-days">${items}</div>
    </section>`;
}

function breakdownView(data, today, range) {
  const keys = foodRangeDays(Number(range), today);
  const summary = foodRangeSummary(data, keys);
  const chips = `
    <div class="seg breakdown-range" role="tablist" aria-label="Range">
      ${BREAKDOWN_RANGES.map((value) => `<a href="#/food/breakdown/${value}" role="tab" aria-selected="${range === value}" class="${range === value ? 'active' : ''}">${value} days</a>`).join('')}
    </div>`;

  let body;
  if (summary.loggedDays === 0) {
    body = `<p class="food-empty">No food logged in the last ${range} days.</p>`;
  } else {
    const meals = foodMealBreakdown(data, keys);
    body = `${breakdownSummaryCard(summary)}
      ${breakdownChartCard(data, keys, today, range)}
      ${meals.length ? breakdownMealsCard(meals) : ''}
      ${breakdownTopFoodsCard(meals, foodTopFoods(data, keys, 5))}
      ${breakdownDaysCard(foodRangeDayRows(data, keys))}`;
  }

  return `
    <div class="topbar">
      <a class="icon-btn" href="#/food" aria-label="Back to Food">${icons.back}</a>
    </div>
    <h1 class="screen-title">Breakdown</h1>
    ${chips}
    ${body}`;
}

/* ---------- Copy food from the day before ---------- */

function openCopyDialog(date, today) {
  const data = load();
  if (!data) return;

  const prev = shiftDateKey(date, -1);
  const prevItems = foodDayItems(data, prev);
  const fromText = dayLabel(prev);
  const toText = date === today ? 'today' : dayLabel(date);

  let body;
  if (prevItems.length === 0) {
    body = `
      <p class="dialog-text">No food logged on ${esc(fromText)}. Nothing to copy.</p>
      <div class="dialog-actions">
        <button type="button" class="btn btn-primary btn-block" data-act="cancel">OK</button>
      </div>`;
  } else {
    const meals = FOOD_MEALS
      .map((meal) => ({ ...meal, items: prevItems.filter((item) => item.meal === meal.id) }))
      .filter((meal) => meal.items.length > 0);
    const sum = (list) => list.reduce((total, item) => total + foodItemKcal(item), 0);
    const plural = (count) => `${count} ${count === 1 ? 'item' : 'items'}`;
    const choice = (value, label, list) => `
        <button type="button" class="btn btn-ghost btn-block food-copy-choice" data-copy="${value}">
          <span>${esc(label)} · ${plural(list.length)}</span>
          <span class="food-copy-meta">${fmt(sum(list))} kcal</span>
        </button>`;
    body = `
      <p class="dialog-text">From ${esc(fromText)}. Copied items are added to ${esc(toText)}. Nothing is removed.</p>
      <div class="food-copy-list">
        ${choice('all', 'All', prevItems)}
        ${meals.map((meal) => choice(meal.id, meal.name, meal.items)).join('')}
      </div>
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost btn-block" data-act="cancel">Cancel</button>
      </div>`;
  }

  const wrap = openDialog(`
    <h2 class="dialog-title">Copy food</h2>
    ${body}`, { label: 'Copy food' });

  wrap.querySelector('[data-act="cancel"]').addEventListener('click', closeDialog);

  wrap.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const selection = btn.dataset.copy;
      const chosen = selection === 'all' ? prevItems : prevItems.filter((item) => item.meal === selection);
      const base = Date.now();
      const ok = update((d) => {
        chosen.forEach((item, index) => {
          addFoodItem(d, {
            id: newId(),
            date,
            meal: item.meal,
            name: item.name,
            kcal: item.kcal,
            amount: foodItemAmount(item),
            createdAt: base + index,
          });
        });
      });
      if (!ok) {
        showSaveError();
        return;
      }
      closeDialog();
      render({ keepScroll: true });
    });
  });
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
  const favs = editing ? [] : favouriteFoods(data);

  // Favourite chips, shown above Recent foods in Add food.
  const favsMarkup = (list) => (list.length ? `
          <span class="field-label">Favourites</span>
          <div class="quick-row">
            ${list.map((fav, index) => `<span class="fav-item"><button type="button" class="quick-chip fav-chip" data-fav="${index}"><span>${esc(fav.name)}</span><span class="recent-kcal">${fmt(fav.kcal)}</span></button><button type="button" class="fav-remove" data-fav-remove="${index}" aria-label="Remove ${esc(fav.name)} from favourites">${icons.close}</button></span>`).join('')}
          </div>` : '');

  const favsField = editing ? '' : `
        <div class="field" id="food-favs-wrap"${favs.length ? '' : ' hidden'}>
          ${favsMarkup(favs)}
        </div>`;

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
        ${favsField}
        ${recentsField}
        <div class="field">
          <label for="food-name">Food</label>
          <div class="food-name-row">
            <input id="food-name" class="input" maxlength="80" autocomplete="off" placeholder="e.g. Chicken salad" value="${esc(item?.name ?? '')}">
            <button type="button" class="fav-star" id="food-fav-btn" aria-pressed="false" aria-label="Save as favourite">${icons.star}</button>
          </div>
        </div>
        <div class="food-two-col">
          <div class="field">
            <label for="food-kcal">Calories (kcal each)</label>
            <input id="food-kcal" class="input" type="number" inputmode="numeric" min="1" max="${FOOD_MAX_KCAL}" step="1" placeholder="e.g. 520" value="${editing ? esc(item.kcal) : ''}">
          </div>
          <div class="field">
            <label for="food-amount">Amount</label>
            <input id="food-amount" class="input" type="number" inputmode="numeric" min="1" max="${FOOD_MAX_AMOUNT}" step="1" placeholder="1" value="${editing ? foodItemAmount(item) : '1'}">
          </div>
        </div>
        <p class="field-help food-total" id="food-total-hint" hidden></p>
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
  const amountEl = wrap.querySelector('#food-amount');
  const totalEl = wrap.querySelector('#food-total-hint');
  const errorEl = wrap.querySelector('[data-error]');
  const recentsWrap = wrap.querySelector('#food-recents-wrap');
  const favsWrap = wrap.querySelector('#food-favs-wrap');
  const starBtn = wrap.querySelector('#food-fav-btn');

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

  // The star shows on when a favourite with the typed name is saved.
  function syncStar() {
    const on = isFavouriteFood(load(), nameEl.value);
    starBtn.classList.toggle('on', on);
    starBtn.setAttribute('aria-pressed', String(on));
    starBtn.setAttribute('aria-label', on ? 'Remove from favourites' : 'Save as favourite');
  }

  function renderFavs() {
    if (!favsWrap) return;
    const list = favouriteFoods(load());
    favsWrap.hidden = list.length === 0;
    favsWrap.innerHTML = favsMarkup(list);
  }

  nameEl.addEventListener('input', () => {
    syncRecents();
    syncStar();
  });

  renderFavs();
  syncStar();

  // Show the sum only when the amount is two or more and both numbers are valid.
  function syncTotal() {
    const kcalRaw = kcalEl.value.trim();
    const amountRaw = amountEl.value.trim();
    const kcal = Number(kcalRaw);
    const amount = Number(amountRaw);
    const good = /^\d+$/.test(kcalRaw) && kcal >= 1 && kcal <= FOOD_MAX_KCAL
      && /^\d+$/.test(amountRaw) && amount >= 2 && amount <= FOOD_MAX_AMOUNT;
    totalEl.hidden = !good;
    if (good) totalEl.textContent = `${amount} × ${fmt(kcal)} = ${fmt(kcal * amount)} kcal total`;
  }
  kcalEl.addEventListener('input', syncTotal);
  amountEl.addEventListener('input', syncTotal);
  syncTotal();

  wrap.querySelectorAll('[data-recent]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const recent = recents[Number(chip.dataset.recent)];
      nameEl.value = recent.name;
      kcalEl.value = String(recent.kcal);
      selectMeal(recent.meal);
      syncRecents();
      syncTotal();
      syncStar();
      kcalEl.focus();
    });
  });

  // Favourite chips fill name, calories and meal with Amount 1. The small × removes a favourite.
  if (favsWrap) {
    favsWrap.addEventListener('click', (event) => {
      const chip = event.target.closest('[data-fav]');
      if (chip) {
        const fav = favouriteFoods(load())[Number(chip.dataset.fav)];
        if (!fav) return;
        nameEl.value = fav.name;
        kcalEl.value = String(fav.kcal);
        amountEl.value = '1';
        selectMeal(fav.meal);
        syncRecents();
        syncTotal();
        syncStar();
        kcalEl.focus();
        return;
      }
      const remove = event.target.closest('[data-fav-remove]');
      if (remove) {
        const fav = favouriteFoods(load())[Number(remove.dataset.favRemove)];
        if (!fav) return;
        if (!update((d) => toggleFavouriteFood(d, fav))) {
          showSaveError();
          return;
        }
        renderFavs();
        syncStar();
      }
    });
  }

  // Star saves the typed name, calories each and meal as a favourite, or removes it again.
  starBtn.addEventListener('click', () => {
    const name = nameEl.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      showError('Give this food a name first.', nameEl);
      return;
    }
    const current = load();
    if (!current) return;
    let ok;
    if (isFavouriteFood(current, name)) {
      ok = update((d) => toggleFavouriteFood(d, { name }));
    } else {
      const rawKcal = kcalEl.value.trim();
      const kcal = Number(rawKcal);
      if (!/^\d+$/.test(rawKcal) || kcal < 1 || kcal > FOOD_MAX_KCAL) {
        showError(`Enter the calories as a whole number from 1 to ${fmt(FOOD_MAX_KCAL)} first.`, kcalEl);
        return;
      }
      ok = update((d) => toggleFavouriteFood(d, { name, kcal, meal: chosenMeal }));
    }
    if (!ok) {
      showSaveError();
      return;
    }
    errorEl.hidden = true;
    renderFavs();
    syncStar();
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
    const rawAmount = amountEl.value.trim();
    const amount = Number(rawAmount);
    if (!/^\d+$/.test(rawAmount) || amount < 1 || amount > FOOD_MAX_AMOUNT) {
      showError(`Enter the amount as a whole number from 1 to ${FOOD_MAX_AMOUNT}.`, amountEl);
      return;
    }

    let ok;
    if (editing) {
      ok = update((d) => {
        const target = d.food.items.find((entry) => entry.id === item.id);
        if (!target) return;
        target.name = name;
        target.kcal = kcal;
        target.amount = amount;
        target.meal = chosenMeal;
      });
    } else {
      ok = update((d) => {
        addFoodItem(d, { id: newId(), date: day, meal: chosenMeal, name, kcal, amount, createdAt: Date.now() });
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
    const itemAmount = foodItemAmount(item);
    confirmDialog({
      title: 'Delete this food?',
      text: `“${item.name}${itemAmount > 1 ? ` ×${itemAmount}` : ''}” (${fmt(foodItemKcal(item))} kcal) will be removed.`,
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

export function foodView(param, rangeParam) {
  const data = load();
  if (!data) {
    location.replace('#/setup');
    return null;
  }
  const today = dateKey();

  if (param === 'breakdown') {
    const range = rangeParam === '7' || rangeParam === '90' ? rangeParam : '30';
    return breakdownView(data, today, range);
  }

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
    if (event.target.closest('#food-copy-btn')) {
      openCopyDialog(date, today);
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

// goals.js — life area screens, goal screens, and the area/goal forms.
// Routes handled here: #/area/<id>  #/goal/<id>  #/goal/<id>/edit  #/goal/new/<areaId>

import {
  load, update, newId, MAX_AREAS, sortedAreas, findArea, findGoal,
  goalsForArea, goalProgress, areaProgress, goalMetric, metricRemaining, formatMetric,
  metricHistory, recordMetricPoint, applyGoalMetric,
} from './store.js';
import {
  icons, esc, AREA_EMOJIS, openDialog, closeDialog, confirmDialog,
  showSaveError, formatDateKey, dateField, mountDateField, readDateField,
} from './ui.js';
import { dateKey, shortDateLabel } from './dates.js';
import { taskRow, toggleTask, openTaskDialog } from './tasks.js';
import { render } from './app.js';

/* ---------- Area dialog: add / edit a life area ---------- */

// existingNames: names to check against for duplicates (the caller leaves out the edited area).
// onSave({ name, icon }) runs after the dialog closes.
export function openAreaDialog({ area = null, existingNames = [], onSave }) {
  const editing = Boolean(area);
  const title = editing ? 'Edit life area' : 'Add life area';
  let chosen = area?.icon ?? AREA_EMOJIS[0];

  const wrap = openDialog(`
    <h2 class="dialog-title">${title}</h2>
    <form id="area-form" novalidate>
      <div class="form-stack">
        <div class="field">
          <label for="area-name">Name</label>
          <input id="area-name" class="input" maxlength="24" autocomplete="off" placeholder="e.g. Health" value="${esc(area?.name ?? '')}">
          <p class="field-error" data-error hidden></p>
        </div>
        <div class="field">
          <label id="area-icon-label">Icon</label>
          <div class="emoji-grid" role="group" aria-labelledby="area-icon-label">
            ${AREA_EMOJIS.map((emoji) => `
              <button type="button" class="emoji-opt${emoji === chosen ? ' selected' : ''}" data-emoji="${esc(emoji)}" aria-pressed="${emoji === chosen}">${esc(emoji)}</button>`).join('')}
          </div>
        </div>
      </div>
      <div class="dialog-actions dialog-actions-gap">
        <button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Save changes' : 'Add area'}</button>
      </div>
    </form>`, { label: title });

  const form = wrap.querySelector('#area-form');
  const nameInput = wrap.querySelector('#area-name');
  const errorEl = wrap.querySelector('[data-error]');

  wrap.querySelector('[data-act="cancel"]').addEventListener('click', closeDialog);

  wrap.querySelectorAll('.emoji-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      chosen = btn.dataset.emoji;
      wrap.querySelectorAll('.emoji-opt').forEach((other) => {
        const on = other === btn;
        other.classList.toggle('selected', on);
        other.setAttribute('aria-pressed', String(on));
      });
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nameInput.value.trim().replace(/\s+/g, ' ');
    if (!name) {
      errorEl.textContent = 'Give this area a name.';
      errorEl.hidden = false;
      nameInput.focus();
      return;
    }
    if (existingNames.some((existing) => existing.toLowerCase() === name.toLowerCase())) {
      errorEl.textContent = 'You already have an area with this name.';
      errorEl.hidden = false;
      nameInput.focus();
      return;
    }
    closeDialog();
    onSave({ name, icon: chosen });
  });

  return wrap;
}

// Add-area action used by the dashboard "Add area" button.
export function openAddArea() {
  const data = load();
  if (!data) return;

  if (data.areas.length >= MAX_AREAS) {
    const wrap = openDialog(`
      <h2 class="dialog-title">Maximum areas reached</h2>
      <p class="dialog-text">You have ${MAX_AREAS} areas, the most the wheel can show clearly. Delete an area to add another.</p>
      <div class="dialog-actions">
        <button type="button" class="btn btn-primary" data-act="ok">OK</button>
      </div>`, { label: 'Maximum areas reached' });
    wrap.querySelector('[data-act="ok"]').addEventListener('click', closeDialog);
    return;
  }

  openAreaDialog({
    existingNames: data.areas.map((a) => a.name),
    onSave: ({ name, icon }) => {
      const ok = update((d) => {
        const order = d.areas.reduce((max, a) => Math.max(max, a.order ?? 0), -1) + 1;
        d.areas.push({ id: newId(), name, icon, order });
      });
      if (!ok) {
        showSaveError();
        return;
      }
      render();
    },
  });
}

function editArea(areaId) {
  const data = load();
  const area = data && findArea(data, areaId);
  if (!area) return;

  openAreaDialog({
    area,
    existingNames: data.areas.filter((a) => a.id !== areaId).map((a) => a.name),
    onSave: ({ name, icon }) => {
      const ok = update((d) => {
        const target = findArea(d, areaId);
        if (target) {
          target.name = name;
          target.icon = icon;
        }
      });
      if (!ok) {
        showSaveError();
        return;
      }
      render();
    },
  });
}

/* ---------- Area screen: #/area/<id> ---------- */

export function areaView(areaId) {
  const data = load();
  if (!data) {
    location.replace('#/setup');
    return null;
  }
  const area = findArea(data, areaId);
  if (!area) {
    location.replace('#/dashboard');
    return null;
  }

  const goals = goalsForArea(data, areaId);
  const average = areaProgress(data, areaId);

  const goalRows = goals.map((goal) => {
    const pct = goalProgress(goal);
    const milestones = goal.milestones ?? [];
    const done = milestones.filter((m) => m.done).length;
    const metric = goalMetric(goal);
    const meta = metric
      ? `${formatMetric(metric.current, metric.unit)} of ${formatMetric(metric.target, metric.unit)}`
      : milestones.length ? `${done}/${milestones.length} milestones` : 'No milestones yet';
    return `
      <a class="goal-card" href="#/goal/${esc(goal.id)}">
        <div class="goal-card-top">
          <h3 class="goal-card-title">${esc(goal.title)}</h3>
          <span class="goal-card-meta">${esc(meta)}</span>
        </div>
        <div class="progress">
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <span class="progress-pct">${pct}%</span>
        </div>
      </a>`;
  }).join('');

  const meta = goals.length
    ? `${goals.length} goal${goals.length === 1 ? '' : 's'} · ${average ?? 0}% average progress`
    : 'No goals yet';

  return `
    <div class="topbar">
      <a class="icon-btn" href="#/dashboard/${esc(area.id)}" aria-label="Back to the wheel">${icons.back}</a>
      <div class="topbar-actions">
        <button type="button" class="icon-btn" id="edit-area-btn" aria-label="Edit area">${icons.edit}</button>
        <button type="button" class="icon-btn danger" id="delete-area-btn" aria-label="Delete area">${icons.trash}</button>
      </div>
    </div>

    <div class="area-hero">
      <span class="area-badge" aria-hidden="true">${esc(area.icon)}</span>
      <div>
        <h1 class="area-name">${esc(area.name)}</h1>
        <p class="area-meta">${esc(meta)}</p>
      </div>
    </div>

    ${goals.length
      ? `<div class="section-head">
          <h2 class="section-label">Goals</h2>
          <a class="btn btn-primary btn-compact" href="#/goal/new/${esc(area.id)}">${icons.plus} Add goal</a>
        </div>
        <div class="goal-list">${goalRows}</div>`
      : `
        <a class="btn btn-primary btn-compact area-add-goal" href="#/goal/new/${esc(area.id)}">${icons.plus} Add goal</a>
        <section class="card empty-card">
          <span class="placeholder-icon">${icons.target}</span>
          <h2 class="card-title">Add your first goal</h2>
          <p class="card-text">Break it into milestones or track a number, then watch your progress fill up.</p>
        </section>`}`;
}

export function mountArea(root, areaId) {
  root.querySelector('#edit-area-btn')?.addEventListener('click', () => editArea(areaId));
  root.querySelector('#delete-area-btn')?.addEventListener('click', () => openDeleteAreaDialog(areaId));
}

function openDeleteAreaDialog(areaId) {
  const data = load();
  const area = data && findArea(data, areaId);
  if (!area) return;

  const goals = goalsForArea(data, areaId);
  const goalWord = goals.length === 1 ? 'goal' : 'goals';
  const itWord = goals.length === 1 ? 'it' : 'them';

  // No goals: simple confirm.
  if (goals.length === 0) {
    confirmDialog({
      title: `Delete "${area.name}"?`,
      text: 'This area will be removed from your wheel. This cannot be undone.',
      confirmLabel: 'Delete area',
      danger: true,
      onConfirm: () => {
        const ok = update((d) => {
          d.areas = d.areas.filter((a) => a.id !== areaId);
          d.tasks.forEach((task) => {
            if (task.areaId === areaId) task.areaId = null;
          });
        });
        if (!ok) {
          showSaveError();
          return;
        }
        location.hash = '#/dashboard';
      },
    });
    return;
  }

  // Area has goals: ask to move them or delete them too.
  const others = sortedAreas(data).filter((a) => a.id !== areaId);
  const canMove = others.length > 0;

  const wrap = openDialog(`
    <h2 class="dialog-title">Delete "${esc(area.name)}"?</h2>
    <p class="dialog-text">This area has ${goals.length} ${goalWord}. What should happen to ${itWord}?</p>

    <label class="radio-row${canMove ? ' selected' : ''}">
      <input type="radio" name="area-delete-mode" value="move" ${canMove ? 'checked' : 'disabled'}>
      <span>Move ${itWord} to another area</span>
    </label>
    ${canMove
      ? `<select id="area-delete-target" class="input">
          ${others.map((a) => `<option value="${esc(a.id)}">${esc(a.icon)} ${esc(a.name)}</option>`).join('')}
        </select>`
      : '<p class="card-text">There is no other area to move them to.</p>'}

    <label class="radio-row${canMove ? '' : ' selected'}">
      <input type="radio" name="area-delete-mode" value="delete" ${canMove ? '' : 'checked'}>
      <span>Delete the ${goalWord} too</span>
    </label>

    <div class="dialog-actions">
      <button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button>
      <button type="button" class="btn btn-danger" data-act="ok">Delete area</button>
    </div>`, { label: 'Delete area' });

  wrap.querySelector('[data-act="cancel"]').addEventListener('click', closeDialog);

  const radios = [...wrap.querySelectorAll('input[name="area-delete-mode"]')];
  radios.forEach((radio) => {
    radio.addEventListener('change', () => {
      wrap.querySelectorAll('.radio-row').forEach((row) => {
        row.classList.toggle('selected', row.querySelector('input').checked);
      });
    });
  });

  wrap.querySelector('[data-act="ok"]').addEventListener('click', () => {
    const mode = radios.find((radio) => radio.checked)?.value ?? 'delete';
    const targetId = wrap.querySelector('#area-delete-target')?.value;
    closeDialog();

    const ok = update((d) => {
      const goalIds = new Set(d.goals.filter((g) => g.areaId === areaId).map((g) => g.id));

      if (mode === 'move' && targetId) {
        d.goals.forEach((g) => {
          if (g.areaId === areaId) g.areaId = targetId;
        });
        d.tasks.forEach((t) => {
          if (t.areaId === areaId) t.areaId = targetId;
        });
      } else {
        d.goals = d.goals.filter((g) => g.areaId !== areaId);
        d.tasks.forEach((t) => {
          if (goalIds.has(t.goalId)) t.goalId = null;
          if (t.areaId === areaId) t.areaId = null;
        });
      }

      d.areas = d.areas.filter((a) => a.id !== areaId);
    });

    if (!ok) {
      showSaveError();
      return;
    }
    location.hash = '#/dashboard';
  });
}

/* ---------- Goal form: #/goal/new/<areaId>  and  #/goal/<id>/edit ---------- */

function goalFormView({ goalId = null, areaId = null }) {
  const data = load();
  if (!data) {
    location.replace('#/setup');
    return null;
  }
  const areas = sortedAreas(data);
  const goal = goalId ? findGoal(data, goalId) : null;
  if ((goalId && !goal) || areas.length === 0) {
    location.replace('#/dashboard');
    return null;
  }

  const editing = Boolean(goal);
  const selectedAreaId = goal?.areaId ?? areaId ?? areas[0].id;
  const metric = goal ? goalMetric(goal) : null;
  const cancelHref = editing
    ? `#/goal/${esc(goal.id)}`
    : (areaId && findArea(data, areaId) ? `#/dashboard/${esc(areaId)}` : '#/dashboard');

  return `
    <div class="topbar">
      <a class="icon-btn" href="${cancelHref}" aria-label="Back">${icons.back}</a>
    </div>
    <h1 class="screen-title">${editing ? 'Edit goal' : 'New goal'}</h1>

    <form id="goal-form" class="form-stack" novalidate>
      <div class="field">
        <label for="goal-title">Goal title</label>
        <input id="goal-title" class="input" maxlength="80" autocomplete="off" placeholder="e.g. Run a half marathon" value="${esc(goal?.title ?? '')}">
        <p class="field-error" data-error hidden></p>
      </div>

      <div class="field">
        <label for="goal-area">Life area</label>
        <select id="goal-area" class="input">
          ${areas.map((a) => `<option value="${esc(a.id)}"${a.id === selectedAreaId ? ' selected' : ''}>${esc(a.icon)} ${esc(a.name)}</option>`).join('')}
        </select>
      </div>

      <div class="field">
        <label id="goal-mode-label">How do you track progress?</label>
        <div class="day-picker" role="group" aria-labelledby="goal-mode-label">
          <button type="button" class="day-chip${metric ? '' : ' selected'}" data-mode="milestones" aria-pressed="${!metric}">Milestones</button>
          <button type="button" class="day-chip${metric ? ' selected' : ''}" data-mode="number" aria-pressed="${Boolean(metric)}">A number</button>
        </div>
      </div>

      <div id="goal-metric-fields" class="form-stack"${metric ? '' : ' hidden'}>
        <div class="metric-grid">
          <div class="field">
            <label for="goal-metric-start">Start</label>
            <input id="goal-metric-start" class="input" type="number" inputmode="decimal" step="any" placeholder="e.g. 0" value="${metric ? esc(metric.start) : ''}">
          </div>
          <div class="field">
            <label for="goal-metric-current">Current <span class="optional">(now)</span></label>
            <input id="goal-metric-current" class="input" type="number" inputmode="decimal" step="any" placeholder="Same as start" value="${metric ? esc(metric.current) : ''}">
          </div>
          <div class="field">
            <label for="goal-metric-target">Target</label>
            <input id="goal-metric-target" class="input" type="number" inputmode="decimal" step="any" placeholder="e.g. 5000" value="${metric ? esc(metric.target) : ''}">
          </div>
          <div class="field">
            <label for="goal-metric-unit">Unit <span class="optional">(optional)</span></label>
            <input id="goal-metric-unit" class="input" maxlength="8" autocomplete="off" spellcheck="false" placeholder="e.g. £, kg" value="${metric ? esc(metric.unit) : ''}">
          </div>
        </div>
        <p class="field-help">For example: save from £0 to £5,000, or lose weight from 85 kg to 75 kg. You update the current number as you go.</p>
        <p class="field-error" data-metric-error hidden></p>
      </div>

      <div class="field">
        <label for="goal-why">Why this matters <span class="optional">(optional)</span></label>
        <textarea id="goal-why" class="input" rows="3" maxlength="500" placeholder="How will this goal improve your year?">${esc(goal?.why ?? '')}</textarea>
      </div>

      <div class="field">
        <span class="field-label">Target date <span class="optional">(optional)</span></span>
        ${dateField('goal-target', goal?.targetDate ?? '')}
      </div>

      <button type="submit" class="btn btn-primary btn-block">${editing ? 'Save changes' : 'Add goal'}</button>
      <a class="btn btn-ghost btn-block" href="${cancelHref}">Cancel</a>
    </form>`;
}

function mountGoalForm(root, { goalId = null, areaId = null } = {}) {
  const form = root.querySelector('#goal-form');
  const metricFields = root.querySelector('#goal-metric-fields');
  const metricError = root.querySelector('[data-metric-error]');
  mountDateField(root, 'goal-target');
  let mode = root.querySelector('.day-chip[data-mode].selected')?.dataset.mode ?? 'milestones';

  root.querySelectorAll('.day-chip[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      root.querySelectorAll('.day-chip[data-mode]').forEach((other) => {
        const on = other === btn;
        other.classList.toggle('selected', on);
        other.setAttribute('aria-pressed', String(on));
      });
      metricFields.hidden = mode !== 'number';
      metricError.hidden = true;
    });
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const titleEl = root.querySelector('#goal-title');
    const errorEl = root.querySelector('[data-error]');
    const title = titleEl.value.trim().replace(/\s+/g, ' ');
    if (!title) {
      errorEl.textContent = 'Give your goal a title.';
      errorEl.hidden = false;
      titleEl.focus();
      return;
    }

    const chosenAreaId = root.querySelector('#goal-area').value || areaId || '';
    const why = root.querySelector('#goal-why').value.trim();
    const targetDate = readDateField(root, 'goal-target');

    let metric = null;
    if (mode === 'number') {
      const readNumber = (selector) => {
        const raw = root.querySelector(selector).value.trim();
        return raw === '' ? null : Number(raw);
      };
      const fail = (message, selector) => {
        metricError.textContent = message;
        metricError.hidden = false;
        root.querySelector(selector).focus();
      };
      const start = readNumber('#goal-metric-start');
      const target = readNumber('#goal-metric-target');
      const currentRaw = readNumber('#goal-metric-current');
      const unit = root.querySelector('#goal-metric-unit').value.trim().slice(0, 8);

      if (start === null || !Number.isFinite(start)) { fail('Enter the starting number.', '#goal-metric-start'); return; }
      if (target === null || !Number.isFinite(target)) { fail('Enter the target number.', '#goal-metric-target'); return; }
      if (start === target) { fail('Start and target must be different.', '#goal-metric-target'); return; }
      const current = currentRaw === null ? start : currentRaw;
      if (!Number.isFinite(current)) { fail('Enter the current number as a number.', '#goal-metric-current'); return; }
      metric = { start, target, current, unit };
    }

    if (goalId) {
      const ok = update((d) => {
        const goal = findGoal(d, goalId);
        if (goal) {
          goal.title = title;
          goal.areaId = chosenAreaId || goal.areaId;
          goal.why = why;
          goal.targetDate = targetDate;
          if (metric) goal.metric = applyGoalMetric(goal, metric, dateKey());
          else delete goal.metric;
          // Keep linked tasks pointing at the goal's new area.
          d.tasks.forEach((task) => {
            if (task.goalId === goalId) task.areaId = goal.areaId;
          });
        }
      });
      if (!ok) {
        showSaveError();
        return;
      }
      location.hash = `#/goal/${goalId}`;
    } else {
      const id = newId();
      const ok = update((d) => {
        const goal = {
          id,
          areaId: chosenAreaId,
          title,
          why,
          targetDate,
          milestones: [],
          notes: '',
          createdAt: Date.now(),
        };
        if (metric) goal.metric = metric;
        d.goals.push(goal);
      });
      if (!ok) {
        showSaveError();
        return;
      }
      location.hash = `#/goal/${id}`;
    }
  });
}

/* ---------- Goal screen: #/goal/<id> ---------- */

// Small line chart of a number goal's history (start → now). Not tappable.
function metricChart(goal, today, metric) {
  const points = metricHistory(goal, today);
  if (points.length === 0) return '';
  const W = 340;
  const left = 6;
  const plotW = W - left * 2;
  const topY = 40;
  const baseY = 122;
  const PH = baseY - topY;
  const values = points.map((point) => point.value);
  let minVal = Math.min(...values);
  let maxVal = Math.max(...values);
  if (minVal === maxVal) {
    const pad = Math.abs(minVal) > 0 ? Math.abs(minVal) * 0.08 : 1;
    minVal -= pad;
    maxVal += pad;
  } else {
    const pad = (maxVal - minVal) * 0.12;
    minVal -= pad;
    maxVal += pad;
  }
  const dayStamp = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  const firstDay = dayStamp(points[0].date);
  const lastDay = dayStamp(points[points.length - 1].date);
  const span = lastDay - firstDay;
  const x = (key) => (span > 0 ? left + ((dayStamp(key) - firstDay) / span) * plotW : W - left);
  const y = (value) => baseY - ((value - minVal) / (maxVal - minVal)) * PH;

  const linePts = points.map((point) => `${x(point.date).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const firstX = span > 0 ? x(points[0].date).toFixed(1) : left;
  const lastX = x(points[points.length - 1].date).toFixed(1);
  const lastY = y(points[points.length - 1].value).toFixed(1);
  const midY = y((minVal + maxVal) / 2).toFixed(1);

  let body = `<line x1="${left}" y1="${midY}" x2="${W - left}" y2="${midY}" class="metric-grid"/>`;
  if (span > 0) {
    body += `<polygon points="${firstX},${baseY} ${linePts} ${lastX},${baseY}" class="metric-area"/>`;
    body += `<polyline points="${linePts}" class="metric-line"/>`;
  } else {
    body += `<line x1="${left}" y1="${lastY}" x2="${W - left}" y2="${lastY}" class="metric-line"/>`;
  }
  points.forEach((point, index) => {
    const isLast = index === points.length - 1;
    body += `<circle cx="${x(point.date).toFixed(1)}" cy="${y(point.value).toFixed(1)}" r="${isLast ? 4 : 3}" class="metric-dot${isLast ? ' last' : ''}"/>`;
  });

  const startText = formatMetric(points[0].value, metric.unit);
  const nowText = formatMetric(metric.current, metric.unit);
  body += `<text x="${left}" y="15" class="metric-label-start">Started ${esc(startText)}</text>`;
  body += `<text x="${W - left}" y="15" text-anchor="end" class="metric-label-now">Now ${esc(nowText)}</text>`;
  const firstLabel = shortDateLabel(points[0].date);
  const lastLabel = shortDateLabel(points[points.length - 1].date);
  if (span > 0 && firstLabel !== lastLabel) {
    body += `<text x="${left}" y="${baseY + 16}" text-anchor="start" class="metric-day-label">${esc(firstLabel)}</text>`;
    body += `<text x="${W - left}" y="${baseY + 16}" text-anchor="end" class="metric-day-label">${esc(lastLabel)}</text>`;
  } else {
    body += `<text x="${W - left}" y="${baseY + 16}" text-anchor="end" class="metric-day-label">${esc(lastLabel)}</text>`;
  }

  const aria = `Progress history: started at ${startText} on ${firstLabel}, now ${nowText} on ${lastLabel}`;
  return `<svg class="metric-chart" viewBox="0 0 ${W} 146" role="img" aria-label="${esc(aria)}">${body}</svg>`;
}

function goalMilestoneRow(milestone) {
  return `
    <div class="check-row${milestone.done ? ' done' : ''}">
      <button type="button" class="check-btn" role="checkbox" aria-checked="${milestone.done}" data-ms-toggle="${esc(milestone.id)}" aria-label="Milestone: ${esc(milestone.title)}">
        <span class="check-box">${icons.check}</span>
      </button>
      <span class="check-text"><span class="check-title">${esc(milestone.title)}</span></span>
      <button type="button" class="row-action" data-ms-del="${esc(milestone.id)}" aria-label="Delete milestone: ${esc(milestone.title)}">${icons.close}</button>
    </div>`;
}

function goalView(goalId) {
  const data = load();
  if (!data) {
    location.replace('#/setup');
    return null;
  }
  const goal = findGoal(data, goalId);
  if (!goal) {
    location.replace('#/dashboard');
    return null;
  }

  const today = dateKey();
  const area = findArea(data, goal.areaId);
  // Back goes to the focused wheel of the goal's area (the area in the middle, its goals around it).
  const backHref = area ? `#/dashboard/${esc(area.id)}` : '#/dashboard';
  const target = goal.targetDate ? formatDateKey(goal.targetDate) : '';

  const milestones = goal.milestones ?? [];
  const doneCount = milestones.filter((m) => m.done).length;
  const metric = goalMetric(goal);
  const pct = goalProgress(goal);
  const complete = metric ? pct >= 100 : (milestones.length > 0 && doneCount === milestones.length);
  const remaining = metric ? metricRemaining(metric) : 0;
  const progressNote = metric
    ? `${formatMetric(metric.current, metric.unit)} of ${formatMetric(metric.target, metric.unit)}`
    : milestones.length ? `${doneCount} of ${milestones.length} milestones done` : 'No milestones yet';

  const linkedTasks = data.tasks
    .filter((task) => task.goalId === goal.id)
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.createdAt ?? 0) - (b.createdAt ?? 0));

  return `
    <div class="topbar">
      <a class="icon-btn" href="${backHref}" aria-label="Back">${icons.back}</a>
      <div class="topbar-actions">
        <a class="icon-btn" href="#/goal/${esc(goal.id)}/edit" aria-label="Edit goal">${icons.edit}</a>
        <button type="button" class="icon-btn danger" id="delete-goal-btn" aria-label="Delete goal">${icons.trash}</button>
      </div>
    </div>

    <h1 class="goal-title">${esc(goal.title)}</h1>

    ${(area || target) ? `
    <div class="goal-chips">
      ${area ? `<a class="chip chip-link" href="#/area/${esc(area.id)}">${esc(area.icon)} ${esc(area.name)}</a>` : ''}
      ${target ? `<span class="date-chip">${icons.calendar} ${esc(target)}</span>` : ''}
    </div>` : ''}

    <section class="card goal-progress-card" aria-label="Goal progress">
      <div class="goal-progress">
        <div class="goal-progress-top">
          <span class="goal-pct">${pct}%${complete ? '<span class="badge-done">Complete</span>' : ''}</span>
          <span class="goal-pct-note">${esc(progressNote)}</span>
        </div>
        <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Goal progress"><div class="progress-fill" style="width:${pct}%"></div></div>
        ${metric ? `
        <div class="goal-metric-line">
          <span>${remaining > 0 ? `<strong>${esc(formatMetric(remaining, metric.unit))}</strong> to go` : '<strong>Target reached</strong>'}</span>
          <span>Started at ${esc(formatMetric(metric.start, metric.unit))}</span>
        </div>` : ''}
      </div>
    </section>

    ${goal.why ? `
      <section class="card">
        <p class="card-label">Why this matters</p>
        <p class="goal-why">${esc(goal.why)}</p>
      </section>` : ''}

    ${metric ? `
    <section class="card" aria-label="Update progress">
      <div class="card-head">
        <h2 class="card-title">Update progress</h2>
        <span class="card-count">Now: ${esc(formatMetric(metric.current, metric.unit))}</span>
      </div>
      ${metricChart(goal, today, metric)}
      <p class="list-empty">Type the new number and tap Save.</p>
      <form id="metric-form" class="inline-add" novalidate>
        <input id="metric-input" class="input" type="number" inputmode="decimal" step="any" value="${esc(metric.current)}" aria-label="Current number">
        <button type="submit" class="btn btn-ghost">${icons.check} Save</button>
      </form>
      <p class="field-error" data-metric-error hidden></p>
    </section>` : `
    <section class="card" aria-label="Milestones">
      <div class="card-head">
        <h2 class="card-title">Milestones</h2>
        <span class="card-count">${milestones.length ? `${doneCount}/${milestones.length} done` : '0'}</span>
      </div>
      ${milestones.length
        ? `<div class="list">${milestones.map(goalMilestoneRow).join('')}</div>`
        : '<p class="list-empty">No milestones yet. Add the first step below.</p>'}
      <form id="milestone-form" class="inline-add" novalidate>
        <input id="milestone-input" class="input" maxlength="90" autocomplete="off" placeholder="Add a milestone…" aria-label="New milestone">
        <button type="submit" class="btn btn-ghost">${icons.plus} Add</button>
      </form>
    </section>`}

    <section class="card" aria-label="Linked tasks">
      <div class="card-head">
        <h2 class="card-title">Tasks</h2>
        <span class="card-count">${linkedTasks.length ? `${linkedTasks.filter((t) => !t.done).length} open` : '0'}</span>
      </div>
      ${linkedTasks.length
        ? `<div class="list">${linkedTasks.map((task) => taskRow(task, { today, data, showGoal: false })).join('')}</div>`
        : '<p class="list-empty">No tasks for this goal yet.</p>'}
      <form id="goal-task-form" class="inline-add" novalidate>
        <input id="goal-task-input" class="input" maxlength="120" autocomplete="off" placeholder="Add a task for this goal…" aria-label="New task for this goal">
        <button type="submit" class="btn btn-ghost">${icons.plus} Add</button>
      </form>
    </section>

    <section class="card" aria-label="Goal notes">
      <div class="card-head">
        <h2 class="card-title">Notes</h2>
      </div>
      <textarea id="goal-notes" class="input notes-area" rows="5" placeholder="Write a note about this goal…" aria-label="Goal notes">${esc(goal.notes ?? '')}</textarea>
      <p class="saved-note" id="notes-status" aria-live="polite"></p>
    </section>`;
}

function setMilestone(goalId, msId, change) {
  return update((d) => {
    const milestone = findGoal(d, goalId)?.milestones?.find((m) => m.id === msId);
    if (milestone) change(milestone);
  });
}

function mountGoal(root, goalId) {
  // Update the current number of a number goal.
  const metricForm = root.querySelector('#metric-form');
  if (metricForm) {
    const metricInput = root.querySelector('#metric-input');
    const metricError = root.querySelector('[data-metric-error]');
    metricForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const raw = metricInput.value.trim();
      const value = raw === '' ? NaN : Number(raw);
      if (!Number.isFinite(value)) {
        metricError.textContent = 'Enter a number.';
        metricError.hidden = false;
        metricInput.focus();
        return;
      }
      const ok = update((d) => {
        const goal = findGoal(d, goalId);
        if (goal && goalMetric(goal)) recordMetricPoint(goal, value, dateKey());
      });
      if (!ok) showSaveError();
      else render({ keepScroll: true });
    });
  }

  // Add a milestone.
  const milestoneForm = root.querySelector('#milestone-form');
  const milestoneInput = root.querySelector('#milestone-input');
  milestoneForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = milestoneInput.value.trim().replace(/\s+/g, ' ');
    if (!title) {
      milestoneInput.focus();
      return;
    }
    const ok = update((d) => {
      const goal = findGoal(d, goalId);
      if (!goal) return;
      if (!Array.isArray(goal.milestones)) goal.milestones = [];
      goal.milestones.push({ id: newId(), title, done: false });
    });
    if (!ok) showSaveError();
    else render({ keepScroll: true, focus: '#milestone-input' });
  });

  // Add a task linked to this goal.
  const taskForm = root.querySelector('#goal-task-form');
  const taskInput = root.querySelector('#goal-task-input');
  taskForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const title = taskInput.value.trim().replace(/\s+/g, ' ');
    if (!title) {
      taskInput.focus();
      return;
    }
    const areaId = findGoal(load(), goalId)?.areaId ?? null;
    const ok = update((d) => {
      d.tasks.push({
        id: newId(), title, done: false, due: '', goalId, areaId,
        createdAt: Date.now(), completedOn: null,
      });
    });
    if (!ok) showSaveError();
    else render({ keepScroll: true, focus: '#goal-task-input' });
  });

  // Notes save as you type.
  const notesEl = root.querySelector('#goal-notes');
  const notesStatus = root.querySelector('#notes-status');
  notesEl.addEventListener('input', () => {
    const ok = update((d) => {
      const goal = findGoal(d, goalId);
      if (goal) goal.notes = notesEl.value;
    });
    notesStatus.textContent = ok ? 'Saved' : 'Could not save. Your phone storage may be full.';
    notesStatus.classList.toggle('error', !ok);
  });

  // Clicks inside the lists (one handler per screen draw).
  root.onclick = (event) => {
    const toggle = event.target.closest('[data-ms-toggle]');
    if (toggle) {
      const ok = setMilestone(goalId, toggle.dataset.msToggle, (m) => { m.done = !m.done; });
      if (!ok) showSaveError();
      else render({ keepScroll: true });
      return;
    }

    const del = event.target.closest('[data-ms-del]');
    if (del) {
      const msId = del.dataset.msDel;
      const ok = update((d) => {
        const goal = findGoal(d, goalId);
        if (goal?.milestones) goal.milestones = goal.milestones.filter((m) => m.id !== msId);
      });
      if (!ok) showSaveError();
      else render({ keepScroll: true });
      return;
    }

    const taskToggle = event.target.closest('[data-task-toggle]');
    if (taskToggle) {
      if (toggleTask(taskToggle.dataset.taskToggle)) render({ keepScroll: true });
      return;
    }

    const taskEdit = event.target.closest('[data-task-edit]');
    if (taskEdit) {
      openTaskDialog({ taskId: taskEdit.dataset.taskEdit });
      return;
    }

    if (event.target.closest('#delete-goal-btn')) deleteGoal(goalId);
  };
}

function deleteGoal(goalId) {
  const data = load();
  const goal = data && findGoal(data, goalId);
  if (!goal) return;

  confirmDialog({
    title: `Delete "${goal.title}"?`,
    text: 'The goal and its progress will be removed. Tasks linked to it will stay, but they lose the link.',
    confirmLabel: 'Delete goal',
    danger: true,
    onConfirm: () => {
      const ok = update((d) => {
        d.tasks.forEach((t) => {
          if (t.goalId === goalId) t.goalId = null;
        });
        d.goals = d.goals.filter((g) => g.id !== goalId);
      });
      if (!ok) {
        showSaveError();
        return;
      }
      const after = load();
      const areaStillThere = after && findArea(after, goal.areaId);
      location.hash = areaStillThere ? `#/dashboard/${goal.areaId}` : '#/dashboard';
    },
  });
}

/* ---------- Goal route: picks the form or the overview ---------- */

export function goalRouteView(...params) {
  const [first, second] = params;
  if (first === 'new') return goalFormView({ areaId: second || null });
  if (second === 'edit') return goalFormView({ goalId: first });
  return goalView(first);
}

export function mountGoalRoute(root, ...params) {
  const [first, second] = params;
  if (first === 'new') mountGoalForm(root, { areaId: second || null });
  else if (second === 'edit') mountGoalForm(root, { goalId: first });
  else mountGoal(root, first);
}

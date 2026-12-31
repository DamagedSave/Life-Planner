// tasks.js — the Tasks tab (Today / All), the task dialog, and shared task rows.
// Routes handled here: #/tasks (Today)  #/tasks/all

import {
  load, update, newId, sortedAreas, findArea, findGoal, goalsForArea,
} from './store.js';
import {
  icons, esc, openDialog, closeDialog, showSaveError,
  dateField, mountDateField, readDateField, setDateField,
} from './ui.js';
import { dateKey, shiftDateKey, dueLabel, formatDateKey } from './dates.js';
import { render } from './app.js';

/* ---------- Shared pieces ---------- */

// Tasks shown in Today: open tasks due today or overdue, plus tasks ticked today (if they were due by today).
export function tasksForToday(data, today = dateKey()) {
  const dueByToday = (task) => Boolean(task.due) && task.due <= today;
  return data.tasks
    .filter((task) => {
      if (!dueByToday(task)) return false;
      if (task.done) return task.completedOn === today;
      return true;
    })
    .sort((a, b) => Number(a.done) - Number(b.done)
      || a.due.localeCompare(b.due)
      || (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

// One task row: checkbox on the left, text in the middle (tap to edit).
export function taskRow(task, { today = dateKey(), data, showGoal = true } = {}) {
  // Done tasks show the plain date; open tasks show Today / Tomorrow / an Overdue pill.
  const due = task.due ? (task.done ? formatDateKey(task.due) : dueLabel(task.due, today)) : '';
  const overdue = !task.done && Boolean(task.due) && task.due < today;
  const goal = showGoal && task.goalId && data ? findGoal(data, task.goalId) : null;
  const area = goal && data ? findArea(data, goal.areaId) : null;

  const meta = [];
  if (overdue) {
    meta.push('<span class="pill pill-overdue">Overdue</span>');
    meta.push(`<span>${esc(formatDateKey(task.due))}</span>`);
  } else if (due) {
    meta.push(`<span>${esc(due)}</span>`);
  }
  if (goal) {
    meta.push(`<span class="goal-chip"><span aria-hidden="true">${esc(area ? area.icon : '🎯')}</span><span class="goal-chip-title">${esc(goal.title)}</span></span>`);
  }

  return `
    <div class="check-row${task.done ? ' done' : ''}">
      <button type="button" class="check-btn" role="checkbox" aria-checked="${task.done}" data-task-toggle="${esc(task.id)}" aria-label="${task.done ? 'Mark as not done' : 'Mark as done'}: ${esc(task.title)}">
        <span class="check-box">${icons.check}</span>
      </button>
      <button type="button" class="check-text task-btn" data-task-edit="${esc(task.id)}">
        <span class="check-title">${esc(task.title)}</span>
        ${meta.length ? `<span class="task-meta">${meta.join('')}</span>` : ''}
      </button>
    </div>`;
}

// Flips done / not done and records the day it was completed.
export function toggleTask(taskId) {
  const today = dateKey();
  const ok = update((d) => {
    const task = d.tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (task.done) {
      task.done = false;
      task.completedOn = null;
    } else {
      task.done = true;
      task.completedOn = today;
    }
  });
  if (!ok) showSaveError();
  return ok;
}

/* ---------- Task dialog: add / edit ---------- */

function goalOptionsHtml(data, selectedGoalId) {
  const groups = sortedAreas(data).map((area) => {
    const goals = goalsForArea(data, area.id);
    if (goals.length === 0) return '';
    return `<optgroup label="${esc(area.icon)} ${esc(area.name)}">${goals.map((goal) =>
      `<option value="${esc(goal.id)}"${goal.id === selectedGoalId ? ' selected' : ''}>${esc(goal.title)}</option>`).join('')}</optgroup>`;
  }).join('');
  return `<option value="">No goal (on its own)</option>${groups}`;
}

export function openTaskDialog({ taskId = null, defaultDue = '', defaultGoalId = null } = {}) {
  const data = load();
  if (!data) return;

  const task = taskId ? data.tasks.find((t) => t.id === taskId) : null;
  if (taskId && !task) return;

  const editing = Boolean(task);
  const title = editing ? 'Edit task' : 'New task';
  const currentDue = editing ? (task.due ?? '') : (defaultDue ?? '');
  const currentGoal = editing ? (task.goalId ?? '') : (defaultGoalId ?? '');
  const today = dateKey();
  const overdue = editing && !task.done && Boolean(task.due) && task.due < today;

  const wrap = openDialog(`
    <h2 class="dialog-title">${title}</h2>
    ${overdue ? `
      <div class="overdue-moves" role="group" aria-label="Move this overdue task">
        <button type="button" class="btn btn-ghost overdue-move" data-task-move="today">Move to Today</button>
        <button type="button" class="btn btn-ghost overdue-move" data-task-move="tomorrow">Move to Tomorrow</button>
      </div>` : ''}
    <form id="task-form" novalidate>
      <div class="form-stack">
        <div class="field">
          <label for="task-title">Task</label>
          <input id="task-title" class="input" maxlength="120" autocomplete="off" placeholder="e.g. Buy running shoes" value="${esc(task?.title ?? '')}">
          <p class="field-error" data-error hidden></p>
        </div>
        <div class="field">
          <span class="field-label">Due date <span class="optional">(optional)</span></span>
          ${dateField('task-due', currentDue)}
          <div class="quick-row" aria-label="Quick date choices">
            <button type="button" class="quick-chip" data-quick="today">Today</button>
            <button type="button" class="quick-chip" data-quick="tomorrow">Tomorrow</button>
            <button type="button" class="quick-chip" data-quick="none">No date</button>
          </div>
        </div>
        <div class="field">
          <label for="task-goal">Linked goal <span class="optional">(optional)</span></label>
          <select id="task-goal" class="input">${goalOptionsHtml(data, currentGoal)}</select>
        </div>
      </div>
      <div class="dialog-actions dialog-actions-gap">
        ${editing ? '<button type="button" class="btn btn-danger-ghost" data-act="delete">Delete</button>' : ''}
        <button type="button" class="btn btn-ghost" data-act="cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${editing ? 'Save' : 'Add task'}</button>
      </div>
    </form>`, { label: title });

  const form = wrap.querySelector('#task-form');
  const titleEl = wrap.querySelector('#task-title');
  const errorEl = wrap.querySelector('[data-error]');
  const goalSelect = wrap.querySelector('#task-goal');

  wrap.querySelector('[data-act="cancel"]').addEventListener('click', closeDialog);

  // Overdue tasks: one tap moves the due date to today or tomorrow and closes the dialog.
  wrap.querySelectorAll('[data-task-move]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const due = btn.dataset.taskMove === 'today' ? today : shiftDateKey(today, 1);
      const ok = update((d) => {
        const target = d.tasks.find((t) => t.id === task.id);
        if (!target) return;
        target.due = due;
      });
      if (!ok) {
        showSaveError();
        return;
      }
      closeDialog();
      render({ keepScroll: true });
    });
  });

  // Quick date chips stay in sync with the date selects.
  const chips = [...wrap.querySelectorAll('[data-quick]')];
  function syncChips() {
    const value = readDateField(wrap, 'task-due');
    const tomorrow = shiftDateKey(today, 1);
    chips.forEach((chip) => {
      const q = chip.dataset.quick;
      const on = (q === 'today' && value === today)
        || (q === 'tomorrow' && value === tomorrow)
        || (q === 'none' && value === '');
      chip.classList.toggle('selected', on);
    });
  }
  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const q = chip.dataset.quick;
      setDateField(wrap, 'task-due', q === 'today' ? today : q === 'tomorrow' ? shiftDateKey(today, 1) : '');
      syncChips();
    });
  });
  mountDateField(wrap, 'task-due', { onChange: syncChips });
  syncChips();

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const newTitle = titleEl.value.trim().replace(/\s+/g, ' ');
    if (!newTitle) {
      errorEl.textContent = 'Give this task a title.';
      errorEl.hidden = false;
      titleEl.focus();
      return;
    }
    const due = readDateField(wrap, 'task-due');
    const goalId = goalSelect.value || null;
    const fresh = load();
    const goal = goalId && fresh ? findGoal(fresh, goalId) : null;
    const areaId = goal ? goal.areaId : null;

    let ok;
    if (editing) {
      ok = update((d) => {
        const target = d.tasks.find((t) => t.id === task.id);
        if (!target) return;
        target.title = newTitle;
        target.due = due;
        target.goalId = goalId;
        target.areaId = areaId;
      });
    } else {
      ok = update((d) => {
        d.tasks.push({
          id: newId(),
          title: newTitle,
          done: false,
          due,
          goalId,
          areaId,
          createdAt: Date.now(),
          completedOn: null,
        });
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
    const ok = update((d) => {
      d.tasks = d.tasks.filter((t) => t.id !== task.id);
    });
    if (!ok) {
      showSaveError();
      return;
    }
    render({ keepScroll: true });
  });

  return wrap;
}

/* ---------- Tasks screen: #/tasks and #/tasks/all ---------- */

function emptyCard(title, text) {
  return `
    <section class="card empty-card">
      <span class="placeholder-icon">${icons.tasks}</span>
      <h2 class="card-title">${esc(title)}</h2>
      <p class="card-text">${esc(text)}</p>
    </section>`;
}

function todaySection(data, today) {
  const tasks = tasksForToday(data, today);
  if (tasks.length === 0) {
    return emptyCard('Nothing due today', 'Add a task, or give one a date in the All tab.');
  }
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const overdue = open.filter((t) => t.due && t.due < today)
    .sort((a, b) => a.due.localeCompare(b.due) || (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const dueToday = open.filter((t) => t.due === today)
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const groupCard = (title, list, count) => `
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${title}</h2>
        <span class="card-count">${count}</span>
      </div>
      <div class="list">${list.map((task) => taskRow(task, { today, data })).join('')}</div>
    </section>`;
  let html = '';
  if (overdue.length) html += groupCard('Overdue', overdue, `${overdue.length} open`);
  const todayList = [...dueToday, ...done];
  if (todayList.length) {
    html += groupCard('Today', todayList, `${dueToday.length} open${done.length ? ` · ${done.length} done` : ''}`);
  }
  return html;
}

function allSection(data, today) {
  if (data.tasks.length === 0) {
    return emptyCard('No tasks yet', 'Add your first task. You can give it a date or link it to a goal.');
  }

  const open = data.tasks.filter((t) => !t.done);
  const byDue = (a, b) => (a.due ?? '').localeCompare(b.due ?? '') || (a.createdAt ?? 0) - (b.createdAt ?? 0);
  const groups = [
    { title: 'Overdue', tasks: open.filter((t) => t.due && t.due < today).sort(byDue) },
    { title: 'Today', tasks: open.filter((t) => t.due === today).sort(byDue) },
    { title: 'Upcoming', tasks: open.filter((t) => t.due && t.due > today).sort(byDue) },
    { title: 'No date', tasks: open.filter((t) => !t.due).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)) },
  ];
  const done = data.tasks
    .filter((t) => t.done)
    .sort((a, b) => (b.completedOn ?? '').localeCompare(a.completedOn ?? '') || (b.createdAt ?? 0) - (a.createdAt ?? 0));

  let html = groups.filter((group) => group.tasks.length > 0).map((group) => `
    <section class="card">
      <div class="card-head">
        <h2 class="card-title">${group.title}</h2>
        <span class="card-count">${group.tasks.length}</span>
      </div>
      <div class="list">${group.tasks.map((task) => taskRow(task, { today, data })).join('')}</div>
    </section>`).join('');

  if (done.length > 0) {
    html += `
      <details class="card details">
        <summary>
          <span class="details-title">Done</span>
          <span class="details-right">
            <span class="card-count">${done.length}</span>
            <span class="details-chevron">${icons.chevron}</span>
          </span>
        </summary>
        <div class="list">${done.map((task) => taskRow(task, { today, data })).join('')}</div>
      </details>`;
  }
  return html;
}

export function tasksView(filter) {
  const data = load();
  if (!data) {
    location.replace('#/setup');
    return null;
  }
  const today = dateKey();
  const mode = filter === 'all' ? 'all' : 'today';
  const body = mode === 'today' ? todaySection(data, today) : allSection(data, today);

  return `
    <div class="screen-head">
      <h1 class="screen-title">Tasks</h1>
      <button type="button" class="btn btn-primary btn-compact" id="add-task-btn">${icons.plus} Add task</button>
    </div>

    <div class="seg" role="tablist" aria-label="Task views">
      <a href="#/tasks" role="tab" aria-selected="${mode === 'today'}" class="${mode === 'today' ? 'active' : ''}">Today</a>
      <a href="#/tasks/all" role="tab" aria-selected="${mode === 'all'}" class="${mode === 'all' ? 'active' : ''}">All</a>
    </div>

    ${body}`;
}

export function mountTasks(root, filter) {
  const mode = filter === 'all' ? 'all' : 'today';

  root.onclick = (event) => {
    if (event.target.closest('#add-task-btn')) {
      openTaskDialog({ defaultDue: mode === 'today' ? dateKey() : '' });
      return;
    }
    const toggle = event.target.closest('[data-task-toggle]');
    if (toggle) {
      if (toggleTask(toggle.dataset.taskToggle)) render({ keepScroll: true });
      return;
    }
    const edit = event.target.closest('[data-task-edit]');
    if (edit) openTaskDialog({ taskId: edit.dataset.taskEdit });
  };
}

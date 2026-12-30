// wheel.js — the hub wheel shown at the top of the dashboard.
//
// Two views of the same wheel:
//   Root view   — the app title ("Sam's 2027") is the centre hub; each life area is a spoke and a tappable node.
//   Focus view  — after tapping an area: the area becomes the centre hub, its goals appear as nodes
//                 around it, and the app title moves to the bottom edge as the node back to the root view.
//
// Tapping a goal opens the goal. Tapping the centre area node opens the area details page.

import { esc } from './ui.js';
import {
  areaProgress, goalsForArea, sortedAreas, findArea, goalProgress, getAppearance, titleParts,
  goalMetric, formatMetric,
} from './store.js';

const VIEW = { w: 360, h: 380 };
const CENTER = { x: 180, y: 186 };
const ORBIT_R = 116;   // distance from the centre to each node
const CENTER_R = 50;   // centre circle radius
const NODE_R = 26;     // node radius
const RING_R = 32;     // progress ring radius around each node
const PARENT_ANGLE = 90; // the app title node sits at the bottom edge in the focus view

function truncate(text, max = 12) {
  const clean = String(text ?? '');
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + '…' : clean;
}

// Breaks a label into up to two short lines, with an ellipsis if it still does not fit.
function wrapLabel(text, maxChars = 14, maxLines = 2) {
  const words = String(text ?? '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let rest = words;
  let truncated = false;
  while (rest.length && lines.length < maxLines) {
    let line = rest.shift();
    if (line.length > maxChars) {
      line = line.slice(0, maxChars - 1).trimEnd() + '…';
      rest = [];
    }
    while (rest.length && (line + ' ' + rest[0]).length <= maxChars) line += ' ' + rest.shift();
    lines.push(line);
  }
  if (rest.length) truncated = true;
  if (truncated && lines.length) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.length > maxChars - 1
      ? last.slice(0, maxChars - 1).trimEnd() + '…'
      : last + '…';
  }
  return lines;
}

// One or two centred lines under a wheel node.
function nodeLabel(lines, x, y, extraClass = '') {
  if (!lines.length) return '';
  const [first, ...more] = lines;
  const rest = more.map((line) => `<tspan x="${x}" dy="13">${esc(line)}</tspan>`).join('');
  return `<text class="wheel-node-label${extraClass}" x="${x}" y="${y}" text-anchor="middle"><tspan x="${x}" dy="0">${esc(first)}</tspan>${rest}</text>`;
}

const DEFS = `
  <defs>
    <radialGradient id="wheelCentreFill" cx="35%" cy="30%" r="85%">
      <stop offset="0%" class="wheel-stop-light" />
      <stop offset="55%" class="wheel-stop-main" />
      <stop offset="100%" class="wheel-stop-dark" />
    </radialGradient>
    <radialGradient id="wheelHaloFill" cx="50%" cy="50%" r="50%">
      <stop offset="0%" class="wheel-stop-main" stop-opacity=".34" />
      <stop offset="60%" class="wheel-stop-main" stop-opacity=".10" />
      <stop offset="100%" class="wheel-stop-main" stop-opacity="0" />
    </radialGradient>
  </defs>`;

// Point on the orbit at an angle (degrees, -90 = straight up).
function orbitPoint(angle) {
  const rad = (angle * Math.PI) / 180;
  return { x: CENTER.x + ORBIT_R * Math.cos(rad), y: CENTER.y + ORBIT_R * Math.sin(rad) };
}

// Spoke from just outside the centre circle to just inside the node's ring space.
// The key lets wheel-anim.js fade a spoke in or out by name.
function spoke(angle, key) {
  const rad = (angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const startR = CENTER_R + 6;
  const endR = ORBIT_R - RING_R - 3;
  return `<line class="wheel-spoke" data-wkey="${esc(key)}" x1="${(CENTER.x + startR * cos).toFixed(1)}" y1="${(CENTER.y + startR * sin).toFixed(1)}" x2="${(CENTER.x + endR * cos).toFixed(1)}" y2="${(CENTER.y + endR * sin).toFixed(1)}" />`;
}

// Where a ray from (x, y) at an angle (radians) meets the edge of the map.
function edgePoint(x, y, rad) {
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  let t = Infinity;
  if (dx > 1e-6) t = Math.min(t, (VIEW.w - x) / dx);
  else if (dx < -1e-6) t = Math.min(t, -x / dx);
  if (dy > 1e-6) t = Math.min(t, (VIEW.h - y) / dy);
  else if (dy < -1e-6) t = Math.min(t, -y / dy);
  return { x: x + dx * t, y: y + dy * t };
}

// Faint lines out from an area node: one per goal, fanning out from the hub
// and fading to nothing at the edge of the map. Decoration only.
function goalRays(areaIndex, x, y, angle, count, defs) {
  if (count <= 0) return '';
  const spacing = count === 1 ? 0 : Math.min(7, 60 / (count - 1));
  const startR = RING_R + 5;
  const lines = [];
  for (let i = 0; i < count; i += 1) {
    const rayAngle = angle + (i - (count - 1) / 2) * spacing;
    const rad = (rayAngle * Math.PI) / 180;
    const sx = x + startR * Math.cos(rad);
    const sy = y + startR * Math.sin(rad);
    const end = edgePoint(sx, sy, rad);
    const id = `wheel-ray-${areaIndex}-${i}`;
    defs.push(
      `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}">`
      + '<stop offset="0" class="wheel-stop-main" stop-opacity=".42" />'
      + '<stop offset=".55" class="wheel-stop-main" stop-opacity=".16" />'
      + '<stop offset="1" class="wheel-stop-main" stop-opacity="0" />'
      + '</linearGradient>'
    );
    lines.push(`<line class="wheel-goal-ray" x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${end.x.toFixed(1)}" y2="${end.y.toFixed(1)}" stroke="url(#${id})" />`);
  }
  return lines.join('');
}

// Progress ring around a node.
function ring(x, y, pct) {
  const length = 2 * Math.PI * RING_R;
  const dash = ((length * pct) / 100).toFixed(1);
  return `
    <circle class="wheel-ring-track" cx="${x}" cy="${y}" r="${RING_R}" />
    <circle class="wheel-ring-fill" cx="${x}" cy="${y}" r="${RING_R}" stroke-dasharray="${dash} ${length.toFixed(1)}" transform="rotate(-90 ${x} ${y})" />`;
}

// Angles for the goals around a focused area: spread across the top and sides,
// leaving the bottom spot free for the app title node.
function goalAngles(count) {
  if (count <= 0) return [];
  if (count === 1) return [-90];
  const spread = count === 2 ? 170 : count === 3 ? 160 : Math.min(220, 70 * (count - 1));
  const out = [];
  for (let i = 0; i < count; i += 1) {
    out.push(-90 - spread / 2 + (spread / (count - 1)) * i);
  }
  return out;
}

/* ---------- Root view: app title in the middle, areas around it ---------- */

function rootWheel(data, appearance) {
  const areas = sortedAreas(data);
  const count = areas.length;
  const spokes = [];
  const nodes = [];
  const rays = [];
  const rayDefs = [];

  areas.forEach((area, index) => {
    const angle = -90 + (360 / count) * index;
    const { x, y } = orbitPoint(angle);
    const nx = x.toFixed(1);
    const ny = y.toFixed(1);
    spokes.push(spoke(angle, `spoke-area-${area.id}`));

    const goalCount = goalsForArea(data, area.id).length;
    rays.push(goalRays(index, x, y, angle, goalCount, rayDefs));
    const pct = areaProgress(data, area.id);
    const aria = goalCount === 0
      ? `${area.name}, no goals yet. Show goals`
      : `${area.name}, ${goalCount} goal${goalCount === 1 ? '' : 's'}, ${pct}% done. Show goals`;

    nodes.push(`
      <a class="wheel-node" data-wkey="area-${esc(area.id)}" href="#/dashboard/${esc(area.id)}" aria-label="${esc(aria)}">
        <circle class="wheel-hit" cx="${nx}" cy="${ny}" r="46" />
        ${pct != null ? ring(nx, ny, pct) : ''}
        <circle class="wheel-node-bg" cx="${nx}" cy="${ny}" r="${NODE_R}" />
        <text class="wheel-node-emoji" x="${nx}" y="${ny}" text-anchor="middle" dominant-baseline="central">${esc(area.icon)}</text>
        <text class="wheel-node-label" x="${nx}" y="${(y + RING_R + 15).toFixed(1)}" text-anchor="middle">${esc(truncate(area.name))}</text>
      </a>`);
  });

  const [line1, line2] = titleParts(appearance.title);
  const small = (text) => (text.length > 8 ? ' wheel-centre-text-sm' : '');
  const centreText = line2
    ? `<text class="wheel-centre-text${small(line1)}" x="${CENTER.x}" y="${CENTER.y - 10}" text-anchor="middle" dominant-baseline="central">${esc(line1)}</text>`
      + `<text class="wheel-centre-text${small(line2)}" x="${CENTER.x}" y="${CENTER.y + 10}" text-anchor="middle" dominant-baseline="central">${esc(line2)}</text>`
    : `<text class="wheel-centre-text${small(line1)}" x="${CENTER.x}" y="${CENTER.y}" text-anchor="middle" dominant-baseline="central">${esc(line1)}</text>`;

  const rayLines = rays.join('');
  return `
    <div class="wheel-wrap">
      <svg class="wheel-svg" data-focus="" viewBox="0 0 ${VIEW.w} ${VIEW.h}" role="group" aria-label="Goal hub for ${esc(appearance.title)}">
        ${DEFS}
        ${rayDefs.length ? `<defs>${rayDefs.join('')}</defs>` : ''}
        <circle class="wheel-halo" cx="${CENTER.x}" cy="${CENTER.y}" r="90" fill="url(#wheelHaloFill)" />
        ${rayLines ? `<g class="wheel-goal-rays" aria-hidden="true">${rayLines}</g>` : ''}
        ${spokes.join('')}
        <g class="wheel-centre" data-wkey="hub">
          <circle class="wheel-centre-bg" cx="${CENTER.x}" cy="${CENTER.y}" r="${CENTER_R}" fill="url(#wheelCentreFill)" />
          ${centreText}
        </g>
        ${nodes.join('')}
      </svg>
    </div>`;
}

/* ---------- Focus view: the tapped area in the middle, its goals around it ---------- */

function focusWheel(data, area, appearance) {
  const goals = goalsForArea(data, area.id);
  const angles = goalAngles(goals.length);
  const spokes = [spoke(PARENT_ANGLE, 'spoke-hub')];
  const nodes = [];

  goals.forEach((goal, index) => {
    const angle = angles[index];
    const { x, y } = orbitPoint(angle);
    const nx = x.toFixed(1);
    const ny = y.toFixed(1);
    spokes.push(spoke(angle, `spoke-goal-${goal.id}`));

    const milestones = goal.milestones ?? [];
    const metric = goalMetric(goal);
    const pct = goalProgress(goal);
    const hasProgress = Boolean(metric) || milestones.length > 0;
    const goalIcon = metric ? '📈' : '🎯';
    const aria = metric
      ? `${goal.title}, ${formatMetric(metric.current, metric.unit)} of ${formatMetric(metric.target, metric.unit)}, ${pct}% done`
      : milestones.length ? `${goal.title}, ${pct}% done` : `${goal.title}, no milestones yet`;

    nodes.push(`
      <a class="wheel-node wheel-goal-node" data-wkey="goal-${esc(goal.id)}" href="#/goal/${esc(goal.id)}" aria-label="${esc(aria)}">
        <circle class="wheel-hit" cx="${nx}" cy="${ny}" r="46" />
        ${hasProgress ? ring(nx, ny, pct) : ''}
        <circle class="wheel-node-bg" cx="${nx}" cy="${ny}" r="${NODE_R}" />
        <text class="wheel-node-emoji" x="${nx}" y="${ny}" text-anchor="middle" dominant-baseline="central">${goalIcon}</text>
        ${nodeLabel(wrapLabel(goal.title), nx, (y + RING_R + 15).toFixed(1))}
      </a>`);
  });

  // The app title, now at the bottom edge. Tapping it goes back to the full wheel.
  const parent = orbitPoint(PARENT_ANGLE);
  const px = parent.x.toFixed(1);
  const py = parent.y.toFixed(1);
  nodes.push(`
    <a class="wheel-node wheel-parent-node" data-wkey="hub" href="#/dashboard" aria-label="Back to ${esc(appearance.title)}">
      <circle class="wheel-hit" cx="${px}" cy="${py}" r="46" />
      <circle class="wheel-node-bg" cx="${px}" cy="${py}" r="${NODE_R}" />
      <path class="wheel-parent-arrow" d="M ${parent.x} ${parent.y + 9} V ${parent.y - 9} M ${parent.x - 8} ${parent.y - 1} L ${parent.x} ${parent.y - 9} L ${parent.x + 8} ${parent.y - 1}" />
      <text class="wheel-node-label wheel-parent-label" x="${px}" y="${(parent.y + RING_R + 15).toFixed(1)}" text-anchor="middle">${esc(truncate(appearance.title))}</text>
    </a>`);

  return `
    <div class="wheel-wrap">
      <svg class="wheel-svg wheel-focus" data-focus="${esc(area.id)}" viewBox="0 0 ${VIEW.w} ${VIEW.h}" role="group" aria-label="${esc(area.name)} goals in ${esc(appearance.title)}">
        ${DEFS}
        <circle class="wheel-halo" cx="${CENTER.x}" cy="${CENTER.y}" r="90" fill="url(#wheelHaloFill)" />
        ${spokes.join('')}
        <a class="wheel-centre wheel-centre-link" data-wkey="area-${esc(area.id)}" href="#/area/${esc(area.id)}" aria-label="${esc(area.name)}: open area details">
          <circle class="wheel-centre-bg" cx="${CENTER.x}" cy="${CENTER.y}" r="${CENTER_R}" fill="url(#wheelCentreFill)" />
          <text class="wheel-centre-emoji" x="${CENTER.x}" y="${CENTER.y - 11}" text-anchor="middle" dominant-baseline="central">${esc(area.icon)}</text>
          <text class="wheel-centre-name" x="${CENTER.x}" y="${CENTER.y + 19}" text-anchor="middle" dominant-baseline="central">${esc(truncate(area.name, 13))}</text>
        </a>
        ${nodes.join('')}
      </svg>
      ${goals.length ? '' : `<p class="wheel-max wheel-focus-hint">No goals in ${esc(area.name)} yet. Tap “Add goal” below.</p>`}
    </div>`;
}

/* ---------- Entry point ---------- */

export function renderWheel(data, focusAreaId = null) {
  const appearance = getAppearance(data);
  const focus = focusAreaId ? findArea(data, focusAreaId) : null;

  if (focus) return focusWheel(data, focus, appearance);

  if (sortedAreas(data).length === 0) {
    return `
      <div class="wheel-empty">
        <p class="card-title">No life areas yet</p>
        <p class="card-text">Add your first area to grow a spoke.</p>
      </div>`;
  }

  return rootWheel(data, appearance);
}

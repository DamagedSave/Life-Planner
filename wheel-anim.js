// wheel-anim.js — smooth transitions for the hub wheel (root wheel <-> focused area).
//
// The router calls captureWheel(view) just before it redraws the dashboard and
// playWheelTransition(view) just after. Between those two calls:
//   captureWheel         saves where each keyed wheel part was, plus a ghost copy of the old wheel.
//   playWheelTransition  - parts that stay (the tapped area, the app title hub) glide from their old spot to the new one
//                        - parts that leave (other areas, or an area's goals and spokes) fade away from the ghost copy
//                        - parts that arrive fade in, and nodes grow out from the centre hub
//
// Parts are matched by their data-wkey attribute (set in wheel.js):
//   "hub" (the app title), "area-<id>", "goal-<id>", "spoke-hub", "spoke-area-<id>", "spoke-goal-<id>".

const EASE = 'cubic-bezier(.22, .9, .3, 1)';
const GLIDE_MS = 460;
const ENTER_MS = 380;
const FADE_MS = 320;
const GHOST_MS = 240;

let snapshot = null;

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// The live wheel SVG (not the ghost copy).
function liveSvg(view) {
  return [...view.querySelectorAll('.wheel-svg')].find((svg) => !svg.closest('.wheel-ghost')) || null;
}

function boxOf(el) {
  const r = el.getBoundingClientRect();
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
}

// Saves the wheel's current layout before the view is redrawn.
export function captureWheel(view) {
  snapshot = null;
  const svg = liveSvg(view);
  if (!svg) return;

  const base = svg.getBoundingClientRect();
  const midX = base.left + base.width / 2;
  const midY = base.top + base.height / 2;

  const rects = {};
  svg.querySelectorAll('[data-wkey]').forEach((el) => {
    const b = boxOf(el);
    rects[el.dataset.wkey] = { x: b.cx - midX, y: b.cy - midY }; // position from the wheel centre, in screen px
  });

  const wrap = svg.closest('.wheel-wrap');
  let ghost = null;
  if (wrap) {
    ghost = wrap.cloneNode(true);
    ghost.querySelectorAll('.wheel-ghost, .wheel-halo, .wheel-focus-hint').forEach((node) => node.remove());
  }

  snapshot = { key: svg.dataset.focus || 'root', rects, ghost };
}

function animate(el, frames, options) {
  const anim = el.animate(frames, { fill: 'both', ...options });
  anim.onfinish = () => {
    try { anim.cancel(); } catch (err) { /* the element was removed */ }
  };
  return anim;
}

// Plays the transition into the newly drawn wheel.
export function playWheelTransition(view) {
  const snap = snapshot;
  snapshot = null;
  if (!snap || prefersReducedMotion()) return;

  const svg = liveSvg(view);
  const wrap = view.querySelector('.wheel-wrap');
  if (!svg || !wrap) return;

  // Same view (for example a task ticked on the dashboard): nothing to animate.
  if ((svg.dataset.focus || 'root') === snap.key) return;

  const base = svg.getBoundingClientRect();
  const unit = base.width / 360; // screen px per viewBox unit (the viewBox is 360 wide)
  if (!unit) return;
  const midX = base.left + base.width / 2;
  const midY = base.top + base.height / 2;
  const HUB_Y = 186 - 190; // the hub centre (y = 186) is 4 units above the viewBox centre (y = 190)

  // 1. Parts that leave: a ghost copy of the old wheel fades and shrinks away.
  if (snap.ghost) {
    const ghost = snap.ghost;
    const staying = new Set([...svg.querySelectorAll('[data-wkey]')].map((el) => el.dataset.wkey));
    ghost.querySelectorAll('[data-wkey]').forEach((el) => {
      if (staying.has(el.dataset.wkey)) el.remove(); // this one glides as the live element
    });
    ghost.classList.add('wheel-ghost');
    wrap.insertBefore(ghost, wrap.firstChild);
    const ghostAnim = ghost.animate(
      [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.88)' }],
      { duration: GHOST_MS, easing: 'ease-out', fill: 'both' }
    );
    const removeGhost = () => ghost.remove();
    ghostAnim.onfinish = removeGhost;
    setTimeout(removeGhost, GHOST_MS + 500);
  }

  // 2. New wheel: glide the parts that stay; fade in and grow the parts that arrive.
  const parts = [...svg.querySelectorAll('[data-wkey]')];
  let spokeCount = 0;
  let nodeCount = 0;

  parts.forEach((el) => {
    const key = el.dataset.wkey;
    const isSpoke = el.tagName.toLowerCase() === 'line';
    const old = snap.rects[key];
    const b = boxOf(el);
    const relX = (b.cx - midX) / unit;
    const relY = (b.cy - midY) / unit;

    if (old) {
      if (isSpoke) return;
      const dx = old.x / unit - relX;
      const dy = old.y / unit - relY;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      animate(el, [
        { transform: `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)` },
        { transform: 'translate(0px, 0px)' },
      ], { duration: GLIDE_MS, easing: EASE });
      return;
    }

    if (isSpoke) {
      const delay = 40 + spokeCount * 30;
      spokeCount += 1;
      animate(el, [{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, delay, easing: 'ease-out' });
      return;
    }

    // A node that arrives grows out of the centre hub.
    const delay = 90 + nodeCount * 55;
    nodeCount += 1;
    animate(el, [
      { opacity: 0, transform: `translate(${(-relX).toFixed(2)}px, ${(HUB_Y - relY).toFixed(2)}px) scale(.3)` },
      { opacity: 1, transform: 'translate(0px, 0px) scale(1)' },
    ], { duration: ENTER_MS, delay, easing: EASE });
  });
}

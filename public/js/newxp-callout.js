/**
 * I1051: the tutorial's arrows: words and a curved white arrow beside the very thing they talk
 * about, after Glitch's ui_callout (glitch-client view/gameoverlay/UICalloutView.as: shown by
 * section, 5 s unless told otherwise, faded in over 0.3 s, no mouse). The words and the arrow's
 * shape (a curve that thickens from the words to an open head) are Tiny Speck's, from the CC0
 * pictures TSEngineAssets/src/assets/graphics/callout_*.png; the arrow is drawn here as a vector and
 * the words are real text, since those pictures are about 200 px wide.
 *
 * The arrow finds its thing by selector (CALLOUTS below lists the Modern, Classic and phone ones, the
 * first that shows wins), follows it every frame, picks the side with room, never takes a press,
 * and says its words to screen readers. When nothing is there to point at, `strip` gets the
 * words instead (newxp-feature's strip at the bottom); the two are never up together.
 *
 * newxp-feature.js runs it; the pure parts are tested in tests/newxp-callout-i1051.test.js.
 */

const CLICK = /\bClick\b/g;
// The item's own menu only: another thing's Use is not what the words are about.
const USE = '#pack-popover[data-pack-for="{item}"] [data-pack-use]:not([data-pack-use-block])';
const SLOT = '#pack-items [data-tsid="{item}"], #pack-tools [data-tsid="{item}"]';

/**
 * Section -> { words, targets }. A target is a selector, or { sel, words, sub } where that one needs its
 * own words. `sub` is a smaller second line.
 */
export const CALLOUTS = Object.freeze({
  energy: { words: 'Watch Your Energy', targets: ['.meta-pill.energy'] },
  mood: { words: 'Keep your mood up', targets: ['.meta-pill.mood'] },
  // The Eat or Drink button once the item's menu is open, else its slot in the pack.
  eat: { words: 'Eat This', targets: [USE, { sel: SLOT, sub: 'Click it, then Eat' }] },
  drink: { words: 'Drink This', targets: [USE, { sel: SLOT, sub: 'Click it, then Drink' }] },
  currants: { words: 'These are your Currants.\nSave and spend!', targets: ['.meta-stat.currants', '#menu-currants'] },
  // A phone has no small map: the button that opens it. Turned off: the button that brings it back.
  mini_map: { words: 'The mini-map', targets: ['#street-minimap[data-ready="true"]', '#street-minimap-show', '#street-map-phone-btn'] },
  // A phone keeps the Map in its Menu.
  icon_map: { words: 'Click to\nopen map', targets: ['#map-btn', { sel: '#more-btn', words: 'Click here,\nthen Map' }] },
  upgrades: { words: 'Upgrade here,\nany time.', targets: ['[data-hub-tile="upgrades"]', '[data-hub-cloud="upgrades"]'] },
});

/** PURE: a section's targets as { sel, words, sub }, `item` filled in and Click said as Tap on a phone. */
export function calloutTargets(section, { item = '', touch = false } = {}) {
  const def = CALLOUTS[section];
  if (!def) return [];
  const say = (s) => (touch ? String(s || '').replace(CLICK, 'Tap') : String(s || ''));
  return def.targets.map((t) => {
    const row = typeof t === 'string' ? { sel: t } : t;
    return { sel: row.sel.replaceAll('{item}', String(item).replace(/["\\]/g, '')), words: say(row.words || def.words), sub: say(row.sub) };
  });
}

const GAP = 10; // from the thing's edge to the arrow's tip
const ROOM = 14;
const EDGE = 8; // the words keep this far from the window's edge

/** PURE: a phone or a narrow window takes smaller words and a shorter arrow. */
export const smallView = (view) => view.w < 1000 || view.h < 480;

const over = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });
const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));

/**
 * PURE: where the words go and how the arrow runs. `target` a rect ({ left, top, right, bottom }, css
 * px), `label` { w, h }, `view` { w, h }, `avoid` rects the words keep off. Returns { side, left, top,
 * from, bend, to } (the words' top left; the curve's start, control point and tip). Sides are tried in
 * Tiny Speck's order of looks: beside the thing first, then above or below it.
 */
export function placeCallout({ target: t, label: { w, h }, view, avoid = [] }) {
  const small = smallView(view);
  const run = small ? 46 : 92;
  const rise = small ? 22 : 34;
  const cx = (t.left + t.right) / 2;
  const cy = (t.top + t.bottom) / 2;
  const beside = Math.min(rise, 26);
  const spots = [
    ['right', t.right + GAP + run, cy - h * 0.62],
    ['left', t.left - GAP - run - w, cy - h * 0.62],
    // A shorter arrow, where something stands close on that side (the street's name by the rings).
    ['right', t.right + GAP + run * 0.6, cy - h * 0.62],
    ['left', t.left - GAP - run * 0.6 - w, cy - h * 0.62],
    ['right', t.right + GAP + run, t.bottom - h], // level with the foot of a big one (Classic's mood disc)
    ['above-right', cx + run * 0.7, t.top - GAP - rise - h / 2],
    ['above-left', cx - run * 0.7 - w, t.top - GAP - rise - h / 2],
    ['below-right', cx + run * 0.7, t.bottom + GAP + rise - h / 2],
    ['below-left', cx - run * 0.7 - w, t.bottom + GAP + rise - h / 2],
    ['above', cx - w / 2, t.top - GAP - rise * 1.6 - h],
    ['below', cx - w / 2, t.bottom + GAP + rise * 1.6],
  ];
  let best = null;
  spots.forEach(([side, x, y], i) => {
    const left = clamp(x, EDGE, view.w - EDGE - w);
    const top = clamp(y, EDGE, view.h - EDGE - h);
    const box = rect(left, top, w, h);
    const roomy = rect(left - ROOM, top, w + ROOM * 2, h); // words never touch the next thing along
    // Pushed back inside the window a little is fine; far, and the arrow no longer fits.
    const pushed = Math.abs(left - x) * (side === 'above' || side === 'below' ? 0.2 : 4) + Math.abs(top - y) * (side === 'left' || side === 'right' ? 0.5 : 4);
    const onTarget = over(box, { left: t.left - GAP, top: t.top - GAP, right: t.right + GAP, bottom: t.bottom + GAP });
    const line = curveFor(side, box, t, { cx, cy, beside });
    const lane = { left: Math.min(line.from.x, line.to.x), right: Math.max(line.from.x, line.to.x), top: Math.min(line.from.y, line.to.y, line.bend.y), bottom: Math.max(line.from.y, line.to.y, line.bend.y) };
    const hit = avoid.reduce((sum, r) => sum + over(roomy, r) + over(lane, r) * 0.5, 0);
    const cost = onTarget * 50 + hit + pushed * 20 + i;
    if (!best || cost < best.cost) best = { cost, side, left, top, ...line };
  });
  const { cost: _cost, ...spot } = best;
  return spot;
}

/** PURE: the arrow's curve from the words' box to the target for one side. */
function curveFor(side, box, t, { cx, cy, beside }) {
  const mid = (box.top + box.bottom) / 2;
  if (side === 'right' || side === 'left') {
    const right = side === 'right';
    const from = { x: right ? box.left - 8 : box.right + 8, y: mid + 6 };
    const to = { x: right ? t.right + GAP : t.left - GAP, y: cy };
    return { from, to, bend: { x: from.x + (to.x - from.x) * 0.45, y: Math.max(from.y, to.y) + beside } };
  }
  const up = side.startsWith('above');
  const to = { x: cx, y: up ? t.top - GAP : t.bottom + GAP };
  if (side === 'above' || side === 'below') {
    const from = { x: clamp(cx, box.left + 12, box.right - 12), y: up ? box.bottom + 4 : box.top - 4 };
    return { from, to, bend: { x: (from.x + to.x) / 2 + 18, y: (from.y + to.y) / 2 } };
  }
  // Out of the words sideways, then over and into the thing (callout_eat.png).
  const from = { x: side.endsWith('right') ? box.left - 8 : box.right + 8, y: mid };
  return { from, to, bend: { x: to.x + (from.x - to.x) * 0.1, y: from.y + (up ? -8 : 8) } };
}

/** PURE: the arrow as SVG path data: the tapered curve and the open head's two strokes, `width` at the tip. */
export function arrowPath({ from, bend, to }, width = 6) {
  const at = (u) => ({ x: (1 - u) ** 2 * from.x + 2 * (1 - u) * u * bend.x + u * u * to.x, y: (1 - u) ** 2 * from.y + 2 * (1 - u) * u * bend.y + u * u * to.y });
  const dir = (u) => {
    const dx = 2 * (1 - u) * (bend.x - from.x) + 2 * u * (to.x - bend.x);
    const dy = 2 * (1 - u) * (bend.y - from.y) + 2 * u * (to.y - bend.y);
    const d = Math.hypot(dx, dy) || 1;
    return { x: dx / d, y: dy / d };
  };
  const n = (v) => Math.round(v * 10) / 10;
  const one = [];
  const two = [];
  for (let i = 0; i <= 12; i += 1) {
    const u = i / 12;
    const p = at(u);
    const d = dir(u);
    const half = (width * (0.3 + 0.7 * Math.min(1, u * 1.6))) / 2;
    one.push(`${n(p.x - d.y * half)} ${n(p.y + d.x * half)}`);
    two.unshift(`${n(p.x + d.y * half)} ${n(p.y - d.x * half)}`);
  }
  const end = dir(1);
  const barb = (deg) => {
    const a = (deg * Math.PI) / 180;
    const x = -(end.x * Math.cos(a) - end.y * Math.sin(a));
    const y = -(end.x * Math.sin(a) + end.y * Math.cos(a));
    return `${n(to.x + x * width * 3.6)} ${n(to.y + y * width * 3.6)}`;
  };
  return { line: `M${one.join('L')}L${two.join('L')}Z`, head: `M${barb(42)}L${n(to.x)} ${n(to.y)}L${barb(-42)}` };
}

const CSS = `
.nx-arrow{position:fixed;inset:0;z-index:calc(var(--z-dialog) + 1);pointer-events:none;color:var(--c-white);opacity:0;visibility:hidden;transition:opacity .3s linear,visibility 0s linear .3s;
  filter:drop-shadow(0 1px 1px color-mix(in srgb, var(--c-black) 75%, transparent)) drop-shadow(0 0 5px color-mix(in srgb, var(--c-black) 55%, transparent))}
.nx-arrow[data-on="true"]{opacity:1;visibility:visible;transition:opacity .3s linear}
.nx-arrow *{pointer-events:none}
/* No clear room (an upright phone): a notice under the words fades, as under a talk bubble (style.css data-under-speech). */
body:has(.nx-arrow[data-on="true"][data-over="true"]) .notify-notices{opacity:.18}
.nx-arrow svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.nx-arrow .nx-arrow-line{fill:currentColor}
.nx-arrow .nx-arrow-head{fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round}
.nx-arrow-words{position:absolute;left:0;top:0;width:max-content;max-width:calc(100vw - 16px);white-space:pre-line;text-align:center;font:800 var(--fs-5xl)/var(--lh-tight) var(--font-round)}
.nx-arrow-words span{display:block;rotate:-3deg}
.nx-arrow-words small{display:block;margin-top:var(--sp-2);font-size:var(--fs-xl);font-weight:700}
.nx-arrow[data-lines="2"] .nx-arrow-words{font-size:var(--fs-4xl)}
.nx-arrow[data-small="true"] .nx-arrow-words{font-size:var(--fs-2xl)}
.nx-arrow[data-small="true"] .nx-arrow-words small{font-size:var(--fs-base)}
@media (prefers-reduced-motion:reduce){.nx-arrow,.nx-arrow[data-on="true"]{transition:none}}
`;

/** Nothing to point at for this long (a window over it, a part not drawn yet), and the strip says it. */
export const LOST_MS = 700;

/**
 * The page's side. opts: strip(text) shows the words in the strip, strip('') takes them away; avoid() the
 * rects the words keep off; changed(where) a QA line ('energy:.meta-pill.energy', 'energy:strip', '').
 * Returns { show(section, { item, touch, text, ms, keep }), hide(), current() }: `text` the strip's
 * words, `ms` how long (0: until hide), `keep` false: a thing that goes away ends it (no strip).
 */
export function createCallouts({ doc = globalThis.document, win = globalThis, strip = () => {}, avoid = () => [], changed = () => {} } = {}) {
  let root = null;
  let words = null;
  let line = null;
  let head = null;
  let now = null; // { section, targets, text, until, keep, lostAt, seen, strip, key }
  let frame = 0;

  function build() {
    if (root) return;
    if (!doc.getElementById('newxp-callout-style')) {
      const style = doc.createElement('style');
      style.id = 'newxp-callout-style';
      style.textContent = CSS;
      doc.head.appendChild(style);
    }
    root = doc.createElement('div');
    root.className = 'nx-arrow';
    root.id = 'newxp-arrow';
    root.innerHTML = '<svg aria-hidden="true"><path class="nx-arrow-line"/><path class="nx-arrow-head"/></svg><div class="nx-arrow-words" role="status"></div>';
    doc.body.appendChild(root);
    words = root.querySelector('.nx-arrow-words');
    line = root.querySelector('.nx-arrow-line');
    head = root.querySelector('.nx-arrow-head');
  }

  /** The first target that shows and is not under a window: { node, rect, row }. */
  function find() {
    for (const row of now.targets) {
      for (const node of doc.querySelectorAll(row.sel)) {
        const r = node.getBoundingClientRect();
        const cs = r.width > 3 && r.height > 3 ? win.getComputedStyle(node) : null;
        if (!cs || cs.visibility !== 'visible' || Number(cs.opacity) < 0.1) continue;
        const open = [0.5, 0.15, 0.85].some((f) => {
          const hit = doc.elementFromPoint(r.left + r.width * f, r.top + r.height * 0.5);
          return hit && (node.contains(hit) || hit.contains(node));
        });
        if (open) return { rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom }, row };
      }
    }
    return null;
  }

  function say(row) {
    const key = `${row.words}|${row.sub}`;
    if (words.dataset.key === key) return;
    words.dataset.key = key;
    words.textContent = '';
    const main = doc.createElement('span');
    main.textContent = row.words;
    words.append(main);
    if (row.sub) {
      const sub = doc.createElement('small');
      sub.textContent = row.sub;
      main.append(sub);
    }
    root.dataset.lines = String(row.words.split('\n').length);
  }

  function setOn(on) {
    const v = on ? 'true' : 'false';
    if (root.dataset.on !== v) root.dataset.on = v;
  }

  function tick() {
    frame = 0;
    if (!now) return;
    const t = win.performance.now();
    if (now.until && t > now.until) {
      hide();
      return;
    }
    const got = find();
    if (got) {
      now.lostAt = null;
      now.seen = true;
      if (now.strip) {
        now.strip = false;
        strip('');
      }
      const view = { w: win.innerWidth, h: win.innerHeight };
      root.dataset.small = String(smallView(view));
      say(got.row);
      const label = { w: words.offsetWidth, h: words.offsetHeight };
      const layout = [got.row.sel, view.w, view.h, label.w, label.h, ...['left', 'top', 'right', 'bottom'].map((k) => Math.round(got.rect[k]))].join();
      const off = avoid();
      const covered = (at) => off.reduce((sum, r) => sum + over(rect(at.left, at.top, label.w, label.h), r), 0);
      // The words stay put to be read: they move when the layout does, or when something new lands on them.
      if (layout !== now.layout || covered(now.at) > now.covered) {
        now.layout = layout;
        now.at = placeCallout({ target: got.rect, label, view, avoid: off });
        now.covered = covered(now.at);
        root.dataset.over = String(now.covered > 0);
      }
      const at = now.at;
      const key = JSON.stringify(at);
      if (key !== now.key) {
        now.key = key;
        words.style.transform = `translate(${Math.round(at.left)}px, ${Math.round(at.top)}px)`;
        const size = root.dataset.small === 'true' ? 4 : 6;
        const d = arrowPath(at, size);
        line.setAttribute('d', d.line);
        head.setAttribute('d', d.head);
        head.setAttribute('stroke-width', String(size));
        root.dataset.side = at.side;
      }
      if (now.where !== got.row.sel) changed(`${now.section}:${now.where = got.row.sel}`);
      setOn(true);
    } else {
      now.lostAt ??= t;
      setOn(false);
      if (t - now.lostAt > LOST_MS && !now.strip) {
        if (now.seen && !now.keep) {
          hide();
          return;
        }
        now.strip = true;
        now.where = 'strip';
        words.textContent = '';
        words.dataset.key = '';
        strip(now.text);
        changed(`${now.section}:strip`);
      }
    }
    frame = win.requestAnimationFrame(tick);
  }

  function hide() {
    if (!now) return;
    const was = now;
    now = null;
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    if (was.strip) strip('');
    if (root) {
      setOn(false);
      words.dataset.key = '';
      // The words go once they have faded; the same words said later are said again.
      win.setTimeout(() => { if (!now) words.textContent = ''; }, 320);
    }
    changed('');
  }

  return {
    show(section, { item = '', touch = false, text = '', ms = 0, keep = true } = {}) {
      const targets = calloutTargets(section, { item, touch });
      if (!targets.length) return false;
      hide();
      build();
      now = { section, targets, text: text || targets[0].words.replace(/\n/g, ' '), until: ms > 0 ? win.performance.now() + ms : 0, keep, lostAt: null, seen: false, strip: false, key: '', where: '' };
      tick();
      return true;
    },
    hide,
    current: () => (now ? { section: now.section, strip: now.strip } : null),
  };
}

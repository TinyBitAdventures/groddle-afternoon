/**
 * Your places on the world map (#2261, Austin 2026-12-31: "a clickable map with a more visual map layout in the
 * popup"): Glitch's own chart (js/map-views-data.js WORLD_MAP), a pin with the outline of each home at its region
 * and a name beside it. A press on either goes to that home's front door. A home street is nowhere on Glitch's map, so
 * the house's pin is ours: at the map's foot, in open sea clear of every shore (#2324: beside the whirlpool it read as
 * in the Firebogs). On a narrow screen the names are a list under the map.
 */
import { MARK_BOX, markOf } from '../places-marks.js?v=697c9138';
import { PLACES_SIGN_TEXT as T } from '../places-signpost.js?v=4f7772f4';
import { WORLD_MAP } from '../map-views-data.js?v=07734585';
import { worldCharts } from '../map-views.js?v=199c0053';

/** Where the house is, map units. */
export const HOUSE_SPOT = Object.freeze([584, 437]);
/** Two pins this near (map units) are moved apart. */
export const PIN_APART = 42;
const OPENING_MS = 400;
const PIN_R = 19;
const TAG_H = 32;

const clampTo = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * PURE: where each home's pin and name go: { ...home, x, y, tag: { x, y, w } } in map units (the tag's left top), none
 * over another where there is room. `places`: placeList's rows.
 */
export function layoutPlaces(places, world = WORLD_MAP) {
  const pins = places.map((p, i) => {
    const at = world.regions[p.hub]?.centre || HOUSE_SPOT;
    // Homes in one region start a hair apart, so they part the same way each time.
    return { ...p, x: at[0] + i * 0.5, y: at[1] + (i % 2) * 0.5 };
  });
  for (let n = 0; n < 200; n += 1) {
    let moved = false;
    for (let a = 0; a < pins.length; a += 1) {
      for (let b = a + 1; b < pins.length; b += 1) {
        const [dx, dy] = [pins[b].x - pins[a].x, pins[b].y - pins[a].y];
        const d = Math.hypot(dx, dy) || 0.1;
        if (d >= PIN_APART - 0.5) continue;
        const by = (PIN_APART - d) / 2 / d;
        pins[a].x -= dx * by; pins[a].y -= dy * by;
        pins[b].x += dx * by; pins[b].y += dy * by;
        moved = true;
      }
    }
    for (const p of pins) {
      p.x = clampTo(p.x, PIN_R + 4, world.w - PIN_R - 4);
      p.y = clampTo(p.y, PIN_R + 4, world.h - PIN_R - 4);
    }
    if (!moved) break;
  }
  const taken = pins.map((p) => [p.x - PIN_R, p.y - PIN_R, PIN_R * 2, PIN_R * 2]);
  const over = ([x, y, w, h]) => taken.reduce((sum, [a, b, c, d]) => sum + Math.max(0, Math.min(x + w, a + c) - Math.max(x, a)) * Math.max(0, Math.min(y + h, b + d) - Math.max(y, b)), 0);
  return pins.map((p) => {
    const w = Math.min(190, 20 + 6.6 * Math.max(p.words.length, (p.here ? T.here : p.tip).length * 0.9));
    const g = PIN_R + 4;
    const spots = [[p.x - w / 2, p.y + g], [p.x - w / 2, p.y - g - TAG_H], [p.x + g, p.y - TAG_H / 2], [p.x - g - w, p.y - TAG_H / 2],
      [p.x + g - 6, p.y + g - 6], [p.x - g - w + 6, p.y + g - 6], [p.x + g - 6, p.y - g - TAG_H + 6], [p.x - g - w + 6, p.y - g - TAG_H + 6]]
      .map(([x, y]) => [clampTo(x, 4, world.w - w - 4), clampTo(y, 4, world.h - TAG_H - 4), w, TAG_H]);
    const best = spots.reduce((a, b) => (over(b) < over(a) ? b : a));
    taken.push(best);
    return { ...p, tag: { x: best[0], y: best[1], w } };
  });
}

const SVG = 'http://www.w3.org/2000/svg';
function mark(kind) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `-2 -2 ${MARK_BOX.w + 4} ${MARK_BOX.h + 4}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', markOf(kind));
  svg.append(path);
  return svg;
}

/** Open it. `places`: placeList's rows; go(home) runs once the window is shut. */
export function openPlacesMap({ title, places, go }) {
  document.querySelector('[data-places-map]')?.close();
  const el = (tag, cls, words = '', attrs = {}) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (words) n.textContent = words;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  const back = document.activeElement;
  const box = el('dialog', 'bchat places-map', '', { 'aria-labelledby': 'places-map-title', 'data-places-map': '' });
  const head = el('header', 'bchat-head');
  const shut = el('button', 'bchat-shut', '×', { type: 'button', 'aria-label': T.close });
  head.append(el('h2', 'bchat-title', title, { id: 'places-map-title' }), shut);
  const chart = el('div', 'places-map-chart');
  const files = worldCharts();
  const key = globalThis.groddleDataUrl || ((u) => u);
  chart.append(el('img', '', '', { src: key(files.unlockedHi || files.unlocked), alt: '', draggable: 'false' }));
  const list = el('div', 'places-map-list');
  const pick = (home) => { box.close(); go(home); };
  const pct = (v, of) => `${((v / of) * 100).toFixed(2)}%`;
  for (const home of layoutPlaces(places)) {
    const said = home.here ? `${home.words}. ${T.here}` : `${T.go(home.words)}, ${home.tip}`;
    const pin = el('button', `places-map-pin${home.here ? ' is-here' : ''}`, '', { type: 'button', 'aria-label': said, 'data-place': home.id });
    pin.style.left = pct(home.x, WORLD_MAP.w);
    pin.style.top = pct(home.y, WORLD_MAP.h);
    pin.append(mark(home.kind));
    const words = () => [el('b', '', home.words), el('span', '', home.here ? T.here : home.tip)];
    const tag = el('button', 'places-map-tag', '', { type: 'button', tabindex: '-1', 'aria-hidden': 'true' });
    tag.style.left = pct(home.tag.x + home.tag.w / 2, WORLD_MAP.w);
    tag.style.top = pct(home.tag.y, WORLD_MAP.h);
    tag.append(...words());
    const row = el('button', `places-map-row${home.here ? ' is-here' : ''}`, '', { type: 'button' });
    row.append(mark(home.kind), ...words());
    for (const b of [pin, tag, row]) {
      if (home.here) b.disabled = true;
      else b.addEventListener('click', () => pick(home));
    }
    chart.append(pin, tag);
    list.append(row);
  }
  box.append(head, chart, list, el('p', 'bchat-note places-map-note', T.press));
  shut.addEventListener('click', () => box.close());
  box.addEventListener('close', () => { box.remove(); back?.focus?.({ preventScroll: true }); });
  box.addEventListener('keydown', (e) => e.stopPropagation());
  box.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === box) box.close(); });
  // A tap that opened the window ends in a click on whatever now lies under the finger: not a choice.
  const openedAt = performance.now();
  box.addEventListener('click', (e) => {
    if (performance.now() - openedAt > OPENING_MS) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  document.body.append(box);
  box.showModal();
  chart.querySelector('.places-map-pin:not(:disabled)')?.focus();
  return box;
}

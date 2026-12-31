/**
 * Favorite streets on the Map (I870; rules and drawing in js/map-hearts.js): the street menu's last line puts
 * a heart on a street or takes it off, the region map shows the hearts, the World map a count beside each
 * region, and Routes lists them (map-routes-feature buildRoutePlanner asks for the section).
 *
 * They are kept as saved routes are: in this feature's slice of the character's save, solo and online, so
 * they follow the character to another device and never cross to another one. Only this player gets them.
 *
 * Host API: engine.query('mapHearts', action, opts, engine)
 *   'row' { tsid }      the street menu's line (js/ui/context-menu.js row), or null for a street with none
 *   'toggle' { tsid }   adds or removes the heart, says so, saves, and draws the open Map's hearts again
 *   'drawn' { view }    game.js openMap: the region just drawn (map-graph.js buildHubMapView)
 *   'section' { onGo }  the list under Routes, an element
 *   'list'              the hearts that show, oldest first
 * QA: canvas data mapHearts "<on this map>/<all>", mapHeartsCrowded.
 */
import {
  HEART_PATH,
  HEART_TEXT,
  STREET_HEARTS_MAX,
  cleanHearts,
  hasHeart,
  heartCountsSvg,
  heartMarksSvg,
  heartObstacles,
  heartRow,
  heartsByRegion,
  heartsShown,
  layoutStreetHearts,
  toggleHeart,
} from '../map-hearts.js?v=3c00eab7';
import { findCurrentStreet, layoutHubMapMarks } from '../map-graph.js?v=ea1552ec';
import { WORLD_MAP } from '../map-views-data.js?v=07734585';
import { STREET_INDEX } from '../street-loader.js?v=d2ec8002';
import { tsidAliases } from '../street-graph.js?v=f8e1e050';

export const MAP_HEARTS_FEATURE_ID = 'map-hearts';
const NS = 'http://www.w3.org/2000/svg';

/** This character's hearts, oldest first: [{ tsid, at }]. */
let hearts = [];
/** The region the Map drew last, and its own marks (names and icons), worked out once a drawing. */
let drawn = null;
let marks = null;

/** A street that is known and open: { tsid, label, hubId, hubName }, else null (map-hearts.js heartsShown). */
function streetOf(engine, tsid) {
  const streets = STREET_INDEX.streets || {};
  const at = tsidAliases(tsid).find((a) => streets[a]);
  const meta = at ? streets[at] : null;
  if (!meta?.hubId || !meta.label) return null;
  // A player's community map: its streets are gone when you leave it.
  if (engine?.query?.('communityMapStreet', at, engine) === true) return null;
  if (engine?.query?.('streetUnderConstruction', at, engine)) return null;
  return { tsid: at, label: String(meta.label), hubId: String(meta.hubId), hubName: String(meta.hubName || '') };
}
const lookup = (engine) => (tsid) => streetOf(engine, tsid);
const shownHearts = (engine) => heartsShown(hearts, lookup(engine));

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById('map-hearts-style')) return;
  const style = document.createElement('style');
  style.id = 'map-hearts-style';
  style.textContent = `
.map-heart{cursor:pointer}
.map-heart path,.map-heart-count path{fill:var(--c-pink-61);stroke:var(--c-white);stroke-width:2;stroke-linejoin:round;paint-order:stroke fill}
.hub-map-svg .map-heart path,.world-map-svg .map-heart-count > g{transform-box:fill-box;transform-origin:center;transform:scale(var(--map-mark-k,1))}
.map-heart:hover path{fill:var(--danger)}
.hub-map-svg.route-picking .map-heart{pointer-events:none}
.map-heart-count{pointer-events:none}
.map-heart-count rect{fill:var(--c-white);stroke:var(--c-pink-61);stroke-width:1}
.map-heart-count path{stroke:none}
.map-heart-count text{fill:var(--c-sand-21);font:800 var(--fs-2xs)/1 var(--font-ui)}
.map-heart-icon{flex:none;width:15px;height:14px}
.map-heart-icon path{fill:var(--c-pink-61)}
.map-ctx-menu [data-map-row="heart_on"]:not([aria-disabled])::after,.map-ctx-menu [data-map-row="heart_off"]::after{content:"";display:inline-block;vertical-align:middle;flex:none;width:15px;height:14px;margin-left:auto;background:var(--c-pink-61);clip-path:path("M7.5,13.2 C-3.2,6.2 -1.2,0 3.4,0 C5.6,0 6.9,1.4 7.5,3 C8.1,1.4 9.4,0 11.6,0 C16.2,0 18.2,6.2 7.5,13.2Z")}
.map-ctx-menu [data-map-row="heart_off"]::after{opacity:.45}
.map-route-card .map-heart-go{flex:1;min-width:0;display:flex;align-items:center;gap:var(--sp-3);padding:0;border:0;background:none;color:var(--text);text-align:left;font:500 var(--fs-sm)/var(--lh-snug) var(--font-ui)}
.map-heart-go:hover .map-rp-title{text-decoration:underline}
html.touch-phone .map-heart-row{min-height:40px;padding:0 0 0 var(--sp-3)}
html.touch-phone .map-heart-row .map-heart-go{min-height:40px}
html.touch-phone .map-heart-row .map-rp-acts button{min-width:40px;min-height:40px;border-color:transparent;background:none;font-size:var(--fs-lg)}
`;
  document.head.appendChild(style);
}

/* ------------------------------------------------------------ on the open Map */

/** What the route drew over this region (its stop numbers and pin), as boxes a heart keeps off. */
function routeBoxes(svg) {
  const n = (el, k) => Number(el.getAttribute(k)) || 0;
  return [...svg.querySelectorAll('.map-route-pins circle')].map((c) => {
    const x = n(c, 'cx');
    const y = n(c, 'cy');
    return c.classList.contains('map-route-wp-circle')
      ? { x0: x - 11, y0: y - 11, x1: x + 11, y1: y + 11 }
      : { x0: x - 13, y0: y - 13, x1: x + 13, y1: y + 21 };
  });
}

function drawRegion(engine, svg) {
  svg.querySelector('.map-hearts')?.remove();
  const all = shownHearts(engine);
  let placed = [];
  if (all.length && drawn?.streets?.some((s) => hasHeart(all, s.loadedTsid) || hasHeart(all, s.tsid))) {
    marks ||= layoutHubMapMarks(drawn);
    placed = layoutStreetHearts(drawn, all, heartObstacles(drawn, { ...marks, boxes: routeBoxes(svg) }));
  }
  engine.setData?.('mapHearts', `${placed.length}/${all.length}`);
  engine.setData?.('mapHeartsCrowded', String(placed.filter((p) => p.crowded).length));
  if (!placed.length) return;
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('class', 'map-hearts');
  g.innerHTML = heartMarksSvg(placed);
  // A heart does what its street does: a click or a right-click opens the street's menu, and the road lights.
  for (const el of g.querySelectorAll('.map-heart')) {
    const seg = el.getAttribute('data-segment');
    const road = [...svg.querySelectorAll('.map-street')].find((r) => r.getAttribute('data-segment') === seg);
    if (!road) continue;
    for (const type of ['click', 'contextmenu']) {
      el.addEventListener(type, (e) => {
        e.preventDefault();
        e.stopPropagation();
        road.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, button: e.button }));
      });
    }
    el.addEventListener('pointerenter', () => road.classList.add('is-hot'));
    el.addEventListener('pointerleave', () => road.classList.remove('is-hot'));
  }
  // Under the GO buttons and the You star, which moves along your street as you walk.
  svg.insertBefore(g, svg.querySelector('g.map-hub-go') || svg.querySelector('.map-you') || null);
}

function drawWorld(engine, svg) {
  svg.querySelector('.map-heart-counts')?.remove();
  const all = shownHearts(engine);
  const counts = heartsByRegion(all);
  engine.setData?.('mapHearts', `world/${all.length}`);
  for (const r of svg.querySelectorAll('.world-region.is-open')) {
    const n = counts.get(r.getAttribute('data-hub')) || 0;
    const name = r.getAttribute('data-label') || '';
    if (n) r.setAttribute('aria-label', `${name}: open its map, ${HEART_TEXT.count(n)}`);
  }
  if (!counts.size) return;
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('class', 'map-heart-counts');
  g.setAttribute('aria-hidden', 'true');
  g.innerHTML = heartCountsSvg(counts, WORLD_MAP.regions);
  svg.insertBefore(g, svg.querySelector('.world-you') || svg.querySelector('.world-card-layer'));
}

function drawHearts(engine) {
  if (typeof document === 'undefined') return;
  const svg = document.querySelector('#map-canvas > svg');
  if (svg?.classList.contains('hub-map-svg')) drawRegion(engine, svg);
  else if (svg?.classList.contains('world-map-svg')) drawWorld(engine, svg);
}

/* ------------------------------------------------------------ the list under Routes */

/** The street you stand on, when the region on show draws it: the Map's own menu does not open on it for a tap. */
function streetHere(engine) {
  if (!drawn || engine.homeContext?.().inHome || engine.transientInstance?.()) return null;
  const seg = findCurrentStreet(engine.streetTsid, (drawn.streets || []).filter((s) => s.loaded && !s.hidden));
  return seg ? streetOf(engine, engine.streetTsid) : null;
}

function heartIcon() {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-7.5 -6.5 15 13');
  svg.setAttribute('class', 'map-heart-icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', HEART_PATH);
  svg.appendChild(path);
  return svg;
}

function fillSection(engine, sec, onGo) {
  const all = shownHearts(engine);
  const head = document.createElement('div');
  head.className = 'map-rp-head';
  const words = document.createElement('span');
  words.textContent = HEART_TEXT.head(all.length);
  head.appendChild(words);
  const here = streetHere(engine);
  if (here && !hasHeart(hearts, here.tsid) && all.length < STREET_HEARTS_MAX) {
    const acts = document.createElement('span');
    acts.className = 'map-rp-head-acts';
    const add = document.createElement('button');
    add.type = 'button';
    add.dataset.heartAddHere = here.tsid;
    add.textContent = HEART_TEXT.addHere;
    add.title = HEART_TEXT.addHereTip(here.label);
    add.setAttribute('aria-label', add.title);
    add.addEventListener('click', () => {
      toggle(engine, here.tsid);
      sec.querySelector(`[data-heart-go="${here.tsid}"]`)?.focus?.({ preventScroll: true });
    });
    acts.appendChild(add);
    head.appendChild(acts);
  }
  sec.replaceChildren(head);
  if (!all.length) {
    const empty = document.createElement('p');
    empty.className = 'map-rp-empty';
    empty.textContent = HEART_TEXT.empty;
    sec.appendChild(empty);
    return;
  }
  const ul = document.createElement('ul');
  ul.className = 'map-rp-list';
  ul.setAttribute('aria-label', HEART_TEXT.list);
  all.forEach((st, i) => {
    const li = document.createElement('li');
    li.className = 'map-rp-row map-heart-row';
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'map-heart-go';
    go.dataset.heartGo = st.tsid;
    go.title = HEART_TEXT.go(st.label, st.hubName);
    const info = document.createElement('span');
    info.className = 'map-rp-info';
    const title = document.createElement('span');
    title.className = 'map-rp-title';
    title.textContent = st.label;
    const sub = document.createElement('span');
    sub.className = 'map-rp-sub';
    sub.textContent = st.hubName;
    info.append(title, sub);
    go.append(heartIcon(), info);
    go.addEventListener('click', () => {
      onGo?.();
      engine.openMap?.(st.hubId, { find: st.tsid });
    });
    const acts = document.createElement('span');
    acts.className = 'map-rp-acts';
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.textContent = '×';
    rm.dataset.heartRemove = st.tsid;
    rm.title = HEART_TEXT.removeOne(st.label);
    rm.setAttribute('aria-label', rm.title);
    rm.addEventListener('click', () => {
      toggle(engine, st.tsid);
      // The keyboard stays in the list: the row that took its place, the last one, or the Routes button.
      const left = [...sec.querySelectorAll('[data-heart-remove]')];
      (left[Math.min(i, left.length - 1)] || sec.querySelector('[data-heart-add-here]') || document.querySelector('#map-panel [data-route-planner-toggle]'))?.focus?.({ preventScroll: true });
    });
    acts.appendChild(rm);
    li.append(go, acts);
    ul.appendChild(li);
  });
  sec.appendChild(ul);
}

/** The section last given to Routes, filled again in place when a heart changes. */
let section = null;

function buildSection(engine, onGo) {
  if (typeof document === 'undefined') return null;
  ensureStyle();
  const sec = document.createElement('div');
  sec.className = 'map-rp-sec map-heart-sec';
  sec.dataset.mapHeartList = '';
  section = { sec, onGo };
  fillSection(engine, sec, onGo);
  return sec;
}

function toggle(engine, tsid) {
  const res = toggleHeart(hearts, tsid, { streetOf: lookup(engine) });
  if (!res.ok) {
    engine.toast?.(res.error, 4000);
    return res;
  }
  const name = streetOf(engine, tsid)?.label || 'That street';
  hearts = res.list;
  engine.save?.();
  engine.toast?.(res.on ? HEART_TEXT.added(name, res.shown) : HEART_TEXT.removed(name), 2600);
  drawHearts(engine);
  if (section?.sec.isConnected) fillSection(engine, section.sec, section.onGo);
  return res;
}

export const mapHeartsFeature = {
  id: MAP_HEARTS_FEATURE_ID,

  save() {
    return { streets: hearts.map((h) => ({ ...h })) };
  },

  /** A character's own list, whole: never added to the one before it, which may be another character's. */
  restore(slice) {
    hearts = cleanHearts(slice?.streets);
  },

  mapHearts(action, opts, engine) {
    if (action === 'row') return hasHeart(hearts, opts?.tsid) || streetOf(engine, opts?.tsid) ? (ensureStyle(), heartRow(hearts, opts.tsid, { streetOf: lookup(engine) })) : null;
    if (action === 'toggle') return toggle(engine, opts?.tsid);
    if (action === 'drawn') {
      drawn = opts?.view || null;
      marks = null;
      return true;
    }
    if (action === 'section') return buildSection(engine, opts?.onGo);
    if (action === 'list') return shownHearts(engine);
    return null;
  },

  /** No card: the Map asks for cards once it is drawn, after the route (features/index.js order), so the hearts go on now. */
  mapCards(engine) {
    ensureStyle();
    drawHearts(engine);
    return [];
  },

  /** Tests. */
  _reset() {
    hearts = [];
    drawn = null;
    marks = null;
    section = null;
  },
};

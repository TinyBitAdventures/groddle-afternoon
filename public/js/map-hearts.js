/**
 * Favorite streets (I870, ours; inventions street-hearts): up to ten hearts a player puts on streets of the Map. Only they see them.
 *
 * Pure rules, the hearts' places on the region map, and the marks as SVG text. No storage and no engine:
 * features/map-hearts-feature.js keeps the list in the character's save and draws it.
 *
 * A heart stands beside its street and never on a street name, a street icon, a GO button or its sign,
 * the You star, a project sign, a season's pin or another heart (layoutStreetHearts). The map's own
 * layout (map-graph.js layoutHubMapMarks) comes first; hearts take the room it leaves.
 */
import { boxQuad, escapeXml, goLabelY, goSignX, quadsOverlap, rotatedQuad, segmentHitsQuad, youBox } from './map-graph.js?v=4782bd97';

/** The most hearts a player has. */
export const STREET_HEARTS_MAX = 10;

export const HEART_TEXT = Object.freeze({
  add: 'Favorite Street',
  remove: 'Remove Favorite',
  addTip: (n) => `Puts a heart beside this street on your own Map. You have ${n} of ${STREET_HEARTS_MAX}.`,
  removeTip: 'Takes the heart off this street',
  full: `You have ${STREET_HEARTS_MAX} favorite streets, and that is the most. Remove one to add another.`,
  unknown: 'This street cannot be a favorite.',
  added: (name, n) => `${name} is a favorite street now (${n} of ${STREET_HEARTS_MAX}).`,
  removed: (name) => `${name} is no longer a favorite street.`,
  head: (n) => `Favorite streets (${n}/${STREET_HEARTS_MAX})`,
  list: 'Favorite streets',
  empty: 'No favorite streets yet. Pick a street on the Map, then Favorite Street.',
  addHere: '+ Add this street',
  addHereTip: (name) => `Add ${name} to your favorite streets`,
  go: (name, region) => `Show ${name} on the ${region ? `${region} ` : ''}map`,
  removeOne: (name) => `Remove ${name} from your favorite streets`,
  mark: (name) => `Favorite street: ${name}`,
  count: (n) => `${n} favorite ${n === 1 ? 'street' : 'streets'}`,
});

const TSID_RE = /^[GL][A-Z0-9]{1,24}$/;
/** How much of a stored list is read at all, however long it is. */
const READ_MAX = 200;

/** A street's G and L names are one street. */
const keyOf = (tsid) => String(tsid || '').slice(1);

/**
 * A stored list made safe: rows that are not a street are dropped, one street has one heart (its first),
 * and only the first STREET_HEARTS_MAX are kept. Whether the street still exists is not asked here
 * (heartsShown), so a street that is away for a while keeps its heart.
 * @returns {{ tsid: string, at: number }[]}
 */
export function cleanHearts(list) {
  const out = [];
  const seen = new Set();
  for (const row of Array.isArray(list) ? list.slice(0, READ_MAX) : []) {
    const tsid = String((row && typeof row === 'object' ? row.tsid : row) || '').trim().toUpperCase();
    if (!TSID_RE.test(tsid) || seen.has(keyOf(tsid))) continue;
    seen.add(keyOf(tsid));
    const at = Number(row?.at);
    out.push({ tsid, at: Number.isFinite(at) && at > 0 ? Math.floor(at) : 0 });
    if (out.length >= STREET_HEARTS_MAX) break;
  }
  return out;
}

export const hasHeart = (list, tsid) => Boolean(tsid) && (list || []).some((h) => keyOf(h.tsid) === keyOf(tsid));

/**
 * The hearts to show: each with its street's name and region. `streetOf(tsid)` gives { tsid, label, hubId,
 * hubName } for a street that is known and open, else null: those are passed over.
 */
export function heartsShown(list, streetOf) {
  const out = [];
  for (const h of list || []) {
    const st = streetOf(h.tsid);
    if (st) out.push({ ...st, at: h.at, key: h.tsid });
  }
  return out;
}

/**
 * Puts a heart on a street or takes it off. `streetOf` as heartsShown: only hearts that show count toward
 * the ten, so a heart nobody can see (its street is gone) never fills a place; the oldest of those makes
 * room when the list itself is full.
 * @returns {{ ok: boolean, on: boolean, list: { tsid: string, at: number }[], shown: number, error?: string }}
 */
export function toggleHeart(list, tsid, { streetOf, now = Date.now() } = {}) {
  const mine = cleanHearts(list);
  const shown = heartsShown(mine, streetOf).length;
  if (hasHeart(mine, tsid)) {
    const next = mine.filter((h) => keyOf(h.tsid) !== keyOf(tsid));
    return { ok: true, on: false, list: next, shown: heartsShown(next, streetOf).length };
  }
  const st = streetOf(tsid);
  if (!st || !TSID_RE.test(st.tsid)) return { ok: false, on: false, list: mine, shown, error: HEART_TEXT.unknown };
  if (shown >= STREET_HEARTS_MAX) return { ok: false, on: false, list: mine, shown, error: HEART_TEXT.full };
  let next = mine;
  if (mine.length >= STREET_HEARTS_MAX) {
    const away = mine.findIndex((h) => !streetOf(h.tsid));
    next = mine.filter((_, i) => i !== away);
  }
  next = [...next, { tsid: st.tsid, at: now }];
  return { ok: true, on: true, list: next, shown: shown + 1 };
}

/** The street menu's one line (js/ui/context-menu.js row), greyed with the reason at ten. */
export function heartRow(list, tsid, { streetOf } = {}) {
  if (hasHeart(list, tsid)) return { id: 'heart_off', label: HEART_TEXT.remove, tip: HEART_TEXT.removeTip };
  const shown = heartsShown(list, streetOf).length;
  const full = shown >= STREET_HEARTS_MAX;
  return { id: 'heart_on', label: HEART_TEXT.add, tip: HEART_TEXT.addTip(shown), disabled: full, reason: full ? HEART_TEXT.full : '' };
}

/* ------------------------------------------------------------ on the region map */

/** A heart's own room on the map with its white edge, in map units (a street icon is 14 wide). */
export const HEART_BOX = Object.freeze({ w: 15, h: 14 });
/** The heart, its middle at 0,0. */
export const HEART_PATH = 'M0,5.6 C-8.6,0.2 -6.9,-5.4 -3.4,-5.4 C-1.6,-5.4 -0.5,-4.3 0,-3 C0.5,-4.3 1.6,-5.4 3.4,-5.4 C6.9,-5.4 8.6,0.2 0,5.6Z';

const boxAt = (x, y, pad = 0) => ({ x0: x - HEART_BOX.w / 2 - pad, y0: y - HEART_BOX.h / 2 - pad, x1: x + HEART_BOX.w / 2 + pad, y1: y + HEART_BOX.h / 2 + pad });

function farFrom(px, py, s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / len2)) : 0;
  return Math.hypot(px - (s.x1 + t * dx), py - (s.y1 + t * dy));
}

/** What a heart may never cover on a drawn region: names, icons, GO buttons and signs, the star, project signs and pins. */
export function heartObstacles(view, { labels = [], icons = [], boxes = [] } = {}) {
  const mapW = view?.mapW || 760;
  const mapH = view?.mapH || 460;
  const out = [];
  for (const l of labels) out.push(rotatedQuad(l.x, l.y, l.rot, -l.w / 2 - 1.5, -l.h * 0.8 - 1, l.w + 3, l.h + 2));
  for (const ic of icons) out.push(ic.quad);
  for (const h of view?.hubs || []) {
    out.push(boxQuad({ x0: h.x - 24, y0: h.y - 24, x1: h.x + 24, y1: h.y + 24 }));
    if (!h.label) continue;
    const half = String(h.label).length * 2.9 + 5;
    const sx = goSignX(h, mapW);
    const ly = goLabelY(h, mapH);
    out.push(boxQuad({ x0: sx - half, y0: ly - 10, x1: sx + half, y1: ly + 4 }));
  }
  for (const s of view?.streets || []) {
    if (s.hidden) continue;
    if (s.current) out.push(boxQuad(view.youAt ? youBox(view.youAt.x, view.youAt.y) : youBox(s.mx, s.my)));
    if (s.building && !s.current) out.push(boxQuad({ x0: s.mx - 9, y0: s.my - 9, x1: s.mx + 9, y1: s.my + 9 }));
    if (s.eventPin?.icon) out.push(boxQuad({ x0: s.mx - 11, y0: s.my - 27, x1: s.mx + 11, y1: s.my - 5 }));
  }
  for (const b of boxes) out.push(boxQuad(b));
  return out;
}

/** How far from the road's middle line a heart stands, nearest first. */
const OFFS = [11, 13, 15, 18, 21, 25, 29, 34, 40];

/**
 * PURE: where each hearted street's heart stands: beside its own road, near the middle of it, clear of
 * everything in `taken` and of the other hearts. `crowded` true when no such spot was found (then it takes
 * the least bad one; tests/map-hearts-i870.test.js finds none on any region of the game).
 * @returns {{ tsid: string, segment: string, name: string, x: number, y: number, crowded: boolean }[]}
 */
export function layoutStreetHearts(view, list, taken = []) {
  const mapW = view?.mapW || 760;
  const mapH = view?.mapH || 460;
  const streets = (view?.streets || []).filter((s) => !s.hidden);
  const quads = [...taken];
  const out = [];
  for (const s of streets) {
    if (!s.loaded || !(hasHeart(list, s.loadedTsid) || hasHeart(list, s.tsid))) continue;
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1) || 1;
    const ux = (s.x2 - s.x1) / len;
    const uy = (s.y2 - s.y1) / len;
    let best = null;
    for (const off of OFFS) {
      for (const side of [-1, 1]) {
        for (let along = 0; along <= len / 2 + 8; along += 3) {
          for (const dir of along ? [-1, 1] : [1]) {
            const x = s.mx + ux * along * dir - uy * off * side;
            const y = s.my + uy * along * dir + ux * off * side;
            let cost = (off - OFFS[0]) * 5 + along * 0.6 + Math.max(0, along - len / 2) * 30;
            if (best && cost >= best.cost) continue;
            const box = boxAt(x, y, 0.5);
            if (box.x0 < 2 || box.y0 < 2 || box.x1 > mapW - 2 || box.y1 > mapH - 2) cost += 5000;
            const quad = boxQuad(box);
            for (const q of quads) if (quadsOverlap(quad, q)) cost += 10000;
            const own = farFrom(x, y, s);
            for (const o of streets) {
              if (segmentHitsQuad(o.x1, o.y1, o.x2, o.y2, quad)) cost += 2000;
              if (o !== s) {
                const d = farFrom(x, y, o);
                // Nearer to another road than to its own, it would read as that street's heart.
                if (d < own + 3) cost += 600 + (own + 3 - d) * 30;
              }
            }
            if (!best || cost < best.cost) best = { x, y, cost, quad };
          }
        }
      }
    }
    quads.push(best.quad);
    out.push({ tsid: s.loadedTsid || s.tsid, segment: s.tsid, name: s.label || s.name || s.tsid, x: best.x, y: best.y, crowded: best.cost >= 5000 });
  }
  return out;
}

const n1 = (n) => Number(Number(n).toFixed(1));

/** The region map's hearts as SVG (the inside of g.map-hearts). */
export function heartMarksSvg(placed) {
  return placed.map((p) => `<g class="map-heart" data-segment="${escapeXml(p.segment)}" data-tsid="${escapeXml(p.tsid)}" data-ctx="map-street" role="img" aria-label="${escapeXml(HEART_TEXT.mark(p.name))}" transform="translate(${n1(p.x)} ${n1(p.y)})">`
    + `<title>${escapeXml(HEART_TEXT.mark(p.name))}</title><path d="${HEART_PATH}"/></g>`).join('');
}

/* ------------------------------------------------------------ on the World map */

/** PURE: how many of the shown hearts are in each region: Map hubId -> count. */
export function heartsByRegion(shown) {
  const out = new Map();
  for (const h of shown) out.set(String(h.hubId), (out.get(String(h.hubId)) || 0) + 1);
  return out;
}

/** The World map's counts as SVG: a heart and a number in the region's top right corner, clear of the You star in its middle. */
export function heartCountsSvg(counts, regions) {
  let out = '';
  for (const [hubId, n] of counts) {
    const quad = regions?.[hubId]?.quad;
    if (!quad) continue;
    const right = Math.max(...quad.map((p) => p[0]));
    const top = Math.min(...quad.map((p) => p[1]));
    const w = n > 9 ? 29 : 23;
    out += `<g class="map-heart-count" data-hub="${escapeXml(hubId)}" transform="translate(${n1(right - w / 2 + 3)} ${n1(top + 4)})">`
      + `<g><rect x="${-w / 2}" y="-6.5" width="${w}" height="13" rx="6.5"/><path transform="translate(${-w / 2 + 7} 0.2) scale(0.78)" d="${HEART_PATH}"/>`
      + `<text x="${w / 2 - (n > 9 ? 8.5 : 6)}" y="3.3" text-anchor="middle">${n}</text></g></g>`;
  }
  return out;
}

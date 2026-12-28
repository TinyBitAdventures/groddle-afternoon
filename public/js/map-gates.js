/**
 * COMMUNITY MAPS: entrances (Austin 2026-12-22: "I'd like to put zoo entrance on one of the Groddle Forest
 * streets. Folks would enter the zoo through the entrance"). Ours: Glitch had no player maps.
 *
 * A shared map can have an entrance on a street of Ur: its maker's own picture (a piece of art named
 * entrance), standing where an administrator put it (site src/MapGates.php). The site lists them at GET
 * groddle/v1/maps/gates; features/map-gate-feature.js draws them and answers Enter. Going in saves the game
 * and opens the map as a visit (js/map-visit.js online, a copy of the browser's own save in solo:
 * js/practice-mode.js as=solo), with gate=<the street> in the address. That names the way back: the map's
 * way out (the street's editor.wayOut) and the banner both lead to the street the player left, where their
 * saved game still stands. The map changes nothing in it.
 *
 * Only a deployed build asks for the list (update-check.js ownBuild): a page served off the disk has no site.
 */
const TSID = /^[GL][A-Z0-9]{9,17}$/;
const MAP_ID = /^m\d+-[0-9a-f]{4,12}$/;
const ART = /^\/maps-art\/[a-z0-9-]+\/[0-9a-f]{64}$/;
const MODES = Object.freeze({ online: '/play/online/', solo: '/play/?autostart=1' });

export const GATE_TEXT = Object.freeze({
  enter: 'Enter',
  enterTip: 'Have a look round. Your pack and your saved game stay as they are',
  by: (name) => (name ? `A map by ${name}` : 'A community map'),
  going: (title) => `Off to ${title}...`,
  notSaved: 'Your game could not be saved just now, so the way in is shut. Try again in a moment.',
  wayOut: 'Way out',
  leave: 'Leave',
  leaveTip: (label) => (label ? `Back to ${label}` : 'Back to creations'),
});

const size = (v) => Math.round(Number(v) || 0);

/** PURE: the entrances in the site's answer, anything odd left out: [{ map, title, author, tsid, x, y, w, h, flip, art }]. */
export function gatesFrom(json) {
  const out = [];
  for (const g of Array.isArray(json?.gates) ? json.gates : []) {
    if (!MAP_ID.test(String(g?.map || '')) || !TSID.test(String(g?.tsid || '')) || !ART.test(String(g?.art || ''))) continue;
    if (!Number.isFinite(g.x) || !Number.isFinite(g.y) || size(g.w) < 20 || size(g.h) < 20 || size(g.w) > 1000 || size(g.h) > 1200) continue;
    out.push(Object.freeze({ map: g.map, title: String(g.title || '').trim().slice(0, 60) || 'A community map', author: String(g.author || '').trim().slice(0, 40), tsid: g.tsid, x: size(g.x), y: size(g.y), w: size(g.w), h: size(g.h), flip: g.flip === true, art: g.art }));
  }
  return out;
}

let asked = null;

/** The entrances in Ur, asked for once a page; [] when the site has none or does not answer. */
export function loadMapGates({ fetch: fetchFn = globalThis.fetch?.bind(globalThis), baseUri = globalThis.document?.baseURI } = {}) {
  asked ||= (async () => {
    try {
      const res = await fetchFn(new URL('wp-json/groddle/v1/maps/gates', baseUri).href, { credentials: 'omit' });
      return res.ok ? gatesFrom(await res.json()) : [];
    } catch {
      asked = null; // the next street asks again
      return [];
    }
  })();
  return asked;
}

/** Tests: forget the answer. */
export function _forgetMapGates() {
  asked = null;
}

/** PURE: the address Enter opens, from the street the entrance stands on. */
export function gateHref(gate, mode) {
  return `/play/?mapdraft=${encodeURIComponent(gate.map)}&autostart=1&as=${mode === 'multiplayer' ? 'online' : 'solo'}&gate=${encodeURIComponent(gate.tsid)}`;
}

/** PURE: the way back a map's address names: { tsid, href }, or null when nobody came through an entrance. */
export function gateWayBack(search) {
  const p = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  const tsid = String(p.get('gate') || '');
  const href = MODES[p.get('as')];
  return p.has('mapdraft') && TSID.test(tsid) && href ? { tsid, href } : null;
}

/** PURE: the maker's way out on each street, from the play bundle: { tsid: { x, y, w, h } } (screen space, its foot). */
export function wayOutsFrom(bundle) {
  const out = {};
  for (const [tsid, w] of Object.entries(bundle?.wayOuts || {})) {
    if (Number.isFinite(w?.x) && Number.isFinite(w?.y)) out[tsid] = Object.freeze({ x: size(w.x), y: size(w.y), w: Math.max(40, Math.min(600, size(w.w) || 140)), h: Math.max(40, Math.min(600, size(w.h) || 180)) });
  }
  return Object.freeze(out);
}

/** Set as a player leaves by the way back, so the game they return to goes straight on (no start card). */
const BACK_KEY = 'groddle-gate-back';
const BACK_MS = 60_000;

/** The way back was taken (the way out, or the banner's link). */
export function markGateReturn({ store = globalThis.sessionStorage, now = Date.now() } = {}) {
  try { store.setItem(BACK_KEY, String(now)); } catch { /* a private window: the start card shows */ }
}

/** Whether this page was opened by the way back a moment ago; asked once. */
export function takeGateReturn({ store = globalThis.sessionStorage, now = Date.now() } = {}) {
  try {
    const at = Number(store.getItem(BACK_KEY));
    store.removeItem(BACK_KEY);
    return at > 0 && now >= at && now - at < BACK_MS;
  } catch {
    return false;
  }
}

/**
 * COMMUNITY MAPS: visit a map as your online character (scratchpad maps-visit.md; Austin
 * 2026-11-29: "Online users should be able to load their online character in to any of the user
 * submitted maps in a solo online experience", ruled visit only).
 *
 * /play/?mapdraft=<id>&as=online (and ?map=<id>&as=online once published maps open) plays the map
 * as the signed-in player's online character: their look, name, level, XP, skills, bags, energy,
 * mood and wardrobe as the online save holds them when the visit starts. Nothing goes back:
 *
 * - Read once, read only: the session's REST nonce (GET admin-ajax rest-nonce), who is signed in
 *   (GET groddle/v1/me) and the save (GET groddle/v1/save?peek=1, the read the phone companion
 *   uses: no claim on the save, no catching up on trades, MultiplayerSave.php). Session auth only,
 *   never a key. Every call here is a GET (tests/map-visit.test.js holds it to that).
 * - The save's entries seed the map play's practice store (js/practice-mode.js, prefix
 *   groddle-practice:map:, emptied on entry), under the solo keys (js/save-store.js SAVE_KEYS),
 *   before game.js reads anything (game.js awaits bootMapVisit() before its first save read).
 *   From there it is today's practice copy: GRODDLE_MODE stays solo, no realtime socket, no save
 *   writes to the site, no butler, mail, auctions or quest progress online. Closing the tab or
 *   leaving the map ends it; the next visit starts from the online save again.
 * - A visit is never a silent fallback: signed out, no character with an online save, or the site
 *   not answering shows a card that says so and offers the fresh copy (the same address without
 *   as=online) and the way back. The game does not start under it.
 *
 * The banner (js/builder/draft-play.js showDraftBanner) says "You're visiting as <name>. Nothing
 * here is saved to your character."
 */
import { gateWayBack } from './map-gates.js?v=062d4ccd';
import { SAVE_ENTRY_NAMES, createBrowserSaveStore } from './save-store.js?v=26cb01ad';

/** The words a visit shows (plain words, no em dashes). */
export const VISIT_COPY = Object.freeze({
  banner: (name) => `You're visiting as ${name}. Nothing here is saved to your character.`,
  badge: 'Visit · your character is untouched',
  title: 'Your character can\'t come along',
  why: Object.freeze({
    'signed-out': 'You\'re signed out, so this map can\'t load your online character. Sign in on the Play page first, or play the map with a fresh character.',
    'no-character': 'Your character has no online game yet, so there is nothing to bring along. Play online once first, or play the map with a fresh character.',
    refused: 'The Groddle site would not hand over your character just now. You can still play the map with a fresh character.',
    down: 'The Groddle site did not answer, so your character could not be read. Try again in a moment, or play the map with a fresh character.',
    apart: 'This browser can\'t keep a visit apart from your saved game, so the visit did not start. Play the map with a fresh character instead.',
  }),
  fresh: 'Play with a fresh character',
  again: 'Try again',
  signIn: 'Sign in',
  back: 'Back',
});

const NONCE = /^[0-9a-f]{10}$/;
const MAP_ID = /^[a-z][a-z0-9-]{2,47}$/;

/** PURE: the visit a page address asks for ({ map, kind }), or null. A builder ?draft= never visits. */
export function mapVisitParams(search) {
  const p = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  if (p.get('as') !== 'online' || p.has('draft')) return null;
  if (p.has('climblab') && !p.has('mapdraft') && !p.has('map')) {
    const raw = String(p.get('climblab') || '').toLowerCase();
    const tier = raw === 'intermediate' || raw === 'expert' ? raw : 'novice';
    return { kind: 'climblab', map: tier };
  }
  if (p.has('showroom') && !p.has('mapdraft') && !p.has('map') && !p.has('climblab')) {
    const raw = String(p.get('showroom') || '').trim().toLowerCase();
    const place = raw === 'street' || raw === 'apartment' || raw === 'bog' || raw === 'treehouse' ? raw : 'house';
    return { kind: 'showroom', map: place };
  }
  const kind = p.has('mapdraft') ? 'mapdraft' : p.has('map') ? 'map' : '';
  if (!kind) return null;
  const map = String(p.get(kind) || '');
  return MAP_ID.test(map) ? { kind, map } : null;
}

/** PURE: the same play address with a fresh character (as=online dropped). */
export function freshPlayHref(href) {
  const url = new URL(String(href));
  url.searchParams.delete('as');
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * PURE: the entries a save body carries that the game knows, as strings ({ name: text }). A save
 * without a player state is no character to visit as (null).
 */
export function visitEntries(save) {
  const entries = save?.data?.entries;
  if (!entries || typeof entries !== 'object') return null;
  const out = {};
  for (const name of SAVE_ENTRY_NAMES) {
    if (typeof entries[name] === 'string') out[name] = entries[name];
  }
  return out.playerState ? out : null;
}

/**
 * Seeds a save store (the solo browser store, which on a map play reads and writes the practice
 * store) with a save's entries. An entry the save lacks is removed, and a missing look is set
 * empty, so nothing reads through to this browser's own solo game (practice-mode.js reads the
 * avatar look through when the practice copy has none). Answers the entry names written from the save.
 */
export function seedVisit(store, entries) {
  const written = [];
  for (const name of SAVE_ENTRY_NAMES) {
    if (typeof entries?.[name] === 'string') {
      store.set(name, entries[name]);
      written.push(name);
    } else if (name === 'appearance') {
      store.set(name, '');
    } else {
      store.remove(name);
    }
  }
  return written;
}

/**
 * Reads the signed-in player's online character, GETs only:
 * { ok: true, player: { id, name }, version, updatedAt, entries } or { ok: false, why } with why
 * signed-out | no-character | refused | down.
 * @param {{ baseUri: string, fetch?: typeof fetch }} opts
 */
export async function readOnlineCharacter({ baseUri, fetch: fetchFn = globalThis.fetch?.bind(globalThis) } = {}) {
  const at = (path) => new URL(path, baseUri).href;
  const get = (url, headers = {}) => fetchFn(url, { method: 'GET', credentials: 'same-origin', cache: 'no-store', headers });
  let nonce = '';
  try {
    const res = await get(at('wp-admin/admin-ajax.php?action=rest-nonce'));
    if (res.status >= 500) return { ok: false, why: 'down' };
    const text = String(await res.text()).trim();
    if (!res.ok || !NONCE.test(text)) return { ok: false, why: 'signed-out' };
    nonce = text;
  } catch {
    return { ok: false, why: 'down' };
  }
  const json = async (path) => {
    const res = await get(at(`wp-json/groddle/v1/${path}`), { 'X-WP-Nonce': nonce });
    const fresh = res.headers?.get?.('X-WP-Nonce');
    if (fresh && NONCE.test(fresh)) nonce = fresh;
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    return { status: res.status, ok: res.ok, data };
  };
  let me;
  let save;
  try {
    me = await json('me');
    if (me.status >= 500) return { ok: false, why: 'down' };
    if (!me.ok || me.data?.signedIn !== true || !me.data.player) return { ok: false, why: 'signed-out' };
    save = await json('save?peek=1');
  } catch {
    return { ok: false, why: 'down' };
  }
  if (save.status === 401) return { ok: false, why: 'signed-out' };
  if (save.status >= 500) return { ok: false, why: 'down' };
  if (!save.ok) return { ok: false, why: 'refused' };
  const entries = visitEntries(save.data);
  if (!entries) return { ok: false, why: 'no-character' };
  const player = { id: Number(me.data.player.id) || 0, name: String(me.data.player.name || '').trim() || 'your character' };
  return { ok: true, player, version: Number(save.data?.version) || 0, updatedAt: save.data?.updatedAt ?? null, entries, nonce };
}

let visit = null;

/** The visit this page plays ({ kind, map, name, id, version }), or null. */
export function mapVisit() {
  return visit;
}

/** QA and tests: forget the visit. */
export function clearMapVisit() {
  visit = null;
}

/** The card a refused visit shows over the loading card: what happened, the fresh copy, the way back. */
export function showVisitRefusal(doc, { why, freshHref, backHref = '', signInHref = '' }) {
  if (!doc?.body) return null;
  doc.getElementById('map-visit-refused')?.remove();
  const card = doc.createElement('div');
  card.id = 'map-visit-refused';
  card.setAttribute('role', 'alertdialog');
  card.setAttribute('aria-labelledby', 'map-visit-refused-title');
  card.dataset.why = why;
  card.style.cssText = [
    // Visible while the page is still booting (style.css hides #wrap's siblings until the game starts, which it won't).
    'position:fixed', 'inset:0', 'z-index:10000', 'display:grid', 'place-items:center', 'padding:16px', 'visibility:visible',
    'background:rgba(30,38,28,0.72)', 'font:15px/1.45 Nunito,"Trebuchet MS",system-ui,sans-serif',
  ].join(';');
  const box = doc.createElement('div');
  box.style.cssText = 'max-width:420px;width:100%;box-sizing:border-box;padding:20px 22px;border-radius:14px;background:#fbfaf2;color:#2f3a2b;box-shadow:0 8px 30px rgba(0,0,0,.35)';
  const h = doc.createElement('h2');
  h.id = 'map-visit-refused-title';
  h.textContent = VISIT_COPY.title;
  h.style.cssText = 'margin:0 0 8px;font-size:19px';
  const p = doc.createElement('p');
  p.textContent = VISIT_COPY.why[why] || VISIT_COPY.why.down;
  p.style.cssText = 'margin:0 0 16px';
  const row = doc.createElement('div');
  row.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px;align-items:center';
  const link = (text, href, primary, data) => {
    const a = doc.createElement('a');
    a.href = href;
    a.textContent = text;
    a.dataset.mapVisit = data;
    a.style.cssText = primary
      ? 'padding:8px 14px;border-radius:999px;background:#3c6b35;color:#fbfaf2;font-weight:700;text-decoration:none'
      : 'color:#3c6b35;font-weight:700';
    return a;
  };
  row.append(link(VISIT_COPY.fresh, freshHref, true, 'fresh'));
  if (why === 'signed-out' && signInHref) row.append(link(VISIT_COPY.signIn, signInHref, false, 'sign-in'));
  if (why === 'down') row.append(link(VISIT_COPY.again, doc.location?.href || '', false, 'again'));
  if (backHref) row.append(link(VISIT_COPY.back, backHref, false, 'back'));
  box.append(h, p, row);
  card.append(box);
  doc.body.append(card);
  return card;
}

/** PURE: the /creations/ or /maps/ page the player came from (the referrer, same site only: the list or the map maker), else ''. */
export function cameFromMaps(referrer, origin) {
  try {
    const url = new URL(String(referrer || ''));
    if (url.origin === origin && (url.pathname === '/creations' || url.pathname.startsWith('/creations/') || url.pathname.startsWith('/maps/'))) return `${url.pathname}${url.search}`;
  } catch { /* no referrer */ }
  return '';
}

/** PURE: where a refused visit's Back goes: the creations or maps page the player came from, else /creations/. */
export function visitBackHref(referrer, origin) {
  return cameFromMaps(referrer, origin) || '/creations/';
}

/**
 * The visit's start, awaited by game.js before anything reads the save: null for an ordinary page;
 * { name, ... } once the practice store holds the character; a refusal shows its card and never
 * resolves, so the game never starts as someone the player didn't pick.
 * @param {{ win?: object, doc?: object, fetch?: typeof fetch, store?: object }} [opts] store: the save store to seed (tests)
 */
export async function bootMapVisit({ win = globalThis, doc = globalThis.document, fetch: fetchFn, store = null } = {}) {
  const want = mapVisitParams(win?.location?.search);
  if (!want) return null;
  const refuse = (why) => {
    win.document?.documentElement?.setAttribute?.('data-map-visit', `refused:${why}`);
    const onlineHref = new URL('play/online/', doc?.baseURI || win.location.href).pathname;
    showVisitRefusal(doc, {
      why,
      freshHref: freshPlayHref(win.location.href),
      backHref: want.kind === 'climblab' || want.kind === 'showroom' ? onlineHref : gateWayBack(win.location.search)?.href || visitBackHref(doc?.referrer, win.location.origin),
      signInHref: onlineHref,
    });
    return new Promise(() => {});
  };
  // Only into a map/lab play's own practice store (js/practice-mode.js): never over the browser's solo save.
  if (win.GRODDLE_MODE === 'multiplayer' || win.groddlePractice !== true) return refuse('apart');
  const got = await readOnlineCharacter({ baseUri: doc?.baseURI || win.location.href, ...(fetchFn ? { fetch: fetchFn } : {}) });
  if (!got.ok) return refuse(got.why);
  try {
    seedVisit(store || createBrowserSaveStore(), got.entries);
  } catch {
    return refuse('apart');
  }
  visit = Object.freeze({ kind: want.kind, map: want.map, name: got.player.name, id: got.player.id, version: got.version, nonce: got.nonce || '' });
  win.document?.documentElement?.setAttribute?.('data-map-visit', 'on');
  return visit;
}

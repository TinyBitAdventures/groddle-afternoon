/**
 * Made for you (I838, Austin 2026-12-25; ours, Glitch had nothing like it): one piece of clothing a tester asked
 * for in words, drawn for them and worn by nobody else. The site keeps the requests and the drawings
 * (groddle-afternoon-site src/MadeForYou.php); the window is features/made-for-you-feature.js, a Testers' Lab
 * opt-in. This is what draws a piece: the look a player sends to the street names it by number (`made`), whoever
 * draws them fetches it once and puts it on over the look, and only on the player it was made for.
 *
 * Like a community map's outfits (js/map-wardrobe.js) it is only ever drawn: nothing goes in a pack or a wardrobe.
 * No DOM.
 *
 * The Testers' Lab's coats (js/lab-coats.js) are worn the same way, but come with the game and are no one player's:
 * the site and the realtime server see to it that only a tester is seen in one.
 */
import { drawnArticle, normalizeDrawnRecord, readOutfit } from './outfit-svg.js?v=3b68e7cd';
import { registerCustomArticle } from './avatar-compositor.js?v=bf0d5537';
import { outfitLook } from './map-wardrobe.js?v=0cfe3776';
import { fetchRetry } from './load-retry.js?v=477aa7a7';
import { labCoat } from './lab-coats.js?v=96930e6d';
import { outfitRefusal } from './outfit-rules.js?v=4cd223b2';

export const MADE_TEXT_MIN = 10;
export const MADE_TEXT_MAX = 600;
/** A piece that did not come is asked for again after this long. */
export const MADE_RETRY_MS = 30_000;

/** id -> { state: 'loading' | 'ready' | 'failed', for, outfit, name, at } */
const pieces = new Map();
let load = null;
let version = 0;
let choice = { on: false, worn: 0, seen: 0 };
let onChange = null;
let own = () => 0;
let active = () => choice.on;

export const madeId = (v) => (Number.isSafeInteger(v) && v > 0 ? v : 0);

/** PURE: the save's slice, cleaned: the Lab's switch, the piece worn, the newest one already announced, and whether the Lab's coats were ever looked at. */
export function normalizeMade(raw) {
  return { on: raw?.on === true, worn: madeId(raw?.worn), seen: madeId(raw?.seen), ...(raw?.coats === true ? { coats: true } : {}) };
}

/** The feature: how a piece is fetched ({ id, name, for, svg }), who is playing, whether they have the window at all, and what to do when their own piece changes. */
export function bindMade({ fetchPiece = load, player = own, changed = onChange, shows = active } = {}) {
  active = shows;
  load = fetchPiece;
  own = player;
  onChange = changed;
}

export const madeChoice = () => ({ ...choice });
export function setMadeChoice(next) {
  const was = ownMadeWanted();
  choice = normalizeMade({ ...choice, ...next });
  if (ownMadeWanted() !== was) onChange?.();
  return madeChoice();
}

/** PURE: a piece as the site sends it, ready to wear; null when it is not a drawing this game can read. */
export function readMade(raw, { register = registerCustomArticle } = {}) {
  const id = madeId(Number(raw?.id));
  if (!id || (!labCoat(id) && !madeId(Number(raw?.for))) || outfitRefusal(raw?.svg)) return null;
  const got = readOutfit(raw.svg);
  if (!got.ok) return null;
  const list = got.pieces.map((p, i) => normalizeDrawnRecord({ ...p, id: `made_${id}_${i}` })).filter(Boolean).map(drawnArticle);
  if (!list.length) return null;
  for (const a of list) register(a.name, { data: a.data, source: a.source });
  return { id, for: Number(raw.for) || 0, name: String(raw.name || got.name).trim().slice(0, 48) || got.name, outfit: Object.freeze({ id: `made-${id}`, pieces: list }) };
}

/** One of the Lab's coats, from the game's own files. */
async function loadCoat(coat) {
  const res = await fetchRetry(coat.file);
  if (!res.ok) throw new Error(`${coat.file}: ${res.status}`);
  return { id: coat.id, name: coat.name, svg: await res.text() };
}

/** A piece by number, asked for the first time it is needed; resolves to it, or null when it can't be had. */
export async function askMade(id, now = Date.now()) {
  const n = madeId(id);
  const coat = labCoat(n);
  if (!n || (!load && !coat)) return null;
  const have = pieces.get(n);
  if (have && (have.state !== 'failed' || now < have.at + MADE_RETRY_MS)) return have.job || (have.state === 'ready' ? have : null);
  const row = { state: 'loading', at: now };
  pieces.set(n, row);
  row.job = (async () => {
    let got = null;
    try { got = readMade(await (coat ? loadCoat(coat) : load(n))); } catch { /* asked again after MADE_RETRY_MS */ }
    row.job = null;
    if (!got || got.id !== n) { row.state = 'failed'; return null; }
    Object.assign(row, got, { state: 'ready' });
    version += 1;
    if (n === choice.worn) onChange?.();
    return row;
  })();
  return row.job;
}

/** Counts up with each piece that arrives, so a Glitch drawn without its piece is drawn again. */
export const madeVersion = () => version;

/** The piece to draw on this player now: its number, or 0 (none, not here yet, or somebody else's). */
export function madeFor(id, player) {
  const n = madeId(id);
  const coat = labCoat(n);
  if (!n || (!coat && !madeId(player))) return 0;
  const p = pieces.get(n);
  if (p?.state === 'ready') return coat || p.for === player ? n : 0;
  askMade(n);
  return 0;
}

const ownMadeWanted = () => (active() ? choice.worn : 0);
/** Your own piece: its number once it can be drawn, or 0. */
export const ownMade = () => madeFor(ownMadeWanted(), own());

/** A resolved look (avatar-looks.js) with a piece that madeFor() allowed over it. */
export function madeLook(look, id) {
  const p = id ? pieces.get(id) : null;
  return p?.state === 'ready' ? outfitLook(look, p.outfit) : look;
}

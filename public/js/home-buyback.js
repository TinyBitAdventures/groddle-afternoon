/**
 * #1123 part 2 (ours): a home sold by mistake, bought straight back, comes back as it was.
 *
 * Glitch sold a home only through the website's admin routes (GameServerJS locations/inc_admin.js
 * admin_sell 53-58 -> inc_pols.js pols_sellHouse 126-290) and had no rebuy of its own. Here Sell is a
 * verb on the home's door (js/home-sale.js), and a player who sold their apartment by accident asked
 * that a quick rebuy put it back. Austin's promise (v0.102.0): "buy the same home back within 1 game day
 * and layout, wallpaper and settings come back (not balcony/yard builds; cabinets via the Moving Box)."
 *
 * - The sale keeps one snapshot per kind of home (apartment, treehouse, lot, model home: the last one sold of each) in homes-feature's save (`buyback`): the home ({ street, lot }), when (`at`, Date.now()),
 *   the room (apartment and treehouse: where each piece stood, which way it faced, its depth and what it
 *   stood on, its own style and settings; the walls, floor and ceiling; the House Radio's choice) and the
 *   home's settings, given by the feature that sold it (an apartment's door plaque; a treehouse's name and
 *   style; a Quarter lot's name sign and whether its house is your house style).
 * - Buying the same home back (the same block, the same lot) within one game day (js/game-day.js
 *   GAME_DAY_MS: four real hours, the game's own clock) sets out the pieces that are still in the
 *   Furniture tab (the sale put them there), each in its old place, and hands the settings back. A piece
 *   no longer in the tab is skipped, as is anything that stood on it; nothing is made. What the cabinets
 *   held stays in the Moving Box, and the balcony or yard is not put back.
 * - Buying another home of that kind, or a game day passing, drops the snapshot. Not a model home's: each has its own,
 *   by its address (buybackKey), so two sold in one day both come back, whichever is bought first.
 *
 * The snapshot holds no items, only where they stood: the site's ledger (src/LedgerMath.php) counts
 * the rooms' `placed` rows, never this.
 */
import { isEstateCloset } from './estate-closet.js?v=74c92728';
import { GAME_DAY_MS } from './game-day.js?v=fbd5cf0d';
import { homeKindRow } from './home-kinds.js?v=c82a73fb';
import { cleanBogFixtures } from './bog-apartment.js?v=ab03da93';
import { placeFurniture, storedStyles } from './home-decor.js?v=84ce1abb';
import { copyLightSettings } from './home-lights.js?v=894acd18';
import { copyFireSetting } from './home-fireplace.js?v=d9ea6272';

/** How long after a sale a rebuy puts the home back: one game day (four real hours). */
export const HOME_BUYBACK_MS = GAME_DAY_MS;

/** The kinds of home a snapshot is kept for (one each). */
export const HOME_BUYBACK_KINDS = Object.freeze(['apartment', 'treehouse', 'lot', 'model']);

/** At most this many pieces are kept for one room (a room holds far fewer). */
const PIECES_MAX = 400;

const finite = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const cleanKey = (v) => String(v || '').replace(/[^a-z0-9_]/gi, '').slice(0, 64);
/** Block streets are named G… or L… for the same place: compared without the first letter. */
const sameStreet = (a, b) => Boolean(a && b) && String(a).slice(1) === String(b).slice(1);

/** PURE: a piece as the snapshot keeps it (place, facing, depth, host, its own style and settings), or null. */
function keptPiece(row) {
  const classTsid = cleanKey(row?.classTsid);
  const id = Math.floor(finite(row?.id, 0));
  if (!classTsid || !(id > 0) || isEstateCloset(classTsid)) return null; // the closet is the home's own: there again by itself
  const out = {
    id,
    classTsid,
    x: Math.round(finite(row.x, 400)),
    y: Math.round(finite(row.y, 0)),
    facingRight: row.facingRight !== false,
    z: Math.round(finite(row.z, 0)),
    on: Number(row.on) > 0 ? Math.floor(Number(row.on)) : null,
  };
  if (typeof row.plat === 'string' && row.plat) out.plat = cleanKey(row.plat);
  if (typeof row.upgradeId === 'string' && row.upgradeId) out.upgradeId = cleanKey(row.upgradeId);
  // The piece's own settings (js/home-decor.js normalizePlaced checks each again when the room loads):
  // a Snap Frame's snap, a keepsake's lit state, a Storage Display Box's price. What a piece holds (and
  // a Glitchmas Tree's String of Lights) is not kept (it went into the Moving Box).
  if (typeof row.snap === 'string' && row.snap) out.snap = String(row.snap).slice(0, 64);
  if (row.lit === true) out.lit = true;
  copyLightSettings(row, out);
  // #1173: a Fireplace's fire, lit or out.
  copyFireSetting(row, out);
  if (Number(row.price) > 0) out.price = Math.floor(Number(row.price));
  return out;
}

/** PURE: a room's snapshot: its pieces (keptPiece), walls, floor, ceiling, House Radio choice and, #1715, a Fen apartment's built-ins. */
export function buybackRoom(room) {
  if (!room || typeof room !== 'object') return null;
  const pieces = (Array.isArray(room.placed) ? room.placed : []).map(keptPiece).filter(Boolean).slice(0, PIECES_MAX);
  const out = { pieces };
  for (const kind of ['wall', 'floor', 'ceiling']) if (typeof room[kind] === 'string' && room[kind]) out[kind] = cleanKey(room[kind]);
  if (Array.isArray(room.walls)) out.walls = room.walls.slice(0, 64).map(cleanKey);
  if (room.houseRadio && typeof room.houseRadio === 'object') out.houseRadio = JSON.parse(JSON.stringify(room.houseRadio));
  const fixtures = cleanBogFixtures(room.bogFixtures);
  if (fixtures) out.bogFixtures = fixtures;
  return out;
}

/** PURE: a home's settings as kept (plain values only: true/false, short words). */
function cleanSettings(settings) {
  const out = {};
  for (const [k, v] of Object.entries(settings && typeof settings === 'object' ? settings : {})) {
    if (!/^[a-zA-Z]{1,24}$/.test(k)) continue;
    if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = v.slice(0, 64);
  }
  return out;
}

/**
 * PURE: the snapshot a sale keeps: `kind`, the home ({ street, lot }), `at` (ms), the `room`
 * (homes-feature's decor of that home; none for a lot) and its `settings`. Null when it can't be told
 * which home it was.
 */
export function homeBuybackSnapshot({ kind, street, lot, at, room = null, settings = null } = {}) {
  const n = Math.floor(finite(lot, 0));
  if (!HOME_BUYBACK_KINDS.includes(kind) || typeof street !== 'string' || !street || !(n > 0)) return null;
  const out = { street: cleanKey(street), lot: n, at: Math.floor(finite(at, 0)) };
  const kept = room ? buybackRoom(room) : null;
  if (kept) out.room = kept;
  const s = cleanSettings(settings);
  if (Object.keys(s).length) out.settings = s;
  return out;
}

/** PURE: whether a snapshot taken at `at` still holds at `now` (within one game day after it). */
export function buybackFresh(snap, now = Date.now()) {
  const at = Number(snap?.at);
  const t = Number(now);
  return Number.isFinite(at) && Number.isFinite(t) && t >= at && t - at <= HOME_BUYBACK_MS;
}

/** PURE: whether buying `home` ({ street, lot }) at `now` brings snapshot `snap` back. */
export function buybackDue(snap, home, now = Date.now()) {
  return Boolean(snap) && buybackFresh(snap, now) && sameStreet(snap.street, home?.street) && Number(snap.lot) === Number(home?.lot);
}

/** At most this many per-address snapshots of one kind are kept, the newest. */
const SNAPSHOTS_MAX = 8;

/** PURE: where the save's `buyback` keeps a home's snapshot: keyed by kind and address so selling two homes of the same kind in one day keeps both. */
export function buybackKey(kind, home) {
  const street = cleanKey(home?.street).slice(1);
  const lot = Math.floor(finite(home?.lot, 0));
  return street && lot > 0 ? `${kind}:${street}:${lot}` : kind;
}

/** PURE: `all` (the save's `buyback`) with a home's snapshot in it (homeBuybackSnapshot). */
export function buybackPut(all, kind, snap) {
  const key = buybackKey(kind, snap);
  const { [key]: _, ...rest } = all || {};
  const prefix = `${kind}:`;
  const old = Object.keys(rest).filter((k) => k.startsWith(prefix)).sort((a, b) => rest[b].at - rest[a].at).slice(SNAPSHOTS_MAX - 1);
  return { ...Object.fromEntries(Object.entries(rest).filter(([k]) => !old.includes(k))), [key]: snap };
}

/** PURE: a home of `kind` bought ({ street, lot }): { snap, rest }, the snapshot that was waiting for it (address-keyed or legacy bare kind) or null, and `all` without it. */
export function buybackTake(all, kind, home) {
  const src = all || {};
  const key = buybackKey(kind, home);
  if (Object.hasOwn(src, key)) {
    const { [key]: snap = null, ...rest } = src;
    return { snap, rest };
  }
  if (key !== kind && Object.hasOwn(src, kind)) {
    const { [kind]: snap = null, ...rest } = src;
    return { snap, rest };
  }
  return { snap: null, rest: { ...src } };
}

/** PURE: the save's `buyback` read back: sound, fresh snapshots per address (plus legacy bare-kind rows migrated forward). */
export function normalizeBuyback(saved, now = Date.now()) {
  const out = {};
  for (const [key, row] of Object.entries(saved && typeof saved === 'object' ? saved : {})) {
    const kind = key.split(':')[0];
    if (!row || typeof row !== 'object' || !HOME_BUYBACK_KINDS.includes(kind)) continue;
    const canon = buybackKey(kind, row);
    if (key !== canon && key !== kind) continue;
    const snap = homeBuybackSnapshot({ kind, street: row.street, lot: row.lot, at: row.at, settings: row.settings });
    if (!snap || !buybackFresh(snap, now)) continue;
    if (row.room && typeof row.room === 'object') {
      const room = buybackRoom({ ...row.room, placed: row.room.pieces });
      if (room) snap.room = room;
    }
    if (!out[canon] || snap.at >= out[canon].at) out[canon] = snap;
  }
  return out;
}

/** The stored piece to take for a kept one: the same style if one is stored, else a plain one, else any (an index into storedStyles, or null for plain). */
function styleToTake(room, piece) {
  const styles = storedStyles(room, piece.classTsid);
  const plain = (Number(room.storage?.[piece.classTsid]) || 0) - styles.length;
  if (piece.upgradeId) {
    const same = styles.findIndex((s) => s.upgradeId === piece.upgradeId);
    if (same >= 0) return same;
  }
  if (plain > 0) return null;
  return styles.length ? 0 : null;
}

/**
 * Sets a room out again from a snapshot (`kept`: buybackRoom's), taking each piece from the Furniture
 * tab (`room.storage`, the house's: js/home-decor.js placeFurniture, storage only, never the pack). A
 * piece whose class is not in the tab any more is skipped, and so is a piece that stood on a skipped one;
 * nothing is made. Hosts go first, so what stood on a table stands on it again. Mutates `room` (its
 * placed, the shared storage and styles). Returns { placed, skipped } (class lists).
 */
export function restoreBuybackRoom(room, kept) {
  const placed = [];
  const skipped = [];
  if (!room || !Array.isArray(room.placed) || !room.storage) return { placed, skipped };
  const pieces = Array.isArray(kept?.pieces) ? kept.pieces : [];
  const ids = new Set(pieces.map((p) => p.id));
  const newId = new Map();
  const done = new Set();
  // Pieces on nothing (or on a piece not in the snapshot) first, then what stands on them, a level at a time.
  for (let pass = 0; pass < 8 && done.size < pieces.length; pass += 1) {
    for (const p of pieces) {
      if (done.has(p.id)) continue;
      const host = p.on && ids.has(p.on) ? p.on : null;
      if (host && !done.has(host)) continue;
      done.add(p.id);
      if (host && !newId.has(host)) {
        skipped.push(p.classTsid);
        continue;
      }
      if (!(Number(room.storage[p.classTsid]) > 0)) {
        skipped.push(p.classTsid);
        continue;
      }
      const style = styleToTake(room, p);
      const res = placeFurniture(room, {}, p.classTsid, { x: p.x, y: p.y, ...(p.plat ? { plat: p.plat } : {}) }, { from: 'storage', facingRight: p.facingRight, ...(style != null ? { style } : {}) });
      if (!res?.ok || res.from !== 'storage') {
        skipped.push(p.classTsid);
        continue;
      }
      const item = res.item;
      // The same piece in the same room: its own place, depth and host as it was (placeFurniture snapped
      // a fresh spot; a different style has a different size, so that one keeps the snapped spot).
      if ((item.upgradeId || '') === (p.upgradeId || '')) {
        item.x = p.x;
        item.y = p.y;
        if (p.plat) item.plat = p.plat;
        else delete item.plat;
        item.on = host ? newId.get(host) : null;
      }
      item.z = p.z;
      if (p.snap) item.snap = p.snap;
      if (p.lit) item.lit = true;
      copyLightSettings(p, item);
      copyFireSetting(p, item);
      if (p.price) item.price = p.price;
      newId.set(p.id, item.id);
      placed.push(p.classTsid);
    }
  }
  for (const p of pieces) if (!done.has(p.id)) skipped.push(p.classTsid);
  return { placed, skipped };
}

/**
 * PURE: what the player is told when a home comes back (`back`: { placed, skipped } class lists).
 * Plain words, no I or we (it is the game speaking).
 */
export function buybackLine(kind, back = {}) {
  const placed = Array.isArray(back.placed) ? back.placed.length : 0;
  const skipped = Array.isArray(back.skipped) ? back.skipped.length : 0;
  if (kind === 'lot' && !placed && !skipped) return 'Bought back within a game day: its name sign and house are as you left them.';
  const noun = kind === 'lot' ? 'house' : homeKindRow(kind)?.noun || 'home';
  const head = placed ? `Bought back within a game day: your ${noun} is set out as you left it.` : `Bought back within a game day: your ${noun}'s settings are as you left them.`;
  if (!skipped) return head;
  return `${head} ${skipped === 1 ? 'One piece no longer in your Furniture tab was' : `${skipped} pieces no longer in your Furniture tab were`} left out.`;
}

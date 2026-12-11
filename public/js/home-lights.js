/**
 * HOME LIGHT SWITCHES (ours, report #1152, Austin 2026-12-10: ideas I412, I413, I419). Glitch's placed lamps
 * were always lit (js/lamp-lit.js) and Glitch had no night indoors; with homes at night (js/home-night.js) a
 * player asked to dim a lamp, turn it off and light the space under a shelf. All three are the remake's own.
 *
 * - A dimmer and an off switch on each light (I412): a placed piece that gives light (lightFor: lamps, fires,
 *   glows, screens, the Disco Ball; never a window) keeps its level on its row, `light` (0.75 Bright, 0.5
 *   Soft, 0.25 Low, 0 Off). No `light` is Full, so every home saved before stays as it was. At night the
 *   level scales the light's pool and halo before the soft ceiling (home-night.js markHomeLight); Off takes it
 *   off the light map and draws the lamp's unlit frame, by day too.
 * - The whole room at once (I419): every switchable light in the room off, or every one that is off back on
 *   (a dimmed one keeps its level).
 * - Under-shelf lights (I413): a Shelf or a Storage Display Box (any style) may have a strip light under it,
 *   free, `underLight: true` on its row, dimmed with the same `light`. At night a soft warm strip lights the
 *   space under it (home-night.js LIGHT_KINDS.strip); by day a thin fixture shows under the piece.
 *
 * Only the room's owner sets them (homes-feature: Decorate, or the piece's menu in their own room); visitors
 * see the rows as the site keeps them (Neighbours.php homesSlice copies a piece's row whole).
 */

import { lightFor } from './home-night.js?v=eddf8c81';
import { fireplaceLit, isFireplace } from './home-fireplace.js?v=d9ea6272';

/** The dimmer's steps, brightest first. */
export const LIGHT_STEPS = Object.freeze([
  Object.freeze({ id: 'full', level: 1, label: 'Full' }),
  Object.freeze({ id: 'bright', level: 0.75, label: 'Bright' }),
  Object.freeze({ id: 'soft', level: 0.5, label: 'Soft' }),
  Object.freeze({ id: 'low', level: 0.25, label: 'Low' }),
  Object.freeze({ id: 'off', level: 0, label: 'Off' }),
]);

/** The pieces that take an under-shelf light (every style of each). */
export const UNDER_LIGHT_CLASSES = Object.freeze(['furniture_shelf', 'bag_furniture_sdb']);

/**
 * The menu row and its picker are called Brightness (Austin 2026-12-11: it is our verb, not Glitch's, and
 * "Light" read like Light the fire beside it). The row's id (homes-feature LIGHT_VERB 'home_light') and its
 * place in the menu are unchanged.
 */
export const LIGHT_TEXT = Object.freeze({
  verb: 'Brightness',
  verbTip: 'Dim it or turn it off',
  pickerTitle: 'Brightness',
  roomOff: 'Turn all lights in this room off',
  roomOn: 'Turn all lights in this room on',
  addUnder: 'Add an under-shelf light',
  addUnderTip: 'A soft strip of light under it, free',
  removeUnder: 'Remove the under-shelf light',
  removeUnderTip: 'Take the strip light off',
  ownerOnly: 'Only the owner can change the lights.',
});

/** PURE: a saved level as one of the steps (anything else, or nothing, is Full). */
export function cleanLightLevel(v) {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return 1;
  const n = Number(v);
  if (!Number.isFinite(n)) return 1;
  return LIGHT_STEPS.find((s) => s.level === n)?.level ?? 1;
}

/** PURE: a placed piece's light level, 0 (Off) to 1 (Full, also a row with none). */
export function pieceLightLevel(row) {
  return cleanLightLevel(row?.light);
}

/** PURE: the step a level is (Full for anything unknown). */
export function lightStep(level) {
  return LIGHT_STEPS.find((s) => s.level === cleanLightLevel(level)) || LIGHT_STEPS[0];
}

/** PURE: does this class take an under-shelf light? */
export function canUnderLight(classTsid) {
  return UNDER_LIGHT_CLASSES.includes(String(classTsid || ''));
}

/** PURE: does this placed piece have its under-shelf light? */
export function hasUnderLight(row) {
  return Boolean(row) && row.underLight === true && canUnderLight(row.classTsid);
}

/** PURE: a light of its own the dimmer works on (every light but a window), or null. */
export function ownLightOf(row) {
  const L = row ? lightFor(row.classTsid, row.upgradeId || '') : null;
  return L && L.kind !== 'window' ? L : null;
}

/** PURE: has this placed piece a light the switch works on (its own, or its under-shelf light)? */
export function isSwitchable(row) {
  return Boolean(ownLightOf(row)) || hasUnderLight(row);
}

/** Set a piece's level on its row (Full drops the field). Returns whether it changed. */
export function setPieceLight(row, level) {
  if (!row) return false;
  const was = pieceLightLevel(row);
  const next = cleanLightLevel(level);
  if (next >= 1) delete row.light;
  else row.light = next;
  return was !== next;
}

/** PURE (#1173): does this piece give light now? A Fireplace only while its fire is lit. */
export function pieceGivesLight(row) {
  if (pieceLightLevel(row) <= 0) return false;
  return isFireplace(row) ? fireplaceLit(row) : true;
}

/**
 * The room's switch (I419): `on` false turns every switchable light off; `on` true turns every one that is
 * off back to Full (a dimmed one keeps its level). #1173: fireplaces are left alone (Austin 2026-12-10:
 * a fire is lit and put out at its own fireplace, not by the room's switch). Returns how many changed.
 */
export function setRoomLights(rows, on) {
  let n = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!isSwitchable(row) || isFireplace(row)) continue;
    if (on ? pieceLightLevel(row) === 0 && setPieceLight(row, 1) : setPieceLight(row, 0)) n++;
  }
  return n;
}

/** PURE: what the room's switch can do now: { off, on } (any light lit, any light off; fireplaces not counted). */
export function roomLightState(rows) {
  let lit = 0;
  let dark = 0;
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!isSwitchable(row) || isFireplace(row)) continue;
    if (pieceGivesLight(row)) lit++;
    else dark++;
  }
  return { off: lit > 0, on: dark > 0 };
}

/** Add (true) or remove (false) a piece's under-shelf light. Removing it drops its level too. Returns whether it changed. */
export function setUnderLight(row, on) {
  if (!row || !canUnderLight(row.classTsid)) return false;
  if (on) {
    if (row.underLight === true) return false;
    row.underLight = true;
    return true;
  }
  if (row.underLight !== true) return false;
  delete row.underLight;
  delete row.light;
  return true;
}

/** PURE: may this player change the lights here? Only in a room of their own home (homes-feature homeContext). */
export function mayTendLights(ctx) {
  return Boolean(ctx?.inHome && ctx.owned && !ctx.visiting);
}

/** PURE: the picker's rows (context-menu rows: the five steps as a choice, then the room's switch). */
export function lightPickerRows(row, roomRows) {
  const now = pieceLightLevel(row);
  const rows = LIGHT_STEPS.map((s) => ({ id: `light:${s.id}`, label: s.label, current: s.level === now }));
  const room = roomLightState(roomRows);
  if (room.off) rows.push({ id: 'room:off', label: LIGHT_TEXT.roomOff });
  if (room.on) rows.push({ id: 'room:on', label: LIGHT_TEXT.roomOn });
  return rows;
}

/** PURE: a picker row's id as a level (0..1), or null. */
export function pickedLevel(id) {
  const m = /^light:(\w+)$/.exec(String(id || ''));
  return m ? LIGHT_STEPS.find((s) => s.id === m[1])?.level ?? null : null;
}

/** Copy a piece's light settings from one row onto another, cleaned (home-decor normalizePlaced, home-buyback). */
export function copyLightSettings(from, to) {
  if (!from || !to) return to;
  if (from.underLight === true && canUnderLight(to.classTsid ?? from.classTsid)) to.underLight = true;
  // A level only on a piece the switch works on (its own light, or the strip just kept).
  const level = cleanLightLevel(from.light);
  if (level < 1 && isSwitchable({ classTsid: from.classTsid, upgradeId: from.upgradeId, ...to })) to.light = level;
  return to;
}

/**
 * The Light Switch (ours, report #1539: "I often want to turn out all of the lights in a room except one.
 * would it be difficult to group lights for control?"; Austin 2026-12-18 "Build 1 and 2": one, "Only this
 * one" in a light's Brightness picker (js/home-lights.js onlyThisLight); two, this switch). Rules only: no
 * Pixi, no DOM.
 *
 * What Glitch had: a switch only in the apartment's room art (apartment_room.swf, the art here, worked since
 * #1315) and items/switch_simple.js ("Simple Switch", verb press) that fired a location event in quest
 * rooms. No player could own one, and a house's lamps had no switch at all.
 *
 * Ours (inventions light-switch):
 * - A wall piece that comes with every home, like its walls: Decorate's tray always has one ready
 *   (LIGHT_SWITCH_ALWAYS), more come out as you place them, and picked up they go back to storage. Never
 *   bought, sold, traded, mailed or dropped, so it is not in the economy at all.
 * - Wired in Decorate: the switch's Wire lights button, then click the lamps it should work; dotted wires
 *   show what it works. The wires are the lamps' ids on the switch's row (`wires`), so a lamp keeps its own
 *   Brightness and any number of switches may share a lamp. Only lamps in the same room (one floor's
 *   placed list), never a fireplace (its fire is lit at the fireplace, #1173) and never another switch.
 * - Pressed outside Decorate (owner only, as every light: home-lights mayTendLights): any wired light on
 *   turns them all off; all off turns them all on at Full. The lever shows up while any wired light is on.
 */
import { isSwitchable, pieceLightLevel, setPieceLight } from './home-lights.js?v=a3ca4558';
import { isFireplace } from './home-fireplace.js?v=d9ea6272';

export const LIGHT_SWITCH_CLASS = 'furniture_light_switch';
/** A switch can work this many lights (a room seldom holds more lamps). */
export const MAX_WIRES = 24;
/** Decorate's tray always has this many ready, whatever storage holds. */
export const LIGHT_SWITCH_ALWAYS = 1;

/**
 * The art: the apartment's own switch (Austin 2026-12-18: the wall_switch.swf lever "doesn't really match the
 * house. The apartment already has one that works."), seen straight on. The apartment's plate (Tiny Speck's
 * apartment_room.swf, CC0, cut for #1315) leans into that room's side wall, so on a flat wall it looked turned
 * (#1583, #1662); this front plate is made for Groddle in its style (art queue job 36, tools/made-art/cut-dec21-art.py,
 * tools/provenance/made-sprites.json): toggle down while its lights are off, up while any is on. The apartment's
 * own switch keeps Tiny Speck's angled plate.
 */
export const LIGHT_SWITCH_ART = Object.freeze({
  path: 'assets/homes/light-switch/switch_front_off@3x.webp',
  w: 28,
  h: 56,
});
export const LIGHT_SWITCH_ON_PATH = 'assets/homes/light-switch/switch_front_on@3x.webp';
/**
 * #1755 (Osprey, I747; Austin 2026-12-23, Explainer dec-23-morning-calls A): a placed switch's plate, picked in
 * Decorate: the straight front plate above, the apartment's own angled one (it leans, so it can flip), or the Fen
 * apartment's wooden one (js/bog-apartment.js switchPlate shows the same: tools/light-switch-art/build-fen.py). On the
 * row as `plate`, left out for the front plate.
 */
export const LIGHT_SWITCH_PLATES = Object.freeze([
  Object.freeze({ id: 'front', label: 'Straight', off: LIGHT_SWITCH_ART.path, on: LIGHT_SWITCH_ON_PATH, flips: false }),
  Object.freeze({ id: 'apartment', label: 'Apartment', off: 'assets/homes/apartment/apt_switch_off@3x.webp', on: 'assets/homes/apartment/apt_switch_on@3x.webp', flips: true }),
  Object.freeze({ id: 'fen', label: 'Wooden', off: 'assets/homes/light-switch/switch_fen_off@3x.webp', on: 'assets/homes/light-switch/switch_fen_on@3x.webp', flips: false }),
]);
export const LIGHT_SWITCH_ICON = 'assets/sprites/icons/furniture_light_switch.webp';

export const LIGHT_SWITCH_TEXT = Object.freeze({
  name: 'Light Switch',
  desc: 'Wire it to the lamps in a room, then flip it to turn them all on or off at once. Every home comes with as many as you like.',
  wire: 'Wire lights',
  wireTip: 'Click lamps in this room to wire them to this switch, or click a wired lamp to unwire it.',
  wiring: (n) => (n === 1 ? 'Wired to 1 light.' : `Wired to ${n} lights.`) + ' Click lamps to wire or unwire them. Press Esc or click Done to finish.',
  done: 'Done',
  plate: (label) => `Look: ${label}`,
  sidePlate: 'Look: Slanted',
  sideTip: 'A switch on a side wall always wears the slanted plate. Its own look comes back on the flat wall.',
  plateTip: 'Change how this switch looks: straight, the apartment switch, or the wooden one from Fen apartments',
  notALamp: 'Only lamps can be wired to a switch.',
  tooMany: `A switch can work ${MAX_WIRES} lights at most.`,
  press: 'Press',
  turnOn: 'Turn on',
  turnOff: 'Turn off',
  pressTip: (n) => (n === 1 ? 'Works 1 light.' : `Works ${n} lights.`),
  unwired: 'Not wired to any lights yet. Wire it in Decorate.',
  subtitleOn: 'On',
  subtitleOff: 'Off',
});

/** The Light Switch as an item: never traded (it comes with the home). */
export const LIGHT_SWITCH_ITEM = Object.freeze({
  label: LIGHT_SWITCH_TEXT.name,
  desc: LIGHT_SWITCH_TEXT.desc,
  icon: LIGHT_SWITCH_ICON,
  baseCost: 0,
  stackMax: 1,
  sellable: false,
  donatable: false,
  tags: Object.freeze(['no_trade', 'no_auction', 'no_rube', 'no_vendor', 'no_mail', 'no_drop']),
});

/** Furniture catalog row (the shape of homes-catalog.js furniture_walldeco). */
export const LIGHT_SWITCH_DECOR = Object.freeze({
  classTsid: LIGHT_SWITCH_CLASS,
  label: LIGHT_SWITCH_TEXT.name,
  desc: LIGHT_SWITCH_TEXT.desc,
  baseCost: 0,
  placementSet: Object.freeze(['wall']),
  slot: 'wall',
  tabletop: false,
  // #1583 (Austin 2026-12-19, Explainer dec-19-evening-check call 10 A): Flip was on while the plate was the
  // apartment's angled one; the front plate (#1662) faces the room, so there is nothing to turn.
  canFlip: false,
  art: LIGHT_SWITCH_ART,
  noTrade: true,
  storeCost: null,
  source: 'ours (#1539, Austin 2026-12-18): js/home-light-switch.js; art the apartment switch seen straight on (made, art queue job 36, after apartment_room.swf, CC0), icon tools/light-switch-art/build.py',
});

/** PURE: is this a Light Switch's row? */
export function isLightSwitch(row) {
  return Boolean(row) && row.classTsid === LIGHT_SWITCH_CLASS;
}

/**
 * I644 (ours): where a switch may hang on a room's side wall, the narrow slanted wall between the corner and the
 * room's end. `SIDE_WALL_KEEP`: px its middle keeps from the corner and from what ends the wall on the other side
 * (the yard doorway's post, the front door, the end frame): half its 20 px plate and a little over.
 * `SIDE_WALL_SLOPE`: how far the side wall's foot falls for each px out from the corner (measured on the wallpapers).
 * The slanted plate is the apartment's, drawn for a right-hand side wall, so on the left one it is turned round.
 */
export const SIDE_WALL_KEEP = 12;
export const SIDE_WALL_SLOPE = 0.75;

/** PURE (I644): the plate a switch shows: on a side wall the slanted one, else the one picked for it (switchPlateOf). */
export function shownPlateOf(row) {
  return row?.side ? LIGHT_SWITCH_PLATES.find((p) => p.id === 'apartment') : switchPlateOf(row);
}

/** PURE (I644): is a switch drawn facing right (as its art is)? On a side wall, by the wall. */
export function switchFacesRight(row) {
  return row?.side ? row.side === 'right' : row?.facingRight !== false;
}

/**
 * PURE (#1755): a switch row's plate (LIGHT_SWITCH_PLATES); the front plate for anything else. On a side wall it
 * keeps the one picked, for when it is back on the flat wall.
 */
export function switchPlateOf(row) {
  return LIGHT_SWITCH_PLATES.find((p) => p.id === row?.plate) || LIGHT_SWITCH_PLATES[0];
}

/** Put the next plate (or the one named) on a switch. Only the apartment's plate leans, so any other faces as drawn. */
export function setSwitchPlate(sw, id = null) {
  if (!isLightSwitch(sw)) return { ok: false, reason: 'switch' };
  const at = LIGHT_SWITCH_PLATES.indexOf(switchPlateOf(sw));
  const next = id == null ? LIGHT_SWITCH_PLATES[(at + 1) % LIGHT_SWITCH_PLATES.length] : LIGHT_SWITCH_PLATES.find((p) => p.id === id);
  if (!next) return { ok: false, reason: 'plate' };
  if (next === LIGHT_SWITCH_PLATES[0]) delete sw.plate;
  else sw.plate = next.id;
  if (!next.flips) sw.facingRight = true;
  return { ok: true, plate: next.id };
}

/** PURE: can this placed piece be wired to a switch? A light the switch works on, never a fireplace or a switch. */
export function canWire(row) {
  return Boolean(row) && !isLightSwitch(row) && !isFireplace(row) && isSwitchable(row);
}

/** PURE: a wires value cleaned: whole positive ids, each once, at most MAX_WIRES, in the order given. */
export function cleanWires(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const raw of v) {
    const id = Number(raw);
    if (!Number.isSafeInteger(id) || id <= 0 || out.includes(id)) continue;
    out.push(id);
    if (out.length >= MAX_WIRES) break;
  }
  return out;
}

/** Copy a switch's wires and plate from one row onto another, cleaned (home-decor normalizePlaced). */
export function copyWires(from, to) {
  if (!from || !to || !isLightSwitch(to.classTsid ? to : from)) return to;
  const wires = cleanWires(from.wires);
  if (wires.length) to.wires = wires;
  const plate = switchPlateOf(from);
  if (plate !== LIGHT_SWITCH_PLATES[0]) to.plate = plate.id;
  return to;
}

/** PURE: the lights a switch works now: its wired ids that stand in `rows` and can still be wired. */
export function wiredLights(sw, rows) {
  if (!isLightSwitch(sw)) return [];
  const list = Array.isArray(rows) ? rows : [];
  return cleanWires(sw.wires).map((id) => list.find((row) => row?.id === id)).filter(canWire);
}

/**
 * PURE: is the switch on (any wired light lit)? #1572: `builtIn` ({ on }) is the built-in lights of the
 * switch's room it works too (a Bog apartment pod's stock lanterns, homes-feature switchBuiltIn), null for none.
 */
export function switchIsOn(sw, rows, builtIn = null) {
  return builtIn?.on === true || wiredLights(sw, rows).some((row) => pieceLightLevel(row) > 0);
}

/** PURE (#1572): how many lights the switch works: its wired lights, and its room's built-in lights as one. */
export function switchWorks(sw, rows, builtIn = null) {
  return wiredLights(sw, rows).length + (builtIn ? 1 : 0);
}

/**
 * Wire (or, when wired, unwire) a light to a switch. Drops wires to pieces no longer in the room as it goes.
 * Returns { ok, wired, count } or { ok: false, reason, msg }.
 */
export function toggleWire(sw, light, rows) {
  if (!isLightSwitch(sw)) return { ok: false, reason: 'switch' };
  if (!canWire(light)) return { ok: false, reason: 'lamp', msg: LIGHT_SWITCH_TEXT.notALamp };
  const live = wiredLights(sw, rows).map((row) => row.id);
  const at = live.indexOf(light.id);
  if (at >= 0) live.splice(at, 1);
  else if (live.length >= MAX_WIRES) return { ok: false, reason: 'full', msg: LIGHT_SWITCH_TEXT.tooMany };
  else live.push(light.id);
  if (live.length) sw.wires = live;
  else delete sw.wires;
  return { ok: true, wired: at < 0, count: live.length };
}

/**
 * Flip the switch: any wired light on turns every one off; all off turns every one on at Full.
 * #1572: `builtIn` ({ on }) counts the room's built-in lights too; the caller sets them to `builtIn` in the
 * answer (true on, false off; left out when there are none), as only it knows where they are kept.
 * Returns { ok, on, changed, builtIn? } or { ok: false, reason: 'unwired' }.
 */
export function flipSwitch(sw, rows, builtIn = null) {
  const lights = wiredLights(sw, rows);
  if (!lights.length && !builtIn) return { ok: false, reason: 'unwired', msg: LIGHT_SWITCH_TEXT.unwired };
  const on = !switchIsOn(sw, rows, builtIn);
  let changed = 0;
  for (const row of lights) if (setPieceLight(row, on ? 1 : 0)) changed++;
  if (builtIn && builtIn.on !== on) changed++;
  return builtIn ? { ok: true, on, changed, builtIn: on } : { ok: true, on, changed };
}

/** PURE: how many switches the tray offers: storage, but never fewer than LIGHT_SWITCH_ALWAYS. */
export function switchesReady(stored) {
  return Math.max(LIGHT_SWITCH_ALWAYS, Math.floor(Number(stored) || 0));
}

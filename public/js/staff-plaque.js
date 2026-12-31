/**
 * The Staff plaque (Austin 2026-12-04: "an administrator feature where I can put a label on the front of my
 * house that says 'Staff'"; ours, inventions staff-house-plaque). An administrator's house says Staff on the
 * blank plaque beside its door, for everyone who sees it online; solo nothing does.
 *
 * - Who: the site alone decides (groddle-afternoon-site src/StaffPlaque.php: the team, as everywhere else;
 *   on by default, turned off or on in the console's Players menu). Its answers mark the owner: a Quarter
 *   block's fronts and a home visit carry `owner.staff` true (a hidden name keeps it: it names nobody), and
 *   groddle/v1/me `staffPlaque` true for the owner's own home street (online-boot.js bootDataFrom). The game
 *   draws what it is told and never decides it.
 * - Where: every Quarter house deco (Tiny Speck's pol_ext_meadow and pol_ext_alakol, CC0) has a `plate`
 *   beside its door, the oval enamel plaque, the wooden board or the metal plate, blank in the remake. Glitch
 *   numbered a house there: the deco's own showNumber laid the number's digits in a row on the plate
 *   (DoorView.as 233-235; the deco's MainTimeline showNumber and frame1's digit_y, digit_padd,
 *   plate_padd_l, plate_padd_r). The word goes in that row's room (js/house-plaque-art.js,
 *   tools/deco-pipeline/house-plaques.py), in the digits' own ink, on a lot that shows its own house (its
 *   owner's picked house style) and on the home street that shows it. A house with no plaque says it where its name is
 *   shown: the Quarter lot's name mailbox (a chassis house on the lot) and the apartment door's name plaque.
 *   The home street's house (a chassis, Glitch's ten styles) has no plaque of its own: the remake gives every
 *   one a small plaque by its door (Austin 2026-12-04; ours, homePlaqueAt), Tiny Speck's oval enamel plate
 *   from the meadow house (HOME_PLAQUE, tools/deco-pipeline/house-plaques.py), blank, or Staff for an
 *   administrator, on the home street and on a Quarter lot showing the owner's house.
 * - Small houses' wooden boards (door_asset_house_small_*): the digits' dark brown hardly reads on the brown
 *   wood at the word's size, so the word there is light with a dark edge (ours).
 * - The number (Austin 2026-12-28): any other house on a block has its lot's number there (`number`), as Glitch's did.
 *   A house with no plaque of its own shows none (#1020, Austin 2026-12-05: "Staff houses only").
 * - The look: the world font (Nunito bold, js/world-text.js, the same in Modern and Classic), its capitals as
 *   tall as the digits were, with a light edge under it as the digits' raised highlight, shrunk to fit.
 */
import { HOME_PLAQUE, HOUSE_PLAQUES } from './house-plaque-art.js?v=7610fb65';
import { houseBounds } from './home-house.js?v=2bd26d01';
import { WORLD_FONT_FAMILY } from './world-text.js?v=965e337a';
import { testerLabTier } from './tester-lab.js?v=a0fdd613';

/** The word, and what the plaque draws it with. */
export const STAFF_PLAQUE = Object.freeze({
  word: 'Staff',
  /** Nunito's capital height is about 0.705 of its size: the word's capitals as tall as the digits' row. */
  capHeight: 0.705,
  /** The share of the row's width the word may take (clear of the plaque's screws at its ends). */
  room: 0.8,
  /** A number's share: its wide figures stay clear of the oval plaque's screws. */
  numberRoom: 0.7,
  /** The raised edge: a light copy under the ink, as the digits' white highlight. */
  edge: 0xfff6dc,
  edgeAlpha: 0.55,
  /** Text drawn this much sharper than the world, so it stays crisp zoomed in. */
  resolution: 3,
  /** On a wooden board: a light word over a dark edge. */
  light: 0xfbeed2,
  lightEdge: 0x2a1406,
  lightEdgeAlpha: 0.8,
  /** The home plaque: its size on a chassis house (of the meadow house's plate), its gap from the door. */
  homeScale: 0.85,
  homeGap: 10,
});

/** Tier 5 Testers' Lab ("Architect of Ur") toggleable warm gold/brass house plaque (never clobbers Staff). */
export const ARCHITECT_PLAQUE = Object.freeze({
  word: 'Architect of Ur',
  fill: 0xf4cf6b,
  edge: 0x3b2606,
  edgeAlpha: 0.85,
  darkFill: 0x6b4700,
  darkEdge: 0xfff0c2,
  darkEdgeAlpha: 0.72,
  plateTint: 0xffe4a1,
});

/** House decos whose plaque is a wooden board: the word drawn light (ours). */
const LIGHT_WORD = /^door_asset_house_small_/;

/** PURE: whether a site row's owner's houses say Staff (the site's word, `owner.staff`). */
export function ownerIsStaff(row) {
  return row?.owner?.staff === true;
}

/**
 * PURE: whether your own houses say Staff: online only (a solo game, a preview, never), and only when the site
 * said so (groddle/v1/me `staffPlaque`, carried in the boot data by js/online-boot.js bootDataFrom).
 */
export function ownStaffPlaque(engine, boot = globalThis.GRODDLE_MP_BOOT) {
  return engine?.mode === 'multiplayer' && boot?.staffPlaque === true;
}

/**
 * PURE: whether your own house shows the Tier 5 "Architect of Ur" plaque (never clobbers Staff Plaque).
 * Online: boot.architectPlaque === true (or toggled via POST /groddle/v1/tester-lab/plaque).
 * Solo QA: ?qa=testerlab (tier >= 5) with testerLabState.architectPlaque === true.
 */
export function ownArchitectPlaque(engine, boot = globalThis.GRODDLE_MP_BOOT) {
  if (ownStaffPlaque(engine, boot)) return false;
  if (engine?.mode === 'multiplayer') return boot?.architectPlaque === true;
  return engine?.testerLabState?.architectPlaque === true && testerLabTier(engine, boot) >= 5;
}

/** PURE: a colour '#rrggbb' as a number. */
function hex(c) {
  const n = Number.parseInt(String(c || '').replace('#', ''), 16);
  return Number.isFinite(n) ? n : 0x2c2520;
}

/**
 * PURE: where the word goes on house deco `sprite` drawn `w` x `h` with its foot (bottom middle) at 0, 0,
 * mirrored when `mirrored` (a house turned round: the plaque moves, the word still reads): { x, y } the row's
 * middle, `w`/`h` its room, `fontSize`, `ink` (a number), or null for a deco with no plaque.
 */
export function staffPlaqueAt(sprite, w, h, mirrored = false) {
  const p = HOUSE_PLAQUES[sprite];
  const W = Number(w) || 0;
  const H = Number(h) || 0;
  if (!p || W <= 0 || H <= 0) return null;
  const [fx, fy, fw, fh] = p.frac;
  const cx = (fx + fw / 2 - 0.5) * W;
  const r = (v) => Math.round(v * 10) / 10;
  const rowH = fh * H;
  return {
    x: r(mirrored ? -cx : cx),
    y: r(-(1 - (fy + fh / 2)) * H),
    w: r(fw * W),
    h: r(rowH),
    fontSize: r((rowH * 0.9) / STAFF_PLAQUE.capHeight),
    ink: hex(p.ink),
    light: LIGHT_WORD.test(sprite),
  };
}

/**
 * PURE: where a chassis house's plaque goes (ours), from its composition `ops` (home-house.js composeHouse,
 * foot-relative): beside the door, half way up it, on the side with more of the house, `homeGap` clear of it;
 * above the door when neither side has room. { x, y (the plate's middle), w, h, word } with `word` the
 * row as staffPlaqueAt gives it, or null for a house with no door piece.
 */
export function homePlaqueAt(ops) {
  const doors = (ops || []).filter((op) => op.part === 'door');
  if (!doors.length || !HOME_PLAQUE) return null;
  const house = houseBounds(ops);
  const d = houseBounds(doors);
  const w = HOME_PLAQUE.w * STAFF_PLAQUE.homeScale;
  const h = HOME_PLAQUE.h * STAFF_PLAQUE.homeScale;
  const gap = STAFF_PLAQUE.homeGap;
  const room = { r: house.r - d.r, l: d.l - house.l };
  const side = room.r >= room.l ? 1 : -1;
  const r = (v) => Math.round(v * 10) / 10;
  let x;
  let y;
  if (Math.max(room.r, room.l) >= w + gap * 2) {
    x = side > 0 ? d.r + gap + w / 2 : d.l - gap - w / 2;
    y = d.t + (d.b - d.t) * 0.42;
  } else {
    x = (d.l + d.r) / 2;
    y = d.t - gap - h / 2;
  }
  const [fx, fy, fw, fh] = HOME_PLAQUE.frac;
  const rowH = fh * h;
  const word = {
    x: r(x - w / 2 + (fx + fw / 2) * w),
    y: r(y - h / 2 + (fy + fh / 2) * h),
    w: r(fw * w),
    h: r(rowH),
    fontSize: r((rowH * 0.9) / STAFF_PLAQUE.capHeight),
    ink: hex(HOME_PLAQUE.ink),
    light: false,
  };
  return { x: r(x), y: r(y), w: r(w), h: r(h), word };
}

/**
 * The home plaque (Pixi): the plate sprite at `at` (homePlaqueAt) from `texture` (the caller's loader for
 * HOME_PLAQUE.url), and Staff on it when `staff`. `homePlaque` marks it; `.staff` is the word's view or null.
 */
export function homePlaqueView(PIXI, at, { staff = false, architect = false, texture = null } = {}) {
  const box = new PIXI.Container();
  box.homePlaque = true;
  box.eventMode = 'none';
  const plate = new PIXI.Sprite(texture);
  plate.anchor?.set?.(0.5, 0.5);
  plate.x = at.x;
  plate.y = at.y;
  plate.width = at.w;
  plate.height = at.h;
  if (!staff && architect) plate.tint = ARCHITECT_PLAQUE.plateTint;
  box.addChild(plate);
  box.plate = plate;
  box.staff = staff ? staffPlaqueView(PIXI, at.word) : null;
  box.architect = !staff && architect ? staffPlaqueView(PIXI, at.word, { architect: true }) : null;
  if (box.staff) box.addChild(box.staff);
  else if (box.architect) box.addChild(box.architect);
  return box;
}

/** The plate's file (the caller loads it). */
export const HOME_PLAQUE_URL = HOME_PLAQUE?.url || '';

/** PURE: the house decos that have a plaque (every Quarter house). */
export function hasStaffPlaque(sprite) {
  return Object.prototype.hasOwnProperty.call(HOUSE_PLAQUES, sprite);
}

/**
 * The word on a plaque (Pixi): a container at `at` (staffPlaqueAt, foot-relative: the caller adds the foot)
 * with the light edge and the ink, shrunk to its room. `staffPlaque` and `words` mark it for QA and tests.
 * `number`: the lot's number instead (DoorView.as 233-235 showNumber), marked `numberPlaque`.
 */
export function staffPlaqueView(PIXI, at, { architect = false, number = 0 } = {}) {
  const box = new PIXI.Container();
  const isArch = architect === true;
  const word = isArch ? ARCHITECT_PLAQUE.word : number ? String(number) : STAFF_PLAQUE.word;
  if (isArch) box.architectPlaque = true;
  else if (number) box.numberPlaque = true;
  else box.staffPlaque = true;
  box.words = word;
  box.eventMode = 'none';
  const text = (fill) => {
    const t = new PIXI.Text({ text: word, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: at.fontSize, fontWeight: '800', fill } });
    t.resolution = STAFF_PLAQUE.resolution;
    t.anchor?.set?.(0.5, 0.5);
    t.eventMode = 'none';
    return t;
  };
  const edgeColor = isArch
    ? (at.light ? ARCHITECT_PLAQUE.edge : ARCHITECT_PLAQUE.darkEdge)
    : (at.light ? STAFF_PLAQUE.lightEdge : STAFF_PLAQUE.edge);
  const edgeAlpha = isArch
    ? (at.light ? ARCHITECT_PLAQUE.edgeAlpha : ARCHITECT_PLAQUE.darkEdgeAlpha)
    : (at.light ? STAFF_PLAQUE.lightEdgeAlpha : STAFF_PLAQUE.edgeAlpha);
  const inkColor = isArch
    ? (at.light ? ARCHITECT_PLAQUE.fill : ARCHITECT_PLAQUE.darkFill)
    : (at.light ? STAFF_PLAQUE.light : at.ink);
  const edge = text(edgeColor);
  edge.alpha = edgeAlpha;
  const ink = text(inkColor);
  const room = at.w * (isArch ? 0.9 : number ? STAFF_PLAQUE.numberRoom : STAFF_PLAQUE.room);
  const tw = Number(ink.width) || 0;
  const k = tw > room && tw > 0 ? room / tw : 1;
  for (const t of [edge, ink]) t.scale?.set?.(k);
  edge.y = Math.max(0.5, at.h * 0.06);
  box.addChild(edge, ink);
  box.x = at.x;
  box.y = at.y;
  box.fitScale = k;
  return box;
}

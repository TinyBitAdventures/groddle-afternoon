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
 *   tools/deco-pipeline/house-plaques.py), in the digits' own ink, on a lot that shows its own house (the
 *   plain look) and on the home street that shows it. A house with no plaque says it where its name is
 *   shown: the Quarter lot's name mailbox (a chassis house on the lot) and the apartment door's name plaque.
 *   A chassis house on its own home street has neither, and says nothing.
 * - The look: the world font (Nunito bold, js/world-text.js, the same in Modern and Classic), its capitals as
 *   tall as the digits were, with a light edge under it as the digits' raised highlight, shrunk to fit.
 */
import { HOUSE_PLAQUES } from './house-plaque-art.js?v=db15e0a4';
import { WORLD_FONT_FAMILY } from './world-text.js?v=6b49f88c';

/** The word, and what the plaque draws it with. */
export const STAFF_PLAQUE = Object.freeze({
  word: 'Staff',
  /** Nunito's capital height is about 0.705 of its size: the word's capitals as tall as the digits' row. */
  capHeight: 0.705,
  /** The share of the row's width the word may take (clear of the plaque's screws at its ends). */
  room: 0.8,
  /** The raised edge: a light copy under the ink, as the digits' white highlight. */
  edge: 0xfff6dc,
  edgeAlpha: 0.55,
  /** Text drawn this much sharper than the world, so it stays crisp zoomed in. */
  resolution: 3,
});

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
  };
}

/** PURE: the house decos that have a plaque (every Quarter house). */
export function hasStaffPlaque(sprite) {
  return Object.prototype.hasOwnProperty.call(HOUSE_PLAQUES, sprite);
}

/**
 * The word on a plaque (Pixi): a container at `at` (staffPlaqueAt, foot-relative: the caller adds the foot)
 * with the light edge and the ink, shrunk to its room. `staffPlaque` and `words` mark it for QA and tests.
 */
export function staffPlaqueView(PIXI, at) {
  const box = new PIXI.Container();
  box.staffPlaque = true;
  box.words = STAFF_PLAQUE.word;
  box.eventMode = 'none';
  const text = (fill) => {
    const t = new PIXI.Text({ text: STAFF_PLAQUE.word, style: { fontFamily: WORLD_FONT_FAMILY, fontSize: at.fontSize, fontWeight: '800', fill } });
    t.resolution = STAFF_PLAQUE.resolution;
    t.anchor?.set?.(0.5, 0.5);
    t.eventMode = 'none';
    return t;
  };
  const edge = text(STAFF_PLAQUE.edge);
  edge.alpha = STAFF_PLAQUE.edgeAlpha;
  const ink = text(at.ink);
  const room = at.w * STAFF_PLAQUE.room;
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

/**
 * LIGHT AND PUT OUT A FIREPLACE (ours, report #1173, Austin 2026-12-10: "Maybe we can add an on/off to the
 * fireplaces so they feel like turning a light on/off? That would remove the need for placing the fire
 * manually into the fireplace.")
 *
 * Glitch's twelve Fireplace styles never drew a fire (items/furniture_fireplace.js has no state for one):
 * players set the Tabletop Decoration "Fire" (furniture_tabledeco 708) in the hearth by hand. Here the
 * room's owner lights a placed Fireplace (Light the fire) and puts it out (Put out the fire); the placed
 * row keeps `lit` (true or false), saved with the house, and a visitor sees it as the site keeps the row
 * (Neighbours.php homesSlice copies a piece's row whole). A row with no `lit` (every Fireplace placed
 * before) is FIREPLACE_LIT_DEFAULT.
 *
 * A lit Fireplace draws a fire in its hearth (js/fireplace-view.js): Tiny Speck's own lit fire where they
 * drew one and never shipped it (the plain Fireplace and the Solid Stone Fireplace, js/fireplace-fire-data.js,
 * tools/fireplace-fire), else the animated Tabletop Fire (708) set in the style's firebox (FIRE_SPOTS), with
 * the art in front of the firebox drawn again over it where the style has a front. At night its glow
 * (js/home-night.js, the fire kind) shows only while it is lit; out, it gives no light. Its dimmer
 * (js/home-lights.js) still sets how bright a lit fire's glow is.
 *
 * Pure: no Pixi, no DOM.
 */

export const FIREPLACE_CLASS = 'furniture_fireplace';

/** #1173: whether a Fireplace with no `lit` on its row (every one placed before, and a new one) is lit. Austin 2026-12-10: they start lit. */
export const FIREPLACE_LIT_DEFAULT = true;

export const FIREPLACE_TEXT = Object.freeze({
  light: 'Light the fire',
  lightTip: 'Light a fire in the hearth',
  putOut: 'Put out the fire',
  putOutTip: 'Let the fire go out',
  litLine: 'The fire crackles into life.',
  outLine: 'The fire goes out.',
  subtitleLit: 'The fire is lit',
  subtitleOut: 'The fire is out',
  ownerOnly: 'Only the owner can light the fire.',
});

/** PURE: is this placed piece a Fireplace (any style)? */
export function isFireplace(row) {
  return Boolean(row) && row.classTsid === FIREPLACE_CLASS;
}

/** PURE: is this Fireplace's fire lit? Its row's `lit`, else FIREPLACE_LIT_DEFAULT; never for anything else. */
export function fireplaceLit(row, fallback = FIREPLACE_LIT_DEFAULT) {
  if (!isFireplace(row)) return false;
  return typeof row.lit === 'boolean' ? row.lit : Boolean(fallback);
}

/**
 * Light (true) or put out (false) a Fireplace's fire: the row keeps `lit` either way, so a change of
 * FIREPLACE_LIT_DEFAULT never relights or puts out one its owner chose. Returns whether it changed.
 */
export function setFireplaceLit(row, on) {
  if (!isFireplace(row)) return false;
  const was = fireplaceLit(row);
  row.lit = Boolean(on);
  return was !== row.lit;
}

/** PURE: the light a piece gives at its dimmer `level` (js/home-night.js markHomeLight): a Fireplace's only while lit, 0 out. */
export function fireplaceGlowLevel(row, level = 1) {
  return isFireplace(row) && !fireplaceLit(row) ? 0 : level;
}

/** PURE: may this player light the fires here? Only in a room of their own home (homes-feature homeContext). */
export function mayTendFire(ctx) {
  return Boolean(ctx?.inHome && ctx.owned && !ctx.visiting);
}

/** PURE: the fire's verb for this Fireplace now: { id, label, tip, on } (on: what picking it sets), or null. */
export function fireVerb(row) {
  if (!isFireplace(row)) return null;
  return fireplaceLit(row)
    ? { id: 'putout', label: FIREPLACE_TEXT.putOut, tip: FIREPLACE_TEXT.putOutTip, on: false }
    : { id: 'light', label: FIREPLACE_TEXT.light, tip: FIREPLACE_TEXT.lightTip, on: true };
}

/** Copy a Fireplace's `lit` from one row onto another, cleaned (home-decor normalizePlaced, home-buyback). */
export function copyFireSetting(from, to) {
  if (!from || !to) return to;
  const cls = to.classTsid ?? from.classTsid;
  if (cls === FIREPLACE_CLASS && typeof from.lit === 'boolean') to.lit = from.lit;
  return to;
}

/**
 * Where the Tabletop Fire (708) sits in a style with no lit fire of Tiny Speck's, measured by eye on each
 * style's @3x art (the art's 1x px from its top-left, facing right): cx the fire's middle, base the line
 * its foot stands on, w its width (708 is 51 x 52; it keeps its shape). alpha: seen through glass (the
 * Rustic Fireplace's iron door, the Wood Burning Stove's window, the Foresty Fireplace's pod). front:
 * [x, y, w, h] of the art drawn again over the fire, the part in front of the firebox (a hearth lip, the
 * pan's rim, the jaw, the front stones). Keyed by upgrade id; the plain Fireplace ('') and the Solid
 * Stone Fireplace (413) draw Tiny Speck's own (FIREPLACE_FIRE).
 */
export const FIRE_SPOTS = Object.freeze({
  269: Object.freeze({ cx: 105, base: 298, w: 36, alpha: 0.82 }),
  395: Object.freeze({ cx: 117, base: 274, w: 50, front: Object.freeze([66, 272, 104, 12]) }),
  713: Object.freeze({ cx: 71, base: 201, w: 44, alpha: 0.85 }),
  714: Object.freeze({ cx: 63, base: 296, w: 44, front: Object.freeze([18, 292, 92, 10]) }),
  715: Object.freeze({ cx: 65, base: 99, w: 42, front: Object.freeze([20, 98, 90, 10]) }),
  716: Object.freeze({ cx: 80, base: 146, w: 46, front: Object.freeze([36, 145, 88, 10]) }),
  717: Object.freeze({ cx: 111, base: 102, w: 54, front: Object.freeze([26, 101, 172, 10]) }),
  719: Object.freeze({ cx: 71, base: 152, w: 44, front: Object.freeze([26, 150, 92, 14]) }),
  720: Object.freeze({ cx: 83, base: 101, w: 50, front: Object.freeze([36, 97, 96, 16]) }),
  721: Object.freeze({ cx: 75, base: 124, w: 38, alpha: 0.7 }),
});

/** The Tabletop Fire (furniture_tabledeco 708): its art and the loop furniture-anim plays for it. */
export const TABLE_FIRE = Object.freeze({ classTsid: 'furniture_tabledeco', upgradeId: '708', path: 'assets/sprites/furniture/upgrades/furniture_tabledeco/708@3x.webp', w: 51, h: 52 });

/** PURE: the 708 fire's place in a style: { x, y, scale, alpha, front } in the art's 1x px (x its middle, y its foot), or null. */
export function fireSpot(upgradeId = '') {
  const s = FIRE_SPOTS[upgradeId || ''];
  if (!s) return null;
  return { x: s.cx, y: s.base, scale: s.w / TABLE_FIRE.w, alpha: s.alpha ?? 1, front: s.front || null };
}

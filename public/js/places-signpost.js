/**
 * Signpost to your places (I947, Austin 2026-12-30, ours; a Testers' Lab opt-in, off unless a tester turns it on):
 * a small signpost outside the front door of every place a player has (house, apartment, treehouse, estate), with a plank
 * to each of the others. "Can we do a scaled down signpost (smaller then the regular) but put it in as a solo
 * feature for Lab Testers"; "all player owned places get the same interlinking signpost but only for lab testers
 * to enable and visible to them".
 *
 * Only the tester's own screen draws it, outside their places and on a friend's home street. What a friend keeps hidden never
 * reaches it: the site leaves those places out (groddle-afternoon-site src/Quarter.php placesFor).
 *
 * Pure rules and words. No DOM. features/places-signpost-feature.js draws it.
 */
import { doorGnomeSpot, frontDoorsOf } from './door-gnome.js?v=0';
import { testerLabAllowed } from './tester-lab.js?v=afd2a3bd';
import { ABODE_TEXT } from './ui/abode-slots.js?v=6583e136';

export const PLACES_SIGNPOST_ID = 'places-signpost';

/** A street's signpost is drawn at 0.8 (js/street-render.js SIGNPOST.scale). */
export const PLACES_SIGN_SCALE = 0.56;
/** The most planks one post holds. */
export const PLACES_SIGN_MAX = 6;
/** The longest name a plank shows whole. */
export const PLANK_WORDS_MAX = 18;

export const PLACES_SIGN_TEXT = Object.freeze({
  mine: 'Your places',
  theirs: (name) => `${name}'s places`,
  house: 'House',
  houseTip: 'Home street',
  go: (words) => `Go to ${words}`,
  off: 'That place cannot be reached right now.',
  enabledToast: 'Signpost to your places enabled! Look outside the front door of any place you own.',
  disabledToast: 'Signpost to your places disabled.',
});

/**
 * #2261 (Austin 2026-12-31: "I think these should all be moved to exterior"): a house's post stands on its home
 * street, by the front door's class: whose, and how far from the door's middle (world px) the post goes.
 */
export const PLACE_DOORS = Object.freeze({
  home_door: Object.freeze({ kind: 'house', mine: true, dx: 190 }),
  mp_home_door: Object.freeze({ kind: 'house', mine: false, dx: 190 }),
});

/** From the middle of any other front door to its post, and how near a Garden Gnome may stand to it. */
export const OUTSIDE_DX = 130;
const GNOME_CLEAR = 60;

const sameStreet = (a, b) => Boolean(a && b) && String(a).slice(1) === String(b).slice(1);

/**
 * PURE: the front door of yours on this street nearest x, and where its post stands: { kind, lot, x, y }, or null.
 * `places`: your homes (quarter-feature placesMine). An apartment's in its hallway, a treehouse's on its porch, an
 * estate's and a Quarter lot's on its street; on ground clear of every other door, ladder and sign (js/door-gnome.js
 * doorGnomeSpot), on the side of the door no Garden Gnome of yours has (`gnomes`: their x).
 */
export function outsideDoor(street, places, x = 0, gnomes = []) {
  const held = (Array.isArray(places) ? places : []).filter((p) => sameStreet(p.street, street?.tsid));
  if (!held.length) return null;
  const doors = frontDoorsOf(street);
  const near = doors.filter((d) => held.some((p) => p.lot === d.lot)).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  for (const d of near) {
    const spots = [1, -1].map((side) => doorGnomeSpot(street, d.lot, d.x + side * OUTSIDE_DX, doors)).filter(Boolean);
    const spot = spots.find((s) => gnomes.every((g) => Math.abs(g - s.x) >= GNOME_CLEAR)) || spots[0];
    if (spot) return { kind: held.find((p) => p.lot === d.lot).kind, lot: d.lot, ...spot };
  }
  return null;
}

let on = false;

export const placesSignChoice = () => ({ on });
export function setPlacesSignChoice(next) {
  on = next === true;
  return placesSignChoice();
}

/** Whether this player may turn it on, and has (or solo QA: ?placesign=1). */
export function placesSignEnabled(engine) {
  if (!engine) return false;
  if (engine.mode !== 'multiplayer' && String(engine.param?.('placesign') || '') === '1') return true;
  return on && testerLabAllowed(engine);
}

const short = (s) => (s.length > PLANK_WORDS_MAX ? `${s.slice(0, PLANK_WORDS_MAX - 1).trimEnd()}…` : s);

/**
 * The planks, the house first. `places` are the player's homes ({ kind, room, street, lot, label, name, here,
 * tower, sprite }), `house` whether the house is one of them, `at` the kind of place the post stands at. The place
 * you are in has no plank. A plank says the name its owner gave the place, else its kind, numbered when there are
 * several of the kind (by address, as Your places lists them).
 */
export function placePlanks(places = [], { house = true, at = 'house' } = {}) {
  const planks = [];
  if (house && at !== 'house') planks.push({ id: 'house', kind: 'house', words: PLACES_SIGN_TEXT.house, tip: PLACES_SIGN_TEXT.houseTip, row: null });
  for (const kind of ['apartment', 'treehouse', 'model', 'lot']) {
    const mine = places.filter((p) => p.kind === kind).sort((a, b) => String(a.label).localeCompare(String(b.label), 'en', { numeric: true }));
    mine.forEach((p, i) => {
      if (p.here) return;
      const said = ABODE_TEXT.kind[kind];
      planks.push({ id: `${kind}:${p.street}:${p.lot}`, kind, words: short(p.name || (mine.length > 1 ? `${said} ${i + 1}` : said)), tip: String(p.label || said), row: p });
    });
  }
  return planks.slice(0, PLACES_SIGN_MAX);
}

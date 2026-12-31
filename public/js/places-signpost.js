/**
 * Signpost to your places (I947, Austin 2026-12-30, ours; a Testers' Lab opt-in, off unless a tester turns it on):
 * a small signpost beside the door of every place a player has (house, apartment, treehouse, estate), with a plank
 * to each of the others. "Can we do a scaled down signpost (smaller then the regular) but put it in as a solo
 * feature for Lab Testers"; "all player owned places get the same interlinking signpost but only for lab testers
 * to enable and visible to them".
 *
 * Only the tester's own screen draws it, at their places and at a friend's. What a friend keeps hidden never
 * reaches it: the site leaves those places out (groddle-afternoon-site src/Quarter.php placesFor).
 *
 * Pure rules and words. No DOM. features/places-signpost-feature.js draws it.
 */
import { testerLabAllowed } from './tester-lab.js?v=4f1e4046';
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
  enabledToast: 'Signpost to your places enabled! Look beside the door of any place you own.',
  disabledToast: 'Signpost to your places disabled.',
});

/**
 * The door the post stands beside, by its class: which kind of place it is, whose, and how far from the door's
 * middle (world px) the post goes, clear of the door's own art.
 */
export const PLACE_DOORS = Object.freeze({
  home_door: Object.freeze({ kind: 'house', mine: true, dx: 190 }),
  mp_home_door: Object.freeze({ kind: 'house', mine: false, dx: 190 }),
  apartment_door: Object.freeze({ kind: 'apartment', mine: true, dx: -160 }),
  mp_home_apartment_door: Object.freeze({ kind: 'apartment', mine: false, dx: -160 }),
  treehouse_room_door: Object.freeze({ kind: 'treehouse', mine: true, dx: -125 }),
  mp_home_treehouse_door: Object.freeze({ kind: 'treehouse', mine: false, dx: -125 }),
  model_home_door: Object.freeze({ kind: 'model', mine: true, dx: -200 }),
  mp_home_model_door: Object.freeze({ kind: 'model', mine: false, dx: -200 }),
  lot_home_door: Object.freeze({ kind: 'lot', mine: true, dx: -130 }),
  mp_home_lot_door: Object.freeze({ kind: 'lot', mine: false, dx: -130 }),
});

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

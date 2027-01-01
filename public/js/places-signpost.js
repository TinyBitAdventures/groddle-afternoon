/**
 * Signpost to your places (I947, Austin 2026-12-30, ours; a Testers' Lab opt-in, off unless a tester turns it on):
 * a small sign outside the front door of every place a player has (house, apartment, treehouse, estate): two planks
 * on a stake with an outline of each of their homes, as the family stickers on a car (#2261, Austin 2026-12-31: "go with
 * the 3. two planks on a stake"). A click opens the map of them all (js/ui/places-map.js). It began as a signpost with
 * a plank to each place. On the street of a house it is small; under a treehouse's name plank the outlines hang on a
 * board of their own, and over an apartment's door there are only the outlines (Austin 2026-12-31: "keep it compact").
 *
 * Only the tester's own screen draws it, outside their places and on a friend's home street. What a friend keeps hidden never
 * reaches it: the site leaves those places out (groddle-afternoon-site src/Quarter.php placesFor).
 *
 * Pure rules and words. No DOM. features/places-signpost-feature.js draws it.
 */
import { doorGnomeSpot, frontDoorsOf } from './door-gnome.js?v=84749cec';
import { SIGN_BOARDS } from './places-marks.js?v=0626b16c';
import { testerLabAllowed } from './tester-lab.js?v=14b7c975';
import { ABODE_TEXT } from './ui/abode-slots.js?v=6583e136';

export const PLACES_SIGNPOST_ID = 'places-signpost';

/** The most homes the sign shows; its map shows them all. */
export const PLACES_SIGN_MAX = SIGN_BOARDS[SIGN_BOARDS.length - 1].cols * SIGN_BOARDS[SIGN_BOARDS.length - 1].rows;

export const PLACES_SIGN_TEXT = Object.freeze({
  mine: 'Your places',
  theirs: (name) => `${name}'s places`,
  house: 'House',
  houseTip: 'Home street',
  see: 'See the map',
  seeTip: 'All of these places on the map',
  here: 'You are here',
  press: 'Press a home to go to its front door.',
  close: 'Close',
  go: (words) => `Go to ${words}`,
  off: 'That place cannot be reached right now.',
  // Once, to somebody who had it on before it got small (Austin 2027-01-01: "mention the changes to anyone who tried" it).
  newLook: 'Your signpost to your places has a new look: a little picture for each of your homes. Click it to see them on a map.',
  enabledToast: 'Sign for your places enabled! Look by the front door of any place you own.',
  disabledToast: 'Sign for your places disabled.',
});

/**
 * #2261 (Austin 2026-12-31: "I think these should all be moved to exterior"): a house's post stands on its home
 * street, by the front door's class: whose, and how far from the door's middle (world px) the post goes (between the
 * door and the magic rock, clear of both with four outlines on the sign).
 */
export const PLACE_DOORS = Object.freeze({
  home_door: Object.freeze({ kind: 'house', mine: true, dx: 150 }),
  mp_home_door: Object.freeze({ kind: 'house', mine: false, dx: 150 }),
});

/** From the middle of any other front door to its post, and how near a Garden Gnome may stand to it. */
export const OUTSIDE_DX = 130;
const GNOME_CLEAR = 60;

const sameStreet = (a, b) => Boolean(a && b) && String(a).slice(1) === String(b).slice(1);

/**
 * PURE: the front door of yours on this street nearest x, and where its homes show: { kind, lot, how, x, y }, or null.
 * `places`: your homes (quarter-feature placesMine). `how`: 'over' an apartment's door (x its middle, y its top);
 * 'hung' under a treehouse's porch (its name plank says where: treehouse-feature placesHangAt); else the post 'stands'
 * on ground clear of every other door, ladder and sign (js/door-gnome.js doorGnomeSpot), on the side of the door no
 * Garden Gnome of yours has (`gnomes`: their x).
 */
export function outsideDoor(street, places, x = 0, gnomes = []) {
  const held = (Array.isArray(places) ? places : []).filter((p) => sameStreet(p.street, street?.tsid));
  if (!held.length) return null;
  const doors = frontDoorsOf(street);
  const near = doors.filter((d) => held.some((p) => p.lot === d.lot)).sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  const style = street.quarter?.style;
  for (const d of near) {
    const { kind } = held.find((p) => p.lot === d.lot);
    if (style === 'treehouse') return { kind, lot: d.lot, how: 'hung', x: d.x, y: d.ground };
    if (style === 'apartment') return { kind, lot: d.lot, how: 'over', x: d.x, y: doorTop(street, d.lot) };
    const spots = [1, -1].map((side) => doorGnomeSpot(street, d.lot, d.x + side * OUTSIDE_DX, doors)).filter(Boolean);
    const spot = spots.find((s) => gnomes.every((g) => Math.abs(g - s.x) >= GNOME_CLEAR)) || spots[0];
    if (spot) return { kind, lot: d.lot, how: 'stands', ...spot };
  }
  return null;
}

/** The top of an apartment's door as drawn (its foot is a little over the walk line). */
function doorTop(street, lot) {
  const at = street.quarter.lots.find((l) => l.lot === lot);
  return at.y - (Number(at.h) || 0) - (Number(street.bounds?.t) || 0);
}

/** The look a tester has been told of; a save from before it has none. */
export const PLACES_SIGN_LOOK = 2;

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

/**
 * PURE: the homes, the house first: { id, kind, words, tip, hub, here, row }. `places` are the player's homes ({ kind,
 * room, street, lot, label, name, here, hub }), `house` whether the house is one of them, `at` the kind of place the
 * sign stands at. A home goes by the name its owner gave it, else its kind, numbered when there are several of the
 * kind (by address, as Your places lists them).
 */
export function placeList(places = [], { house = true, at = 'house' } = {}) {
  const out = house ? [{ id: 'house', kind: 'house', words: PLACES_SIGN_TEXT.house, tip: PLACES_SIGN_TEXT.houseTip, hub: '', here: at === 'house', row: null }] : [];
  for (const kind of ['apartment', 'treehouse', 'model', 'lot']) {
    const mine = places.filter((p) => p.kind === kind).sort((a, b) => String(a.label).localeCompare(String(b.label), 'en', { numeric: true }));
    mine.forEach((p, i) => {
      const said = ABODE_TEXT.kind[kind];
      out.push({ id: `${kind}:${p.street}:${p.lot}`, kind, words: p.name || (mine.length > 1 ? `${said} ${i + 1}` : said), tip: String(p.label || said), hub: String(p.hub || ''), here: p.here === true, row: p });
    });
  }
  return out;
}

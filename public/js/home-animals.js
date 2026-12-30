/**
 * Who lives on your home street (idea I847, ours; Glitch's loading card for a home named its animals, and nothing counted
 * them once you were there). Rules and words only: no DOM. The limits are Glitch's own crowding numbers
 * (js/animal-crowding.js sadnessMax: items/include/animal_sadness.js getSadnessMax, config_prod.js population_controls):
 * from seven tenths of one some sulk, from nine tenths a sulking one may leave, and at it they go at once.
 */
import { CROWD_BANDS, CROWD_TIMING, NO_LIMIT } from './animal-crowding.js?v=e19b67ed';

const art = (name) => `assets/sprites/${name}.webp`;

/** The three with a limit first, always listed; the rest only when one is here. */
export const HOME_ANIMALS = Object.freeze([
  Object.freeze({ id: 'npc_piggy', one: 'Piggy', many: 'Piggies', icon: art('encyclopedia/npc_piggy@3x') }),
  Object.freeze({ id: 'npc_chicken', one: 'Chicken', many: 'Chickens', icon: art('encyclopedia/npc_chicken@3x') }),
  Object.freeze({ id: 'npc_butterfly', one: 'Butterfly', many: 'Butterflies', icon: art('butterfly_rest_single') }),
  Object.freeze({ id: 'npc_batterfly', one: 'Batterfly', many: 'Batterflies', icon: art('icons/npc_batterfly') }),
  Object.freeze({ id: 'piglet', one: 'Piglet', many: 'Piglets', icon: art('icons/piglet') }),
  Object.freeze({ id: 'chick', one: 'Chick', many: 'Chicks', icon: art('icons/chick') }),
  Object.freeze({ id: 'caterpillar', one: 'Caterpillar', many: 'Caterpillars', icon: art('icons/caterpillar') }),
]);

export const HOME_ANIMALS_TEXT = Object.freeze({
  title: 'Living here',
  /** The number stays out of the name (Austin 2026-12-29, I1229); buttonLabel tells it to a screen reader. */
  button: 'Animals',
  buttonLabel: (n, where = 'on your street') => `Animals ${where}: ${n}`,
  /** #2069: where the count is taken, under the list (homeAnimalsWhere). */
  where: Object.freeze({
    street: 'Counted on your home street.',
    house: 'Counted in your house and its back yard.',
    floor: 'Counted on this floor of your house.',
    tower: 'Counted on this floor of your Tower.',
    treehouse: 'Counted in your treehouse and its yard.',
    place: 'Counted in this place.',
  }),
  whereShort: Object.freeze({ street: 'on your street', house: 'in your house and yard', floor: 'on this floor', tower: 'on this floor', treehouse: 'in your treehouse', place: 'here' }),
  of: (n, fit) => `${n} of ${fit}`,
  /** Under the list, for the kinds past the number that all have room (Austin 2026-12-29). */
  most: (rows) => `At most ${listed(rows.map((r) => `${r.max} ${r.many}`))}, but some sulk.`,
  none: 'No animals live here yet.',
  happy: 'They all have room.',
  crowded: (who) => `The ${who} are getting crowded, so some may sulk.`,
  full: (who) => `The ${who} are crowded. Some may sulk, and some may leave.`,
});

/**
 * #2069 (Nen, 2026-12-29: "there should also be 1 inside of the house (yard)"): which of your places the count is
 * taken in, from the place's herd key (engine.dropTsid, js/animal-husbandry.js herdPlaceOf): 'street', 'house'
 * (RH_HOME_INT: the ground floor and the back yard, one location), 'floor' (an upper floor), 'tower' (a Tower floor),
 * 'treehouse' (its room and yard), else 'place' (an apartment, a model home). The crowding counts the animals of the
 * location you stand in (animal-mood-feature crowdAnimals: what is drawn here), so the list does too.
 */
export function homeAnimalsWhere(key) {
  const k = String(key || '');
  if (k === 'RH_HOME_EXT') return 'street';
  if (k === 'RH_HOME_INT') return 'house';
  if (/^RH_HOME_FLOOR_\d+$/.test(k)) return 'floor';
  if (/^RH_HOME_TOWER(_\d+)?$/.test(k)) return 'tower';
  if (/^RH_HOME_TREE(_\d{1,2})?$/.test(k)) return 'treehouse';
  return 'place';
}

/** PURE (#2069): where the Animals button stands, from homeContext() and the place's herd key: null off your own places (a visit, away). */
export function homeAnimalsPlace(ctx, key) {
  if (!ctx?.inHome) return null;
  return ctx.room === 'street' ? 'street' : homeAnimalsWhere(key);
}

/** Where the sulking starts (seven tenths), and where the leaving does (nine). */
export const CROWDED_SHARE = CROWD_BANDS.at(-1).share;
export const LEAVING_SHARE = CROWD_TIMING.leaveBandShare;

const listed = (parts) => (parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

/**
 * PURE: the list, from [{ classId, count, max }]. { total, rows: [{ id, name, icon, count, max, fit, share, state }], notes }.
 * `max` null for one Glitch never limited; `fit` the most that all have room (none sulks), what the list counts to; `state` '' (happy), 'crowded' or 'leaving'.
 */
export function homeAnimalsView(counts) {
  const by = new Map((counts || []).map((c) => [c.classId, c]));
  const rows = [];
  let total = 0;
  for (const a of HOME_ANIMALS) {
    const c = by.get(a.id);
    const count = Math.max(0, Math.floor(Number(c?.count) || 0));
    const max = c && c.max > 0 && c.max < NO_LIMIT ? c.max : null;
    total += count;
    if (!count && max == null) continue;
    const share = max ? count / max : 0;
    const fit = max ? Math.max(1, Math.ceil(max * CROWDED_SHARE) - 1) : null;
    const state = max && count >= max * LEAVING_SHARE ? 'leaving' : max && count >= max * CROWDED_SHARE ? 'crowded' : '';
    rows.push({ id: a.id, name: count === 1 ? a.one : a.many, many: a.many, icon: a.icon, count, max, fit, share: Math.min(1, fit ? count / fit : 0), state });
  }
  const who = (state) => listed(rows.filter((r) => r.state === state).map((r) => r.many));
  const notes = [who('leaving') && HOME_ANIMALS_TEXT.full(who('leaving')), who('crowded') && HOME_ANIMALS_TEXT.crowded(who('crowded'))].filter(Boolean);
  const past = rows.filter((r) => r.state);
  if (past.length) notes.push(HOME_ANIMALS_TEXT.most(past));
  if (!notes.length) notes.push(total ? HOME_ANIMALS_TEXT.happy : HOME_ANIMALS_TEXT.none);
  return { total, rows, notes };
}

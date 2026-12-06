/**
 * The staff pet cat (Austin 2026-12-06: "I want a pet cat on my home street. I assume that wasn't possible
 * in Glitch. Can we do that, but just as a staff feature? I also want to name my cat."; ours, inventions
 * staff-pet-cat). The pure rules; features/pet-cat-feature.js draws it.
 *
 * Glitch had no owned pets: its Heli Kitties (items/npc_kitty_chicken.js, js/heli-kitties.js) lived wild on
 * streets, and anyone with Animal Kinship V could name one (another player could rename it after an hour).
 * Here an administrator's character may keep one Heli Kitty on their home street, online only:
 * - Who: the site alone decides (groddle-afternoon-site src/PetCat.php: the team, as the Staff plaque; an
 *   administrator gives one or takes it away in the console's Players menu). Nothing in the game offers it,
 *   and a player's save cannot make one: the game draws only what the site answers.
 * - The cat: Tiny Speck's Heli Kitty (its art, its walk edge to edge and its pauses, its Pet), walking its
 *   owner's home street from a spot beside the house. Everyone there draws the same walk from the same seed
 *   and clock (js/street-creatures.js kittyWalkAt, the shared street kitties' path), so they see it in about
 *   the same place.
 * - Pet: as a Heli Kitty's, for anyone there (-4 energy, +10 mood, +4 iMG, "purrrrrr", one sleep cycle); the
 *   others on the street see it curl up too (the emote word PET_CAT_WORD).
 * - Name: its owner alone, any time, without Animal Kinship V (ours: their own pet); a visitor never, Animal
 *   Kinship V or not. The name is cleaned as a Heli Kitty's (sanitizeKittyName) and kept by the site; the
 *   owner's game then says so on the street (PET_CAT_NAME_WORD) and every visitor reads it again. It shows
 *   as a named Heli Kitty's does: "A Heli Kitty Named <name>" (kittyLabel, the name through the word filter).
 */
import { KITTY_LABEL, kittyLabel, sanitizeKittyName } from './heli-kitties.js?v=e4af4096';

export const PET_CAT_FEATURE_ID = 'pet-cat';

/** The emote word a pet sends on the street (realtime-client OVERLAY_EMOTES): the others' copies curl up. */
export const PET_CAT_WORD = 'pet_cat';
/** The emote word the owner's game sends after a rename: everyone else there reads the name again. */
export const PET_CAT_NAME_WORD = 'pet_cat_name';

/** Its spot: this far right of the house (left when the street ends first), on the floor there. */
export const PET_CAT_SPOT = Object.freeze({ fromHouse: 320, edge: 140 });

export const PET_CAT_TEXT = Object.freeze({
  own: 'Your pet cat',
  theirs: 'A pet cat',
  notYours: 'Only its owner can name this cat.',
  nameTip: 'Give your cat a name',
  renameTip: "Change your cat's name",
  named: (name) => `You named your cat "${name}".`,
  failed: 'The name did not save. Try again in a moment.',
});

/** PURE: the site's answer (groddle/v1/pet-cat/<id>) as the cat, or null for none. */
export function normalizePetCat(answer) {
  const cat = answer?.cat;
  if (!cat || typeof cat !== 'object') return null;
  return { name: sanitizeKittyName(cat.name) };
}

/** PURE: the menu's title: "A Heli Kitty Named <name>", or "Heli Kitty" unnamed. */
export function petCatLabel(cat) {
  return cat?.name ? kittyLabel(cat) : KITTY_LABEL;
}

/**
 * PURE: the cat's verbs for the one at it. Pet for anyone (not while it is in the air); Name (unnamed) or
 * Rename (named) for its owner, always on, no skill asked; a visitor sees a named cat's Rename greyed out
 * with the reason and no Name at all (as a Heli Kitty you may not name: kittyVerbs).
 */
export function petCatVerbs(cat, { own = false, flying = false } = {}) {
  const verbs = [{ id: 'pet', label: 'pet', tooltip: 'Pet the kitty', enabled: !flying, reason: flying ? 'This kitty is up in the air.' : '', energy: 4 }];
  if (own) verbs.push(cat?.name ? { id: 'rename', label: 'rename', tooltip: PET_CAT_TEXT.renameTip, enabled: true, reason: '' } : { id: 'name', label: 'name', tooltip: PET_CAT_TEXT.nameTip, enabled: true, reason: '' });
  else if (cat?.name) verbs.push({ id: 'rename', label: 'rename', tooltip: "Change this kitty's name", enabled: false, reason: PET_CAT_TEXT.notYours });
  return verbs;
}

/** PURE: whether `verbId` is one the one at the cat may run (a visitor's rename or name never). */
export function petCatMayRun(verbId, { own = false } = {}) {
  if (verbId === 'pet') return true;
  return own && (verbId === 'name' || verbId === 'rename');
}

/** PURE: the seed every page rolls the cat's pauses from: its owner's id. */
export function petCatSeed(owner) {
  const n = Math.abs(Math.floor(Number(owner) || 0));
  return ((n * 2654435761) % 2147483647) || 1;
}

/** PURE: its spot's x on a street worldW wide whose house stands at houseX. */
export function petCatSpotX(houseX, worldW) {
  const w = Number(worldW) || 0;
  const hx = Number(houseX) || 0;
  const right = hx + PET_CAT_SPOT.fromHouse;
  const x = right <= w - PET_CAT_SPOT.edge ? right : hx - PET_CAT_SPOT.fromHouse;
  return Math.round(Math.max(PET_CAT_SPOT.edge, Math.min(Math.max(PET_CAT_SPOT.edge, w - PET_CAT_SPOT.edge), x)));
}

/** PURE: what this home street shows: { key, owner, own, houseX } from homeStreetOrigin, or null anywhere else. */
export function petCatPlace(origin) {
  const owner = Number(origin?.owner);
  const houseX = Number(origin?.houseX);
  if (!(owner > 0) || !Number.isFinite(houseX)) return null;
  return { key: `${owner}:${Math.round(houseX)}`, owner, own: origin.own === true, houseX: Math.round(houseX) };
}

/**
 * Lane yardcrowd (2026-12-11): the remake's herd rules a player asked about, as plain lines under
 * "In the remake" on the Chicken, Piggy and Butterfly pages and the Herdkeeping and Remote
 * Herdkeeping pages. Every number comes from the game's own data, never typed here:
 *
 * - The crowding limit (js/animal-crowding.js POPULATION_CONTROLS, from GSJS config_prod.js
 *   population_controls 1205-1221) and the Happy Animals cards (CROWD_CARDS). Glitch halves the
 *   limit on public streets only (animal_sadness.js getSadnessMax 126-151), so a place of your own
 *   holds twice what a public street of the same width does.
 * - A grown Chicken never eats; a Chick eats Grain to grow (js/animal-husbandry.js BABY_ANIMALS).
 * - Set Free lets a Chicken, a Butterfly or a Piggy go (js/animal-set-free.js SET_FREE).
 *
 * Words are ours: plain, no em-dashes.
 */
import { CROWD_CARDS, CROWD_CLASSES, POPULATION_CONTROLS } from '../../public/js/animal-crowding.js?v=e19b67ed';
import { BABY_ANIMALS, HUSBANDRY_ITEMS } from '../../public/js/animal-husbandry.js?v=b36d96bc';
import { SET_FREE } from '../../public/js/animal-set-free.js?v=6fcd8355';
import { andList, esc, fmt } from './parts.mjs';

/** The places the full limit holds in (animal-mood-feature ownsPlace). */
export const OWN_PLACES = 'your home street, back yard, house, Tower, treehouse or apartment';
const WIDTH = 1000;

const orList = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} or ${list.at(-1)}` : list[0] || '');
const pct = (share) => `${Math.round(share * 100)}%`;
const cardsLine = () => {
  const [best, next] = [...CROWD_CARDS].sort((a, b) => a.share - b.share).reverse();
  return `In your own places the Imagination upgrade ${next.name} raises the limit by ${pct(next.share)}, ${best.name} by ${pct(best.share)}.`;
};

/** A class's plural name ('Chickens'), from the encyclopedia's data, else the class id. */
function pluralOf(d, classId) {
  const e = d?.entries?.get?.(`animals:${classId}`);
  return e?.creature?.plural || e?.name || classId;
}

/** One class's crowding numbers, in words: "4 Chickens for every 1,000 pixels of width (at least 6, at most 20)". */
function perWidth(d, classId) {
  const c = POPULATION_CONTROLS[classId];
  return `${fmt(c.perWidth)} ${pluralOf(d, classId)} for every ${fmt(WIDTH)} pixels of width (at least ${fmt(c.minMax)}, at most ${fmt(c.maxMax)})`;
}

function crowdLine(d, classId) {
  return `Crowding: a place holds ${perWidth(d, classId)}. Some start to sulk at seven tenths of that, and once it is full some leave in a puff of smoke. A public street holds only half that, so in a place of your own (${OWN_PLACES}) the limit is twice what a public street of the same width holds.`;
}

function chickenFoodLine(d) {
  const chick = BABY_ANIMALS.chick;
  const grain = d?.items?.get?.('grain');
  const grainName = grain ? (chick.feedsToGrow === 1 ? grain.name : grain.plural || grain.name) : 'Grain';
  return `A grown ${d?.entries?.get?.(`animals:${chick.growsInto}`)?.name || 'Chicken'} never eats, so it never goes hungry. Only a ${HUSBANDRY_ITEMS.chick.label} eats: feed it ${fmt(chick.feedsToGrow)} ${grainName} and it grows up.`;
}

function setFreeLine(d, classIds = Object.keys(SET_FREE.classes)) {
  const names = classIds.map((c) => d?.entries?.get?.(`animals:${c}`)?.name || c);
  const skill = d?.entries?.get?.(`skills:${SET_FREE.skill}`)?.name || 'Herdkeeping';
  return `Set Free is how you let ${orList(names.map((n) => `a ${n}`))} go: use it on the animal in a place of your own. It needs ${skill}, costs ${fmt(SET_FREE.energy)} energy and gives ${fmt(SET_FREE.mood)} mood.`;
}

/** The lines for one encyclopedia entry (`animals:npc_chicken`, `skills:herdkeeping_1`), or []. */
export function herdLines(key, d) {
  const [section, id] = String(key).split(':');
  if (section === 'animals' && CROWD_CLASSES.includes(id)) {
    return [
      crowdLine(d, id),
      cardsLine(),
      ...(id === BABY_ANIMALS.chick.growsInto ? [chickenFoodLine(d)] : []),
      ...(SET_FREE.classes[id] ? [setFreeLine(d, [id])] : []),
    ];
  }
  if (section === 'skills' && (id === 'herdkeeping_1' || id === 'remoteherdkeeping_1')) {
    const limits = CROWD_CLASSES.map((c) => perWidth(d, c));
    return [
      `Crowding: a place holds ${andList(limits)}. Some start to sulk at seven tenths of that. A public street holds only half that, so in a place of your own (${OWN_PLACES}) the limit is twice what a public street of the same width holds.`,
      cardsLine(),
      chickenFoodLine(d),
      setFreeLine(d),
    ];
  }
  return [];
}

/** The lines as the "In the remake" band's list ('' when there are none). */
export function herdLinesHtml(key, d) {
  const lines = herdLines(key, d);
  return lines.length ? `<h3>Keeping animals</h3><ul class="cat-list">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '';
}

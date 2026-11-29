/**
 * "Made from ..." in one place: the item page's line for each way to make an item other than a
 * recipe (tools/catalog/build.mjs itemPage, its conversions from otherWays), and, for #802, the
 * Encyclopedia quest page's lines under a step whose item no vendor sells (build.mjs questPage):
 * the same words, followed down the chain while what it is made from cannot be had straight away (Very
 * Stinky Cheese from Stinky Cheese, from Cheese, from Butterfly Butter, from Butterfly Milk, which a
 * Butterfly gives).
 */
import { andList, esc } from './parts.mjs';

/**
 * One conversion's line. `link(id, label?)` is the item's name as a link, `pluralOf(id)` its plural,
 * `tool(id)` "a Still" as words with a link.
 */
export function convWords(c, { link, pluralOf, tool }) {
  const ins = andList(c.inputs.map((i) => (c.count ? `${c.count} ${link(i, pluralOf(i))}` : link(i))));
  switch (c.source.split(':')[0]) {
    case 'garden': return `Grown in a garden plot from ${link(c.inputs[0])}.`;
    case 'transform': return `Made from ${ins} with its ${esc(c.source.split(':')[1].replace(/_/g, ' '))} verb.`;
    case 'assembly': {
      // An artifact's pieces all carry the artifact's name (items/artifact_*_piece*.js): number them instead
      // (their plural, as their names now carry "2 of 4", data.mjs itemQualifier).
      const same = c.inputs.length > 1 && c.inputs.every((i) => pluralOf(i) === pluralOf(c.inputs[0]));
      return same
        ? `Assembled from ${c.inputs.length === 2 ? 'both' : `all ${c.inputs.length}`} ${esc(pluralOf(c.inputs[0]))}: ${andList(c.inputs.map((i, n) => link(i, `piece ${n + 1}`)))}.`
        : `Assembled from ${ins}.`;
    }
    case 'still': return `Distilled in ${tool('still')} from ${ins}.`;
    case 'paper': return `Written on ${link('paper')}.`;
    // #806: three of one crop, counted across feeds (npc_piggy.js feed 685-693), a Pumpkin at once.
    case 'piggy_plop': return 'A Piggy plops it after eating three of the same crop (they can be fed one at a time or together). One Pumpkin is enough.';
    case 'incubation': return `Hatched from ${link(c.inputs[0])}.`;
    case 'herdkeeping': return `Caught with ${link(c.inputs[0])} (Herdkeeping).`;
    case 'season': return `During its holiday, made from ${ins}${c.tool ? ` with ${tool(c.tool)}` : ''}.`;
    case 'ore_grinder': return `Ground from ${ins} in ${tool('ore_grinder')}.`;
    case 'smelter': return `Smelted from five ${link('metal_rock', pluralOf('metal_rock'))} in ${tool('smelter')}.`;
    case 'iconize': return `Made from ${ins}.`;
    case 'trophy': return `Made when you hold one of each of its five pieces (${andList(c.inputs.map((i, n) => link(i, `piece ${n + 1}`)))}), which finished street projects give out: the collection takes them and gives you the trophy.`;
    default: return `Made from ${ins}.`;
  }
}

/** A conversion's identity, so a page says each once. */
const convKey = (c) => `${c.source}|${c.inputs.join(',')}|${c.outputs.join(',')}`;

/**
 * How item `id` is made, as [{ id, conv }] in reading order: its own conversions, then those of what
 * they take that cannot be had straight away (`stop(id)` false: no vendor sells it and nothing gives
 * it, as a Chicken gives Grain), down to `depth` steps. A conversion that takes back
 * something already on the chain is left out (a poked cheese is Stinky Cheese again), and one in
 * `shown` (a Set the page keeps) is said once per page.
 */
export function madeFromChain(id, { madeOf, stop, shown = new Set(), depth = 5, max = 8 }) {
  const out = [];
  const onChain = new Set([id]);
  const walk = (item, left) => {
    for (const c of madeOf(item) || []) {
      if (out.length >= max) return;
      if (c.inputs.some((i) => onChain.has(i))) continue;
      const key = convKey(c);
      if (shown.has(key)) continue;
      shown.add(key);
      out.push({ id: item, conv: c });
      if (left <= 1) continue;
      for (const i of c.inputs) {
        if (stop(i) || onChain.has(i)) continue;
        onChain.add(i);
        walk(i, left - 1);
      }
    }
  };
  walk(id, depth);
  return out;
}

/**
 * I1211: the words of the things in the world (public/js/thing-info.js THINGS), from each one's own
 * `description` in Tiny Speck's code (glitch-GameServerJS/items/<id>.js), with a few mended.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THINGS } from '../../public/js/thing-info.js?v=5b546eee';

/** [from, to] on a description: words that do not suit the card today. A row whose `from` is gone throws. */
const DESC_FIXES = Object.freeze({
  npc_salmon: [['there is a soul of a glitch contained within', 'there is a soul contained within']],
  npc_batterfly: [['pissy mood', 'grumpy mood']],
  // Its first sentence only: the rest is a long double entendre.
  wood_tree: [[/^(.*?woodier than most\.).*$/, '$1']],
  wood_tree_enchanted: [[/^(.*?woodier than most\.).*$/, '$1']],
});

/** A "this is easier with <skill>" tip its source forgot to hide from a player who has the skill: { id: [which tip, guard] }. */
export const TIP_GUARDS = Object.freeze({
  jellisac: [/is easier with/, ['not', ['skill', 'jellisac_hands_1']]],
});

export function buildThings(gsjs) {
  const out = {};
  for (const id of Object.keys(THINGS)) {
    const m = /^var description = ("(?:[^"\\]|\\.)*");/m.exec(readFileSync(join(gsjs, 'items', `${id}.js`), 'utf8'));
    let text = m ? JSON.parse(m[1]).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '';
    for (const [from, to] of DESC_FIXES[id] || []) {
      const next = text.replace(from, to);
      if (next === text) throw new Error(`things ${id}: ${from} is not in its description any more`);
      text = next;
    }
    if (!text) throw new Error(`things ${id}: no description; take it out of js/thing-info.js THINGS`);
    out[id] = text;
  }
  return out;
}

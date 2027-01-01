/**
 * Encyclopedia review (Austin 2026-12-10, gap 3): walkthroughs for quests whose steps in Tiny Speck's words are one
 * line ("Solved Puzzle", "Reach the Exit"), so the quest page says how to do it. Puzzle and room quests first.
 *
 * Each is drawn from the remake's own room (public/js/quest-rooms/<room>.js) and written in our words. As with the
 * "How do I…" guides (guides.mjs), each walkthrough's `facts` name a piece of its text (`say`) and check it against
 * the game's code (`ok`): tools/encyclopedia/build.mjs refuses to write a quest page whose walkthrough drifted, and
 * tests/encyclopedia-walkthroughs.test.js checks every number in one is a fact and every link resolves.
 *
 * Links: [[key]] or [[key|words]], as in the guides.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FELT } from '../../public/js/quest-rooms/color-unblocking.js?v=f1feb0a2';
import { WRIZZARDS_NEEDED } from '../../public/js/quest-rooms/rube-yard.js?v=11ae562c';
import { SEEKER_SHINY_HINT } from '../../public/js/item-transforms.js?v=70f9f909';
import { QUEST_ROOMS } from '../../public/js/quest-rooms/catalog.js?v=c1d5dc9c';

const PUB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');
const says = (rel, ...words) => { const text = readFileSync(join(PUB, rel), 'utf8'); return words.every((w) => text.includes(w)); };
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/** questId -> { steps: [..], facts: [{ say, ok }] } */
export const WALKTHROUGHS = {
  // js/quest-rooms/light-perspective.js (the designer's sign texts, lessons 1 to 7).
  puzzle_level_light_perspective: {
    steps: [
      'The room is dark, and each coloured light shows the cloud platforms of its own colour.',
      'Touch the yellow orb: the yellow bulb shows a yellow cloud to stand on. Bulbs go out after a few seconds, so move quickly.',
      'A red light paints a red wall across the way. The red orb puts it out for a while, and the blue orb shows the blue cloud behind it.',
      'Where two clouds are too far apart, drop to the floor below: the red orb that lights the middle cloud waits there. Each part has a ladder back up.',
      'Mix colours at the lamp switches: red and blue make purple (the way across), yellow and blue make green (the way back up), red and yellow make orange.',
      'Past the last red walls the sign says "Astounding! You truly are a Champ!" Take the EXIT door on the floor below.',
    ],
    facts: [
      { say: 'each coloured light shows the cloud platforms of its own colour', ok: () => says('js/quest-rooms/light-perspective.js', 'room where hanging bulbs, ceiling spotlights and mixing lamps reveal cloud') },
      { say: 'Touch the yellow orb', ok: () => says('js/quest-rooms/light-perspective.js', 'the way." Touch the yellow orb, the yellow bulb shows a yellow cloud.') },
      { say: 'Bulbs go out after a few seconds', ok: () => says('js/quest-rooms/light-perspective.js', '(bulbs ~6-10 s)') },
      { say: 'The red orb puts it out for a while, and the blue orb shows the blue cloud behind it', ok: () => says('js/quest-rooms/light-perspective.js', 'out for a while, the blue orb shows the blue cloud behind it.') },
      { say: 'the red orb that lights the middle cloud waits there', ok: () => says('js/quest-rooms/light-perspective.js', 'orb that lights the middle one waits on the floor below') },
      { say: 'Each part has a ladder back up', ok: () => says('js/quest-rooms/light-perspective.js', 'each section has a ladder back to its start') },
      { say: 'red and blue make purple (the way across), yellow and blue make green (the way back up), red and yellow make orange', ok: () => says('js/quest-rooms/light-perspective.js', 'red + blue makes purple, the', '(yellow + blue makes green, the way back up)', 'red with yellow makes orange') },
      { say: '"Astounding! You truly are a Champ!"', ok: () => says('js/quest-rooms/light-perspective.js', "text: 'Astounding! You truly are a Champ!'") },
      { say: 'Take the EXIT door on the floor below', ok: () => says('js/quest-rooms/light-perspective.js', "ctx.progress('solved_puzzle');", 'EXIT door on the floor below') },
    ],
  },
  // js/quest-rooms/color-unblocking.js (the W266/W268 room: clear connected felt blocks down to the door).
  puzzle_level_color_blockage: {
    steps: [
      'You start in the white pocket at the top left, over a wall of coloured felt blocks.',
      `Click a ${FELT.red.label.toLowerCase()}, ${FELT.green.label.toLowerCase()} or ${FELT.blue.label.toLowerCase()} block to clear it, with every block of its colour touching it. The charcoal ledges never clear.`,
      'Carve a way down to the purple door at the bottom right. A drawing behind the blocks shows more as they go.',
      'Stuck? The Reset Blocks switch in the starting pocket puts every block back.',
      'Talk to the crab by the door, and go through.',
    ],
    facts: [
      { say: 'You start in the white pocket at the top left', ok: () => says('js/quest-rooms/color-unblocking.js', 'You start in the top-left white pocket') },
      { say: 'to clear it, with every block of its colour touching it', ok: () => FELT.red.label === 'Red' && FELT.green.label === 'Yellow' && FELT.blue.label === 'Blue' && says('js/quest-rooms/color-unblocking.js', 'Orthogonally connected cells of the same clearable color (R, Y, or B).') },
      { say: 'The charcoal ledges never clear', ok: () => says('js/quest-rooms/color-unblocking.js', 'solid indestructible Charcoal ledges') },
      { say: 'the purple door at the bottom right', ok: () => says('js/quest-rooms/color-unblocking.js', 'bottom-right purple door') },
      { say: 'A drawing behind the blocks shows more as they go', ok: () => says('js/quest-rooms/color-unblocking.js', 'progressively revealed as you clear connected colored clusters') },
      { say: 'The Reset Blocks switch in the starting pocket puts every block back', ok: () => says('js/quest-rooms/color-unblocking.js', "label: 'Reset Blocks'", 'Reset switch at the top-left spawn pocket') },
      { say: 'Talk to the crab by the door', ok: () => says('js/quest-rooms/color-unblocking.js', "label: 'Talk to'", 'Crab (npc_crab)') },
    ],
  },
  // js/quest-rooms/tile-puzzle.js (B.T.C Room #3: three maze tiles and their buttons).
  btc_room_3: {
    steps: [
      'The maze is one tall shaft, three tiles high, each tile a grid of glowing bars you climb through.',
      'Under each wall screen is a red button: each press turns the tile beside it to the next of its four layouts, and then round again. The screen shows the tile in small.',
      'A ladder runs up past the ledges, so every button is in reach. From the start, press the bottom one twice, the middle one three times and the top one three times, then climb the shaft cell by cell to the end box.',
      'Under the end ledge is a room of quoins. Pick them up and take the EXIT door.',
    ],
    facts: [
      { say: 'one tall shaft, three tiles high', ok: () => says('js/quest-rooms/tile-puzzle.js', 'one gold-framed teal shaft three tiles high') },
      { say: 'each press turns the tile beside it to the next of its four layouts', ok: () => says('js/quest-rooms/tile-puzzle.js', 'every button takes its tile round the same four') },
      { say: 'The screen shows the tile in small', ok: () => says('js/quest-rooms/tile-puzzle.js', 'the screen beside it shows the tile in small') },
      { say: 'A ladder runs up past the ledges', ok: () => says('js/quest-rooms/tile-puzzle.js', 'a ladder up two hazard-trimmed ledges') },
      { say: 'press the bottom one twice, the middle one three times and the top one three times', ok: () => says('js/quest-rooms/tile-puzzle.js', "{ id: 't0', r: 0, states: cycleFrom('dash3'), open: 3 }", "{ id: 't1', r: 1, states: cycleFrom('cT'), open: 3 }", "{ id: 't2', r: 2, states: cycleFrom('cT'), open: 2 }") },
      { say: 'Under the end ledge is a room of quoins', ok: () => says('js/quest-rooms/tile-puzzle.js', 'Under that ledge is the room with the EXIT door', 'the quoins are down there') },
    ],
  },
  // js/quest-rooms/rube-yard.js (WRIZZARDS_NEEDED, the hiding places).
  rube_spy: {
    steps: [
      `Wrizzards, little green lizards in wizard hats, hide behind the junk in The Rube's yard. Find and click all ${NUM[WRIZZARDS_NEEDED]}.`,
      'Look behind the stone monument, the red toadstool, the jars on the table, the big tree\'s roots, the bird bath, the mossy stone, the rook skull, the birdhouse post, the face tree and The Rube\'s stash by his cave.',
      'Each one you click hops into The Rube\'s jar. When you have them all, the quest ends and you are taken out of the yard.',
      'Leaving the yard early fails the quest.',
    ],
    facts: [
      { say: `Find and click all ${NUM[WRIZZARDS_NEEDED]}`, ok: () => WRIZZARDS_NEEDED === 10 },
      { say: 'little green lizards in wizard hats', ok: () => says('js/quest-rooms/rube-yard.js', 'the lizards in a clean vector wizard hat') },
      { say: 'Look behind the stone monument', ok: () => says('js/quest-rooms/rube-yard.js', 'out from behind its junk: a stone monument, the red toadstool, the jars on', 'skull, the birdhouse post, the face tree and The Rube\'s stash by his cave.') },
      { say: "hops into The Rube's jar", ok: () => says('js/quest-rooms/rube-yard.js', "Click one to catch it; it hops into The Rube's empty jar.") },
      { say: 'Leaving the yard early fails the quest', ok: () => says('js/quest-rooms/rube-yard.js', 'leaving early fails it.') },
    ],
  },
  // js/quest-rooms/penalty.js (the cell; part 1 needs a digging tool, part 2 digs, part 3 crawls out).
  smuggle_the_smuggler_part1: {
    steps: [
      'Bring a working [[item:shovel]] (or [[item:ace_of_spades]]): without one the quest will not start.',
      'In the cell, talk to the hooded figure. That finishes this part, and he offers [[quests:smuggle_the_smuggler_part2]]: dig the patch in the cell floor.',
      'Then [[quests:smuggle_the_smuggler_part3]]: crawl out through the hole you dug.',
    ],
    facts: [
      { say: 'without one the quest will not start', ok: () => says('js/quest-rooms/penalty.js', 'needs a working Shovel or Ace of Spades') },
      { say: 'talk to the hooded figure', ok: () => says('js/quest-rooms/penalty.js', 'hooded figure who is the wrongfully imprisoned Smuggler') },
      { say: 'dig the patch in the cell floor', ok: () => says('js/quest-rooms/penalty.js', 'Part 2: dig the patch') },
      { say: 'crawl out through the hole you dug', ok: () => says('js/quest-rooms/penalty.js', 'crawl through the hole') },
    ],
  },
  // js/item-transforms.js SEEKER_SHINY_HINT (no room: the cheese chain, done anywhere).
  find_shiny_intrinsic_object: {
    steps: [
      'This quest has no place of its own: do it anywhere.',
      'Milk a [[animals:npc_butterfly]] for [[item:milk_butterfly|Butterfly Milk]], shake that into [[item:butterfly_butter]], compress it into [[item:cheese]], and age the cheese twice for [[item:cheese_very_stinky]].',
      'Poke the Very Stinky Cheese to find a shiny object. The cheese turns back into [[item:cheese_stinky]], so age it once more for the next poke.',
    ],
    facts: [
      { say: 'This quest has no place of its own', ok: () => SEEKER_SHINY_HINT.includes('this quest has no place of its own, so do it anywhere') },
      { say: 'age the cheese twice', ok: () => SEEKER_SHINY_HINT.includes('Age the Cheese twice for Very Stinky Cheese') },
      { say: 'so age it once more for the next poke', ok: () => SEEKER_SHINY_HINT.includes('so Age it once more for the next poke') },
    ],
  },
  // js/quest-rooms/juju-camp.js (#1947: spoiler-free explanation of reading Secret Juju Hint and digging with Juju Trowel from pack).
  help_juju_bandits: {
    steps: [
      'Talk to [[people:npc_juju_grandma]] in the Juju Hideout to receive your [[item:juju_trowel]] and first [[item:note_hint]].',
      'Click the [[item:note_hint]] in your pack and choose Read to see a riddle pointing to a street in Ur.',
      'Walk onto the clue street until you see "Seems like this might be a good place to dig...". There is no dirt pile to click on the ground, and a regular Shovel will not work here.',
      'While standing in that spot, click the [[item:juju_trowel]] in your pack and choose Dig. Each dig turns up the next [[item:note_hint]], and the final dig uncovers the [[item:juju_paperweight]].',
    ],
    facts: [
      { say: 'receive your [[item:juju_trowel]] and first [[item:note_hint]]', ok: () => says('js/quest-rooms/juju-camp.js', "'juju_trowel'", "'note_hint'") },
      { say: 'click the [[item:juju_trowel]] in your pack and choose Dig', ok: () => says('js/quest-rooms/juju-camp.js', "cls === 'juju_trowel' && verb === 'dig'") },
      { say: 'uncovers the [[item:juju_paperweight]]', ok: () => says('js/quest-rooms/juju-camp.js', "'juju_paperweight'") },
    ],
  },
};

/**
 * A quest's walkthrough: its own, or the one of the quest whose room it shares (a reminisce copy plays the same
 * room: js/quest-rooms/catalog.js QUEST_ROOMS), or null.
 */
export function walkthroughFor(id) {
  if (WALKTHROUGHS[id]) return WALKTHROUGHS[id];
  const room = QUEST_ROOMS[id];
  const base = room ? Object.keys(WALKTHROUGHS).find((k) => QUEST_ROOMS[k] === room) : null;
  return base ? WALKTHROUGHS[base] : null;
}

/** Every walkthrough's text: its steps. */
export const walkTexts = (w) => [...w.steps];

/** Failures: [{ id, say, why }]. */
export function checkWalkthroughs() {
  const out = [];
  for (const [id, w] of Object.entries(WALKTHROUGHS)) {
    const text = walkTexts(w).join('\n');
    for (const f of w.facts) {
      if (!text.includes(f.say)) out.push({ id, say: f.say, why: 'not in the walkthrough' });
      let ok = false;
      try { ok = Boolean(f.ok()); } catch (err) { out.push({ id, say: f.say, why: err.message }); continue; }
      if (!ok) out.push({ id, say: f.say, why: 'the game says otherwise' });
    }
  }
  return out;
}

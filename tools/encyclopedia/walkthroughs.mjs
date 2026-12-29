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
import { FELT } from '../../public/js/quest-rooms/color-unblocking.js?v=4fd2c8ec';
import { WRIZZARDS_NEEDED } from '../../public/js/quest-rooms/rube-yard.js?v=6e806a84';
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
  // js/quest-rooms/color-unblocking.js (its layout, steps 1 to 5; the switch groups' felt labels, FELT).
  puzzle_level_color_blockage: {
    steps: [
      `Each wall switch turns every block of one colour on or off. One press of the right switches gets you to the door.`,
      `Press the ${FELT.red.label} switch right before the ${FELT.red.label.toLowerCase()} tower to clear it.`,
      `Climb the ${FELT.green.label.toLowerCase()} steps to the ledge and press the ${FELT.blue.label} switch for the ${FELT.blue.label.toLowerCase()} tower beyond. Leave the ${FELT.green.label.toLowerCase()} switch at the foot of the steps alone: it takes the steps away (press it again to bring them back).`,
      `The second ${FELT.green.label} switch clears the ${FELT.green.label.toLowerCase()} tower.`,
      `Over the pit, press ${FELT.purple.label} to open the way, but not ${FELT.orange.label}: that drops the bridge.`,
      'Talk to the crab by the door, and go through.',
    ],
    facts: [
      { say: 'Each wall switch turns every block of one colour on or off', ok: () => says('js/quest-rooms/color-unblocking.js', 'wall switches (items/') },
      { say: 'One press of the right switches gets you to the door', ok: () => says('js/quest-rooms/color-unblocking.js', 'Layout (one switch press per colour reaches the door)') },
      { say: `Press the ${FELT.red.label} switch`, ok: () => FELT.red.label === 'Red' && says('js/quest-rooms/color-unblocking.js', 'A red tower blocks the floor; its switch is right before it.') },
      { say: `press the ${FELT.blue.label} switch`, ok: () => FELT.blue.label === 'Blue' && says('js/quest-rooms/color-unblocking.js', 'Green steps climb to a ledge with the blue switch') },
      { say: 'it takes the steps away (press it again to bring them back)', ok: () => says('js/quest-rooms/color-unblocking.js', 'takes them away (press it again to bring them back).') },
      { say: `The second ${FELT.green.label} switch`, ok: () => FELT.green.label === 'Yellow' && says('js/quest-rooms/color-unblocking.js', 'A green tower: the second green switch clears it') },
      { say: `press ${FELT.purple.label} to open the way, but not ${FELT.orange.label}: that drops the bridge`, ok: () => FELT.purple.label === 'Charcoal' && says('js/quest-rooms/color-unblocking.js', 'opens the way; orange drops the bridge.') },
      { say: 'Talk to the crab by the door', ok: () => says('js/quest-rooms/color-unblocking.js', '5. The crab, and the door.') },
    ],
  },
  // js/quest-rooms/tile-puzzle.js (B.T.C Room #3: six pipe tiles and their buttons).
  btc_room_3: {
    steps: [
      'The room is a maze of six tiles, three across and two high, each a piece of pipe you can pass along.',
      'Under each wall screen is a red button: press it to turn the tile beside it to its next shape.',
      'Every column has a ladder, so you can always reach a button. Turn the tiles until a path runs through.',
      'At the end the floor drops into a room of quoins. Pick them up and take the EXIT door.',
    ],
    facts: [
      { say: 'a maze of six tiles, three across and two high', ok: () => says('js/quest-rooms/tile-puzzle.js', 'Reconstruction: six tiles (three columns, two rows)') },
      { say: 'press it to turn the tile beside it to its next shape', ok: () => says('js/quest-rooms/tile-puzzle.js', 'tile to its next layout.') },
      { say: 'Every column has a ladder', ok: () => says('js/quest-rooms/tile-puzzle.js', 'Every service column has a ladder') },
      { say: 'the floor drops into a room of quoins', ok: () => says('js/quest-rooms/tile-puzzle.js', 'end box the floor drops into a lower room of quoins with the EXIT door.') },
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

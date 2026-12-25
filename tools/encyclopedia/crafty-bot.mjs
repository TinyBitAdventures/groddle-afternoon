/**
 * I569 (Austin 2026-12-19, Explainer dec-19-afternoon-check call 2): the Encyclopedia's Crafty Bot
 * guide, at /encyclopedia/how/use-the-crafty-bot/, asked for in report #1566 ("a guide or quest
 * around using it"). It is written from how the game works today, and each fact in it is checked
 * against the game's own code (js/craftybot.js, the rules; js/features/craftybot-feature.js, the
 * house, the pack and the panel), as every guide's is (guides.mjs checkGuides).
 *
 * Glitch: items/npc_crafty_bot.js (verbs, the fuel tank and crystals, craftDropItems 1098-1148,
 * distributeCraftedItems 1506-1520) and utils/craftytasking.js (the step planner, rocks crushed
 * for elements first, craftytasking_get_build_element_spec 548-). What is ours is said so in the
 * code it is checked against (#753 the panel line and the All done note, #979 bags, #1143 the
 * refuel that carries on, and the overflow at the player's feet of call 1). Austin 2026-12-19, Explainer
 * dec-19-crafty-bot-polish calls 1, 2, 3 and 5 (all ours): the crush and Left over lines, what a waiting
 * job waits for, the bot's two quests (js/crafty-bot-quests.js) and the footer's crystal line.
 *
 * The guide is drawn by tools/encyclopedia/guide-pages.mjs with the others once guides.mjs lists
 * craftyBotGuide() in GUIDES.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CRAFTYBOT, CRAFTYBOT_BOX, CRAFTYBOT_COPY, queueSizeMax } from '../../public/js/craftybot.js?v=f710d0e5';
import { CRAFTY_QUESTS, CRAFTY_QUEST_ONE, CRAFTY_QUEST_TWO } from '../../public/js/crafty-bot-quests.js?v=b3122661';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUB = join(root, 'public');
/** A file of the game's (under public/) says these words, exactly. */
const says = (rel, ...words) => { const text = readFileSync(join(PUB, rel), 'utf8'); return words.every((w) => text.includes(w)); };
const n0 = (n) => Number(n).toLocaleString('en-US');
const FEATURE = 'js/features/craftybot-feature.js';
const RULES = 'js/craftybot.js';

export const CRAFTY_BOT_SLUG = 'use-the-crafty-bot';

/** The queue with the crystals a new bot comes with (queueSizeMax: 5 doubled for each crystal). */
const startQueue = () => queueSizeMax({ crystals: CRAFTYBOT.START_CRYSTALS });

export function craftyBotGuide() {
  return {
    slug: CRAFTY_BOT_SLUG,
    question: 'How do I use the Crafty Bot?',
    short: 'Crafty Bot',
    answer: 'The Crafty Bot makes things for you from what it can reach. Give it a job, keep it fuelled, and collect what it made.',
    icon: 'people:npc_crafty_bot',
    words: 'crafty bot craftybot crafty-bot craft bot crafting robot robot jobs job queue fuel cell crystals collect batch batches elements overflow crush left over waiting stuck crafty beginnings pockets and pebbles',
    queries: ['crafty bot', 'craftybot', 'crafting robot', 'crafty bot fuel'],
    parts: [
      { h: 'Getting one', p: [
        `It comes in a [[item:butler_box|${CRAFTYBOT_BOX.label}]] beside the [[item:magic_rock]] in your back yard, when you are in your house and have no Crafty Bot yet. Read the label, then open the box.`,
      ] },
      { h: 'Where it looks for things', list: [
        'Set down in your house, it uses your house and your pack together, the house first: it walks to stacks on the floor of any floor of the house, cabinets, [[item:bag_furniture_sdb|Storage Display Boxes]] and bags lying on the floor, then reaches into your pack and the bags in it.',
        'Carried in your pack, it uses your pack, and your house or Tower too while you stand in it. From your pack it can\'t run machines such as a [[item:woodworker]].',
        'It borrows tools and never uses them up: a tool in your pack stays in your pack and wears as it would for you.',
        `The job panel says which: "${CRAFTYBOT_COPY.looksInHouse}" or "${CRAFTYBOT_COPY.looksInPack}". A Missing line means it couldn't find enough there.`,
        'It can only be put down inside your house or your Tower. In the Tower it uses the Tower and your pack, not the house.',
      ] },
      { h: 'Giving it a job', steps: [
        'Choose Craft on the bot, or on it in your pack, to open its panel.',
        'Pick a tool, then a recipe you know, then how many to make. Furniture is not on its list.',
        `Before you add the job, "To make this I'll need to..." lists each step it will take. A rock it will crush shows as "Crush 1 Beryl (makes 20 Red, 4 Blue, 2 Green)", with a Left over line under the steps.`,
        'Add the job. The bot fetches, crafts and moves on by itself, and keeps working while you are away.',
        'When a job is done, press Collect to take what it made.',
      ] },
      { h: 'When a job waits', list: [
        'A job it can\'t start says what it waits for and where it looks, such as "Waiting: needs a Grinder in your house or pack" or "Waiting: needs 3 more Cherries in your pack".',
        'A tool with too little wear left counts as missing: the line asks for a working one.',
        'A job with a machine step waits while the bot is in your pack, and says to set it down in your house.',
      ] },
      { h: 'Fuel and crystals', list: [
        `A full tank holds ${n0(CRAFTYBOT.MAX_FUEL)} fuel, and each [[item:fuel_cell]] adds ${n0(CRAFTYBOT.FUEL_PER_CELL)}. Use Refuel on the bot.`,
        'Making uses fuel. When the tank runs dry the job halts and says how much fuel its next step needs. Refuel and it carries on from that step.',
        `Crystals set how many items the queue can hold: ${CRAFTYBOT.START_CRYSTALS} crystals hold ${startQueue()} items, and each [[item:plain_crystal]] you install doubles it, up to ${CRAFTYBOT.CRYSTAL_SLOTS} crystals.`,
        `Each item it makes wears the crystal in use, and a crystal burns out after ${n0(CRAFTYBOT.CRYSTAL_HIT_POINTS)} items.`,
        'Until you install one, the bottom of its panel says so: "Queue: 40 items. Install a Plain Crystal to double it."',
      ] },
      { h: 'Making in batches', list: [
        'One job can make many of the same thing. Adding the same item again adds to its job.',
        'The queue holds jobs for different items and works them in turn. Pause holds a job while the others run.',
        `When the whole queue is done, Activity says "${CRAFTYBOT_COPY.queueDone}"`,
        'The tools it uses wear down as they do for you. A tool worn out stays where it was, broken, ready to repair.',
      ] },
      { h: 'Elements, and what does not fit', list: [
        'For a recipe with elements it crushes whole rocks ([[item:beryl]], [[item:dullite]] or [[item:sparkly]]) with an [[item:ore_grinder]] or a [[item:grand_ol_grinder]] before it looks for elements, so it often makes more elements than the recipe needs.',
        'Working in your house, it turns the elements left over into iMG, one for every twenty.',
        'Working from your pack, the elements left over go into your [[item:bag_elemental_pouch]]. What the pouch can\'t hold lands on the ground at your feet.',
        'Collect works the same way: what your pack can\'t carry lands at your feet.',
        'Elements on the ground go back into a pouch with Pick up once it has room.',
      ] },
      { h: 'Its quests', list: [
        `Once you own one, the bot offers ${CRAFTY_QUESTS[CRAFTY_QUEST_ONE].title}: set it down in your house, give it a job it can start, and Collect what it makes.`,
        `After that comes ${CRAFTY_QUESTS[CRAFTY_QUEST_TWO].title}: have it make something while it rides in your pack, and have it crush something with a Grinder: Barnacle Talc, or a job that needs elements, like Humbabol, which crushes a rock.`,
        'Each pays iMG, mood, energy and a little of Alph\'s favor, once.',
      ] },
    ],
    covers: () => ['people:npc_crafty_bot'],
    facts: [
      { say: CRAFTYBOT_BOX.label, ok: () => says(RULES, "label: 'Special One-Time Delivery'") },
      { say: 'beside the [[item:magic_rock]] in your back yard, when you are in your house and have no Crafty Bot yet', ok: () => says(FEATURE, "The delivery stands by the back yard's Magic Rock", "!bot.owned && engine.homeContext?.().owned") },
      { say: 'stacks on the floor of any floor of the house, cabinets', ok: () => says(FEATURE, 'what the bot reaches in the house, from whichever floor it stands on') && says(RULES, "looksInHouseTip: 'It uses what is in your house first (the floor, cabinets and display boxes), then what is in your pack.'") },
      { say: 'then reaches into your pack and the bags in it', ok: () => says(FEATURE, 'The house first, every alternative of it; then the pack, where the bot stands (no walk: it reaches in).') },
      { say: 'bags lying on the floor', ok: () => says(FEATURE, '#979: out of a bag on the floor or in a cabinet') },
      { say: 'and your house or Tower too while you stand in it', ok: () => says(FEATURE, 'const houseAt = inLocation ? where : readsRoom(engine);') && says(RULES, "looksInPackTip: 'It uses what is in your pack. Carry it into your house and it looks there too.'") },
      { say: 'a tool in your pack stays in your pack', ok: () => says(RULES, 'if (h.tsid && Object.keys(h.tsid).length) continue; // a held tool stays where it was') && says(FEATURE, 'A tool held from the house never wears the pack\'s copy.') },
      { say: 'it can\'t run machines', ok: () => CRAFTYBOT_COPY.noMachinesInPack === "I can't use machines while I'm in your pack." },
      { say: CRAFTYBOT_COPY.looksInHouse, ok: () => CRAFTYBOT_COPY.looksInHouse === 'Looking in your house and pack' },
      { say: CRAFTYBOT_COPY.looksInPack, ok: () => CRAFTYBOT_COPY.looksInPack === 'Looking in your pack' },
      { say: 'A Missing line', ok: () => says(FEATURE, '(Missing\\u00a0') },
      { say: 'only be put down inside your house or your Tower', ok: () => CRAFTYBOT_COPY.dropOutside === 'You can only put your Crafty Bot down inside your house or your Tower.' },
      { say: 'Choose Craft on the bot, or on it in your pack', ok: () => CRAFTYBOT_COPY.tooltips.craft === 'Start crafting an item' },
      { say: 'a recipe you know', ok: () => says(FEATURE, 'if (!recipeKnown(r, done') },
      { say: 'Furniture is not on its list', ok: () => says(FEATURE, "if (out.startsWith('furniture_') || out.startsWith('bag_furniture_')) return false;") },
      { say: "To make this I'll need to...", ok: () => says(FEATURE, "`To make ${qty > 1 ? 'these' : 'this'} I'll need to...`") },
      { say: 'keeps working while you are away', ok: () => says(RULES, 'so the bot keeps working while the player is\n *    away and catches up on the next visit') },
      { say: 'press Collect', ok: () => says(FEATURE, 'data-cb-collect') },
      { say: `${n0(CRAFTYBOT.MAX_FUEL)} fuel`, ok: () => CRAFTYBOT.MAX_FUEL === 3000 },
      { say: `adds ${n0(CRAFTYBOT.FUEL_PER_CELL)}`, ok: () => CRAFTYBOT.FUEL_PER_CELL === 500 },
      { say: 'Refuel and it carries on from that step', ok: () => says(RULES, 'A refuel now lifts the halt of each') },
      { say: `${CRAFTYBOT.START_CRYSTALS} crystals hold ${startQueue()} items`, ok: () => CRAFTYBOT.START_CRYSTALS === 3 && startQueue() === 40 },
      { say: 'doubles it', ok: () => queueSizeMax({ crystals: 4 }) === 2 * queueSizeMax({ crystals: 3 }) },
      { say: `up to ${CRAFTYBOT.CRYSTAL_SLOTS} crystals`, ok: () => CRAFTYBOT.CRYSTAL_SLOTS === 9 },
      { say: `burns out after ${n0(CRAFTYBOT.CRYSTAL_HIT_POINTS)} items`, ok: () => CRAFTYBOT.CRYSTAL_HIT_POINTS === 1000 && CRAFTYBOT_COPY.crystalBurnt === 'A crystal has burnt out.' },
      { say: 'Adding the same item again adds to its job', ok: () => says(RULES, 'bot.queue[at].count += count;') },
      { say: 'Pause holds a job', ok: () => says(FEATURE, 'Pause / Edit / Remove / Collect') },
      { say: CRAFTYBOT_COPY.queueDone, ok: () => CRAFTYBOT_COPY.queueDone === 'All done! Your jobs are ready to collect.' },
      { say: 'A tool worn out stays where it was, broken', ok: () => says(FEATURE, 'A tool worn to 0 stays where it lies, broken (points 0); the bot never deletes a tool.') },
      { say: 'it crushes whole rocks', ok: () => CRAFTYBOT.ELEMENT_TOOL === 'ore_grinder|grand_ol_grinder' && says(RULES, "run('element_shiny', 'sparkly', 6, 4, 5, 1);", "run('element_green', 'dullite', 0, 0, 5, 8);") },
      { say: 'iMG, one for every twenty', ok: () => says(RULES, 'world.imagination?.(h.count / 20);') },
      { say: 'What the pouch can\'t hold lands on the ground at your feet', ok: () => says(FEATURE, 'overflowToFeet(engine, cls, n)', 'pending[cls] = (pending[cls] || 0) + over;') },
      { say: 'Collect works the same way', ok: () => says(FEATURE, 'give(cls, n) {\n      toPack(cls, n);') },
      { say: 'go back into a pouch with Pick up', ok: () => says('game.js', 'goes straight into a pouch') },
      { say: 'Crush 1 Beryl (makes 20 Red, 4 Blue, 2 Green)', ok: () => CRAFTYBOT_COPY.crushLine(1, 'Beryl', '20 Red, 4 Blue, 2 Green') === 'Crush 1 Beryl (makes 20 Red, 4 Blue, 2 Green)' && says(RULES, "run('element_blue', 'beryl', 0, 4, 20, 2);") },
      { say: 'a Left over line', ok: () => CRAFTYBOT_COPY.leftOver('19 Red', true).startsWith('Left over: 19 Red.') && says(FEATURE, 'function appendLeftOver(body, left)') },
      { say: 'Waiting: needs a Grinder in your house or pack', ok: () => CRAFTYBOT_COPY.waitTool('a Grinder', 'house or pack') === 'Waiting: needs a Grinder in your house or pack' && says(FEATURE, "places: houseAt === 'tower' ? 'Tower or pack' : houseAt ? 'house or pack' : 'pack',") },
      { say: 'Waiting: needs 3 more Cherries in your pack', ok: () => CRAFTYBOT_COPY.waitIngredient(3, 'Cherries', 'pack') === 'Waiting: needs 3 more Cherries in your pack' },
      { say: 'asks for a working one', ok: () => says(RULES, "an(cls, 'working')") },
      { say: 'set it down in your house', ok: () => CRAFTYBOT_COPY.waitMachinePack('a Woodworker') === 'Waiting: set me down in your house to use a Woodworker' },
      { say: 'Queue: 40 items. Install a Plain Crystal to double it.', ok: () => CRAFTYBOT_COPY.queueHint(startQueue()) === 'Queue: 40 items. Install a Plain Crystal to double it.' },
      { say: CRAFTY_QUESTS[CRAFTY_QUEST_ONE].title, ok: () => CRAFTY_QUESTS[CRAFTY_QUEST_ONE].requirements.length === 3 && says(FEATURE, 'craftyQuestToOffer(engine.questState, { owned: bot.owned })') },
      { say: CRAFTY_QUESTS[CRAFTY_QUEST_TWO].title, ok: () => CRAFTY_QUESTS[CRAFTY_QUEST_TWO].prereqQuests.includes(CRAFTY_QUEST_ONE) },
      { say: 'a little of Alph\'s favor, once', ok: () => Object.values(CRAFTY_QUESTS).every((q) => q.rewards.favor[0].giant === 'alph' && !q.isRepeatable && !q.rewards.currants) },
    ],
  };
}

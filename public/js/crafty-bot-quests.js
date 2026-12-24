/**
 * The Crafty Bot's own quests (ours; Austin 2026-12-19, Explainer dec-19-crafty-bot-polish call 3: "Maybe a
 * quest or 2 to properly explain how it works"; report #1566: "having a guide or quest around using it would
 * probably be a good thing"). Rules only: no Pixi, no DOM.
 *
 * What Glitch had: no quest for the Crafty Bot at all. It came in the last weeks ("Special 'End-of-Ur'
 * delivery", butler_box.js) with its job panel and nothing that explained it, and the rule players trip on
 * most was never said anywhere (npc_crafty_bot.js getIngredientSource: set down it reads the house, carried
 * it reads the pack; #85, #753). Ours since #1628 (Austin 2026-12-20, call 198 B) reads both, the house first.
 *
 * Ours (inventions crafty-bot-quests): two short quests the bot itself offers once you own it
 * (features/craftybot-feature.js offers them, in the bot's voice: "All hail the Craftybot." and "Am I
 * standing there looking like a goof?" are Tiny Speck's lines for it):
 *  1. Crafty Beginnings: set the bot down in your house, give it a job it can start, Collect what it makes.
 *  2. Pockets and Pebbles (after 1): have it make something while it rides in your pack, and have it crush a
 *     rock into elements. Its words teach where it looks (house first, then pack) and the whole-rock crushing (#1566).
 * They live in the quest catalog like Keep It Fresh (js/refrigerator.js) and Tunes for Crabs
 * (js/vine-radio.js): the quest log shows them, quest-offers.js counts their steps (each counter is the
 * event the feature passes to engine.achievement) and turns them in by themselves with their rewards, once:
 * not repeatable, so acceptOffer refuses a done one and completeQuest pays only an active one.
 * `custom: true`: the familiar never offers them (quest-offers.js eligibleTrigger); their own module does.
 * Rewards are iMG, mood, energy and a little of Alph's favor (Alph, the Giant of making things), like
 * Glitch's first-tool quests (get_first_tool: 100 iMG, 20 mood). No currants or items: those the site's
 * ledger credits only for the quests in its economy table, and these need no change there.
 */
import { questScheduledOpen, questScheduleNow } from './quest-schedule.js?v=12be9cf7';

export const CRAFTY_QUEST_ONE = 'craftybot_beginnings';
export const CRAFTY_QUEST_TWO = 'craftybot_pockets_and_pebbles';
export const CRAFTY_QUEST_IDS = Object.freeze([CRAFTY_QUEST_ONE, CRAFTY_QUEST_TWO]);

/** The events the feature passes to engine.achievement; each is its step's counter (quest-offers eventCounters). */
export const CRAFTY_QUEST_EVENTS = Object.freeze({
  setDownHome: 'craftybot_set_down_home',
  jobReady: 'craftybot_job_ready',
  collected: 'craftybot_collected',
  madeInPack: 'craftybot_made_in_pack',
  rockCrushed: 'craftybot_rock_crushed',
});

const BASE = Object.freeze({
  prereqQuests: Object.freeze([]),
  isJob: false,
  autoComplete: false,
  isRepeatable: false,
  isEmergency: false,
  isMultiplayer: false,
  hideQuestlog: false,
  familiarTurnin: false,
  silentComplete: false,
  showAlert: false,
  prerequisites: Object.freeze([]),
  endNpcs: Object.freeze([]),
  locations: Object.freeze([]),
  instanced: false,
  needsStart: false,
  hasCanOffer: false,
  offerTriggers: Object.freeze([]),
  solo: true,
  custom: true,
  ours: true,
});

const step = (id, name, desc, type = 'counter') => Object.freeze({ id, type, name, num: 1, classId: 'npc_crafty_bot', desc });

export const CRAFTY_QUESTS = Object.freeze({
  [CRAFTY_QUEST_ONE]: Object.freeze({
    ...BASE,
    classTsid: CRAFTY_QUEST_ONE,
    title: 'Crafty Beginnings',
    desc: 'Set your Crafty Bot down in your house, give it a job it can start right away, then Collect what it makes. Set down, it looks in your house first (the floor, cabinets and display boxes), then in your pack.',
    offer: 'Beep boop! Hello, new boss. I am your Crafty Bot, and I am VERY good at making things.<split butt_txt="Prove it." />Ha! First, set me down inside your house. When I stand in your house I look there first: the floor, your cabinets and your display boxes. Then I reach into your pack for the rest!<split butt_txt="Got it. Then what?" />Then give me a job I can start right away, and Collect what I make. Easy peasy, lemon squeezy.',
    acceptLabel: 'Easy peasy!',
    completion: 'Look at you, a natural! Remember: I look in your house first, then your pack. Mostly I just look handsome.',
    requirements: Object.freeze([
      step('cbq1', CRAFTY_QUEST_EVENTS.setDownHome, 'Set your Crafty Bot down in your house', 'flag'),
      step('cbq2', CRAFTY_QUEST_EVENTS.jobReady, 'Give it a job it can start right away'),
      step('cbq3', CRAFTY_QUEST_EVENTS.collected, 'Collect what it made'),
    ]),
    rewards: Object.freeze({ xp: 100, mood: 20, energy: 20, favor: Object.freeze({ 0: Object.freeze({ giant: 'alph', points: 10 }) }) }),
    offerNote: 'ours (Explainer dec-19-crafty-bot-polish call 3): the Crafty Bot offers it once you own one',
  }),
  // #1617: the bot has no crush-only job (catalog_craftytasking.js has no element specs, so the Grinder lists
  // only Barnacle Talc); it crushes a rock only inside a job that needs elements (craftybot.js elementSpec).
  // Humbabol (Test Tube: 1 Blue, 5 Shiny) crushes one Sparkly (6 Shiny, 4 Blue, 5 Red, 1 Green).
  // #1620: cbq5 counts every Crafty Bot craft step whose tool verb is crush (craftybot.js doCraft world.crushed),
  // and Barnacle Talc's is too (catalog_craftytasking.js barnacle_talc tool verb crush, the Grinder's only
  // spec), so the step names it as the easy way. GSJS has no Crafty Bot quest to compare with.
  [CRAFTY_QUEST_TWO]: Object.freeze({
    ...BASE,
    classTsid: CRAFTY_QUEST_TWO,
    title: 'Pockets and Pebbles',
    desc: 'Have your Crafty Bot make something while it rides in your pack, and have it crush a rock into elements. Carried, it looks in your pack, and in your house too while you stand in it. It only crushes a rock on the way to a job that needs elements: give it a job like Humbabol (a Test Tube compound you have found), with a Test Tube, a Grinder and a Sparkly where it looks. Barnacle Talc counts too, and is the easy one: a Grinder and a Barnacle.',
    offer: 'Psst. Boss. Want to know my secret?<split butt_txt="Always." />When you carry me in your pack, I look in your pack. Walk me into your house and I look there too, house first. I borrow your tools and leave them right where they were. I am a robot, not a magician.<split butt_txt="Good to know." />I can also crush rocks into elements, but only on the way to a job that needs them. Give me a job like Humbabol, with a Test Tube, a Grinder and a Sparkly where I look, and I crush the rock first. A whole rock makes lots of elements, so I tell you what is left over before I start. Try both and I will owe you one.',
    acceptLabel: 'You are on!',
    completion: 'Pack, house, rocks, elements: you know all my secrets now. Well. Most of them.',
    requirements: Object.freeze([
      step('cbq4', CRAFTY_QUEST_EVENTS.madeInPack, 'Have it make something in your pack'),
      step('cbq5', CRAFTY_QUEST_EVENTS.rockCrushed, 'Have it crush something with a Grinder: Barnacle Talc, or a job that needs elements, like Humbabol'),
    ]),
    prereqQuests: Object.freeze([CRAFTY_QUEST_ONE]),
    rewards: Object.freeze({ xp: 150, mood: 30, energy: 30, favor: Object.freeze({ 0: Object.freeze({ giant: 'alph', points: 15 }) }) }),
    offerNote: 'ours (Explainer dec-19-crafty-bot-polish call 3): the Crafty Bot offers it after Crafty Beginnings',
  }),
});

/** Merge the Crafty Bot quests into the quest catalog (js/content-catalogs.js), leaving quests.json Tiny Speck's. */
export function withCraftyBotQuests(catalog) {
  if (!catalog || typeof catalog !== 'object' || CRAFTY_QUEST_IDS.every((id) => catalog[id])) return catalog;
  const out = { ...catalog };
  for (const id of CRAFTY_QUEST_IDS) if (!out[id]) out[id] = JSON.parse(JSON.stringify(CRAFTY_QUESTS[id]));
  return out;
}

/**
 * PURE: the Crafty Bot quest to offer now, or null. Only to an owner of the bot; one at a time (none while
 * either runs); the second only once the first is done; a done quest never again (not repeatable).
 */
export function craftyQuestToOffer(questState, { owned = false, now = questScheduleNow() } = {}) {
  if (!owned || !questState) return null;
  // Austin 2026-12-19 (js/quest-schedule.js): new quests open a week or so apart.
  const open = (id) => questScheduledOpen(id, now);
  const done = new Set(Array.isArray(questState.completed) ? questState.completed : []);
  const active = questState.active || {};
  if (CRAFTY_QUEST_IDS.some((id) => active[id])) return null;
  if (!done.has(CRAFTY_QUEST_ONE)) return open(CRAFTY_QUEST_ONE) ? CRAFTY_QUEST_ONE : null;
  if (!done.has(CRAFTY_QUEST_TWO)) return open(CRAFTY_QUEST_TWO) ? CRAFTY_QUEST_TWO : null;
  return null;
}

/**
 * Craftybot: Tiny Speck's crafting robot (items/npc_crafty_bot.js, the step
 * planner in utils/craftytasking.js, the static recipe trees in
 * items/catalog_craftytasking.js, the job panel in the client's
 * port/CraftyDialog.as + port/CraftyManager.as + view/ui/craftybot/*).
 *
 * This module is the pure rules port: no Pixi, no DOM. The feature
 * (js/features/craftybot-feature.js) owns the world, the panel and the clock.
 *
 * Shape of the source, kept here:
 *  - A queue of jobs (one per item class). Each job holds a `craft_sequence`
 *    built by craftytasking_build_sequence from the item's static spec and
 *    what the bot's ingredient source holds right now: fetch_ingredient,
 *    fetch_tool, craft, fetch_machine, use_machine, and a final
 *    craft_complete step.
 *  - The ingredient source is where the bot stands: the location (items on
 *    the floor and in storage boxes, the bot walks to each at 70 px/s) or the
 *    owner's pack (no walking, no machines).
 *  - Steps run on named server timers (apiSetTimerX). Here every timer is a
 *    { at, arg } row in bot.timers and `advanceCraftybot(bot, now, world)`
 *    fires them in time order, so the bot keeps working while the player is
 *    away and catches up on the next visit.
 *  - Fuel: max 3000, 500 per Fuel Cell; every step with a fuel_cost burns it,
 *    and an empty tank halts the job. Crystals: 3 of 9 slots installed;
 *    queue size 5 x 2^crystals; each crafted item burns one of the current
 *    crystal's 1000 hit points, and a burnt-out crystal is gone.
 *  - Crafted items wait in the job's 'complete' holder until Collect puts
 *    them in the pack.
 *
 * The world adapter (`world`) answers for the source:
 *   inLocation                      boolean: set down (it walks; machines and auto refuel work)
 *   places                          'house or pack' | 'Tower or pack' | 'pack': where it reads (#1628, for the waiting lines)
 *   count(cls, { toolWear })        items available (tools: working, with toolWear points left)
 *   find(cls, { toolWear })         { id, x } of the nearest usable stack, SDBs first, the house before
 *                                   the pack (#1628), or null
 *   take(id, cls, n)                -> n actually taken from that stack, or -1: asked of the realtime
 *                                   server (a shared floor stack, G1316); fetchAnswered brings the answer
 *   wear(cls, n)                    -> { broke } tool wear on the tool class
 *   drop(cls, n, x)                 location: ground stack at x; pack: into the pack
 *   give(cls, n)                    collected items into the owner's pack
 *   imagination(n)                  iMG to the owner (dispersed elements)
 *   say(text, ms), prompt(text), sound(key), overlay(cls)   presentation (optional)
 *   fuelCell()                      { id, x } of a Fuel Cell in the location, or null
 *   queueDone()                     the last job of the queue just finished (#753, ours; optional)
 *   crushed(rock, n)                n rocks just crushed into elements (the Crafty Bot quests, ours; optional)
 */

/** npc_crafty_bot.js classProps / initInstanceProps. */
export const CRAFTYBOT = Object.freeze({
  CLASS: 'npc_crafty_bot',
  MAX_FUEL: 3000,
  START_FUEL: 3000,
  FUEL_PER_CELL: 500,
  START_CRYSTALS: 3,
  CRYSTAL_SLOTS: 9,
  CRYSTAL_HIT_POINTS: 1000,
  BASE_QUEUE: 5,
  WALK_SPEED: 70, // npc_walk_speed, px/s (base_speed / time_multiplier)
  TIME_MULTIPLIER: 1,
  FETCH_REACH: 50, // moveToTarget: walk when the item is more than 50 px away
  MACHINE_REACH: 100,
  COLLAPSE_MS: 3400,
  EXPAND_MS: 2600,
  CRAFT_END_MS: 2000,
  IDLE_TO_SLEEP_MS: 3 * 60 * 1000,
  PEEK_GAP_MS: 10 * 1000,
  PEEK_MS: 5 * 1000,
  REBUILD_AFTER_ADD_MS: 2000, // onContainerItemAdded: craftSequenceRebuildAll
  RESCAN_AFTER_ADD_MS: 3000, //                       queueSetActive(0)
  BOX_OFFSET_X: -124, // location.js: butler_box at magic_rock.x - 124
  OPEN_DELAY_MS: 750, // butler_box open: createCraftybot after 750 ms
  MAX_QUANTITY: 999, // CraftyJobDetailsUI.MAX_QUANTITY
  ELEMENT_TOOL: 'ore_grinder|grand_ol_grinder',
});

export const ELEMENTS = Object.freeze(['element_green', 'element_red', 'element_blue', 'element_shiny']);
const ELEMENT_SET = new Set(ELEMENTS);

const fuelNum = (n) => Math.max(0, Math.round(Number(n) || 0)).toLocaleString('en-US');

/** Recovered copy (npc_crafty_bot.js, location.js/player.js, butler_box.js, the client). */
export const CRAFTYBOT_COPY = Object.freeze({
  created: 'All hail the Craftybot.',
  outOfFuel: 'Your Crafty Bot has run out of fuel. All active jobs have been halted.',
  crystalInstalled: 'The Crystal has been installed into the Crafty Bot',
  crystalBurnt: 'A crystal has burnt out.',
  brokeTool: 'Oops, I broke it.',
  noMachinesInPack: "I can't use machines while I'm in your pack.",
  notYours: "This isn't your Crafty Bot.",
  noCrystals: "You don't have any Crystals.",
  crystalsFull: 'No more Crystals can be installed.',
  noFuelCells: "You don't have any fuel cells.",
  fuelFull: 'No more fuel is needed.',
  promptTitle: 'From Crafty-bot',
  // #753 (ours, Austin 2026-11-27): Glitch never said when the queue was done; one feed line when it is.
  queueDone: 'All done! Your jobs are ready to collect.',
  haltedStep: "You'll need more fuel to continue this job.",
  // #1143 (ours): what a job halted for fuel waits for, in the status bar and on the halted step.
  haltedFuel: (need) => `Job Halted: needs ${fuelNum(need)} fuel`,
  haltedStepFuel: (need, fuel) => `This step needs ${fuelNum(need)} fuel and the tank has ${fuelNum(fuel)}. Add Fuel Cells and I'll carry on.`,
  noQueue: 'Craftybot isn’t working on anything right now.',
  noQueueCta: 'Why not give it a job to do?',
  queueFull: "Your Craftybot's queue is full!",
  removeActive: "Your Craftybot is still working on this job and if you remove it now it will drop what it's doing and lose any ingredients that may be in processing. This ok with you?",
  removeAll: 'You sure you want to remove this job?',
  crystalsTip: 'Crystals affect Craftybot’s capacity',
  idleStatus: 'Just hanging out',
  defaultStatus: 'Confabulating thingies',
  // Ours: Glitch gave no words where the bot could not be dropped (canDrop 729-735 hid the verb).
  // I755 (ours): and inside your Tower, on a finished floor.
  dropOutside: 'You can only put your Crafty Bot down inside your house or your Tower.',
  dropUnfinished: 'This floor is still being built. Put your Crafty Bot down on a finished one.',
  towerGone: 'Your Tower floor is gone, so your Crafty Bot went back to your house with everything it had.',
  // #753 (ours, Austin 2026-11-28): the job panel says where the bot looks, so its Missing lines make sense.
  // #1628 (ours, Austin 2026-12-20, call 198 B): set down, or carried in your house, it reads the house and the
  // pack together, the house first. Glitch's read one place (npc_crafty_bot.js getIngredientSource 1947-1953).
  looksInHouse: 'Looking in your house and pack',
  // I755 (ours): the Tower is a place of its own, as the house is.
  looksInTower: 'Looking in your Tower and pack',
  looksInPack: 'Looking in your pack',
  looksInHouseTip: 'It uses what is in your house first (the floor, cabinets and display boxes), then what is in your pack.',
  looksInTowerTip: 'It uses what is in your Tower first (the floors, cabinets and display boxes), then what is in your pack.',
  looksInPackTip: 'It uses what is in your pack. Carry it into your house and it looks there too.',
  // #1566 (ours, Austin 2026-12-19): Glitch put the overflow down without a word (inc_items.js createItem).
  overflowFeet: (n, label) => `${n} ${label} didn't fit in your pack, so ${n === 1 ? 'it' : 'they'} went on the ground at your feet.`,
  // Ours (Austin 2026-12-19, Explainer dec-19-crafty-bot-polish call 1): Glitch listed a crush as "Craft 20 Red
  // Elements, 4 Blue ..." with the grinder's icon and never said a whole rock goes, or what is left over.
  crushLine: (rocks, rockName, makes) => `Crush ${fuelNum(rocks)} ${rockName} (makes ${makes})`,
  leftOver: (list, pack, home = 'house') => `Left over: ${list}. ${pack ? 'They go back in your pack.' : `In your ${home} I turn them into iMG.`}`,
  // Ours (call 2): what a job that cannot start waits for, and where the bot looks for it (#964: "doesn't
  // give any other information as to what it needs"). Glitch's status read "Waiting" or nothing.
  waitTool: (what, place) => `Waiting: needs ${what} in your ${place}`,
  waitMachinePack: (what) => `Waiting: set me down in your house to use ${what}`,
  waitIngredient: (n, name, place) => `Waiting: needs ${fuelNum(n)} more ${name} in your ${place}`,
  waitPaused: 'Paused',
  // Ours (call 5, #730): the footer says what a Plain Crystal does (Glitch: only the crystals' tooltip).
  // queueSizeMax: 5 doubled per crystal, so the first crystal makes room for 10.
  queueHint: (max) => (max > 0
    ? `Queue: ${fuelNum(max)} items. Install a Plain Crystal to double it.`
    : `Queue: 0 items. Install a Plain Crystal to make room for ${CRAFTYBOT.BASE_QUEUE * 2}.`),
  tooltips: {
    install_crystal: 'Install a crystal to increase the queue size',
    kick: 'Am I standing there looking like a goof?',
    pickup: 'Put it in your pack',
    drop: 'Drop it on the ground',
    craft: 'Start crafting an item',
    refuel: 'Add more fuel. Current level: $fuel_level/$max_fuel',
  },
});

/** butler_box.js conversation_run_read_label_craftybot (Special 'End-of-Ur' delivery). */
export const CRAFTYBOT_BOX = Object.freeze({
  CLASS: 'butler_box',
  label: 'Special One-Time Delivery',
  description: 'Special delivery, just for you! Whatever could it be?',
  beats: [
    { text: "Special 'End-of-Ur' delivery.", response: 'Oh, great. What is it?' },
    { text: 'Well someone in Ur has been busy working on this for what feels like forever.', response: 'Uh ok, what is it?' },
    { text: "Figured since the end of Ur was nigh, we'd just cobble some together and let you play with one.", response: 'Cobble together what?' },
    { text: "It might not be perfect, and might need the occasional 'Kick' to get it back in commision.", response: 'Seriously, what is it?' },
    { text: 'Just open this box to let him loose.', response: '...' },
  ],
});

/**
 * #1817: upgraded tools that substitute for their base tool in any Craftybot step
 * (catalog_craftytasking.js listed ore_grinder|grand_ol_grinder on element crushing but only
 * spindle on thread spinning, even though splendid_spindle spins thread identically).
 */
export const TOOL_ALTERNATIVES = Object.freeze({
  spindle: 'spindle|splendid_spindle',
  ore_grinder: 'ore_grinder|grand_ol_grinder',
});

export function expandToolAlternatives(classTsid) {
  const parts = String(classTsid || '').split('|').filter(Boolean);
  const out = [];
  for (const part of parts) {
    const expanded = TOOL_ALTERNATIVES[part] ? TOOL_ALTERNATIVES[part].split('|') : [part];
    for (const t of expanded) if (!out.includes(t)) out.push(t);
  }
  return out;
}

let SPECS = {};

/** Install the generated catalog (assets/content/craftybot-specs.json `specs`). */
export function setCraftybotSpecs(specs) {
  SPECS = specs && typeof specs === 'object' ? specs : {};
}

export function craftybotSpec(cls) {
  return SPECS[cls] || null;
}

export function craftybotSpecCount() {
  return Object.keys(SPECS).length;
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

function int(v, d = 0) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : d;
}

function cleanCls(v) {
  return String(v || '').replace(/[^a-zA-Z0-9_|:-]/g, '');
}

function cleanHolder(h) {
  const out = {};
  if (!h || typeof h !== 'object') return out;
  for (const [cat, rows] of Object.entries(h)) {
    if (!rows || typeof rows !== 'object') continue;
    const clean = {};
    for (const [cls, row] of Object.entries(rows)) {
      const c = cleanCls(cls);
      const n = int(row?.count);
      if (!c || n <= 0) continue;
      clean[c] = { count: n };
      if (row?.tsid && typeof row.tsid === 'object') clean[c].tsid = { ...row.tsid };
    }
    out[String(cat).replace(/[^a-z]/g, '') || 'general'] = clean;
  }
  return out;
}

export function createCraftybotState(seed = {}) {
  return normalizeCraftybotState(seed);
}

/** The home's two buildings it can stand in: the house ('interior') and, I755 (ours), the Tower. */
export const CRAFTYBOT_ROOMS = Object.freeze(['interior', 'tower']);

/** The highest floor of a building: G1249, the house's 0 to 2 (home_limits MAX_FLOORS 3); the Tower's 0 to 8 (tower.js MAX_FLOORS 9). */
export function clampBotFloor(where, floor) {
  return CRAFTYBOT_ROOMS.includes(where) ? Math.max(0, Math.min(where === 'tower' ? 8 : 2, int(floor))) : 0;
}

/**
 * { where, floor } from a save. I755: a bot in the Tower is saved as standing on the house's ground floor with
 * `tower` beside it, its floor there. A game from before the Tower knows only the house: it finds the bot in the
 * house with all it holds, and the save it writes has it there. Read any other way it would stand on the street.
 */
function standsAt(s) {
  if ((s.where === 'interior' && Number.isInteger(s.tower) && s.tower >= 0) || s.where === 'tower') {
    return { where: 'tower', floor: clampBotFloor('tower', s.where === 'tower' ? s.floor : s.tower) };
  }
  const where = ['street', 'interior', 'pack'].includes(s.where) ? s.where : 'street';
  return { where, floor: clampBotFloor(where, s.floor) };
}

/** The persistent bot (npc_crafty_bot instance props + the queue DC). */
export function normalizeCraftybotState(seed = {}) {
  const s = seed && typeof seed === 'object' ? seed : {};
  const bot = {
    version: 1,
    owned: s.owned === true,
    boxRead: s.boxRead === true,
    ...standsAt(s),
    x: Number.isFinite(Number(s.x)) ? Number(s.x) : 0,
    dir: s.dir === 'right' ? 'right' : 'left',
    fuel: Math.max(0, Math.min(CRAFTYBOT.MAX_FUEL, Number.isFinite(Number(s.fuel)) ? Number(s.fuel) : CRAFTYBOT.START_FUEL)),
    crystals: Math.max(0, Math.min(CRAFTYBOT.CRYSTAL_SLOTS, s.crystals == null ? CRAFTYBOT.START_CRYSTALS : int(s.crystals))),
    slots: CRAFTYBOT.CRYSTAL_SLOTS,
    crystalHp: Math.max(0, s.crystalHp == null ? CRAFTYBOT.CRYSTAL_HIT_POINTS : int(s.crystalHp)),
    queue: [],
    active: s.active == null ? undefined : int(s.active),
    iterator: Number(s.iterator) || 0,
    crafting: s.crafting === true,
    craftState: typeof s.craftState === 'string' ? s.craftState : 'idle',
    anim: typeof s.anim === 'string' ? s.anim : 'idle0',
    animAt: Number(s.animAt) || 0,
    collapsed: s.collapsed === true,
    walkTarget: s.walkTarget === 'craft' || s.walkTarget === 'machine' ? s.walkTarget : null,
    moveTarget: s.moveTarget ? String(s.moveTarget) : null,
    move: s.move && Number.isFinite(Number(s.move.toX)) ? {
      fromX: Number(s.move.fromX) || 0,
      toX: Number(s.move.toX),
      startAt: Number(s.move.startAt) || 0,
      endAt: Number(s.move.endAt) || 0,
    } : null,
    refuelling: s.refuelling === true,
    // G1316 fourth review: the job and step a walk was started for ({ item, seq }), or null.
    walkFor: s.walkFor && cleanCls(s.walkFor.item) && s.walkFor.seq != null ? { item: cleanCls(s.walkFor.item), seq: int(s.walkFor.seq) } : null,
    // G1316: the shared floor take the server is weighing ({ id, cls, item, seq } or { id, fuel }), or null.
    awaiting: null,
    craftingTool: s.craftingTool ? cleanCls(s.craftingTool) : null,
    timers: {},
    timerSeq: int(s.timerSeq, 0),
    lastPeek: Number(s.lastPeek) || 0,
    clock: Number(s.clock) || 0,
    dropped: {},
    stats: {
      crafted: int(s.stats?.crafted),
      crystalsBurnt: int(s.stats?.crystalsBurnt),
      fuelUsed: int(s.stats?.fuelUsed),
      kicks: int(s.stats?.kicks),
    },
  };
  for (const [name, t] of Object.entries(s.timers || {})) {
    if (!t || !Number.isFinite(Number(t.at))) continue;
    bot.timers[name] = { at: Number(t.at), arg: t.arg ?? null, seq: int(t.seq) };
  }
  for (const row of Array.isArray(s.queue) ? s.queue : []) {
    const item = cleanCls(row?.item);
    const count = int(row?.count);
    if (!item || count <= 0) continue;
    bot.queue.push({
      item,
      count,
      crafted: Math.max(0, int(row.crafted)),
      paused: row.paused === true,
      locked: row.locked === true,
      halted: row.halted === true,
      iterator: Number(row.iterator) || null,
      holder: cleanHolder(row.holder),
      seq: Array.isArray(row.seq) ? row.seq : [],
      activeSeq: row.activeSeq == null ? undefined : int(row.activeSeq),
      ingredients: row.ingredients || {},
      missing_ingredients: row.missing_ingredients || {},
      tools: row.tools || {},
      missing_tools: row.missing_tools || {},
    });
  }
  if (bot.active != null && (bot.active < 0 || bot.active >= bot.queue.length)) bot.active = bot.queue.length ? 0 : undefined;
  // G1316: a take the server was asked for does not outlive the page (its answer, if any, reaches the
  // pack through the site's list): the step it waited in runs again.
  // A save from before this repair may hold a bot crafting with nothing scheduled (unstall below),
  // or one idle behind a finished job with work to do: it looks over its queue again after a load.
  if (!unstall(bot) && bot.owned && !bot.crafting && !bot.timers.rescan && bot.queue.some((row, qi) => runnable(bot, qi))) {
    bot.timerSeq += 1;
    bot.timers.rescan = { at: bot.clock + CRAFTYBOT.RESCAN_AFTER_ADD_MS, arg: null, seq: bot.timerSeq };
  }
  return bot;
}

/**
 * G1316 review (2026-11-27): a job under way whose next step nothing will ever run. A fetch that
 * arrives where its stack no longer is (picked up by someone while the bot walked, or a reload whose
 * shared floor is not listed yet) took 0 and stopped there with crafting set (onDonePathing, as the
 * source's `if (!pickup_count) return false` did: Glitch's bot then waited for a Kick), and so did a
 * machine gone before its fetch (doFetchMachine). The rescan skips a crafting bot, so it hung for good,
 * across reloads. Ours: the step it was in runs again a second later (it fetches from what is there, or
 * moves on and lets the job go idle until something new comes). Only a take the server is weighing
 * (awaiting) waits with nothing scheduled.
 */
function stalled(bot) {
  const row = activeRow(bot);
  if (!bot.crafting || bot.awaiting || !row || row.activeSeq == null || row.paused || row.locked || row.halted) return false;
  for (const [name, t] of Object.entries(bot.timers)) {
    if (name === 'craftStep' || name === 'arrive' || name === 'queueIterate') return false;
    if (name === 'setState' && t.arg !== 'sleep') return false;
  }
  return true;
}

function unstall(bot) {
  if (!stalled(bot)) return false;
  setTimer(bot, 'craftStep', 1000, activeRow(bot).activeSeq);
  return true;
}

export function serializeCraftybotState(bot) {
  const out = JSON.parse(JSON.stringify(bot));
  // I755: in the Tower (standsAt): an older game reads it as standing in the house.
  if (out.where === 'tower') Object.assign(out, { where: 'interior', floor: 0, tower: clampBotFloor('tower', bot.floor) });
  return out;
}

/* ------------------------------------------------------------------ */
/* Timers (apiSetTimerX / apiCancelTimer)                              */
/* ------------------------------------------------------------------ */

function setTimer(bot, name, ms, arg = null) {
  bot.timerSeq += 1;
  bot.timers[name] = { at: bot.clock + Math.max(0, ms), arg, seq: bot.timerSeq };
}

function cancelTimer(bot, name) {
  delete bot.timers[name];
}

/* ------------------------------------------------------------------ */
/* Queue size, holders                                                  */
/* ------------------------------------------------------------------ */

/** queueSizeMax: 5 doubled per installed crystal; no crystals, no queue. */
export function queueSizeMax(bot) {
  const n = int(bot.crystals);
  if (n === 0) return 0;
  let max = CRAFTYBOT.BASE_QUEUE;
  for (let i = 0; i < n; i += 1) max *= 2;
  return max;
}

export function queueSize(bot) {
  return bot.queue.reduce((sum, row) => sum + row.count, 0);
}

function holding(bot, qi, cls, holder = 'general') {
  return bot.queue[qi]?.holder?.[holder]?.[cls]?.count || 0;
}

function hold(bot, qi, cls, count, holder = 'general', tsid = null) {
  const row = bot.queue[qi];
  if (!row) return;
  row.holder ||= {};
  row.holder[holder] ||= {};
  row.holder[holder][cls] ||= { count: 0 };
  row.holder[holder][cls].count += count;
  if (tsid) {
    row.holder[holder][cls].tsid ||= {};
    row.holder[holder][cls].tsid[tsid] = 1;
  }
}

function unhold(bot, qi, cls, count, holder = 'general', tsid) {
  const h = bot.queue[qi]?.holder?.[holder]?.[cls];
  if (!h || !h.count) return 0;
  const removed = h.count - count < 0 ? h.count : count;
  h.count -= removed;
  if (tsid != null && h.tsid) delete h.tsid[tsid];
  if (h.count <= 0) delete bot.queue[qi].holder[holder][cls];
  return removed;
}

/* ------------------------------------------------------------------ */
/* utils/craftytasking.js: the planner                                  */
/* ------------------------------------------------------------------ */

/** craftytasking_get_required_rocks_for_elements. */
function requiredRocks(req, active, rockLeft, shinyM, blueM, redM, greenM) {
  let rockUsed = 0;
  if (req[active] > 0) {
    let m = shinyM;
    if (active === 'element_blue') m = blueM;
    if (active === 'element_red') m = redM;
    if (active === 'element_green') m = greenM;
    const rockRequired = Math.ceil(req[active] / m);
    rockUsed = Math.min(rockLeft, rockRequired);
    if (rockUsed > 0) {
      req.element_shiny -= rockUsed * shinyM;
      req.element_blue -= rockUsed * blueM;
      req.element_red -= rockUsed * redM;
      req.element_green -= rockUsed * greenM;
    }
  }
  return rockUsed;
}

/**
 * craftytasking_get_build_element_spec: crush the fewest expensive rocks in
 * the source's order (sparkly -> shiny; beryl -> blue, red; dullite -> green,
 * red; beryl -> green, blue; sparkly -> green, red, blue).
 */
export function elementSpec(world, requiredElements) {
  const req = { element_shiny: 0, element_green: 0, element_blue: 0, element_red: 0, ...requiredElements };
  const left = { sparkly: world.count('sparkly'), beryl: world.count('beryl'), dullite: world.count('dullite') };
  const used = { sparkly: 0, beryl: 0, dullite: 0 };
  const run = (el, rock, s, b, r, g) => {
    used[rock] += requiredRocks(req, el, left[rock] - used[rock], s, b, r, g);
  };
  run('element_shiny', 'sparkly', 6, 4, 5, 1);
  run('element_blue', 'beryl', 0, 4, 20, 2);
  run('element_red', 'beryl', 0, 4, 20, 2);
  run('element_green', 'dullite', 0, 0, 5, 8);
  run('element_red', 'dullite', 0, 0, 5, 8);
  run('element_green', 'beryl', 0, 4, 20, 2);
  run('element_blue', 'beryl', 0, 4, 20, 2);
  run('element_green', 'sparkly', 6, 4, 5, 1);
  run('element_red', 'sparkly', 6, 4, 5, 1);
  run('element_blue', 'sparkly', 6, 4, 5, 1);
  const out = { required_ingredients: {}, ingredients: [] };
  for (const el of ['element_shiny', 'element_blue', 'element_red', 'element_green']) {
    if (req[el] > 0) out.required_ingredients[el] = req[el];
  }
  const rows = [
    ['sparkly', 6, 4, 5, 1],
    ['beryl', 0, 4, 20, 2],
    ['dullite', 0, 0, 5, 8],
  ];
  for (const [rock, s, b, r, g] of rows) {
    const n = used[rock];
    if (n <= 0) continue;
    let duration = 2 + 100 + (n < 10 ? n : 10) * 200;
    if (n > 10) duration += (n - 10) * 100;
    out.ingredients.push({
      class_tsid: rock,
      count: n,
      wait_ms: duration,
      sparkly_elements: n * s,
      blue_elements: n * b,
      red_elements: n * r,
      green_elements: n * g,
    });
  }
  return out;
}

/** craftytasking_build_shopping_list_step. */
function shoppingListStep(world, spec, needCount, ignoreSource, list, shopStock, holder) {
  if (needCount <= 0) return;
  const cls = spec.class_tsid;
  let fromSource = 0;
  if (!ignoreSource) {
    if (shopStock[cls] == null) {
      shopStock[cls] = world.count(cls) + (holder[cls]?.count || 0);
    }
    fromSource = Math.min(shopStock[cls], needCount);
  }
  if (spec.ingredients && (ignoreSource || fromSource < needCount)) {
    if (fromSource > 0) {
      shopStock[cls] -= fromSource;
      if (!ELEMENT_SET.has(cls)) list[cls] = (list[cls] || 0) + fromSource;
    }
    const toCraft = needCount - fromSource;
    const perOne = (ing) => ing.count / (spec.count || 1);
    for (const ing of spec.ingredients) {
      shoppingListStep(world, ing, Math.ceil(perOne(ing) * toCraft - 1e-9), false, list, shopStock, holder);
    }
    return;
  }
  if (!ignoreSource && fromSource > 0) shopStock[cls] -= fromSource;
  if (!ELEMENT_SET.has(cls)) list[cls] = (list[cls] || 0) + needCount;
}

/** craftytasking_build_sequence_step. Returns { total, fromSource } for spec. */
function sequenceStep(world, spec, count, ignoreSource, seq, stock, fetchNeed, external, holder) {
  let sourceCount = 0;
  if (!ignoreSource) {
    if (stock[spec.class_tsid] == null) {
      stock[spec.class_tsid] = world.count(spec.class_tsid) + (holder[spec.class_tsid]?.count || 0) + (external[spec.class_tsid] || 0);
    }
    sourceCount = Math.min(stock[spec.class_tsid], count);
    stock[spec.class_tsid] -= sourceCount;
    if (sourceCount >= count) return { total: count, fromSource: count };
    count -= sourceCount;
  }
  const ingredientClass = [];
  const ingredientCount = [];
  let maxCraftable = !spec.ingredients ? 0 : count;
  // #964: a nested spec's ingredient counts are for the whole spec (craftytasking.js 194 builds each
  // ingredient for spec.count), so one of spec takes ing.count / spec.count. Glitch's 1199-1200 multiplied
  // by ing.count again (Plain Crystal asked 7 barnacles a talc, 49 a crystal, and waited for ever); its own
  // ingredient_count (1237) already divides. Our fix of Glitch's bug (tools/inventions/inventions.json).
  const perOne = (ing) => ing.count / (spec.count || 1);
  const childSource = [];
  for (const ing of spec.ingredients || []) {
    const res = sequenceStep(world, ing, Math.ceil(perOne(ing) * count - 1e-9), false, seq, stock, fetchNeed, external, holder);
    childSource.push(res.fromSource);
    maxCraftable = Math.min(maxCraftable, Math.floor(res.total / perOne(ing) + 1e-9));
  }

  let toolClass = '';
  if (spec.tool?.class_tsid && spec.tool.class_tsid !== 'self') {
    // #964: "Grinder or Grand Ol' Grinder": the first alternative the source holds does the job.
    // #1817: Splendid Spindle substitutes for Spindle on thread (and recipes needing thread).
    // Glitch's loop (craftytasking.js 1210-1230) zeroed the count on a missing first choice and never
    // undid it, so a job stalled while the Grand Ol' Grinder sat on the floor (our fix, as above).
    const alts = expandToolAlternatives(spec.tool.class_tsid).map((t) => ({ t, n: world.count(t, { toolWear: spec.tool.tool_wear }) }));
    const found = alts.find((a) => a.n > 0);
    if (!found) maxCraftable = 0;
    for (const { t, n } of found ? [found] : alts) {
      toolClass = t;
      seq.push({
        type: 'fetch_tool',
        can_step: maxCraftable > 0,
        data: { class_id: t, tool_wear: spec.tool.tool_wear, source_count: n, count: 1 },
      });
    }
  }

  // #1143: a machine sub-step needs its machine in the source (like a tool above), and marks it
  // missing when none is there.
  let machineClass = '';
  const machineAlts = spec.machine?.class_tsid
    ? spec.machine.class_tsid.split('|').map((m) => ({ m, n: world.count(m) }))
    : [];
  const machineFound = machineAlts.find((a) => a.n > 0);
  if (spec.machine?.class_tsid) {
    if (!machineFound) maxCraftable = 0;
    machineClass = machineFound ? machineFound.m : machineAlts[0].m;
  }

  // #954: a craft that empties a full jar (spec.full, from recipes.json: Plain Crystal's Firefly Jar of 7,
  // crystallizer.js crystalmalize 287-294, onCrystalizeComplete 393-401) fetches one like a tool, kept,
  // and empties it at the craft (doCraft), as the Make window does (making.js emptyFullInputs).
  const jars = [];
  for (const jar of spec.full || []) {
    const have = world.count(jar.class_tsid, { full: jar.full });
    maxCraftable = Math.min(maxCraftable, Math.floor(have / Math.max(1, jar.count)));
    seq.push({
      type: 'fetch_tool',
      can_step: maxCraftable > 0,
      data: { class_id: jar.class_tsid, full: jar.full, source_count: have, count: 1 },
    });
    jars.push({ class_tsid: jar.class_tsid, full: jar.full, count: Math.max(1, jar.count) });
  }

  if (maxCraftable > 0) {
    (spec.ingredients || []).forEach((ing, idx) => {
      const need = Math.ceil(maxCraftable * perOne(ing) - 1e-9);
      ingredientClass.push(ing.class_tsid);
      ingredientCount.push(need);
      // #1143: sum the source units each runnable branch needs instead of taking Math.min across
      // branches, which shrank a shared leaf (planks in Wall Segment, metal rock in Ace of Spades
      // and Splendid Spindle, cherries in Berry Bowl) down to the smallest single branch.
      const fromSrc = Math.min(childSource[idx] || 0, need);
      if (fromSrc > 0) fetchNeed[ing.class_tsid] = (fetchNeed[ing.class_tsid] || 0) + fromSrc;
    });
  } else {
    for (const ing of spec.ingredients || []) {
      ingredientClass.push(ing.class_tsid);
      ingredientCount.push(0);
    }
  }

  // #1143 / #964: nested specs already multiply tool_wear, energy_cost, fuel_cost and wait_ms by
  // spec.count (utils/craftytasking.js 231-233), so scale by maxCraftable / spec.count (1:1 when
  // spec.count === 1) instead of squaring spec.count (which broke Alchemical Tongs mid-job on Ace
  // of Spades and Splendid Spindle).
  const scale = maxCraftable / (spec.count || 1);

  if (spec.tool?.class_tsid) {
    seq.push({
      type: 'craft',
      can_step: maxCraftable > 0,
      data: {
        class_id: [spec.class_tsid],
        count: [maxCraftable],
        tool: toolClass,
        tool_wear: Math.round((spec.tool.tool_wear || 0) * scale),
        energy_cost: Math.round((spec.energy_cost || 0) * scale),
        fuel_cost: Math.round((spec.fuel_cost || 0) * scale),
        duration: Math.round(spec.tool.wait_ms * scale * CRAFTYBOT.TIME_MULTIPLIER),
        tool_verb: spec.tool.verb || null,
        ingredient_class: ingredientClass,
        ingredient_count: ingredientCount,
        ...(jars.length ? { jars } : {}),
      },
    });
  }

  if (spec.machine?.class_tsid) {
    for (const { m, n } of machineFound ? [machineFound] : machineAlts) {
      seq.push({ type: 'fetch_machine', can_step: maxCraftable > 0, data: { class_id: m, source_count: n, count: 1 } });
    }
    seq.push({
      type: 'use_machine',
      can_step: maxCraftable > 0,
      data: {
        class_id: [spec.class_tsid],
        count: [maxCraftable],
        machine: machineClass,
        energy_cost: Math.round((spec.energy_cost || 0) * scale),
        fuel_cost: Math.round((spec.fuel_cost || 0) * scale),
        recipe_id: spec.recipe_id || null,
        duration: spec.machine.wait_ms * CRAFTYBOT.TIME_MULTIPLIER,
        ingredient_class: ingredientClass,
        ingredient_count: ingredientCount,
      },
    });
  }
  return { total: maxCraftable + sourceCount, fromSource: sourceCount };
}

/**
 * #1143 (ours): Glitch planned each craft or machine step for the whole job at once (craftytasking.js
 * 1258-1299, fuel_cost = spec.fuel_cost * max_count_craftable) and had no rule for a step costing more
 * than the 3,000 tank, so 21+ Wall Segments (150 fuel each) halted for good. A step like that becomes
 * back-to-back crafts of the same thing that each fit a full tank; their counts, ingredients, fuel,
 * energy, wear and time add up to the step's own, so the same fuel makes the same total.
 */
function splitByTank(seq) {
  const out = [];
  for (const step of seq) {
    const d = step.data;
    const n = d?.count?.[0] || 0;
    const fuel = d?.fuel_cost || 0;
    const splittable = (step.type === 'craft' || step.type === 'use_machine') && fuel > CRAFTYBOT.MAX_FUEL
      && n > 1 && d.class_id.length === 1 && !d.jars;
    if (!splittable) {
      out.push(step);
      continue;
    }
    // The cumulative share of a total at unit `at` (rounded), so the pieces sum to the total exactly.
    const share = (total, at) => Math.round((total * at) / n);
    const slice = (total, a, b) => share(total, b) - share(total, a);
    let per = Math.floor((CRAFTYBOT.MAX_FUEL * n) / fuel);
    while (per > 1 && slice(fuel, 0, per) > CRAFTYBOT.MAX_FUEL) per -= 1;
    if (per < 1 || slice(fuel, 0, per) > CRAFTYBOT.MAX_FUEL) {
      out.push(step);
      continue;
    }
    for (let a = 0; a < n; a += per) {
      const b = Math.min(n, a + per);
      const piece = {
        ...d,
        count: [b - a],
        fuel_cost: slice(fuel, a, b),
        energy_cost: slice(d.energy_cost || 0, a, b),
        ingredient_count: d.ingredient_count.map((c) => slice(c, a, b)),
      };
      if (d.tool_wear != null) piece.tool_wear = slice(d.tool_wear, a, b);
      if (step.type === 'craft') piece.duration = slice(d.duration || 0, a, b);
      out.push({ ...step, data: piece });
    }
  }
  return out;
}

/**
 * craftytasking_build_sequence(crafty_bot, spec, count, holder): the job's
 * step list for `count` of spec, against what the source holds now.
 */
export function buildSequence(world, spec, count, holder = {}) {
  const shopping = {};
  const cls = spec.class_tsid;
  const ingredients = {};
  const missingIngredients = {};
  const req = spec.required_ingredients || {};
  const hasElements = Boolean(req.element_green || req.element_red || req.element_blue || req.element_shiny);

  const elementPlan = (n) => {
    if (!hasElements || n <= 0) return null;
    const required = {};
    for (const [k, v] of Object.entries(req)) {
      if (ELEMENT_SET.has(k)) required[k] = v * n;
    }
    return elementSpec(world, required);
  };

  const fullElement = elementPlan(count);
  if (fullElement) {
    for (const row of fullElement.ingredients) shopping[row.class_tsid] = (shopping[row.class_tsid] || 0) + row.count;
    for (const [k, v] of Object.entries(fullElement.required_ingredients)) shopping[k] = (shopping[k] || 0) + v;
  }
  shoppingListStep(world, spec, count * (spec.count || 1), true, shopping, {}, holder);

  const shopHave = {};
  for (const [k, need] of Object.entries(shopping)) {
    let have = world.count(k);
    if (holder[k]) have += holder[k].count;
    shopHave[k] = have;
    if (have < need) missingIngredients[k] = (missingIngredients[k] || 0) + (need - have);
    if (have > 0) ingredients[k] = (ingredients[k] || 0) + have;
  }

  const planFor = (n) => {
    const seq = [];
    const stock = {};
    const fetchNeed = {};
    const external = {};
    for (const [k, need] of Object.entries(shopping)) {
      seq.push({ type: 'fetch_ingredient', can_step: false, data: { class_id: k, count: need, source_count: shopHave[k] } });
    }
    const element = elementPlan(n);
    const crushMade = {};
    if (element) {
      let toolCount = 0;
      for (const t of CRAFTYBOT.ELEMENT_TOOL.split('|')) {
        // The source passes {element_tool_wear: ...}, a key ingredientSourceCountItem never reads,
        // so any grinder counts whatever its wear.
        toolCount = world.count(t);
        if (toolCount > 0) break;
      }
      if (element.ingredients.length > 0) {
        seq.push({ type: 'fetch_tool', can_step: toolCount > 0, data: { class_id: CRAFTYBOT.ELEMENT_TOOL, count: 1, source_count: toolCount } });
      }
      for (const row of element.ingredients) {
        const have = world.count(row.class_tsid) + (holder[row.class_tsid]?.count || 0);
        if (!seq.some((s) => s.type === 'fetch_ingredient' && s.data.class_id === row.class_tsid)) {
          seq.push({ type: 'fetch_ingredient', can_step: false, data: { class_id: row.class_tsid, count: row.count, source_count: have } });
        }
        const canCrush = toolCount > 0 && have >= row.count;
        const els = [];
        const counts = [];
        const add = (key, el) => {
          if (row[key] > 0) {
            els.push(el);
            // The source pushes row[key] * row.count, but row[key] is already the total for
            // row.count rocks, so n rocks would make n times the elements; the remake keeps
            // the grinder's own yield (ore_grinder: beryl 20 red / 4 blue / 2 green a rock).
            counts.push(row[key]);
            if (canCrush) external[el] = (external[el] || 0) + row[key];
          }
        };
        add('sparkly_elements', 'element_shiny');
        add('red_elements', 'element_red');
        add('blue_elements', 'element_blue');
        add('green_elements', 'element_green');
        // Ours (Austin 2026-12-19, Explainer dec-19-crafty-bot-polish call 1): what this crush makes, for the
        // "To make this I'll need to..." line. The same row and counts the craft below holds; a copy that the
        // can't-finish zeroing (craftCount 0) leaves alone, so the line still says what a rock would make.
        const makes = {};
        els.forEach((el, k) => { makes[el] = counts[k]; });
        for (const el of els) crushMade[el] = (crushMade[el] || 0) + makes[el];
        seq.push({
          type: 'craft',
          can_step: canCrush,
          data: {
            class_id: els,
            count: counts,
            tool: CRAFTYBOT.ELEMENT_TOOL,
            energy_cost: 0,
            fuel_cost: 1,
            duration: row.wait_ms * CRAFTYBOT.TIME_MULTIPLIER,
            tool_verb: 'crush',
            ingredient_class: [row.class_tsid],
            ingredient_count: [row.count],
            crush: { rock: row.class_tsid, rocks: row.count, makes },
          },
        });
        if (canCrush) {
          stock[row.class_tsid] = Math.max(0, have - row.count);
          fetchNeed[row.class_tsid] = (fetchNeed[row.class_tsid] || 0) + row.count;
        }
      }
    }
    sequenceStep(world, spec, n, true, seq, stock, fetchNeed, external, holder);
    const last = seq[seq.length - 1];
    const craftCount = last?.data && String(last.data.class_id) === cls ? last.data.count[0] || 0 : 0;
    for (const step of seq) {
      if (step.type !== 'fetch_ingredient') continue;
      const need = fetchNeed[step.data.class_id] || 0;
      if (need > 0 && craftCount > 0) {
        step.data.count = Math.ceil(need - 1e-9);
        step.can_step = step.data.source_count >= step.data.count;
      } else {
        step.can_step = false;
      }
    }
    if (craftCount === 0) {
      // Nothing of the top-level job can finish: keep steps visible for Missing lines, but never run
      // partial sub-steps that would consume ingredients or fuel for 0 output (#1143).
      for (const step of seq) {
        step.can_step = false;
        if (step.type === 'craft' || step.type === 'use_machine') {
          step.data.count = step.data.count.map(() => 0);
          step.data.fuel_cost = 0;
          step.data.energy_cost = 0;
          step.data.duration = 0;
        }
      }
    }
    // Ours (call 1): what the crushing leaves over once the job's own elements are taken: a whole rock's
    // yield (elementSpec, Glitch's order) less the elements the recipe needs for n, never below 0. Loose
    // elements cover only what the rocks do not (elementSpec's required_ingredients), so they leave none.
    const crushLeft = {};
    for (const [el, made] of Object.entries(crushMade)) {
      const left = made - (Number(req[el]) || 0) * n;
      if (left > 0) crushLeft[el] = left;
    }
    return { seq, craftCount, crushLeft };
  };

  let chosen = planFor(count);
  if (chosen.craftCount < count && count > 1) {
    // #1143: when stock covers fewer than `count` on a multi-branch recipe (e.g. planks for 3 of 16
    // Wall Segments), an eager first branch can starve later branches if planned at `count`; binary
    // search the largest complete batch `k` that actually finishes.
    let lo = chosen.craftCount;
    let hi = count - 1;
    let best = lo > 0 ? planFor(lo) : null;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const trial = planFor(mid);
      if (trial.craftCount >= mid) {
        lo = mid;
        best = trial;
      } else {
        hi = mid - 1;
      }
    }
    if (best && best.craftCount > 0) chosen = best;
  }

  const { craftCount, crushLeft } = chosen;
  const seq = splitByTank(chosen.seq);
  const tools = {};
  const missingTools = {};
  const meta = { energy_cost: 0, fuel_cost: 0, duration: 0 };
  for (const step of seq) {
    if (step.type === 'fetch_tool' || step.type === 'fetch_machine') {
      if (!step.data.source_count || step.data.count > step.data.source_count) {
        missingTools[step.data.class_id] = (missingTools[step.data.class_id] || 0) + step.data.count;
      } else {
        tools[step.data.class_id] = (tools[step.data.class_id] || 0) + step.data.count;
      }
    } else if (step.type === 'craft' || step.type === 'use_machine') {
      meta.energy_cost += step.data.energy_cost;
      meta.fuel_cost += step.data.fuel_cost;
      meta.duration += step.data.duration;
    }
  }
  seq.push({
    type: 'craft_complete',
    can_step: true,
    data: {
      class_id: cls,
      count: craftCount,
      ingredients,
      missing_ingredients: missingIngredients,
      tools,
      missing_tools: missingTools,
      energy_cost: meta.energy_cost,
      fuel_cost: meta.fuel_cost,
      duration: meta.duration,
      ...(Object.keys(crushLeft).length ? { crush_left: crushLeft } : {}),
    },
  });
  return seq;
}

/** craftybot_cost: what the job panel shows for a not-yet-queued item ("To make this I'll need to..."). */
export function costCheck(world, cls, count = 1) {
  const spec = craftybotSpec(cls);
  if (!spec) return null;
  const seq = buildSequence(world, spec, count, {});
  const components = [];
  let fuelCost = -1;
  let crushLeft = null;
  for (const step of seq) {
    if (step.type === 'fetch_ingredient' || step.type === 'fetch_tool' || step.type === 'fetch_machine') {
      const missing = Math.max(0, step.data.count - (step.data.source_count || 0));
      components.push({
        type: 'fetch',
        item_classes: [step.data.class_id],
        counts: [step.data.count],
        counts_missing: [missing],
        status_txt: '',
        can_start: true,
        status: missing > 0 ? 'missing' : 'pending',
      });
    } else if (step.type === 'craft' || step.type === 'use_machine') {
      components.push({
        type: 'craft',
        item_classes: step.data.class_id,
        counts: step.data.count,
        counts_missing: [0],
        tool_class: step.data.tool || step.data.machine,
        status_txt: '',
        can_start: true,
        status: 'pending',
        // Ours (call 1): a rock crush says which rock and what it makes.
        ...(step.data.crush ? { crush: step.data.crush } : {}),
      });
    } else if (step.type === 'craft_complete') {
      fuelCost = step.data.fuel_cost;
      crushLeft = step.data.crush_left || null;
    }
  }
  return { item_class: cls, count, fuel_cost: fuelCost, crystal_cost: -1, components, crush_left: crushLeft };
}

/* ------------------------------------------------------------------ */
/* npc_crafty_bot.js: queue                                             */
/* ------------------------------------------------------------------ */

function sequenceStatus(seq) {
  const last = seq[seq.length - 1];
  return last?.data && last.data.count > 0 ? 'craftable' : 'not-craftable';
}

function applyLast(row) {
  const last = row.seq[row.seq.length - 1]?.data || {};
  row.ingredients = last.ingredients || {};
  row.missing_ingredients = last.missing_ingredients || {};
  row.tools = last.tools || {};
  row.missing_tools = last.missing_tools || {};
  row.status = sequenceStatus(row.seq);
}

/** craftSequenceRebuild: skipped while a step is running (any truthy active_sequence_index). */
export function rebuildSequence(bot, world, qi) {
  const row = bot.queue[qi];
  if (!row) return;
  if (row.activeSeq) return;
  const holder = row.holder?.general || {};
  if (row.count - row.crafted > 0) {
    const spec = craftybotSpec(row.item);
    if (spec) row.seq = buildSequence(world, spec, row.count - row.crafted, holder);
  }
  if (row.seq.length) applyLast(row);
}

export function rebuildAll(bot, world) {
  for (let i = 0; i < bot.queue.length; i += 1) rebuildSequence(bot, world, i);
}

export function isCrafting(bot) {
  const row = bot.active != null ? bot.queue[bot.active] : null;
  return Boolean(row && !row.paused && !row.locked && !row.halted && row.activeSeq != null && bot.crafting);
}

function isComplete(bot, qi) {
  const row = bot.queue[qi];
  return Boolean(row) && row.crafted >= row.count;
}

/** queueAdd: grows an existing job or appends a new one; null when the queue is full, -1 for no spec. */
export function queueAdd(bot, world, cls, count) {
  count = Math.min(int(count), queueSizeMax(bot) - queueSize(bot));
  if (count <= 0) return null;
  const at = bot.queue.findIndex((row) => row.item === cls);
  if (at >= 0) {
    bot.queue[at].count += count;
    rebuildAll(bot, world);
    return at;
  }
  const spec = craftybotSpec(cls);
  if (!spec || !spec.ingredients) return -1;
  const seq = buildSequence(world, spec, count, {});
  const row = {
    item: cls,
    count,
    crafted: 0,
    paused: false,
    locked: false,
    halted: false,
    iterator: null,
    holder: {},
    seq,
    activeSeq: undefined,
  };
  applyLast(row);
  bot.queue.push(row);
  queueSetActive(bot, world, bot.queue.length - 1);
  return bot.queue.length - 1;
}

/** craftybot_add: the client sends the desired total for the job. */
export function setJobTotal(bot, world, cls, total) {
  const current = bot.queue.find((row) => row.item === cls)?.count || 0;
  const dif = int(total) - current;
  if (dif > 0) {
    const at = queueAdd(bot, world, cls, dif);
    // Remake: growing a job that already exists rescans the queue at once
    // (queueAdd only rescans for a new job; the source waited for a Kick).
    if (current > 0 && at != null && at >= 0) queueSetActive(bot, world, at);
    return at;
  }
  if (dif < 0) return queueRemove(bot, world, cls, Math.abs(dif));
  return bot.queue.findIndex((row) => row.item === cls);
}

/** queueRemove: shrinks or drops the job, cancelling it first when it is the active one. */
export function queueRemove(bot, world, cls, count) {
  let left = 0;
  for (let i = 0; i < bot.queue.length; i += 1) {
    const row = bot.queue[i];
    if (row.item !== cls) continue;
    if (bot.active === i) craftCancel(bot, world, false);
    row.count -= count;
    if (row.count <= 0) {
      // G1316 fourth review: what the removed job holds goes back down, active or not.
      dropJobItems(bot, world, i, ['general', 'complete']);
      bot.queue.splice(i, 1);
      if (bot.active === i) bot.active = 0;
      else if (bot.active > i) {
        bot.active -= 1;
        if (bot.active < 0) bot.active = undefined;
      }
      i -= 1;
    } else {
      left = row.count;
    }
  }
  if (!bot.queue.length) bot.active = undefined;
  rebuildAll(bot, world);
  return left;
}

/** craftybot_remove: Collect hands over the finished items, then shrinks the job by that many. */
export function collectJob(bot, world, cls, count) {
  let given = 0;
  for (let i = 0; i < bot.queue.length; i += 1) {
    const row = bot.queue[i];
    if (row.item !== cls) continue;
    const n = unhold(bot, i, cls, count, 'complete');
    if (n > 0) {
      world.give(cls, n);
      row.crafted -= n;
      given += n;
    }
  }
  queueRemove(bot, world, cls, count);
  return given;
}

export function queueSetActive(bot, world, index, force = false) {
  if (isCrafting(bot) && force) craftCancel(bot, world, false);
  // queue_iterator = getTime(): any fresh value works; a counter stays unique within one clock tick.
  bot.iterator = (Number(bot.iterator) || 0) + 1;
  if (!isCrafting(bot)) {
    bot.active = index;
    queueExecute(bot, world);
  }
}

/**
 * queueExecute (npc_crafty_bot.js 2704-2722) worked the job at active_queue_index and stopped when that
 * job could not run: finished and waiting for Collect, paused, locked or halted. Every rescan (a new
 * stack, onDrop, onPickup) and the Kick start at job 0 (queueSetActive(0), 2903-2916), so a finished
 * first job kept every job behind it waiting for good (G1316 re-review: "0/1 Apple" asleep beside
 * Cherries behind a made Plum, through new stacks, Kicks and Collect). Ours: it passes such a job and
 * works the next one this scan has not run yet, once round the queue.
 */
function queueExecute(bot, world) {
  if (!bot.queue.length) return false;
  if (bot.active == null) return false;
  if (bot.refuelling) return false;
  if (bot.active >= bot.queue.length) bot.active = 0;
  for (let k = 0; k < bot.queue.length; k += 1) {
    const row = bot.queue[bot.active];
    if (row && !row.paused && !row.locked && !row.halted && row.iterator !== bot.iterator) settleMade(bot, world, bot.active);
    if (row && runnable(bot, bot.active) && row.iterator !== bot.iterator) {
      row.iterator = bot.iterator;
      return craftItemFromQueue(bot, world, bot.active);
    }
    bot.active = (bot.active + 1) % bot.queue.length;
  }
  return false;
}

/** A job the bot can work now: not finished, paused, locked or halted. */
function runnable(bot, qi) {
  const row = bot.queue[qi];
  return Boolean(row) && !row.paused && !row.locked && !row.halted && !isComplete(bot, qi);
}

function queueIterate(bot, world) {
  if (!bot.queue.length) return false;
  bot.active = (bot.active ?? -1) + 1;
  if (bot.active >= bot.queue.length) bot.active = 0;
  return queueExecute(bot, world);
}

function craftItemFromQueue(bot, world, qi) {
  if (qi == null || qi >= bot.queue.length) return false;
  if (isComplete(bot, qi)) return false;
  bot.crafting = false;
  // Ours (G1316 re-review): its steps are planned from the floor as it is now, not as it was when the job
  // last stopped (Glitch replanned only in craftDone and on a new stack), so a Kick or a load finds what
  // came since.
  bot.queue[qi].activeSeq = undefined;
  rebuildSequence(bot, world, qi);
  bot.queue[bot.active].activeSeq = 0;
  craftStep(bot, world, 0);
  return true;
}

export function setPaused(bot, world, cls, paused) {
  const qi = bot.queue.findIndex((row) => row.item === cls);
  if (qi < 0) return false;
  bot.queue[qi].paused = Boolean(paused);
  if (!paused && bot.active === qi) craftStep(bot, world, bot.queue[qi].activeSeq);
  return true;
}

export function setLocked(bot, cls, locked) {
  const row = bot.queue.find((r) => r.item === cls);
  if (!row) return false;
  row.locked = Boolean(locked);
  return true;
}

/** verbs.kick: clear every halt, pause and lock, then rescan from the top. */
export function kick(bot, world) {
  for (const row of bot.queue) {
    row.halted = false;
    row.paused = false;
    row.locked = false;
  }
  bot.stats.kicks += 1;
  world.sound?.('CRAFTYBOT_KICK');
  queueSetActive(bot, world, 0);
}

/* ------------------------------------------------------------------ */
/* Fuel and crystals                                                    */
/* ------------------------------------------------------------------ */

export function refuelCheck(bot, cellsHave) {
  if (bot.fuel >= CRAFTYBOT.MAX_FUEL) return { ok: false, msg: CRAFTYBOT_COPY.fuelFull };
  if (cellsHave < 1) return { ok: false, msg: CRAFTYBOT_COPY.noFuelCells };
  return { ok: true };
}

/** The fuel the step a job halted at needs (0 when it is not halted for fuel). */
export function haltFuelNeed(row) {
  if (!row?.halted || row.activeSeq == null) return 0;
  return Number(row.seq?.[row.activeSeq]?.data?.fuel_cost) || 0;
}

/**
 * #1143 (ours): Glitch lifted every halt on a refuel and then ran the queue on (queueIterate, or
 * craftResume of whichever job was active), so the job that halted for fuel was passed by this scan
 * or was no longer the active one, and only a Kick restarted it. A refuel now lifts the halt of each
 * job the tank can pay the halted step of (a job still short stays halted, with no second prompt) and
 * the first of them carries on from that step. Returns false when no halted job resumed.
 */
function resumeHalted(bot, world) {
  let resume = null;
  for (let i = 0; i < bot.queue.length; i += 1) {
    const row = bot.queue[i];
    if (!row.halted || bot.fuel < haltFuelNeed(row)) continue;
    row.halted = false;
    row.iterator = null;
    if (resume == null) resume = i;
  }
  if (resume == null) return false;
  if (isCrafting(bot)) return true;
  const row = bot.queue[resume];
  if (row.activeSeq != null && row.seq?.[row.activeSeq]) {
    bot.active = resume;
    row.iterator = bot.iterator;
    craftStep(bot, world, row.activeSeq);
  } else queueSetActive(bot, world, resume);
  return true;
}

/** verbs.refuel: 500 a Fuel Cell, capped; resumes the job halted for fuel (#1143), else the active one. */
export function refuelFromCells(bot, world, cells = 1) {
  bot.fuel = Math.min(CRAFTYBOT.MAX_FUEL, bot.fuel + Math.max(0, int(cells)) * CRAFTYBOT.FUEL_PER_CELL);
  if (!resumeHalted(bot, world)) craftResume(bot, world);
  return bot.fuel;
}

export function installCrystalCheck(bot, crystalsHave) {
  if (bot.crystals >= bot.slots) return { ok: false, msg: CRAFTYBOT_COPY.crystalsFull };
  if (crystalsHave < 1) return { ok: false, msg: CRAFTYBOT_COPY.noCrystals };
  return { ok: true };
}

export function installCrystal(bot) {
  if (bot.crystals >= bot.slots) return false;
  bot.crystals += 1;
  return true;
}

/** canAutoRefuel: a Fuel Cell lying in the location and room in the tank. */
export function canAutoRefuel(bot, world) {
  return bot.fuel < CRAFTYBOT.MAX_FUEL && world.inLocation && Boolean(world.fuelCell?.());
}

/** craftybot_refuel (the panel's Fuel - Add More): walk to a Fuel Cell in the location. */
export function autoRefuel(bot, world) {
  if (!canAutoRefuel(bot, world)) return false;
  bot.refuelling = true;
  const cell = world.fuelCell();
  bot.moveTarget = cell.id;
  startWalk(bot, world, cell.x, CRAFTYBOT.FETCH_REACH);
  return true;
}

/* ------------------------------------------------------------------ */
/* Steps (craftStep and the state machine)                              */
/* ------------------------------------------------------------------ */

function activeRow(bot) {
  return bot.active != null ? bot.queue[bot.active] : null;
}

function craftResume(bot, world) {
  if (isCrafting(bot)) return;
  const row = activeRow(bot);
  if (row) {
    if (row.activeSeq != null) craftStep(bot, world, row.activeSeq);
    else {
      // W194: a job stalled by a broken tool cleared activeSeq without setting halted; rebuild and restart it.
      rebuildAll(bot, world);
      queueSetActive(bot, world, bot.active);
    }
  } else if (bot.queue.length) {
    rebuildAll(bot, world);
    queueSetActive(bot, world, 0);
  }
}

function craftStepIterate(bot) {
  const row = activeRow(bot);
  setTimer(bot, 'craftStep', 300, (row?.activeSeq ?? 0) + 1);
}

function canFetch(world, cls, toolWear, full) {
  return Boolean(world.find(cls, { toolWear, full }));
}

function canCraftStep(bot, step) {
  if (!(step?.data?.count?.[0] > 0)) return false;
  for (let i = 0; i < step.data.ingredient_class.length; i += 1) {
    if (holding(bot, bot.active, step.data.ingredient_class[i]) < step.data.ingredient_count[i]) return false;
  }
  if (step.data.tool) {
    if (!step.data.tool.split('|').some((t) => holding(bot, bot.active, t) > 0)) return false;
  }
  // #954: the full jar it empties.
  for (const jar of step.data.jars || []) if (holding(bot, bot.active, jar.class_tsid) < 1) return false;
  return true;
}

function canUseMachineStep(bot, world, step) {
  if (!world.inLocation) return false;
  if (!(step?.data?.count?.[0] > 0)) return false;
  if (step.data.machine && !world.find(step.data.machine)) return false;
  for (let i = 0; i < (step.data.ingredient_class?.length || 0); i += 1) {
    if (holding(bot, bot.active, step.data.ingredient_class[i]) < step.data.ingredient_count[i]) return false;
  }
  return true;
}

/** #1143: halt when the tank cannot pay a runnable craft/machine step; deduct only when `charge` is true. */
function checkStepFuel(bot, world, row, step, charge = false) {
  const cost = step.data?.fuel_cost || 0;
  if (!cost || step.type === 'craft_complete') return true;
  if (bot.fuel < cost) {
    world.prompt?.(CRAFTYBOT_COPY.outOfFuel);
    row.halted = true;
    // The source leaves is_crafting set here, so refuel's craftResume (and a Kick's
    // queueSetActive) see a running job and never step again; clearing it lets a
    // Fuel Cell resume the halted step as the verb intends.
    bot.crafting = false;
    setTimer(bot, 'queueIterate', 10);
    return false;
  }
  if (charge) {
    bot.fuel -= cost;
    bot.stats.fuelUsed += cost;
  }
  return true;
}

export function craftStep(bot, world, index) {
  const row = activeRow(bot);
  if (!row || !row.seq) return false;
  if (row.paused || row.locked || row.halted) return false;
  const step = row.seq[index];
  if (!step) return false;
  row.activeSeq = index;
  if (!step.can_step) {
    setTimer(bot, 'craftStep', 10, index + 1);
    return false;
  }
  bot.crafting = true;
  if (step.data?.tool || step.data?.machine) bot.craftingTool = String(step.data.tool || step.data.machine).split('|')[0];
  switch (step.type) {
    case 'fetch_tool':
    case 'fetch_ingredient':
      if (holding(bot, bot.active, step.data.class_id) < step.data.count) {
        if (canFetch(world, step.data.class_id, step.data.tool_wear, step.data.full)) {
          bot.walkTarget = 'craft';
          setState(bot, world, 'fetch');
        } else craftStepIterate(bot);
      } else craftStepIterate(bot);
      return true;
    case 'fetch_machine':
      if (canFetch(world, step.data.class_id)) {
        bot.walkTarget = 'machine';
        setState(bot, world, 'fetch');
      } else craftStepIterate(bot);
      return true;
    case 'use_machine':
      if (!world.inLocation) {
        setState(bot, world, 'use_machine');
        return true;
      }
      if (!canUseMachineStep(bot, world, step)) {
        craftStepIterate(bot);
        return true;
      }
      // #1143: check fuel only after confirming the step can actually run; doUseMachine deducts it.
      if (!checkStepFuel(bot, world, row, step, false)) return false;
      setState(bot, world, 'use_machine');
      return true;
    case 'craft':
      if (!canCraftStep(bot, step)) {
        craftStepIterate(bot);
        return true;
      }
      // #1143: check fuel only after confirming the craft has its parts and tool; doCraft deducts it.
      if (!checkStepFuel(bot, world, row, step, false)) return false;
      setState(bot, world, 'craft');
      return true;
    case 'craft_complete':
      setState(bot, world, 'craft_complete');
      return true;
    default:
      return false;
  }
}

function setAnim(bot, anim) {
  bot.anim = anim;
  bot.animAt = bot.clock;
}

function stopMoving(bot) {
  if (bot.move) {
    bot.x = moveX(bot, bot.clock);
    bot.move = null;
  }
}

/** The bot's x at time t (it walks in a straight line at WALK_SPEED). */
export function moveX(bot, t) {
  const m = bot.move;
  if (!m) return bot.x;
  if (t >= m.endAt || m.endAt <= m.startAt) return m.toX;
  if (t <= m.startAt) return m.fromX;
  return m.fromX + (m.toX - m.fromX) * ((t - m.startAt) / (m.endAt - m.startAt));
}

function startWalk(bot, world, x, reach) {
  if (!world.inLocation || Math.abs(x - bot.x) <= reach) {
    onDonePathing(bot, world);
    return;
  }
  const ms = (Math.abs(x - bot.x) / (CRAFTYBOT.WALK_SPEED / CRAFTYBOT.TIME_MULTIPLIER)) * 1000;
  bot.move = { fromX: bot.x, toX: x, startAt: bot.clock, endAt: bot.clock + ms };
  bot.dir = x < bot.x ? 'left' : 'right';
  if (bot.craftState !== 'fetch') setState(bot, world, 'walk');
  setAnim(bot, 'walk');
  setTimer(bot, 'arrive', ms);
}

/** collapse/expand: the cube folds (3.4 s) or unfolds (2.6 s) and re-calls setState. */
function collapse(bot, world, state) {
  if (bot.collapsed) return false;
  bot.collapsed = true;
  setAnim(bot, 'collapse');
  world.sound?.('CRAFTYBOT_COLLAPSE');
  setTimer(bot, 'setState', CRAFTYBOT.COLLAPSE_MS, state);
  return true;
}

function expand(bot, world, state) {
  if (!bot.collapsed) return false;
  bot.collapsed = false;
  setAnim(bot, 'expand');
  world.sound?.('CRAFTYBOT_EXPAND');
  setTimer(bot, 'setState', CRAFTYBOT.EXPAND_MS, state);
  return true;
}

export function setState(bot, world, state) {
  if (world.inLocation) {
    world.stopSound?.('CRAFTYBOT_CRAFT_START');
    world.stopSound?.('CRAFTYBOT_WALK');
    if (bot.craftState === 'craft' && state !== 'craft') {
      world.sound?.('CRAFTYBOT_CRAFT_END');
      setAnim(bot, 'craftEnd');
      bot.craftState = state;
      setTimer(bot, 'setState', CRAFTYBOT.CRAFT_END_MS, state);
      return;
    }
    if (state !== 'walk') {
      cancelTimer(bot, 'setState');
      if (bot.move && state !== 'fetch') {
        stopMoving(bot);
        cancelTimer(bot, 'arrive');
      }
    }
    bot.craftState = state;
    let anim = null;
    let sound = null;
    let needsCollapse = false;
    let needsExpand = false;
    if (state === 'idle') {
      anim = 'idle0';
      needsExpand = true;
    } else if (state === 'fetch' || state === 'walk') {
      anim = 'walk';
      needsExpand = true;
      sound = 'CRAFTYBOT_WALK';
    } else if (state === 'craft') {
      anim = 'craft';
      sound = 'CRAFTYBOT_CRAFT_START';
      needsCollapse = true;
    } else if (state === 'craft_complete') {
      needsExpand = true;
    } else if (state === 'sleep') {
      anim = 'sleepMode';
      needsCollapse = true;
    }
    if (needsCollapse && collapse(bot, world, state)) return;
    if (needsExpand && expand(bot, world, state)) return;
    if (anim) {
      if (sound) world.sound?.(sound);
      if (anim !== 'walk' || !bot.move) setAnim(bot, anim === 'walk' ? 'idle0' : anim);
      if (anim === 'walk' && bot.move) setAnim(bot, 'walk');
    }
  } else {
    bot.craftState = state;
    setAnim(bot, state === 'craft' ? 'iconic_craft' : 'iconic');
  }
  setStateComplete(bot, world);
}

function setStateComplete(bot, world) {
  const row = activeRow(bot);
  const i = row?.activeSeq;
  switch (bot.craftState) {
    case 'idle':
      setTimer(bot, 'setState', CRAFTYBOT.IDLE_TO_SLEEP_MS, 'sleep');
      break;
    case 'fetch':
      if (bot.walkTarget === 'craft') doFetch(bot, world, i);
      else if (bot.walkTarget === 'machine') doFetchMachine(bot, world, i);
      break;
    case 'use_machine':
      doUseMachine(bot, world, i);
      break;
    case 'craft':
      doCraft(bot, world, i);
      break;
    case 'craft_complete':
      doCraftComplete(bot, world, i);
      break;
    default:
      break;
  }
}

function overlay(world, step) {
  // craftGetComment: an icon of what the bot is fetching or making, 2.5 s over its head.
  if (!step || !world.overlay) return;
  const cls = Array.isArray(step.data.class_id) ? step.data.class_id[0] : step.data.class_id;
  if (cls) world.overlay(String(cls).split('|')[0]);
}

function previousIsCraft(row, i) {
  const prev = i > 0 ? row.seq[i - 1]?.type : null;
  return prev === 'craft' || prev === 'use_machine';
}

function doFetch(bot, world, i) {
  const row = activeRow(bot);
  if (i == null || !row) return;
  const step = row.seq[i];
  if (!step) return;
  if (!previousIsCraft(row, i)) overlay(world, step);
  if (!world.inLocation) {
    const item = world.find(step.data.class_id, { toolWear: step.data.tool_wear, full: step.data.full });
    if (!item) {
      setTimer(bot, 'craftStep', 1000, i + 1);
      return;
    }
    if (step.type === 'fetch_ingredient') {
      const picked = pickupStack(bot, world, item.id, step.data.class_id, step.data.count);
      if (picked <= 0) return;
      if (picked < step.data.count) setTimer(bot, 'craftStep', 300, i);
      else setTimer(bot, 'craftStep', 1000, i + 1);
    } else {
      hold(bot, bot.active, item.cls || step.data.class_id, 1, 'general', item.id);
      setTimer(bot, 'craftStep', 1000, i + 1);
    }
    return;
  }
  if (holding(bot, bot.active, step.data.class_id) >= step.data.count) {
    setTimer(bot, 'craftStep', 1000, i + 1);
    return;
  }
  const item = world.find(step.data.class_id, { toolWear: step.data.tool_wear, full: step.data.full });
  if (!item) {
    setTimer(bot, 'craftStep', 1000, i + 1);
    return;
  }
  bot.moveTarget = item.id;
  bot.moveClass = item.cls || step.data.class_id;
  bot.walkFor = { item: row.item, seq: i };
  startWalk(bot, world, item.x, CRAFTYBOT.FETCH_REACH);
}

function doFetchMachine(bot, world, i) {
  const row = activeRow(bot);
  if (i == null || !row) return;
  if (!world.inLocation) {
    sendCraftyMessage(world, CRAFTYBOT_COPY.noMachinesInPack, 5000);
    craftCancel(bot, world, true);
    return;
  }
  const step = row.seq[i];
  const machine = world.find(step.data.class_id);
  if (!machine) {
    setTimer(bot, 'craftStep', 1000, i + 1);
    return;
  }
  bot.moveTarget = machine.id;
  bot.walkFor = { item: row.item, seq: i };
  startWalk(bot, world, machine.x, CRAFTYBOT.MACHINE_REACH);
}

function doUseMachine(bot, world, i) {
  const row = activeRow(bot);
  if (i == null || !row) return;
  const step = row.seq[i];
  if (!step) return;
  if (!world.inLocation) {
    sendCraftyMessage(world, CRAFTYBOT_COPY.noMachinesInPack, 5000);
    craftCancel(bot, world, true);
    return;
  }
  setState(bot, world, 'idle');
  if (!previousIsCraft(row, i)) overlay(world, step);
  // #1143 (ours, Austin 2026-12-10): Glitch's machine_base craftytaskingStart read the retired
  // crafting_holder and never moved items into the job's holder, so Woodworker/Metalmaker/Fuelmaker/
  // Blockmaker steps produced nothing. Consume the step's held inputs and hold its outputs here.
  if (!canUseMachineStep(bot, world, step)) {
    setTimer(bot, 'craftStep', step.data.duration || 0, i + 1);
    return;
  }
  if (!checkStepFuel(bot, world, row, step, true)) return;
  for (let k = 0; k < step.data.ingredient_class.length; k += 1) {
    const cls = step.data.ingredient_class[k];
    if (holding(bot, bot.active, cls) >= step.data.ingredient_count[k]) {
      unhold(bot, bot.active, cls, step.data.ingredient_count[k]);
    }
  }
  for (let k = 0; k < step.data.class_id.length; k += 1) {
    hold(bot, bot.active, step.data.class_id[k], step.data.count[k]);
  }
  setTimer(bot, 'craftStep', step.data.duration || 0, i + 1);
}

function wearTool(bot, world, wear, toolCls) {
  if (!wear) return;
  const h = bot.queue[bot.active]?.holder?.general?.[toolCls];
  if (!h || !h.tsid) return;
  // The held tool's id (a cabinet slot keeps its own wear: craftybot-feature world.wear).
  const res = world.wear(toolCls, wear, Object.keys(h.tsid)[0]);
  if (res?.broke) {
    world.sound?.('TOOL_BREAKS');
    world.say?.(CRAFTYBOT_COPY.brokeTool);
  }
}

function doCraft(bot, world, i) {
  const row = activeRow(bot);
  if (i == null || !row) return;
  const step = row.seq[i];
  if (!step) return;
  if (!previousIsCraft(row, i)) overlay(world, step);
  if (!canCraftStep(bot, step)) {
    setTimer(bot, 'craftStep', step.data.duration, i + 1);
    return;
  }
  if (!checkStepFuel(bot, world, row, step, true)) return;
  for (let k = 0; k < step.data.ingredient_class.length; k += 1) {
    const cls = step.data.ingredient_class[k];
    if (holding(bot, bot.active, cls) >= step.data.ingredient_count[k]) unhold(bot, bot.active, cls, step.data.ingredient_count[k]);
  }
  if (world.inLocation) setAnim(bot, 'craft');
  wearTool(bot, world, step.data.tool_wear, step.data.tool);
  // #1143: split alternative tool classes (e.g. ore_grinder|grand_ol_grinder on element crushing) so
  // the held grinder is actually unheld after the last rock-crushing step and never counted as a
  // crafted Ore Grinder by doCraftComplete.
  const nextTool = row.seq[i + 1]?.type === 'craft' ? row.seq[i + 1].data?.tool : null;
  if (step.data.tool && nextTool !== step.data.tool) {
    for (const t of String(step.data.tool).split('|')) {
      if (holding(bot, bot.active, t) > 0) {
        unhold(bot, bot.active, t, 1);
        break;
      }
    }
  }
  // #954: each crystal empties a full jar; the jar stays where it was (crystallizer.js 393-401).
  for (const jar of step.data.jars || []) {
    const h = bot.queue[bot.active]?.holder?.general?.[jar.class_tsid];
    world.empty?.(jar.class_tsid, jar.full, jar.count * (Number(step.data.count?.[0]) || 0), h?.tsid ? Object.keys(h.tsid)[0] : null);
    unhold(bot, bot.active, jar.class_tsid, 1);
  }
  for (let k = 0; k < step.data.class_id.length; k += 1) hold(bot, bot.active, step.data.class_id[k], step.data.count[k]);
  // Ours (call 3, the Crafty Bot quests): a rock crushed into elements, said to the world (optional).
  if (step.data.tool_verb === 'crush') world.crushed?.(step.data.ingredient_class[0], step.data.ingredient_count[0]);
  setTimer(bot, 'craftStep', step.data.duration, i + 1);
}

function doCraftComplete(bot, world, i) {
  const row = activeRow(bot);
  if (i == null || !row) {
    craftDone(bot, world, true);
    return;
  }
  const step = row.seq[i];
  row.activeSeq = undefined;
  rebuildSequence(bot, world, bot.active);
  if (!step?.data) {
    craftDone(bot, world, true);
    return;
  }
  const cls = step.data.class_id;
  const count = holding(bot, bot.active, cls);
  if (count === 0) {
    craftDone(bot, world, true);
    return;
  }
  completeMade(bot, world, bot.active, cls, count);
  craftDone(bot, world, true);
}

/** craft_complete's bookkeeping: `count` made items of the job move to its Collect holder. */
function completeMade(bot, world, qi, cls, count) {
  const row = bot.queue[qi];
  bot.crystalHp = Math.max(bot.crystalHp - count, 0);
  if (bot.crystalHp <= 0) {
    bot.crystals = Math.max(0, bot.crystals - 1);
    bot.crystalHp = CRAFTYBOT.CRYSTAL_HIT_POINTS;
    bot.stats.crystalsBurnt += 1;
    world.say?.(CRAFTYBOT_COPY.crystalBurnt);
  }
  unhold(bot, qi, cls, count);
  hold(bot, qi, cls, count, 'complete');
  const wasDone = queueDone(bot);
  row.crafted += count;
  bot.stats.crafted += count;
  world.crafted?.(cls, count);
  // #753 (ours): the last job of the queue just finished: one word, never one per job.
  if (!wasDone && queueDone(bot)) world.queueDone?.();
}

/**
 * G1316 third review: a job stopped between its craft and its craft_complete (paused, then another job
 * run, then a Kick or a load) holds what it made in its working holder. A restart replans from the floor
 * (craftItemFromQueue) and would make those units again: so before a job (re)starts, what it already made
 * counts as made (up to what is left to make; any more goes down where the bot stands, as craftDropItems
 * puts down what a job held).
 */
function settleMade(bot, world, qi) {
  const row = bot.queue[qi];
  const made = holding(bot, qi, row?.item);
  if (!row || made <= 0) return;
  const k = Math.min(made, Math.max(0, row.count - row.crafted));
  if (k > 0) completeMade(bot, world, qi, row.item, k);
  const extra = holding(bot, qi, row.item);
  if (extra > 0) {
    unhold(bot, qi, row.item, extra);
    bot.dropped[row.item] = (bot.dropped[row.item] || 0) + extra;
    world.drop(row.item, extra, bot.x);
  }
}

/** Every job in the queue has made its total (#753). */
function queueDone(bot) {
  return bot.queue.length > 0 && bot.queue.every((row) => row.crafted >= row.count);
}

function craftDone(bot, world, continueIteration) {
  bot.crafting = false;
  cancelTimer(bot, 'craftStep');
  bot.craftingTool = null;
  stopMoving(bot);
  cancelTimer(bot, 'arrive');
  bot.moveTarget = null;
  if (bot.active != null) rebuildSequence(bot, world, bot.active);
  if (!continueIteration || !queueIterate(bot, world)) setState(bot, world, 'idle');
}

/** craftDropItems: whatever it holds goes back on the floor (or into the pack); elements become iMG. */
function craftDropItems(bot, world) {
  if (bot.active != null) dropJobItems(bot, world, bot.active, ['general']);
}

/**
 * What job `qi` holds goes down where the bot stands (or into the pack): craftDropItems
 * (npc_crafty_bot.js 1098-1148) for the active job's working holder. G1316 fourth review: any job may
 * hold things (a paused one, passed while another runs), and a removed job's made but uncollected
 * items are the player's too, so queueRemove puts down a removed job's working and Collect holders,
 * whichever job it is; Glitch dropped only the active job's working holder and lost the rest.
 */
function dropJobItems(bot, world, qi, kinds) {
  const row = bot.queue[qi];
  if (!row?.holder) return;
  for (const kind of kinds) {
    const held = row.holder[kind];
    if (!held) continue;
    for (const [cls, h] of Object.entries(held)) {
      if (h.tsid && Object.keys(h.tsid).length) continue; // a held tool stays where it was
      if (!(h.count > 0)) continue;
      if (world.inLocation && ELEMENT_SET.has(cls)) {
        world.imagination?.(h.count / 20);
      } else {
        bot.dropped[cls] = (bot.dropped[cls] || 0) + h.count;
        world.drop(cls, h.count, bot.x);
      }
    }
    row.holder[kind] = {};
  }
}

export function craftCancel(bot, world, continueIteration) {
  craftDropItems(bot, world);
  craftDone(bot, world, continueIteration);
}

function pickupStack(bot, world, id, cls, count) {
  if (!id) return 0;
  const required = count - holding(bot, bot.active, cls);
  if (required <= 0) return 0;
  const n = world.take(id, cls, required);
  // G1316: a shared floor stack: the realtime server weighs the take, and the bot waits for its word.
  if (n < 0) {
    const row = activeRow(bot);
    bot.awaiting = { id: String(id), cls, item: row?.item ?? null, seq: row?.activeSeq ?? null };
    return -1;
  }
  if (n > 0) hold(bot, bot.active, cls, n);
  return n;
}

/** A Fuel Cell taken: +500 (capped); the job halted for fuel resumes (#1143), else the queue runs on (onDonePathing 2360-2380). */
function refuelled(bot, world) {
  bot.fuel = Math.min(bot.fuel + CRAFTYBOT.FUEL_PER_CELL, CRAFTYBOT.MAX_FUEL);
  if (!resumeHalted(bot, world)) queueIterate(bot, world);
}

/**
 * G1316: the realtime server's word on a shared floor take the bot asked for (pickupStack's -1): `n`
 * taken (0: refused, gone, or no answer in time). True when the bot has them now (in the job that
 * asked, or a Fuel Cell in the tank); false when it no longer waits for them (the caller puts what
 * came in the pack). The step it waited in runs again: holding enough, it moves on; else it fetches
 * again from what is on the floor now.
 */
export function fetchAnswered(bot, world, id, n) {
  const a = bot.awaiting;
  if (!a || a.id !== String(id)) return false;
  bot.awaiting = null;
  const got = Math.max(0, int(n));
  if (a.fuel) {
    if (got < 1) return false;
    refuelled(bot, world);
    return true;
  }
  const qi = bot.queue.findIndex((row) => row.item === a.item);
  if (got > 0 && qi >= 0) hold(bot, qi, a.cls, got);
  const row = qi >= 0 ? bot.queue[qi] : null;
  if (row && bot.active === qi && row.activeSeq === a.seq && !bot.timers.craftStep) setTimer(bot, 'craftStep', got > 0 ? 0 : 1000, a.seq);
  return got > 0 && qi >= 0;
}

function onDonePathing(bot, world) {
  if (bot.refuelling) {
    bot.refuelling = false;
    setState(bot, world, 'idle');
    if (!bot.moveTarget) return false;
    const got = world.take(bot.moveTarget, 'fuel_cell', 1);
    // G1316: a Fuel Cell on the shared floor: it fills the tank when the server says it was taken.
    if (got < 0) {
      bot.awaiting = { id: String(bot.moveTarget), fuel: true };
      return true;
    }
    if (got < 1) return false;
    refuelled(bot, world);
    return true;
  }
  const row = activeRow(bot);
  // G1316 fourth review: a walk started for another job or step (the active job changed on the way, a
  // paused job passed by a scan) brings nothing: the Fruit Changing Machine is not a Cherry. The job
  // now active runs its own step (unstall, or its resume).
  const walk = bot.walkFor;
  bot.walkFor = null;
  if (walk && row && (walk.item !== row.item || walk.seq !== row.activeSeq)) {
    setState(bot, world, 'idle');
    return false;
  }
  if (row && row.activeSeq != null && (bot.walkTarget === 'craft' || bot.walkTarget === 'machine')) {
    let delay = 0;
    const step = row.seq[row.activeSeq];
    setState(bot, world, 'idle');
    if (step?.type === 'fetch_ingredient') {
      const picked = pickupStack(bot, world, bot.moveTarget, step.data.class_id, step.data.count);
      // G1316: asked of the server; fetchAnswered runs the step on.
      if (picked < 0) return true;
      if (!picked) return false;
      if (picked < step.data.count) {
        setTimer(bot, 'craftStep', 0, row.activeSeq);
        return true;
      }
      delay = 1500;
    } else if (step?.type === 'fetch_tool') {
      hold(bot, bot.active, bot.moveClass || step.data.class_id, 1, 'general', bot.moveTarget);
    }
    setTimer(bot, 'craftStep', delay, row.activeSeq + 1);
    return true;
  }
  setState(bot, world, 'idle');
  return true;
}

function sendCraftyMessage(world, text, ms) {
  if (world.inLocation) world.say?.(text, ms);
  else world.prompt?.(text, CRAFTYBOT_COPY.promptTitle);
}

/* ------------------------------------------------------------------ */
/* Lifecycle hooks                                                      */
/* ------------------------------------------------------------------ */

/** Timers in fire order. */
function nextTimer(bot) {
  let best = null;
  for (const [name, t] of Object.entries(bot.timers)) {
    if (!best || t.at < best.t.at || (t.at === best.t.at && t.seq < best.t.seq)) best = { name, t };
  }
  return best;
}

function fire(bot, world, name, arg) {
  switch (name) {
    case 'craftStep':
      craftStep(bot, world, arg);
      break;
    case 'setState':
      setState(bot, world, arg);
      break;
    case 'queueIterate':
      queueIterate(bot, world);
      break;
    case 'arrive':
      bot.x = bot.move ? bot.move.toX : bot.x;
      bot.move = null;
      onDonePathing(bot, world);
      break;
    case 'rebuildAll':
      rebuildAll(bot, world);
      break;
    case 'rescan':
      queueSetActive(bot, world, 0, false);
      break;
    default:
      break;
  }
}

/**
 * Run every timer due by `now`, in order, each at its own time (offline
 * catch-up runs the same steps the bot would have run live).
 */
export function advanceCraftybot(bot, now, world, { maxSteps = 5000 } = {}) {
  let steps = 0;
  for (;;) {
    if (bot.awaiting) break;
    const next = nextTimer(bot);
    if (!next || next.t.at > now) break;
    if (steps >= maxSteps) break;
    steps += 1;
    delete bot.timers[next.name];
    bot.clock = Math.max(bot.clock, next.t.at);
    fire(bot, world, next.name, next.t.arg);
  }
  // Keep bot.clock at the virtual moment of an in-flight shared-floor take so away catch-up
  // resumes from there once fetchAnswered() lands instead of skipping the whole absence.
  if (!bot.awaiting) {
    bot.clock = Math.max(bot.clock, now);
    unstall(bot);
  }
  if (bot.move) bot.xNow = moveX(bot, bot.awaiting ? bot.clock : now);
  else bot.xNow = bot.x;
  return steps;
}

/** onContainerItemAdded: something new in the source, so rebuild in 2 s and rescan in 3 s. */
export function noticeSourceChange(bot) {
  setTimer(bot, 'rebuildAll', CRAFTYBOT.REBUILD_AFTER_ADD_MS);
  setTimer(bot, 'rescan', CRAFTYBOT.RESCAN_AFTER_ADD_MS);
}

/** onPickup / onDrop: idle, rebuild against the new source, rescan from the top. */
export function onMoved(bot, world) {
  // A walk in progress has no path in the new place; run that step again.
  const row = activeRow(bot);
  if (bot.move || bot.timers.arrive) {
    stopMoving(bot);
    cancelTimer(bot, 'arrive');
    if (row && row.activeSeq != null) setTimer(bot, 'craftStep', 300, row.activeSeq);
  }
  bot.collapsed = false;
  setState(bot, world, 'idle');
  rebuildAll(bot, world);
  queueSetActive(bot, world, 0);
}

/** onPlayerCollision while asleep: peek (once every 10 s), then back to sleep in 5 s. */
export function peek(bot, world) {
  if (!world.inLocation || bot.craftState !== 'sleep') return false;
  if (bot.lastPeek && bot.clock - bot.lastPeek <= CRAFTYBOT.PEEK_GAP_MS) return false;
  world.sound?.('CRAFTYBOT_PEEK');
  setAnim(bot, 'peek');
  bot.lastPeek = bot.clock;
  setTimer(bot, 'setState', CRAFTYBOT.PEEK_MS, 'sleep');
  return true;
}

/** onCreate: idle after 1 s. */
export function createBot(bot, x, where, now, floor = 0) {
  bot.owned = true;
  bot.where = where;
  bot.floor = clampBotFloor(where, floor);
  bot.x = x;
  bot.clock = now;
  bot.fuel = CRAFTYBOT.START_FUEL;
  bot.crystals = CRAFTYBOT.START_CRYSTALS;
  bot.crystalHp = CRAFTYBOT.CRYSTAL_HIT_POINTS;
  bot.craftState = 'idle';
  setAnim(bot, 'idle0');
  setTimer(bot, 'setState', 1000, 'idle');
  return bot;
}

/* ------------------------------------------------------------------ */
/* clientUpdate: the job panel's view model                            */
/* ------------------------------------------------------------------ */

function queueIndexStatus(bot, qi) {
  const row = bot.queue[qi];
  let scan = 'scan_pending';
  if (isCrafting(bot) && bot.active === qi) scan = 'active';
  else if (row.iterator === bot.iterator) scan = 'scan_done';
  const last = row.seq[row.seq.length - 1];
  return {
    complete: isComplete(bot, qi),
    paused: row.paused,
    locked: row.locked,
    halted: row.halted,
    scan,
    craftable: last?.data?.count || 0,
    total: row.count,
    done: row.crafted,
  };
}

/**
 * #753 (ours): the job panel's line saying where the bot looks for what a job needs. #1628: set down, or
 * carried while the player stands in their house (`inHouse`), the house and the pack; carried elsewhere the pack.
 * I755: the Tower and the pack, set down there or carried there (`inTower`).
 */
export function craftybotSourceLine(where, inHouse = false, inTower = false) {
  if (where === 'tower' || (where === 'pack' && inTower)) return { text: CRAFTYBOT_COPY.looksInTower, title: CRAFTYBOT_COPY.looksInTowerTip };
  const pack = where === 'pack' && !inHouse;
  return {
    text: pack ? CRAFTYBOT_COPY.looksInPack : CRAFTYBOT_COPY.looksInHouse,
    title: pack ? CRAFTYBOT_COPY.looksInPackTip : CRAFTYBOT_COPY.looksInHouseTip,
  };
}

/** A label as missingText reads it ({ single, plural, article }), from a labelFor that may answer a bare string. */
function metaOf(labelFor, cls, n = 1) {
  const m = labelFor(cls, n);
  if (m && typeof m === 'object') return m;
  const t = String(m ?? cls);
  return { single: t, plural: t, article: 'a' };
}

/** "Red" for element_red: the colour alone in a crush line (the label without "Element"). */
function elementShort(labelFor, cls) {
  return metaOf(labelFor, cls).single.replace(/\s+Elements?$/i, '');
}

/**
 * Ours (call 1): "Crush 1 Beryl (makes 20 Red, 4 Blue, 2 Green)" for a crush step's `crush` data (the planner's
 * own row: buildSequence planFor, Glitch's elementSpec order), or '' for any other step.
 */
export function crushText(crush, labelFor = (cls) => cls) {
  if (!crush?.rock) return '';
  const rocks = Math.max(0, int(crush.rocks));
  const rock = metaOf(labelFor, crush.rock, rocks);
  const makes = Object.entries(crush.makes || {})
    .filter(([, n]) => n > 0)
    .map(([el, n]) => `${fuelNum(n)} ${elementShort(labelFor, el)}`)
    .join(', ');
  return CRAFTYBOT_COPY.crushLine(rocks, rocks === 1 ? rock.single : rock.plural, makes || 'nothing');
}

/** Ours (call 1): "Left over: 19 Red, 3 Blue, 1 Green. ..." for a plan's crush_left, or '' when none is left. */
export function leftOverText(left, where, labelFor = (cls) => cls) {
  // The crush line's order (shiny, red, blue, green), so the two lines read alike.
  const rows = ['element_shiny', 'element_red', 'element_blue', 'element_green'].filter((el) => Number(left?.[el]) > 0).map((el) => `${fuelNum(left[el])} ${elementShort(labelFor, el)}`);
  return rows.length ? CRAFTYBOT_COPY.leftOver(rows.join(', '), where === 'pack', where === 'tower' ? 'Tower' : 'house') : '';
}

/**
 * Ours (Austin 2026-12-19, Explainer dec-19-crafty-bot-polish call 2): what job `qi` waits for, in words, or ''
 * while it can run (or is done). Every reason the rules stop a job on: a fuel halt (checkStepFuel, the only
 * `halted`), a pause, a machine step while the bot rides in the pack (doUseMachine/doFetchMachine cancel
 * with noMachinesInPack), and a plan that can make none (craft_complete count 0) for a missing tool, a
 * worn-out tool (`world` given: one is there but has too little wear left), a missing full jar (#954), a
 * missing machine, or a missing ingredient. Tools and machines come first: they are what #964 could not see.
 * #1628: the place it names is where it reads: "house or pack" (set down, or carried in the house: the world's
 * `places`), else "pack".
 */
export function jobWaiting(bot, qi, labelFor = (cls) => cls, world = null, words = CRAFTYBOT_COPY) {
  const row = bot.queue[qi];
  if (!row || isComplete(bot, qi)) return '';
  if (row.halted) {
    const need = haltFuelNeed(row);
    return need > 0 ? CRAFTYBOT_COPY.haltedFuel(need) : 'Job Halted';
  }
  if (row.paused) return CRAFTYBOT_COPY.waitPaused;
  const seq = row.seq || [];
  const home = bot.where === 'tower' ? 'Tower' : 'house';
  const place = world?.places || (bot.where === 'pack' ? 'pack' : `${home} or pack`);
  const an = (cls, adj = '') => {
    const m = metaOf(labelFor, String(cls).split('|')[0]);
    if (!adj) return missingText(cls, 1, (c, n) => metaOf(labelFor, c, n));
    return `${/^[aeiou]/i.test(adj) ? 'an' : 'a'} ${adj} ${m.single}`;
  };
  if (bot.where === 'pack') {
    const machine = seq.find((st) => st.type === 'fetch_machine' || st.type === 'use_machine');
    if (machine) return words.waitMachinePack(an(machine.data.machine || machine.data.class_id));
  }
  const last = seq[seq.length - 1];
  if ((Number(last?.data?.count) || 0) > 0) return '';
  for (let i = 0; i < seq.length; i += 1) {
    const st = seq[i];
    if (st.type !== 'fetch_tool' && st.type !== 'fetch_machine') continue;
    if ((Number(st.data.source_count) || 0) >= (Number(st.data.count) || 1)) continue;
    if (st.data.full) return words.waitTool(an(st.data.class_id, 'full'), place);
    // A tool's alternatives the source holds none of are one step each (sequenceStep): "a Grinder or ...".
    const alts = [st.data.class_id];
    while (st.type === 'fetch_tool' && seq[i + 1]?.type === 'fetch_tool' && !seq[i + 1].data.full
      && !(Number(seq[i + 1].data.source_count) > 0) && seq[i + 1].data.tool_wear === st.data.tool_wear) {
      i += 1;
      alts.push(seq[i].data.class_id);
    }
    const cls = alts.join('|');
    const worn = st.type === 'fetch_tool' && st.data.tool_wear > 0 && world
      && cls.split('|').some((t) => world.count(t) > 0);
    // A machine works where it stands: only the house (or the Tower it stands in) holds one.
    return words.waitTool(worn ? an(cls, 'working') : an(cls), st.type === 'fetch_machine' ? home : place);
  }
  for (const [cls, n] of Object.entries(row.missing_ingredients || {})) {
    if (!(n > 0)) continue;
    const m = metaOf(labelFor, cls, n);
    return words.waitIngredient(n, n === 1 ? m.single : m.plural, place);
  }
  return '';
}

/** Ours (I606): a recipe row's words for what is missing, shorter than a waiting job's. */
const RECIPE_NEEDS = Object.freeze({
  waitTool: (what) => `Needs ${what}`,
  waitMachinePack: () => 'Set me down in your house first',
  waitIngredient: (n, name) => `Needs ${fuelNum(n)} more ${name}`,
});

/**
 * Ours (idea I606, Austin 2026-12-23; Glitch's list was names alone): how many of `cls` the bot could make with
 * what it can reach now, { count, need }: `need` is the first thing missing when it can make none. The
 * planner's own answer (buildSequence), so it is what the job would do; fuel is not counted (it can be added).
 */
export function canMake(world, cls, labelFor = (c) => c, where = 'interior') {
  const spec = craftybotSpec(cls);
  if (!spec) return { count: 0, need: '' };
  const one = buildSequence(world, spec, 1, {});
  const done = (seq) => Number(seq[seq.length - 1]?.data?.count) || 0;
  const machine = where === 'pack' && one.some((st) => st.type === 'fetch_machine' || st.type === 'use_machine');
  if (done(one) > 0 && !machine) return { count: Math.max(1, done(buildSequence(world, spec, CRAFTYBOT.MAX_QUANTITY, {}))), need: '' };
  const { missing_ingredients: missing } = one[one.length - 1].data;
  const row = { item: cls, count: 1, crafted: 0, seq: one, missing_ingredients: missing };
  return { count: 0, need: jobWaiting({ queue: [row], where }, 0, labelFor, world, RECIPE_NEEDS) };
}

/** PURE: recipe rows ({ name, count }) with what can be made first, the most first; the rest by name. */
export function sortByCanMake(rows) {
  return [...rows].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** PURE: a recipe row's line: "You can make 12", or what is missing. */
export function canMakeText({ count, need }) {
  if (count > 0) return `You can make ${count >= CRAFTYBOT.MAX_QUANTITY ? `${CRAFTYBOT.MAX_QUANTITY} or more` : fuelNum(count)}`;
  return need;
}

/** Ours (I606): what is finished and waiting, [{ cls, n }]. Not the job the bot is on: taking from it stops what it is doing. */
export function finishedJobs(bot) {
  return bot.queue
    .map((row, i) => ({ cls: row.item, n: int(row.crafted), busy: bot.active === i && !row.halted && !row.paused && !isComplete(bot, i) }))
    .filter((r) => r.n > 0 && !r.busy)
    .map(({ cls, n }) => ({ cls, n }));
}

/** Ours (call 5): the footer's crystal line while the bot has no crystal past the three it came with. */
export function queueHint(bot) {
  const n = int(bot.crystals);
  if (n >= int(bot.slots, CRAFTYBOT.CRYSTAL_SLOTS) || n > CRAFTYBOT.START_CRYSTALS) return '';
  return CRAFTYBOT_COPY.queueHint(queueSizeMax(bot));
}

/**
 * clientUpdate: jobs with done/total, status (txt), and each fetch/craft
 * component with its own status ('complete' | 'pending' | 'missing' |
 * 'halted' | 'active') and the "You are missing ..." line.
 */
export function craftybotView(bot, labelFor = (cls, n) => cls, world = null) {
  const jobs = bot.queue.map((row, qi) => {
    const st = queueIndexStatus(bot, qi);
    const need = haltFuelNeed(row);
    // Call 2 (ours): a job that cannot go on says what it waits for and where the bot looks for it.
    const waiting = st.scan === 'active' ? '' : jobWaiting(bot, qi, labelFor, world);
    let txt = 'Waiting';
    if (st.complete) txt = 'Complete';
    else if (st.halted) txt = need > 0 ? CRAFTYBOT_COPY.haltedFuel(need) : 'Job Halted';
    else if (st.scan === 'active') txt = `Crafting ${st.craftable}/${st.total}`;
    else if (waiting) txt = waiting;
    else if (st.scan === 'scan_pending') txt = 'Pending';
    const missing = { ...(row.missing_ingredients || {}), ...(row.missing_tools || {}) };
    const components = [];
    row.seq.forEach((step, j) => {
      let type;
      let classes;
      let counts;
      let tool = '';
      let key;
      if (step.type === 'fetch_ingredient' || step.type === 'fetch_tool' || step.type === 'fetch_machine') {
        type = 'fetch';
        key = step.data.class_id;
        classes = [step.data.class_id];
        counts = [step.data.count];
      } else if (step.type === 'craft' || step.type === 'use_machine') {
        type = 'craft';
        key = step.data.class_id[0];
        classes = step.data.class_id;
        counts = step.data.count;
        tool = step.data.tool || step.data.machine;
      } else return;
      const missingCount = missing[key] || 0;
      let status = 'pending';
      let text = '';
      let canStart = step.can_step;
      if (st.complete) {
        status = 'complete';
        canStart = true;
      } else if (step.can_step) {
        if (row.activeSeq === j && st.halted) {
          status = 'halted';
          text = need > 0 ? CRAFTYBOT_COPY.haltedStepFuel(need, bot.fuel) : CRAFTYBOT_COPY.haltedStep;
        } else if (missingCount > 0) {
          status = 'missing';
          text = `You are missing ${missingText(key, missingCount, labelFor)}`;
        } else if (bot.active === qi) {
          if (row.activeSeq > j) status = 'complete';
          else if (row.activeSeq === j) status = 'active';
        }
      } else if (missingCount > 0) {
        status = 'missing';
        text = `You are missing ${missingText(key, missingCount, labelFor)}`;
      }
      const crush = step.data.crush ? { crush: step.data.crush } : {};
      components.push({ type, item_classes: classes, counts, counts_missing: [missingCount], tool_class: tool, status, can_start: canStart, status_txt: text, ...crush });
    });
    const left = row.seq[row.seq.length - 1]?.data?.crush_left;
    return {
      item_class: row.item,
      done: st.done,
      total: st.total,
      craftable_count: st.craftable,
      fuel_need: need,
      waiting,
      ...(left && !st.complete ? { crush_left: left } : {}),
      status: {
        is_complete: st.complete,
        is_active: !st.complete && st.scan === 'active',
        is_missing: false,
        is_paused: st.paused,
        is_locked: st.locked,
        is_halted: st.halted,
        txt: txt,
      },
      components,
    };
  });
  return {
    jobs,
    jobs_max: queueSizeMax(bot),
    jobs_count: queueSize(bot),
    crystal_count: bot.crystals,
    crystal_max: bot.slots,
    crystal_hp: bot.crystalHp,
    fuel_count: bot.fuel,
    fuel_max: CRAFTYBOT.MAX_FUEL,
    queue_hint: queueHint(bot),
  };
}

/** utils.get_string_list_from_class_tsid: "a Knife & Board", "some Cherries", "an X or Y". */
export function missingText(cls, count, labelFor) {
  let out = '';
  const items = String(cls).split('|');
  items.forEach((c, i) => {
    const meta = labelFor(c, count);
    if (i === 0) out += count === 1 ? (meta.article || 'a') : 'some';
    if (i > 0) out += ' or';
    out += ` ${count === 1 ? meta.single : meta.plural}`;
  });
  return out;
}

/** The status line under the active job (CraftyActiveElementUI): "Fetching 3 Cherries" / "Crafting ...". */
export function activeLine(job, labelFor) {
  if (job.status.is_complete) return 'Job Complete!';
  const c = job.components.find((x) => x.status === 'active');
  if (!c) return CRAFTYBOT_COPY.idleStatus;
  const parts = c.item_classes.map((cls, k) => {
    const n = c.counts[k];
    const first = String(cls).split('|')[0];
    const meta = labelFor(first, n);
    return n ? `${n} ${n !== 1 ? meta.plural : meta.single}` : meta.plural;
  });
  return `${c.type === 'fetch' ? 'Fetching' : 'Crafting'} ${parts.join(', ')}`;
}

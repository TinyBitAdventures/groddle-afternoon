import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  AK_DROP_TABLE_IDS,
  akDropItems,
  BATTERFLY,
  HERDKEEPING,
  INCUBATION,
  PLOP,
  REMOTE_MACHINES,
  STICK_DISTANCE,
  STICK_PLACE_ONLY,
  advanceYard,
  applyKinshipDrop,
  batterflyCountForStreet,
  canNameAnimal,
  capturePiggy,
  captureVerbState,
  collectMachine,
  createMachine,
  depositFeeder,
  drainPlops,
  examinePlop,
  feedBaby,
  feedBatterfly,
  feedPiggyStack,
  piggySnackLine,
  piggySnackOnly,
  guanoForFoodCounter,
  hatchIncubation,
  hogtieEscapeDelayMs,
  husbandryPack,
  incubationPhase,
  isBatterflyHabitat,
  machineIntervalMs,
  nameAnimal,
  namedAnimalLabel,
  namingVerbs,
  normalizeHusbandryPack,
  ownGuanoDue,
  passiveGuano,
  queuePlops,
  releaseHogtied,
  sanitizeAnimalName,
  animalNameHint,
  animalNameAsSaved,
  startIncubation,
  stepHogtie,
  stickPlaceState,
  takePlop,
} from '../public/js/animal-husbandry.js?v=54ff1ea2';
import { animalStatusLabel, piggyFeedTip, pickerEmptyLine, pickerMaxCount, pickerOptionsFor, pickerTakesCount, listAnimalFeedOptions, createAnimalState } from '../public/js/animals.js?v=c2d1133a';
import { getVerbsFor, runVerb } from '../public/content.js?v=74ce319e';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=c5988860';
import { animalHusbandryFeature, batterflyPlacementGroups, normalizeHusbandrySlot } from '../public/js/features/animal-husbandry-feature.js?v=494fc0d2';

const here = dirname(fileURLToPath(import.meta.url));
const publicDir = join(here, '../public');
const seq = (...values) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
};

describe('Batterflies and Guano (npc_batterfly.js)', () => {
  it('releases guano at the source base-cost thresholds and upgrades', () => {
    assert.deepEqual(guanoForFoodCounter(14), { guano: 0, response: 'feed_no_guano' });
    assert.equal(guanoForFoodCounter(15).guano, 1);
    assert.equal(guanoForFoodCounter(50).guano, 2);
    assert.equal(guanoForFoodCounter(99).guano, 2);
    assert.equal(guanoForFoodCounter(100).guano, 3);
    assert.equal(guanoForFoodCounter(50, ['batterfly_bonus_guano']).guano, 3);
    assert.equal(guanoForFoodCounter(80, ['batterfly_bonus_guano_2']).guano, 5);
  });

  it('accumulates food value across feeds and resets when it poops', () => {
    const state = {};
    const inv = { cherry: 20, meat: 10 };
    let res = feedBatterfly(state, inv, 'cherry', 14, { rng: () => 0 });
    assert.equal(res.ok, true);
    assert.equal(res.guano, 0);
    assert.equal(state.foodCounter, 14);
    res = feedBatterfly(state, inv, 'cherry', 1, { rng: () => 0 });
    assert.equal(res.guano, 1);
    assert.equal(state.foodCounter, 0);
    assert.equal(inv.cherry, 5);
    res = feedBatterfly(state, inv, 'meat', 10, { rng: () => 0 });
    assert.equal(res.guano, 3);
    assert.match(res.msg, /You fed the Batterfly 10 Meat.*"released" 3 guano/);
    assert.equal(feedBatterfly(state, inv, 'meat', 1).ok, false);
  });

  it('drops one guano an hour while the street holds fewer than 10', () => {
    const state = {};
    const t0 = 1_000_000;
    assert.equal(passiveGuano(state, t0, 0), 0);
    assert.equal(passiveGuano(state, t0 + BATTERFLY.passiveIntervalMs - 1, 0), 0);
    assert.equal(passiveGuano(state, t0 + 3 * BATTERFLY.passiveIntervalMs, 0), 3);
    assert.equal(passiveGuano(state, t0 + 20 * BATTERFLY.passiveIntervalMs, 8), 2);
  });

  it('online the hourly Guano is the server\'s pile: this page\'s clock pays what it owed before, once', () => {
    const H = BATTERFLY.passiveIntervalMs;
    const t0 = 50_000_000;
    // Solo, or a server from before the shared pile: the page's own clock, as ever.
    const solo = {};
    assert.equal(ownGuanoDue(solo, t0, 0, false), 0);
    assert.equal(ownGuanoDue(solo, t0 + 3 * H, 0, false), 3);
    // Not known yet who keeps the street's Guano: nothing moves, the clock included.
    const waiting = { passiveAt: t0 };
    assert.equal(ownGuanoDue(waiting, t0 + 5 * H, 0, null), 0);
    assert.equal(waiting.passiveAt, t0);
    // The server took over two hours after this page's last Guano: those two still land, once.
    const mine = { passiveAt: t0 };
    const since = t0 + 2 * H + 1000;
    assert.equal(ownGuanoDue(mine, t0 + 30 * H, 0, { since }), 2);
    assert.equal(ownGuanoDue(mine, t0 + 31 * H, 0, { since }), 0);
    assert.equal(ownGuanoDue(mine, t0 + 90 * H, 0, { since }), 0);
    // Their own street cap still holds for what was owed.
    const full = { passiveAt: t0 };
    assert.equal(ownGuanoDue(full, t0 + 30 * H, 9, { since: t0 + 20 * H }), 1);
    // A first visit after the server took over owes nothing, then or later.
    const fresh = {};
    assert.equal(ownGuanoDue(fresh, t0 + 40 * H, 0, { since }), 0);
    assert.equal(ownGuanoDue(fresh, t0 + 50 * H, 0, { since }), 0);
    // The page's own clock again (a server from before): it starts from now, not from the hours the server counted.
    assert.equal(ownGuanoDue(mine, t0 + 90 * H + 10, 0, false), 0);
    assert.equal(ownGuanoDue(mine, t0 + 91 * H + 10, 0, false), 1);
    // Before the server's start by this page's clock (a clock a little behind): its own clock still runs.
    const early = { passiveAt: t0 };
    assert.equal(ownGuanoDue(early, t0 + H, 0, { since: t0 + 2 * H }), 1);
    assert.equal(early.passiveAt, t0 + H);
    assert.equal(ownGuanoDue({ passiveAt: t0 }, t0 + 9 * H, 0, { since: 0 }), 0);
  });

  it('draws the saved piles before the catch-up adds its own, so no pile stands twice', () => {
    // dropGuano draws the pile it adds. Rows drawn after the catch-up gave a new pile two copies,
    // and picking up each copy paid its whole count.
    const src = readFileSync(new URL('../public/js/features/animal-husbandry-feature.js', import.meta.url), 'utf8');
    const body = src.slice(src.indexOf('function spawnStreet('), src.indexOf('// Named animals keep their names'));
    // (Each pile on its own floor: onFloor, the house's floors share one herd since 2026-11-28.)
    const rows = body.indexOf("for (const row of onFloor(engine, s.guano)) buildPile(engine, 'guano', row);");
    const catchUp = body.indexOf('ownHourlyGuano(engine, now())');
    assert.ok(rows > 0 && catchUp > 0, 'both steps are in spawnStreet');
    assert.ok(rows < catchUp, 'saved rows are drawn first');
    assert.equal(body.split("buildPile(engine, 'guano', row)").length - 1, 1, 'the rows are drawn once');
  });

  it('lives where the live street pages listed Batterflies, as many as they did', () => {
    // isBatterflyHabitat is the cave-street test the seasons keep out of.
    assert.equal(isBatterflyHabitat({ label: 'Lapulapu Caverns', hubName: 'Old Groddle Forest' }), true);
    assert.equal(isBatterflyHabitat({ label: 'Dokk Rokk', internalLabel: 'nottis_cavern_07', hubName: 'Nottis' }), true);
    assert.equal(isBatterflyHabitat({ label: 'Hechey Track', hubName: 'Groddle Forest' }), false);
    const catalog = JSON.parse(readFileSync(join(publicDir, 'assets/content/street-ecology.json'), 'utf8'));
    setStreetEcologyCatalog(catalog);
    const index = JSON.parse(readFileSync(join(publicDir, 'assets/streets/index.json'), 'utf8')).streets;
    const counts = Object.fromEntries(Object.keys(index).map((tsid) => [tsid, batterflyCountForStreet({ tsid, ...index[tsid] })]).filter(([, n]) => n));
    // 60 from the census, and #1220's three Vantalu caves from their panoramas (tools/ecology/street-animals-research.json).
    assert.equal(Object.keys(counts).length, 63);
    for (const [tsid, n] of Object.entries(counts)) assert.equal(n, catalog.batterflies[tsid].count, tsid);
    // A cave's added ones are an aside after the record's (none): Guraibe Gran's 2.
    assert.deepEqual(batterflyPlacementGroups({ tsid: 'GIFC768I7UG2F88' }), [{ key: 'batterfly', count: 2, clearance: 120, aside: true }]);
    // Churni Sanctum (Ilmenskie Deeps): 4 on its August 2012 page; Hechey Track: none.
    assert.equal(counts.GA9114MS8B32FB2, 4);
    assert.equal(batterflyCountForStreet({ tsid: 'GLI2V0UN7RD1T2J' }), 0);
    assert.deepEqual(batterflyPlacementGroups({ tsid: 'GA9114MS8B32FB2' }), [{ key: 'batterfly', count: 4, clearance: 120 }]);
    assert.deepEqual(batterflyPlacementGroups({ tsid: 'GLI2V0UN7RD1T2J' }), []);
    // #478: the loading card's early Home to: names them before the street is built.
    assert.deepEqual(animalHusbandryFeature.homeToTargets({ tsid: 'GA9114MS8B32FB2' }).map((r) => r.classId), Array(4).fill('npc_batterfly'));
    assert.deepEqual(animalHusbandryFeature.homeToTargets({ tsid: 'GLI2V0UN7RD1T2J' }), []);
  });
});

describe('Piggy feeding and Piggy Plop (npc_animal feed, plop.js)', () => {
  it('feeds a whole stack, gives 2 XP only for hungry 5+ base-cost food, and queues plops per 3 crops', () => {
    const state = { hunger: 1 };
    let res = feedPiggyStack(state, 'potato', 9);
    assert.equal(res.count, 9);
    assert.equal(res.xp, 2);
    assert.equal(state.hunger, 0);
    assert.deepEqual(res.plops, [{ type: 'seed_potato', num: 3 }]);
    assert.equal(state.crops.seed_potato, 0);
    res = feedPiggyStack(state, 'potato', 1);
    assert.equal(res.xp, 0, 'not hungry any more');
    assert.deepEqual(res.plops, []);
    res = feedPiggyStack(state, 'potato', 2);
    assert.deepEqual(res.plops, [{ type: 'seed_potato', num: 1 }], 'the counter reached 3 across feeds; num is this feed / 3');
    assert.deepEqual(feedPiggyStack({}, 'pumpkin', 1).plops, [{ type: 'seed_pumpkin', num: 2 }]);
    assert.deepEqual(feedPiggyStack({}, 'cherry', 5).plops, [], 'cherries are not crops');
    assert.equal(feedPiggyStack({}, 'pumpkin', 50).count, 11, 'one stack (pumpkin stackmax 11)');
  });

  it('says when a feed under base cost 5 does not fill a hungry Piggy (npc_piggy.js 671-674)', () => {
    const hungry = { hunger: 10, croaking: true };
    let res = feedPiggyStack(hungry, 'cherry', 1);
    assert.equal(res.snack, "The Piggy ate the Cherry, but it's still hungry. Something more filling would help.");
    assert.equal(hungry.hunger, 10, 'the rule stays: a Cherry never clears the hunger');
    assert.equal(res.xp, 0);
    assert.match(res.msg, /You fed the Piggy 1 Cherry/, 'the feed line is unchanged');
    assert.match(feedPiggyStack({ hunger: 1 }, 'grain', 3).snack, /ate the Grains?, but it's still hungry/i);
    assert.match(feedPiggyStack({ hunger: 2, userName: 'Hamlet' }, 'plum', 1).snack, /^The Hamlet ate the plum,/i);
    for (const cls of ['cherry', 'grain', 'plum', 'spinach', 'rice', 'onion', 'cucumber']) {
      assert.equal(piggySnackOnly({ hunger: 4 }, cls), true, `${cls} is a snack`);
    }
    res = feedPiggyStack({ hunger: 10 }, 'potato', 1);
    assert.equal(res.snack, '', 'filling food: no line');
    assert.equal(res.xp, 2);
    assert.equal(feedPiggyStack({ hunger: 0 }, 'cherry', 1).snack, '', 'not hungry: no line');
    assert.equal(piggySnackLine({}, 'cherry'), '', 'no hunger read as not hungry');
    // The content verb carries it for game.js, solo and on a shared street Piggy (whose hunger is the server's copy).
    const target = { classId: 'npc_piggy', state: { ...createAnimalState('npc_piggy'), hunger: 5 } };
    const pc = { energy: 80, mood: 50, imagination: 0, xp: 0 };
    const snack = runVerb(target, 'feed:onion:2', { pc, inv: { onion: 2 } });
    assert.equal(snack.ok, true);
    assert.match(snack.snack, /ate the onions?, but it's still hungry/i);
    assert.equal(target.state.hunger, 5);
    const full = runVerb(target, 'feed:potato:1', { pc, inv: { potato: 1 } });
    assert.equal(full.snack, '');
    assert.equal(target.state.hunger, 0);
  });

  it('Feed what? calls a food under base cost 5 a snack for a hungry Piggy only', () => {
    const cherry = { classTsid: 'cherry', label: 'Cherry', have: 5 };
    assert.equal(piggyFeedTip('npc_piggy', { hunger: 5 }, cherry), "Cherry (you have 5) · a snack, it won't fill a hungry Piggy");
    assert.equal(piggyFeedTip('npc_piggy', { hunger: 0 }, cherry), '', 'not hungry: the usual footer');
    assert.equal(piggyFeedTip('npc_piggy', { hunger: 5 }, { classTsid: 'potato', label: 'Potato', have: 2 }), '', 'filling food');
    assert.equal(piggyFeedTip('npc_batterfly', { hunger: 5 }, cherry), '', 'only a Piggy');
  });

  it('a snack that left a Piggy hungry does not read "Well fed"', () => {
    const state = { ...createAnimalState('npc_piggy'), hunger: 2 };
    feedPiggyStack(state, 'cherry', 1);
    state.fed = true;
    assert.equal(animalStatusLabel('npc_piggy', state), 'Hungry · pet before nibbling');
    feedPiggyStack(state, 'potato', 1);
    assert.equal(animalStatusLabel('npc_piggy', state), 'Well fed · wants a little love');
  });

  it('plops 2-7 seeds at a time, five seconds apart', () => {
    const queue = [{ type: 'seed_corn', num: 10 }];
    assert.deepEqual(takePlop(queue, () => 0), { seedClass: 'seed_corn', seedCount: 2, more: true });
    assert.equal(queue[0].num, 8);
    assert.equal(takePlop(queue, () => 0.999).seedCount, 7);
    assert.deepEqual(takePlop(queue, () => 0.999), { seedClass: 'seed_corn', seedCount: 1, more: false });
    const target = {};
    queuePlops(target, [{ type: 'seed_carrot', num: 9 }], 1000);
    const first = drainPlops(1000, () => 0);
    assert.equal(first.length, 1);
    assert.equal(drainPlops(5999, () => 0).length, 0);
    assert.equal(drainPlops(6000, () => 0).length, 1);
  });

  it('examines a plop into its seeds (default one Corn Seed)', () => {
    assert.deepEqual(examinePlop({ seedClass: 'seed_potato', seedCount: 4 }).seedCount, 4);
    const fallback = examinePlop({ seedCount: 0 });
    assert.equal(fallback.seedClass, 'seed_corn');
    assert.equal(fallback.seedCount, 1);
  });

  it('Feed asks how many for a Piggy and the content verb feeds the stack', () => {
    assert.equal(pickerTakesCount('npc_piggy', 'feed'), true);
    assert.equal(pickerTakesCount('npc_chicken', 'feed'), false);
    assert.equal(pickerTakesCount('npc_batterfly', 'feed'), true);
    assert.equal(pickerTakesCount('piggy_feeder', 'deposit'), true);
    assert.equal(pickerMaxCount('npc_piggy', 'pumpkin', { pumpkin: 40 }), 11);
    const target = { classId: 'npc_piggy', state: createAnimalState('npc_piggy') };
    const inv = { potato: 12 };
    const pc = { energy: 80, mood: 50, imagination: 0, xp: 0 };
    const result = runVerb(target, 'feed:potato:9', { pc, inv });
    assert.equal(result.ok, true);
    assert.equal(inv.potato, 3);
    assert.equal(result.fedCount, 9);
    assert.deepEqual(result.plops, [{ type: 'seed_potato', num: 3 }]);
    assert.match(result.msgs[0], /You fed the Piggy 9 potato/i);
    assert.ok(listAnimalFeedOptions('npc_batterfly', { meat: 1, plank: 2 }).some((o) => o.classTsid === 'meat'));
    assert.ok(!listAnimalFeedOptions('npc_batterfly', { meat: 1, plank: 2 }).some((o) => o.classTsid === 'plank'));
  });
});

describe('Incubation and baby animals (npc_chicken.js, chick/piglet/caterpillar.js)', () => {
  it('needs Animal Husbandry, takes one egg, and hatches after 60 s', () => {
    const chicken = { classId: 'npc_chicken', state: createAnimalState('npc_chicken') };
    const pc = { energy: 80, mood: 50 };
    assert.equal(getVerbsFor(chicken, { pc, inv: {} }).some((v) => v.id === 'incubate'), false);
    const verb = getVerbsFor(chicken, { pc, inv: { chicken_egg: 1 }, learned: [INCUBATION.skill] }).find((v) => v.id === 'incubate');
    assert.equal(verb.picker, 'incubate');
    assert.deepEqual(pickerOptionsFor('npc_chicken', 'incubate', { chicken_egg: 1, egg_plain: 3 }).map((o) => o.classTsid), ['chicken_egg']);
    const inv = { butterfly_egg: 1 };
    const res = runVerb(chicken, 'incubate:butterfly_egg', { pc, inv, learned: [INCUBATION.skill], rng: () => 0 });
    assert.equal(res.ok, true);
    assert.equal(inv.butterfly_egg, 0);
    const busy = getVerbsFor(chicken, { pc, inv, learned: [INCUBATION.skill] }).find((v) => v.id === 'incubate');
    assert.equal(busy.enabled, false);
    const t = chicken.state.incubationStartedAt;
    assert.equal(incubationPhase(chicken.state, t + 29_999), 'sitting');
    assert.equal(incubationPhase(chicken.state, t + 30_000), 'halfway');
    assert.equal(incubationPhase(chicken.state, t + 60_000), 'complete');
    const hatched = hatchIncubation(chicken.state, inv, { rng: () => 0.5 });
    assert.equal(hatched.itemClass, 'caterpillar');
    assert.equal(hatched.count, 1);
    assert.equal(hatched.counter, 'eggs_incubated:butterfly_egg');
    assert.equal(inv.caterpillar, 1);
    assert.equal(chicken.state.incubatingEgg, undefined);
    assert.equal(startIncubation({}, { chicken_egg: 1 }, 'chicken_egg', 0).ok, true);
    const twins = {};
    startIncubation(twins, { piggy_egg: 1 }, 'piggy_egg', 0);
    const twinInv = {};
    assert.equal(hatchIncubation(twins, twinInv, { upgrades: ['animal_husbandry_twin_animals_2'], rng: () => 0.05 }).count, 2);
    assert.equal(twinInv.piglet, 2);
  });

  it('grows babies on the source feed counts', () => {
    normalizeHusbandryPack({});
    const inv = { chick: 1, grain: 12, caterpillar: 1, tiny_bubble: 1, piglet: 1, potato: 3, apple: 2 };
    for (let i = 0; i < 9; i += 1) assert.equal(feedBaby('chick', inv, 'grain').grew, null);
    const grown = feedBaby('chick', inv, 'grain');
    assert.equal(grown.grew, 'npc_chicken');
    assert.equal(grown.counter, 'animals_grown:chick');
    assert.equal(inv.chick, 0);
    assert.equal(feedBaby('caterpillar', inv, 'tiny_bubble').grew, 'npc_butterfly');
    assert.equal(feedBaby('piglet', inv, 'apple').ok, false, 'piglets eat crops');
    feedBaby('piglet', inv, 'potato');
    feedBaby('piglet', inv, 'potato');
    assert.equal(feedBaby('piglet', inv, 'potato').grew, 'npc_piggy');
  });

  it('#389: Request incubation with no egg says the chicken line, not the feeding one', () => {
    assert.equal(INCUBATION.noEggLine, "Chickens incubate eggs. You don't have any!");
    const chicken = { classId: 'npc_chicken', label: 'Chicken', state: createAnimalState('npc_chicken') };
    const verb = getVerbsFor(chicken, { pc: { energy: 80, mood: 50 }, inv: { apple: 2 }, learned: [INCUBATION.skill] }).find((v) => v.id === 'incubate');
    assert.equal(verb.emptyMsg, INCUBATION.noEggLine);
    assert.deepEqual(pickerOptionsFor('npc_chicken', 'incubate', { apple: 2 }), []);
    assert.equal(pickerEmptyLine('incubate', 'Chicken'), INCUBATION.noEggLine);
    assert.equal(pickerEmptyLine('feed', 'Piggy'), "You don't have anything this Piggy wants to eat.");
    assert.equal(pickerEmptyLine('feed', 'Chick', 'With what?'), 'With what?');
    // Both empty fallbacks (the menu's second level and the picker) use it, and the chicken says it.
    const game = readFileSync(join(publicDir, 'game.js'), 'utf8');
    assert.doesNotMatch(game, /wants to eat\.`/);
    assert.equal((game.match(/pickerEmptyLine\(verbId, target\.label, verb\?\.emptyMsg\)/g) || []).length, 2);
    assert.match(game, /function sayNoEggs[\s\S]{0,200}showSpeechBubble\(target, \{ text: pickerEmptyLine\('incubate'\), durationMs: 5000 \}\)/);
  });
});

describe('#604: the naming box says what a name drops, live', () => {
  it('32 characters, unified NFC Unicode letters, numbers, spaces and basic punctuation', () => {
    assert.equal(animalNameAsSaved('Dr. Oink!'), 'Dr. Oink!');
    assert.equal(animalNameAsSaved("Mr O'Hare-Smythe"), "Mr O'Hare-Smythe");
    assert.equal(animalNameAsSaved('Mr O\u2019Hare'), "Mr O'Hare", 'a phone\'s curly apostrophe is the straight one');
    assert.equal(animalNameAsSaved('x'.repeat(40)).length, 32);
    assert.equal(animalNameAsSaved('El Jalapeño'), 'El Jalapeño');
    assert.equal(animalNameAsSaved('El Jalapen\u0303o'), 'El Jalapeño', 'decomposed diacritics NFC-normalized');
    assert.equal(animalNameAsSaved('¡Hola, Señor Piña!'), '¡Hola, Señor Piña!');
    assert.equal(animalNameAsSaved('¿Qué tal?'), '¿Qué tal?');
    assert.equal(animalNameAsSaved('Café-au-Lait'), 'Café-au-Lait');
    assert.equal(animalNameAsSaved('Oink \u{1F437}'), 'Oink', 'no emoji');
  });
  it('a clean name has no hint and OK is on', () => {
    assert.deepEqual(animalNameHint('npc_piggy', 'Wilbur'), { saved: 'Wilbur', ok: true, rule: '', savedLine: '' });
    assert.deepEqual(animalNameHint('npc_piggy', 'El Jalapeño'), { saved: 'El Jalapeño', ok: true, rule: '', savedLine: '' });
    assert.deepEqual(animalNameHint('npc_piggy', '¡Hola, Señor Piña!'), { saved: '¡Hola, Señor Piña!', ok: true, rule: '', savedLine: '' });
    assert.deepEqual(animalNameHint('npc_piggy', '¿Qué tal?'), { saved: '¿Qué tal?', ok: true, rule: '', savedLine: '' });
  });
  it('dropped characters are named and the saved name shows', () => {
    assert.deepEqual(animalNameHint('npc_piggy', 'Dr. Oink!'), { saved: 'Dr. Oink!', ok: true, rule: '', savedLine: '' });
    const h = animalNameHint('npc_piggy', 'Dr. Oink @home');
    assert.equal(h.ok, true);
    assert.equal(h.rule, "Piggies only spell letters, numbers, spaces and ' - . , ! ? ¡ ¿.");
    assert.equal(h.savedLine, 'Saved as: Dr. Oink home');
    assert.equal(animalNameHint('npc_chicken', 'Dr Clucksalot #1').rule, "Chickens only spell letters, numbers, spaces and ' - . , ! ? ¡ ¿.");
    const curly = animalNameHint('npc_piggy', 'O\u2019Hare');
    assert.deepEqual([curly.rule, curly.savedLine], ['', "Saved as: O'Hare"], 'a curly apostrophe is not dropped');
  });
  it('nothing left: OK is off, and the box says so', () => {
    const h = animalNameHint('npc_piggy', '+×÷=/_<>[])(*&^%$#@!-\'":;,?.');
    assert.equal(h.ok, false, 'no letter or number left');
    assert.equal(h.saved, "!-',?.");
    assert.equal(h.rule, "Piggies only spell letters, numbers, spaces and ' - . , ! ? ¡ ¿.");
    assert.equal(h.savedLine, 'Nothing would be left to save.');
    const punctOnly = animalNameHint('npc_piggy', '¡!?');
    assert.equal(punctOnly.ok, false, 'punctuation-only name rejected');
    assert.equal(punctOnly.savedLine, 'Nothing would be left to save.');
    assert.deepEqual(animalNameHint('npc_piggy', ''), { saved: '', ok: false, rule: '', savedLine: '' });
  });
  it('the box wires it: a live hint under the field, OK off when nothing is left; plain words, no em dash', () => {
    const feature = readFileSync(join(publicDir, 'js/features/animal-husbandry-feature.js'), 'utf8');
    assert.match(feature, /<div id="animal-name-hint" class="animal-name-hint" aria-live="polite" hidden>/);
    assert.match(feature, /input\.addEventListener\('input', showHint\);\n\s*showHint\(\);/);
    assert.match(feature, /okBtn\.disabled = !h\.ok;/);
    const lib = readFileSync(join(publicDir, 'js/animal-husbandry.js'), 'utf8');
    const fn = lib.slice(lib.indexOf('export function animalNameHint'), lib.indexOf('/** animal_naming.js canName'));
    assert.doesNotMatch(fn, /\u2014/);
  });
});

describe('Naming (animal_naming.js)', () => {
  it('needs Animal Kinship V, cleans names, and waits an hour before others rename', () => {
    const ctx = { learned: ['animalkinship_5'], playerId: 'player', nowS: 1000 };
    assert.equal(canNameAnimal({}, { ...ctx, learned: [] }), false);
    assert.equal(sanitizeAnimalName('Wil-bur! The 3rd ' + 'x'.repeat(40)).length <= 32, true);
    assert.equal(sanitizeAnimalName('Wil-bur! @home'), 'Wil-bur! home');
    assert.equal(nameAnimal('npc_piggy', {}, "-'.", ctx).ok, false, 'a name needs a letter or a number');
    assert.equal(nameAnimal('npc_piggy', {}, '¡!?', ctx).ok, false, 'punctuation-only is refused');
    const state = {};
    const res = nameAnimal('npc_piggy', state, 'Wilbur', ctx);
    assert.equal(res.ok, true);
    assert.equal(res.counter, 'animals_named:npc_piggy');
    assert.equal(res.bubble, 'And they shall call me "Wilbur"');
    assert.equal(namedAnimalLabel('npc_piggy', state), 'A Piggy Named Wilbur');
    assert.equal(canNameAnimal(state, { ...ctx, playerId: 'someone', nowS: 2000 }), false);
    assert.equal(canNameAnimal(state, { ...ctx, playerId: 'someone', nowS: 4601 }), true);
    assert.deepEqual(namingVerbs('npc_piggy', state, ctx).map((v) => v.id), ['rename']);
    const piggy = { classId: 'npc_piggy', state: createAnimalState('npc_piggy') };
    const verbs = getVerbsFor(piggy, { pc: { energy: 80, mood: 50 }, inv: {}, learned: ['animalkinship_5'] });
    assert.ok(verbs.some((v) => v.id === 'name'));
  });
});

describe('Herdkeeping (npc_piggy capture, hogtied_piggy.js)', () => {
  it('gates capture in source order and rewards success', () => {
    normalizeHusbandryPack({});
    const learned = [HERDKEEPING.skill];
    assert.equal(captureVerbState({ inv: { hogtied_piggy: 1 }, learned, energy: 50 }).reason, HERDKEEPING.handsFull);
    assert.equal(captureVerbState({ inv: {}, learned: [], energy: 50 }).reason, HERDKEEPING.noSkill);
    assert.equal(captureVerbState({ inv: {}, learned, energy: 20 }).reason, HERDKEEPING.noEnergy);
    const pc = { energy: 60, mood: 10, xp: 0, imagination: 0 };
    const inv = { pig_bait: 2 };
    const res = capturePiggy({ userName: 'Wilbur' }, { pc, inv, learned, streetTsid: 'S1', now: 1000, rng: () => 0.5 });
    assert.equal(res.ok, true);
    assert.equal(inv.pig_bait, 1);
    assert.equal(inv.hogtied_piggy, 1);
    assert.equal(pc.energy, 40);
    assert.equal(pc.mood, 40);
    // 50 iMG at 40% mood: stats_xp_apply_bonus x0.75 (G148, js/mood-xp.js).
    assert.equal(pc.xp, 38);
    assert.equal(res.questCounter, 'pigs_hogtied');
    assert.equal(captureVerbState({ inv: {}, learned, energy: 50, streetTsid: 'S1', now: 2000 }).reason, HERDKEEPING.locationLimit);
    assert.equal(captureVerbState({ inv: {}, learned, energy: 50, streetTsid: 'S2', now: 2000 }).reason, HERDKEEPING.exhausted);
    assert.equal(captureVerbState({ inv: {}, learned, energy: 50, streetTsid: 'S2', now: 1000 + HERDKEEPING.cooldownMs }).enabled, true);
    const step = stepHogtie(inv, 1000 + 61_000);
    assert.equal(step.xp, 2);
    const released = releaseHogtied(inv, () => 0);
    assert.equal(released.ok, true);
    assert.equal(released.name, 'Wilbur');
    assert.equal(inv.hogtied_piggy, 0);
  });

  it('fails 25% of the time for 30 mood, and escapes on a geometric five-minute timer', () => {
    normalizeHusbandryPack({});
    const pc = { energy: 60, mood: 50 };
    const inv = { pig_bait: 1 };
    const res = capturePiggy({}, { pc, inv, learned: [HERDKEEPING.skill], streetTsid: 'S9', now: 0, rng: seq(0.9, 0) });
    assert.equal(res.ok, false);
    assert.equal(pc.mood, 20);
    assert.equal(inv.pig_bait, 0);
    assert.equal(hogtieEscapeDelayMs(1 / 6, () => 0.9), 5 * 60 * 1000);
    assert.ok(hogtieEscapeDelayMs(1 / 6, () => 0.01) > 60 * 60 * 1000);
  });

  it('places Magic Sticks only on land you own', () => {
    assert.equal(stickPlaceState('magic_pig_stick', { learned: [HERDKEEPING.skill], ownYard: false }).enabled, false);
    assert.equal(stickPlaceState('magic_pig_stick', { learned: [], ownYard: true }).enabled, false);
    assert.equal(stickPlaceState('magic_pig_stick', { learned: [HERDKEEPING.skill], ownYard: true }).enabled, true);
    assert.equal(stickPlaceState('magic_pig_stick', { learned: [HERDKEEPING.skill], ownYard: true, placed: [{ classTsid: 'magic_pig_stick' }] }).enabled, false);
    assert.equal(STICK_DISTANCE, 250);
  });

  it('the refusals name every home location they work in (Austin 2026-11-28, reversing G697 / #299)', () => {
    const reasons = [
      stickPlaceState('magic_pig_stick', { learned: [HERDKEEPING.skill], ownYard: false }).reason,
      ...Object.values(REMOTE_MACHINES).map((d) => d.inoperable),
    ];
    for (const r of reasons) {
      assert.match(r, /your yard, your house, your treehouse, your apartment, your Tower or (on )?your home street\.$/, r);
      assert.doesNotMatch(r, /back yard|—/, r);
    }
    assert.match(REMOTE_MACHINES.butterfly_milker.inoperable, /^This Butterfly Milker is inoperable here\./, 'butterfly_milker.js 87');
    assert.match(STICK_PLACE_ONLY, /^You can only place this in a location you own/, 'magic_pig_stick.js 90');
    const feature = readFileSync(join(publicDir, 'js/features/animal-husbandry-feature.js'), 'utf8');
    assert.match(feature, /reason: REMOTE_MACHINES\[classTsid\]\.inoperable/, 'the greyed Place verb shows the same words');
    assert.match(feature, /engine\.toast\(def\.inoperable/, 'the refusal toast shows the same words');
  });
});

describe('Remote Herdkeeping (meat_collector.js, butterfly_milker.js, piggy_feeder.js)', () => {
  it('fills on the 24-minute round from fed piggies and butterflies, and reports full once', () => {
    const t0 = 0;
    const yard = {
      animals: [
        { classId: 'npc_piggy', state: { hunger: 0, hungerAt: t0 + 10 * 60 * 60 * 1000 } },
        { classId: 'npc_piggy', state: { hunger: 3, hungerAt: t0 + 10 * 60 * 60 * 1000 } },
        { classId: 'npc_butterfly', state: {} },
      ],
      machines: [createMachine('meat_collector', 100, t0), createMachine('butterfly_milker', 200, t0), createMachine('piggy_feeder', 300, t0)],
    };
    assert.equal(machineIntervalMs('meat_collector'), 24 * 60 * 1000);
    assert.equal(machineIntervalMs('meat_collector', ['remoteherdkeeping_production_2']), 20 * 60 * 1000);
    advanceYard(yard, t0 + 24 * 60 * 1000 * 5, { rng: () => 0.99 });
    assert.equal(yard.machines[0].inside, 5, 'only the fed piggy gives meat');
    assert.equal(yard.machines[1].inside, 5);
    assert.equal(yard.animals[2].state.lifePoints, 395);
    // Hunger returns every half game day; a stocked Piggy Feeder keeps both piggies fed.
    yard.machines[2].inside = 80;
    const events = advanceYard(yard, t0 + 24 * 60 * 1000 * 200, { rng: () => 0.99 });
    assert.deepEqual(events.filter((e) => e.type === 'full').map((e) => e.classTsid).sort(), ['butterfly_milker', 'meat_collector']);
    assert.equal(yard.machines[0].inside, REMOTE_MACHINES.meat_collector.capacity);
    assert.equal(yard.machines[1].inside, REMOTE_MACHINES.butterfly_milker.capacity);
    assert.equal(advanceYard(yard, t0 + 24 * 60 * 1000 * 300).filter((e) => e.type === 'full').length, 0);
    const inv = {};
    assert.equal(collectMachine(yard.machines[0], inv, []).ok, false);
    const got = collectMachine(yard.machines[0], inv, ['remoteherdkeeping_1']);
    assert.equal(got.count, 60);
    assert.equal(inv.meat, 60);
    assert.equal(got.questCounter, 'meat_collected');
  });

  it('feeds hungry piggies from the Piggy Feeder every 20 minutes', () => {
    const feeder = createMachine('piggy_feeder', 0, 0);
    const inv = { potato: 100 };
    assert.equal(depositFeeder(feeder, inv, 'potato', 100, []).ok, false);
    const dep = depositFeeder(feeder, inv, 'potato', 100, ['remoteherdkeeping_1']);
    assert.equal(dep.count, 80);
    assert.equal(inv.potato, 20);
    const yard = {
      animals: [{ classId: 'npc_piggy', state: { hunger: 2, hungerAt: 1e12 } }],
      machines: [feeder, createMachine('meat_collector', -50, 0)],
    };
    advanceYard(yard, 25 * 60 * 1000, { rng: () => 0.99 });
    assert.equal(feeder.inside, 79);
    assert.equal(yard.animals[0].state.hunger, 0);
    assert.equal(yard.machines[1].inside, 1, 'fed at 20 min, collected at 24 min');
  });
});

describe('Animal Kinship drop tables (catalog_drop_tables.js)', () => {
  it('rolls the shared squeeze and bacon tables at the package drop chance', () => {
    assert.deepEqual([...AK_DROP_TABLE_IDS], ['ak_chicken_squeeze', 'ak_chicken_squeeze_seasoned_eggs', 'bacon']);
    const drops = akDropItems();
    for (const id of ['eggy_scramble', 'musicblock_d_blue_01', 'gameshow_ticket', 'piggy_egg', 'butterfly_egg', 'chicken_egg', 'bacon']) assert.ok(drops.has(id), id);
    const inv = {};
    const pc = { currants: 0 };
    assert.equal(applyKinshipDrop({ dropClassId: 'bacon', dropChance: 15 }, { pc, inv, rng: () => 0.5 }), null);
    const drop = applyKinshipDrop({ dropClassId: 'bacon', dropChance: 15 }, { pc, inv, rng: () => 0.1 });
    assert.deepEqual(drop.items, { bacon: 1 });
    assert.equal(inv.bacon, 1);
    // drop chance roll, then randInt(0, 100) = 60 lands on the 63 row (DB-1).
    const music = applyKinshipDrop({ dropClassId: 'ak_chicken_squeeze', dropChance: 6 }, { pc, inv, rng: seq(0.01, 60 / 101) });
    assert.equal(music.musicblock, true);
    assert.deepEqual(music.items, { musicblock_d_blue_01: 1 });
    const eggs = applyKinshipDrop({ dropClassId: 'ak_chicken_squeeze', dropChance: 6 }, { pc, inv, rng: seq(0.01, 0.999, 0.7) });
    assert.deepEqual(eggs.items, { piggy_egg: 1 });
  });
});

describe('Animal husbandry wiring', () => {
  it('saves pack side tables and normalizes street slots', () => {
    const pack = normalizeHusbandryPack({ plops: [{ seedClass: 'seed_corn', seedCount: 3 }], babies: { chick: [4] }, hogtie: { escapeAt: 5 } });
    assert.equal(husbandryPack(), pack);
    assert.equal(pack.plops.length, 1);
    assert.deepEqual(pack.babies.chick, [4]);
    const slot = normalizeHusbandrySlot({ animals: [{ classId: 'npc_piggy' }, { classId: 'npc_kitty' }], machines: [{ classTsid: 'meat_collector' }, { classTsid: 'x' }] });
    assert.equal(slot.animals.length, 1);
    assert.equal(slot.machines.length, 1);
    assert.deepEqual(slot.guano, []);
  });

  it('registers the feature, the picker count step, the event emits, and the unskipped machine recipes', () => {
    const index = readFileSync(join(publicDir, 'js/features/index.js'), 'utf8');
    assert.match(index, /animalHusbandryFeature/);
    const html = readFileSync(join(publicDir, 'play/index.html'), 'utf8');
    assert.match(html, /id="feed-picker-qty"/);
    const game = readFileSync(join(publicDir, 'game.js'), 'utf8');
    assert.match(game, /animal_max_reward:\$\{target\.classId\}/);
    assert.match(game, /skill_package_drop:\$\{target\.classId\}/);
    assert.match(game, /openPicker: \(target, verb, pick = ''\) => openFeedPicker\(target, verb, pick\)/);
    const recipes = JSON.parse(readFileSync(join(publicDir, 'assets/content/recipes.json'), 'utf8'));
    const outputs = Object.values(recipes.recipes || recipes).flatMap((r) => (r.outputs || []).map((o) => o.classTsid));
    for (const id of ['meat_collector', 'butterfly_milker', 'piggy_feeder']) assert.ok(outputs.includes(id), id);
  });

  it('makes Guano, Piggy Plop, Caterpillars and Hog-tied Piggies obtainable for street projects', async () => {
    const { obtainableItems } = await import('../tools/job-obtainable.mjs');
    const { items } = await obtainableItems();
    for (const id of ['guano', 'plop', 'caterpillar', 'chick', 'piglet', 'hogtied_piggy', 'meat_collector']) {
      assert.ok(items.has(id), id);
    }
  });
});

describe('Batterfly flight after feeding', () => {
  it('pauses the flight path while chewing, so it resumes in place instead of jumping ahead', () => {
    const src = readFileSync(new URL('../public/js/features/animal-husbandry-feature.js', import.meta.url), 'utf8');
    const step = src.slice(src.indexOf('function stepBatterfly'), src.indexOf('function chewBatterfly'));
    assert.ok(step.indexOf('if (entity.chewUntil) return;') < step.indexOf('entity.clock += dtMs;'));
  });

  it('released and raised Piggies and chickens face the way they walk, as street ones do', () => {
    const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
    // game.js: street Piggies and chickens are unflipped going right (the walk art faces right).
    assert.match(read('game.js'), /p\.scale\.x = \(p\.vx >= 0 \? 1 : -1\) \* ps;/);
    // Yours and a visit's copies walk their own paths (ticket 99, js/yard-wander.js followYardPath), facing the same way.
    assert.match(read('js/yard-wander.js'), /spr\.scale\.x = Math\.abs\(spr\.baseScale\) \* \(dir >= 0 \? 1 : -1\);/);
    assert.match(read('js/features/animal-husbandry-feature.js'), /followYardPath\(spr, entity\.drive/);
    assert.match(read('js/features/yard-verbs-mp-feature.js'), /followYardPath\(spr, a\.drive/);
    // A hungry Piggy walking to food (the animal-mood feature) turns the same way.
    assert.match(read('js/features/animal-mood-feature.js'), /spr\.scale\.x = Math\.abs\(spr\.baseScale \|\| spr\.scale\.x\) \* \(dir > 0 \? 1 : -1\);/);
  });
});

describe('the incubating Chicken\'s halfway line (npc_chicken.js onIncubationHalfway)', () => {
  it('stays up 10 s, as the source sent it', () => {
    const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
    assert.match(read('js/features/animal-husbandry-feature.js'), /engine\.say\(target, INCUBATION\.halfwayLine, 10000\);/);
    let src = '';
    try { src = readFileSync(new URL('../../glitch-GameServerJS/items/npc_chicken.js', import.meta.url), 'latin1'); } catch { return; }
    assert.ok(src.includes(`this.sendBubble("I'm almost done with this thing.", 10*1000);`));
  });
});

describe('#336 (G753): no piggy capture limit anywhere the player owns', () => {
  it('ownsPlace: the house, both yards and the Tower (home instance, owned); not a visit, not a street', async () => {
    const { ownsPlace } = await import('../public/js/features/animal-mood-feature.js?v=fa0afad6');
    const at = (streetTsid, home) => ({ streetTsid, ...(home ? { homeContext: () => home } : {}) });
    assert.equal(ownsPlace(at('RH_HOME_INT', { inHome: true, owned: true, room: 'house' })), true, 'house and back yard');
    assert.equal(ownsPlace(at('RH_HOME_INT', { inHome: true, owned: true, room: 'tower' })), true, 'Tower');
    assert.equal(ownsPlace(at('RH_HOME_EXT', { inHome: true, owned: true, room: 'street' })), true, 'front yard');
    assert.equal(ownsPlace(at('RH_HOME_EXT', { inHome: false, owned: true })), false, "someone else's home");
    assert.equal(ownsPlace(at('GA51DOIHSK626VM', { inHome: false, owned: true })), false, 'a street');
    assert.equal(ownsPlace(at('RH_HOME_EXT')), true, 'no home context: the home street');
  });

  it('npc_piggy.js 384, 459, 501: an owner captures again at once, with no XP and no cooldown', () => {
    const learned = [HERDKEEPING.skill];
    const t0 = 10 ** 12;
    const pc = { energy: 90, mood: 10, xp: 0, imagination: 0 };
    const inv = { pig_bait: 3 };
    const first = capturePiggy({}, { pc, inv, learned, streetTsid: 'RH_HOME_INT', now: t0, ownYard: true, rng: () => 0.1 });
    assert.equal(first.ok, true);
    assert.equal(pc.xp, 0, 'no capture XP at home');
    assert.equal(first.questCounter, null);
    inv.hogtied_piggy = 0;
    assert.equal(captureVerbState({ inv, learned, energy: 70, streetTsid: 'RH_HOME_INT', now: t0 + 1000, ownYard: true }).enabled, true);
    assert.equal(captureVerbState({ inv, learned, energy: 70, streetTsid: 'RH_HOME_INT', now: t0 + 1000 }).reason, HERDKEEPING.locationLimit, 'not owned: the limit');
    for (const file of ['features/animal-husbandry-feature.js', 'features/animal-mood-feature.js']) {
      const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../public/js', file), 'utf8');
      assert.match(src, /ownYard: ownsPlace\(engine\),/, file);
    }
  });

  it('#336 follow-up: the verb menu offers Capture in an owned back yard after a capture there; a visit keeps the limit', () => {
    normalizeHusbandryPack({});
    const learned = [HERDKEEPING.skill];
    const t0 = Date.now();
    const pc = { energy: 90, mood: 10, xp: 0, imagination: 0 };
    const inv = { pig_bait: 3 };
    assert.equal(capturePiggy({}, { pc, inv, learned, streetTsid: 'RH_HOME_INT', now: t0, ownYard: true, rng: () => 0.1 }).ok, true);
    inv.hogtied_piggy = 0;
    const piggy = { classId: 'npc_piggy', state: createAnimalState('npc_piggy') };
    const row = (ctx) => getVerbsFor(piggy, { pc: { energy: 90, mood: 50 }, inv, learned, streetTsid: 'RH_HOME_INT', ...ctx }).find((v) => v.id === 'capture');
    assert.equal(row({ ownsPlace: true }).enabled, true, 'own back yard: Capture offered');
    assert.equal(row({ ownsPlace: false }).reason, HERDKEEPING.locationLimit, "someone else's back yard: limited");
    assert.equal(row({}).reason, HERDKEEPING.locationLimit, 'no owner flag off the home street: limited');
    const game = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../public/game.js'), 'utf8');
    assert.match(game, /ownsPlace: \(\(\{ inHome, owned \}\) => Boolean\(inHome && owned\)\)\(engine\.homeContext\(\)\),/);
  });
});

describe('#1033 Piggy Plop Sniff and Taste show their line', () => {
  function plopEngine() {
    const calls = [];
    return {
      calls,
      street: { tsid: 'GCR10K3BPJK1U6F', hubId: '56' },
      streetTsid: 'GCR10K3BPJK1U6F',
      inScene: () => false,
      transientInstance: () => false,
      inv: { plop: 1 },
      learnedSkills: [],
      pc: { energy: 50, mood: 50, xp: 0, imagination: 0 },
      interactables: [],
      toast: (m, ms) => calls.push(['toast', m, ms]),
      pushActivity: (m) => calls.push(['activity', m]),
      say: () => {},
      setData: () => {},
      param: () => null,
      updateHud: () => {},
      achievement: () => {},
      streetSlot: (id, key) => (slots[key] ||= {}),
    };
  }
  const slots = {};

  it('Sniff from the pack costs 2 energy, gives 2 iMG and toasts the plop.js line (131-204)', () => {
    normalizeHusbandryPack({});
    const engine = plopEngine();
    assert.equal(animalHusbandryFeature.runPackVerb('plop', 'sniff', engine), true);
    assert.equal(PLOP.sniffMsg, "Not bad, actually. You've smelled worse. Indeed you have.");
    assert.equal(engine.pc.energy, 48);
    assert.deepEqual(engine.calls.find((c) => c[0] === 'toast').slice(0, 2), ['toast', PLOP.sniffMsg]);
    const act = engine.calls.find((c) => c[0] === 'activity')[1];
    assert.equal(act.base, PLOP.sniffMsg);
    assert.equal(act.effects.energy, -2);
    assert.equal(act.effects.xp, 2);
    assert.equal(engine.inv.plop, 1, 'sniffing keeps the plop');
  });

  it('Taste from the pack toasts its line too', () => {
    const engine = plopEngine();
    assert.equal(animalHusbandryFeature.runPackVerb('plop', 'taste', engine), true);
    assert.deepEqual(engine.calls.filter((c) => c[0] !== 'activity').map((c) => c.slice(0, 2)), [['toast', PLOP.tasteMsg]]);
    assert.deepEqual(engine.calls.find((c) => c[0] === 'activity'), ['activity', PLOP.tasteMsg]);
  });

  it('the ground plop runs the same Sniff and Taste, and both put the line on screen as Examine does', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../public/js/features/animal-husbandry-feature.js'), 'utf8');
    assert.match(src, /verb === 'sniff'\) sniff\(engine, 'ground'\)/);
    assert.match(src, /verb === 'taste'\) taste\(engine, 'ground'\)/);
    const body = (name) => src.slice(src.indexOf(`function ${name}(engine`), src.indexOf('\n}\n', src.indexOf(`function ${name}(engine`)));
    assert.match(body('sniff'), /engine\.toast\(PLOP\.sniffMsg/);
    assert.match(body('taste'), /engine\.toast\(PLOP\.tasteMsg/);
    assert.match(body('examine'), /engine\.toast\(res\.msg/);
  });
});

/**
 * COMMUNITY MAPS on the game's own systems (js/map-real.js, js/map-routines.js, js/map-memory.js, js/map-journal.js,
 * the maker's windows, the ops and the site's twin src/MapReal.php). The game's side of it, in a real page:
 * tests/map-real-play.test.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { GAME_DIR, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { CONDITION, MAP_CONDITION, OPENS, ROUTINE_LIMITS, ROUTINE_RANGES, createVisit, creatureSprites, itemRefsOf, normaliseVerbRoutine, plainWorld, takesOf } from '../public/js/map-routines.js?v=10922ab7';
import { BUY_BACK, EVENT_NAME, GIANTS, MAP_EVENTS, REAL_KEYS, REAL_KINDS, REAL_LIMITS, REAL_RANGES, REAL_WORDS, badgeDef, buffClass, buffDefOf, closedArm, isGameItem, listed, loopOf, mapPlan, normaliseQuest, questDef, realProblems, realSprites, recipeDef, safeWords, shopProfile, shrineOf, withShrine } from '../public/js/map-real.js?v=c8cad93d';
import { MEMORY_MAX, MEMORY_PREFIX, forgetVisit, holdsNow, keepVisit, memoryKey, openVisit, resetVisit, setVisitWorld } from '../public/js/map-memory.js?v=7ad2381f';
import { BOOK_COPY } from '../public/js/map-journal.js?v=461f38ba';
import { setCommunityMap, setMapStory } from '../public/js/community-map.js?v=d452f4a4';
import { CREATURE_LIMITS, createCreatureMind, createPathWalk, creatureVerbs, normaliseCreature } from '../public/js/map-creatures.js?v=b2214edb';
import { snowFalls } from '../public/js/features/seasons-feature.js?v=2a3047ee';
import { getBuffCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=a98a51da';
import { applyBuff, buffPhysics, createBuffState, hasBuff, tickBuffs } from '../public/js/buffs.js?v=63b8606e';
import { soloFeatsFeature } from '../public/js/features/solo-feats-feature.js?v=28bbda6e';
import { floorLine, gadgetReach, normaliseGadget } from '../public/js/map-gadgets.js?v=3a382968';
import { applyOp, applyOps } from '../public/js/builder/ops.js?v=970ca602';
import { playerRefusal } from '../public/js/builder/player-mode.js?v=119aecec';
import { compileSchema } from '../public/js/builder/schema-check.js?v=cc9d1af4';
import { choiceWords, conditionChoices, newId, whenChips } from '../public/js/builder/editor-quests.js?v=30db1f6f';
import { tidy } from '../public/js/builder/editor-own.js?v=726827cf';
import { asWritten, findItems, itemWords } from '../public/js/builder/editor-items.js?v=532d4858';
import { conditionWords, parseConditions } from '../public/js/builder/editor-routine.js?v=c0446892';
import { dragHandle, geoHandles } from '../public/js/builder/geometry-handles.js?v=26f3b3fe';
import { parseQuestConversation } from '../public/js/quests.js?v=f425a8c9';
import { populationForStreet } from '../public/js/street-ecology.js?v=336098c7';
import { vendorSellValue } from '../public/js/vendor.js?v=0e29202e';
import { packZone } from '../tools/maps/export-draft.mjs';
import { importRequests } from '../tools/maps/import-map.mjs';
import { HAS_PHP, PHP } from './php.js';

const schema = JSON.parse(readFileSync(join(GAME_DIR, 'docs/level-builder/zone.schema.json'), 'utf8'));
const pic = { sprite: 'gz_u1_patch', frame: [0, 0, 96, 96], w: 48, h: 48 };
const who = (id, extra = {}) => ({ id, sprite: 'gz_u1_x', x: 300, y: -90, w: 80, h: 70, name: id, clips: { idle: { from: 0, count: 1 } }, ...extra });
const DAY = 14_400_000;

const own = () => ({
  journal: { name: 'Trail journal' },
  items: [{ id: 'stick', name: 'Dry stick', about: 'Snaps nicely.', cost: 4, pic }, { id: 'marsh', name: 'Marshmallow', plural: 'Marshmallows', cost: 6, pic, eat: { verb: 'Eat', energy: 5, mood: 5 } }, { id: 'toasted', name: 'Toasted one', cost: 14, pic, eat: { verb: 'Eat', energy: 20, says: 'Gooey.' } }, { id: 'keepsake', name: 'Old map', keep: true, pic }],
  badges: [{ id: 'fire', name: 'Fire Starter', about: 'Light a fire.', says: 'Warm.', pic, rewards: { img: 50, currants: 5 } }],
  stations: [{ id: 'campfire', name: 'Campfire' }],
  recipes: [{ id: 'toast', at: 'campfire', takes: ['marsh', { id: 'stick', n: 1 }], gives: 'toasted', secs: 3, energy: 2, img: 4 }, { id: 'fancy', at: 'campfire', takes: [{ id: 'stick', n: 1 }], gives: 'plank', secret: true }],
  buffs: [{ id: 'sticky', name: 'Sticky', about: 'Things stick to you.', pic, secs: 240, speed: 0.85 }, { id: 'cosy', name: 'Cosy', secs: 60, every: 10, mood: 2 }],
  shops: [{ id: 'stump', name: 'The Stump', sells: [{ id: 'marsh' }, { id: 'plank', price: 12 }] }],
  quests: [{ id: 'warm', title: 'Something to Burn', about: 'Cold in here.', from: 'Fern', offer: [{ says: 'I am <frozen> & "fine".', answer: 'Oh?' }, { says: 'Three sticks?', answer: 'I will' }],
    steps: [{ text: 'Pick up sticks', count: { item: 'stick', n: 3 } }, { text: 'Light it', when: ['map:lit'] }],
    rewards: { img: 100, currants: 25, items: [{ id: 'marsh', n: 3 }], badge: 'fire', recipes: ['fancy'], favor: { giant: 'pot', points: 5 } }, done: { says: [{ says: 'Nice.', answer: 'It is' }], sets: ['map:camp'] } },
  { id: 'trade', title: 'Going Concern', start: ['quest:warm:done'], repeat: 'day', steps: [{ text: 'Sell one', count: { sell: 'toasted', n: 1 } }, { text: 'Give two', count: { donate: 'any', n: 2 } }] }],
});
const branch = () => who('creature_1', { verbs: [{ label: 'Break off', secs: 1.2, energy: -2, img: 1, gives: 'stick', every: 'day', times: 2, maybe: [{ id: 'plank', chance: 0.5 }] }, { label: 'Pick it up', gives: { id: 'keepsake', n: 1 }, every: 60, gone: true }] });
const pit = () => who('creature_2', { verbs: [{ label: 'Light it', takes: { id: 'stick', n: 3 }, sets: ['map:lit'], once: true }, { label: 'Cook', make: 'campfire', needs: ['map:lit'], hide: true }, { label: 'Build', takes: [{ id: 'plank', n: 2 }, 'stick'], sets: ['map:built'], buffs: ['cosy'] }] });
const fern = () => who('creature_3', { name: 'Fern', hearts: { max: 3, at: [{ n: 1, says: 'You will do.', gives: { id: 'marsh', n: 2 }, sets: ['map:liked'], teaches: ['fancy'] }] }, verbs: [{ label: 'Ask', offers: 'warm' }, { label: 'Scratch', hearts: 1, mood: 3, buffs: ['sticky', '-cosy'] }, { label: 'Shop', shop: 'stump' }, { label: 'Work', offers: 'trade' }] });
const A = 'GZTRAILS0000001';
const [BRANCH, PIT, FERN] = [1, 2, 3].map((n) => `${A}/creature_${n}`);
const street = (extra = {}) => ({ tsid: A, bounds: { l: -1000, r: 1000, t: -800, b: 0 }, platforms: [{ x1: -900, y1: -60, x2: 900, y2: -60 }, { x1: -100, y1: -300, x2: 100, y2: -300 }], creatures: [branch(), pit(), fern()], ...extra });
const planOf = (extra = {}) => mapPlan({ title: 'Trails', ...own(), streets: [street({ shrine: { giant: 'pot', x: 40 } })], ...extra });
const zone = (more = {}) => ({ ...own(), streets: [{ key: 'a', street: street({ gadgets: [], signposts: [], shrine: { giant: 'pot', x: 40 } }) }], ...more });
const at = { tsid: A, x: 100, y: 700 };
/** A visit over a made-up game: its pack, its quests, its energy. */
function visitTo(over = {}, plan = planOf()) {
  const world = plainWorld({ real: (id) => plan.items.has(id) || isGameItem(id), name: (id) => plan.items.get(id)?.name || id, random: () => 0.9, canTake: (id) => id === 'warm', ...over });
  const v = createVisit({ world, inline: new Set(plan.things.keys()), things: plan.things, streets: plan.streets });
  for (const p of plan.people) { v.know(p.key, p.n); v.stood(p.key, p.x, p.y); }
  const n = (key) => plan.people.find((p) => p.key === key).n;
  return { v, world, n, act: (key, i, now = 0) => v.choose(n(key), key, i, at, now), rows: (key, now = 0) => v.rows(n(key), key, now) };
}

describe('real things change hands', () => {
  it('what a verb gives and takes is the pack\'s, and until there is enough it says what is missing', () => {
    const { world, act, rows } = visitTo();
    assert.deepEqual(rows(PIT).map((r) => [r.i, r.enabled, r.reason]), [[0, false, 'Bring this first: Dry stick (0 of 3).'], [2, false, 'Bring this first: plank (0 of 2), Dry stick.']]);
    const got = act(BRANCH, 0);
    assert.deepEqual([got.gains, got.energy, got.img, world.count('stick')], [[{ id: 'stick', n: 1 }], -2, 1, 1]);
    world.give('stick', 3);
    assert.deepEqual(act(PIT, 0).spent, [{ id: 'stick', n: 3 }]);
    assert.equal(world.count('stick'), 1);
    assert.equal(act(PIT, 2), null, 'still no planks');
    world.give('plank', 2);
    assert.deepEqual([act(PIT, 2).spent, world.count('stick'), world.count('plank')], [[{ id: 'plank', n: 2 }, { id: 'stick', n: 1 }], 0, 0]);
  });
  it('luck is rolled once a go', () => {
    const { world, act } = visitTo({ random: () => 0.1 });
    assert.deepEqual(act(BRANCH, 0).gains, [{ id: 'stick', n: 1 }, { id: 'plank', n: 1 }]);
    assert.equal(world.count('plank'), 1);
  });
  it('so many times a day, then tomorrow; and what is used up is away until it can be done again', () => {
    const { v, n, act, rows } = visitTo();
    assert.ok(act(BRANCH, 0, 10) && act(BRANCH, 0, 20));
    assert.equal(act(BRANCH, 0, 30), null);
    assert.equal(rows(BRANCH, 30)[0].reason, 'Come back tomorrow.');
    assert.ok(act(BRANCH, 0, DAY + 1));
    assert.equal(v.away(n(BRANCH), BRANCH, 0), false);
    act(BRANCH, 1, 1000);
    assert.deepEqual([v.away(n(BRANCH), BRANCH, 2000), v.away(n(BRANCH), BRANCH, 61001)], [true, false]);
    assert.match(rows(BRANCH, 2000)[1].reason, /^Again in 59 seconds\.$/);
  });
  it('too tired is said, and nothing happens', () => {
    const { v, n, world, act } = visitTo({ energy: () => 2 });
    assert.equal(act(BRANCH, 0).tired, true);
    assert.equal(world.count('stick'), 0);
    assert.notEqual(v.tooTired(n(BRANCH), 0), '');
    assert.equal(v.tooTired(n(PIT), 0), '');
  });
  it('hide, or hide until the needs hold', () => {
    const plan = planOf({ streets: [street({ creatures: [who('creature_1', { verbs: [{ label: 'a', needs: ['map:x'], takes: 'stick', hide: true }, { label: 'b', needs: ['map:x'], takes: 'stick', hide: 'needs' }] })] })] });
    const { v, rows } = visitTo({}, plan);
    assert.deepEqual(rows(BRANCH), []);
    v.set(['map:x']);
    assert.deepEqual(rows(BRANCH).map((r) => [r.i, r.enabled, r.reason]), [[1, false, 'Bring this first: Dry stick.']]);
  });
  it('a heart a day, and what each brings comes once', () => {
    const { v, world, n, act } = visitTo();
    const first = act(FERN, 1, 0);
    assert.deepEqual([first.heart.n, first.heart.says, first.teaches, first.gains, world.count('marsh')], [1, 'You will do.', ['fancy'], [{ id: 'marsh', n: 2 }], 2]);
    assert.equal(act(FERN, 1, 1000).heart, undefined);
    assert.equal(act(FERN, 1, DAY + 1).heart.n, 2);
    assert.deepEqual([v.has(FERN, 'hearts:2'), v.has(FERN, 'hearts:3'), v.has('', 'map:liked'), world.count('marsh')], [true, false, true, 2]);
    assert.deepEqual(creatureVerbs(n(BRANCH)).length > 0, true);
  });
  it('a buff comes over you, is a condition while it does, and is washed off', () => {
    const { v, world, act } = visitTo();
    world.putBuff('cosy', true);
    assert.deepEqual(['buff:sticky', '!buff:sticky', 'buff:cosy'].map((c) => v.has('', c)), [false, true, true]);
    act(FERN, 1);
    assert.deepEqual(['buff:sticky', 'buff:cosy'].map((c) => v.has('', c)), [true, false]);
  });
  it('a recipe may take as many things as any of Glitch\'s own does', () => {
    const own = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/recipes.json'), 'utf8'));
    const most = Math.max(...Object.values(own.recipes || own).map((r) => r.inputs?.length || 0));
    assert.equal(REAL_LIMITS.takes, most);
  });
  it('a verb may pay currants, a tip or a wage: capped, and never without end', () => {
    const tip = (more = {}) => [who('creature_1', { verbs: [{ label: 'Serve it', takes: 'stick', currants: 6, ...more }] })];
    const { act, world } = visitTo({}, planOf({ streets: [street({ creatures: tip() })] }));
    world.give('stick', 1);
    assert.equal(act(BRANCH, 0).currants, 6);
    assert.equal(normaliseVerbRoutine({ label: 'x', currants: 9999 }, {}, String).currants, ROUTINE_RANGES.currants[1]);
    assert.equal(normaliseVerbRoutine({ label: 'x', currants: -5 }, {}, String).currants ?? 0, 0);
    const said = (more) => { const z = zone(); z.streets[0].street.creatures.push({ ...tip(more)[0], id: 'creature_9', name: 'Till' }); return realProblems(z).some((q) => /Till pays 6 currants/.test(q.words)); };
    assert.deepEqual([said({ takes: undefined }), said({ takes: undefined, every: 'day' }), said({})], [true, false, false]);
  });
  it('in the game it is a buff of the game\'s own: a tick, a slower walk, its time and its end', async () => {
    await loadContentCatalogsFromDir(join(GAME_DIR, 'public/assets/content'));
    const plan = planOf();
    const cat = getBuffCatalog();
    const state = createBuffState();
    const pc = { energy: 50, mood: 50, energyMax: 100, moodMax: 100, level: 5 };
    for (const b of plan.buffs.values()) cat[buffClass(b.id)] = buffDefOf(b);
    try {
      for (const id of ['sticky', 'cosy']) assert.equal(applyBuff(state, buffClass(id), pc, 0).ok, true, id);
      assert.deepEqual(buffPhysics(state, 1000), { speed: 0.85, jump: 1, gravity: 1 });
      assert.equal(pc.mood, 50);
      const ticks = tickBuffs(state, pc, 10_000).filter((e) => e.type === 'tick');
      assert.deepEqual([ticks.map((e) => e.classTsid), pc.mood, pc.energy], [['gzf_cosy'], 52, 50]);
      assert.deepEqual(tickBuffs(state, pc, 60_001).filter((e) => e.type === 'expired').map((e) => e.classTsid), ['gzf_cosy']);
      assert.deepEqual([hasBuff(state, 'gzf_sticky', 239_000), hasBuff(state, 'gzf_sticky', 240_001), buffPhysics(state, 240_001).speed], [true, false, 1]);
    } finally { for (const id of plan.buffs.keys()) delete cat[buffClass(id)]; }
  });
  it('the maker is told of a buff nobody gives, and of one there is not', () => {
    const z = zone();
    z.buffs.push({ id: 'lost', name: 'Lost', secs: 60 });
    z.streets[0].street.creatures[0].verbs.push({ label: 'Wait', needs: ['buff:nope'], buffs: ['gone'] });
    const words = realProblems(z).map((p) => p.words).join(' ');
    assert.match(words, /Nothing on the map gives the buff "Lost"/);
    assert.match(words, /names the buff "gone", which this map does not have/);
  });
  it('a quest is offered only while it can be taken, and its three states are three conditions', () => {
    let state = 'none';
    const { v, rows } = visitTo({ canTake: (id) => id === 'warm' && state === 'none', quest: () => state, doing: () => state === 'active' });
    assert.deepEqual(rows(FERN).map((r) => r.i), [0, 1, 2]);
    const three = () => ['quest:warm', 'quest:warm:now', 'quest:warm:done'].map((c) => v.has('', c));
    assert.deepEqual(three(), [false, false, false]);
    state = 'active';
    assert.deepEqual([three(), rows(FERN).map((r) => r.i)], [[true, true, false], [1, 2]]);
    state = 'done';
    assert.deepEqual(three(), [true, false, true]);
  });
  it('a thing written out still goes in the hands, whatever the game has by that name', () => {
    const bun = { id: 'bun', name: 'Warm bun', pic };
    const plan = mapPlan({ streets: [street({ creatures: [who('creature_1', { verbs: [{ label: 'Take', gives: bun }, { label: 'Feed', takes: 'bun' }] })] })] });
    const { v, world, act } = visitTo({}, plan);
    assert.equal(act(BRANCH, 0).gave.id, 'bun');
    assert.deepEqual([v.hands.id, world.count('bun'), v.has('', 'has:bun')], ['bun', 0, true]);
    assert.equal(act(BRANCH, 1).took.id, 'bun');
    assert.equal(plan.keeps, false, 'and a map with none of the new keys keeps nothing');
  });
  it('what is left later is an item on the ground, and a verb is no more than it says', () => {
    const plan = planOf({ streets: [street({ creatures: [who('creature_1', { verbs: [{ label: 'Wait', after: [{ secs: 2, gives: { id: 'stick', n: 2 } }] }] })] })] });
    const { v, act } = visitTo({}, plan);
    act(BRANCH, 0, 0);
    assert.deepEqual(v.due(2000)[0].drops.map((d) => [d.id, d.n]), [['stick', 2]]);
    assert.deepEqual(normaliseVerbRoutine({ takes: 'stick', after: { secs: 5 } }, {}, 160), { takes: 'stick', after: { secs: 5, sets: [], clip: null, says: '', gives: null, sound: '' } });
    assert.deepEqual(creatureSprites(who('creature_9', { verbs: [{ label: 'x', gives: ['stick', { id: 'p', name: 'P', pic }] }] })), ['gz_u1_x', 'gz_u1_patch']);
    assert.deepEqual([takesOf({ takes: ['a', { id: 'b', n: 2 }] }), takesOf({})], [[{ id: 'a', n: 1 }, { id: 'b', n: 2 }], []]);
    assert.ok(itemRefsOf(normaliseCreature(branch())).some((r) => r.id === 'plank'));
  });
});

describe('the game\'s own definitions', () => {
  it('a quest', () => {
    const plan = planOf();
    const q = questDef(plan, plan.quests.get('warm'));
    assert.deepEqual([q.classTsid, q.acceptLabel, q.declineLabel, q.isRepeatable, questDef(plan, plan.quests.get('trade')).isRepeatable], ['gzq_warm', 'I will', 'Not right now', false, true]);
    assert.deepEqual(q.requirements.map((r) => [r.name, r.num, r.classId]), [['gzn_warm_0', 3, 'gzi_stick'], ['gzn_warm_1', 1, undefined]]);
    assert.deepEqual([q.rewards.xp, q.rewards.items[0].class_tsid, q.rewards.items[0].count, q.rewards.recipes[0].recipe_id, q.rewards.favor[0]], [100, 'gzi_marsh', 3, 'gzr_fancy', { giant: 'pot', points: 5 }]);
    assert.doesNotMatch(q.offer.replace(/<split butt_txt="[^"]*" \/>/g, ''), /[<>]/);
    assert.equal(parseQuestConversation(q.offer).length, 2);
  });
  it('a badge, a recipe, a shop at the store\'s own prices', () => {
    const plan = planOf();
    assert.deepEqual([badgeDef(plan, plan.badges.get('fire')).category, badgeDef(plan, plan.badges.get('fire')).rewards], ['Trails', { xp: 50, currants: 5 }]);
    const r = recipeDef(plan, plan.recipes.get('toast'));
    assert.deepEqual([r.tool, r.waitMs, r.inputs, r.outputs, r.skill], ['gzt_campfire', 3000, [{ classTsid: 'gzi_marsh', qty: 1 }, { classTsid: 'gzi_stick', qty: 1 }], [{ classTsid: 'gzi_toasted', qty: 1 }], null]);
    const s = shopProfile(plan, plan.shops.get('stump'));
    assert.deepEqual(s.offers.map((o) => [o.classTsid, o.buyPrice]), [['gzi_marsh', 6], ['plank', 12]]);
    assert.equal(vendorSellValue('plank', 1, { baseCost: 100 }).unit, Math.round(100 * BUY_BACK), 'what a shop pays is what the store pays');
    assert.equal(shopProfile(plan, { ...plan.shops.get('stump'), buys: false }).buyMultiplier, 0);
  });
  it('names can carry nothing into the page', () => {
    for (const bad of ['<img src=x onerror=alert(1)>', '"><b>', '&lt;b&gt;', '&#60;b', '`x`', '\' onx=\'']) assert.doesNotMatch(safeWords(bad, 80), /[<>"'`]|&(?:#|\w+;)/, bad);
    assert.equal(safeWords('Fern\'s "best" map', 40), 'Fern’s “best” map');
    assert.deepEqual([...listed({ items: [{ id: 'a', name: '<', pic }, { id: '__proto__', name: 'x' }, { id: 'b', name: 'B' }, { id: 'b', name: 'C' }, null] }, 'items').keys()], ['b']);
    assert.equal(normaliseQuest({ id: 'a', title: 'A', steps: [{ text: 'x', count: { item: 'plank', n: 1e9 } }] }).steps[0].count.n, 99);
  });
  it('an item is one that can be carried', () => {
    for (const id of ['plank', 'grain', 'dullite', 'egg_plain', 'milk_butterfly', 'meat']) assert.ok(isGameItem(id), id);
    for (const id of ['npc_piggy', 'rock_dullite_1', 'trant_bean', 'bag_bigger', 'quoin', 'constructor', 'nope']) assert.equal(isGameItem(id), false, id);
    for (const e of Object.keys(MAP_EVENTS)) assert.match(e, EVENT_NAME);
  });
  it('a shrine stands on the lowest floor, as the street\'s planner has it', () => {
    assert.deepEqual(shrineOf(street({ shrine: { giant: 'pot', x: 40 } })), { giant: 'pot', x: 40, y: -60 });
    for (const shrine of [{ giant: 'zeus', x: 0 }, { giant: 'pot' }, { giant: 'pot', x: 5000 }, null]) assert.equal(shrineOf(street({ shrine })), null);
    for (const row of [null, { counts: { npc_piggy: 1 } }, { counts: {}, interior: true }]) {
      const pop = populationForStreet(A, withShrine(street({ shrine: { giant: 'pot', x: 40, y: -300 } }), row));
      assert.deepEqual([pop.shrine, pop.giantId, pop.shrineSpot], [true, 'pot', { x: 1040, y: 500 }]);
    }
  });
});

describe('the loop, worked out from the map', () => {
  it('where each thing is from, what it is for, and what it is worth', () => {
    const loop = loopOf(planOf());
    const row = loop.get('marsh');
    assert.deepEqual(row.from.map((f) => f.kind).sort(), ['hearts', 'quest', 'shop']);
    assert.deepEqual([row.uses.map((u) => u.id), row.sells, row.favor, row.eat], [['toast'], 4, 6, true]);
    assert.deepEqual([loop.get('keepsake').sells, loop.get('keepsake').favor], [0, 0]);
    assert.ok(loop.get('plank').from.some((f) => f.maybe));
  });
  const codes = (z) => realProblems(z).map((p) => `${p.code} ${p.id}`);
  it('a map that works has nothing said against it', () => assert.deepEqual(realProblems(zone()), []));
  it('dead ends and prices that make no sense are said', () => {
    const z = zone();
    z.items.push({ id: 'cone', name: 'Pine cone', pic });
    assert.deepEqual(codes(z), ['QST-007 item/cone', 'QST-007 item/cone']);
    assert.match(realProblems(z).map((p) => p.words).join(' '), /Nobody gives Pine cone.*Nobody wants Pine cone/);
    const cheap = zone();
    cheap.items[2].cost = 5;
    assert.match(realProblems(cheap)[0].words, /loses/);
    const rich = zone();
    rich.items[2].cost = 100;
    rich.shops[0].sells.push({ id: 'stick' });
    assert.deepEqual(realProblems(rich).map((p) => /prints money/.test(p.words)), [false, true]);
    const silly = zone();
    silly.shops[0].sells.push({ id: 'toasted', price: 1 });
    assert.ok(realProblems(silly).some((p) => p.id === 'shop/stump' && /prints money/.test(p.words)));
  });
  it('bags start empty, so something of the game\'s has to come from somewhere here', () => {
    const z = zone();
    z.recipes[0].takes.push('grain');
    assert.deepEqual(codes(z), ['QST-007 recipe/toast']);
    z.streets[0].population = { counts: { npc_piggy: 2 } };
    assert.deepEqual(codes(z), [], 'an animal or a tree may give it');
  });
  it('and what nobody could ever do, or names that lead nowhere', () => {
    const z = zone();
    z.quests.push({ id: 'b', title: 'B', start: ['quest:nope'], steps: [{ text: 'x' }, { text: 'y', when: ['map:nope'] }, { text: 'z', count: { item: 'gold', n: 1 } }], rewards: { badge: 'none' } });
    z.streets[0].street.emitters = [{ id: 'fx_1', when: ['has:gold'] }];
    z.streets[0].street.creatures[0].verbs[0].make = 'oven';
    z.badges.push(z.badges[0]);
    assert.deepEqual([...new Set(realProblems(z).map((p) => p.code))].sort(), ['QST-001', 'QST-002', 'QST-003', 'QST-004']);
  });
});

describe('what a browser keeps (js/map-memory.js)', () => {
  const box = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
  const loads = [];
  const open = (storage, now, plan = planOf()) => { resetVisit(); setVisitWorld(plainWorld({ real: (id) => plan.items.has(id) }), { save: () => ({ pack: { stick: 2 } }), load: (d) => loads.push(d) }); setCommunityMap({ id: 'm1-abc', version: '1', tsids: [A], title: 'Trails' }); setMapStory({ id: 'm1-abc', version: '1', plan }); return openVisit({ storage, now }); };
  const n = (key) => planOf().people.find((p) => p.key === key).n;
  it('takes a visit up where it was, and starts over', () => {
    const s = box();
    const v = open(s, 0);
    v.choose(n(BRANCH), BRANCH, 0, at, 1000); v.choose(n(FERN), FERN, 1, at, 1000); v.set(['map:lit']); v.meet(FERN);
    assert.equal(keepVisit(5000), true);
    assert.equal(keepVisit(5001, true), false, 'nothing new');
    assert.deepEqual([...s.m.keys()].sort(), ['groddle-map:index', 'groddle-map:m1-abc:1']);
    const w = open(s, 9500);
    assert.deepEqual(w.save(), v.save());
    assert.deepEqual([w.hearts(FERN), w.met, holdsNow(['map:lit']), loads.at(-1)], [1, [FERN], true, { pack: { stick: 2 } }]);
    forgetVisit();
    w.meet(PIT);
    assert.equal(keepVisit(99999, true), false);
    assert.equal(s.m.has('groddle-map:m1-abc:1'), false);
    assert.equal(open(s, 0).hearts(FERN), 0);
  });
  it('trusts nothing in it', () => {
    const load = (data) => { const { v } = visitTo(); return [v.load(data, 1000), v.save()]; };
    const [ok, kept] = load({
      map: ['lit', 'Bad Flag', 7, '__proto__'], own: { [FERN]: ['golden', '<b>'], 'GZX/creature_1': ['x'], __proto__: ['x'] }, used: [`${PIT}#0`, `${PIT}#1`, `${PIT}#99`, 'nobody#1', null],
      spent: [[`${BRANCH}#0`, 9e15, 1e9], [`${PIT}#0`, 1, 1], ['x', 1, 1], null], hearts: [[FERN, 99, 'd', 1, 77], [PIT, 3, 'd'], ['nobody', 1]], hands: 'stick',
      ground: { [A]: [['stick', 10, 10]], GZELSEWHERE: [['stick', 1, 1]] }, waiting: [[PIT, 1, 0, 9e15], 'x'], met: ['nobody', PIT], friends: [PIT], near: 5,
    });
    assert.equal(ok, true);
    assert.deepEqual([kept.map, kept.own, kept.used, kept.spent, kept.hearts, kept.hands, kept.ground, kept.waiting, kept.met, kept.friends], [['lit'], { [FERN]: ['golden'] }, [`${PIT}#0`], [[`${BRANCH}#0`, 1000, 2]], [[FERN, 3, 'd', 1]], '', {}, [], [PIT], []]);
    for (const bad of [null, 'x', [], {}, { map: {}, own: [], ground: 5, waiting: {}, spent: 'x', hearts: {} }]) assert.doesNotThrow(() => load(bad));
    const s = box();
    for (const raw of ['{not json', '{"v":1,"map":["lit"]}', `{"v":2,"visit":{"map":["${'a'.repeat(MEMORY_MAX)}"]}}`, '{"v":2,"visit":5,"real":[]}']) { s.setItem('groddle-map:m1-abc:1', raw); assert.equal(open(s, 0).has('', 'map:lit'), false, raw.slice(0, 30)); }
  });
  it('a browser that will not keep anything still plays, each version has its own, and a plain map keeps nothing', () => {
    const broken = { getItem() { throw new Error('no'); }, setItem() { throw new Error('full'); }, removeItem() { throw new Error('no'); } };
    open(broken, 0).meet(FERN);
    assert.equal(keepVisit(1e6), false);
    assert.doesNotThrow(() => forgetVisit());
    assert.notEqual(memoryKey('m1', '1'), memoryKey('m1', '2.1'));
    assert.equal(memoryKey('m1'), 'groddle-map:m1:draft');
    const s = box();
    open(s, 0, mapPlan({ streets: [street()] })).meet(FERN);
    assert.equal(keepVisit(1e6, true), false);
    assert.equal(s.m.size, 0);
    resetVisit(); setVisitWorld(null); setMapStory(null); setCommunityMap(null);
  });
  it('a map play lets those keys, and only those, reach the browser\'s own storage', () => {
    const src = readFileSync(join(GAME_DIR, 'public/js/practice-mode.js'), 'utf8');
    const store = (m) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } });
    for (const [search, kept] of [['?mapdraft=m1-abc', true], ['?draft=mossy', true], ['?practice=1', false]]) {
      const real = new Map([['groddle.save', 'mine']]);
      const window = { location: { search }, localStorage: store(real), sessionStorage: store(new Map()) };
      vm.runInNewContext(src, { window, URLSearchParams, document: { documentElement: { dataset: {} }, body: null, readyState: 'loading', addEventListener() {}, getElementById: () => null }, location: window.location, history: {} });
      window.localStorage.setItem(`${MEMORY_PREFIX}m1:draft`, 'x');
      window.localStorage.setItem('groddle.save', 'practice');
      assert.equal(real.has(`${MEMORY_PREFIX}m1:draft`), kept, search);
      assert.equal(real.get('groddle.save'), 'mine');
    }
  });
});

describe('a world that changes', () => {
  const walk = (points, more = {}) => normaliseCreature(who('creature_5', { x: points[0][0], y: points[0][1], sheet: { cols: 4, rows: 1 }, clips: { idle: { from: 0, count: 1 }, walk: { from: 1, count: 1 }, climb: { from: 2, count: 1 }, cling: { from: 3, count: 1 } }, move: { kind: 'path', points, speed: 100, loop: 'back', ...more } }));
  it('a squirrel walks to its tree, climbs it, clings, and comes down head first', () => {
    const n = walk([[0, -90, 1], [200, -90], [200, -390, 1]]);
    const mind = createCreatureMind(n, 's');
    const seen = [];
    for (let t = 0; t < 12.2; t += 0.05) { const o = mind.step(0.05); const row = `${['idle', 'walk', 'climb', 'cling'][o.frame]}${o.face > 0 ? '>' : '<'}${o.up < 0 ? 'v' : ''}`; if (seen.at(-1) !== row) seen.push(row); }
    assert.deepEqual(seen, ['idle>', 'walk>', 'climb>', 'cling>', 'climb>v', 'walk<', 'idle<', 'walk>', 'climb>'].slice(0, seen.length));
    assert.ok(seen.length >= 7, seen.join(' '));
    const w = createPathWalk(n.move);
    w.step(3 + 2);
    assert.deepEqual([w.at.x, w.at.y], [200, -290]);
  });
  it('goes round, stops where a mood keeps it, and stands still for those who ask', () => {
    const n = walk([[0, 0], [100, 0], [100, 100]], { loop: 'round' });
    const w = createPathWalk(n.move);
    w.step(1);
    w.step(1);
    assert.deepEqual([w.at.x, w.at.y], [100, 100]);
    w.step(Math.hypot(100, 100) / 100);
    assert.ok(Math.hypot(w.at.x, w.at.y) < 1e-6);
    const mind = createCreatureMind(n, 's');
    mind.mood({ still: true });
    for (let i = 0; i < 100; i += 1) mind.step(0.1);
    assert.equal(mind.out.x, 0);
    const calm = createCreatureMind(n, 's', { calm: true });
    for (let i = 0; i < 20; i += 1) calm.step(0.1);
    assert.deepEqual([calm.out.x, calm.out.dy], [0, 0]);
    assert.equal(normaliseCreature(who('creature_5', { move: { kind: 'path', points: [[0, 0]] } })).move, null);
  });
  it('flicker and when are only on what has them', () => {
    const plain = normaliseCreature(who('creature_5'));
    for (const k of ['when', 'flicker']) assert.equal(k in plain, false);
    assert.equal(normaliseCreature(who('creature_5', { flicker: true })).flicker, undefined, 'only a light flickers');
    assert.deepEqual(normaliseCreature(who('creature_5', { glow: true, flicker: true, when: ['map:a', 'NO'] })).when, ['map:a']);
  });
  it('a bridge is a floor while it is there, and the reach counts it unless asked for what always is', () => {
    const flat = normaliseGadget({ id: 'gadget_1', kind: 'floor', x: 100, y: -90, w: 200, when: ['map:built', 'built'] });
    assert.deepEqual(floorLine(flat), { x1: 0, y1: -90, x2: 200, y2: -90 });
    assert.deepEqual(flat.when, ['map:built']);
    const slope = normaliseGadget({ id: 'gadget_2', kind: 'floor', x: 300, y: -90, x2: 100, y2: -190, w: 40 });
    assert.deepEqual(floorLine(slope), { x1: 100, y1: -190, x2: 300, y2: -90 });
    const street = { gadgets: [{ id: 'gadget_1', kind: 'floor', x: 100, y: -90, w: 200, when: ['map:built'] }, { id: 'gadget_2', kind: 'floor', x: 0, y: 0, w: 60 }] };
    assert.deepEqual([gadgetReach(street).platforms.length, gadgetReach(street, { always: true }).platforms.length], [2, 1]);
  });
  it('an arm that is not open says why, whatever other posts lead there', () => {
    const { v } = visitTo();
    const arm = { tsid: 'GZB', label: 'Over', when: ['quest:warm:done'], why: 'The bridge is out.' };
    const street = { signposts: [{ connects: [arm] }] };
    assert.equal(closedArm(street, 'GZB', v.all), 'The bridge is out.');
    assert.equal(closedArm(street, 'GZC', v.all), null);
    const two = { signposts: [{ x: 900, y: -60, connects: [{ tsid: 'GZB', label: 'Round' }] }, { x: -900, y: -60, connects: [arm] }] };
    assert.deepEqual([-800, 700].map((x) => closedArm(two, 'GZB', v.all, { x, y: -60 })), ['The bridge is out.', null], 'the post you are at');
    assert.equal(closedArm({ signposts: [{ connects: [arm, { tsid: 'GZB', label: 'Round' }] }] }, 'GZB', v.all), null);
    assert.equal(closedArm({ signposts: [{ connects: [{ ...arm, when: ['!map:x'] }] }] }, 'GZB', v.all), null);
    assert.ok(closedArm({ signposts: [{ connects: [{ ...arm, why: undefined }] }] }, 'GZB', v.all));
  });
});

const steps = () => { const z = own(); return [...Object.entries(REAL_KINDS).flatMap(([kind, key]) => z[key].map((v) => ({ op: `${kind}.set`, [kind]: v }))), { op: 'journal.set', journal: z.journal }, { op: 'item.set', item: { ...z.items[0], name: 'Other' } }, { op: 'badge.remove', id: 'fire' }, { op: 'item.remove', id: 'marsh' }, { op: 'shop.set', shop: { id: 'two', name: 'Two' }, at: 0 }, { op: 'journal.set', journal: null }]; };
describe('the maker\'s ops', () => {
  it('every op goes back to the same bytes', () => {
    const z = { title: 'T', streets: [] };
    for (const op of steps()) { const was = JSON.stringify(z); const { inverse } = applyOp(z, op); const now = JSON.stringify(z); const back = applyOp(z, inverse).inverse; assert.equal(JSON.stringify(z), was, op.op); applyOp(z, back); assert.equal(JSON.stringify(z), now, op.op); }
    for (const op of [{ op: 'item.set' }, { op: 'item.set', item: { id: 'X' } }, { op: 'quest.remove', id: 'x' }, { op: 'journal.set', journal: {} }, { op: 'pack.set', pack: { slots: 3 } }, { op: 'constructor.set', constructor: { id: 'a' } }]) assert.throws(() => applyOp(z, op), undefined, JSON.stringify(op));
    for (const [kind, key] of Object.entries(REAL_KINDS)) assert.throws(() => applyOps({ title: 'T', streets: [] }, Array.from({ length: REAL_LIMITS[key] + 1 }, (_, i) => ({ op: `${kind}.set`, [kind]: { id: `x${i}` } }))), undefined, kind);
  });
  it('draws only with the map\'s own pictures, and the pack and the import carry all of it', () => {
    assert.deepEqual([...new Set(realSprites(own()))], ['gz_u1_patch']);
    const op = { op: 'item.set', item: own().items[0] };
    assert.notEqual(playerRefusal([op], { streets: [], assets: {} }), '');
    assert.equal(playerRefusal([op], { streets: [], assets: { gz_u1_patch: { origin: 'player' } } }), '');
    const { zone: z } = packZone({ title: 'T', ...own(), items: [{ ...own().items[0], pic: { ...pic, sprite: 'gz_x_patch' } }], badges: [], assets: { gz_x_patch: { origin: 'new' } }, streets: [] }, { owner: 9 });
    assert.equal(z.items[0].pic.sprite, 'gz_u9_x_patch');
    const sent = JSON.stringify(importRequests({ format: 'groddle-map-pack/1', title: 'T', owner: 1, zone: { ...own(), streets: [], assets: {} }, art: [] }, { owner: 1 }));
    for (const k of REAL_KEYS) assert.ok(sent.includes(`"${k}":`), k);
  });
  it('no words with dashes, nothing but text into the page, and nothing leaves', () => {
    for (const f of Object.values(BOOK_COPY)) assert.doesNotMatch(typeof f === 'function' ? f('Bag', 3) : f, /[–—]|glitch/i);
    const code = (f) => readFileSync(join(GAME_DIR, `public/js/${f}.js`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const f of ['map-journal', 'map-memory', 'map-real', 'map-routines', 'map-hands', 'features/map-real-feature', 'builder/editor-own', 'builder/editor-items']) assert.doesNotMatch(code(f), /innerHTML|insertAdjacent|fetch\(|XMLHttp|sendBeacon|save-store/, f);
  });
  it('bags start empty, but never those of somebody visiting as themselves', () => {
    const src = readFileSync(join(GAME_DIR, 'public/js/features/map-real-feature.js'), 'utf8');
    assert.match(src, /function emptyBags\(engine\) \{\s*emptied = true;\s*if \(mapVisit\(\) \|\| engine\.param\?\.\('as'\) === 'solo'\) return;/);
  });
  it('nothing done on a community map counts toward the world\'s Feats', () => {
    setCommunityMap({ id: 'm1-abc', tsids: [A], title: 'Trails' });
    assert.equal(soloFeatsFeature.featsIncrement('animal_love', 1, {}, {}), null);
    assert.doesNotThrow(() => soloFeatsFeature.onTick(16, 1e9, { started: true }), 'nor is anything polled');
    setCommunityMap(null);
  });
});

const item = (more) => ({ ...own().items[0], ...more });
const quest = (more) => ({ ...own().quests[0], ...more });
const shapes = [
  ...Object.entries(REAL_KINDS).flatMap(([kind, key]) => own()[key].map((v) => [true, kind, v])),
  [false, 'item', item({ id: 'Bad Id' })], [false, 'item', item({ name: 'x'.repeat(41) })], [false, 'item', item({ cost: 2001 })], [false, 'item', item({ cost: 1.5 })], [false, 'item', item({ pic: undefined })], [false, 'item', item({ pic: { ...pic, sprite: '../x' } })], [false, 'item', item({ eat: { energy: 5 } })], [false, 'item', item({ html: 'x' })], [false, 'item', 5],
  [false, 'badge', { ...own().badges[0], rewards: { img: 501 } }], [false, 'station', { id: 'a' }], [false, 'recipe', { ...own().recipes[0], takes: [] }], [false, 'recipe', { ...own().recipes[0], takes: Array(REAL_LIMITS.takes + 1).fill('plank') }], [false, 'recipe', { ...own().recipes[0], secs: 30 }],
  [false, 'shop', { id: 'a', name: 'A', sells: [{ id: 'plank', price: 0 }] }], [false, 'shop', { id: 'a', name: 'A', sells: Array(17).fill({ id: 'plank' }) }],
  [false, 'buff', { id: 'a', name: 'A' }], [false, 'buff', { id: 'a', name: 'A', secs: 5 }], [false, 'buff', { id: 'a', name: 'A', secs: 60, speed: 2 }], [false, 'buff', { id: 'a', name: 'A', secs: 60, mood: 11 }],
  [false, 'quest', quest({ title: '' })], [false, 'quest', quest({ steps: [] })], [false, 'quest', quest({ steps: Array(9).fill({ text: 'a' }) })], [false, 'quest', quest({ steps: [{ text: 'a', when: ['petted'] }] })], [false, 'quest', quest({ steps: [{ text: 'a', count: { item: 'x', n: 0 } }] })], [false, 'quest', quest({ steps: [{ text: 'a', count: { n: 1 } }] })],
  [false, 'quest', quest({ start: ['quest:a:b'] })], [false, 'quest', quest({ done: { sets: ['fed'] } })], [false, 'quest', quest({ rewards: { currants: 501 } })], [false, 'quest', quest({ rewards: { favor: { giant: 'zeus', points: 1 } } })], [false, 'quest', quest({ repeat: 'week' })], [false, 'quest', quest({ offer: Array(7).fill({ says: 'a' }) })],
];
const verbs = [
  [true, { takes: 'plank', currants: 7 }], [false, { currants: 201 }], [false, { currants: -1 }],
  [true, { takes: { id: 'stick', n: 3 } }], [true, { takes: ['plank', { id: 'stick', n: 2 }] }], [true, { gives: ['stick', { id: 'plank', n: 2 }, { id: 'p', name: 'P', pic }] }], [true, { after: [{ secs: 1 }, { secs: 2, gives: 'stick' }] }], [true, { cancel: true, open: 'quests' }],
  [true, { needs: ['has:stick:3', 'quest:warm:done', 'quest:warm:now', 'hearts:2', 'badge:x', 'level:12', 'knows:a', 'time:night', '!skill:cooking_1', 'holiday:glitchmas'] }], [true, { hide: 'needs' }], [true, { secs: 2.5, energy: -5, mood: 3, img: 2, every: 'day', times: 3, gone: true }], [true, { every: 60, hearts: 1, offers: 'a', make: 'b', shop: 'c', teaches: ['d'], maybe: [{ id: 'plank', n: 2, chance: 0.3 }] }],
  [true, { buffs: ['sticky', '-cosy'], pose: 'sit', needs: ['buff:sticky', '!buff:cosy'] }], [true, { pose: 'nap' }], [false, { buffs: [] }], [false, { buffs: ['Sticky'] }], [false, { buffs: Array(5).fill('a') }], [false, { pose: 'fly' }], [false, { needs: ['buff:'] }],
  [false, { takes: { id: 'stick', n: 0 } }], [false, { takes: { n: 2 } }], [false, { takes: Array(5).fill('a') }], [false, { gives: Array(5).fill('stick') }], [false, { gives: { id: 'stick', n: 100 } }], [false, { after: [] }], [false, { open: 'pack' }], [false, { cancel: 'yes' }], [false, { needs: ['has:stick:0'] }], [false, { needs: ['hearts:6'] }], [false, { hide: 'always' }],
  [false, { secs: 13 }], [false, { energy: 51 }], [false, { img: 31 }], [false, { every: 'week' }], [false, { every: 5 }], [false, { times: 21 }], [false, { hearts: 2 }], [false, { offers: 'A b' }], [false, { maybe: [{ id: 'plank', chance: 2 }] }], [false, { maybe: [{ id: 'plank' }] }],
];
const beings = [
  [true, { swoop: {} }], [true, { swoop: { range: 700, every: [5, 9], speed: 400, clip: 'idle', at: 'creature_3', hit: 'duck', when: ['!map:cured'], energy: -3, mood: -2, says: ['KRAAK!'], sets: ['map:pecked'], sound: 'SPLANK', sitting: true, foiled: { when: ['buff:sticky'], says: ['BONG.'], sound: 'GONG_GIANTS' } } }],
  [true, { swoop: { foiled: { when: ['wearing:saucepan'], lasts: 10, breaks: { says: ['CRUNCH.'], sound: 'SPLANK', sets: ['map:flat'] } } } }], [false, { swoop: { foiled: { when: ['wearing:saucepan'], lasts: 0 } } }], [false, { swoop: { foiled: { when: ['wearing:saucepan'], lasts: 2.5 } } }], [false, { swoop: { foiled: { when: ['wearing:saucepan'], lasts: 3, breaks: { costs: 5 } } } }], [false, { swoop: { foiled: { when: ['wearing:saucepan'], lasts: 3, breaks: { sets: ['NO!'] } } } }],
  [false, { swoop: { range: 5 } }], [false, { swoop: { every: [5] } }], [false, { swoop: { energy: 4 } }], [false, { swoop: { mood: -2.5 } }], [false, { swoop: { at: 'the cook' } }], [false, { swoop: { foiled: {} } }], [false, { swoop: { sound: 'KRAAK' } }], [false, { swoop: { kills: true } }], [false, { swoop: { says: Array(5).fill('x') } }],
  [true, { move: { kind: 'path', points: [[0, 0], [1, 2, 3]], loop: 'round', speed: 40 } }], [true, { when: ['petted', 'map:a'] }], [true, { glow: true, flicker: true }], [true, { hearts: { max: 3, at: [{ n: 1, says: 'Hello.', gives: 'plank', sets: ['x'], teaches: ['a'] }] } }],
  [false, { move: { kind: 'path', points: [[0, 0]] } }], [false, { move: { kind: 'path', points: [[0, 0], ['a', 1]] } }], [false, { when: [] }], [false, { flicker: 1 }], [false, { hearts: { max: 6 } }], [false, { hearts: { at: [{ says: 'x' }] } }], [false, { verbs: Array(13).fill({ label: 'x' }) }],
];
const effects = [
  [true, { kind: 'fall', w: 3000, height: 3000, sway: 40, speed: 60, frame: [0, 0, 32, 32], when: ['map:a'] }], [false, { kind: 'fall', w: 9000 }], [false, { kind: 'fall', speed: 1 }], [false, { kind: 'steam', when: ['petted'] }], [false, { kind: 'fall', frame: [0, 0, 1] }],
];
const gadgets = [[true, { kind: 'floor', w: 200, when: ['has:stick'] }], [true, { kind: 'floor', w: 40, x2: 90, y2: 40 }], [false, { kind: 'floor', w: 200, when: ['petted'] }], [false, { kind: 'floor', w: 200, when: 'map:a' }]];
const shrines = [[true, { giant: 'ti', x: 4 }], [true, { giant: 'pot', x: 4, y: -60 }], [false, { giant: 'tii', x: 4 }], [false, { giant: 'pot' }], [false, { giant: 'pot', x: '4' }]];

describe('one shape everywhere', () => {
  const say = (v) => JSON.stringify(v)?.slice(0, 110);
  it('the schema, in both its places', () => {
    assert.equal(readFileSync(join(GAME_DIR, 'public/assets/content/zone.schema.json'), 'utf8'), readFileSync(join(GAME_DIR, 'docs/level-builder/zone.schema.json'), 'utf8'));
    const checks = (name) => compileSchema(schema, `#/$defs/${name}`);
    const defs = { item: 'ownItem', badge: 'ownBadge', station: 'ownStation', recipe: 'ownRecipe', shop: 'ownShop', quest: 'quest', buff: 'ownBuff' };
    for (const [ok, kind, v] of shapes) assert.equal(checks(defs[kind])(v).length === 0, ok, `${kind} ${say(v)}`);
    const each = (list, check, make) => list.forEach(([ok, v]) => assert.equal(check(make(v)).length === 0, ok, say(v)));
    each(verbs, checks('creatureVerb'), (v) => ({ label: 'x', ...v }));
    each(beings, checks('creature'), (c) => who('creature_1', c));
    each(effects, checks('emitter'), (e) => ({ id: 'fx_1', x: 0, y: 0, ...e }));
    each(gadgets, checks('gadget'), (g) => ({ id: 'gadget_1', x: 0, y: 0, ...g }));
    for (const [key, max] of Object.entries(REAL_KINDS).map(([, k]) => [k, REAL_LIMITS[k]])) assert.equal(schema.properties[key].maxItems, max, key);
  });
  it('the site', { skip: skipWithoutSite || (!HAS_PHP && 'no php') }, () => {
    const php = (body, input) => JSON.parse(execFileSync(PHP, ['-r', `spl_autoload_register(static function ($c) { $f = ${JSON.stringify(join(SITE_DIR, 'src/'))} . str_replace('Groddle\\\\Minn\\\\', '', $c) . '.php'; if (is_file($f)) { require $f; } }); $o = 'Groddle\\\\Minn\\\\BuilderOps'; $m = 'Groddle\\\\Minn\\\\MapReal'; $in = json_decode(stream_get_contents(STDIN)); $call = static fn (string $f, mixed ...$a) => (new ReflectionMethod($o, $f))->invoke(null, ...$a); ${body}`], { input: JSON.stringify(input) }).toString());
    const got = php('echo json_encode([array_map(static fn ($s) => $m::problem($s[1], $s[2]), $in[0]), array_map(static fn ($c) => $call("creatureProblems", [$c], 40), $in[1]), array_map(static fn ($e) => $call("effectProblems", $e), $in[2]), array_map(static fn ($g) => $call("gadgetProblems", [$g], 40), $in[3]), array_map(static fn ($s) => $m::problem("shrine", $s), $in[4])]);', [
      shapes, [...verbs.map(([, v]) => who('creature_1', { verbs: [{ label: 'x', ...v }] })), ...beings.map(([, c]) => who('creature_1', c))], effects.map(([, e]) => ({ x: 0, y: 0, ...e })), gadgets.map(([, g]) => ({ x: 0, y: 0, ...g })), shrines.map(([, s]) => s)]);
    got[0].forEach((why, i) => assert.equal(why === null, shapes[i][0], `${say(shapes[i])} ${why}`));
    const all = [...verbs, ...beings];
    got[1].forEach((why, i) => assert.equal(why.length === 0, all[i][0], `${say(all[i][1])} ${JSON.stringify(why)}`));
    got[2].forEach((why, i) => assert.equal(why.length === 0, effects[i][0], say(effects[i][1])));
    got[3].forEach((why, i) => assert.equal(why.length === 0, gadgets[i][0], say(gadgets[i][1])));
    got[4].forEach((why, i) => assert.equal(why === null, shrines[i][0], say(shrines[i][1])));
    const z = { title: 'T', streets: [] };
    const want = steps().map((op) => { applyOp(z, op); return structuredClone(z); });
    assert.deepEqual(php('$z = $in[0]; $out = []; foreach ($in[1] as $op) { $was = json_encode($z); $r = $o::apply($z, $op); $now = json_decode(json_encode($z)); $back = $o::apply($z, $r["inverse"]); if (json_encode($z) !== $was) { $out[] = $op->op; } $o::apply($z, $back["inverse"]); $out[] = $now; } echo json_encode($out);', [{ title: 'T', streets: [] }, steps()]), want);
    const [real, other] = php('echo json_encode([[$m::KINDS, $m::KEYS, $m::LIMITS, $m::WORDS, $m::RANGES, $m::GIANTS, array_keys($m::COUNTS)], [$o::CREATURE_VERBS, $o::ROUTINE_OPENS, $o::CREATURE_WORDS, $m::verb()]]);', null);
    assert.deepEqual(real, [{ ...REAL_KINDS }, [...REAL_KEYS], { ...REAL_LIMITS }, { ...REAL_WORDS }, structuredClone(REAL_RANGES), [...GIANTS], ['item', 'make', 'event', 'flag', 'sell', 'donate']]);
    assert.deepEqual(other.slice(0, 3), [CREATURE_LIMITS.verbs, [...OPENS], { name: CREATURE_LIMITS.name, about: CREATURE_LIMITS.about, line: CREATURE_LIMITS.line, label: CREATURE_LIMITS.label, tip: ROUTINE_LIMITS.tip, why: ROUTINE_LIMITS.why, thing: ROUTINE_LIMITS.thing, armWhy: REAL_WORDS.why }]);
    const R = ROUTINE_RANGES;
    for (const [k, r] of [['secs', R.bar], ['energy', R.energy], ['mood', R.mood], ['img', R.img], ['currants', R.currants], ['times', R.times]]) assert.deepEqual(other[3][k].slice(1), r, k);
  });
});

describe('the map maker\'s windows', () => {
  it('a buff is waited for in words too', () => {
    assert.deepEqual([parseConditions('not buff sticky').list, conditionWords(['!buff:sticky'])], [['!buff:sticky'], 'not buff sticky']);
    assert.ok(conditionChoices(zone(), []).some(([c, w]) => c === 'buff:sticky' && w === '"Sticky" is on you'));
  });
  it('offers what the map can wait for, in words, both ways', () => {
    const choices = conditionChoices(zone(), ['toasting']);
    const words = new Map(choices);
    for (const [c, w] of Object.entries({ 'map:lit': 'on the map: lit', 'has:stick': 'you have Dry stick', 'has:plank': 'you have Plank', '!quest:warm:done': '"Something to Burn" is not finished', 'quest:warm:now': '"Something to Burn" is being done', 'badge:fire': 'you have the badge "Fire Starter"', 'time:night': 'it is night', toasting: 'it is: toasting' })) assert.equal(words.get(c), w);
    for (const [c] of choices) assert.match(c, CONDITION);
    assert.equal(choiceWords('has:stick:3', choices), 'holding 3 stick');
  });
  it('what it remembers in words has every kind, both ways', () => {
    const needs = ['has:stick:3', '!has:milk_butterfly', 'quest:warm', '!quest:warm:done', 'quest:warm:now', 'map:a_b', 'petted', 'hearts:3', '!time:night', 'badge:fire'];
    assert.deepEqual(parseConditions(conditionWords(needs)), { list: needs });
    const more = ['skill:light_green_thumb_1', 'level:12', 'knows:stew', 'holiday:glitchmas', 'time:day'];
    assert.deepEqual(parseConditions(conditionWords(more)), { list: more });
    assert.deepEqual(parseConditions('has:stick:3, quest:warm:done, quest:warm'), { list: ['has:stick:3', 'quest:warm:done', 'quest:warm'] });
  });
  it('leaves out what is empty, and gives each its own id', () => {
    assert.deepEqual(tidy({ id: 'a', about: '', start: null, steps: [{ text: 'x', when: null }], done: { says: [] }, cost: 0 }), { id: 'a', steps: [{ text: 'x' }], cost: 0 });
    assert.deepEqual([newId('Something to Burn!'), newId('A', ['a']), newId('A', ['a', 'a_2']), newId('123')], ['something_to_burn', 'a_2', 'a_3', 'thing']);
    assert.deepEqual([asWritten([]), asWritten([{ id: 'a', n: 1 }]), asWritten([{ id: 'a', n: 2 }]), asWritten([{ id: 'a', n: 1 }, { id: 'b', n: 2 }])], [null, 'a', { id: 'a', n: 2 }, [{ id: 'a', n: 1 }, { id: 'b', n: 2 }]]);
  });
  it('finds an item by name, the map\'s own first, and only what can be carried', () => {
    const z = { items: [{ id: 'my_plank', name: 'Good plank', pic }] };
    assert.deepEqual(findItems(z, 'plank').slice(0, 2).map((i) => [i.id, i.own]), [['my_plank', true], ['plank', false]]);
    assert.deepEqual(findItems(z, 'piggy').filter((i) => i.id.startsWith('npc_')), []);
    assert.deepEqual([itemWords(z, 'my_plank'), itemWords(z, 'dullite'), itemWords(z, 'any')], ['Good plank', 'Chunk of Dullite', 'Anything']);
  });
  it('a path\'s points are handles, and it takes them all along', () => {
    const c = who('creature_1', { x: 0, y: -90, move: { kind: 'path', points: [[0, -90, 1], [100, -90], [100, -300, 2]] } });
    const street = { bounds: { l: -1000, r: 1000, t: -800, b: 0 }, creatures: [c] };
    assert.deepEqual(geoHandles(street, 'creature', c).map((h) => [h.id, h.x, h.y]), [['feet', 1000, 710], ['point1', 1100, 710], ['point2', 1100, 500]]);
    assert.deepEqual(dragHandle(street, 'creature', c, 'point2', { x: 0, y: 0 }, { x: 5, y: -10 }).move.points, [[0, -90, 1], [100, -90], [105, -310, 2]]);
    assert.deepEqual(dragHandle(street, 'creature', c, 'feet', { x: 0, y: 0 }, { x: 10, y: 0 }), { x: 10, y: -90, move: { kind: 'path', points: [[10, -90, 1], [110, -90], [110, -300, 2]] } });
  });
});

describe('"Only while" on the page', () => {
  it('each condition is a chip that takes itself away, and the list adds one', () => {
    const el = (tag, attrs = {}, ...kids) => { const on = {}; return { tag, attrs, kids: kids.filter((k) => k != null), value: '', addEventListener: (t, f) => { on[t] = f; }, fire: (t) => on[t]?.() }; };
    const set = [];
    const box = whenChips({ el, field: (label, input) => el('label', {}, label, input), dis: {}, zone: zone() }, { name: 'w', when: ['map:lit', 'quest:warm:done'], set: (v) => set.push(v) });
    const chips = box.kids[1].kids;
    assert.deepEqual(chips.map((c) => [c.tag, c.attrs['data-when'], c.kids[0]]), [['button', 'map:lit', 'on the map: lit '], ['button', 'quest:warm:done', '"Something to Burn" is finished ']]);
    chips[0].fire('click');
    const pick = box.kids[0].kids[1];
    pick.value = 'has:stick';
    pick.fire('change');
    assert.deepEqual(set, [['quest:warm:done'], ['map:lit', 'quest:warm:done', 'has:stick']]);
    for (const c of ['hearts:2', 'petted']) assert.doesNotMatch(c, MAP_CONDITION);
  });
});

describe('a map keeps its own sky and knows where you have been', () => {
  it('a street with something falling of its own has no Glitchmas snow', () => {
    const under = (emitters) => snowFalls({ street: { tsid: 'GZTEST0001', emitters }, indoorReason: () => null });
    assert.equal(under([]), true);
    assert.equal(under([{ kind: 'embers' }]), true);
    assert.equal(under([{ kind: 'fall', hidden: true }]), true);
    assert.equal(under([{ kind: 'embers' }, { kind: 'fall', when: ['map:winter'] }]), false);
  });

  it('a marker with no name and no verbs still notices you, once', () => {
    const n = normaliseCreature({ id: 'creature_1', sprite: 'x', x: 0, y: 0, w: 40, h: 40, near: { dist: 300, sets: ['map:been'], once: true } });
    const v = createVisit();
    assert.equal(n.name, '');
    assert.equal(v.sense(n, 't/creature_1', { dx: 900, speed: 0, dt: 0.1, now: 0 }), null);
    assert.ok(v.sense(n, 't/creature_1', { dx: 100, speed: 200, dt: 0.1, now: 1 }));
    assert.equal(v.has('', 'map:been'), true);
    assert.equal(v.sense(n, 't/creature_1', { dx: 100, speed: 0, dt: 0.1, now: 99999 }), null);
    const feature = readFileSync(join(GAME_DIR, 'public/js/features/map-creatures-feature.js'), 'utf8');
    assert.match(feature, /for \(const c of markers\)[\s\S]{0,400}visit\.sense/, 'the feature asks the markers too');
  });
});

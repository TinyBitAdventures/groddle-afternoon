/**
 * The Big Toolbox (ours, I699): 32 slots for tools, earned with Every Tool in the Box (20 kinds of tool used in
 * one game day), then sold by the vendors who sell the other toolboxes to whoever finished it.
 * js/big-toolbox.js, js/big-bag-save.js, features/big-toolbox-feature.js; the slots in js/pack-slots.js BAG_DEFS,
 * the server's gifts.go and the site's data/pack-slots.json.
 * Run: node --test tests/big-toolbox-i699.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HAS_SERVER, HAS_SITE, SITE_DIR, serverPath, sitePath } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { BAG_DEFS, BIGGEST_BAG, bagCapacity, giveBag, layoutPack, moveStack, normalizePrefs, stackMaxOf, takeBag } from '../public/js/pack-slots.js?v=e6d9c845';
import { TOOL_CLASSES } from '../public/js/pack-slots-data.js?v=27047263';
import { ensureItem } from '../public/js/inventory.js?v=f2b875a0';
import { canRenameBag } from '../public/js/bag-names.js?v=7b298e6d';
import { GIFT_HOLDS, bagGiveReason, cleanBagContents } from '../public/js/gifts.js?v=a1f833de';
import { ITEM_BASE_COSTS, STORE_CATALOG } from '../public/js/store-catalog.js?v=0f856000';
import { QUEST_SCHEDULE, questOpensAt } from '../public/js/quest-schedule.js?v=952459e0';
import { getQuestCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=86521b97';
import { createQuestState } from '../public/js/quests.js?v=285e30b1';
import { acceptOffer, normalizeQuestOfferState, routeQuestEvent } from '../public/js/quest-offers.js?v=8c1e73c7';
import { MAKING_TOOL_SKILLS } from '../public/js/making.js?v=0d9ba54b';
import { bindToolInventory, createToolConditionState, setToolRemaining, useToolCondition } from '../public/js/tools.js?v=485be1b4';
import { parseDroppedItemState, serializeDroppedItemState, takeDroppedRecord } from '../public/js/world-items.js?v=79bac825';
import { joinBigBags, splitBigBags } from '../public/js/big-bag-save.js?v=eafc848f';
import { GAME_DAY_MS, GAME_EPOCH_MS } from '../public/js/game-day.js?v=6b6d7d80';
import { bigTraySlot, trayColumns } from '../public/js/ui/pack-row.js?v=9b6b2ef9';
import {
  BIG_TOOLBOX,
  BIG_TOOLBOX_ITEM,
  BIG_TOOLBOX_STORES,
  EASY_TOOLS,
  EVERY_TOOL_DEF,
  EVERY_TOOL_EVENT,
  EVERY_TOOL_LEVEL,
  EVERY_TOOL_NEED,
  EVERY_TOOL_QUEST as Q,
  NOT_COUNTED,
  TOOLBOXES,
  countsAsTool,
  everyToolLog,
  everyToolToOffer,
  noteTool,
  rollToolDay,
  toolDay,
  toolFromEvent,
  toolsCounted,
  withBigToolbox,
  withEveryToolQuest,
} from '../public/js/big-toolbox.js?v=9019fe88';
import { bigToolboxFeature as feature, resetBigToolbox } from '../public/js/features/big-toolbox-feature.js?v=e10fea83';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TOOLS = [...TOOL_CLASSES].filter((c) => countsAsTool(c));
const THIRTY_TWO = TOOLS.slice(0, 32);
const NOW = GAME_EPOCH_MS + 40_000 * GAME_DAY_MS + 60_000;

before(async () => {
  ensureItem(BIG_TOOLBOX, { ...BIG_TOOLBOX_ITEM, tags: [...BIG_TOOLBOX_ITEM.tags] });
  await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
  const cat = getQuestCatalog();
  if (!cat[Q]) cat[Q] = JSON.parse(JSON.stringify(EVERY_TOOL_DEF));
});

const running = () => {
  const qs = createQuestState();
  assert.equal(acceptOffer(qs, Q, { inv: {} }).ok, true);
  return qs;
};

describe('the box', () => {
  it('holds 32 tools and nothing else', () => {
    assert.equal(BAG_DEFS[BIG_TOOLBOX].capacity, 32);
    assert.equal(BIGGEST_BAG, 32);
    assert.equal(stackMaxOf(BIG_TOOLBOX), 1);
    assert.equal(canRenameBag(BIG_TOOLBOX), true);
    assert.match(BIG_TOOLBOX_ITEM.desc, /holds 32 tools/);
    const inv = Object.fromEntries([[BIG_TOOLBOX, 1], ['apple', 3], ...THIRTY_TWO.map((c) => [c, 1])]);
    const prefs = { bags: [{ key: 'b1', cls: BIG_TOOLBOX }], place: { pack: ['@b1', 'apple'], b1: THIRTY_TWO }, n: { pack: [0, 3], b1: THIRTY_TWO.map(() => 1) } };
    const l = layoutPack(inv, prefs);
    assert.equal(l.bags.b1.slots.filter((s) => s?.cls).length, 32);
    assert.equal(l.rockStacks, 0, 'nothing went to the magic rock');
    // An apple is refused; a tool moves out and back.
    const no = moveStack(inv, l.prefs, { container: 'pack', index: 1 }, { container: 'b1', index: 0 });
    assert.notEqual(no.ok, true);
    const out = moveStack(inv, l.prefs, { container: 'b1', index: 31 }, { container: 'pack', index: 5 });
    assert.equal(out.ok, true);
    assert.equal(layoutPack(inv, out.prefs).pack.slots[5].cls, THIRTY_TWO[31]);
  });

  it('takes every tool there is out of the pack and gives them back', () => {
    const inv = Object.fromEntries([[BIG_TOOLBOX, 1], ...THIRTY_TWO.map((c) => [c, 1])]);
    const prefs = { bags: [{ key: 'b1', cls: BIG_TOOLBOX, name: 'Mine' }], place: { pack: ['@b1'], b1: THIRTY_TWO }, n: { pack: [0], b1: THIRTY_TWO.map(() => 1) } };
    const taken = takeBag(inv, prefs, 'b1');
    assert.equal(taken.contents.length, 32);
    const back = giveBag({}, { bags: [], place: { pack: [] } }, BIG_TOOLBOX, taken.contents, {}, 'Mine');
    assert.equal(back.ok, true);
    assert.equal(back.prefs.place[back.key].filter(Boolean).length, 32);
  });

  it('opens as four rows of eight, on a phone too', () => {
    assert.equal(trayColumns(32), 8);
    assert.equal(bigTraySlot(32, { roomW: 1200 }), 0, 'room enough: the slots keep their size');
    assert.equal(bigTraySlot(16, { roomW: 344 }), 0, 'a smaller bag is as it was');
    for (const roomW of [374, 344, 326]) {
      const slot = bigTraySlot(32, { roomW });
      assert.ok(slot >= 34 && slot <= 44, `${roomW}: ${slot}`);
      assert.equal(trayColumns(32, { roomW, slot }), 8);
    }
    assert.equal(bigTraySlot(32, { roomW: 250 }), 0, 'too narrow for eight');
  });

  it('has its picture in the pack and on the ground', () => {
    for (const f of ['icons/bag_toolbox_big.webp', 'icons/bag_toolbox_big@3x.webp', 'world/bag_toolbox_big/1@3x.webp']) {
      assert.ok(readFileSync(join(ROOT, 'public/assets/sprites', f)).length > 400, f);
    }
  });
});

describe('one table of slots', () => {
  it('the server gives the game\'s numbers', { skip: !HAS_SERVER && 'no server checkout' }, () => {
    const src = readFileSync(serverPath('gifts.go'), 'utf8');
    const body = src.match(/giftBagSlots = map\[string\]int\{([^}]*)\}/)[1];
    const rows = Object.fromEntries([...body.matchAll(/"(\w+)":\s*(\d+)/g)].map((m) => [m[1], Number(m[2])]));
    const mine = Object.fromEntries(Object.keys(BAG_DEFS).filter((c) => c !== 'bag_greeter_badge').map((c) => [c, bagCapacity(c)]));
    assert.deepEqual(rows, mine);
  });

  it('and so does the site', { skip: (!HAS_SITE && 'no site checkout') || (!HAS_PHP && 'no php') }, () => {
    const json = JSON.parse(readFileSync(sitePath('data', 'pack-slots.json'), 'utf8'));
    for (const c of Object.keys(BAG_DEFS)) assert.equal(json.bags[c]?.cap, bagCapacity(c), c);
    const code = `require ${JSON.stringify(join(SITE_DIR, 'src/LedgerGift.php'))}; echo json_encode(array_map(['Groddle\\\\Minn\\\\LedgerGift', 'bagSlots'], ['${BIG_TOOLBOX}', 'bag_toolbox_red', 'bag_generic', 'bag_greeter_badge', 'bag_gift_box', 'apple']));`;
    assert.deepEqual(JSON.parse(execFileSync(PHP, ['-r', code]).toString()), [32, 16, 10, 0, 0, 0]);
  });
});

describe('given away', () => {
  it('with up to 32 stacks inside; every other bag as before', () => {
    const table = { items: Object.fromEntries([...TOOLS, 'bag_toolbox_red'].map((c) => [c, { max: 1 }])) };
    const rows = (n) => Array.from({ length: n }, () => ({ c: 'pick' }));
    assert.equal(bagGiveReason(rows(32), table, () => [], null, BIG_TOOLBOX), '');
    assert.notEqual(bagGiveReason(rows(33), table, () => [], null, BIG_TOOLBOX), '');
    assert.notEqual(bagGiveReason(rows(17), table, () => [], null, 'bag_toolbox_red'), '');
    assert.equal(cleanBagContents(rows(40).map((r) => ({ ...r, n: 1 })), BIG_TOOLBOX).length, 32);
    assert.equal(cleanBagContents(rows(40).map((r) => ({ ...r, n: 1 })), 'bag_toolbox_red').length, 16);
    assert.equal(GIFT_HOLDS, 32);
  });
});

describe('a save this game wrote, in a game from before the box', () => {
  // The last release without it, whole: its own modules read the save. (A clone without tags skips.)
  const OLD = 'v0.123.0';
  let dir = '';
  let old = null;
  before(async () => {
    try {
      dir = mkdtempSync(join(tmpdir(), 'big-toolbox-'));
      const tar = execFileSync('git', ['-C', ROOT, 'archive', OLD, 'public/js'], { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
      execFileSync('tar', ['x', '-C', dir], { input: tar });
      const at = (f) => pathToFileURL(join(dir, 'public/js', f)).href;
      old = { slots: await import(at('pack-slots.js')), ground: await import(at('world-items.js')), offers: await import(at('quest-offers.js')) };
    } catch {
      old = null;
    }
  });
  after(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

  const box = () => ({ id: 'world-item-7', classTsid: BIG_TOOLBOX, count: 1, x: 100, y: 20, droppedAt: 5, name: 'Mine', contents: THIRTY_TWO.map((c, i) => ({ classTsid: c, count: 1, points: [i + 1] })) });
  const save = () => serializeDroppedItemState({ version: 1, nextId: 9, streets: { LA1234567: [box(), { id: 'world-item-8', classTsid: 'apple', count: 3, x: 1, y: 2, droppedAt: 5 }] } });
  const tally = (state) => {
    const out = {};
    const add = (c, n) => { out[c] = (out[c] || 0) + n; };
    for (const row of state.streets.LA1234567) {
      add(row.classTsid, row.count);
      for (const it2 of row.contents || []) add(it2.classTsid, it2.count);
    }
    return out;
  };
  const all = Object.fromEntries([[BIG_TOOLBOX, 1], ['apple', 3], ...THIRTY_TWO.map((c) => [c, 1])]);

  it('this game reads its own save back as it was', () => {
    const text = save();
    assert.ok(JSON.parse(text).streets.LA1234567.every((r) => (r.contents || []).length <= 16), 'no bag row lists more than 16');
    const back = parseDroppedItemState(text);
    assert.deepEqual(tally(back), all);
    assert.equal(back.streets.LA1234567.length, 2);
    const mine = back.streets.LA1234567[0];
    assert.deepEqual(mine.contents, box().contents, 'the tools in their order, each with its own wear');
    assert.equal(mine.name, 'Mine');
    assert.equal(serializeDroppedItemState(back), text);
  });

  it('picked up after a reload, the box is whole again', () => {
    const state = parseDroppedItemState(save());
    const rec = takeDroppedRecord(state, 'LA1234567', 'world-item-7');
    assert.equal(rec.contents.length, 32);
    const back = giveBag({}, { bags: [], place: { pack: [] } }, rec.classTsid, rec.contents.map((c) => ({ cls: c.classTsid, count: c.count })), {}, rec.name);
    assert.equal(back.ok, true);
    assert.equal(back.prefs.bags[0].name, 'Mine');
    assert.equal(back.prefs.place[back.key].filter(Boolean).length, 32);
    assert.deepEqual(state.streets.LA1234567.map((r) => r.classTsid), ['apple'], 'nothing of it is left behind');
  });

  it('the older game keeps every tool: 16 in the box and 16 beside it; nothing is there twice afterwards', (t) => {
    if (!old) return t.skip(`no ${OLD} in this clone`);
    const there = old.ground.parseDroppedItemState(save());
    assert.deepEqual(tally(there), all);
    assert.equal(there.streets.LA1234567.length, 2 + 16);
    // Without the split it would have lost sixteen: what the split is for.
    const plain = JSON.stringify({ version: 1, nextId: 9, streets: { LA1234567: [box()] } });
    assert.equal(old.ground.parseDroppedItemState(plain).streets.LA1234567[0].contents.length, 16);
    const again = parseDroppedItemState(old.ground.serializeDroppedItemState(there));
    assert.deepEqual(tally(again), all);
    return undefined;
  });

  it('the older game keeps a carried box\'s tools as counts, and this game puts them away again', (t) => {
    if (!old) return t.skip(`no ${OLD} in this clone`);
    const prefs = { bags: [{ key: 'b1', cls: BIG_TOOLBOX }], place: { pack: ['@b1'], b1: THIRTY_TWO }, n: { pack: [0], b1: THIRTY_TWO.map(() => 1) } };
    const inv = Object.fromEntries([[BIG_TOOLBOX, 1], ...THIRTY_TWO.map((c) => [c, 1])]);
    const l = old.slots.layoutPack(inv, old.slots.normalizePrefs(prefs));
    assert.equal(l.bags.b1, undefined, 'no bag there');
    const seen = { ...Object.fromEntries(Object.entries(l.rock || {}).map(([c, n]) => [c, Number(n) || 0])) };
    for (const s of [...l.pack.slots, ...Object.values(l.bags).flatMap((b) => b.slots)]) if (s?.cls) seen[s.cls] = (seen[s.cls] || 0) + (s.count || 1);
    for (const c of THIRTY_TWO) assert.equal(seen[c], 1, c);
    // Back here the box is a bag again (its arrangement was the older game's to forget), every tool still held.
    const home = layoutPack(inv, normalizePrefs(l.prefs));
    assert.equal(home.pack.slots.some((s) => s?.bag || s?.cls === BIG_TOOLBOX || s?.key), true);
    return undefined;
  });

  it('the older game keeps the quest and today\'s count', (t) => {
    if (!old) return t.skip(`no ${OLD} in this clone`);
    const qs = running();
    noteTool(qs, 'hoe', toolDay(NOW));
    noteTool(qs, 'pick', toolDay(NOW));
    const offers = old.offers.normalizeQuestOfferState(JSON.parse(JSON.stringify(qs.offers)));
    assert.deepEqual(toolsCounted({ offers }, toolDay(NOW)), ['hoe', 'pick']);
    return undefined;
  });

  it('a row whose bag is gone, or full, stays on the ground', () => {
    const rows = JSON.parse(save()).streets.LA1234567;
    const without = joinBigBags({ streets: { S: rows.filter((r) => r.classTsid !== BIG_TOOLBOX) } }).streets.S;
    assert.equal(without.length, 17);
    assert.ok(without.every((r) => !('in' in r)));
    const forged = joinBigBags({ streets: { S: [...rows, { id: 'z', classTsid: 'pick', count: 1, in: 'world-item-7' }, { id: 'y', classTsid: 'pick', count: 1, in: 'world-item-8' }] } }).streets.S;
    assert.equal(forged[0].contents.length, 32);
    assert.deepEqual(forged.slice(1).map((r) => r.id), ['world-item-8', 'z', 'y']);
    assert.deepEqual(splitBigBags({ streets: {} }), { streets: {} });
  });
});

describe('Every Tool in the Box', () => {
  it('asks for a number an ordinary player can reach without imagination', () => {
    assert.ok(EASY_TOOLS.length >= EVERY_TOOL_NEED + 2, 'two to spare');
    assert.equal(new Set(EASY_TOOLS).size, EASY_TOOLS.length);
    const skills = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/skills.json'), 'utf8'));
    const need = { pick: 'mining_1', focusing_orb: 'meditativearts_1', still: 'distilling_1' };
    const known = new Set();
    const learn = (id) => {
      const s = skills[id];
      if (!s || known.has(id)) return;
      known.add(id);
      assert.ok((s.requiresLevel || 0) <= EVERY_TOOL_LEVEL, `${id} is past level ${EVERY_TOOL_LEVEL}`);
      for (const r of Array.isArray(s.reqSkills) ? s.reqSkills : Object.keys(s.reqSkills || {})) learn(typeof r === 'string' ? r : r.skill || r.classTsid);
    };
    for (const c of EASY_TOOLS) {
      assert.ok(countsAsTool(c), c);
      assert.ok(STORE_CATALOG.some((s) => s.offers.some((o) => o.classTsid === c)), `a vendor sells ${c}`);
      const m = MAKING_TOOL_SKILLS[c];
      const skill = need[c] || (m && m.makingType !== 'transmogrification' ? m.requiredSkill : '');
      if (skill) learn(skill);
    }
    const hours = [...known].reduce((n, id) => n + skills[id].pointCost, 0) / 3600;
    assert.ok(hours < 17, `${hours} hours of learning`);
    const cost = EASY_TOOLS.map((c) => ITEM_BASE_COSTS[c]).sort((a, b) => a - b).slice(0, EVERY_TOOL_NEED).reduce((a, b) => a + b, 0);
    assert.ok(cost < 4000, `${cost} currants`);
    assert.equal(TOOLS.length, TOOL_CLASSES.size - NOT_COUNTED.length);
  });

  it('is ours, once, for one Big Toolbox, in plain words', () => {
    const def = EVERY_TOOL_DEF;
    assert.equal(def.ours && def.custom && !def.isRepeatable, true);
    assert.deepEqual(JSON.parse(JSON.stringify(def.rewards)), { items: { 0: { class_tsid: BIG_TOOLBOX, label: 'Big Toolbox', count: 1 } } });
    assert.equal(def.requirements[0].num, 20);
    const text = [def.title, def.desc, def.offer, def.completion, def.acceptLabel, BIG_TOOLBOX_ITEM.desc, ...everyToolLog(['pick'], (c) => c, 9e6)].join(' ');
    assert.doesNotMatch(text, /[–—]/);
    const once = withEveryToolQuest({ a: 1 });
    assert.equal(withEveryToolQuest(once), once);
    assert.equal(questOpensAt(Q) > questOpensAt('finding_your_way'), true);
    assert.match(QUEST_SCHEDULE[Q], /^2027-/);
  });

  it('is offered on a street, at level 5, with a toolbox, once', () => {
    const now = questOpensAt(Q) + 1;
    const ok = { onStreet: true, level: 5, inv: { [TOOLBOXES[0]]: 1 }, now };
    const qs = createQuestState();
    assert.equal(everyToolToOffer(qs, ok), true);
    assert.equal(everyToolToOffer(qs, { ...ok, onStreet: false }), false);
    assert.equal(everyToolToOffer(qs, { ...ok, level: 4 }), false);
    assert.equal(everyToolToOffer(qs, { ...ok, inv: { bag_generic: 1 } }), false);
    assert.equal(everyToolToOffer(qs, { ...ok, now: now - 2 }), false);
    acceptOffer(qs, Q, { inv: {} });
    assert.equal(everyToolToOffer(qs, ok), false);
  });

  it('counts each kind once a game day, and starts over with the next', () => {
    const qs = running();
    const today = toolDay(NOW);
    const use = (c, day = today) => { if (noteTool(qs, c, day)) routeQuestEvent(qs, EVERY_TOOL_EVENT, 1, { inv: {} }); };
    const n = () => qs.active[Q].progress[EVERY_TOOL_EVENT];
    use('hoe'); use('hoe'); use('pick'); use('lips'); use('apple');
    assert.deepEqual(toolsCounted(qs, today), ['hoe', 'pick']);
    assert.equal(n(), 2);
    // Saved and read back.
    qs.offers = normalizeQuestOfferState(JSON.parse(JSON.stringify(qs.offers)));
    assert.deepEqual(toolsCounted(qs, today), ['hoe', 'pick']);
    const tomorrow = toolDay(NOW + GAME_DAY_MS);
    assert.notEqual(tomorrow, today);
    assert.deepEqual(toolsCounted(qs, tomorrow), []);
    assert.equal(rollToolDay(qs, tomorrow), true);
    assert.equal(n(), 0);
    assert.equal(rollToolDay(qs, tomorrow), false);
    for (const c of EASY_TOOLS.slice(0, 19)) use(c, tomorrow);
    assert.equal(n(), 19);
    assert.ok(qs.active[Q]);
  });

  it('reads a tool that does not wear from what its use sends', () => {
    const says = {
      'making_tool_output:frying_pan:egg_plain': 'frying_pan',
      'making_tool_output:ore_grinder:plain_metal': '', // a Grand Ol' Grinder may have made it: its wear says which
      'making_tool_output:machine_stand:x': '',
      meditation_seconds: 'focusing_orb',
      'firefly_jar:fireflies_caught': 'firefly_jar',
      'still:collected_in_pol': 'still',
      players_hugged: 'emotional_bear',
      'players_hugged:P1': 'emotional_bear',
      'snap:self': 'camera',
      'snap_hub:aranna': 'camera',
      'making_recipe:12': '',
      snapshots: '',
    };
    for (const [c, tool] of Object.entries(says)) assert.equal(toolFromEvent(c), tool, c);
  });
});

describe('the feature', () => {
  let engine;
  beforeEach(() => {
    resetBigToolbox();
    const toolState = createToolConditionState();
    engine = {
      questState: running(), toolState, inv: {}, pc: { level: 6 }, streetTsid: 'LA1234567', lines: [], saves: 0,
      param: () => null,
      pushActivity: (l) => engine.lines.push(l),
      save: () => { engine.saves += 1; },
      setData: () => {},
      achievement: (ev, n) => { const r = routeQuestEvent(engine.questState, ev, n, { inv: engine.inv }); if (r) engine.last = r; },
    };
    feature.init(engine);
  });
  const settle = () => new Promise((r) => { setTimeout(r, 0); });

  it('counts a wear of the player\'s own tool, never one of a copy', async () => {
    engine.inv.hoe = 1;
    bindToolInventory(engine.toolState, engine.inv);
    const copy = structuredClone(engine.toolState);
    assert.equal(useToolCondition(copy, 'hoe', 1).ok, true);
    await settle();
    assert.equal(engine.lines.length, 0);
    assert.equal(useToolCondition(engine.toolState, 'hoe', 1).ok, true);
    useToolCondition(engine.toolState, 'hoe', 1);
    await settle();
    assert.equal(engine.lines.length, 1);
    assert.match(engine.lines[0], /^Hoe: 1 of 20 tools today\.$/);
    const lines = feature.questLogLines(Q, engine);
    assert.equal(lines[0], 'Counted today: Hoe.');
    assert.match(lines[1], /^The count starts over with the new game day, in /);
    assert.equal(feature.questLogLines('make_it_yours', engine), null);
  });

  it('a broken or missing tool counts nothing', async () => {
    bindToolInventory(engine.toolState, engine.inv);
    useToolCondition(engine.toolState, 'pick', 1); // none held
    engine.inv.pick = 1;
    setToolRemaining(engine.toolState, 'pick', 0);
    assert.notEqual(useToolCondition(engine.toolState, 'pick', 1).ok, true);
    await settle();
    assert.equal(engine.lines.length, 0);
  });

  it('finishes at the twentieth kind', async () => {
    for (const c of EASY_TOOLS.slice(0, 19)) feature.onEvent(`making_tool_output:${c}:x`, 1, engine);
    await settle();
    const skipped = EASY_TOOLS.slice(0, 19).filter((c) => toolFromEvent(`making_tool_output:${c}:x`) === '').length;
    assert.equal(engine.lines.length, 19 - skipped);
    for (const c of ['smelter', 'loomer', 'beaker', 'tincturing_kit'].slice(0, 1 + skipped)) feature.onEvent(`making_tool_output:${c}:x`, 1, engine);
    await settle();
    assert.equal(engine.questState.active[Q]?.progress?.[EVERY_TOOL_EVENT] ?? 20, 20);
    assert.match(engine.lines.at(-1), /: 20 of 20 tools today\.$/);
  });

  it('the Tool and Hardware Vendors sell the box to who finished it, and to nobody else', () => {
    const shop = (key) => { const s = STORE_CATALOG.find((x) => x.key === key); return { ...s, offers: s.offers.map((o) => ({ ...o, buyPrice: o.cost, sellPrice: 1 })) }; };
    const has = (p) => p?.offers.find((o) => o.classTsid === BIG_TOOLBOX);
    assert.equal(has(feature.vendorProfile(shop('tools'), engine)), undefined);
    engine.questState.completed.push(Q);
    for (const [key, price] of Object.entries(BIG_TOOLBOX_STORES)) {
      const row = has(feature.vendorProfile(shop(key), engine));
      assert.equal(row.buyPrice, price);
      assert.ok(row.sellPrice < price);
      // The markup these vendors put on the other toolboxes.
      const red = shop(key).offers.find((o) => o.classTsid === 'bag_toolbox_red');
      assert.equal(price / BIG_TOOLBOX_ITEM.baseCost, red.cost / ITEM_BASE_COSTS.bag_toolbox_red);
    }
    assert.equal(feature.vendorProfile(shop('produce'), engine), null);
    // The Tool Vendor who stands on a street asks for his stock himself.
    assert.ok(has(feature.bigToolboxStock(shop('tools'), engine)));
    engine.questState.completed.length = 0;
    assert.equal(feature.bigToolboxStock(shop('tools'), engine), null);
    assert.equal(withBigToolbox(withBigToolbox(shop('tools'))), null, 'once');
  });
});

describe('the site', { skip: (!HAS_SITE && 'no site checkout') || (!HAS_PHP && 'no php') }, () => {
  const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (['Economy', 'LedgerMath', 'WordFilter', 'CopyTags', 'LedgerDrop', 'LedgerGift'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\{Economy, LedgerMath, LedgerGift}; ${body}`]).toString());
  const J = (v) => `json_decode(${JSON.stringify(JSON.stringify(v)).replaceAll('$', '\\$')}, true)`;

  it('moves the box with 32 tools, never 33', () => {
    const call = (n) => php(`echo json_encode(LedgerGift::call(${J({ op: 'gift-000000000000d001', from: 7, to: 9, bag: { key: 'g1' }, gave: { items: [{ c: BIG_TOOLBOX, n: 1 }, ...Array.from({ length: n }, () => ({ c: 'pick', n: 1, r: 40 }))], currants: 0 } })}));`);
    assert.equal(call(32).items.length, 33);
    assert.equal(call(33), null);
  });

  it('a save buys one only after the quest', () => {
    const buy = (completed) => {
      const state = { inventory: { [BIG_TOOLBOX]: 1 }, player: { currants: 2000, level: 8 }, systems: { quests: { completed } } };
      return php(`$e = ['playerState' => json_encode(${J(state)})]; $eco = Economy::shared(); echo json_encode(LedgerMath::check(['items' => [], 'currants' => 10000], ['quest' => ['${Q}' => 1]], [], $e, 20000.0, 20000.0, $eco));`);
    };
    const no = buy([]);
    const yes = buy([Q]);
    assert.equal(no.reconciled.clamped.items[BIG_TOOLBOX], 1, JSON.stringify(no).slice(0, 400));
    assert.equal(yes.reconciled.clamped.items[BIG_TOOLBOX], undefined, JSON.stringify(yes).slice(0, 400));
  });
});

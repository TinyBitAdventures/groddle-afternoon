/**
 * Shared quest-instance runtime (public/js/quest-instance.js), the room
 * catalog (public/js/quest-rooms/catalog.js) and per-room geometry checks.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  QUEST_SCENE_PREFIX,
  createQuestInstance,
  changeInstanceStage,
  extendQuestInstance,
  finishQuestInstance,
  formatInstanceClock,
  inBottomBox,
  instanceRemainingMs,
  isQuestSceneTsid,
  normalizeInstanceSave,
  questSceneTsid,
  reloadTarget,
  runFlag,
  setRunFlag,
  solveQuestInstance,
  stepQuestInstance,
} from '../public/js/quest-instance.js?v=f074548e';
import {
  BUILT_ROOMS,
  OFFER_OVERRIDES,
  QUEST_ROOMS,
  builtInstanceQuests,
  roomModulePath,
} from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';
import { loadContentCatalogsFromDir, getQuestCatalog } from '../public/js/content-catalogs.js?v=d3c2e85c';
import * as kit from '../public/js/quest-rooms/kit.js?v=8f2d4e25';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('quest instance runtime', () => {
  it('names scenes and recognises them', () => {
    assert.equal(questSceneTsid('rainbow_run'), 'QI_RAINBOW_RUN_MAIN');
    assert.equal(questSceneTsid('an_autumn_day', 'wonder'), 'QI_AN_AUTUMN_DAY_WONDER');
    assert.ok(isQuestSceneTsid('QI_X_MAIN'));
    assert.ok(!isQuestSceneTsid('GLI32G3NUTD100I'));
    assert.ok(QUEST_SCENE_PREFIX.length > 0);
  });

  it('runs the timer, expires, and extends', () => {
    const run = createQuestInstance({ questId: 'mental_block', roomId: 'mental_block', now: 1000, durationMs: 5 * 60_000, returnTo: { tsid: 'GA', x: 10.4, y: 20 } });
    assert.equal(run.status, 'active');
    assert.deepEqual(run.returnTo, { tsid: 'GA', x: 10, y: 20 });
    assert.equal(instanceRemainingMs(run, 61_000), 4 * 60_000);
    assert.equal(extendQuestInstance(run, 20_000), 20_000);
    assert.equal(stepQuestInstance(run, 300_999).expired, false);
    assert.equal(stepQuestInstance(run, 321_000).expired, true);
    assert.equal(run.status, 'expired');
    assert.equal(finishQuestInstance(run).outcome, 'expired');
  });

  it('treats durationMs 0 as no clock', () => {
    const run = createQuestInstance({ questId: 'q', roomId: 'r', durationMs: 0 });
    assert.equal(instanceRemainingMs(run), Infinity);
    assert.equal(stepQuestInstance(run, Date.now() + 1e9).expired, false);
    assert.equal(formatInstanceClock(Infinity), '–');
    assert.equal(formatInstanceClock(61_000), '1:01');
    assert.equal(formatInstanceClock(500), '0:01');
  });

  it('solves, keeps flags, changes stage, and leaves once', () => {
    const run = createQuestInstance({ questId: 'q', roomId: 'r', durationMs: 1000, now: 0 });
    assert.ok(setRunFlag(run, 'switch_1'));
    assert.ok(!setRunFlag(run, 'switch_1'));
    assert.ok(runFlag(run, 'switch_1'));
    assert.ok(changeInstanceStage(run, 'comfort'));
    assert.equal(run.stage, 'comfort');
    assert.ok(solveQuestInstance(run));
    // A solved run does not expire.
    assert.equal(stepQuestInstance(run, 10_000).expired, false);
    const out = finishQuestInstance(run);
    assert.equal(out.outcome, 'complete');
    assert.equal(finishQuestInstance(run).ok, false);
  });

  it('abandons an unsolved run', () => {
    const run = createQuestInstance({ questId: 'q', roomId: 'r' });
    assert.equal(finishQuestInstance(run).outcome, 'abandoned');
  });

  it('never saves a quest scene as the return point', () => {
    const run = createQuestInstance({ questId: 'q', roomId: 'r', returnTo: { tsid: 'QI_R_MAIN', x: 1, y: 2 } });
    assert.equal(run.returnTo, null);
  });

  it('normalizes saves and resumes reloads on the return street', () => {
    const save = normalizeInstanceSave({
      returnTo: { tsid: 'GLI32G3NUTD100I', x: 400, y: 900 },
      questId: 'high_jump',
      roomId: 'top_of_tree',
      retry: { mental_block: 5, bad: 'x' },
      memory: { le_miserable: { doneAt: 3 } },
    });
    assert.deepEqual(save.retry, { mental_block: 5 });
    assert.equal(save.memory.le_miserable.doneAt, 3);
    assert.deepEqual(reloadTarget(save, { tsid: 'QI_TOP_OF_TREE_MAIN' }), { tsid: 'GLI32G3NUTD100I', x: 400, y: 900 });
    assert.equal(reloadTarget(normalizeInstanceSave({}), { tsid: 'QI_X' }), null);
    assert.deepEqual(normalizeInstanceSave('junk').retry, {});
  });

  it('hit-tests bottom-centre boxes', () => {
    const box = { x: 100, y: 500, w: 200, h: 100 };
    assert.ok(inBottomBox(box, 100, 450));
    assert.ok(!inBottomBox(box, 250, 450));
    assert.ok(!inBottomBox(box, 100, 380));
  });
});

describe('quest room catalog', () => {
  before(() => loadContentCatalogsFromDir(join(root, 'public/assets/content')));

  it('maps the 32 once-excluded instance quests, Gwendolyn\'s Task, Smuggle the Smuggler and Firefly Whistle to rooms', () => {
    // + G682's two practice streets (ezcooking_1, soilappreciation_1).
    assert.equal(Object.keys(QUEST_ROOMS).length, 42);
    const catalog = getQuestCatalog();
    for (const id of Object.keys(QUEST_ROOMS)) assert.ok(catalog[id], id);
  });

  it('ships a module for every built room', () => {
    for (const roomId of BUILT_ROOMS) {
      const file = join(root, 'public/js/quest-rooms', roomModulePath(roomId));
      assert.ok(existsSync(file), file);
    }
  });

  it('marks built rooms solo in quests.json with familiar offer sources', () => {
    const catalog = getQuestCatalog();
    for (const id of builtInstanceQuests()) {
      const def = catalog[id];
      assert.equal(def.solo, true, id);
      assert.ok(!def.custom, id);
      assert.equal(def.instanceRoom, QUEST_ROOMS[id], id);
      if (OFFER_OVERRIDES[id]?.offerTriggers) assert.ok(def.offerTriggers.every((t) => t.override), id);
    }
  });
});

describe('quest room kit', () => {
  it('orders platform ends and reads surfaces', () => {
    const p = kit.plat(300, 500, 100, 400);
    assert.equal(p.x1, 100);
    assert.equal(p.y1, 400);
    assert.equal(kit.surfaceAt(p, 200), 450);
    assert.equal(kit.surfaceAt(p, 50), null);
  });

  it('hashes stably', () => {
    assert.equal(kit.hash01('a'), kit.hash01('a'));
    assert.ok(kit.hash01('a') >= 0 && kit.hash01('a') < 1);
  });
});

describe('Rainbow Run (numismatic_hustle)', () => {
  it('has the source 30-second, 30-coin rules and enough coins on reachable ledges', async () => {
    const mod = await import('../public/js/quest-rooms/rainbow-run.js?v=f7e6b88b');
    assert.equal(mod.RUN_MS, 30_000);
    assert.equal(mod.COINS_NEEDED, 30);
    const coins = mod.rainbowCoins();
    assert.ok(coins.length >= 40, `${coins.length} coins`);
    const plats = mod.rainbowPlatforms(kit);
    const floor = plats.find((p) => p.id === 'rr_floor');
    // Every cloud is one ordinary jump (110 px apex) above the floor or a ledge beside it.
    for (const p of plats.filter((q) => q !== floor)) {
      const below = plats.filter((q) => q !== p && q.y1 > p.y1 && q.x2 >= p.x1 - 160 && q.x1 <= p.x2 + 160);
      const gap = Math.min(...below.map((q) => q.y1 - p.y1));
      assert.ok(gap <= 105, `${p.id} gap ${gap}`);
    }
    // Each coin floats within reach above some ledge.
    for (const c of coins) {
      const under = plats.filter((q) => c.x >= q.x1 - 20 && c.x <= q.x2 + 20 && q.y1 >= c.y);
      assert.ok(under.some((q) => q.y1 - c.y <= 120), `coin ${c.id}`);
    }
  });
});

describe('The High Jumper (top_of_tree)', () => {
  it('asks "Are you stuck?" after the source two minutes, and has branches only Spinach can reach', async () => {
    const mod = await import('../public/js/quest-rooms/top-of-tree.js?v=fd372114');
    assert.equal(mod.EXIT_PROMPT_MS, 120_000);
    assert.equal(mod.room.exitPromptMs, 120_000);
    assert.equal(mod.room.durationMs, 0);
    assert.deepEqual(mod.NAG.map((n) => n.atMs), [30_000, 45_000]);
    const rows = [mod.GROUND, ...mod.treeBranches().map((b) => b.y), mod.CROWN_Y];
    // An ordinary jump peaks near 110 px; Spinach's measured in-room apex is 289 px.
    for (let i = 1; i < rows.length; i++) {
      const rise = rows[i - 1] - rows[i];
      assert.ok(rise > 110 && rise < 289, `step ${i} rises ${rise}`);
    }
    // Branches alternate sides of the trunk so each hop crosses it.
    const sides = mod.treeBranches().map((b) => b.side).join('');
    assert.equal(sides, 'RLRLRLRL');
    const spinach = mod.spinachSpots().reduce((n, s) => n + s.count, 0);
    assert.ok(spinach >= 3, `${spinach} spinach`);
  });
});

describe('Color Unblocking (color_unblocking)', () => {
  it('opens a path with the four solution switches and keeps the orange bridge', async () => {
    const mod = await import('../public/js/quest-rooms/color-unblocking.js?v=4fb4a184');
    const layout = mod.colorLayout();
    const on = mod.colorsAfter(layout.solution);
    for (const color of ['red', 'blue', 'green', 'purple']) assert.ok(!on.has(color), `${color} cleared`);
    assert.ok(on.has('orange'), 'the bridge stays');
    // Nothing standing on the floor path is left after the solution.
    const left = mod.solidColumns(layout, on).filter((c) => c.color !== 'orange');
    assert.deepEqual(left, []);
    // Green steps climb to the blue switch's ledge one rise at a time.
    const { CELL, JUMP_RISE } = mod.COLOR_ROOM_FACTS;
    assert.ok(CELL <= JUMP_RISE);
    assert.equal(layout.ledge.y, layout.switches.find((s) => s.id === 'blue').y);
  });
});

describe('Vision Quest (vision_quest)', () => {
  it('uses the archived Institute street and the six source objects', async () => {
    const mod = await import('../public/js/quest-rooms/vision-quest.js?v=ffdad5cf');
    assert.equal(mod.STREET, 'GNV1T7PCUM53T25');
    assert.deepEqual(Object.keys(mod.OBJECTS).sort(), ['lemburger', 'npc_crab', 'npc_piggy', 'pumpkin', 'rock_sparkly_1', 'trant_fruit']);
    assert.equal(mod.WRONG_THINGS.length, 7);
    assert.ok(existsSync(join(root, 'public/assets/streets', `${mod.STREET}.json`)));
  });

  it('#329 (G749): the first Talk to plays only the introduction; the question waits for a later talk', async () => {
    const mod = await import('../public/js/quest-rooms/vision-quest.js?v=ffdad5cf');
    const said = [];
    const ctx = {
      data: { object: 'pumpkin', rng: () => 0 },
      setData() {},
      converse: async (o) => {
        said.push(o);
        return 'finished';
      },
    };
    const target = { classId: 'npc_myopic_frog' };
    assert.equal(mod.room.runVerb(ctx, target, 'talk_to'), true);
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    assert.equal(said.length, 1, 'only the introduction');
    assert.ok(said[0].beats, 'the introduction beats');
    assert.equal(ctx.data.introDone, true);
    // npc_myopic_frog.js 186-190: talked, so the next talk asks for the hint.
    mod.room.runVerb(ctx, target, 'talk_to');
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    assert.match(said[1].text, /Can you give me a hint\?$/);
  });
});

describe("Mr. Block's playroom (kids_room)", () => {
  it('has the 24 source words, the doneSpelling tiers and letter gifts', async () => {
    const mod = await import('../public/js/quest-rooms/kids-room.js?v=f2a4ab14');
    assert.equal(mod.WORD_UP_WORDS.length, 24);
    assert.equal(mod.SPELL_MS, 180_000);
    // The 5*60 exit delay is the "Are you stuck?" prompt; Word Up's 3:00 is the room's only clock.
    assert.equal(mod.EXIT_PROMPT_MS, 300_000);
    assert.equal(mod.room.durationMs, 0);
    assert.equal(mod.room.exitPromptMs, 300_000);
    assert.equal(mod.room.clock({ data: { spelling: false } }), undefined);
    assert.ok(mod.room.clock({ data: { spelling: true, spellEndsAt: Date.now() + 60_000 } }) > 59_000);
    assert.deepEqual([2, 3, 9, 10, 19, 20].map((n) => mod.spellingTier(n).id),
      ['fail', 'done_spelling_1', 'done_spelling_1', 'done_spelling_3', 'done_spelling_3', 'done_spelling_5']);
    const spelled = [];
    assert.equal(mod.recordWord(spelled, ['T', 'E', 'A']), 'TEA');
    assert.equal(mod.recordWord(spelled, ['T', 'E', 'A']), null);
    assert.equal(mod.nextLetter('T'), 'A');
    const gifts = mod.giftable({ meat: 2, pick: 1, apple: 1 }, 'M', { meat: { label: 'Meat' }, apple: { label: 'Apple' } });
    assert.deepEqual(gifts.map((g) => g.id), ['meat']);
  });
});

describe('The Wrizzards and The Rube (rube_yard)', () => {
  it('hides ten Wrizzards where the camera and room card leave them visible', async () => {
    const mod = await import('../public/js/quest-rooms/rube-yard.js?v=7517aad6');
    assert.equal(mod.WRIZZARDS_NEEDED, 10);
    assert.equal(mod.HIDING_SPOTS.length, 10);
    assert.equal(new Set(mod.HIDING_SPOTS.map((s) => s.id)).size, 10);
    // The camera shows ~300 px above the floor and the room card covers its top
    // ~140, so each Wrizzard's clickable middle (38 px above rest) stays within
    // 160 px (the fence one sat at 180, on the card's edge, in a real-click run).
    const FLOOR = 620;
    for (const s of mod.HIDING_SPOTS) {
      const middle = s.wy + s.peek - 38;
      assert.ok(FLOOR - middle <= 160, `${s.id} middle is ${FLOOR - middle} px up`);
    }
  });

  it('registers the Play Cube for the pack catalog', async () => {
    const { ROOM_ITEMS } = await import('../public/js/quest-rooms/catalog.js?v=c1d5dc9c');
    assert.equal(ROOM_ITEMS.play_cube.label, 'Play Cube');
    assert.equal(ROOM_ITEMS.play_cube.stackMax, 1);
    assert.equal(ROOM_ITEMS.play_cube.sellable, false);
    assert.ok(existsSync(join(root, 'public/assets/sprites/icons/play_cube.webp')));
  });
});

describe('Le Misérable (le_miserable)', () => {
  const streetFile = join(root, 'public/assets/streets/GIFM4BD43383DKV.json');
  // Colour layers by their tint (yellow, orange, purple, teal): steps along the pad cycle.
  const STEP_BY_TINT = { 16777024: 1, 16750144: 2, 10436052: 3, 3394764: 4 };

  async function setup() {
    const mod = await import('../public/js/quest-rooms/le-miserable.js?v=2e9ddc19');
    const ev = await import('../public/js/location-events.js?v=dda5848f');
    const { readFileSync } = await import('node:fs');
    const street = JSON.parse(readFileSync(streetFile, 'utf8'));
    const rt = ev.createEventRuntime();
    const effects = [];
    const fire = (name) => effects.push(...ev.runLocationEvent(rt, street.events, name, { now: 0, target: true }));
    fire('instance_created');
    return { mod, street, rt, fire, effects };
  }

  /** Each panel's answer: the fixed square deco under each column, on a tinted colour layer. */
  function answers(street, mod) {
    const toggled = new Set(Object.values(street.events).flat().map((a) => a.deco).filter(Boolean));
    const squares = [];
    for (const layer of street.layers) {
      const step = STEP_BY_TINT[layer.filters?.tintColor];
      if (!step || layer.filters?.tintAmount !== 100) continue;
      for (const d of layer.decos || []) {
        if (d.sprite === 'bg_white_patch' && d.w === 30 && !toggled.has(d.id)) squares.push({ x: d.x + street.bounds.l, step });
      }
    }
    return mod.PANELS.map((panel) => panel.slots.map((x) => squares.find((s) => Math.abs(s.x - x) < 3)?.step));
  }

  it('keeps the source 5-minute exit prompt, rebuilt pads under every column and the crawl walls', async () => {
    const { mod, street } = await setup();
    assert.equal(mod.room.durationMs, 0);
    assert.equal(mod.room.exitPromptMs, 300_000);
    assert.equal(mod.room.streetEvents, true);
    const pads = street.layers.flatMap((l) => l.decos || []).filter((d) => d.sprite === 'circle_cutout_04_arbito1');
    for (const panel of mod.PANELS) for (const x of panel.slots) assert.ok(pads.some((p) => Math.abs(p.x - x) < 3 && p.y === -407), `pad at ${x}`);
    assert.deepEqual(mod.padEvents(2, 3), ['p2_black_3_on', 'p2_purple_3_on', 'p2_blue_3_on', 'p2_red_3_on', 'p2_yellow_3_on']);
    for (const id of mod.CRAWL_WALLS) {
      const wall = street.barriers.find((w) => w.id === id);
      assert.ok(wall, id);
      assert.ok(-109 - (wall.y + wall.h) >= 60, `${id} leaves a crawl gap`);
    }
  });

  it('#340 (G762): the crawl walls never open; only a half-size body fits under them, both ways', async () => {
    const { mod, street } = await setup();
    const model = await import('../public/js/street-model.js?v=4ded635c');
    const src = readFileSync(join(root, 'public/js/quest-rooms/le-miserable.js'), 'utf8');
    assert.doesNotMatch(src, /pc_perm/, 'the room never switches a wall');
    const walls = model.barriersScreen(street);
    for (const id of mod.CRAWL_WALLS) assert.ok(walls.some((w) => w.id === id), `${id} is solid`);
    // The crawl floor (-109) and each doorway's wall pair (bottoms at -178 / -176).
    const feet = model.worldToScreen(street, 0, -109).y;
    for (const pair of [['wall_1344905394650', 'wall_1344905394651'], ['wall_1345154495728', 'wall_1345154495662']]) {
      const xs = pair.map((id) => walls.find((w) => w.id === id).x);
      const left = Math.min(...xs) - 30;
      const right = Math.max(...xs) + 30;
      // #1090: at the lab's own pc_scale 0.866 (its normal size), against the head circle as the stepper does.
      const normal = street.physics.setting.pc_scale;
      for (const [from, to] of [[left, right], [right, left]]) {
        assert.notEqual(model.blockBarrierCrossing(walls, from, to, feet, model.avatarHeadReach(normal).reach), to, `${pair[0]}: full size is stopped`);
        assert.equal(model.blockBarrierCrossing(walls, from, to, feet, model.avatarHeadReach(0.5).reach), to, `${pair[0]}: half size passes`);
      }
    }
  });

  it('solves each panel with the squares shown under it, and only then turns on the machine', async () => {
    const { mod, street, rt, fire, effects } = await setup();
    const want = answers(street, mod);
    assert.deepEqual(want, [[3, 2, 1], [4, 3, 2, 3, 4], [1, 2, 3, 4, 3, 2, 1]]);
    const step = (n, k, times) => { for (let i = 0; i < times; i++) for (const e of mod.padEvents(n, k)) fire(e); };
    // Panel 2 one step short on column 2 stays unlit. (Column 3 would not do:
    // puzzle_2_verify tests the misspelled flag p2_red_, so it takes yellow too.)
    want[1].forEach((s, i) => step(2, i + 1, i === 1 ? s - 1 : s));
    assert.equal(rt.flags.has('p2_win_check'), false);
    // Reset, then the answer.
    for (const e of mod.resetEvents(2)) fire(e);
    want[1].forEach((s, i) => step(2, i + 1, s));
    assert.equal(rt.flags.has('p2_win_check'), true);
    want[2].forEach((s, i) => step(3, i + 1, s));
    assert.equal(effects.some((fx) => fx.type === 'quest_flag'), false, 'not before panel 1');
    want[0].forEach((s, i) => step(1, i + 1, s));
    assert.ok(['p1_win_check', 'p2_win_check', 'p3_win_check'].every((f) => rt.flags.has(f)));
    assert.ok(effects.some((fx) => fx.type === 'quest_flag' && fx.flag === 'turn_on_machine'));
  });
});

describe('G99: the retry prompt names whoever offered the quest', () => {
  it('questGiver: NPC and pack-item givers, the Magic Rock for familiar offers', async () => {
    const { questGiver, FAMILIAR_GATES, GIVER_LABELS } = await import('../public/js/quest-rooms/catalog.js?v=c1d5dc9c');
    const quests = JSON.parse(readFileSync(new URL('../public/assets/content/quests.json', import.meta.url), 'utf8'));
    const def = (id) => (Array.isArray(quests) ? quests : quests.quests || Object.values(quests)).find((q) => (q.classTsid || q.id) === id);
    assert.deepEqual(questGiver(def('join_club')), { npc: 'bag_butler', label: 'Butler' });
    // Without a Butler the no_butler gate passes and the Magic Rock offered it.
    assert.equal(FAMILIAR_GATES.join_club, 'no_butler');
    assert.equal(questGiver(def('join_club'), { familiar: true }).label, 'Magic Rock');
    assert.equal(questGiver(def('tower_quest')).label, 'Ghost of Gwendolyn');
    assert.equal(questGiver(def('tower_quest_part2')).label, 'Zzybzfrx');
    assert.equal(questGiver(def('tower_quest_part3')).label, 'Ghost of Gwendolyn');
    assert.equal(questGiver(def('help_juju_bandits')).label, 'Juju Bandit');
    assert.equal(questGiver(def('puzzle_level_color_blockage_rem')).label, 'Play Cube');
    assert.equal(questGiver(def('puzzle_level_color_blockage')).label, 'Magic Rock');
    assert.equal(questGiver(def('high_jump')).label, 'Magic Rock');
    assert.equal(GIVER_LABELS.npc_widget, 'Greeterbot Sentry G-42');
  });

  it('the prompt and the time-out note use the giver, not a fixed Magic Rock', () => {
    const src = readFileSync(new URL('../public/js/features/quest-instances-feature.js', import.meta.url), 'utf8');
    const retry = src.slice(src.indexOf('function maybeOfferRetry('), src.indexOf('function maybeOfferRetry(') + 1200);
    assert.match(retry, /kicker: giver\.label/);
    assert.doesNotMatch(retry, /kicker: 'Magic Rock'/);
    assert.match(src, /time ran out\. Ask the \$\{giverFor\(engine, questId\)\.label\} to try again\./);
  });
});

/*
 * G311: a failed startable instance quest waits in the quest log for "Try again", as in the
 * source (inc_quests.js failQuest 420-471, QuestElementUI.as setTryButton 224-231, main.js
 * doQuestBegin 6019-6031 -> restartQuest 291-309 -> quest.js onRestart 79-100); no giver prompt.
 */
/** A few ticks while the rooms' modules load (settleRetries asks a room's keep rule once it has loaded). */
async function settleRooms(feature, engine) {
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 15));
    feature.onTick(16, Date.now(), engine);
  }
}

describe('G311: a failed room quest is Try again in the quest log', () => {
  before(async () => {
    await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
  });

  const fakeEngine = (active, managed) => {
    const data = {};
    return {
      data,
      started: true,
      questState: { active, completed: [], offers: { managed } },
      setData: (k, v) => { data[k] = v; },
      param: () => '',
      save() {},
      busy: () => true, // nothing starts during the test
      updateHud() {},
    };
  };

  it('a run lost to a reload marks a startable quest failed, not a retry prompt', async () => {
    const { questInstancesFeature } = await import('../public/js/features/quest-instances-feature.js?v=a3ea60ac');
    const { ensureQuestOfferState } = await import('../public/js/quest-offers.js?v=183b8947');
    assert.equal(getQuestCatalog().mental_block?.needsStart, true);
    assert.notEqual(getQuestCatalog().help_juju_bandits?.needsStart, true, 'no onStarted in GSJS');
    questInstancesFeature.restore({ questId: 'mental_block', roomId: 'mental_block', memory: {}, retry: { help_juju_bandits: Date.now() - 60_000 } });
    assert.ok(questInstancesFeature._state().save.retry.mental_block, 'restore keeps the old retry stamp');
    const engine = fakeEngine({ mental_block: { progress: {} }, help_juju_bandits: { progress: {} } }, { mental_block: 1, help_juju_bandits: 1 });
    questInstancesFeature.onTick(16, Date.now(), engine);
    // The juju camp's own keep rule is asked once its module has loaded (no hint given here: removed).
    await settleRooms(questInstancesFeature, engine);
    const offers = ensureQuestOfferState(engine.questState);
    assert.ok(offers.failed.mental_block, 'the log shows Try again');
    assert.equal(questInstancesFeature._state().save.retry.mental_block, undefined);
    // G313: not startable from the log: the source removes it (failQuest 466-469, quests_remove), so the bandit offers it again.
    assert.equal(questInstancesFeature._state().save.retry.help_juju_bandits, undefined);
    assert.equal(offers.failed.help_juju_bandits, undefined);
    assert.equal(engine.questState.active.help_juju_bandits, undefined);
    assert.equal(offers.managed.help_juju_bandits, undefined);
  });

  // Carry That Weight: help_juju_bandits.js onExitLocation 383-394 fails the quest only while
  // !current_hint; a reload in the camp after Grandma's first hint keeps it, as leaving does
  // (juju-camp.js onLeave, keepsQuestOnReload), so the trowel digs and the hint reads.
  it('a reload in the juju camp after the first hint keeps the quest, as leaving would', async () => {
    const { questInstancesFeature } = await import('../public/js/features/quest-instances-feature.js?v=a3ea60ac');
    const { ensureQuestOfferState } = await import('../public/js/quest-offers.js?v=183b8947');
    const { HUNT_KEY } = await import('../public/js/quest-rooms/juju-camp.js?v=6e72433a');
    questInstancesFeature.restore({
      questId: 'help_juju_bandits',
      roomId: 'juju_camp',
      returnTo: { tsid: 'GIFNNHRBJG52QS0', x: 100, y: 600 },
      memory: { [HUNT_KEY]: { hub: 'choru', location: 'chester_way', used: ['choru'], hint: 1, color: 'red' } },
      retry: {},
    });
    const engine = fakeEngine({ help_juju_bandits: { progress: { solve_clue: 0 } } }, { help_juju_bandits: 1 });
    questInstancesFeature.onTick(16, Date.now(), engine);
    await settleRooms(questInstancesFeature, engine);
    const offers = ensureQuestOfferState(engine.questState);
    assert.ok(engine.questState.active.help_juju_bandits, 'the quest stays in the log');
    assert.ok(offers.managed.help_juju_bandits);
    assert.equal(offers.failed.help_juju_bandits, undefined);
    const st = questInstancesFeature._state().save;
    assert.equal(st.retry.help_juju_bandits, undefined, 'no Try again prompt');
    assert.ok(st.memory.help_juju_bandits.started, 'held as started, so the camp is not entered again on its own');
    assert.equal(st.memory.help_juju_bandits.failedAt, undefined);
  });

  it('a reload in the juju camp before the first hint still takes it out (G313)', async () => {
    const { questInstancesFeature } = await import('../public/js/features/quest-instances-feature.js?v=a3ea60ac');
    questInstancesFeature.restore({ questId: 'help_juju_bandits', roomId: 'juju_camp', returnTo: { tsid: 'GIFNNHRBJG52QS0', x: 100, y: 600 }, memory: {}, retry: {} });
    const engine = fakeEngine({ help_juju_bandits: { progress: {} } }, { help_juju_bandits: 1 });
    questInstancesFeature.onTick(16, Date.now(), engine);
    await settleRooms(questInstancesFeature, engine);
    assert.equal(engine.questState.active.help_juju_bandits, undefined);
  });

  it('a failed quest is not re-entered until Try again clears the mark; leaving says where to look', () => {
    const src = readFileSync(join(root, 'public/js/features/quest-instances-feature.js'), 'utf8');
    const waiting = src.slice(src.indexOf('function questsWaitingToStart('), src.indexOf('function maybeStartAccepted('));
    assert.match(waiting, /offers\.failed\?\.\[id\]\) continue;/);
    assert.match(src, /Choose Try again in your quest log to start it over\./);
    const offersSrc = readFileSync(join(root, 'public/js/quest-offers.js'), 'utf8');
    const restart = offersSrc.slice(offersSrc.indexOf('export function restartTimedQuest('), offersSrc.indexOf('export function questTimerStatus('));
    assert.match(restart, /delete offers\.failed\[classTsid\];/);
    const client = readFileSync(join(root, '../glitch-client/com/tinyspeck/engine/view/ui/quest/QuestElementUI.as'), 'utf8');
    assert.match(client, /try_bt\.label = current_quest\.failed \? 'Try again' : 'Try it';/);
  });
});

/*
 * G313: a failed room quest with no onStarted leaves the log (inc_quests.js failQuest 457-469,
 * quests_remove 544-575) and its giver offers it again; three with no way back to their giver
 * keep the remake's prompt; the map's "Unfinished quest places" card had no source.
 */
describe('G313: failed room quests the source removes', () => {
  before(async () => {
    await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
  });

  const fakeEngine = (active, managed, extra = {}) => {
    const data = {};
    return {
      data,
      started: true,
      questState: { active, completed: [], offers: { managed, ...extra } },
      setData: (k, v) => { data[k] = v; },
      param: () => '',
      save() {},
      busy: () => true,
      updateHud() {},
    };
  };

  it('the eight are the room quests with no onStarted', () => {
    const none = Object.keys(QUEST_ROOMS).filter((id) => getQuestCatalog()[id] && !getQuestCatalog()[id].needsStart).sort();
    assert.deepEqual(none, [
      'help_juju_bandits', 'le_miserable_part_2', 'smuggle_the_smuggler_part2', 'smuggle_the_smuggler_part3',
      'tower_quest', 'tower_quest_part2', 'tower_quest_part3', 'tower_quest_part3repeat',
    ]);
  });

  it('a reload removes a source-removed quest and its offers, and moves the three into the quiet Quest Log Try again (#1670)', async () => {
    const { questInstancesFeature } = await import('../public/js/features/quest-instances-feature.js?v=a3ea60ac');
    const { questStatus } = await import('../public/js/quest-offers.js?v=183b8947');
    const t = Date.now() - 60_000;
    questInstancesFeature.restore({ memory: {}, retry: { tower_quest: t, le_miserable_part_2: t, smuggle_the_smuggler_part2: t } });
    const active = { tower_quest: { progress: {} }, le_miserable_part_2: { progress: {} }, smuggle_the_smuggler_part2: { progress: {} } };
    const engine = fakeEngine(active, { tower_quest: 1, le_miserable_part_2: 1, smuggle_the_smuggler_part2: 1 }, { offered: { tower_quest: 5 }, declined: {}, failed: {}, repeats: {}, timers: {}, distinct: {}, queue: ['tower_quest'] });
    questInstancesFeature.onTick(16, Date.now(), engine);
    await settleRooms(questInstancesFeature, engine);
    const retry = questInstancesFeature._state().save.retry;
    assert.equal(retry.tower_quest, undefined);
    assert.equal(questStatus(engine.questState, 'tower_quest'), 'none', 'Gwendolyn can offer it again');
    assert.deepEqual(engine.questState.offers.queue, []);
    // #1670: RETRY_PROMPT_QUESTS migrate out of save.retry into offers.failed (quiet Quest Log Try again, no nagging modal).
    assert.equal(retry.le_miserable_part_2, undefined, 'migrated from nagging retry prompt to quiet Quest Log Try again');
    assert.equal(retry.smuggle_the_smuggler_part2, undefined, 'migrated from nagging retry prompt to quiet Quest Log Try again');
    assert.equal(questStatus(engine.questState, 'le_miserable_part_2'), 'failed', 'MaintenanceBot M-64 is only inside the finished le_miserable: waits quietly in Quest Log for Try again');
    assert.equal(questStatus(engine.questState, 'smuggle_the_smuggler_part2'), 'failed', 'the source never fails it: waits quietly in Quest Log for Try again');
    assert.ok(engine.questState.active.le_miserable_part_2);
    assert.ok(engine.questState.active.smuggle_the_smuggler_part2);
  });

  it('leaving early says the quest is gone; le_miserable_part_2 fails le_miserable too', () => {
    const src = readFileSync(join(root, 'public/js/features/quest-instances-feature.js'), 'utf8');
    assert.match(src, /so the quest is gone from your log\./);
    const fail = src.slice(src.indexOf('function failQuest('), src.indexOf('/** custom_code prerequisites'));
    assert.match(fail, /questId === 'le_miserable_part_2'\) failQuest\(engine, 'le_miserable'\)/);
    const gsjs = readFileSync(join(root, '../glitch-GameServerJS/quests/le_miserable_part_2.js'), 'utf8');
    assert.match(gsjs, /pc\.failQuest\('le_miserable'\);\s*pc\.quests_fail_and_remove\(this\.class_tsid\);/);
    const inc = readFileSync(join(root, '../glitch-GameServerJS/players/inc_quests.js'), 'utf8');
    assert.match(inc, /else if \(!qi\.onStarted\)\{\s*this\.quests_remove\(quest_class\);/);
  });

  it('has no map card', async () => {
    const { questInstancesFeature } = await import('../public/js/features/quest-instances-feature.js?v=a3ea60ac');
    assert.equal(questInstancesFeature.mapCards, undefined);
    const src = readFileSync(join(root, 'public/js/features/quest-instances-feature.js'), 'utf8');
    assert.doesNotMatch(src, /Unfinished quest places/);
  });
});

describe('leaving a quest place names where you arrive', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../public/js/features/quest-instances-feature.js'), 'utf8');
  const leave = src.slice(src.indexOf('async function leaveInstance('), src.indexOf('/* HUD + QA data'));
  it('a street gets its own loading card and home gets a named card, never an unnamed one', () => {
    assert.doesNotMatch(leave, /withTransition\(engine, '',/, 'an empty label shows "An Unknown Area"');
    assert.match(leave, /else await go\(true\);/, 'back to a street: the street transition (its name, hub and picture)');
    assert.match(leave, /'Your House' : 'Your Home Street'/, 'back home: the home place by name');
  });
});

describe('#107: a choice dialog can be dismissed', () => {
  const src = readFileSync(join(root, 'public/js/features/quest-instances-feature.js'), 'utf8');

  it('Escape and a click outside make the cancel choice (ChoicesDialog.as _escKeyHandler: cancel_value first)', async () => {
    const { cancelChoice } = await import('../public/js/features/quest-instances-feature.js?v=a3ea60ac');
    const memories = [{ label: 'Four Letter Words', value: 'letter_block_2' }, { label: 'Hog Haul', value: 'hogtie_piggies' }, { label: 'Never mind', value: '', cancel: true }];
    assert.equal(cancelChoice(memories), '');
    assert.equal(cancelChoice([{ label: 'Stay', value: 'stay', cancel: true }, { label: 'Leave', value: 'leave' }]), 'stay');
    assert.equal(cancelChoice([{ label: 'OK', value: 'ok' }]), undefined, 'a dialog without a cancel choice keeps waiting');
    assert.equal(cancelChoice(null, 'no'), 'no');
    assert.match(src, /if \(event\.key === 'Escape' && dialog\.escape\) \{/);
    assert.match(src, /dialog\.escape = cancel !== undefined \? \(\) => finish\(cancel\) : look === 'conversation' \? \(\) => finish\(null\) : null;/);
    // Only the shade or the backdrop: a choice's button may already be gone from the card.
    assert.match(src, /if \(event\.target !== modal && !event\.target\?\.classList\?\.contains\('quest-dialogue-shade'\)\) return;\n    dialog\.resolve\?\.\(dialog\.cancel\);/);
  });

  it('the Play Cube and Conch memory list, the offers and the leave prompts all carry their cancel choice', () => {
    assert.match(src, /\{ label: 'Never mind', value: '', cancel: true \}\],\n      \}\)\n    : Promise\.resolve\(card\.classTsid\);/);
    assert.match(src, /\{ label: 'Stay', value: 'stay', cancel: true \}/);
    assert.match(src, /\{ label: 'Not right now', value: 'later', cancel: true \}/);
    assert.match(src, /\{ label: def\.declineLabel \|\| 'Not right now', value: 'no', cancel: true \}/);
    assert.match(readFileSync(join(root, 'public/js/quest-rooms/kids-room.js'), 'utf8'), /\{ label: 'Never mind', value: '', cancel: true \}/);
    assert.match(readFileSync(join(root, 'public/js/quest-rooms/operation-grow.js'), 'utf8'), /\{ label: 'Stay', value: 'stay', cancel: true \}/);
  });

  it('a long list scrolls on its own and "Never mind" stays pinned under it', () => {
    assert.match(src, /const pinned = last && cancel !== undefined && opts\.length > 2 && opts\.at\(-1\)\?\.value === cancel;/);
    const css = readFileSync(join(root, 'public/style.css'), 'utf8');
    assert.match(css, /\.quest-dialogue-card\.qi-pinned \{\n  display: flex;\n  flex-direction: column;\n  overflow: hidden;\n\}/);
    assert.match(css, /\.qi-choice-list \{[^}]*overflow-y: auto;/);
  });
});

describe('ticket 193: the Vision Quest room leaves typing alone', () => {
  it('its C key skips input fields, as the game Camera Mode does', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../public/js/quest-rooms/vision-quest.js'), 'utf8');
    const attach = src.slice(src.indexOf('function attachKeys('), src.indexOf("if (k === 'c' || k === 'C')"));
    assert.match(attach, /e\.target\?\.closest\?\.\('input, textarea, select, \[contenteditable="true"\]/);
  });
});

/*
 * G1120 (R45): room memory (ctx.memory, room:<room>:<key>) must read back after a reload. The
 * normalizer used to strip the colons, so the Juju hunt (the hint's clue, the trowel's dig) and
 * the Clubhouse and An Autumn Day once-only Qurazy marks were lost.
 */
describe('G1120: quest room memory survives a reload', () => {
  // Every room that writes ctx.memory, with the keys it writes (a new room fails the scan below).
  const ROOM_KEYS = {
    juju_camp: ['hunt'],
    an_autumn_day: ['qurazy'],
    clubhouse: ['qurazy:join_club', 'qurazy:join_club_reminisce'],
    // #1607 and the release red-team (2026-12-19): what a run took stays taken on Try again.
    ez_cookin: ['taken'],
    soil_appreciation: ['taken', 'street'],
    gwendolyn: ['drink'],
  };

  it('every room that calls ctx.memory is listed here', () => {
    const users = BUILT_ROOMS.filter((id) => /\.memory\(/.test(readFileSync(join(root, 'public/js/quest-rooms', roomModulePath(id)), 'utf8')));
    assert.deepEqual(users.sort(), Object.keys(ROOM_KEYS).sort(), 'a room writes room memory: list its keys in this test');
  });

  it('writes through the feature, saves, reloads and reads the same row', async () => {
    const { questInstancesFeature: f } = await import('../public/js/features/quest-instances-feature.js?v=a3ea60ac');
    f.restore({});
    for (const [room, keys] of Object.entries(ROOM_KEYS)) {
      for (const key of keys) f._roomMemory(room, key).mark = `${room}/${key}`;
    }
    f.restore(JSON.parse(JSON.stringify(f.save())));
    for (const [room, keys] of Object.entries(ROOM_KEYS)) {
      for (const key of keys) assert.equal(f._roomMemory(room, key).mark, `${room}/${key}`, `${room} ${key}`);
    }
    const { HUNT_KEY } = await import('../public/js/quest-rooms/juju-camp.js?v=6e72433a');
    assert.equal(HUNT_KEY, 'room:juju_camp:hunt');
    assert.equal(f._state().save.memory[HUNT_KEY].mark, 'juju_camp/hunt', 'the world hooks read the room row');
  });

  it('brings back rows a stripped save already lost, keeping anything written since', () => {
    const save = normalizeInstanceSave({
      memory: {
        roomjuju_camphunt: { street: 'GLI_A', clue: 'dust_path' },
        'room:juju_camp:hunt': { dug: true },
        rooman_autumn_dayqurazy: { calm: 1 },
        roomclubhousequrazyjoin_club: { q1: 2 },
        help_juju_bandits: { completions: 1 },
        'bad key!': { x: 1 },
      },
    });
    assert.deepEqual(save.memory['room:juju_camp:hunt'], { street: 'GLI_A', clue: 'dust_path', dug: true });
    assert.deepEqual(save.memory['room:an_autumn_day:qurazy'], { calm: 1 });
    assert.deepEqual(save.memory['room:clubhouse:qurazy:join_club'], { q1: 2 });
    assert.deepEqual(save.memory.help_juju_bandits, { completions: 1 });
    assert.deepEqual(save.memory.badkey, { x: 1 });
    assert.equal(save.memory.roomjuju_camphunt, undefined);
  });
});

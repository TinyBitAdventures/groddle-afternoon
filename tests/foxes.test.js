/** Fox Brushing Preserves: rules (js/foxes.js) and the feature's browser-free helpers. */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

import {
  FOX_BRUSHING_PACKAGE,
  FOX_ITEM_DEFS,
  FOX_LICENSE,
  FOX_RANGER_BUBBLE_MS,
  FOX_RANGER_STORE,
  FOX_RANGER_TEXT,
  FOX_TEXT,
  FOX_TIMING,
  baitDropPlan,
  baitIgniteGate,
  brushFox,
  canSpawnFox,
  createFox,
  ensureFoxItems,
  foxArrival,
  foxDestination,
  foxFiberRange,
  foxRangerStoreProfile,
  normalizeFoxSlice,
  noteFoxHub,
  preserveLayout,
  rangerGateReason,
  rangerGreeting,
  splitConversation,
  stepFox,
} from '../public/js/foxes.js?v=d6ae8716';
import { createToolConditionState, getToolCondition } from '../public/js/tools.js?v=db30273a';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';
import { getAchievementCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=14830a4a';
import {
  isPreserveRow,
  preserveEcologyEntry,
} from '../public/js/features/foxes-feature.js?v=ff207b0f';
import { wildlifeFor } from '../public/js/wildlife.js?v=d0f63c78';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { foxesFeature } from '../public/js/features/foxes-feature.js?v=ff207b0f';
import { bubbleMs, readMs } from '../public/js/read-time.js?v=3151fb1a';

const ecology = JSON.parse(readFileSync(new URL('../public/assets/content/street-ecology.json', import.meta.url)));

const seq = (...values) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
};

function brushCtx(over = {}) {
  return {
    pc: { energy: 80, mood: 50, xp: 0, imagination: 0 },
    inv: { fox_brush: 1 },
    toolState: createToolConditionState(),
    learned: [],
    licensed: true,
    nowMs: 100000,
    lastBrushMs: null,
    fox: createFox({ x: 500, y: 300 }),
    hubId: '121',
    baitsRemaining: 2,
    rng: () => 0,
    ...over,
  };
}

describe('fox source numbers', () => {
  it('keeps the fox_brushing skill package exact', () => {
    assert.deepEqual(
      { ...FOX_BRUSHING_PACKAGE.no_skill },
      { rank: -1, successRate: 100, energyCost: 5, toolWear: 2, xpBonus: 2 }
    );
    assert.deepEqual(
      { ...FOX_BRUSHING_PACKAGE.foxbrushing_1 },
      { rank: 0, successRate: 100, energyCost: 5, toolWear: 1, xpBonus: 4 }
    );
  });

  it('yields 16-24 Fiber, 26-36 with Fox Brushing', () => {
    assert.deepEqual(foxFiberRange([]), [16, 24]);
    assert.deepEqual(foxFiberRange(['foxbrushing_1']), [26, 36]);
  });

  it('sells store 22 at catalog prices and the license at 500 with a brush and five bait', () => {
    assert.equal(FOX_RANGER_STORE.storeId, 22);
    assert.deepEqual(FOX_RANGER_STORE.items.map((r) => [r.classTsid, r.cost]), [['fox_brush', 200], ['fox_bait', 30]]);
    assert.deepEqual({ ...FOX_LICENSE }, { cost: 500, brush: 1, bait: 5 });
    const profile = foxRangerStoreProfile();
    assert.deepEqual(profile.offers.map((o) => [o.classTsid, o.buyPrice]), [['fox_brush', 200], ['fox_bait', 30]]);
  });

  it('registers the Fox Brush as a 100-point tool and Fiber as a 999 stack', () => {
    ensureFoxItems();
    assert.equal(ITEM_CATALOG.fox_brush.isTool, true);
    assert.equal(ITEM_CATALOG.fox_bait.stackMax, 100);
    assert.equal(ITEM_CATALOG.fiber.stackMax, 999);
    assert.equal(FOX_ITEM_DEFS.fox_brush.baseCost, 200);
    const cond = getToolCondition(createToolConditionState(), 'fox_brush');
    assert.equal(cond.capacity, 100);
    assert.equal(cond.tracked, true);
  });

  it('uses the server timers', () => {
    assert.equal(FOX_TIMING.runSpeed, 500);
    assert.equal(FOX_TIMING.markerPauseMs, 1000);
    assert.equal(FOX_TIMING.eatResumeMs, 2500);
    assert.equal(FOX_TIMING.spawnDelayMs, 4000);
    assert.equal(FOX_TIMING.baitDropDelayMs, 2000);
    assert.equal(FOX_TIMING.baitExpireMs, 300000);
    assert.equal(FOX_TIMING.maxBrushes, 21);
  });

  it('carries every fox badge in the achievement catalog', async () => {
    await loadContentCatalogsFromDir(new URL('../public/assets/content', import.meta.url).pathname);
    const cat = getAchievementCatalog();
    for (const id of ['fox_brushing_license', 'fleet_foxer', 'happy_foxbrusher', 'delirious_foxbrusher', 'maniacal_foxbrusher', 'cunning_like_a_foxbrusher', 'fox_tourist', 'fox_flurrier']) {
      assert.ok(cat[id], id);
    }
    assert.equal(cat.happy_foxbrusher.conditions[0].num, 1009);
    assert.equal(cat.cunning_like_a_foxbrusher.conditions[0].name, 'brushed_while_moving');
  });
});

describe('brushing a fox', () => {
  it('spends 5 energy and 2 wear, grants 2 iMG and the rolled Fiber, and emits the badge counters', () => {
    const ctx = brushCtx({ rng: seq(0.5, 0) });
    const r = brushFox(ctx);
    assert.equal(r.ok, true);
    assert.equal(r.fibers, 20); // floor(0.5 * 9) + 16
    assert.equal(ctx.pc.energy, 75);
    assert.equal(ctx.pc.xp, 2);
    assert.equal(ctx.inv.fiber, 20);
    assert.equal(getToolCondition(ctx.toolState, 'fox_brush').remaining, 98);
    assert.deepEqual(r.counters, [
      { counter: 'fox:fibers_brushed', amount: 20 },
      { counter: 'fox_hubs:brushed_in_121', amount: 1 },
      { counter: 'fox:brushed_while_moving', amount: 1 },
    ]);
    assert.ok(FOX_TEXT.brushed.includes(r.response));
  });

  it('wears 1 and grants 4 iMG with Fox Brushing', () => {
    const ctx = brushCtx({ learned: ['foxbrushing_1'], rng: () => 0.999 });
    const r = brushFox(ctx);
    assert.equal(r.fibers, 36);
    assert.equal(ctx.pc.xp, 4);
    assert.equal(getToolCondition(ctx.toolState, 'fox_brush').remaining, 99);
  });

  it('refuses without a license, too fast, worn out, or tired, spending nothing', () => {
    let ctx = brushCtx({ licensed: false });
    assert.equal(brushFox(ctx).msg, FOX_TEXT.noLicense);
    ctx = brushCtx({ lastBrushMs: 99000 });
    assert.equal(brushFox(ctx).msg, FOX_TEXT.tooFast);
    ctx = brushCtx();
    ctx.toolState.condition.fox_brush = { remaining: 0, broken: true, uses: 100, repairs: 0 };
    assert.equal(brushFox(ctx).msg, FOX_TEXT.brushWorn, 'a broken brush (#972: a worn one takes its last brush)');
    ctx = brushCtx({ pc: { energy: 5, mood: 0, xp: 0 } });
    assert.equal(brushFox(ctx).msg, FOX_TEXT.tooTired);
    assert.equal(ctx.pc.energy, 5);
    assert.equal(ctx.inv.fiber, undefined);
    assert.equal(brushFox(brushCtx({ inv: {} })).reason, 'no_brush');
  });

  it('awards Fleet Foxer for three brushes of one fox inside ten seconds', () => {
    const fox = createFox();
    const toolState = createToolConditionState();
    const pc = { energy: 100, xp: 0 };
    const inv = { fox_brush: 1 };
    const at = (s) => brushFox({ ...brushCtx(), pc, inv, toolState, fox, nowMs: s * 1000 });
    assert.equal(at(100).fleet, false);
    assert.equal(at(103).fleet, false);
    assert.equal(at(109).fleet, true);
    assert.deepEqual(fox.brushTimes, []);
    const slow = createFox();
    const brush = (s) => brushFox({ ...brushCtx(), pc, inv, toolState, fox: slow, nowMs: s * 1000 });
    brush(200);
    brush(205);
    assert.equal(brush(211).fleet, false);
  });

  it('sends the fox away after 21 brushes or when no bait remains', () => {
    const fox = createFox();
    fox.brushCount = 20;
    const r = brushFox(brushCtx({ fox }));
    assert.equal(r.leave, true);
    assert.equal(fox.leaving, true);
    assert.equal(brushFox(brushCtx({ baitsRemaining: 0 })).leave, true);
  });

  it('only counts a moving fox for Cunning like a Foxbrusher', () => {
    const fox = createFox();
    fox.state = 'pause';
    const r = brushFox(brushCtx({ fox }));
    assert.equal(r.counters.some((c) => c.counter === 'fox:brushed_while_moving'), false);
  });
});

describe('fox movement', () => {
  const world = (over = {}) => ({
    geo: { l: 0, r: 6000 },
    baits: [{ id: 'b1', x: 3000 }],
    markers: [1200, 2200, 4200],
    rangerX: 400,
    spawnerX: 660,
    ...over,
  });

  it('heads for the nearest stop marker before the bait, never past the Ranger', () => {
    const fox = createFox({ x: 660, dir: 'right' });
    assert.deepEqual(foxDestination(fox, world()), { destX: 1200, kind: 'marker' });
    const left = createFox({ x: 1000, dir: 'left' });
    assert.deepEqual(foxDestination(left, world({ markers: [] })), { destX: 400, kind: 'ranger' });
    const toBait = createFox({ x: 2300, dir: 'right' });
    assert.deepEqual(foxDestination(toBait, world()), { destX: 3000, kind: 'bait', baitId: 'b1' });
  });

  it('leaves when no bait remains and exits at the Ranger (ours; the source ran 500 px past the spawner)', () => {
    const fox = createFox({ x: 2000, dir: 'right' });
    assert.equal(foxDestination(fox, world({ baits: [] })).kind, 'leave');
    fox.leaving = true;
    assert.deepEqual(foxDestination(fox, world()), { destX: 400, kind: 'exit' });
  });

  it('eats bait on arrival, pauses at markers, and turns at edges', () => {
    const at = (x) => createFox({ x });
    assert.deepEqual(foxArrival(at(3050), world()), { action: 'eat', baitId: 'b1', more: false });
    assert.deepEqual(foxArrival(at(2150), world()), { action: 'pause' });
    assert.deepEqual(foxArrival(at(5900), world()), { action: 'turn' });
  });

  it('runs at 500 px/s, pauses one second at a marker, then moves on', () => {
    const fox = createFox({ x: 660, y: 300, dir: 'right' });
    fox.state = 'idle';
    stepFox(fox, 16, world(), () => 0.9);
    assert.equal(fox.destX, 1200);
    stepFox(fox, 1000, world(), () => 0.9);
    assert.equal(fox.x, 1160);
    stepFox(fox, 100, world(), () => 0.9);
    assert.equal(fox.x, 1200);
    assert.equal(fox.state, 'pause');
    stepFox(fox, 999, world(), () => 0.9);
    assert.equal(fox.state, 'pause');
    stepFox(fox, 2, world(), () => 0.9);
    assert.equal(fox.state, 'run');
    assert.equal(fox.destX, 2200);
  });

  it('eats the last bait, then leaves and despawns at the Ranger', () => {
    const fox = createFox({ x: 2900, y: 0, dir: 'right' });
    fox.state = 'idle';
    const w = world({ markers: [] });
    stepFox(fox, 16, w);
    const events = stepFox(fox, 400, w);
    assert.deepEqual(events.map((e) => e.type), ['eat', 'leave']);
    w.baits = [];
    for (let i = 0; i < 200 && !fox.gone; i += 1) stepFox(fox, 100, w);
    assert.equal(fox.gone, true);
    assert.equal(fox.x, 400);
  });

  it('turns around over a gap in the floor', () => {
    const fox = createFox({ x: 1000, y: 300, dir: 'right' });
    fox.state = 'idle';
    const w = world({ markers: [], surfaceY: (x) => (x > 1100 ? null : 300) });
    stepFox(fox, 16, w);
    for (let i = 0; i < 20; i += 1) stepFox(fox, 50, w);
    assert.ok(fox.x <= 1100);
    assert.equal(fox.dir, 'left');
  });
});

describe('fox bait and spawning', () => {
  it('spawns one fox per three players (one for a solo player)', () => {
    assert.equal(canSpawnFox(0, 1), true);
    assert.equal(canSpawnFox(1, 1), false);
    assert.equal(canSpawnFox(2, 9), true);
    assert.equal(canSpawnFox(3, 9), false);
  });

  it('only ignites 600 px past the Ranger and with at most four baits nearby', () => {
    const base = { inPreserve: true, rangerX: 400, facing: 'left', placedBaitXs: [] };
    assert.equal(baitIgniteGate({ ...base, playerX: 999 }).reason, FOX_TEXT.igniteTooClose);
    assert.equal(baitIgniteGate({ ...base, playerX: 1000 }).ok, true);
    assert.equal(baitIgniteGate({ ...base, facing: 'right', rangerX: 5000, playerX: 4401 }).ok, false);
    assert.equal(baitIgniteGate({ ...base, playerX: 1200, placedBaitXs: [1000, 1100, 1200, 1300, 1400] }).reason, FOX_TEXT.igniteCrowded);
    assert.equal(baitIgniteGate({ ...base, playerX: 1200, placedBaitXs: [1000, 1100, 1200, 1300] }).ok, true);
    assert.equal(baitIgniteGate({ inPreserve: false, playerX: 0 }).reason, FOX_TEXT.igniteNotPreserve);
  });

  it('drops three baits 300 px apart starting up to 400 px behind the player', () => {
    const plan = baitDropPlan(2000, () => 0.9999);
    assert.deepEqual(plan.map((b) => b.x), [1601, 1901, 2201]);
    const near = baitDropPlan(2000, () => 0);
    assert.equal(near[0].x, 2000);
    for (const row of plan) assert.ok([1, 2, 3].includes(row.variant));
  });
});

describe('Fox Ranger', () => {
  it('walks the original greeting ladder', () => {
    const base = { conversated: false, visited: false, intro: false, licensed: false, greeted: false, hasBrush: false, hasBait: false };
    assert.equal(rangerGreeting(base).key, 'firstVisit');
    assert.equal(rangerGreeting({ ...base, visited: true }).key, 'returnNoIntro');
    assert.equal(rangerGreeting({ ...base, visited: true, intro: true }).yes, 'buy-license');
    const lic = { ...base, visited: true, intro: true, licensed: true };
    assert.equal(rangerGreeting(lic).key, 'noBrush');
    assert.equal(rangerGreeting({ ...lic, hasBrush: true }).key, 'noBait');
    assert.equal(rangerGreeting({ ...lic, hasBrush: true, hasBait: true }).key, 'greetings');
    assert.equal(rangerGreeting({ ...lic, hasBrush: true, hasBait: true, greeted: true }).kind, 'none');
  });

  it('turns back the unlicensed and the brushless', () => {
    assert.equal(rangerGateReason({ licensed: false, hasBrush: true }), FOX_RANGER_TEXT.gateNoLicense);
    assert.equal(rangerGateReason({ licensed: true, hasBrush: false }), FOX_RANGER_TEXT.gateNoBrush);
    assert.equal(rangerGateReason({ licensed: true, hasBrush: true }), '');
  });

  it('splits the source conversations into stepped beats', () => {
    const beats = splitConversation(FOX_RANGER_TEXT.intro, 'Yes, I am!');
    assert.equal(beats.length, 4);
    assert.deepEqual(beats.map((b) => b.response), ['Uh huh', 'Of course', 'Sounds easy', 'Yes, I am!']);
    assert.match(beats[1].text, /regulation Fox Brushes/);
    assert.doesNotMatch(beats[1].text, /</);
    assert.equal(splitConversation(FOX_RANGER_TEXT.enter, 'Yay!').length, 5);
    assert.equal(splitConversation(FOX_RANGER_TEXT.tips).length, 4);
  });
});

describe('preserve population', () => {
  it('counts the archived wildlife exactly: 51 rangers, 278 stop markers, 93 Heli Kitties', () => {
    let rangers = 0;
    let markers = 0;
    let kitties = 0;
    for (const row of Object.values(ecology.wildlife)) {
      rangers += row.npc_fox_ranger || 0;
      markers += row.fox_stop_marker || 0;
      kitties += row.npc_kitty_chicken || 0;
    }
    assert.deepEqual([rangers, markers, kitties], [51, 278, 93]);
  });

  it('finds Gyerean Park by either alias and strips its fox spawner from roaming animals', () => {
    const row = wildlifeFor(ecology, 'GA53N05IG9S2BLR');
    assert.deepEqual(row, wildlifeFor(ecology, 'LA53N05IG9S2BLR'));
    assert.equal(isPreserveRow(row), true);
    assert.equal(row.fox_stop_marker, 6);
    const entry = ecology.streets.GA53N05IG9S2BLR;
    assert.equal(entry.spawners, 1);
    assert.equal(preserveEcologyEntry(entry, row).spawners, undefined);
    assert.equal(preserveEcologyEntry(entry, { npc_kitty_chicken: 3 }), null);
  });

  it('spans the ten regions Fox Tourist asks for', () => {
    const index = JSON.parse(readFileSync(new URL('../public/assets/streets/index.json', import.meta.url)));
    const hubs = new Set();
    for (const [tsid, row] of Object.entries(ecology.wildlife)) {
      if (row.npc_fox_ranger) hubs.add(index.streets[tsid]?.hubId);
    }
    assert.equal(hubs.size, 10);
  });

  it('lays a preserve out from its entrance: Ranger facing the entrance, markers inside', () => {
    const left = preserveLayout({ worldW: 6000, entranceX: 178, markerCount: 6, seed: 3 });
    assert.equal(left.facing, 'left');
    assert.equal(left.rangerX, 538);
    assert.ok(left.spawnerX > left.rangerX);
    assert.equal(left.markers.length, 6);
    assert.ok(left.markers.every((x) => x > left.rangerX + 600 && x < 5900));
    const right = preserveLayout({ worldW: 6000, entranceX: 5800, markerCount: 4 });
    assert.equal(right.facing, 'right');
    assert.ok(right.markers.every((x) => x < right.rangerX));
  });

  it('counts each region once toward Fox Tourist', () => {
    const slice = normalizeFoxSlice({ hubsBrushed: ['121', '121', 'bad'] });
    assert.deepEqual(slice.hubsBrushed, ['121']);
    assert.equal(noteFoxHub(slice, '121').added, false);
    for (const hub of ['123', '75', '92', '97', '98', '76', '109', '120']) noteFoxHub(slice, hub);
    assert.equal(noteFoxHub(slice, '93').tourist, true);
  });

});

describe('fox feature registers cleanly', () => {
  it('offers Ignite only on Fox Bait and saves a normalized slice', () => {
    const host = createFeatureHost([foxesFeature]);
    assert.equal(host.get('foxes'), foxesFeature);
    assert.deepEqual(host.packVerbs('apple', {}), []);
    const saved = host.save();
    assert.deepEqual(Object.keys(saved), ['foxes']);
    host.restore({ foxes: { visited: true, intro: 'yes', hubsBrushed: ['121'] } }, {});
    assert.deepEqual(foxesFeature.save(), { visited: true, intro: false, hubsBrushed: ['121'], totalFibers: 0, totalBrushes: 0 });
  });
});

describe("how long the Fox's and the Ranger's lines are sent for (G636)", () => {
  const GS = new URL('../../glitch-GameServerJS/items/', import.meta.url);
  const skip = !existsSync(new URL('npc_fox.js', GS)) && 'glitch-GameServerJS is not beside the game';
  const feature = readFileSync(new URL('../public/js/features/foxes-feature.js', import.meta.url), 'utf8');

  it("the brushed line is a sendResponse, 3.5 s in the source, and is held to exactly that", { skip }, () => {
    const fox = readFileSync(new URL('npc_fox.js', GS), 'utf8');
    assert.equal(fox.match(/this\.sendResponse\('brushed', pc, slugs\)/g).length, 3, 'npc_fox.js 421, 428, 438');
    const item = readFileSync(new URL('item.js', GS), 'utf8');
    const send = item.slice(item.indexOf('function sendResponse('), item.indexOf('function isRookable('));
    assert.match(send, /this\.sendBubble\(choice, 3500, pc, slugs\);/);
    assert.equal(FOX_TIMING.brushedBubbleMs, 3500);
    assert.match(feature, /engine\.say\(entity\.target, result\.response, FOX_TIMING\.brushedBubbleMs, \{ slugs: [^\n]*, exact: true \}\);/);
    // Both lines are short enough to read in that time; without `exact` they stayed up 5.2 and 5.8 s.
    for (const line of FOX_TEXT.brushed) {
      assert.equal(bubbleMs(line, FOX_TIMING.brushedBubbleMs, true), 3500);
      assert.ok(readMs(line) > 5000 && line.split(' ').length <= 6, line);
    }
    assert.deepEqual([...FOX_TEXT.brushed], [...fox.matchAll(/^\t\t"([^"]+)",$/gm)].map((m) => m[1]));
  });

  it("the Ranger's bubbles carry the source's times, and keep their reading time on screen", { skip }, () => {
    const src = readFileSync(new URL('npc_fox_ranger.js', GS), 'utf8');
    const sent = (start) => {
      const m = src.match(new RegExp(`sendBubble\\("${start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^\\n]*?, (\\d+), pc\\);`));
      assert.ok(m, `npc_fox_ranger.js sends: ${start}`);
      return Number(m[1]);
    };
    assert.equal(sent('OK well then, if you change your mind, any of us rangers'), FOX_RANGER_BUBBLE_MS.cancel);
    assert.equal(sent('OK well then, if you change your mind, just let me know.'), FOX_RANGER_BUBBLE_MS.noBuy);
    assert.equal(sent('OK well then, if you change your mind, my offer stands.'), FOX_RANGER_BUBBLE_MS.noBuyLicense);
    assert.equal(sent('Thanks for understanding.'), FOX_RANGER_BUBBLE_MS.overCapacityThanks);
    assert.equal(sent('Welcome back, '), FOX_RANGER_BUBBLE_MS.noBait);
    assert.match(src, /this\.sendBubble\(choose_one\(greetings\), 4000, pc\);/);
    assert.equal(FOX_RANGER_BUBBLE_MS.greetings, 4000);
    assert.equal(src.match(/this\.sendBubble\(txt, 3000, pc\);/g).length, 2, 'the gate, from either side');
    assert.equal(FOX_RANGER_BUBBLE_MS.gate, 3000);
    assert.deepEqual(FOX_RANGER_BUBBLE_MS, { cancel: 5000, noBuy: 3000, noBuyLicense: 4000, overCapacityThanks: 5000, noBait: 5000, greetings: 4000, gate: 3000 });
    // Every Ranger bubble goes through rangerSay with a time from the table, and none is marked exact:
    // they are sentences, and ticket 69's reading time still holds for them.
    const says = [...feature.matchAll(/rangerSay\(engine, [^;]*;/g)].map((m) => m[0]).filter((call) => !call.startsWith('rangerSay(engine, text, ms'));
    assert.equal(says.length, 6);
    for (const call of says) assert.match(call, /FOX_RANGER_BUBBLE_MS\./, call);
    assert.match(feature, /function rangerSay\(engine, text, ms = 4000\) \{\n  if \(ranger\?\.target\) engine\.say\(ranger\.target, fillName\(text, pcLabel\(engine\)\), ms\);\n\}/);
    for (const line of [FOX_RANGER_TEXT.cancel, FOX_RANGER_TEXT.noBuy, FOX_RANGER_TEXT.noBuyLicense, FOX_RANGER_TEXT.overCapacityThanks, FOX_RANGER_TEXT.noBait, ...FOX_RANGER_TEXT.greetings]) {
      assert.ok(line.split(' ').length >= 7, line);
    }
    assert.equal(feature.match(/exact: true/g).length, 1, 'only the brushed line');
  });
});

describe('#1398 Fox Ranger clears foreground trees across all 51 preserves', () => {
  it('places every preserve Ranger at frontArtShare <= 0.15 on the standable entrance floor, with Gaji, Tuara and Fasena at 0%', async () => {
    const { join } = await import('node:path');
    const { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown, STREET_INDEX } = await import('../public/js/street-loader.js?v=d2ec8002');
    const { isStandable, platformsScreen, streetWidth } = await import('../public/js/street-model.js?v=4ded635c');
    const { frontArtShare, frontDecoCovers } = await import('../public/js/street-ecology.js?v=c5988860');
    const { followFloorY, nearestSurfaceY } = await import('../public/js/walk-surface.js?v=a5f17b4c');
    const { entranceScreenX, entranceScreenY } = await import('../public/js/features/foxes-feature.js?v=ff207b0f');
    const { RANGER_BOX, RANGER_CLEAR_SHARE, insideSign } = await import('../public/js/foxes.js?v=d6ae8716');

    setZoneStreetsShown(false);
    const streetsDir = join(import.meta.dirname, '..', 'public', 'assets', 'streets');
    applyStreetIndex(JSON.parse(readFileSync(join(streetsDir, 'index.json'), 'utf8')));
    const preserves = Object.entries(ecology.wildlife || {})
      .filter(([, row]) => Number(row?.npc_fox_ranger) > 0)
      .map(([tsid]) => tsid)
      .sort();
    assert.equal(preserves.length, 51, 'all 51 fox preserves checked');

    const sharesByLabel = {};
    for (const tsid of preserves) {
      const street = await loadStreetDataFromFs(tsid, streetsDir);
      const worldW = streetWidth(street);
      const entranceX = entranceScreenX(street, worldW);
      const entranceY = entranceScreenY(street);
      const platforms = platformsScreen(street);
      const fronts = frontDecoCovers(street);
      const seed = [...String(tsid)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
      const layout = preserveLayout({
        worldW,
        entranceX,
        entranceY,
        markerCount: Number(ecology.wildlife[tsid]?.fox_stop_marker) || 0,
        seed,
        platforms,
        fronts,
      });
      const inside = insideSign(layout.facing);
      assert.ok(layout.rangerX >= 160 && layout.rangerX <= worldW - 160, `${tsid}: ranger inside street bounds`);
      assert.ok((layout.rangerX - entranceX) * inside > 0, `${tsid}: ranger inside from entrance`);
      assert.ok((layout.spawnerX - layout.rangerX) * inside > 0, `${tsid}: ranger between entrance and spawner`);

      const rangerY = followFloorY(platforms, entranceX, entranceY, layout.rangerX, { up: 40, down: 70, step: 8 }, isStandable)
        ?? nearestSurfaceY(platforms, layout.rangerX, entranceY)
        ?? entranceY;
      const share = frontArtShare({ x: layout.rangerX, y: rangerY }, RANGER_BOX.w, RANGER_BOX.h, fronts);
      const label = STREET_INDEX.streets[tsid]?.label || tsid;
      sharesByLabel[label] = share;
      assert.ok(share <= RANGER_CLEAR_SHARE, `${label} (${tsid}): frontArtShare ${(share * 100).toFixed(1)}% > 15% at x=${layout.rangerX}`);
    }

    assert.equal(sharesByLabel['Gaji Preserve'], 0, 'Gaji Preserve Fox Ranger is 0% occluded');
    assert.equal(sharesByLabel['Tuara Park'], 0, 'Tuara Park Fox Ranger is 0% occluded');
    assert.equal(sharesByLabel['Fasena Preserve'], 0, 'Fasena Preserve Fox Ranger is 0% occluded');
  });
});

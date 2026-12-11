/**
 * Gap 1 (research/street-projects-audit-2026-11-11.md): the Group Hall lot. In multiplayer a
 * street with a group hall draws Tiny Speck's roped lot and its house-and-hammer sign
 * (group_hall_lot_marker.swf), and clicking the sign (talk to) opens the hall's project panel.
 *
 * Source: glitch-GameServerJS items/group_hall_lot_marker.js 3, 8, 39-61, 119, 134;
 * items/include/jobs.js canOffer 104-106, offerJobs 124-158; quests/quest.js 1830-1840.
 * Art: tools/group-hall-lot-art/build.mjs.
 * Run: node --test tests/group-hall-lot.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { streetJobsFeature, projectApi } from '../public/js/features/street-jobs-feature.js?v=47695b05';
import { LOT_ART, LOT_BUILDINGS, LOT_BUILDING_W, LOT_CLASS, LOT_PLACEMENT, LOT_SHOP_SPAN, LOT_SIGN_X, LOT_WALK_GAP, LOT_TEXT, floorYAt, lotBuilding, lotFit, lotHeadline, lotJobIds, lotLayout, lotShopSpan, lotShopXs, lotVerb } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { shopBoxXs } from '../public/js/group-hall-social.js?v=d8ed50d9';
import { HALL_BUILDINGS } from '../public/js/group-hall-upgrades.js?v=6b9ddd76';
import { batterflyPlacementGroups } from '../public/js/features/animal-husbandry-feature.js?v=ff8e0b97';
import { imageSize } from '../tools/image-size.mjs';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const audit = join(root, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const catalog = JSON.parse(read('assets/content/street-jobs.json'));
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const HALL_STREETS = Object.fromEntries(Object.entries(catalog.halls.jobs).map(([id, j]) => [j.connecting[0], id]));

describe('the art (tools/group-hall-lot-art/build.mjs)', () => {
  it('ships the plot and the sign at 3x their SWF sizes', () => {
    for (const piece of ['plot', 'sign']) {
      const file = join(root, 'public', LOT_ART[piece].url);
      assert.ok(existsSync(file), file);
      const { w, h } = imageSize(file);
      assert.equal(w, Math.ceil(LOT_ART[piece].w * 3), `${piece} width`);
      assert.equal(h, Math.ceil(LOT_ART[piece].h * 3), `${piece} height`);
    }
    execFileSync(process.execPath, [join(root, 'tools/group-hall-lot-art/build.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('lays the pieces as the SWF does: the stage 621 x 114.6, the sign on the origin line', () => {
    // displayRect 12420 x 2292 twips; plot (0,0); interaction_target at (1483, 135) twips.
    assert.equal(LOT_ART.plot.x, -LOT_ART.originX);
    assert.equal(LOT_ART.plot.y, -LOT_ART.originY);
    assert.ok(Math.abs(LOT_ART.sign.x - (1483 / 20 - LOT_ART.originX)) < 1e-9);
    assert.ok(Math.abs(LOT_ART.sign.y - (135 / 20 - LOT_ART.originY)) < 1e-9);
    assert.ok(Math.abs(LOT_ART.sign.y + LOT_ART.sign.h) < 1e-9, 'the post stands on the ground');
    assert.ok(LOT_SIGN_X < -150 && LOT_SIGN_X > -240, 'the sign is at the left end of the rope');
    // getAssetInfo (group_hall_lot_marker.js 119): {x:-311, y:-115, w:621, h:115}.
    assert.equal(Math.round(LOT_ART.plot.w), 621);
    assert.equal(Math.round(LOT_ART.originY), 115);
  });

  it('is cut from the CC0 SWF (when glitch-items is beside the game)', (t) => {
    const swf = join(audit, 'glitch-items/misc/group_hall_lot_marker/group_hall_lot_marker.swf');
    if (!existsSync(swf)) return t.skip('glitch-items not here');
    assert.ok(read('../tools/group-hall-lot-art/build.mjs').includes('group_hall_lot_marker.swf'));
  });
});

describe('the words and the streets', () => {
  it('takes its label, description and verb from the item file', (t) => {
    const src = join(audit, 'glitch-GameServerJS/items/group_hall_lot_marker.js');
    if (!existsSync(src)) return t.skip('glitch-GameServerJS not here');
    const js = readFileSync(src, 'utf8');
    assert.ok(js.includes(`var label = "${LOT_TEXT.label}";`));
    assert.ok(js.includes(`var description = "${LOT_TEXT.desc}";`));
    assert.ok(js.includes(`"name"\t\t\t\t: "${LOT_TEXT.verb}"`));
    assert.ok(js.includes(`"tooltip"\t\t\t: "${LOT_TEXT.tooltip}"`));
    assert.ok(js.includes('in_background\t: true'));
    for (const text of Object.values(LOT_TEXT)) assert.ok(!text.includes('—'), 'no em-dash');
  });

  it('stands on every hall street: the nine archived lots and Addingfoot Trip', (t) => {
    assert.equal(Object.keys(HALL_STREETS).length, 10);
    const dir = join(audit, 'streets/mnt/stos/location_data');
    if (!existsSync(dir)) return t.skip('location XML not here');
    const withLot = readdirSync(dir)
      .filter((f) => /^L[A-Z0-9]+\.xml$/.test(f) && readFileSync(join(dir, f), 'utf8').includes('label="Group Hall Lot Marker"'))
      .map((f) => `G${f.slice(1, -4)}`)
      .sort();
    assert.equal(withLot.length, 9);
    for (const tsid of withLot) assert.ok(HALL_STREETS[tsid], `${tsid} offers a hall`);
    // The tenth was built before the snapshot, so its lot was hidden (quest.js 1838).
    assert.deepEqual(Object.keys(HALL_STREETS).filter((s) => !withLot.includes(s)), ['GCR10157DMK1L0G']);
  });

  it('asks the placement plan for a floor run as wide as the rope, off the signposts', () => {
    assert.equal(LOT_PLACEMENT.count, 1);
    assert.ok(LOT_PLACEMENT.footprint >= 560 && LOT_PLACEMENT.footprint <= 621);
    assert.ok(LOT_PLACEMENT.clearance >= 300);
    assert.equal(LOT_PLACEMENT.height, 115);
  });

  it('keeps the shared layout: no hall street has Batterflies planned after the lot', () => {
    // build-realtime-objects.mjs creatureRequests leaves street-jobs' groups out; the Batterflies are
    // the only shared group after them, so the lot must not share a street with any.
    for (const tsid of Object.keys(HALL_STREETS)) assert.deepEqual(batterflyPlacementGroups({ tsid }), [], tsid);
  });

  it('keeps the sign clear: slides along its floor, else faces the rope the other way', () => {
    const at = { x: 1000, y: 900, room: 621 };
    assert.deepEqual(lotFit(at, {}), { x: 1000, side: 1 }, 'as the SWF draws it');
    const onSign = { shrine: [{ x: 1000 + LOT_SIGN_X, y: 900 }] };
    assert.deepEqual(lotFit(at, onSign), { x: 1000, side: -1 }, 'no floor to slide on: mirrored');
    const both = { ...onSign, trees: [{ x: 1000 - LOT_SIGN_X, y: 905 }] };
    assert.deepEqual(lotFit(at, both), { x: 1000, side: 1 }, 'both ends blocked, no room: as drawn');
    const roomy = lotFit({ ...at, room: 1021 }, both);
    assert.ok(roomy.x !== 1000 && Math.abs(roomy.x - 1000) <= 200, 'slides within its free floor');
    assert.deepEqual(lotFit(at, { shrine: [{ x: 1000 + LOT_SIGN_X, y: 600 }] }), { x: 1000, side: 1 }, 'a shrine on a floor above hides nothing');
    // The floor under the slid lot: the line nearest the plan point's y.
    const floor = [{ x1: 0, y1: 900, x2: 2000, y2: 940 }, { x1: 0, y1: 500, x2: 2000, y2: 500 }];
    assert.equal(floorYAt(floor, 1000, 910), 920);
    assert.equal(floorYAt(floor, 3000, 910), 910);
  });

  it("keeps the shop's boxes and the sign out of a Street Spirit's walk (hall stage 1, 2026-12-07)", () => {
    // The boxes (group-hall-social shopBoxXs, 60 px wide each) stand inside lotShopSpan either way.
    for (const side of [1, -1]) {
      const sign = 1000 + side * LOT_SIGN_X;
      const span = lotShopSpan(1000, side);
      for (const bx of shopBoxXs({ x: sign - side * 60 }, side)) assert.ok(bx - 30 >= span.l - 1 && bx + 30 <= span.r + 1, `${side}: ${bx}`);
      assert.equal(Math.round(span.r - span.l), LOT_SHOP_SPAN.to - LOT_SHOP_SPAN.from);
    }
    // Archimedes Acres: the Animal Goods Vendor paces 3507..3707 (its box 3454..3760) over the first box.
    const walk = { l: 3454, r: 3760, t: 785, b: 952 };
    const at = { x: 3610, y: 914, room: 2000 };
    assert.deepEqual(lotFit(at, {}), { x: 3610, side: 1 }, 'with no walk given, as before');
    const fit = lotFit(at, {}, [walk]);
    const span = lotShopSpan(fit.x, fit.side);
    assert.ok(span.r <= walk.l - LOT_WALK_GAP || span.l >= walk.r + LOT_WALK_GAP, `boxes clear: ${JSON.stringify(fit)}`);
    const sx = fit.x + fit.side * LOT_SIGN_X;
    assert.ok(sx + LOT_ART.sign.w / 2 <= walk.l || sx - LOT_ART.sign.w / 2 >= walk.r, 'the sign clear');
    // A walk on a floor above covers nothing; no room to slide: the sign alone decides.
    assert.deepEqual(lotFit(at, {}, [{ ...walk, t: 300, b: 500 }]), { x: 3610, side: 1 });
    assert.deepEqual(lotFit({ ...at, room: 621 }, {}, [walk]), { x: 3610, side: 1 });
  });
});

describe("a finished hall's lot: its building (Austin 2026-12-07, \"shouldn't it look like a building to enter?\")", () => {
  it("is Tiny Speck's shack, clubhouse or mansion by the hall's level, the hall street's own art from the clubhouse on, at most LOT_BUILDING_W wide", () => {
    assert.deepEqual([0, 1, 2].map((l) => lotBuilding(l).name), ['shack', 'clubhouse', 'mansion']);
    for (const level of [1, 2]) {
      const { sprite, w, h, foot } = LOT_BUILDINGS[level];
      assert.deepEqual({ sprite, w, h, foot }, { sprite: HALL_BUILDINGS[level].sprite, w: HALL_BUILDINGS[level].w, h: HALL_BUILDINGS[level].h, foot: HALL_BUILDINGS[level].foot });
    }
    const manifest = new Set(JSON.parse(readFileSync(new URL('../public/assets/decos/manifest.json', import.meta.url), 'utf8')));
    for (const b of Object.values(LOT_BUILDINGS)) assert.ok(manifest.has(b.sprite), b.sprite);
    for (const level of [0, 1, 2]) {
      const b = lotBuilding(level);
      assert.ok(b.pw <= LOT_BUILDING_W && Math.abs(b.pw / b.ph - b.w / b.h) < 0.01, `${b.name} keeps its shape`);
    }
    assert.equal(lotBuilding(9).name, 'mansion');
  });

  it('puts the sign at one end and the four boxes past the other, clear of the building', () => {
    for (const level of [0, 1, 2]) {
      const layout = lotLayout(lotBuilding(level));
      assert.ok(layout.sign.x + layout.sign.w / 2 < layout.building.l, 'the sign before the building');
      assert.ok(layout.shop.l > layout.building.r, 'the boxes past it');
      for (const side of [1, -1]) {
        const xs = lotShopXs(1000, side, layout);
        const b = { l: 1000 + Math.min(side * layout.building.l, side * layout.building.r), r: 1000 + Math.max(side * layout.building.l, side * layout.building.r) };
        assert.equal(xs.length, 4);
        for (const x of xs) assert.ok(x - 30 >= b.r || x + 30 <= b.l, `${level} ${side}: box at ${x} clear of ${JSON.stringify(b)}`);
      }
    }
  });

  it("keeps the building, its sign and its boxes out of a Street Spirit's walk", () => {
    const layout = lotLayout(lotBuilding(2));
    const walk = { l: 3454, r: 3760, t: 785, b: 952 };
    const fit = lotFit({ x: 3610, y: 914, room: 4000 }, {}, [walk], layout);
    const pieces = [
      [layout.sign.x - layout.sign.w / 2, layout.sign.x + layout.sign.w / 2],
      [layout.building.l, layout.building.r],
      [layout.shop.l, layout.shop.r],
    ].map(([l, r]) => [fit.x + Math.min(fit.side * l, fit.side * r), fit.x + Math.max(fit.side * l, fit.side * r)]);
    for (const [l, r] of pieces) assert.ok(r <= walk.l || l >= walk.r, `${l}..${r} clear of the walk (${JSON.stringify(fit)})`);
  });
});

describe('the lot on the street (multiplayer)', () => {
  let engine;
  let data;
  const saved = {};
  const unregistered = [];
  const ADDINGFOOT = 'GCR10157DMK1L0G'; // job 694, the hall alone
  const ESTEVAN = 'GLI32KHF0UD1AOK'; // job 86 (a new street, the spirit's) and hall 689
  const spirit = { classId: 'street_spirit_groddle', label: 'Street Spirit', state: { vendorKey: 'groceries' }, sprite: null };

  before(async () => {
    for (const k of ['document', 'window', 'fetch', 'PIXI']) saved[k] = globalThis[k];
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    const body = new FakeEl('body');
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const rel = String(url).split('?')[0].replace(/^\//, '');
      try {
        return { ok: true, status: 200, json: async () => JSON.parse(read(rel)) };
      } catch {
        return { ok: false, status: 404, json: async () => null };
      }
    };
    data = {};
    spirit.sprite = new Display();
    // #520: online, the lot waits for the server's first project_world.
    const listeners = new Map();
    const client = {
      state: 'online',
      me: { id: 1, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(t) { if (t === 'project_sync') queueMicrotask(() => { for (const fn of listeners.get('msg:project_world') || []) fn({ t: 'project_world', now: Date.now(), built: {}, rest: {} }); }); return true; },
    };
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer: new Display(),
      fxLayer: new Display(),
      streetTsid: ADDINGFOOT,
      street: { tsid: ADDINGFOOT },
      player: { x: 500, y: 800 },
      interactables: [],
      inv: {},
      pc: { level: 10, energy: 500, mood: 100, currants: 0 },
      learnedSkills: [],
      unlockedAchievements: ['you_have_papers'],
      param: () => null,
      placement: (key) => (key === LOT_PLACEMENT.key ? [{ x: 1400, y: 900 }] : []),
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      register: (t) => t,
      unregister: (t) => {
        unregistered.push(t);
        t.sprite?.destroy?.();
      },
      say() {},
      setData: (k, v) => { data[k] = v; },
      toast() {},
      prompt() {},
      pushActivity() {},
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      achievement() {},
      grantAchievement() {},
      visitedStreets: () => [ADDINGFOOT],
    };
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    await projectApi.ready();
  });

  after(() => {
    streetJobsFeature.onStreetClear(engine);
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  const enter = async (tsid, here = []) => {
    streetJobsFeature.onStreetClear(engine);
    engine.streetTsid = tsid;
    engine.street = { tsid };
    engine.interactables = here;
    streetJobsFeature.onStreetEnter(engine.street, engine);
    await wait(5);
  };

  it('asks for the lot\'s floor run on a hall street', () => {
    const groups = streetJobsFeature.placementGroups({}, { tsid: ADDINGFOOT });
    assert.ok(groups.some((g) => g.key === LOT_PLACEMENT.key && g.footprint === LOT_PLACEMENT.footprint));
    assert.ok(!groups.some((g) => g.key === 'street-job-board'), 'no Job Board for a hall');
  });

  it('draws the roped plot and the sign at the plan\'s point, with the bubble over the sign', async () => {
    await enter(ADDINGFOOT);
    const st = streetJobsFeature._state();
    assert.deepEqual(st.lot, { jobId: '694', x: 1400, side: 1, signX: Math.round(1400 + LOT_SIGN_X) });
    assert.equal(st.board, false, 'the hall is the lot\'s, not the board\'s');
    const plot = engine.entityLayer.children.find((c) => c.label === 'group-hall-lot-plot');
    const sign = engine.entityLayer.children.find((c) => c.label === 'group-hall-lot-sign');
    assert.ok(plot && sign);
    assert.equal(plot.x, 1400 + LOT_ART.plot.x);
    assert.equal(sign.y, 900);
    assert.ok(sign.zIndex > plot.zIndex, 'the sign over its rope');
    assert.equal(sign._worldHitW, Math.ceil(LOT_ART.sign.w));
    assert.ok(engine.fxLayer.children.some((c) => c.label === 'job-indicator-lot'));
    streetJobsFeature.onTick(16, Date.now(), engine);
    assert.equal(streetJobsFeature._state().bubble.lot, 'Project available');
    assert.equal(data.streetJobLot, '694');
  });

  it('talk to, with the item\'s tooltip, opens the hall\'s project panel', () => {
    const target = { classId: LOT_CLASS, featureId: 'street-jobs', sprite: new Display() };
    const verbs = streetJobsFeature.verbsFor(target, engine);
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.tooltip, v.enabled]), [['talk_to', 'talk to', 'Build a new Group Hall', true]]);
    assert.equal(streetJobsFeature.runVerb(target, 'talk_to', engine), true);
    streetJobsFeature.onTick(16, Date.now(), engine);
    assert.equal(data.streetJobPanel, '694');
  });

  it('beside a street project the spirit gives, the lot gives the hall', async () => {
    await enter(ESTEVAN, [spirit]);
    const st = streetJobsFeature._state();
    assert.equal(st.lot?.jobId, '689');
    assert.equal(st.giver, true, 'job 86 stays with the spirit');
    assert.equal(st.board, false);
  });

  it('a finished hall takes its lot away (quest.js 1838)', async () => {
    await enter(ADDINGFOOT);
    const { state } = streetJobsFeature._state();
    state.jobs['694'] = { phase: 1, got: {}, mine: {}, hired: {}, startedAt: 1, readyAt: 0, doneAt: Date.now(), option: null };
    streetJobsFeature.onTick(16, Date.now(), engine);
    assert.equal(streetJobsFeature._state().lot, null);
    assert.ok(unregistered.some((t) => t.classId === LOT_CLASS), 'its target goes too');
    assert.ok(!engine.entityLayer.children.some((c) => c.label === 'group-hall-lot-plot'));
    await enter(ADDINGFOOT);
    assert.equal(streetJobsFeature._state().lot, null, 'and stays away');
    delete state.jobs['694'];
  });

  it('solo has no halls, so no lot', async () => {
    engine.mode = 'solo';
    streetJobsFeature.restore({}, engine);
    await enter(ADDINGFOOT);
    assert.equal(streetJobsFeature._state().lot, null);
    assert.deepEqual(streetJobsFeature.placementGroups({}, { tsid: ADDINGFOOT }).filter((g) => g.key === LOT_PLACEMENT.key), []);
    engine.mode = 'multiplayer';
  });
});

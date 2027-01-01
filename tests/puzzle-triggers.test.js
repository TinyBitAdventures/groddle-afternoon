import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NORMAL_BUFF, WALK_MAX, flatJump } from '../public/js/avatar-step.js?v=69c3b8bb';
import {
  SOURCE_PHYSICS,
  completionReward,
  normalizePuzzleData,
  normalizePuzzleSave,
  normalizeTrigger,
  quoinsInReach,
  respawnPoint,
  rewardBits,
  showExitDoor,
  stepTriggers,
  triggerHit,
} from '../public/js/puzzle-triggers.js?v=7a6034de';
import {
  createEventRuntime,
  dueEventTimers,
  eventPlatformIds,
  runLocationEvent,
} from '../public/js/location-events.js?v=51d98b1c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = JSON.parse(readFileSync(join(root, 'public/assets/content/puzzle-triggers.json'), 'utf8'));
const data = normalizePuzzleData(raw);
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));

describe('puzzle trigger rules', () => {
  test('feet boxes use the bottom-centre convention; body boxes count the avatar height', () => {
    const t = normalizeTrigger({ id: 'a', x: 100, y: 200, w: 40, h: 30 });
    assert.equal(triggerHit(t, 100, 200), true);
    assert.equal(triggerHit(t, 121, 200), false);
    assert.equal(triggerHit(t, 100, 160), false);
    const ceiling = normalizeTrigger({ id: 'c', x: 100, y: 120, w: 40, h: 40, body: true });
    assert.equal(triggerHit(ceiling, 100, 150, 0), false);
    assert.equal(triggerHit(ceiling, 100, 150, 40), true, 'head at 110 is inside 80-124');
  });

  test('enter/exit edges fire once per crossing and once-only triggers stay spent', () => {
    const triggers = [
      normalizeTrigger({ id: 'a', x: 0, y: 0, w: 20, h: 20, onEnter: 'one,two', onExit: ['bye'] }),
      normalizeTrigger({ id: 'b', x: 100, y: 0, w: 20, h: 20, onEnter: ['go'], once: true }),
    ];
    const inside = new Set();
    const spent = new Set();
    assert.deepEqual(stepTriggers(triggers, inside, spent, 0, 0).map((e) => e.events), [['one', 'two']]);
    assert.deepEqual(stepTriggers(triggers, inside, spent, 0, 0), []);
    assert.deepEqual(stepTriggers(triggers, inside, spent, 50, 0).map((e) => e.events), [['bye']]);
    assert.equal(stepTriggers(triggers, inside, spent, 100, 0).length, 1);
    stepTriggers(triggers, inside, spent, 50, 0);
    assert.equal(stepTriggers(triggers, inside, spent, 100, 0).length, 0, 'once trigger stays spent');
  });

  test('respawn returns to the furthest checkpoint passed, else the start', () => {
    const def = { start: { x: 10, y: 5 }, checkpoints: [{ x: 500, y: 1 }, { x: 1000, y: 2 }] };
    assert.deepEqual(respawnPoint(def, 400), { x: 10, y: 5 });
    assert.deepEqual(respawnPoint(def, 700), { x: 500, y: 1 });
    assert.deepEqual(respawnPoint(def, 5000), { x: 1000, y: 2 });
  });

  test('quoins in reach skip taken ones; rewards only on the first finish', () => {
    const q = [{ id: 'q1', x: 0, y: 0 }, { id: 'q2', x: 0, y: 5 }];
    assert.deepEqual(quoinsInReach(q, new Set(['q2']), 10, 20).map((x) => x.id), ['q1']);
    const def = { reward: { xp: 250, energy: 100, favor: [{ giant: 'ti', points: 50 }] } };
    assert.ok(completionReward(def, { completed: {} }, 'G1'));
    assert.equal(completionReward(def, { completed: { G1: 1 } }, 'G1'), null);
    assert.deepEqual(rewardBits(def.reward), ['+250 iMG', '+100 energy', '+50 Tii favor']);
    assert.deepEqual(normalizePuzzleSave({ completed: { GABC: 2, bad: 3 }, returnTo: { tsid: 'GX', x: 1 } }), {
      completed: { GABC: 2 },
      best: {},
      returnTo: { tsid: 'GX', x: 1, y: 0 },
    });
  });

  test('source-faithful movement puts the remake arc back on the client curve', () => {
    // The game's own frame (js/avatar-step.js) with the factors, against the client's loop:
    // AvatarPhysicsHandler 17 ms slices, friction_air -0.22, gravity 1190, vx_max 335.
    const { apex, frames } = flatJump(1, { ...NORMAL_BUFF, gravity: SOURCE_PHYSICS.gravity });
    const x = frames * WALK_MAX * SOURCE_PHYSICS.speed;
    let vy = -570;
    let y = 0;
    let top = 0;
    let t = 0;
    for (; t < 5000; t += 1) {
      vy += 0.22 * vy * 0.017 + 1190 * 0.017;
      y += vy * 0.017;
      top = Math.min(top, y);
      if (y >= 0 && vy > 0) break;
    }
    const clientX = 335 * (t + 1) * 0.017;
    assert.ok(Math.abs(x - clientX) < 15, `distance ${x} vs client ${clientX}`);
    assert.ok(Math.abs(apex + top) < 3, `apex ${apex} vs client ${-top}`);
  });
});

describe('puzzle trigger data', () => {
  for (const [tsid, def] of Object.entries(data)) {
    test(`${def.name}: every trigger fires recovered (or repaired) events and sits on the street`, () => {
      const s = street(tsid);
      const events = { ...(s.events || {}), ...(def.events || {}) };
      const W = s.bounds.r - s.bounds.l;
      const H = s.bounds.b - s.bounds.t;
      assert.ok(def.triggers.length > 0 || def.quoins.length > 0);
      for (const t of def.triggers) {
        for (const name of [...t.onEnter, ...t.onExit]) assert.ok(events[name], `${t.id}: missing event ${name}`);
        assert.ok(t.x >= 0 && t.x <= W && t.y >= 0 && t.y <= H + 80, `${t.id} out of bounds`);
        assert.ok(String(t.why || '').length > 20, `${t.id} needs a derivation note`);
      }
      for (const rule of def.arrival || []) for (const name of rule.events || []) assert.ok(events[name], `arrival: missing event ${name}`);
      for (const name of Object.values(def.gravityToggle || {})) assert.ok(events[name], `gravityToggle: missing event ${name}`);
      for (const q of def.quoins) assert.ok(q.x >= 0 && q.x <= W && q.y >= 0 && q.y <= H, `quoin out of bounds ${q.x},${q.y}`);
      if (def.start) assert.ok(def.start.x >= 0 && def.start.x <= W);
      const ids = new Set(def.triggers.map((t) => t.id));
      assert.equal(ids.size, def.triggers.length, 'trigger ids are unique');
    });
  }

  test('Griinolyza: the bridge-1 trigger shows the boards and runs one gap B1→B5→B1 every 850 ms', () => {
    const s = street('GHVOD0F3T403694');
    const events = s.events;
    const rt = createEventRuntime();
    const boards = ['plat_1336587953557', 'plat_1336587953558', 'plat_1336587953559', 'plat_1336587953560', 'plat_1336587953561'];
    const solid = new Map(boards.map((b) => [b, false]));
    const apply = (fx) => {
      for (const e of fx) if (e.type === 'plat' && solid.has(e.id)) solid.set(e.id, Number(e.pc_perm) !== 0);
    };
    apply(runLocationEvent(rt, events, 'first_player_enter', { now: 0 }));
    assert.equal([...solid.values()].filter(Boolean).length, 0, 'bridge hidden on arrival');
    const trigger = data.GHVOD0F3T403694.triggers.find((t) => t.id === 'bridge1');
    for (const name of trigger.onEnter) apply(runLocationEvent(rt, events, name, { now: 0, target: true }));
    const gaps = [];
    let now = 0;
    for (let step = 0; step < 9; step += 1) {
      gaps.push(boards.findIndex((b) => !solid.get(b)));
      assert.equal([...solid.values()].filter((v) => !v).length, 1, `exactly one gap at step ${step}`);
      now += 850;
      for (const timer of dueEventTimers(rt, now)) apply(runLocationEvent(rt, events, timer.event, { now, target: timer.target }));
    }
    assert.deepEqual(gaps, [0, 1, 2, 3, 4, 3, 2, 1, 0]);
  });

  test('Amberlyza: a sink trigger lowers its island 120 px in six steps and pops it back', () => {
    const s = street('GHVDKQ2O6S23LVJ');
    const rt = createEventRuntime();
    const ys = new Map(s.platforms.map((p) => [p.id, p.y1 - s.bounds.t]));
    const on = new Set(s.platforms.filter((p) => Number(p.pc_perm) !== 0 || !eventPlatformIds(s.events).has(p.id)).map((p) => p.id));
    const apply = (fx) => {
      for (const e of fx) if (e.type === 'plat') (Number(e.pc_perm) === 0 ? on.delete(e.id) : on.add(e.id));
    };
    apply(runLocationEvent(rt, s.events, 'first_player_enter', { now: 0 }));
    const sink = ['plat_1340391589182', 'plat_1340391589184', 'plat_1340391589185', 'plat_1340391589186', 'plat_1340391589187', 'plat_1340391589188', 'plat_1340407775215'];
    const top = () => sink.filter((id) => on.has(id)).map((id) => Math.round(ys.get(id)));
    assert.deepEqual(top(), [330]);
    apply(runLocationEvent(rt, s.events, 'sink1_a', { now: 0, target: true }));
    let now = 0;
    const seen = [top()[0]];
    while (now < 4000) {
      now += 100;
      for (const timer of dueEventTimers(rt, now)) apply(runLocationEvent(rt, s.events, timer.event, { now }));
      const y = top()[0];
      if (y !== seen[seen.length - 1]) seen.push(y);
    }
    assert.deepEqual(seen, [350, 370, 390, 410, 430, 450, 330], 'six 20 px steps, then back to the top');
  });
});

describe('location-events trigger API', () => {
  const fakeEngine = (street) => {
    const data = {};
    return {
      street,
      streetTsid: street.tsid,
      platforms: street.platforms.map((p) => ({ ...p })),
      decoViews: new Map(),
      started: true,
      transientInstance: () => false,
      homeContext: () => ({ inHome: false }),
      setData: (k, v) => { data[k] = v; },
      param: () => null,
      data,
    };
  };
  const make = () => ({
    tsid: 'GTESTPUZZLE0001',
    platforms: [
      { id: 'plat_a', x1: 0, y1: 0, x2: 10, y2: 0, pc_perm: -1 },
      { id: 'plat_b', x1: 20, y1: 0, x2: 30, y2: 0, pc_perm: 0 },
    ],
    events: {
      player_enter: [],
      open: [{ type: 'plat', plat: 'plat_b', pc_perm: -1 }],
      close: [{ type: 'plat', plat: 'plat_b', pc_perm: 0 }, { type: 'plat', plat: 'plat_a', pc_perm: 0 }],
    },
  });

  test('without a strict hook, a platform only lost boxes switch back stays walkable', async () => {
    const { locationEventsFeature, locationEventsApi } = await import('../public/js/features/location-events-feature.js?v=83799802');
    const street = make();
    const engine = fakeEngine(street);
    locationEventsFeature.onStreetEnter(street, engine);
    assert.equal(locationEventsApi.strict(), false);
    assert.ok(locationEventsApi.fire(engine, 'close'));
    assert.ok(engine.platforms.some((p) => p.id === 'plat_a'), 'fallback kept plat_a solid');
  });

  test('a strict hook runs the scripts as written and restart re-applies them', async () => {
    const { locationEventsFeature, locationEventsApi } = await import('../public/js/features/location-events-feature.js?v=83799802');
    let strict = false;
    locationEventsApi.register({ strict: (s) => strict && s.tsid === 'GTESTPUZZLE0001' });
    const street = make();
    const engine = fakeEngine(street);
    locationEventsFeature.onStreetEnter(street, engine);
    assert.ok(engine.platforms.some((p) => p.id === 'plat_b'), 'non-strict: the source pc_perm 0 plat stays listed (soft: no floor, street-model.js isStandable)');
    strict = true;
    assert.ok(locationEventsApi.restart(engine));
    assert.equal(locationEventsApi.strict(), true);
    assert.ok(!engine.platforms.some((p) => p.id === 'plat_b'), 'strict: plat_b starts in its source state');
    locationEventsApi.fire(engine, 'open');
    assert.ok(engine.platforms.some((p) => p.id === 'plat_b'));
    locationEventsApi.fire(engine, 'close');
    assert.ok(!engine.platforms.some((p) => p.id === 'plat_a'), 'strict: plat_a really switches off');
    assert.equal(locationEventsApi.has('open'), true);
    assert.equal(locationEventsApi.active(), 'GTESTPUZZLE0001');
  });
});

describe('gut tubes', () => {
  test('every tube teleports its traveller out of the far end with the source destination', () => {
    const tubes = Object.entries(data).filter(([, def]) => def.gravityToggle);
    assert.equal(tubes.length, 5);
    for (const [tsid, def] of tubes) {
      const rt = createEventRuntime();
      runLocationEvent(rt, def.events, 'gut_from_bottom', { now: 0, target: true });
      assert.equal(rt.physics.gravity.value, -1, `${def.name}: arriving from Shim Shiri inverts gravity`);
      const fx = runLocationEvent(rt, def.events, 'gut_top', { now: 0, target: true });
      const tp = fx.find((e) => e.type === 'teleport');
      assert.ok(tp?.street && tp.arrive, `${def.name}: top teleport resolves`);
      assert.deepEqual(rt.physics, {}, `${def.name}: gravity resets on the way out`);
      // #997: only Bilicious Blues' source ends ask pc.startedAT; the other four teleport whoever reaches them.
      const again = runLocationEvent(createEventRuntime(), def.events, 'gut_top', { now: 0, target: true });
      assert.equal(again.some((e) => e.type === 'teleport'), tsid !== 'GA9TCL1H7LD37DC', `${def.name}: who rides out the top`);
      assert.equal(tp.via, 'signpost', `${def.name}: the mouth is a road`);
      assert.ok(street(tsid));
    }
  });

  test('a phone flips with its Jump button, and the toasts name it (Greyving Grays chat "stuck", 2026-11-13)', async () => {
    const { puzzleToast } = await import('../public/js/features/puzzles-feature.js?v=ce491dc0');
    const src = readFileSync(join(root, 'public/js/features/puzzles-feature.js'), 'utf8');
    // The phone has no Space key: its Jump button sends TOUCH_JUMP_EVENT (game.js installTouchControls).
    assert.match(src, /window\.addEventListener\(TOUCH_JUMP_EVENT, \(\) => flipGravity\(engine\)\);/);
    // Space on a keyboard (and Up/Down, report #390: gravityFlipKey).
    assert.match(src, /if \(code === 'Space'\) return true;/);
    assert.match(src, /if \(!gravityFlipKey\(e\.code, [\s\S]{0,120}\)\) return;\s*flipGravity\(engine\);/);
    const toasts = Object.values(data).flatMap((def) => [...(def.arrival || []), ...(def.triggers || [])].map((r) => r.toast).filter(Boolean));
    const spaced = toasts.filter((t) => /Space/.test(t));
    assert.ok(spaced.length >= 5);
    for (const t of spaced) {
      assert.equal(puzzleToast(t, false), t);
      assert.doesNotMatch(puzzleToast(t, true), /Space/);
    }
    assert.equal(puzzleToast('Inside the gut, press Space to flip which way is down.', true), 'Inside the gut, tap Jump to flip which way is down.');
  });

  test('Shim Shiri light beams lift into each tube', () => {
    const def = data.GA9BT2I0ILD340S;
    const s = street('GA9BT2I0ILD340S');
    assert.equal(def.triggers.length, 6);
    for (const t of def.triggers) {
      const fx = runLocationEvent(createEventRuntime(), s.events, t.onEnter[0], { now: 0, target: true });
      assert.ok(fx.some((e) => e.type === 'physics' && e.param === 'gravity' && e.value === -1), `${t.id} lifts`);
    }
  });
});

describe('lost puzzle levels (scenes)', async () => {
  const scenes = await import('../public/js/puzzle-scenes.js?v=306892eb');
  const { CONSTELLATION, BEAM_ME_DOWN } = scenes;

  test('Constellation: stars connect only in order, and the first star closes the piggy', () => {
    const run = scenes.createConstellationRun();
    const s = CONSTELLATION.stars;
    assert.equal(scenes.clickConstellation(run, CONSTELLATION, s[3].x, s[3].y).result, 'miss');
    assert.equal(scenes.clickConstellation(run, CONSTELLATION, 5, 5).result, 'empty');
    for (const [i, star] of s.entries()) {
      assert.equal(scenes.clickConstellation(run, CONSTELLATION, star.x + 8, star.y - 8).result, 'connect', `star ${i}`);
    }
    assert.equal(scenes.nextStarIndex(run, CONSTELLATION), 0);
    assert.equal(scenes.clickConstellation(run, CONSTELLATION, s[0].x, s[0].y).result, 'close');
    assert.equal(run.complete, true);
    assert.equal(run.misses, 1);
  });

  test('Constellation: field stars never crowd the piggy and stay in the sky', () => {
    const field = scenes.fieldStars();
    assert.equal(field.length, CONSTELLATION.fieldCount);
    for (const f of field) {
      for (const s of CONSTELLATION.stars) assert.ok(Math.hypot(f.x - s.x, f.y - s.y) >= 28);
      assert.ok(f.y < CONSTELLATION.floorY - 60);
    }
  });

  test('Beam Me Down: the snap\'s quoins hang under their saucers, and beams slow the fall', () => {
    // W264: the street snap's 21 (tests/beam-me-down-987.test.js): one over the first saucer, and one below each beam.
    const quoins = scenes.beamQuoins();
    assert.equal(quoins.length, 21);
    assert.equal(quoins.filter((q) => !scenes.beamAt(BEAM_ME_DOWN, q.x, q.y)).map((q) => q.id).join(), 'b1_1,b1_6,b2_5,b3_5,b4_5');
    assert.equal(scenes.beamAt(BEAM_ME_DOWN, 20, 600), null);
    assert.ok(scenes.beamPhysics(true).gravity < scenes.beamPhysics(false).gravity);
    const last = BEAM_ME_DOWN.saucers.at(-1);
    assert.ok(last.y + 30 + BEAM_ME_DOWN.beamLength < BEAM_ME_DOWN.floorY);
  });

  test('G962: Beam Me Down is Tiny Speck art and soft light, not vectors (full-street snaps, 22 players\' snaps)', async () => {
    const src = readFileSync(join(root, 'public/js/features/puzzle-scenes-feature.js'), 'utf8');
    const body = src.slice(src.indexOf('function buildBeamMeDown('), src.indexOf('\nfunction ', src.indexOf('function buildBeamMeDown(') + 10));
    // The flat trapezoid beams, the one tinted fluffy start cloud and the cloud_fluffy floor over a rect are gone.
    assert.doesNotMatch(body, /\.poly\(|cloudBank\(|'cloud_fluffy_1', \(scene\.startCloud/);
    assert.match(body, /beamConeTexture\(PIXI, scene\)/);
    assert.match(body, /beamLanding\(PIXI, root, scene\)/);
    assert.match(body, /ufo_1\.webp/);
    const { BEAM_ART } = await import('../public/js/features/puzzle-scenes-feature.js?v=13f6089f');
    for (const n of BEAM_ART.clouds) assert.ok(existsSync(join(root, `public/assets/decos/groddle/${n}.webp`)), n);
    assert.ok(existsSync(join(root, 'public', BEAM_ART.door)));
    assert.ok(existsSync(join(root, `public/assets/decos/groddle/${BEAM_ART.plank}.webp`)));
    // The door is drawn from the CC0 sprite on this scene (Constellation keeps its own door).
    const door = src.slice(src.indexOf('function exitDoor('), src.indexOf("  } else {", src.indexOf('function exitDoor(')));
    assert.match(door, /scene\.id === 'beam_me_down'[\s\S]*BEAM_ART\.door[\s\S]*BEAM_ART\.doorTint[\s\S]*'EXIT'/);
    // The soft cone is drawn to beamAt's own widths, feathered past them, and fades downward.
    const cone = src.slice(src.indexOf('function beamConeTexture('), src.indexOf('\nfunction ', src.indexOf('function beamConeTexture(') + 10));
    assert.match(cone, /scene\.beamTop \+ \(scene\.beamBottom - scene\.beamTop\) \* t/);
    assert.match(cone, /\(1 - t\) \*\* 1\.4/);
    // The EXIT stands at the far right, against the right bank, as the street snaps show (868 of 900).
    // #987: the scene is the snap's 900 px, so the door stands where the snap has it.
    assert.ok(BEAM_ME_DOWN.exit.x / BEAM_ME_DOWN.width > 0.9 && BEAM_ME_DOWN.exit.x <= BEAM_ME_DOWN.width - 30);
    assert.equal(BEAM_ME_DOWN.exit.y, BEAM_ME_DOWN.floorY);
  });

  test('scene tsids never look like street tsids; saves drop unknown scenes', () => {
    assert.equal(scenes.isPuzzleSceneTsid(scenes.sceneTsid('beam_me_down')), true);
    assert.equal(scenes.sceneIdFromTsid(scenes.sceneTsid('constellation')), 'constellation');
    assert.deepEqual(scenes.normalizeSceneSave({ done: { constellation: 2, nope: 1 }, returnTo: { tsid: 'GX', x: 3 } }), {
      done: { constellation: 2 },
      returnTo: { tsid: 'GX', x: 3, y: 0 },
    });
  });
});

describe('report 136: Blooian\'s discs show the path that is open', () => {
  const street = JSON.parse(readFileSync(join(import.meta.dirname, '../public/assets/streets/GHVP8TCLT40336S.json'), 'utf8'));
  const decos = new Map(street.layers.flatMap((l) => l.decos || []).filter((d) => d.id).map((d) => [d.id, d]));
  const plats = new Map(street.platforms.map((p) => [p.id, p]));

  /** The event's shown disc art and the long sloped floor it switches on. */
  function state(event) {
    const actions = street.events[event];
    const art = actions.filter((a) => a.type === 'deco_show').map((a) => decos.get(a.deco)).find((d) => d?.sprite === 'circle_cutout_02_arbito1');
    const floor = actions.filter((a) => a.type === 'plat' && a.pc_perm === -1).map((a) => plats.get(a.plat))
      .sort((a, b) => Math.abs(b.y2 - b.y1) - Math.abs(a.y2 - a.y1))[0];
    return { art, risesRight: floor.y2 < floor.y1 };
  }

  test('the art rises to the right unflipped (circle_cutout_02), so a floor that rises shows unflipped', () => {
    for (const event of ['depn_swch_2_v_2', 'depn_swch_2_v_3', 'depn_swch_4_v_2', 'depn_swch_4_v_3']) {
      const { art, risesRight } = state(event);
      assert.ok(art, event);
      assert.equal(Boolean(art.flip), !risesRight, event);
    }
  });

  test('each twin gets its XML id by z as well as sprite and spot', () => {
    assert.match(readFileSync(join(import.meta.dirname, '../build-street-events.mjs'), 'utf8'), /d\.x === src\.x && d\.y === src\.y && d\.z === src\.z && !d\.id/);
    const xmlPath = join(import.meta.dirname, '../../streets/mnt/stos/location_data/GHVP8TCLT40336S.xml');
    if (!existsSync(xmlPath)) return;
    const xml = readFileSync(xmlPath, 'utf8');
    for (const [id, deco] of decos) {
      if (!id.startsWith('circle_cutout')) continue;
      const body = new RegExp(`<object id="${id}">([\\s\\S]*?)</object>`).exec(xml)[1];
      assert.equal(Number(/<int id="z">(-?\d+)/.exec(body)[1]), deco.z, id);
      assert.equal(/<bool id="h_flip">true/.test(body), Boolean(deco.flip), id);
    }
  });
});

describe('report 184: every colour level has its exit door', () => {
  const LEVELS = ['GHVCKEPHO403BN5', 'GHVOD0F3T403694', 'GHVP6H0KT403N8A', 'GHVP7QOKT403F5Q', 'GHVP8TCLT40336S', 'GHVQMS17V813FN7', 'GHVDKQ2O6S23LVJ'];
  /** The door a player can use once the feature has prepared the street (js/doors.js visibleDoors: not hidden). */
  const usable = (tsid) => {
    const st = street(tsid);
    showExitDoor(st, data[tsid]);
    return { st, doors: st.doors.filter((d) => !d.hidden) };
  };

  test('the seven levels finish at a door, and each has one a player can use', () => {
    assert.deepEqual(Object.keys(data).filter((t) => data[t].exit?.door === true).sort(), [...LEVELS].sort());
    for (const tsid of LEVELS) {
      const { st, doors } = usable(tsid);
      assert.equal(st.doors.length, 1, data[tsid].name);
      assert.equal(doors.length, 1, `${data[tsid].name} has a door to finish at`);
      assert.equal(doors[0].sprite, 'door_asset_stairs_up_basic', data[tsid].name);
    }
  });

  test('Amberlyza is the only one whose door the source switches off, and only that door is put back', () => {
    const off = LEVELS.filter((tsid) => street(tsid).doors[0].hidden === true);
    assert.deepEqual(off, ['GHVDKQ2O6S23LVJ']);
    assert.deepEqual(LEVELS.filter((tsid) => data[tsid].exit.show), ['GHVDKQ2O6S23LVJ']);
    const exit = raw.streets.GHVDKQ2O6S23LVJ.exit;
    assert.equal(exit.show, 'door_1340742449389');
    assert.match(exit.showWhy, /connect\.hidden true/);
    const st = street('GHVDKQ2O6S23LVJ');
    assert.equal(showExitDoor(st, data.GHVDKQ2O6S23LVJ), true);
    assert.equal(showExitDoor(st, data.GHVDKQ2O6S23LVJ), false, 'already shown');
    const door = st.doors[0];
    assert.deepEqual([door.x, door.y, door.w, door.h, door.hidden], [6707, 313, 60, 93, false]);
    // It stands on the solid top ledge past the last ladder (plat_1340657276605, source x 3249..3355).
    const ox = -st.bounds.l;
    const oy = -st.bounds.t;
    const ledge = st.platforms.find((pl) => pl.id === 'plat_1340657276605');
    assert.ok(ledge.x1 + ox < door.x && door.x < ledge.x2 + ox && ledge.pc_perm === -1);
    assert.ok(Math.abs((ledge.y1 + ledge.y2) / 2 + oy - door.y) <= 2);
    // No street event shows a door: the script cannot do it.
    assert.ok(!JSON.stringify(st.events).includes('door'));
  });

  test('a door is only shown where an entry names it', () => {
    const st = { doors: [{ id: 'a', hidden: true }, { id: 'b', hidden: true }] };
    assert.equal(showExitDoor(st, { exit: { door: true } }), false);
    assert.equal(showExitDoor(st, { exit: { door: true, show: 'zz' } }), false);
    assert.equal(showExitDoor(st, { exit: { x: 1, y: 2, show: 'a' } }), false, 'not a door exit');
    assert.equal(showExitDoor(st, { exit: { door: true, show: 'b' } }), true);
    assert.deepEqual(st.doors.map((d) => d.hidden), [true, false]);
    assert.equal(showExitDoor(null, null), false);
  });

  test('the feature prepares the street before the doors are built', () => {
    const src = readFileSync(join(root, 'public/js/features/puzzles-feature.js'), 'utf8');
    assert.match(src, /function patchStreet\(street\) \{[\s\S]{0,400}showExitDoor\(street, def\);/);
    assert.match(src, /prepareStreet\(street\) \{\s*patchStreet\(street\);/);
    assert.match(readFileSync(join(root, 'public/js/doors.js'), 'utf8'), /return \(street\?\.doors \|\| \[\]\)\.filter\(\(door\) => door && !door\.hidden\);/);
  });
});

describe('report 185: every gravity pad of Purplysa fires where the avatar stands on it', () => {
  const TSID = 'GHVP7QOKT403F5Q';
  const st = street(TSID);
  const ox = -st.bounds.l;
  const oy = -st.bounds.t;
  const BODY = 34; // the avatar's height at the colour levels' scale (puzzles-feature BODY_H)
  const pads = data[TSID].triggers.filter((t) => t.id.startsWith('pad_'));
  const decos = st.layers.flatMap((l) => l.decos || []).filter((d) => d.sprite === 'hover_platform');
  const decoOf = (t) => decos.find((d) => d.id.endsWith(t.id.slice(-4)));
  /** Screen y of the platforms over screen x that hold the avatar from that side (pc_perm -1 from above, 1 from below). */
  const linesAt = (x, perm) => st.platforms
    .filter((p) => p.pc_perm === perm && Math.min(p.x1, p.x2) + ox <= x && x <= Math.max(p.x1, p.x2) + ox)
    .map((p) => p.y1 + oy + ((x - (p.x1 + ox)) / ((p.x2 - p.x1) || 1)) * (p.y2 - p.y1))
    .sort((a, b) => a - b);

  test('each of the 19 pad decos has one box, at its own x', () => {
    assert.equal(decos.length, 19);
    assert.equal(pads.length, 19);
    for (const t of pads) {
      const d = decoOf(t);
      assert.ok(d, t.id);
      assert.equal(t.x, d.x + ox, t.id);
      assert.equal(d.r === -180 || d.r === 180, t.id.startsWith('pad_ceiling'), `${t.id} hangs or stands`);
    }
  });

  test('a floor pad\'s box holds the avatar standing on the floor its art stands on', () => {
    const floors = {};
    for (const t of pads.filter((p) => p.id.startsWith('pad_floor'))) {
      const d = decoOf(t);
      // The art sinks 29 to 42 px into its floor: the floor is the lowest line above the sprite's bottom edge.
      const floor = linesAt(t.x, -1).filter((y) => y <= d.y + oy).pop();
      floors[t.id] = Math.round(floor);
      assert.ok(d.y + oy - floor >= 29 && d.y + oy - floor <= 42, `${t.id}: art bottom ${d.y + oy}, floor ${floor}`);
      for (const dy of [-2, 0, 2]) assert.equal(triggerHit(t, t.x, floor + dy), true, `${t.id} at its floor ${floor}${dy ? ` ${dy}` : ''}`);
      for (const dx of [-20, 20]) assert.equal(triggerHit(t, t.x + dx, floor), true, `${t.id} ${dx} px off centre`);
      assert.equal(t.y, Math.round(floor) + 4, `${t.id}: the box sits on its floor (the measure of the other pads)`);
      assert.deepEqual([t.w, t.h], [56, 34], t.id);
    }
    // Report #185's pad was measured to the underside of its block (pc_perm 1, y 456), not its top (424).
    assert.equal(floors.pad_floor_7465, 424);
    assert.deepEqual(linesAt(4687, 1).filter((y) => y > 424 && y < 500), [456]);
    // Report #185's second pad was measured to its block's underside too (pc_perm 1, y 484), not its top (439).
    assert.equal(floors.pad_floor_7464, 439);
    assert.deepEqual(linesAt(3376, 1).filter((y) => y > 439 && y < 500), [484]);
    // Its block lies under the crystals (icicles_8): the float up goes past them only by stepping right,
    // where the block runs on beyond their right end.
    const crystals = data[TSID].triggers.find((c) => c.id === 'icicles_8');
    const pad7464 = pads.find((t) => t.id === 'pad_floor_7464');
    assert.ok(Math.abs(crystals.x - pad7464.x) <= 2, 'the crystals hang over the pad');
    assert.equal(439 - (crystals.y + 4), 97, 'with 97 px between the block and the crystals');
    const block = st.platforms.find((p) => p.id === 'plat_1337125697387');
    assert.ok(Math.max(block.x1, block.x2) + ox > crystals.x + crystals.w / 2, 'the block runs on past the crystals');
    assert.doesNotMatch(raw.streets[TSID].triggers.find((c) => c.id === 'pad_floor_7464').why, /Known wrong/);
    // Nothing hangs over it: the way up from the U-shaped block is clear to the ceiling.
    const over = data[TSID].triggers.filter((c) => c.respawn && Math.abs(c.x - 4687) <= c.w / 2 + 28 && c.y < 424);
    assert.deepEqual(over.map((c) => c.id), []);
  });

  test('a ceiling pad\'s box holds the avatar hanging from the ceiling its art hangs from', () => {
    for (const t of pads.filter((p) => p.id.startsWith('pad_ceiling'))) {
      const d = decoOf(t);
      // The art's top edge is up in the rock: the ceiling is the first line under it.
      const ceiling = linesAt(t.x, 1).find((y) => y >= d.y + oy);
      assert.ok(ceiling - (d.y + oy) <= 65, `${t.id}: art top ${d.y + oy}, ceiling ${ceiling}`);
      assert.equal(triggerHit(t, t.x, ceiling + BODY, BODY), true, `${t.id} with its head at ${ceiling}`);
      assert.equal(triggerHit(t, t.x, ceiling + BODY + 30, BODY), true, `${t.id} still rising`);
    }
  });

  test('pads fire by their box alone: no event of the level gates them on a flag', () => {
    for (const n of [1, 2, 3]) {
      for (const name of [`part${n}_gravity_off`, `part${n}_gravity_on`]) {
        assert.ok(st.events[name].every((a) => a.type === 'physics' || a.type === 'event'), name);
      }
    }
    assert.deepEqual(pads.map((t) => t.onEnter.length), Array(19).fill(1));
  });
});

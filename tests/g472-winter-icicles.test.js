/**
 * G472: Winter Walk's big icicles fall when you walk under them and stand in the snow as pillars
 * (js/winter-icicles.js, features/rebuilt-rooms-feature.js), as the recording 2Xko9Hy-cLE shows
 * at 1:25-1:29.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reachStreet } from '../public/js/builder/reach-graph.js?v=f932e235';
import {
  ICICLE_CHIME,
  ICICLE_CHIME_VERB,
  ICICLE_FALL_MS,
  ICICLE_PILLAR_SPRITE,
  ICICLE_RISE,
  ICICLE_SOUND,
  ICICLE_TRIGGER_HALF,
  createIcicleState,
  fallProgress,
  fallenIcicle,
  icicleSummary,
  icicleTapBox,
  icicleTappable,
  stepIcicles,
  underIcicle,
} from '../public/js/winter-icicles.js?v=5d9616ef';
import { GLITCH_ONE_CLICK, oneClickChoice } from '../public/js/world-context-menu.js?v=d1379fcd';
import { rebuiltRoomsFeature, tapIcicle } from '../public/js/features/rebuilt-rooms-feature.js?v=24c4a9cf';
import { WINTER_WALK_FLOOR_Y, WINTER_WALK_ICICLES, WINTER_WALK_PILLARS, winterWalkFloorAt, winterWalkStreet } from '../public/js/winter-walk-streets.js?v=c04353fc';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const WF = WINTER_WALK_FLOOR_Y;

describe('G472 falling icicles: rules', () => {
  it('fall when the avatar stands on the floor under one (about 70 px either side), not from above or far off', () => {
    const ic = WINTER_WALK_ICICLES[0];
    assert.equal(ICICLE_TRIGGER_HALF, 70);
    assert.equal(underIcicle(ic, { x: ic.x - 70, y: WF }, WF), true);
    assert.equal(underIcicle(ic, { x: ic.x + 40, y: WF - 10 }, WF), true);
    assert.equal(underIcicle(ic, { x: ic.x - 90, y: WF }, WF), false);
    assert.equal(underIcicle(ic, { x: ic.x, y: WF - 120 }, WF), false, 'jumping past high up does not');
    assert.equal(underIcicle(ic, null, WF), false);
  });

  it('drop in a quarter second, eased in, land once and stay down', () => {
    const s = createIcicleState(WINTER_WALK_ICICLES.length);
    const ic = WINTER_WALK_ICICLES[2];
    const feet = { x: ic.x, y: WF };
    assert.deepEqual(stepIcicles(s, WINTER_WALK_ICICLES, feet, WF, 1000), { started: [2], landed: [] });
    assert.ok(ICICLE_FALL_MS <= 300);
    assert.equal(fallProgress(s, 2, 1000), 0);
    assert.ok(fallProgress(s, 2, 1000 + ICICLE_FALL_MS / 2) < 0.5, 'gathering speed');
    assert.deepEqual(stepIcicles(s, WINTER_WALK_ICICLES, feet, WF, 1000 + ICICLE_FALL_MS), { started: [], landed: [2] });
    assert.equal(fallProgress(s, 2, 9e9), 1);
    assert.deepEqual(stepIcicles(s, WINTER_WALK_ICICLES, feet, WF, 9e9), { started: [], landed: [] });
    assert.equal(icicleSummary(s), '1:hang,2:hang,3:down,4:hang,5:hang');
  });

  it('the rule\'s own landing: one hop off the floor, the tallest to the top of the range', () => {
    assert.equal(fallenIcicle({ x: 0, h: 240 }, WF).rise, ICICLE_RISE.max);
    assert.equal(fallenIcicle({ x: 0, h: 100 }, WF).rise, ICICLE_RISE.min);
  });

  it('2026-12-29: on the measured walk each lands where Cleops\' pictures show it, its cap a hop from the floor, the icicle beside it or a ledge', () => {
    const street = winterWalkStreet();
    const lines = [...street.platforms.map((p) => ({ x1: p.x1, x2: p.x2, y: Math.min(p.y1, p.y2) })), ...WINTER_WALK_ICICLES.map((ic) => ic.stand)];
    for (const ic of WINTER_WALK_ICICLES) {
      const f = ic.stand;
      assert.ok(f.x1 < ic.x && f.x2 > ic.x && f.x2 - f.x1 >= 80, `${ic.id}: a cap wide enough to land on`);
      assert.ok(f.y < winterWalkFloorAt(ic.x), `${ic.id} stands over the floor`);
      assert.ok(ic.drop > 0);
      // Something within one remake hop (137 px up, 150 across) under or level with it.
      const from = lines.filter((l) => l !== f && l.y >= f.y && l.y - f.y <= 136 && l.x1 - f.x2 <= 150 && f.x1 - l.x2 <= 150);
      assert.ok(from.length, `${ic.id}: one hop from something`);
    }
  });
});

describe('G472 falling icicles: reach', () => {
  it('every fallen icicle is reached from the floor, and nothing strands the player', () => {
    const street = winterWalkStreet();
    WINTER_WALK_ICICLES.forEach((ic, i) => {
      const f = ic.stand;
      street.platforms.push({ id: `plat_ww_fallen_icicle_${i + 1}`, x1: f.x1, y1: f.y, x2: f.x2, y2: f.y, pc_perm: -1 });
    });
    const r = reachStreet(street, [{ x: -2875, y: WF - 4, from: 'start' }]);
    assert.ok(r.arrivals.every((a) => a.stands));
    for (let i = 1; i <= WINTER_WALK_ICICLES.length; i += 1) {
      const runs = r.surfaces.filter((s) => s.line === `plat_ww_fallen_icicle_${i}`);
      assert.ok(runs.length && runs.every((s) => s.reached), `fallen icicle ${i}`);
    }
    for (let i = 1; i <= WINTER_WALK_PILLARS.length; i += 1) {
      assert.ok(r.surfaces.filter((s) => s.line === `plat_ww_pillar_${i}`).every((s) => s.reached), `pillar ${i}`);
    }
    assert.deepEqual(r.traps, []);
  });
});

describe('G472 falling icicles: art, sound and wiring', () => {
  it('stand as the walk\'s pillar art and play Tiny Speck\'s own ice recording', () => {
    assert.equal(ICICLE_PILLAR_SPRITE, 'icicle_1b_al1');
    const manifest = new Set(JSON.parse(readFileSync(join(pub, 'assets/decos/manifest.json'), 'utf8')));
    assert.ok(manifest.has(ICICLE_PILLAR_SPRITE));
    const keys = JSON.parse(readFileSync(join(pub, 'assets/content/sound-keys.json'), 'utf8'));
    const row = (keys.keys || keys)[ICICLE_SOUND];
    assert.equal(row.origin, 'archiveorg-sfx');
    assert.ok(existsSync(join(pub, row.file)));
  });

  it('the walk names the icicles it drops, and no longer says they hang still', () => {
    const walk = winterWalkStreet();
    const ids = walk.layers.flatMap((l) => l.decos).map((d) => d.id).filter((id) => /^walk_icicle_/.test(id || ''));
    assert.deepEqual(ids, WINTER_WALK_ICICLES.map((_, i) => `walk_icicle_${i + 1}`));
    assert.match(walk.why.notBuilt, /G472/);
    assert.doesNotMatch(walk.why.notBuilt, /Tapping the icicles down/);
    const feature = readFileSync(join(pub, 'js/features/rebuilt-rooms-feature.js'), 'utf8');
    assert.match(feature, /tickIcicles\(engine, now\)/);
    assert.match(feature, /plat_ww_fallen_icicle_/);
  });
});

describe('G1203: tap a hanging icicle and it chimes (an invention)', () => {
  it('the chime is Tiny Speck\'s own icicle note, the one Lotha Harte\'s highest icicle plays', () => {
    assert.equal(ICICLE_CHIME, 'WM_E2');
    const keys = JSON.parse(readFileSync(join(pub, 'assets/content/sound-keys.json'), 'utf8'));
    const flat = JSON.stringify(keys);
    assert.ok(flat.includes('"WM_E2"'), 'in the sound library');
    assert.ok(existsSync(join(pub, 'assets/audio/sfx/WM_E2.mp3')));
    assert.match(readFileSync(join(pub, 'js/street-toys.js'), 'utf8'), /WM_E2/);
  });

  it('only a hanging icicle chimes, and the tap is a one-click from anywhere', () => {
    const state = createIcicleState(2);
    assert.equal(icicleTappable(state, 0), true);
    state.stage[0] = 'fall';
    assert.equal(icicleTappable(state, 0), false);
    state.stage[0] = 'down';
    assert.equal(icicleTappable(state, 0), false);
    const box = icicleTapBox(100, 200, 150);
    assert.ok(box.w >= 48 && box.h === 150 && box.x === 100 && box.y === 200);
    assert.equal(GLITCH_ONE_CLICK.clickable_broadcaster.verb, ICICLE_CHIME_VERB.id);
    const target = { featureId: 'rebuilt-rooms', classId: 'clickable_broadcaster', winterIcicle: 0 };
    assert.deepEqual(rebuiltRoomsFeature.verbsFor(target), [ICICLE_CHIME_VERB]);
    assert.equal(oneClickChoice(target, rebuiltRoomsFeature.verbsFor(target)).kind, 'run');
    assert.equal(rebuiltRoomsFeature.verbsFor({ featureId: 'street-toys', classId: 'clickable_broadcaster' }), null);
  });

  it('a tap plays the chime and leaves the icicle hanging; a fallen one stays quiet', () => {
    const played = [];
    const data = {};
    const engine = { setData: (k, v) => { data[k] = v; }, playSound: (k) => played.push(k), streetTsid: 'none', unregister: () => {} };
    rebuiltRoomsFeature.onStreetEnter({ tsid: 'GIFH2AKJ5I735SV' }, engine);
    assert.equal(tapIcicle(engine, 2), true);
    assert.deepEqual(played, ['WM_E2']);
    assert.equal(data.winterIcicleChimes, 1);
    assert.match(data.winterIcicles, /^1:hang,2:hang,3:hang/);
    assert.equal(rebuiltRoomsFeature.runVerb({ featureId: 'rebuilt-rooms', winterIcicle: 1 }, 'click_broadcast', engine), true);
    assert.equal(played.length, 2);
    rebuiltRoomsFeature.onStreetClear(engine);
    assert.equal(tapIcicle(engine, 2), false, 'off the walk');
  });

  it('the far three pillars hang until you come back from Winter Haven, then stand with their caps in the street (Austin 2026-12-29)', () => {
    const street = winterWalkStreet();
    const run = (stage, platforms) => {
      const data = {};
      const views = new Map(WINTER_WALK_PILLARS.map((p) => [p.id, { y: 150 }]));
      const engine = { setData: (k, v) => { data[k] = v; }, streetTsid: 'GIFH2AKJ5I735SV', canvas: { dataset: { winterWalkStage: stage } }, platforms, decoViews: views, unregister: () => {} };
      rebuiltRoomsFeature.onStreetEnter({ tsid: 'GIFH2AKJ5I735SV' }, engine);
      rebuiltRoomsFeature.onTick(16, 1000, engine);
      rebuiltRoomsFeature.onTick(16, 1016, engine);
      return { data, views, platforms };
    };
    const pillarIds = WINTER_WALK_PILLARS.map((p, i) => `plat_ww_pillar_${i + 1}`);
    const toScreen = (p) => ({ ...p, x1: p.x1 - street.bounds.l, x2: p.x2 - street.bounds.l, y1: p.y1 - street.bounds.t, y2: p.y2 - street.bounds.t });
    const out = run('surface', street.platforms.map(toScreen));
    assert.equal(out.data.winterPillars, 'hang');
    assert.ok(!out.platforms.some((p) => pillarIds.includes(p.id)), 'no caps to stand on while they hang');
    for (const p of WINTER_WALK_PILLARS) assert.equal(out.views.get(p.id).y, 150);
    // Coming back the street is built again with its caps; were one missing, it is put back where the street has it.
    const fresh = street.platforms.map(toScreen);
    const home = run('return', fresh.filter((p) => p.id !== 'plat_ww_pillar_2'));
    assert.equal(home.data.winterPillars, 'stand');
    for (const [i, p] of WINTER_WALK_PILLARS.entries()) {
      assert.equal(home.views.get(p.id).y, 150 + p.drop, `${p.id} drops`);
      const cap = home.platforms.find((q) => q.id === pillarIds[i]);
      const want = fresh.find((q) => q.id === pillarIds[i]);
      assert.deepEqual([cap.x1, cap.y1, cap.x2, cap.y2], [want.x1, want.y1, want.x2, want.y2]);
    }
    // While you are in the haven, nothing on the walk takes the caps away before the way home is set up.
    assert.equal(run('haven', street.platforms.map(toScreen)).data.winterPillars, 'stand');
    rebuiltRoomsFeature.onStreetClear({ setData: () => {}, unregister: () => {} });
  });
});

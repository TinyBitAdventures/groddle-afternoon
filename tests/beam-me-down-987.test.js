/**
 * Report #987: Beam Me Down felt near impossible with no way back to the top, and in
 * Radial Heights chasing the bonus quoins over the exit cloud walked you out of the course.
 * - Beam Me Down is laid out as the full-street snaps show it (4 saucers over 900 px, the snaps' 10
 *   quoins), with the landing's "Back to Top": the hollow in the left bank takes you back up.
 * - Every Paradise course's way out (game.js spawnParadiseExit: Cloud Rings, Radial Heights, Starlit
 *   Night, Slip 'N Slide and the js/paradise-courses.js courses) is taken by a click or Enter, as
 *   Glitch's instance_exit signpost and door were (main.js 1070-1080, 1172-1180), never by walking
 *   within 74 px of it.
 * On main: no backToTop, 7 saucers over 1400 px, and the walk-in exit (all 6 fail).
 * Run: node --test tests/beam-me-down-987.test.js
 */
import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

function stub() {
  const t = function () {};
  return new Proxy(t, {
    get(o, k) {
      if (k === 'then') return undefined;
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () {};
      if (typeof k === 'symbol') return o[k];
      if (!(k in o)) o[k] = stub();
      return o[k];
    },
    set(o, k, v) {
      o[k] = v;
      return true;
    },
    apply: () => stub(),
    construct: (o, args) => {
      const s = stub();
      const a = args[0];
      if (a && typeof a === 'object') for (const k of Object.keys(a)) s[k] = a[k];
      return s;
    },
  });
}
globalThis.PIXI = stub();
globalThis.Image = class { constructor() { this.width = 40; this.height = 30; } addEventListener() {} };
globalThis.document = { createElement: () => stub() };

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const scenes = await import('../public/js/puzzle-scenes.js?v=306892eb');
const { BEAM_ME_DOWN, beamAt, beamQuoins } = scenes;
const { puzzleScenesFeature } = await import('../public/js/features/puzzle-scenes-feature.js?v=534bcb08');
const { getVerbsFor } = await import('../public/content.js?v=f9555841');
const { GLITCH_ONE_CLICK_DOORS, oneClickChoice } = await import('../public/js/world-context-menu.js?v=d1379fcd');

function makeEngine() {
  const e = {
    PIXI: globalThis.PIXI,
    started: true,
    streetTsid: 'GLI2V0UN7RD1T2J',
    player: { x: 120, y: -40, baseScale: 1 },
    entityLayer: stub(),
    pc: {},
    inv: { paradise_ticket_beam_me_down: 1 },
    data: {},
    toasts: [],
    in: false,
    sceneTsid: '',
    param: () => '',
    busy: () => false,
    inScene: () => e.in,
    enterScene(o) { e.in = true; e.sceneTsid = o.tsid; },
    async enter() { e.in = false; e.sceneTsid = ''; },
    transientInstance: () => e.in,
    activateParadiseTicket: (id, start) => start(),
    achievement() {},
    award() {},
    pushActivity() {},
    updateHud() {},
    register: (t) => t,
    unregister() {},
    toast(t) { e.toasts.push(t); },
    save() {},
    snapCamera() {},
    setData: (k, v) => { e.data[k] = v; },
    closeMap() {},
    prompt: () => 'p1',
    removePrompt() {},
    query: () => null,
  };
  return e;
}

describe('#987 Beam Me Down, as the street snaps lay it out', () => {
  it('four saucers over a 900 px course, and the snap\'s 21 quoins (W264) down the fall', () => {
    assert.equal(BEAM_ME_DOWN.width, 900);
    assert.equal(BEAM_ME_DOWN.saucers.length, 4);
    const q = beamQuoins(BEAM_ME_DOWN);
    assert.equal(q.length, 21);
    assert.equal(q[0].id, 'b1_1');
    assert.ok(q[0].y > BEAM_ME_DOWN.spawn.y && q[0].y < BEAM_ME_DOWN.saucers[0].y, 'the first is over the first saucer, on the way in');
    for (const c of q.slice(1)) assert.ok(c.y > BEAM_ME_DOWN.saucers[Number(c.id[1]) - 1].y && c.y < BEAM_ME_DOWN.floorY, c.id);
    // Besides it, only the last of each saucer hangs past its beam, on the way to the next or to the landing.
    assert.deepEqual(q.filter((c) => !beamAt(BEAM_ME_DOWN, c.x, c.y)).map((c) => c.id), ['b1_1', 'b1_6', 'b2_5', 'b3_5', 'b4_5']);
  });

  it('has a Back to Top on the landing: the left bank\'s hollow, with its sign', () => {
    const b = BEAM_ME_DOWN.backToTop;
    assert.ok(b, 'no way back up');
    assert.equal(b.label, 'Back to Top');
    assert.equal(b.y, BEAM_ME_DOWN.floorY);
    assert.ok(b.x < 160 && b.sign.x > b.x && b.sign.x < BEAM_ME_DOWN.width / 2);
    assert.ok(Math.abs(BEAM_ME_DOWN.exit.x - b.x) > 600, 'the EXIT is at the other end');
  });

  it('walking into the hollow after landing takes you back up to the start cloud, quoins kept', () => {
    mock.timers.enable({ apis: ['Date'], now: 2_000_000 });
    try {
      puzzleScenesFeature.restore({});
      const engine = makeEngine();
      assert.equal(puzzleScenesFeature.runPackVerb('paradise_ticket_beam_me_down', 'activate', engine), true);
      const p = engine.player;
      Object.assign(p, { x: 450, y: BEAM_ME_DOWN.floorY, onGround: true });
      puzzleScenesFeature.onTick(16, Date.now(), engine);
      assert.equal(p.y, BEAM_ME_DOWN.floorY, 'landing in the middle stays on the landing');
      p.x = BEAM_ME_DOWN.backToTop.x;
      puzzleScenesFeature.onTick(16, Date.now(), engine);
      assert.deepEqual({ x: p.x, y: p.y }, BEAM_ME_DOWN.spawn);
      mock.timers.tick(300);
      puzzleScenesFeature.onTick(16, Date.now(), engine);
      assert.equal(engine.data.sceneBackToTop, '1');
      assert.equal(engine.data.sceneStatus, 'complete', 'the landing counted first');
    } finally {
      mock.timers.reset();
    }
  });
});

describe('#987 Paradise ways out take a click, as Glitch\'s did', () => {
  it('game.js never completes a course by walking near its exit', () => {
    const game = read('public/game.js');
    assert.doesNotMatch(game, /paradiseExit\.sprite\.y - player\.y\s*\)\s*<\s*\d+\s*\)\s*\{\s*leaveParadiseAtExit/);
    const calls = [...game.matchAll(/(?<!function )leaveParadiseAtExit\(\)/g)].length;
    assert.equal(calls, 2, 'only the leave verb and the autoplay take it');
    assert.match(game, /classId: 'paradise_exit'/);
    assert.match(game, /target\?\.classId === 'paradise_exit' && verbId === 'leave'/);
  });

  it('a click or Enter on the exit leaves; it is never shut (#131)', () => {
    assert.equal(GLITCH_ONE_CLICK_DOORS.paradise_exit, 'leave');
    const verbs = getVerbsFor({ classId: 'paradise_exit', state: {} }, { pc: {}, inv: {} });
    const choice = oneClickChoice({ classId: 'paradise_exit' }, verbs);
    assert.equal(choice.kind, 'run');
    assert.equal(choice.verb.id, 'leave');
    assert.notEqual(verbs[0].enabled, false);
  });

  it('Radial Heights: no part of the exit cloud under the Qurazies takes you out on touch', () => {
    const street = JSON.parse(read('public/assets/streets/GHFQOLEIHN63P27.json'));
    const cloud = street.platforms.find((p) => p.id === 'plat_1339609697363');
    const src = read('public/game.js');
    const r = Number(/paradiseExit\.sprite\.y - player\.y\s*\)\s*<\s*(\d+)\s*\)\s*\{\s*leaveParadiseAtExit/.exec(src)?.[1] || 0);
    const exit = { x: 500, y: 1645 };
    let auto = 0;
    for (let x = cloud.x1 + 1000; x <= cloud.x2 + 1000; x += 1) if (Math.hypot(exit.x - x, exit.y - (cloud.y1 + 2000)) < r) auto += 1;
    assert.equal(auto, 0);
  });
});

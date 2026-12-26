/**
 * Distant End's way into uutiif: the street's own events (LHVECS766MC3LHP.xml) fired from inferred
 * boxes (js/location-events.js INFERRED_EVENT_BOXES, read off a 2012 film of the walk, lyplj2QqWQg).
 * The walk is stepped through location-events-feature and avatar-step as the game does.
 *
 * Run: node --test tests/distant-end-to-uutiif.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as st from '../public/js/avatar-step.js?v=3ace8bc7';
import { barriersScreen, platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { QURAZY_DAILY_MAX, createQurazyState, eventQurazy, qurazyDayIndex, qurazyFoundToday } from '../public/js/qurazy.js?v=1ef69691';
import { quoinTouches } from '../public/js/quoins.js?v=436447bc';
import { qurazyFeature, qurazyFeatureState, resetQurazyFeatureForTests } from '../public/js/features/qurazy-feature.js?v=e97e49d3';
import { GAME_DAY_MS } from '../public/js/game-day.js?v=7985047b';
import { locationEventsFeature } from '../public/js/features/location-events-feature.js?v=8ff8356a';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const street = JSON.parse(readFileSync(join(root, 'public/assets/streets/GHVECS766MC3LHP.json'), 'utf8'));
const UUTIIF = 'GDOU1UON87E3K2T';
const S = (x, y) => ({ x: x + 500, y: y + 700 }); // world to screen
const FAR = S(-430, -238); // the near shelter's door comes out here
const NEAR = S(450, -40); // Russula Involutii's door comes out here

/** Walks the street: `plan(t, player)` answers { dir, jump, to } each frame. Resolves to what happened. */
function walk(start, plan, { seconds = 60, fps = 60, up = 1, reload = false } = {}) {
  const platforms = platformsScreen(street);
  const barriers = barriersScreen(street);
  const worldW = 1000;
  const worldH = 700;
  const player = { ...start, vx: 0, vy: 0, onGround: true, accelPerc: 0, baseScale: 1 };
  const out = { entered: null, minY: Infinity, scale: 1, maxJump: 0, placed: [], got: 0 };
  const engine = {
    started: true, mode: 'solo', street, streetTsid: street.tsid, platforms, player, data: {},
    transientInstance: () => false, homeContext: () => ({ inHome: false }), param: () => '',
    setData: (k, v) => { engine.data[k] = v; }, busy: () => false,
    // The Qurazy of the light, through the real feature: the coin the game would draw, taken as game.js takes one.
    query: (hook, ...args) => (hook === 'eventQuoin' ? qurazyFeature.eventQuoin(...args) : null),
    quoins: [], save() { out.saved = qurazyFeature.save(); },
    spawnQuoin(spot, typeId) {
      const q = { x: spot.x, y: spot.y - 58, baseY: spot.y - 58, typeId, baseScale: 1 };
      engine.quoins.push(q);
      out.placed.push(q);
      return q;
    },
    toast() {}, pushActivity() {},
    playSound: () => true, travelGate: () => ({ ok: true }),
    enter: async (tsid, spawn) => { out.entered = { tsid, ...spawn }; },
  };
  const wasRandom = Math.random;
  if (reload) qurazyFeature.restore(JSON.parse(JSON.stringify(qurazyFeature.save())));
  qurazyFeature.onStreetEnter(street, engine);
  locationEventsFeature.onStreetEnter(street, engine);
  try {
    const dt = 60 / fps;
    for (let i = 0; i < fps * seconds && !out.entered; i += 1) {
      const t = i / fps;
      locationEventsFeature.onTick(1000 / fps, t * 1000, engine);
      const extra = locationEventsFeature.physics(engine);
      const buff = { ...st.NORMAL_BUFF, ...st.streetPhysicsExtras(extra), speed: extra.speed, jump: extra.jump * up, gravity: extra.gravity };
      const go = plan(t, player) || {};
      if (go.to) Object.assign(player, go.to, { vx: 0, vy: 0 });
      if (go.jump && player.onGround) { player.vy = st.JUMP_SPEED * buff.jump; player.onGround = false; }
      st.steerBody(player, go.dir || 0, buff, dt);
      st.stepAvatar(player, {
        dt, buff, platforms, barriers, worldW, worldH, bodyScale: locationEventsFeature.avatarBodyScale() ?? 1,
        ground: (px, py, vy) => st.avatarGround(platforms, px, py, vy, { street }),
      });
      out.minY = Math.min(out.minY, player.y);
      const coin = engine.quoins[0];
      if (coin && quoinTouches(coin, player.x, player.y, { scale: locationEventsFeature.avatarBodyScale() ?? 1, quoinScale: coin.baseScale })) {
        engine.quoins.length = 0;
        out.got += 1;
      }
      qurazyFeature.onTick(1000 / fps, t * 1000, engine);
      out.t = t;
    }
    out.scale = player.baseScale;
    out.end = { x: Math.round(player.x), y: Math.round(player.y), onGround: player.onGround };
  } finally {
    out.live = qurazyFeature.save().live;
    if (!plan.stay) qurazyFeature.onStreetClear(engine);
    locationEventsFeature.onStreetClear();
    Math.random = wasRandom;
  }
  return out;
}

/** Right to the end of the hill, back under where the light is, then one jump. */
function theWay() {
  let leg = 0;
  return (t, p) => {
    if (leg === 0) { if (p.x < 830) return { dir: 1 }; leg = 1; }
    if (leg === 1) { if (p.x > 565) return { dir: -1 }; leg = 2; }
    if (leg === 2) { if (Math.abs(p.vx) > 0.05 || !p.onGround) return {}; leg = 3; return { jump: true }; }
    return {};
  };
}

describe('Distant End to uutiif', () => {
  it('carries five of the six lost boxes, each firing an event of the street', () => {
    assert.deepEqual(street.eventBoxes.map((b) => b.onEnter.join()), ['big', 'small', 'spawnq', 'fly', 'tp']);
    for (const b of street.eventBoxes) assert.ok(b.inferred && street.events[b.onEnter[0]]);
  });

  for (const fps of [30, 60, 144]) {
    it(`the walk goes up into the sky and on to uutiif (${fps} fps)`, () => {
      const out = walk(FAR, theWay(), { fps });
      assert.equal(out.entered?.tsid, UUTIIF, JSON.stringify(out));
      assert.deepEqual([out.entered.spawnX, out.entered.spawnY], [1665, 345]);
    });
  }

  it('a jump there before the light is on only comes back down', () => {
    let jumped = 0;
    const out = walk(FAR, (t, p) => {
      if (p.x < 565) return { dir: 1 };
      if (p.onGround && jumped < 5) { jumped += 1; return { jump: true }; }
      return {};
    }, { seconds: 40 });
    assert.equal(out.entered, null);
    assert.ok(out.end.onGround, JSON.stringify(out));
  });

  it('tiny on the far shore, your own size again on the near one', () => {
    assert.ok(walk(FAR, () => ({}), { seconds: 1 }).scale < 0.3);
    const back = walk(FAR, (t) => (t > 1 && t < 1.02 ? { to: S(-369, -33) } : {}), { seconds: 2 });
    assert.ok(back.scale > 0.7 && back.scale <= 1, JSON.stringify(back));
    assert.ok(walk(NEAR, () => ({}), { seconds: 1 }).scale > 0.7);
  });

  it('jumping about on the near shore never leaves the street', () => {
    const out = walk(NEAR, (t, p) => ({ dir: Math.floor(t / 5) % 2 ? 1 : -1, jump: p.onGround }), { seconds: 40, up: 1.4 });
    assert.equal(out.entered, null);
    assert.ok(out.minY > 474 - 60, JSON.stringify(out));
  });
});

describe("the Qurazy in the light (spawnq: loc.createItemStack('quoin', 1, 59, -500))", () => {
  const day = qurazyDayIndex(Date.now());
  const fresh = (seed = {}) => { resetQurazyFeatureForTests({ day, ...seed }); qurazyFeature.onStreetEnter(null, { streetTsid: 'GELSEWHERE' }); };

  it('hangs in the light, small as the street draws its items, and the way up takes it once', () => {
    fresh();
    const out = walk(FAR, theWay());
    assert.equal(out.entered?.tsid, UUTIIF);
    assert.equal(out.placed.length, 1);
    const light = street.layers.flatMap((l) => l.decos).find((d) => d.id === 'light_spot_1343941963024');
    assert.ok(Math.abs(out.placed[0].x - light.x) <= 2 && Math.abs(out.placed[0].y - (light.y - light.h / 2)) <= 5, JSON.stringify(out.placed));
    assert.equal(out.placed[0].baseScale, 0.393);
    assert.equal(out.got, 1);
    assert.equal(qurazyFoundToday(qurazyFeatureState()), 1);
  });

  it('coming back, or a reload, never makes a second one that day', async () => {
    fresh();
    assert.equal(walk(FAR, theWay()).got, 1);
    await new Promise(setImmediate); // the trip to uutiif ends
    const again = walk(FAR, theWay());
    assert.deepEqual([again.placed.length, again.got, again.entered?.tsid], [0, 0, UUTIIF], 'the light still comes on and still carries you');
    const after = walk(FAR, theWay(), { reload: true });
    assert.deepEqual([after.placed.length, after.got], [0, 0]);
  });

  it('one you have not taken is there after a reload, once, and gone when you leave without it', () => {
    fresh();
    const lit = (t, p) => (p.x < 830 ? { dir: 1 } : {});
    lit.stay = true;
    const first = walk(FAR, lit, { seconds: 25 });
    assert.equal(first.placed.length, 1);
    assert.ok(first.live, 'kept in the save');
    const back = walk(FAR, theWay(), { reload: true });
    assert.deepEqual([back.placed.length, back.got], [1, 1], 'the same one, not two');
    assert.deepEqual([back.placed[0].x, back.placed[0].y, back.placed[0].baseScale], [first.placed[0].x, first.placed[0].y, 0.393]);
    fresh();
    walk(FAR, (t, p) => (p.x < 830 ? { dir: 1 } : {}), { seconds: 25 });
    assert.equal(walk(FAR, theWay()).placed.length, 0);
  });

  it("counts toward the day's five, and five found elsewhere leave the light empty", () => {
    fresh({ foundToday: { A: QURAZY_DAILY_MAX }, lastFound: { A: day } });
    const out = walk(FAR, theWay());
    assert.deepEqual([out.placed.length, out.entered?.tsid], [0, UUTIIF]);
  });

  it('one a game day for each player, on this street only', () => {
    const now = Date.now();
    const one = createQurazyState();
    const two = createQurazyState();
    const at = { tsid: street.tsid, now };
    assert.equal(eventQurazy(one, at).spawn, true);
    assert.equal(eventQurazy(one, at).reason, 'found_today');
    assert.equal(eventQurazy(createQurazyState(JSON.parse(JSON.stringify(one))), at).reason, 'found_today', 'saved and loaded');
    assert.equal(eventQurazy(one, { ...at, now: now - GAME_DAY_MS }).reason, 'found_today', 'the clock turned back');
    assert.equal(eventQurazy(two, at).spawn, true, 'another character has its own');
    assert.equal(eventQurazy(one, { ...at, now: now + GAME_DAY_MS }).spawn, true);
    assert.equal(eventQurazy(two, { tsid: 'GHFQOLEIHN63P27', now }).reason, 'not_here', 'Radial Heights keeps its own');
  });

  it('from any place in the light there is time to steer to it', () => {
    for (const from of [512, 535, 585, 606]) {
      fresh();
      let leg = 0;
      const out = walk(FAR, (t, p) => {
        if (leg === 0) { if (p.x < 830) return { dir: 1 }; leg = 1; }
        if (leg === 1) { if (p.x > from + 4) return { dir: -1 }; leg = 2; }
        if (leg === 2) { if (Math.abs(p.vx) > 0.05 || !p.onGround) return {}; leg = 3; return { jump: true }; }
        return { dir: Math.abs(p.x - 559) < 4 ? 0 : Math.sign(559 - p.x) };
      });
      assert.equal(out.got, 1, `from ${from}: ${JSON.stringify(out.end)}`);
    }
  });
});

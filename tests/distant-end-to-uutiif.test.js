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
import { locationEventsFeature } from '../public/js/features/location-events-feature.js?v=4bacb86b';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const street = JSON.parse(readFileSync(join(root, 'public/assets/streets/GHVECS766MC3LHP.json'), 'utf8'));
const UUTIIF = 'GDOU1UON87E3K2T';
const S = (x, y) => ({ x: x + 500, y: y + 700 }); // world to screen
const FAR = S(-430, -238); // the near shelter's door comes out here
const NEAR = S(450, -40); // Russula Involutii's door comes out here

/** Walks the street: `plan(t, player)` answers { dir, jump, to } each frame. Resolves to what happened. */
function walk(start, plan, { seconds = 60, fps = 60, up = 1 } = {}) {
  const platforms = platformsScreen(street);
  const barriers = barriersScreen(street);
  const worldW = 1000;
  const worldH = 700;
  const player = { ...start, vx: 0, vy: 0, onGround: true, accelPerc: 0, baseScale: 1 };
  const out = { entered: null, minY: Infinity, scale: 1, maxJump: 0 };
  const engine = {
    started: true, mode: 'solo', street, streetTsid: street.tsid, platforms, player, data: {},
    transientInstance: () => false, homeContext: () => ({ inHome: false }), param: () => '',
    setData: (k, v) => { engine.data[k] = v; }, busy: () => false, query: () => null, toast() {}, pushActivity() {},
    playSound: () => true, travelGate: () => ({ ok: true }),
    enter: async (tsid, spawn) => { out.entered = { tsid, ...spawn }; },
  };
  const wasRandom = Math.random;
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
      out.t = t;
    }
    out.scale = player.baseScale;
    out.end = { x: Math.round(player.x), y: Math.round(player.y), onGround: player.onGround };
  } finally {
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

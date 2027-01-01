import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  INTERP_DELAY_MAX_MS,
  INTERP_DELAY_MS,
  MOVE_EVERY_MS,
  createTrack,
  moveEveryForCrowd,
  pushSample,
  sampleTrack,
} from '../public/js/realtime-client.js?v=53adae5d';
import { enqueueBake } from '../public/js/avatar-compositor.js?v=55f39a94';
import { MAX_ACTIVE_BURSTS, newUrPartyFeature } from '../public/js/features/new-ur-party-feature.js?v=09dd38eb';
import { addItem, createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { EAGER_LOOKUP_MAX, profilesFeature } from '../public/js/features/profiles-feature.js?v=e1f17212';

describe('crowd perf: adaptive move cadence and jitter-tolerant interpolation', () => {
  it('moveEveryForCrowd scales up cadence on crowded streets', () => {
    assert.equal(moveEveryForCrowd(0), MOVE_EVERY_MS);
    assert.equal(moveEveryForCrowd(14), MOVE_EVERY_MS);
    assert.equal(moveEveryForCrowd(15), 140);
    assert.equal(moveEveryForCrowd(24), 140);
    assert.equal(moveEveryForCrowd(25), 175);
    assert.equal(moveEveryForCrowd(50), 175);
  });

  it('serverTs preserves real sample spacing when packets arrive bunched after a stall', () => {
    const track = createTrack({ x: 0, y: 0, dir: 1, anim: 'walk2x' }, 1000);
    // Steady frame at t=1100 (serverTs=5100) establishes clockOffset = -4000.
    pushSample(track, { x: 10, y: 0, dir: 1, anim: 'walk2x' }, 1100, { serverTs: 5100 });
    // Network stall: two server frames (5200 and 5300) arrive bunched at local t=1320 and t=1322.
    pushSample(track, { x: 20, y: 0, dir: 1, anim: 'walk2x' }, 1320, { serverTs: 5200 });
    pushSample(track, { x: 30, y: 0, dir: 1, anim: 'walk2x' }, 1322, { serverTs: 5300 });
    const s = track.samples;
    const gap = s[s.length - 1].t - s[s.length - 2].t;
    assert.ok(gap >= 95 && gap <= 105, `bunched frames kept ~100 ms server spacing instead of collapsing to 2 ms (got ${gap} ms)`);
  });

  it('mid-walk jitter gap (>250 ms) does not inject a fake standing pause sample', () => {
    const track = createTrack({ x: 0, y: 0, dir: 1, anim: 'walk2x' }, 1000);
    pushSample(track, { x: 10, y: 0, dir: 1, anim: 'walk2x' }, 1100);
    // 280 ms server/network hiccup while still walking.
    pushSample(track, { x: 38, y: 0, dir: 1, anim: 'walk2x' }, 1380);
    assert.equal(track.samples.length, 3, 'no duplicate pause sample injected mid-walk');
    assert.ok(track.delayMs > INTERP_DELAY_MS && track.delayMs <= INTERP_DELAY_MAX_MS, `delayMs adapted upward (${track.delayMs})`);
    // At the midpoint of the 280 ms gap, avatar blends smoothly instead of freezing at x=10.
    const mid = sampleTrack(track, 1240 + track.delayMs);
    assert.ok(mid.x > 20 && mid.x < 28, `smooth midpoint x=${mid.x}`);
  });

  it('genuine standing pause still anchors the start of walking', () => {
    const track = createTrack({ x: 0, y: 0, dir: 1, anim: 'stand' }, 0);
    pushSample(track, { x: 8, y: 0, dir: 1, anim: 'walk2x' }, 10000);
    assert.equal(track.samples.length, 3, 'standing pause inserted start anchor');
    assert.equal(track.samples[1].x, 0);
    assert.equal(track.samples[1].t, 10000 - MOVE_EVERY_MS);
  });
});

describe('crowd perf: global single-flight priority bake queue', () => {
  it('runs one bake job at a time and orders by priority then FIFO', async () => {
    let active = 0;
    let maxActive = 0;
    const order = [];
    const makeJob = (name) => async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 4));
      order.push(name);
      active -= 1;
      return name;
    };
    // First job starts immediately; subsequent jobs queue and sort by priority.
    const p1 = enqueueBake(makeJob('first-remote'), { priority: 1 });
    const p2 = enqueueBake(makeJob('distant-idle'), { priority: 2 });
    const p3 = enqueueBake(makeJob('own-look'), { priority: 0 });
    const p4 = enqueueBake(makeJob('nearby-remote'), { priority: 1 });
    const res = await Promise.all([p1, p2, p3, p4]);
    assert.equal(maxActive, 1, 'never executes two bakes concurrently');
    assert.deepEqual(order, ['first-remote', 'own-look', 'nearby-remote', 'distant-idle']);
    assert.deepEqual(res, ['first-remote', 'distant-idle', 'own-look', 'nearby-remote']);
  });
});

describe('crowd perf: pooled sprite confetti bursts and burst cap', () => {
  it('uses PIXI.Sprite(Texture.WHITE), caps active bursts at MAX_ACTIVE_BURSTS, and pools layers', () => {
    let spritesMade = 0;
    let graphicsMade = 0;
    class FakeContainer {
      constructor() {
        this.children = [];
        this.destroyed = false;
        this.visible = true;
        this.parent = null;
      }
      addChild(c) {
        c.parent = this;
        this.children.push(c);
        return c;
      }
      destroy() {
        this.destroyed = true;
        this.children = [];
      }
    }
    class FakeSprite {
      constructor(tex) {
        spritesMade += 1;
        this.texture = tex;
        this.anchor = { set() {} };
      }
    }
    class FakeGraphics {
      constructor() {
        graphicsMade += 1;
      }
      rect() { return this; }
      fill() { return this; }
    }
    const fxLayer = new FakeContainer();
    const inv = createInventory();
    addItem(inv, 'confetti_popper', 20);
    const engine = {
      PIXI: { Container: FakeContainer, Sprite: FakeSprite, Graphics: FakeGraphics, Texture: { WHITE: { id: 'white' } } },
      fxLayer,
      inv,
      player: { x: 100, y: 200 },
      mode: 'solo',
      setData() {},
      pushActivity() {},
      toast() {},
      playSound() {},
      playEmotion() {},
      achievement() {},
      refreshPack() {},
      save() {},
      query() { return null; },
    };

    newUrPartyFeature._reset();
    newUrPartyFeature.init(engine);
    for (let i = 0; i < MAX_ACTIVE_BURSTS + 4; i += 1) {
      newUrPartyFeature.runPackVerb('confetti_popper', 'new_ur:pop', engine);
    }
    assert.equal(newUrPartyFeature._state().bursts, MAX_ACTIVE_BURSTS, 'active bursts capped at MAX_ACTIVE_BURSTS');
    assert.equal(graphicsMade, 0, 'zero PIXI.Graphics created when PIXI.Sprite + Texture.WHITE available');
    assert.equal(spritesMade, MAX_ACTIVE_BURSTS * 90, 'sprites allocated once and recycled across excess pops');
    newUrPartyFeature.onStreetClear();
    newUrPartyFeature._reset();
  });
});

describe('crowd perf: profiles-feature skips eager lookups on crowded streets', () => {
  it('skips eager lookUpPlayersHere in onTick when street has > EAGER_LOOKUP_MAX players', () => {
    let pageFetches = 0;
    const prevFetch = globalThis.fetch;
    const prevDoc = globalThis.document;
    globalThis.fetch = async (url) => {
      if (String(url).includes('/players/')) pageFetches += 1;
      return { ok: true, status: 200, json: async () => ({ listed: true, url: '/players/ada/', level: 10 }) };
    };
    globalThis.document = { baseURI: 'https://groddle.localhost/play/online/' };
    try {
      const crowd = Array.from({ length: EAGER_LOOKUP_MAX + 5 }, (_, i) => ({ id: 9000 + i, name: `Player${i}` }));
      const engine = {
        mode: 'multiplayer',
        started: true,
        query(k) {
          if (k === 'realtimeClient') return { players: crowd };
          return null;
        },
        setData() {},
        refreshPlayerMenu() {},
        homeContext() { return null; },
      };
      profilesFeature.init(engine);
      profilesFeature.onTick(16, performance.now(), engine);
      assert.equal(pageFetches, 0, 'no eager /players/{id}/page storm on a crowded street');
    } finally {
      globalThis.fetch = prevFetch;
      globalThis.document = prevDoc;
    }
  });
});

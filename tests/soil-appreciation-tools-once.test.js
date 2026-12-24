/**
 * Talking 'bout Soil Appreciation puts its Hoe and Shovel out once (skillquest_sa.js
 * playerEnterCallback: reset() only on a first entry; a return resumes the event script on the
 * same street). What a run took stays taken through Leave and Try again, and the street stays as
 * it was: a tended Patch is still tended, and a dug Dirt Pile gives its Lumps of Earth once.
 * The same fix as EZ Cookin' (#1607, tests/ez-cookin-food-once-1607.test.js).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SOIL_TOOLS } from '../public/js/practice-streets.js?v=35465121';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
class Sprite {
  constructor(texture) {
    this.texture = texture;
    this.scale = { x: 1, y: 1, set: (x, y = x) => { this.scale.x = x; this.scale.y = y; } };
    this.anchor = { set() {} };
    this.visible = true;
    this.destroyed = false;
  }
  play() {}
}
class AnimatedSprite extends Sprite {}
const PIXI = { ImageSource: FakeSource, Texture: FakeTexture, Sprite, AnimatedSprite };
globalThis.PIXI ??= PIXI;
globalThis.Image ??= class { set src(_) {} };
globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: () => ({ getContext: () => ({}) }) };

const { DIRT_PILE_EARTH, STREET_KEY, TAKEN_KEY, leftOf, room } = await import('../public/js/quest-rooms/soil-appreciation.js?v=83d6e9d8');

/** The room's ctx, with a pack that holds `room` more items in all (Infinity: any number). */
function makeCtx(memory, { room: space = Infinity } = {}) {
  const inv = {};
  let free = space;
  const engine = {
    inv,
    saves: 0,
    save() { this.saves++; },
    query: (name, cls, count) => (name === 'packRoom' ? Math.max(0, Math.min(count, free)) : undefined),
    playSound() {},
    toast() {},
    pushActivity() {},
    setData() {},
  };
  return {
    engine,
    PIXI,
    kit: { sheetFrames: () => ({ frames: [] }), icon: () => new Sprite() },
    data: {},
    targets: [],
    add(s) { return s; },
    register(t) { this.targets.push(t); return t; },
    unregister(t) { this.targets = this.targets.filter((x) => x !== t); },
    give(cls, n) { inv[cls] = (inv[cls] || 0) + n; free -= n; },
    count: (cls) => inv[cls] || 0,
    sound() {},
    activity() {},
    memory: (key) => (memory[key] ||= {}),
  };
}

const pickupTargets = (ctx) => ctx.targets.filter((t) => t.practicePickup);
const toolsInPack = (ctx) => SOIL_TOOLS.reduce((n, t) => n + (ctx.engine.inv[t.classTsid] || 0), 0);
function takeAll(ctx) {
  for (const t of pickupTargets(ctx)) room.runVerb(ctx, t, 'pick_up');
}

describe('Soil Appreciation puts its tools out once', () => {
  it('a first entry puts out the Hoe and the Shovel, the weedy Patch and the Dirt Pile', () => {
    const ctx = makeCtx({});
    room.enter(ctx);
    assert.equal(pickupTargets(ctx).length, SOIL_TOOLS.length);
    assert.equal(ctx.data.patch, 'weedy');
    assert.ok(ctx.data.pileTarget, 'the Dirt Pile is there');
    takeAll(ctx);
    assert.equal(ctx.engine.inv.hoe, 1);
    assert.equal(ctx.engine.inv.shovel, 1);
    assert.deepEqual(room.objective(ctx).stats, [['tools', `${SOIL_TOOLS.length}/${SOIL_TOOLS.length}`]]);
  });

  it('after taking both tools, Leave and Try again put out no second Hoe or Shovel', () => {
    const memory = {};
    const first = makeCtx(memory);
    room.enter(first);
    takeAll(first);
    assert.ok(first.engine.saves > 0, 'what was taken is saved with the pack');
    const again = makeCtx(memory);
    room.enter(again);
    assert.equal(pickupTargets(again).length, 0, 'nothing waits on the ground the second time');
    takeAll(again);
    assert.equal(toolsInPack(again), 0);
    assert.deepEqual(room.objective(again).stats, [['tools', `${SOIL_TOOLS.length}/${SOIL_TOOLS.length}`]], 'the tools still count as taken');
  });

  it('a full pack takes nothing, and both tools are still there after Try again', () => {
    const memory = {};
    const full = makeCtx(memory, { room: 0 });
    room.enter(full);
    takeAll(full);
    assert.equal(toolsInPack(full), 0);
    assert.deepEqual(memory[TAKEN_KEY], {});
    const again = makeCtx(memory);
    room.enter(again);
    takeAll(again);
    assert.equal(toolsInPack(again), SOIL_TOOLS.length);
  });

  it('only the tool taken stays gone: the other is still there after Try again', () => {
    const memory = {};
    const one = makeCtx(memory);
    room.enter(one);
    room.runVerb(one, pickupTargets(one)[0], 'pick_up');
    const again = makeCtx(memory);
    room.enter(again);
    assert.equal(pickupTargets(again).length, SOIL_TOOLS.length - 1);
    takeAll(again);
    assert.equal(toolsInPack(one) + toolsInPack(again), SOIL_TOOLS.length, 'between the two runs, each tool exactly once');
  });

  it('the Dirt Pile gives its Lumps of Earth once, and the Patch stays as it was left', () => {
    const memory = {};
    const first = makeCtx(memory);
    room.enter(first);
    takeAll(first);
    assert.equal(room.runVerb(first, first.data.patchTarget, 'tend'), true);
    assert.equal(room.runVerb(first, first.data.pileTarget, 'dig'), true);
    assert.equal(first.engine.inv.earth, DIRT_PILE_EARTH);
    assert.deepEqual(memory[STREET_KEY], { patch: 'tended', dug: true });
    // Back with tools of their own: still no second dig of the pile.
    const again = makeCtx(memory);
    again.engine.inv.hoe = 1;
    again.engine.inv.shovel = 1;
    room.enter(again);
    assert.equal(again.data.patch, 'tended', 'patch_tended stays on the street');
    assert.equal(again.data.dug, true);
    assert.equal(again.data.pileTarget, null, 'no Dirt Pile to dig again');
    assert.equal(again.targets.some((t) => t.classId === 'dirt_pile'), false);
    assert.equal(again.engine.inv.earth || 0, 0);
    assert.equal(room.objective(again).text, 'Now dig the Patch with your Shovel.');
  });

  it('leftOf: a row less what earlier runs took, never below none', () => {
    const hoe = SOIL_TOOLS[0];
    assert.equal(leftOf({}, hoe), 1);
    assert.equal(leftOf({ [hoe.id]: 1 }, hoe), 0);
    assert.equal(leftOf({ [hoe.id]: 9 }, hoe), 0);
    assert.equal(leftOf({ [hoe.id]: 'x' }, hoe), 1);
  });
});

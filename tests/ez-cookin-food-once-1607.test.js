/**
 * #1607: Breezy, EZ Cookin' puts its food out once (skillquest_ezc_v2.js playerEnterCallback:
 * reset() only on a first entry; a return resumes the event script and makes nothing again).
 * What a run took stays taken through Leave and Try again; a stack a full pack left is still
 * there, at what it had left. The quest itself needs only the exit box's flag, as Glitch's did.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EZ_FOOD, EZ_KNIFE_AND_BOARD } from '../public/js/practice-streets.js?v=35465121';
import { TAKEN_KEY, leftOf, room } from '../public/js/quest-rooms/ez-cookin.js?v=beb04107';

const ROWS = [EZ_KNIFE_AND_BOARD, ...EZ_FOOD];
const ALL = ROWS.reduce((n, r) => n + r.count, 0);

class Sprite {
  constructor() {
    this.scale = { x: 1, y: 1, set: (x, y) => { this.scale.x = x; this.scale.y = y; } };
    this.visible = true;
  }
  play() {}
}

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
  const ctx = {
    engine,
    PIXI: { AnimatedSprite: Sprite, Texture: { EMPTY: {} } },
    kit: { sheetFrames: () => ({ frames: [] }), icon: () => new Sprite() },
    data: {},
    targets: [],
    add() {},
    register(t) { this.targets.push(t); return t; },
    unregister(t) { this.targets = this.targets.filter((x) => x !== t); },
    give(cls, n) { inv[cls] = (inv[cls] || 0) + n; free -= n; },
    sound() {},
    activity() {},
    memory: (key) => (memory[key] ||= {}),
  };
  return ctx;
}

const pickupTargets = (ctx) => ctx.targets.filter((t) => t.practicePickup);
const packCount = (ctx) => Object.values(ctx.engine.inv).reduce((n, v) => n + v, 0);
function takeAll(ctx) {
  for (const t of pickupTargets(ctx)) room.runVerb(ctx, t, 'pick_up');
}

describe('#1607 EZ Cookin\' food is put out once', () => {
  it('a first entry puts out the Knife & Board and all seven food stacks', () => {
    const ctx = makeCtx({});
    room.enter(ctx);
    assert.equal(pickupTargets(ctx).length, ROWS.length);
    takeAll(ctx);
    assert.equal(packCount(ctx), ALL);
    assert.equal(ctx.engine.inv.knife_and_board, 1);
    assert.deepEqual(room.objective(ctx).stats, [['food', `${EZ_FOOD.length}/${EZ_FOOD.length}`]]);
  });

  it('after taking everything, Leave and Try again put out nothing more (no food or Knife & Board twice)', () => {
    const memory = {};
    const first = makeCtx(memory);
    room.enter(first);
    takeAll(first);
    assert.ok(first.engine.saves > 0, 'what was taken is saved with the pack');
    const again = makeCtx(memory);
    room.enter(again);
    assert.equal(pickupTargets(again).length, 0, 'nothing waits on the tables the second time');
    takeAll(again);
    assert.equal(packCount(again), 0);
    assert.match(room.objective(again).text, /head right to the EXIT\.$/i);
  });

  it('a full pack takes nothing, and the food is all still there after Try again', () => {
    const memory = {};
    const full = makeCtx(memory, { room: 0 });
    room.enter(full);
    takeAll(full);
    assert.equal(packCount(full), 0);
    assert.deepEqual(memory[TAKEN_KEY], {});
    const again = makeCtx(memory);
    room.enter(again);
    takeAll(again);
    assert.equal(packCount(again), ALL);
  });

  it('a stack a nearly full pack only partly took is still there at what it had left', () => {
    const memory = {};
    const tight = makeCtx(memory, { room: 4 });
    room.enter(tight);
    takeAll(tight);
    assert.equal(packCount(tight), 4);
    const again = makeCtx(memory);
    room.enter(again);
    takeAll(again);
    assert.equal(packCount(tight) + packCount(again), ALL, 'between the two runs, each item exactly once');
  });

  it('leftOf: a row less what earlier runs took, never below none', () => {
    const buns = EZ_FOOD.find((r) => r.count === 10);
    assert.equal(leftOf({}, buns), 10);
    assert.equal(leftOf({ [buns.id]: 3 }, buns), 7);
    assert.equal(leftOf({ [buns.id]: 99 }, buns), 0);
    assert.equal(leftOf({ [buns.id]: 'x' }, buns), 10);
  });

  it('the quest needs only the exit box\'s flag (ezcooking_1.js r369), as in Glitch', () => {
    const quests = JSON.parse(readFileSync(new URL('../public/assets/content/quests.json', import.meta.url), 'utf8'));
    const def = (quests.quests || quests).ezcooking_1 || (Array.isArray(quests) ? quests.find((q) => q.id === 'ezcooking_1') : null);
    assert.ok(def, 'ezcooking_1 in quests.json');
    const reqs = def.requirements || [];
    assert.equal(reqs.length, 1);
    assert.equal(reqs[0].type, 'flag');
    assert.equal(reqs[0].name, 'finish_ezcooking');
  });
});

/**
 * Gwendolyn's Task: the Inner Mind puts its Gurly Drink out once a chain. Leaving before part 3
 * is done fails the chain (location.js onPlayerEnter 443-456) and Gwendolyn offers it again for
 * free in Room 23, so a drink on every entry could be taken over and over (gurly_drink
 * base_cost 160). What a run took is kept in the room's save row (DRINK_KEY), as EZ Cookin'
 * (#1607) and Soil Appreciation keep theirs; Gwendolyn's turn-in clears it, so a paid repeat
 * (npc_widget 'go-again', 100 currants) finds a fresh one, as a new Glitch instance would.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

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
    this.x = 0;
    this.y = 0;
  }
  play() {}
  gotoAndPlay() {}
}
class Container extends Sprite {
  constructor() { super(); this.children = []; }
  addChild(c) { this.children.push(c); return c; }
}
class AnimatedSprite extends Sprite {}
const PIXI = { ImageSource: FakeSource, Texture: FakeTexture, Sprite, AnimatedSprite, Container };
globalThis.PIXI ??= PIXI;
globalThis.Image ??= class { set src(_) {} };
globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: () => ({ getContext: () => ({}) }), querySelector: () => null };

const kit = await import('../public/js/quest-rooms/kit.js?v=96de7ca1');
const { DRINK_KEY, PART3, PART3_REPEAT, room } = await import('../public/js/quest-rooms/gwendolyn.js?v=6387c9a7');

/** The room's ctx on the Inner Mind; `memory` is the room's save rows, kept between runs. */
function makeCtx(memory, { room: space = Infinity, active = [PART3] } = {}) {
  const inv = {};
  let free = space;
  const questState = { active: Object.fromEntries(active.map((id) => [id, {}])), completed: [] };
  const engine = {
    inv,
    questState,
    saves: 0,
    save() { this.saves++; },
    query: (name, cls, count) => (name === 'packRoom' ? Math.max(0, Math.min(count, free)) : undefined),
    acting: () => false,
    playSound() {},
    toast() {},
    pushActivity() {},
    setData() {},
  };
  const ctx = {
    engine,
    PIXI,
    kit: { ...kit, icon: () => new Sprite() },
    stage: 'inner_mind',
    run: { status: 'active' },
    data: {},
    targets: [],
    player: { x: 0, y: 0 },
    add(s) { return s; },
    register(t) { this.targets.push(t); return t; },
    unregister(t) { this.targets = this.targets.filter((x) => x !== t); },
    quoinSprite: () => new Sprite(),
    give(cls, n) { inv[cls] = (inv[cls] || 0) + n; free -= n; },
    count: (cls) => inv[cls] || 0,
    floatText() {},
    sound() {},
    activity() {},
    solve() { this.run.status = 'solved'; },
    dialogOpen: () => false,
    quest: (id) => ({
      active: () => Boolean(questState.active[id]),
      turnIn: async () => {
        delete questState.active[id];
        questState.completed.push(id);
        return true;
      },
    }),
    memory: (key) => (memory[key] ||= {}),
  };
  return ctx;
}

const drinkTarget = (ctx) => ctx.targets.find((t) => t.classId === 'gurly_drink') || null;
function enterInner(ctx) {
  room.enter(ctx, 'inner_mind');
  return drinkTarget(ctx);
}
/** Stand on the drink (tickInner's walk-over pick up). */
function walkOver(ctx) {
  const L = ctx.data.inner;
  ctx.player.x = L.drink.x;
  ctx.player.y = L.drink.y;
  room.tick(ctx, 16, 1000);
}

describe("Gwendolyn's Inner Mind puts its Gurly Drink out once a chain", () => {
  it('a first entry puts the drink out, and picking it up gives one', () => {
    const ctx = makeCtx({});
    const t = enterInner(ctx);
    assert.ok(t, 'the drink is there');
    assert.equal(room.runVerb(ctx, t, 'pick_up'), true);
    assert.equal(ctx.engine.inv.gurly_drink, 1);
    assert.equal(drinkTarget(ctx), null);
    assert.ok(ctx.engine.saves > 0, 'what was taken is saved with the pack');
  });

  it('after taking it, Leave and Try again (or a reload) put out no second drink', () => {
    const memory = {};
    const first = makeCtx(memory);
    room.runVerb(first, enterInner(first), 'pick_up');
    assert.equal(first.engine.inv.gurly_drink, 1);
    for (let run = 0; run < 3; run++) {
      const again = makeCtx(memory);
      assert.equal(enterInner(again), null, 'nothing waits on the ledge the next time');
      walkOver(again);
      assert.deepEqual(room.verbs(again, null), []);
      assert.equal(again.engine.inv.gurly_drink || 0, 0);
    }
  });

  it('walking over it counts the same as Pick up', () => {
    const memory = {};
    const first = makeCtx(memory);
    enterInner(first);
    walkOver(first);
    assert.equal(first.engine.inv.gurly_drink, 1);
    const again = makeCtx(memory);
    enterInner(again);
    walkOver(again);
    assert.equal(again.engine.inv.gurly_drink || 0, 0);
  });

  it('a full pack takes nothing, and the drink is still there next time', () => {
    const memory = {};
    const full = makeCtx(memory, { room: 0 });
    room.runVerb(full, enterInner(full), 'pick_up');
    assert.equal(full.engine.inv.gurly_drink || 0, 0);
    assert.notEqual(memory[DRINK_KEY]?.taken, true);
    const again = makeCtx(memory);
    room.runVerb(again, enterInner(again), 'pick_up');
    assert.equal(again.engine.inv.gurly_drink, 1);
  });

  it('a reload while the award card is up still leaves a drink for the paid repeat', async () => {
    // Release red-team 2026-12-19: turnIn saves the completion, then waits on the award card; a reload
    // there never returns from it, so the taken mark must already be cleared.
    const memory = {};
    const first = makeCtx(memory);
    room.runVerb(first, enterInner(first), 'pick_up');
    first.quest = (id) => ({ active: () => id === PART3, turnIn: () => new Promise(() => {}) });
    const gwen = { target: { classId: 'npc_gwendolyn' }, sheets: { talk: { frames: [1] }, idle: { frames: [1] } }, spr: new Sprite() };
    first.data.gwen = gwen;
    first.stage = 'chamber';
    room.runVerb(first, gwen.target, 'talk_to');
    await new Promise((r) => setImmediate(r));
    assert.notEqual(memory[DRINK_KEY]?.taken, true);
    assert.ok(enterInner(makeCtx(memory, { active: [PART3_REPEAT] })), 'the repeat finds a drink');
  });

  it("Gwendolyn's turn-in puts it back for a paid repeat", async () => {
    const memory = {};
    const first = makeCtx(memory);
    room.runVerb(first, enterInner(first), 'pick_up');
    // In the Chamber: talk to Gwendolyn, who turns part 3 in.
    const gwen = { target: { classId: 'npc_gwendolyn' }, sheets: { talk: { frames: [1] }, idle: { frames: [1] } }, spr: new Sprite() };
    first.data.gwen = gwen;
    first.stage = 'chamber';
    assert.equal(room.runVerb(first, gwen.target, 'talk_to'), true);
    await new Promise((r) => setImmediate(r));
    assert.equal(first.run.status, 'solved');
    assert.notEqual(memory[DRINK_KEY]?.taken, true);
    const repeat = makeCtx(memory, { active: [PART3_REPEAT] });
    const t = enterInner(repeat);
    assert.ok(t, 'the repeat finds a fresh drink');
    room.runVerb(repeat, t, 'pick_up');
    assert.equal(repeat.engine.inv.gurly_drink, 1);
    assert.equal(enterInner(makeCtx(memory, { active: [PART3_REPEAT] })), null, 'and only one on the repeat too');
  });
});

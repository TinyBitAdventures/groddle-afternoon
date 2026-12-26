/**
 * Live chat 2026-12-19: on Breezy, EZ Cookin' new players picked up the food and nothing said what it was for.
 * skillquest_ezc_v2.js showed a hint sign at the table and at each counter until it was cleared, and a second
 * one at the first counter until a Lazy Salad landed in the pack (items_added lazy_salad); the signs' words
 * were lost with the street. The objective line (the room) and the tutorial's instruction now say what the
 * food is for (js/practice-streets.js ezCookinHint). The quest still completes on the EXIT's flag alone.
 * Run: node --test tests/ez-cookin-hints.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EZ_FOOD, EZ_HINTS, EZ_KNIFE_AND_BOARD, ezCookinHint } from '../public/js/practice-streets.js?v=35465121';
import { FLAG, MADE_KEY, room } from '../public/js/quest-rooms/ez-cookin.js?v=42971e66';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const RECIPES = JSON.parse(read('../public/assets/content/recipes.json'));
const counter = (n) => EZ_FOOD.filter((f) => f.counter === n);
const hint = (ids, salad = false) => ezCookinHint({ taken: (id) => ids.includes(id), salad });
const ids = (...rows) => rows.flat().map((r) => r.id);

class Sprite {
  constructor() {
    this.scale = { x: 1, y: 1, set: (x, y) => { this.scale.x = x; this.scale.y = y; } };
    this.visible = true;
  }
  play() {}
}

function makeCtx(memory) {
  const inv = {};
  const engine = { inv, save() {}, query: (name, cls, count) => (name === 'packRoom' ? count : undefined), playSound() {}, toast() {}, pushActivity() {}, setData() {} };
  return {
    engine,
    inv,
    PIXI: { AnimatedSprite: Sprite, Texture: { EMPTY: {} } },
    kit: { sheetFrames: () => ({ frames: [] }), icon: () => new Sprite() },
    data: {},
    targets: [],
    player: { x: 0, y: 0, onGround: false },
    add() {},
    register(t) { this.targets.push(t); return t; },
    unregister(t) { this.targets = this.targets.filter((x) => x !== t); },
    give(cls, n) { inv[cls] = (inv[cls] || 0) + n; },
    count: (cls) => inv[cls] || 0,
    sound() {},
    activity() {},
    dialogOpen: () => false,
    now: () => 0,
    memory: (key) => (memory[key] ||= {}),
  };
}
const pick = (ctx, rows) => {
  for (const r of rows) room.runVerb(ctx, ctx.targets.find((t) => t.practicePickup === r.id), 'pick_up');
};

describe('EZ Cookin\' says what the food is for', () => {
  it('the counters hold a Lazy Salad and a Sammich, made with the Knife & Board (why the hints name them)', () => {
    const need = (rows) => Object.fromEntries(rows.map((r) => [r.classTsid, r.count]));
    const inputs = (id) => Object.fromEntries(RECIPES[id].inputs.map((i) => [i.classTsid, i.qty]));
    assert.deepEqual(need(counter(1)), inputs('lazy_salad'));
    assert.deepEqual(need(counter(2)), inputs('sammich'));
    for (const id of ['lazy_salad', 'sammich', 'cheese_plate', 'cheezy_sammich']) assert.equal(RECIPES[id].tool, 'knife_and_board', id);
  });

  it('the hints go table, first counter, Lazy Salad, second, third, EXIT', () => {
    assert.equal(hint([]), EZ_HINTS.knife);
    assert.equal(hint(ids(EZ_KNIFE_AND_BOARD)), EZ_HINTS.counter1);
    assert.equal(hint(ids(EZ_KNIFE_AND_BOARD, counter(1))), EZ_HINTS.salad);
    assert.equal(hint(ids(EZ_KNIFE_AND_BOARD, counter(1)), true), EZ_HINTS.counter2);
    assert.equal(hint(ids(EZ_KNIFE_AND_BOARD, counter(1), counter(2)), true), EZ_HINTS.counter3);
    assert.equal(hint(ids(EZ_KNIFE_AND_BOARD, EZ_FOOD), true), EZ_HINTS.exit);
  });

  it('skipping the salad never strands the player: picking on moves on, and the last line still names the EXIT', () => {
    assert.equal(hint(ids(EZ_KNIFE_AND_BOARD, counter(1), counter(2).slice(0, 1))), EZ_HINTS.counter2);
    assert.equal(hint(ids(EZ_KNIFE_AND_BOARD, EZ_FOOD)), EZ_HINTS.saladLast);
    assert.match(EZ_HINTS.saladLast, /EXIT/);
  });

  it('player copy names Lazy Salad and Sammich, with no em or en dashes', () => {
    assert.match(EZ_HINTS.salad, /Lazy Salad/);
    assert.match(EZ_HINTS.counter2, /Sammich/);
    for (const text of Object.values(EZ_HINTS)) assert.doesNotMatch(text, /[–—]/);
  });

  it('the room\'s objective follows the pickups, and a Lazy Salad made in the room is remembered', () => {
    const memory = {};
    const ctx = makeCtx(memory);
    room.enter(ctx);
    assert.equal(room.objective(ctx).text, EZ_HINTS.knife);
    pick(ctx, [EZ_KNIFE_AND_BOARD, ...counter(1)]);
    room.tick(ctx);
    assert.equal(room.objective(ctx).text, EZ_HINTS.salad);
    ctx.inv.lazy_salad = 1;
    room.tick(ctx);
    assert.equal(memory[MADE_KEY].salad, true);
    assert.equal(room.objective(ctx).text, EZ_HINTS.counter2);
    const again = makeCtx(memory);
    room.enter(again);
    assert.equal(room.objective(again).text, EZ_HINTS.counter2, 'Try again keeps what was taken and made');
  });

  it('a Lazy Salad already in the pack before the room does not count as made here', () => {
    const memory = {};
    const ctx = makeCtx(memory);
    ctx.inv.lazy_salad = 2;
    room.enter(ctx);
    pick(ctx, [EZ_KNIFE_AND_BOARD, ...counter(1)]);
    room.tick(ctx);
    assert.equal(room.objective(ctx).text, EZ_HINTS.salad);
  });

  it('the quest still completes on the EXIT\'s flag only (ezcooking_1.js r369): the hint is never a gate', () => {
    assert.equal(FLAG, 'finish_ezcooking');
    const src = read('../public/js/quest-rooms/ez-cookin.js');
    assert.match(src, /tickExit\(ctx, finishBox\(\), FLAG\)/);
  });

  it('the tutorial\'s EZ Cooking practice shows the same hints', () => {
    const src = read('../public/js/features/newxp-feature.js');
    assert.match(src, /ezCookinHint\(\{ taken:/);
    assert.match(src, /if \(ez\) ezTick\(\);/);
  });
});

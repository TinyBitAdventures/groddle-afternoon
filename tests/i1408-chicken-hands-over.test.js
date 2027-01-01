/**
 * I1408: a Chicken that has finished an egg walks to you and hands the baby over (npc_chicken.js
 * onIncubationComplete 1049-1069, onIncubationPathing 1075-1112). The baby is in the pack and the save at
 * the hatch; the walk is only a show.
 * Run: node --test tests/i1408-chicken-hands-over.test.js
 */
import { after, afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { HAND_OVER, mustWalk, startHandOver, stepHandOver } from '../public/js/chicken-hand-over.js?v=f86dee86';

const saved = { document: globalThis.document, raf: globalThis.requestAnimationFrame, fetch: globalThis.fetch, mm: globalThis.matchMedia };
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};
fakePixi.AnimatedSprite = Display;
globalThis.PIXI ??= fakePixi;
globalThis.Image ??= class { set src(_) {} };

const { INCUBATION } = await import('../public/js/animal-husbandry.js?v=09db64ee');
const { animalHusbandryFeature: feature } = await import('../public/js/features/animal-husbandry-feature.js?v=ef75a403');

after(() => {
  for (const [k, g] of [['document', 'document'], ['raf', 'requestAnimationFrame'], ['fetch', 'fetch'], ['mm', 'matchMedia']]) {
    if (saved[k] === undefined) delete globalThis[g];
    else globalThis[g] = saved[k];
  }
});

function makeEngine(over = {}) {
  const out = { slots: {}, sounds: [], lines: [], toasts: [], targets: [], said: [], flights: [], saves: [], floats: [] };
  const engine = {
    PIXI: fakePixi,
    mode: 'solo',
    started: true,
    streetTsid: 'LTEST',
    street: { tsid: 'LTEST', platforms: [] },
    platforms: [{ id: 'p', x1: 0, y1: 0, x2: 3000, y2: 0, platform_item_perm: -1, platform_pc_perm: -1 }],
    worldW: 3000,
    worldLeft: 0,
    textures: {},
    player: { x: 500, y: 0 },
    pc: { imaginationUpgrades: [], energy: 100, mood: 100, xp: 0 },
    inv: {},
    learnedSkills: [],
    interactables: out.targets,
    entityLayer: new fakePixi.Container(),
    fxLayer: new fakePixi.Container(),
    param: () => null,
    query: () => null,
    transientInstance: () => false,
    streetSlot: (id, tsid = 'here') => (out.slots[`${id}:${tsid}`] ||= {}),
    register: (t) => { out.targets.push(t); return t; },
    unregister: (t) => { const i = out.targets.indexOf(t); if (i >= 0) out.targets.splice(i, 1); },
    playSound: (k) => out.sounds.push(k),
    pushActivity: (m) => out.lines.push(m),
    toast: (m) => out.toasts.push(m),
    say: (_, line) => out.said.push(line),
    floatText: (x, y, text) => out.floats.push(text),
    flyToPack: (id, n, from) => { out.flights.push([id, n, from.x]); return true; },
    save: () => out.saves.push(engine.inv.piglet || 0),
    updateHud() {}, setData() {}, emit() {}, achievement() {}, questEvent() {},
    takeDroppedStack: (id) => { out.taken = id; },
    ...over,
  };
  return { engine, out };
}


const flat = (x, y) => y;
const walkTo = (walk, player, opts = {}) => {
  let ms = 0;
  while (ms < 60000) {
    ms += 50;
    const event = stepHandOver(walk, player, 50, { floorAt: flat, ...opts });
    if (event) return { event, ms };
  }
  return { event: 'never', ms };
};

describe('the walk', () => {
  it('within 100 px it gives at once', () => {
    assert.equal(mustWalk({ x: 0, y: 0 }, { x: 100, y: 0 }), false);
    assert.equal(mustWalk({ x: 0, y: 0 }, { x: 101, y: 0 }), true);
    assert.equal(mustWalk({ x: 0, y: 0 }, { x: 0, y: 150 }), true);
  });

  it('comes up beside you, stands a moment, and goes back to its spot', () => {
    const w = startHandOver({ x: 0, y: 0 });
    assert.equal(walkTo(w, { x: 400, y: 0 }).event, 'give');
    assert.ok(Math.abs(w.x - 400) <= HAND_OVER.stopPx && w.x < 400);
    assert.equal(walkTo(w, { x: 400, y: 0 }).event, 'done');
    assert.equal(w.x, 0);
  });

  it('too far, a floor that ends, a wall, another floor: it still gives, in a few seconds', () => {
    const far = startHandOver({ x: 0, y: 0 });
    const r = walkTo(far, { x: 5000, y: 0 });
    assert.equal(r.event, 'give');
    assert.ok(r.ms <= HAND_OVER.maxMs + 100);
    const edge = startHandOver({ x: 0, y: 0 });
    assert.equal(walkTo(edge, { x: 400, y: 0 }, { floorAt: (x, y) => (x > 50 ? null : y) }).event, 'give');
    assert.ok(edge.x <= 50);
    const wall = startHandOver({ x: 0, y: 0 });
    assert.equal(walkTo(wall, { x: 400, y: 0 }, { hi: 80 }).event, 'give');
    assert.ok(wall.x <= 80);
    assert.equal(walkTo(startHandOver({ x: 0, y: 0 }), { x: 10, y: 300 }).ms, 50);
  });
});

describe('the hatch', () => {
  function hatch(px, over) {
    const { engine, out } = makeEngine(over);
    const spr = { x: 1000, y: 0, baseScale: 1, scale: { x: 1, y: 1 }, destroyed: false };
    const target = { classId: 'npc_chicken', label: 'Chicken', sprite: spr, state: { incubatingEgg: 'piggy_egg', incubationStartedAt: 1 } };
    assert.equal(INCUBATION.hatches.piggy_egg, 'piglet');
    out.targets.push(target);
    engine.player.x = px;
    feature._watchIncubations(engine);
    return { engine, out, spr, target };
  }
  const run = (engine, ms) => { for (let t = 0; t < ms; t += 50) feature._stepGiving(engine, 50); };
  afterEach(() => feature.onStreetClear({ started: false }));

  it('beside you: in the pack, and it flies at once', () => {
    const { engine, out, spr } = hatch(1060);
    assert.equal(engine.inv.piglet, 1);
    assert.deepEqual(out.flights, [['piglet', 1, 1000]]);
    assert.equal(Boolean(spr._scareFlight), false);
  });

  it('away from you: in the pack and the save at once, then it walks over, says so and gives it once', () => {
    const { engine, out, spr } = hatch(600);
    assert.equal(engine.inv.piglet, 1);
    assert.equal(out.saves.at(-1), 1, 'saved with the baby before the walk');
    assert.equal(out.lines.length, 1);
    assert.deepEqual(out.flights, []);
    assert.equal(spr._scareFlight, true, 'its own walk stands aside');
    run(engine, 4000);
    assert.equal(out.flights.length, 1);
    assert.ok(Math.abs(out.flights[0][2] - 600) <= 100);
    assert.equal(out.said.at(-1), 'I have something for you');
    run(engine, 12000);
    assert.equal(spr.x, 1000);
    assert.equal(spr._scareFlight, undefined);
    assert.equal(out.flights.length, 1);
    assert.equal(engine.inv.piglet, 1);
    assert.equal(out.lines.length, 1);
  });

  it('your name in its line, where you have one', () => {
    const { engine, out } = hatch(600, { query: (q) => (q === 'playerChatName' ? 'Tansy Pibble' : null) });
    run(engine, 4000);
    assert.equal(out.said.at(-1), 'I have something for Tansy Pibble');
  });

  it('leaving the street on its way: nothing more is given, nothing is lost', () => {
    const { engine, out } = hatch(600);
    run(engine, 500);
    feature.onStreetClear(engine);
    run(engine, 9000);
    assert.equal(engine.inv.piglet, 1);
    assert.deepEqual(out.flights, []);
    assert.equal(out.lines.length, 1);
  });

  it('scared off its walk, or you click it: it gives there and then', () => {
    const a = hatch(600);
    run(a.engine, 500);
    a.spr.y -= 20;
    run(a.engine, 50);
    assert.equal(a.out.flights.length, 1);
    assert.equal(a.spr._scareFlight, true, 'the flight that took it keeps it');
    feature.onStreetClear({ started: false });
    let at = false;
    const b = hatch(600, { actingOn: () => at });
    run(b.engine, 500);
    at = true;
    run(b.engine, 500);
    assert.equal(b.out.flights.length, 1);
  });

  it('a sad one, or one in a yard you visit, gives from where it is', () => {
    const { engine, out } = makeEngine();
    const spr = { x: 1000, y: 0, scale: { x: 1, y: 1 } };
    out.targets.push({ classId: 'npc_chicken', sprite: spr, yardVisit: true, state: { incubatingEgg: 'piggy_egg', incubationStartedAt: 1 } });
    feature._watchIncubations(engine);
    assert.equal(out.flights.length, 1);
  });
});

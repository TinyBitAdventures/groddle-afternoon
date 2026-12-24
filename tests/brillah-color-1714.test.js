/**
 * #1714 (idea I725, ours): a Rainbo Sno Cone shows your colors in Brillah for ten minutes, on your screen and
 * everyone else's (js/brillah-color.js, js/features/sno-cones-feature.js; the server's colors.go).
 * Run: node --test tests/brillah-color-1714.test.js
 */
import { before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  BRILLAH_HUB, COLORS_BUFF, COLORS_CONE, COLORS_LINE, COLORS_MS, REMAKE_BUFFS, colorsMs, createColorLift, greyedHere, liftOrder,
} from '../public/js/brillah-color.js?v=f0af2810';
import { applyBuff, buffDef, createBuffState, extendBuff, hasBuff, listBuffCatalog, resumeBuffsAfterAway } from '../public/js/buffs.js?v=c62e79d3';
import { getBuffCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=86521b97';
import { SNO_CONES } from '../public/js/sno-cones.js?v=926481c9';
import { eatPackedSnoCone, snoConesFeature } from '../public/js/features/sno-cones-feature.js?v=90b57631';
import { SERVER_DIR, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
before(async () => { await loadContentCatalogsFromDir(join(root, 'public/assets/content')); });

/* Pixi's tree, as far as the lift uses it. */
class Node {
  constructor(name, z = 0, box = null) {
    Object.assign(this, { name, zIndex: z, box, children: [], parent: null, visible: true, filters: null, parentRenderLayer: null });
  }
  addChildAt(c, i) { c.parent?.removeChild(c); this.children.splice(i, 0, c); c.parent = this; return c; }
  addChild(...cs) { for (const c of cs) this.addChildAt(c, this.children.length); return cs[0]; }
  removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parent = null; return c; }
  getChildIndex(c) { return this.children.indexOf(c); }
  getBounds() { const [x, y, width, height] = this.box; return { x, y, width, height }; }
}
class RenderLayer extends Node {
  constructor() { super('lift'); this.held = []; }
  attach(c) { this.held.push(c); c.parentRenderLayer = this; }
  detachAll() { for (const c of this.held) c.parentRenderLayer = null; this.held = []; }
}
const PIXI = { RenderLayer };
const GREY = { grey: true };

function scene() {
  const world = new Node('world');
  const layer = new Node('entities');
  layer.filters = [GREY];
  const front = new Node('front');
  world.addChild(new Node('bg'), layer, front);
  const tree = new Node('tree', 10, [90, 0, 100, 200]);
  const other = new Node('other', 49, [400, 100, 40, 80]);
  const me = new Node('me', 50, [100, 100, 40, 80]);
  const hen = new Node('hen', 60, [120, 150, 30, 30]);
  const far = new Node('far', 61, [800, 150, 30, 30]);
  layer.addChild(tree, other, me, hen, far);
  return { world, layer, front, tree, other, me, hen, far, lift: createColorLift(PIXI) };
}
const names = (s) => s.world.children.find((c) => c.name === 'lift')?.held.map((c) => c.name) ?? null;

describe('#1714 the rules', () => {
  it('the buff is ours, ten minutes, a catalog row in shape, and not in the generated catalog or the Buffs list', () => {
    const def = REMAKE_BUFFS[COLORS_BUFF];
    assert.equal(def.duration, 600);
    assert.equal(COLORS_MS, 600_000);
    assert.equal(getBuffCatalog()[COLORS_BUFF], undefined);
    assert.ok(!listBuffCatalog().some((b) => b.classTsid === COLORS_BUFF), 'a surprise: listed nowhere before it is eaten');
    assert.equal(buffDef(COLORS_BUFF), def);
    assert.equal(buffDef('gift_of_gab'), getBuffCatalog().gift_of_gab);
    assert.equal(buffDef('no_such_buff'), null);
    assert.deepEqual(Object.keys(def).sort(), Object.keys(getBuffCatalog().high_jumper).sort());
    assert.ok(SNO_CONES[COLORS_CONE]);
    for (const line of [def.name, def.desc, COLORS_LINE]) assert.doesNotMatch(line, /[\u2013\u2014]/);
  });

  it('only a Brillah street drawn in grey counts', () => {
    assert.equal(greyedHere({ hubId: BRILLAH_HUB }, [GREY]), true);
    assert.equal(greyedHere({ hubId: 112 }, [GREY]), true);
    assert.equal(greyedHere({ hubId: BRILLAH_HUB }, null), false);
    assert.equal(greyedHere({ hubId: '40' }, [GREY]), false, 'Naraka, Paradise and the rest stay as they are');
    assert.equal(greyedHere(null, [GREY]), false);
  });

  it('time from another page is whole, positive and never past ten minutes', () => {
    assert.deepEqual([1000.4, 9e15, 0, -5, 'x', NaN, Infinity, undefined].map(colorsMs), [1000, COLORS_MS, 0, 0, 0, 0, 0, 0]);
  });

  it('it is kept in the save, stands still while away, and ends', () => {
    const now = 1_800_000_000_000;
    const state = createBuffState();
    assert.equal(applyBuff(state, COLORS_BUFF, {}, now).ok, true);
    assert.equal(state.active[COLORS_BUFF].expiresAt, now + COLORS_MS);
    extendBuff(state, COLORS_BUFF, 60_000, now);
    assert.equal(state.active[COLORS_BUFF].expiresAt, now + COLORS_MS + 60_000);
    state.active[COLORS_BUFF].expiresAt = now + COLORS_MS;
    state.seenAt = now + 60_000;
    const saved = JSON.parse(JSON.stringify(state));
    const back = now + 3_600_000;
    resumeBuffsAfterAway(saved, {}, back);
    assert.equal(saved.active[COLORS_BUFF].expiresAt, back + 9 * 60_000);
    assert.equal(hasBuff(saved, COLORS_BUFF, back + 9 * 60_000 + 1), false);
  });
});

describe('#1714 what is drawn over the grey', () => {
  it('liftOrder: the avatar, then what is in front of and over it, in order', () => {
    const box = (x) => ({ x, y: 0, w: 10, h: 10 });
    const rows = { a: box(0), me: box(0), b: box(5), c: box(12), d: box(100), hidden: null };
    const out = liftOrder(['a', 'me', 'b', 'hidden', 'c', 'd'], new Set(['me']), (k) => rows[k]);
    assert.deepEqual(out, [{ node: 'me', grey: false }, { node: 'b', grey: true }, { node: 'c', grey: true }]);
    assert.deepEqual(liftOrder(['a', 'b'], new Set(), (k) => rows[k]), []);
  });

  it('lifts me alone with the hen before me, which keeps the grey; the layer keeps its filter and order', () => {
    const s = scene();
    const order = [...s.layer.children];
    assert.equal(s.lift.sync(s.layer, [s.me]), 2);
    assert.deepEqual(names(s), ['me', 'hen']);
    assert.deepEqual(s.world.children.map((c) => c.name), ['bg', 'entities', 'lift', 'front']);
    assert.equal(s.me.filters, null);
    assert.deepEqual(s.hen.filters, [GREY]);
    assert.equal(s.tree.filters, null);
    assert.deepEqual(s.layer.filters, [GREY]);
    assert.deepEqual(s.layer.children, order);
  });

  it('a thing that moves off, a second avatar, and the end', () => {
    const s = scene();
    const own = { own: true };
    s.hen.filters = [own];
    s.lift.sync(s.layer, [s.me]);
    assert.deepEqual(s.hen.filters, [own, GREY]);
    s.hen.box = [700, 150, 30, 30];
    s.lift.sync(s.layer, [s.me, s.other]);
    assert.deepEqual(names(s), ['other', 'me']);
    assert.deepEqual(s.hen.filters, [own], 'its own filters are as they were');
    s.hen.box = [120, 150, 30, 30];
    s.lift.sync(s.layer, [s.me, null, { destroyed: true }]);
    assert.equal(s.lift.sync(s.layer, []), 0);
    assert.equal(names(s), null, 'nothing of it stays in the world');
    assert.deepEqual(s.hen.filters, [own]);
    assert.ok(s.layer.children.every((c) => !c.parentRenderLayer));
  });

  it('the world is drawn again on every frame of it: a new avatar picture tells only the entity layer\'s group', () => {
    const s = scene();
    s.lift.sync(s.layer, [s.me]);
    const lift = s.world.children.find((c) => c.name === 'lift');
    lift.parentRenderGroup = { structureDidChange: false };
    const glow = { glow: true };
    s.hen.filters = [glow];
    s.lift.sync(s.layer, [s.me]);
    assert.equal(lift.parentRenderGroup.structureDidChange, true);
    assert.deepEqual(s.hen.filters, [glow, GREY], 'and a glow set since keeps the grey');
  });

  it('nothing at all without a grey filter, without anyone in color, or without RenderLayer', () => {
    const s = scene();
    s.lift.sync(s.layer, []);
    assert.equal(names(s), null);
    s.layer.filters = null;
    assert.equal(s.lift.sync(s.layer, [s.me]), 0);
    s.layer.filters = [GREY];
    assert.equal(createColorLift({}).sync(s.layer, [s.me]), 0);
    assert.equal(names(s), null);
  });
});

function client(id = 7) {
  const on = new Map();
  return {
    state: 'online', me: { id }, sent: [],
    on(t, fn) { on.set(t, [...(on.get(t) || []), fn]); },
    send(t, p) { this.sent.push({ t, ...p }); return true; },
    emit(t, d) { for (const fn of on.get(t) || []) fn(d); },
  };
}

function rig({ hubId = BRILLAH_HUB, mode = 'solo', c = client() } = {}) {
  const s = scene();
  const state = createBuffState();
  const said = [];
  const engine = {
    PIXI, mode, inv: { sno_cone_rainbow: 5, sno_cone_blue: 1 }, pc: { level: 5, xp: 0, imagination: 0, mood: 75, energy: 50 },
    player: s.me, entityLayer: s.layer, street: { hubId }, streetTsid: 'GTEST', droppedItems: { version: 1, nextId: 1, streets: {} },
    applyBuff: (id, { extendMs = 0 } = {}) => (extendMs ? extendBuff(state, id, extendMs) : applyBuff(state, id, engine.pc)),
    hasBuff: (id) => hasBuff(state, id), buffRow: (id) => state.active[id] || null,
    achievement() {}, toast: (t) => said.push(t), pushActivity: (t) => said.push(t), save() {}, setData() {}, param: () => null,
    homeContext: () => ({ inHome: false, owned: true }),
    query: (hook, id) => (hook === 'realtimeClient' ? c : hook === 'remoteAvatar' && id === 9 ? s.other : null),
  };
  const tick = (at = Date.now()) => snoConesFeature.onTick(16, at, engine);
  const left = () => (state.active[COLORS_BUFF]?.expiresAt ?? 0) - Date.now();
  return { ...s, s, engine, state, said, c, tick, left };
}

describe('#1714 eating one', () => {
  beforeEach(() => snoConesFeature._reset());

  it('in Brillah: the buff, one line, and the eater in color; a street change drops it, the next draws it again', () => {
    const r = rig();
    eatPackedSnoCone(r.engine, COLORS_CONE);
    assert.ok(Math.abs(r.left() - COLORS_MS) < 1000);
    assert.ok(r.said.some((l) => JSON.stringify(l).includes(COLORS_LINE)));
    r.tick();
    assert.deepEqual(names(r.s), ['me', 'hen']);
    snoConesFeature.onStreetClear();
    assert.equal(names(r.s), null);
    r.tick();
    assert.deepEqual(names(r.s), ['me', 'hen']);
    r.state.active[COLORS_BUFF].expiresAt = Date.now() - 1;
    r.tick();
    assert.equal(names(r.s), null, 'grey again when it ends');
  });

  it('eating again starts the ten minutes over, never more', () => {
    const r = rig();
    eatPackedSnoCone(r.engine, COLORS_CONE);
    r.state.active[COLORS_BUFF].expiresAt = Date.now() + 1000;
    eatPackedSnoCone(r.engine, COLORS_CONE);
    assert.ok(Math.abs(r.left() - COLORS_MS) < 1000);
    eatPackedSnoCone(r.engine, COLORS_CONE);
    assert.ok(r.left() <= COLORS_MS + 50);
  });

  it('elsewhere the buff runs without the line and draws nothing; another cone gives none', () => {
    const r = rig({ hubId: '40' });
    eatPackedSnoCone(r.engine, 'sno_cone_blue');
    assert.equal(r.state.active[COLORS_BUFF], undefined);
    eatPackedSnoCone(r.engine, COLORS_CONE);
    assert.ok(r.state.active[COLORS_BUFF]);
    assert.ok(!r.said.some((l) => JSON.stringify(l).includes(COLORS_LINE)));
    r.tick();
    assert.equal(names(r.s), null);
  });
});

describe('#1714 online (colors.go)', () => {
  beforeEach(() => snoConesFeature._reset());
  const sets = (c) => c.sent.filter((m) => m.t === 'colors_set');

  it('tells the server on a cone, on a new connection and at an early end, and nothing without a cone', () => {
    const r = rig({ mode: 'multiplayer' });
    r.tick();
    r.c.emit('state', { state: 'online' });
    assert.equal(sets(r.c).length, 0);
    eatPackedSnoCone(r.engine, COLORS_CONE);
    assert.equal(sets(r.c).length, 1);
    assert.ok(sets(r.c)[0].ms > COLORS_MS - 1000 && sets(r.c)[0].ms <= COLORS_MS);
    r.c.emit('state', { state: 'online' });
    assert.equal(sets(r.c).length, 2);
    delete r.state.active[COLORS_BUFF];
    r.tick();
    r.tick();
    assert.deepEqual(sets(r.c).slice(2), [{ t: 'colors_set', ms: 0 }]);
  });

  it('another player is in color for the time told, on arrival or as they eat, until it ends or they go', () => {
    const r = rig({ mode: 'multiplayer' });
    r.tick();
    r.c.emit('msg:colors_state', { street: 'GTEST', players: [{ id: 9, ms: 5000 }, { id: 7, ms: 5000 }] });
    r.tick();
    assert.deepEqual(names(r.s), ['other'], 'theirs only: my own colors are my page\'s');
    r.tick(Date.now() + 6000);
    assert.equal(names(r.s), null);
    r.c.emit('msg:colors', { id: 9, ms: 1e15 });
    r.tick();
    assert.deepEqual(names(r.s), ['other']);
    r.tick(Date.now() + COLORS_MS + 1000);
    assert.equal(names(r.s), null, 'ten minutes at most, whatever was sent');
    r.c.emit('msg:colors', { id: 9, ms: 5000 });
    r.tick();
    r.c.emit('left', { id: 9 });
    r.tick();
    assert.equal(names(r.s), null);
  });

  it('the server keeps the same ten minutes', { skip: skipWithoutServer }, () => {
    const go = readFileSync(join(SERVER_DIR, 'colors.go'), 'utf8');
    assert.match(go, /colorsLife\s+= 10 \* time\.Minute/);
    for (const kind of ['colors_set', 'colors', 'colors_state']) assert.ok(go.includes(`"${kind}"`), kind);
  });
});

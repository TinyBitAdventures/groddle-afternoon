/**
 * #997 (a player, Duodenal Browns, 1920x919): "I am unable to access the exit from inside
 * this dino." Three causes, each with its siblings on the other gut streets:
 *  1. gut_bottom (the heart's way out to Shim Shiri) had no box to fire it; only the mouth had one.
 *  2. Both ends let through only the traveller flagged as starting at the other end, and the flag
 *     came from where the avatar stood on arrival: a reload in the lower spiral left none, a reload in
 *     the upper half made a traveller from the heart one from the mouth. Glitch's should_tp_top and
 *     should_tp_bottom teleport whoever reaches them (LA9TKSRJ7LD3SGK.xml 85-101); only its four flip
 *     scripts ask pc.startedAT, which it kept on the player.
 *  3. The #973 hint chip listed posts the art covers without asking whether Enter reaches them: the
 *     Shim Shiri post's foot is 76 px under the heart's floor (and five sibling streets the same).
 * Tambra Tiss (the mouth's way) is a street project, closed in a fresh world: the mouth refuses with
 * its post's words, and the heart always lets the traveller out.
 *   node --test tests/duodenal-exits-997.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { HIDDEN_EXITS } from '../public/js/hidden-exits.js?v=f05da19a';
import { isStandable, platformsScreen, signpostNear } from '../public/js/street-model.js?v=4ded635c';
import { normalizePuzzleData, normalizePuzzleSave, stepTriggers, triggerHit } from '../public/js/puzzle-triggers.js?v=7a6034de';
import { createEventRuntime, runLocationEvent } from '../public/js/location-events.js?v=dda5848f';
import { endBoxes, otherWayOut, reachablePosts } from '../tools/hidden-exits/build.mjs';

const ROOT = join(import.meta.dirname, '..');
const XML = join(ROOT, '..', 'streets', 'mnt', 'stos', 'location_data');
const DUO = 'GA9TKSRJ7LD3SGK';
const TAMBRA = 'GA9T7IFRDIA2N0K';
const SHIM = 'GA9BT2I0ILD340S';
const GUTS = ['GA931BPTNLD3E35', 'GA9TCL1H7LD37DC', DUO, 'GA9U27HN7LD3FVE', 'GA9UCEFP7LD3523'];
const raw = JSON.parse(readFileSync(join(ROOT, 'public/assets/content/puzzle-triggers.json'), 'utf8'));
const data = normalizePuzzleData(raw);
const loadStreet = (tsid) => JSON.parse(readFileSync(join(ROOT, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const g = (t) => (String(t).startsWith('L') ? `G${String(t).slice(1)}` : String(t));
const ends = (def) => def.triggers.filter((t) => t.id === 'tube_top' || t.id === 'tube_bottom');

/** Every way a traveller is set down on a gut street: the doors of the street above, Shim Shiri's beams and posts. */
function arrivals(tsid) {
  const out = [];
  const shim = loadStreet(SHIM);
  for (const acts of Object.values(shim.events || {})) {
    for (const a of acts) if (a.code?.type === 'teleport' && g(a.code.street) === tsid) out.push({ via: 'beam', ...a.code.arrive });
  }
  for (const s of shim.signposts) for (const c of s.connects) if (g(c.tsid) === tsid) out.push({ via: 'Shim Shiri post', ...c.arrive });
  const street = loadStreet(tsid);
  for (const s of street.signposts) {
    for (const c of s.connects) {
      const there = join(ROOT, 'public/assets/streets', `${g(c.tsid)}.json`);
      if (g(c.tsid) === SHIM || !existsSync(there)) continue;
      for (const d of loadStreet(g(c.tsid)).doors || []) if (g(d.connect?.tsid) === tsid) out.push({ via: `door from ${c.label}`, ...d.connect.arrive });
    }
  }
  return out;
}

describe('#997 the gut streets\' ends', () => {
  it('every hidden exit the chip lists is in reach of Enter from some floor', () => {
    for (const [tsid, ids] of Object.entries(HIDDEN_EXITS)) {
      const street = loadStreet(tsid);
      const floors = platformsScreen(street).filter(isStandable);
      for (const id of ids) {
        let ok = false;
        for (const p of floors) {
          for (let x = Math.max(32, Math.min(p.x1, p.x2)); x <= Math.max(p.x1, p.x2) && !ok; x += 4) {
            const y = p.y1 + ((x - p.x1) / ((p.x2 - p.x1) || 1)) * (p.y2 - p.y1);
            if (signpostNear(street, x, 140, y)?.signpost?.id === id) ok = true;
          }
          if (ok) break;
        }
        assert.ok(ok, `${street.label} ${id} (${street.signposts.find((s) => s.id === id).connects[0].label}) is out of reach from every floor`);
      }
    }
    assert.deepEqual([...HIDDEN_EXITS[DUO]], ['signpost_1'], 'Duodenal Browns: the mouth\'s post; the heart\'s is under the floor');
  });

  it('a covered post no floor reaches has its street\'s end box (or a hole); the builder fails without one', () => {
    const street = loadStreet(DUO);
    const shimPost = street.signposts.find((s) => s.id === 'signpost_2');
    assert.deepEqual(reachablePosts(street, ['signpost_1', 'signpost_2']), ['signpost_1']);
    assert.equal(otherWayOut(street, shimPost, endBoxes(raw, street)), 'box tube_bottom');
    const before997 = structuredClone(raw);
    before997.streets[DUO].triggers = before997.streets[DUO].triggers.filter((t) => t.id !== 'tube_bottom');
    assert.equal(otherWayOut(street, shimPost, endBoxes(before997, street)), null, 'main had no box to the heart\'s way out');
  });

  it('the builder\'s list is current and --check passes', { skip: !existsSync(XML) && 'needs ../streets (glitch-locations)' }, () => {
    execFileSync(process.execPath, [join(ROOT, 'tools/hidden-exits/build.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('every end event has a box that fires it, and each end is a road (via signpost)', () => {
    for (const tsid of GUTS) {
      const def = data[tsid];
      for (const name of ['gut_top', 'gut_bottom']) {
        assert.ok(def.triggers.some((t) => t.onEnter.includes(name)), `${def.name}: ${name} has a box`);
        const tp = def.events[name].find((a) => a.code?.type === 'teleport');
        assert.equal(tp.code.via, 'signpost', `${def.name}: ${name}`);
      }
      for (const t of ends(def)) assert.equal(t.armOnLeave, true, `${def.name} ${t.id}`);
    }
    const heart = data[DUO].triggers.find((t) => t.id === 'tube_bottom');
    const floor = platformsScreen(loadStreet(DUO)).find((p) => p.id === 'plat_1351638699099');
    assert.ok(triggerHit(heart, 1928, floor.y1) && triggerHit(heart, 1680, floor.y1) && triggerHit(heart, 2180, floor.y2), 'the heart\'s whole floor');
  });

  it('each end lets through whoever reaches it where the source did, and only the starter where it asked pc.startedAT', { skip: !existsSync(XML) && 'needs ../streets (glitch-locations)' }, () => {
    for (const tsid of GUTS) {
      const xml = readFileSync(join(XML, `L${tsid.slice(1)}.xml`), 'utf8');
      const def = data[tsid];
      for (const [src, name] of [['should_tp_top', 'gut_top'], ['should_tp_bottom', 'gut_bottom']]) {
        const code = xml.match(new RegExp(`<object id="${src}">[\\s\\S]*?<str id="code">([\\s\\S]*?)</str>`))[1];
        const live = code.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
        const gated = /pc\.startedAT\s*==/.test(live);
        const fx = runLocationEvent(createEventRuntime(), def.events, name, { now: 0, target: true });
        assert.equal(fx.some((e) => e.type === 'teleport'), !gated, `${def.name} ${name}: the source ${gated ? 'asks' : 'does not ask'} pc.startedAT`);
      }
    }
  });

  it('no traveller set down on a gut street is sent straight back (the doors, the beams, the posts)', () => {
    for (const tsid of GUTS) {
      const def = data[tsid];
      const street = loadStreet(tsid);
      const lines = platformsScreen(street);
      const events = { ...street.events, ...def.events };
      for (const a of arrivals(tsid)) {
        const rt = createEventRuntime();
        const rule = (def.arrival || []).find((r) => a.x >= r.x0 && a.x <= r.x1 && a.y >= r.y0 && a.y <= r.y1);
        for (const name of rule?.events || []) runLocationEvent(rt, events, name, { now: 0, target: true });
        const up = rt.physics.gravity?.value === -1;
        // Straight down to the first floor under the feet (or up to the first line over the head, reversed).
        let stop = up ? a.y - 400 : a.y + 600;
        for (const p of lines) {
          if (a.x < Math.min(p.x1, p.x2) || a.x > Math.max(p.x1, p.x2) || (!up && !isStandable(p))) continue;
          const y = p.y1 + ((a.x - p.x1) / ((p.x2 - p.x1) || 1)) * (p.y2 - p.y1);
          if (!up && y >= a.y && y < stop) stop = y;
          if (up && y + 140 <= a.y && y + 140 > stop) stop = y + 140;
        }
        const inside = new Set(ends(def).filter((t) => triggerHit(t, a.x, a.y)).map((t) => t.id));
        let prev = { x: a.x, y: a.y };
        for (let y = a.y; up ? y >= stop : y <= stop; y += up ? -4 : 4) {
          for (const edge of stepTriggers(ends(def), inside, new Set(), a.x, y, 0, prev)) {
            if (edge.edge !== 'enter') continue;
            const fx = edge.events.flatMap((name) => runLocationEvent(rt, events, name, { now: 0, target: true }));
            assert.ok(!fx.some((e) => e.type === 'teleport'), `${def.name}: set down by the ${a.via} at (${a.x}, ${a.y}), ${edge.trigger.id} sends them back at y ${y}`);
          }
          prev = { x: a.x, y };
        }
      }
    }
  });

  it('Duodenal Browns\' arrival regions are its two ends only, so a reload in the spiral keeps the end you came in at', () => {
    const def = data[DUO];
    assert.deepEqual(def.keepFlags, ['from_bottom', 'from_top']);
    const at = (x, y) => def.arrival.find((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1)?.events || [];
    assert.deepEqual(at(1920, 2080), ['gut_from_bottom'], 'the brown beam');
    assert.deepEqual(at(388, 543), ['gut_from_top'], 'the door from Tambra Tiss');
    for (const [x, y] of [[1000, 2900], [2370, 1800], [1500, 840], [2250, 330], [260, 1500]]) assert.deepEqual(at(x, y), [], `(${x}, ${y})`);
  });

  it('the save keeps the gut\'s started-at for its street', () => {
    assert.deepEqual(normalizePuzzleSave({ startedAt: { tsid: DUO, flags: ['from_bottom', 'x y', 3] } }).startedAt, { tsid: DUO, flags: ['from_bottom', '3'] });
    assert.equal(normalizePuzzleSave({ startedAt: { tsid: DUO, flags: [] } }).startedAt, undefined);
    assert.equal(normalizePuzzleSave({ startedAt: { tsid: 'nope', flags: ['from_top'] } }).startedAt, undefined);
  });
});

describe('#997 Duodenal Browns played through the puzzle and location-event features', () => {
  let puzzles;
  let events;
  let api;
  let jobs;
  before(async () => {
    class Display {
      constructor() { this.anchor = { set() {} }; this.scale = { set() {} }; this.children = []; this.x = 0; this.y = 0; }
      addChild(c) { this.children.push(c); return c; }
      removeChild() {}
      destroy() {}
    }
    class Texture { constructor(o) { Object.assign(this, o); } }
    class ImageSource { constructor(o) { Object.assign(this, o, { width: 1, height: 1 }); } on() { return this; } }
    class Sprite extends Display { constructor(t) { super(); this.texture = t; } }
    globalThis.PIXI = { Sprite, Container: Display, Graphics: Display, Text: Display, Texture, ImageSource, Rectangle: class {} };
    globalThis.Image ||= class { set src(v) { this._s = v; } decode() { return Promise.resolve(); } };
    const PUB = join(ROOT, 'public');
    globalThis.fetch = async (url) => ({ ok: true, json: async () => (String(url).includes('puzzle-triggers') ? raw : JSON.parse(readFileSync(join(PUB, String(url).split('?')[0]), 'utf8'))) });
    if (typeof globalThis.window === 'undefined') globalThis.window = new EventTarget();
    ({ puzzlesFeature: puzzles } = await import('../public/js/features/puzzles-feature.js?v=84e7e693'));
    ({ locationEventsFeature: events, locationEventsApi: api } = await import('../public/js/features/location-events-feature.js?v=a50e2412'));
    const { applyStreetIndex } = await import('../public/js/street-loader.js?v=d2ec8002');
    ({ streetJobsFeature: jobs } = await import('../public/js/features/street-jobs-feature.js?v=1df87ded'));
    applyStreetIndex(JSON.parse(readFileSync(join(PUB, 'assets/streets/index.json'), 'utf8')));
  });

  /** A fresh world's road gate (street-jobs-feature travelGate), standing on Duodenal Browns. */
  async function roads() {
    const engine = { started: true, mode: 'solo', streetTsid: DUO, street: loadStreet(DUO), questState: { active: {}, done: {} }, param: () => null, setData() {}, save() {}, updateHud() {} };
    jobs.init(engine);
    jobs.restore({}, engine);
    for (let i = 0; i < 300 && !jobs.closedRoads(engine)?.length; i += 1) await new Promise((r) => setTimeout(r, 10));
    return (tsid, meta) => jobs.travelGate(tsid, engine, meta);
  }

  /** The avatar on Duodenal Browns at (x, y), as a reload or an arrival puts it there; moves are set, then a tick. */
  async function enter(x, y, { saved = null, gate = () => null } = {}) {
    const street = loadStreet(DUO);
    const toasts = [];
    const engine = {
      PIXI: globalThis.PIXI, started: true, street, streetTsid: DUO,
      player: { x, y, vx: 0, vy: 0, onGround: true, height: 147 },
      platforms: null, decoViews: new Map(), entityLayer: new globalThis.PIXI.Container(),
      transientInstance: () => false, heldInstance: () => null, homeContext: () => ({ inHome: false }), busy: () => false,
      register: (t) => t, setData() {}, param: () => null, toast(t) { toasts.push(t); }, playSound() {}, pushActivity() {}, floatText() {},
      snapCamera() {}, updateHud() {}, saves: 0, save() { this.saves += 1; }, quoinState: {}, pc: { xp: 0, energy: 100, mood: 100, currants: 0, imagination: 0 },
      travelGate: (tsid, meta) => gate(tsid, meta) || { ok: true }, enter(tsid) { this.left = tsid; },
    };
    puzzles.init(engine);
    puzzles.restore(saved || {});
    await new Promise((r) => setTimeout(r, 20));
    puzzles.prepareStreet(street);
    engine.platforms = platformsScreen(street);
    events.onStreetEnter(street, engine);
    puzzles.onStreetEnter(street, engine);
    await new Promise((r) => setTimeout(r, 20));
    const tick = () => { events.onTick(1000 / 60, Date.now(), engine); puzzles.onTick(1000 / 60, Date.now(), engine); };
    const to = async (nx, ny) => {
      const p = engine.player;
      const n = Math.max(1, Math.ceil(Math.hypot(nx - p.x, ny - p.y) / 6));
      const [x0, y0] = [p.x, p.y];
      for (let i = 1; i <= n && !engine.left; i += 1) {
        p.x = x0 + ((nx - x0) * i) / n;
        p.y = y0 + ((ny - y0) * i) / n;
        tick();
      }
      await new Promise((r) => setTimeout(r, 0)); // the teleport's lock clears after its trip
    };
    const clear = () => { puzzles.onStreetClear(engine); events.onStreetClear(engine); };
    tick();
    return { engine, toasts, to, clear };
  }

  it('a player who reloads in the lower spiral leaves at the mouth', async () => {
    const w = await enter(1000, 2900);
    assert.equal(api.flag('from_bottom') || api.flag('from_top'), false, 'no arrival region down here');
    await w.to(420, 543);
    await w.to(200, 530);
    assert.equal(w.engine.left, TAMBRA, 'out of the mouth to Tambra Tiss');
    w.clear();
  });

  it('a traveller from the heart who reloads in the upper half is still one from the heart (the save\'s startedAt)', async () => {
    const a = await enter(1920, 2080);
    assert.equal(api.flag('from_bottom'), true);
    assert.equal(api.gravity(), -1, 'the brown beam turns you over');
    const saved = JSON.parse(JSON.stringify(puzzles.save()));
    assert.deepEqual(saved.startedAt, { tsid: DUO, flags: ['from_bottom'] });
    a.clear();
    const b = await enter(1500, 840, { saved });
    assert.equal(api.flag('from_bottom'), true, 'kept over the reload');
    assert.equal(api.flag('from_top'), false);
    b.clear();
  });

  it('the heart always lets the traveller out to Shim Shiri, once off the spot they were set down on', async () => {
    const w = await enter(1900, 2171);
    assert.equal(w.engine.left, undefined, 'set down on the heart\'s floor: not sent straight back');
    // #1019: well clear of it first (puzzles-feature ARM_CLEAR), not a jump or a turn over off it.
    await w.to(1900, 1950);
    await w.to(1900, 2171);
    assert.equal(w.engine.left, undefined, 'a hop off the floor and back is no trip');
    await w.to(1900, 1850);
    await w.to(1900, 2171);
    assert.equal(w.engine.left, SHIM);
    w.clear();
    // A traveller from the mouth drops down the shaft onto the heart's floor.
    const m = await enter(1950, 1500, { saved: { startedAt: { tsid: DUO, flags: ['from_top'] } } });
    await m.to(1950, 2171);
    assert.equal(m.engine.left, SHIM);
    m.clear();
  });

  it('Tambra Tiss still under construction: the mouth says what its post says and turns the traveller round', async () => {
    const gate = await roads();
    const post = gate(TAMBRA, { via: 'signpost' });
    assert.equal(post?.ok, false, 'a fresh world: Tambra Tiss is a street project');
    assert.match(post.msg, /^The road to Tambra Tiss is still under construction\./);
    const w = await enter(1500, 300, { saved: { startedAt: { tsid: DUO, flags: ['from_bottom'] } }, gate });
    await w.to(420, 543);
    await w.to(200, 530);
    assert.equal(w.engine.left, undefined, 'not into a street still being built');
    // The roads may load between the two: the mouth says what the post says by now.
    assert.deepEqual(w.toasts.filter((t) => /Tambra/.test(t)), [gate(TAMBRA, { via: 'signpost' }).msg]);
    assert.equal(api.gravity(), 1, 'on its feet at the mouth');
    assert.equal(api.flag('from_top'), true, 'now a traveller from the mouth: the bends turn them over on the way back');
    assert.deepEqual(puzzles.save().startedAt, { tsid: DUO, flags: ['from_top'] });
    w.clear();
  });

  it('arriving at the mouth from Tambra Tiss is no trip straight back; walking out again is', async () => {
    const w = await enter(388, 543);
    assert.equal(api.flag('from_top'), true);
    await w.to(600, 480);
    assert.equal(w.engine.left, undefined);
    await w.to(200, 530);
    assert.equal(w.engine.left, TAMBRA);
    w.clear();
  });

  it('off the street, its started-at is done with', async () => {
    const w = await enter(1920, 2080);
    assert.ok(puzzles.save().startedAt);
    w.clear();
    puzzles.onStreetEnter({ tsid: SHIM, label: 'Shim Shiri' }, { ...w.engine, streetTsid: SHIM });
    assert.equal(puzzles.save().startedAt, undefined);
  });
});

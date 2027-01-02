/**
 * I704: a Garden Gnome outside your apartment door (js/door-gnome.js, features/garden-gnome-feature.js, the
 * hallway's doors from features/quarter-feature.js, groddle-afternoon-site src/DoorGnomes.php and Quarter.php).
 * - A gnome stands clear of every door, ladder, lift and street door, each door with ground of its own, on every
 *   apartment floor there is.
 * - It is one saved row: set down, picked up, or come home from a door you no longer hold, it is in the pack or by
 *   the door, never both, never neither.
 * - Others see it and hear it through the word filter; not a blocked owner's words; only the nearest one talks.
 * The site's routes run on a throwaway MariaDB database (made-up streets and players, dropped at the end).
 * Run: node --test tests/door-gnome-i704.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { Display, fakePixi } from './fake-scene.js';
import { DOOR_GNOME, DOOR_GNOME_TEXT as D, DOOR_REACH, doorGnomeSpot, doorPlace, doorPlaceState, gnomesComingHome, hallDoorsOf, nearestGnome, readDoorPlace } from '../public/js/door-gnome.js?v=d1734410';
import { GNOME_CLASS, GNOME_TEXT, normalizeGnomeSlice, normalizePlaced } from '../public/js/garden-gnome.js?v=5a545d62';
import { gardenGnomeFeature as feature } from '../public/js/features/garden-gnome-feature.js?v=c7d41064';
import { quarterFeature, _resetQuarter } from '../public/js/features/quarter-feature.js?v=45874bb2';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'public/assets/streets');
const street = (tsid) => JSON.parse(readFileSync(join(dir, `${tsid}.json`), 'utf8'));
const floors = readdirSync(dir).filter((f) => /^G[A-Z0-9]{12,14}\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))).filter((s) => s.quarter?.style === 'apartment');
const GT2 = 'GDOBRNDMU2V2Q34'; // Gregarious Towers, floor 2
const VILLA = 'GQF0100000001'; // Froughtful Villa Apartments

describe('where it stands', () => {
  it('every door on every floor has a clear spot of its own, touching no door, ladder, lift or other gnome\'s ground', () => {
    assert.equal(floors.length, 15, 'eleven tower floors and four single-room buildings');
    for (const s of floors) {
      const doors = hallDoorsOf(s);
      const taken = new Map();
      for (const d of doors) {
        const spots = new Set();
        for (let x = d.x - DOOR_REACH; x <= d.x + DOOR_REACH; x += 1) {
          const at = doorGnomeSpot(s, d.lot, x);
          if (at) spots.add(`${at.x},${at.y}`);
        }
        assert.ok(spots.size, `${s.label} door ${d.lot} has none`);
        for (const key of spots) {
          const [x, y] = key.split(',').map(Number);
          assert.ok(Math.abs(x - d.x) <= DOOR_REACH, 'a few steps from its door');
          assert.ok(Math.abs(y - d.ground) <= DOOR_GNOME.floorSlope, 'on the door\'s floor');
          const row = doors.filter((o) => Math.abs(o.ground - d.ground) <= DOOR_GNOME.sameFloor);
          for (const o of row) assert.ok(Math.abs(x - o.x) >= o.w / 2 + 26, `${s.label} ${d.lot}: over door ${o.lot}`);
          for (const l of s.ladders || []) if (Math.abs(l.x - x) < l.w / 2 + 30) assert.ok(y < l.y - l.h - 40 || y > l.y + 40, `${s.label} ${d.lot}: on the ladder`);
          for (const sign of s.signposts || []) assert.ok(Math.abs(sign.x - s.bounds.l - x) > sign.w / 2, `${s.label} ${d.lot}: over the lift`);
          for (const e of s.doors || []) assert.ok(Math.abs(e.y - y) > 80 || Math.abs(e.x - x) > e.w / 2 + 25, `${s.label} ${d.lot}: over the way out`);
          assert.ok(!taken.has(`${x},${d.ground}`), `${s.label} ${d.lot}: ground of ${taken.get(`${x},${d.ground}`)}`);
          taken.set(`${x},${d.ground}`, d.lot);
          assert.deepEqual(doorGnomeSpot(s, d.lot, x), { x, y }, 'a spot kept is the same spot again');
        }
      }
      // Whatever two neighbours pick, their gnomes don't overlap (a gnome is about 55 px wide).
      const at = [...taken].map(([k, lot]) => ({ x: Number(k.split(',')[0]), g: k.split(',')[1], lot }));
      for (const a of at) for (const b of at) if (a.lot < b.lot && a.g === b.g) assert.ok(Math.abs(a.x - b.x) >= 55, `${s.label}: ${a.lot} and ${b.lot}`);
    }
  });

  it('nothing on any other street', () => {
    const quarter = street('GQRMM1100BLOCK1');
    assert.deepEqual(hallDoorsOf(quarter), []);
    assert.equal(doorGnomeSpot(quarter, quarter.quarter.lots[0].lot, 0), null);
    assert.equal(doorGnomeSpot(street(VILLA), 999, 0), null);
  });

  it('one gnome a door, set down within 300 px of a door you hold, on its floor', () => {
    const s = street(VILLA);
    const d = hallDoorsOf(s).find((x) => x.lot === 303);
    const at = (x, o = {}) => doorPlaceState(s, { mine: [303], taken: [], x, y: d.ground, ...o });
    assert.deepEqual(at(d.x - 290), { enabled: true, reason: '', lot: 303 });
    assert.equal(at(d.x - 310).reason, D.closer);
    assert.equal(at(d.x, { y: 1340 }).reason, D.closer, 'the floor below');
    assert.equal(at(d.x, { taken: [303] }).reason, D.taken);
    assert.equal(at(d.x, { mine: null }).reason, D.checking);
    assert.equal(at(d.x, { mine: [] }).reason, D.placeOnly);
    assert.equal(at(d.x + 10, { mine: [303, 304], taken: [303] }).lot, 304, 'the next door of yours');
  });

  it('its place is a name an older game keeps as it is (40 characters at most)', () => {
    assert.equal(doorPlace('LQF0100000001', 303), 'door:GQF0100000001:303');
    assert.deepEqual(readDoorPlace('door:GQF0100000001:303'), { street: 'GQF0100000001', lot: 303 });
    for (const bad of ['street', 'house:1', 'door:GQF0100000001:', 'door:x:303', null]) assert.equal(readDoorPlace(bad), null);
    for (const s of floors) for (const d of hallDoorsOf(s)) assert.equal(normalizePlaced({ id: 'a', place: doorPlace(s.tsid, d.lot), x: 1, y: 2 }).place, doorPlace(s.tsid, d.lot));
  });

  it('copy: no dashes, no emoji', () => {
    for (const line of Object.values(D)) assert.doesNotMatch(line, /[\u2013\u2014\u{1F300}-\u{1FAFF}]/u);
  });
});

describe('coming home', () => {
  const g = (id, place) => ({ id, place, x: 1, y: 1, facingLeft: true, phrases: [] });
  it('only from a door you no longer hold, or a second one by a door; never while that is not known', () => {
    const a = g('a', 'door:GQF0100000001:303');
    const b = g('b', 'door:GQF0100000001:303');
    const c = g('c', 'door:GDOBRNDMU2V2Q34:240');
    const placed = [g('s', 'street'), a, b, c];
    assert.deepEqual(gnomesComingHome(placed, null), []);
    assert.deepEqual(gnomesComingHome(placed, [{ street: 'LQF0100000001', lot: 303 }]), [b, c]);
    assert.deepEqual(gnomesComingHome(placed, []), [a, b, c]);
  });
  it('the nearest of those whose box you stand in', () => {
    const list = [100, 260, 900].map((x) => ({ g: { x } }));
    const inside = (e, px) => Math.abs(e.x - px) <= 200;
    assert.equal(nearestGnome(list, 200, (e) => inside(e, 200)), list[1]);
    assert.equal(nearestGnome(list, 170, (e) => inside(e, 170)), list[0]);
    assert.equal(nearestGnome(list, 550, (e) => inside(e, 550)), null);
  });
});

/* —— The features together —— */

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); } }
class FakeSprite extends Display { constructor(texture) { super(); this.texture = texture; this.anchor = { x: 0, y: 0, set(x, y) { this.x = x; this.y = y; } }; } }
class FakeText extends Display { constructor(o = {}) { super(); this.text = o.text; this.style = o.style; this.width = String(o.text || '').length * 8; } }
const own = { ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Text: FakeText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } };
const testPixi = new Proxy(own, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

function fakeEngine(tsid, { mode = 'solo', client = null, room = 99, blocked = [] } = {}) {
  const s = street(tsid);
  const decoViews = new Map();
  for (const d of s.layers.flatMap((l) => l.decos)) if (String(d.id || '').startsWith('apt_')) decoViews.set(d.id, new FakeSprite());
  const targets = new Set();
  const log = { toasts: [], said: [], hushed: [], saves: [], data: {} };
  const engine = {
    log, targets, mode, started: true, PIXI: testPixi, entityLayer: new Display(), decoViews, street: s, streetTsid: tsid,
    pc: { name: 'Zz', currants: 100000 }, inv: { [GNOME_CLASS]: 1 }, player: { x: 0, y: 0 }, room,
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() { log.saves.push(JSON.stringify({ inv: engine.inv[GNOME_CLASS] || 0, slice: feature.save() || {} })); },
    toast: (t) => log.toasts.push(t),
    pushActivity() {}, playSound() {}, refreshPack() {}, updateHud() {}, homeShortcutsChanged() {},
    say: (t, text) => log.said.push([t.gnomeId, text]),
    closeSay: (t) => { log.hushed.push(t.gnomeId); return 1; },
    homeContext: () => ({ owned: true, style: 'meadow', inHome: false }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'realtimeHidden') return blocked.includes(args[0]) ? true : null;
      if (typeof feature[hook] === 'function') return feature[hook](...args) ?? null;
      return typeof quarterFeature[hook] === 'function' ? quarterFeature[hook](...args) ?? null : null;
    },
  };
  return engine;
}
const gnomes = (engine) => [...engine.targets].filter((t) => t.classId === GNOME_CLASS);
const total = (engine) => (engine.inv[GNOME_CLASS] || 0) + (feature.save()?.placed || []).length;
let clock = 1_000_000;
let realNow;
function tick(engine, ms = 250) { for (let t = 0; t < ms; t += 50) { clock += 50; feature.onTick(50, clock, engine); } }
function standBy(engine, lot, dx = -60) {
  const d = hallDoorsOf(engine.street).find((x) => x.lot === lot);
  engine.player = { x: d.x + dx, y: d.ground };
  return d;
}
let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; realNow = Date.now; Date.now = () => clock; });
after(() => { globalThis.PIXI = savedPixi; Date.now = realNow; });
beforeEach(() => { _resetQuarter(); feature._reset(); });

describe('by your own door (solo)', () => {
  function hall(tsid = GT2, lot = 240) {
    const engine = fakeEngine(tsid);
    quarterFeature.restore({ apartment: { street: tsid, lot, paid: 1000 } }, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    tick(engine);
    return engine;
  }
  for (const [tsid, lot, name] of [[GT2, 240, 'an older tower\'s floor'], [VILLA, 303, 'a single-room building'], [VILLA, 301, 'the end door there']]) {
    it(`${name}: Place, Teach, Flip and Pick up, one gnome all along`, () => {
      const engine = hall(tsid, lot);
      const [far] = feature.packVerbs(GNOME_CLASS, engine);
      assert.deepEqual([far.enabled, far.reason], [false, D.closer]);
      standBy(engine, lot);
      assert.equal(feature.packVerbs(GNOME_CLASS, engine)[0].enabled, true);
      assert.equal(feature.runPackVerb(GNOME_CLASS, 'gnome_place', engine), true);
      const [row] = feature.save().placed;
      assert.equal(row.place, doorPlace(tsid, lot));
      assert.deepEqual({ x: row.x, y: row.y }, doorGnomeSpot(engine.street, lot, engine.player.x));
      assert.equal(gnomes(engine).length, 1);
      assert.equal(total(engine), 1);
      tick(engine);
      assert.equal(gnomes(engine).length, 1, 'not drawn twice');
      engine.inv[GNOME_CLASS] = 1;
      assert.equal(feature.packVerbs(GNOME_CLASS, engine)[0].reason, D.taken, 'one a door');
      assert.equal(feature.runPackVerb(GNOME_CLASS, 'gnome_place', engine), false);
      engine.inv = {};
      const [t] = gnomes(engine);
      assert.deepEqual(feature.verbsFor(t, engine).map((v) => v.id), ['teach', 'flip', 'pickup']);
      feature.runVerb(t, 'flip', engine);
      assert.equal(feature.save().placed[0].facingLeft, false);
      assert.equal(feature.runVerb(t, 'pickup', engine), true);
      assert.equal(engine.inv[GNOME_CLASS], 1);
      assert.equal(feature.save().placed, undefined);
      assert.equal(feature.save().packed[0].facingLeft, false, 'it keeps what it knows');
      assert.equal(gnomes(engine).length, 0);
      for (const s of engine.log.saves.map((x) => JSON.parse(x))) assert.equal(s.inv + (s.slice.placed || []).length, 1, 'one in every save');
    });
  }

  it('sold: it comes back to the pack once, with its words, in one save', () => {
    const engine = hall();
    standBy(engine, 240);
    feature.runPackVerb(GNOME_CLASS, 'gnome_place', engine);
    const saved = feature.save();
    saved.placed[0].phrases = ['Shoes off.'];
    feature.restore(saved);
    tick(engine);
    assert.equal(total(engine), 1);
    quarterFeature.restore({}, engine); // the apartment is gone
    quarterFeature.onStreetEnter(engine.street, engine);
    tick(engine, 1000);
    assert.equal(engine.inv[GNOME_CLASS], 1);
    assert.deepEqual(feature.save(), { packed: [{ facingLeft: true, phrases: ['Shoes off.'] }] });
    assert.deepEqual(engine.log.toasts.filter((t) => t === D.home), [D.home], 'told once');
    for (const s of engine.log.saves.map((x) => JSON.parse(x))) assert.equal(s.inv + (s.slice.placed || []).length, 1);
    // The same old save loaded again elsewhere (a second tab): the pack in it is that save's own.
    engine.inv = {};
    feature.restore(saved);
    tick(engine, 1000);
    assert.equal(total(engine), 1);
  });

  it('a full pack: it waits by the old door, says so once, and comes when there is room', () => {
    const engine = hall();
    engine.inv = {};
    feature.restore({ placed: [{ id: 'a', place: doorPlace(GT2, 260), x: 10, y: 10, phrases: [] }] });
    let room = 0;
    engine.query = ((q) => (hook, ...a) => (hook === 'packRoom' ? room : q(hook, ...a)))(engine.query);
    tick(engine, 2000);
    assert.equal(feature.save().placed.length, 1);
    assert.equal(engine.inv[GNOME_CLASS], undefined);
    assert.deepEqual(engine.log.toasts.filter((t) => t === D.waiting), [D.waiting]);
    room = 1;
    tick(engine, 500);
    assert.equal(engine.inv[GNOME_CLASS], 1);
    assert.equal(feature.save().placed, undefined);
  });

  it('away from any home the reason names your apartment door once you hold one; Glitch\'s own line otherwise', () => {
    const engine = hall();
    engine.street = { tsid: 'GIF101NCNU112O2' };
    assert.equal(feature.packVerbs(GNOME_CLASS, engine)[0].reason, D.placeOnly);
    _resetQuarter();
    assert.equal(feature.packVerbs(GNOME_CLASS, engine)[0].reason, GNOME_TEXT.placeOnly);
  });

  it('an old save loads as it was', () => {
    const old = { placed: [{ facingLeft: true, phrases: ['Hi'], id: 'a', place: 'street', x: 5, y: 6 }], packed: [{ facingLeft: false, phrases: [] }] };
    feature.restore(old);
    assert.deepEqual(feature.save(), old);
    assert.deepEqual(normalizeGnomeSlice(old), old);
  });
});

describe('in the hallway with others (multiplayer)', () => {
  const s = street(GT2);
  const X = Object.fromEntries(hallDoorsOf(s).map((d) => [d.lot, d]));
  const gn = (lot, phrases) => ({ ...doorGnomeSpot(s, lot, X[lot].x), facingLeft: true, phrases });
  const answer = (more = {}) => ({
    street: GT2,
    lots: [
      { lot: 210, owner: { id: 7, name: 'Zz Ada' }, gnome: gn(210, ['Hello from Ada']) },
      { lot: 220, owner: { id: 8, name: null, hidden: true }, gnome: gn(220, ['Hello from nobody']) },
      { lot: 240, owner: { id: 9, name: 'Zz' } },
    ],
    held: { lot: null, apartment: { street: GT2, lot: 240, paid: 1000 } }, holdings: [{ street: GT2, lot: 240, kind: 'apartment', paid: 1000 }], signKinds: ['apartment'], ...more,
  });
  async function hall(body, opts = {}) {
    globalThis.GRODDLE_MP_BOOT = { player: { id: 9 }, nonce: '' };
    globalThis.document = globalThis.document || { baseURI: 'https://groddle.localhost/play/online/' };
    const emotes = [];
    const listeners = {};
    const client = { me: { id: 9 }, state: 'online', on: (k, fn) => { listeners[k] = fn; return () => {}; }, send: () => true, emote: (w) => emotes.push(w) };
    const engine = fakeEngine(GT2, { mode: 'multiplayer', client, ...opts });
    const was = globalThis.fetch;
    const box = { body, posts: [] };
    globalThis.fetch = async (url, o = {}) => {
      if (o.method === 'POST') box.posts.push([String(url), JSON.parse(o.body)]);
      if (!box.body) return new Response('{}', { status: 500 });
      return new Response(JSON.stringify(box.body), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    await new Promise((r) => setTimeout(r, 30));
    tick(engine);
    return { engine, box, emotes, listeners, done: () => { globalThis.fetch = was; delete globalThis.GRODDLE_MP_BOOT; } };
  }
  const by = (engine, lot) => gnomes(engine).find((t) => t.gnomeId === `door-${lot}`);

  it('their gnomes stand by their doors; only Report, and a hidden owner stays unnamed', async () => {
    const { engine, done } = await hall(answer());
    try {
      assert.deepEqual(gnomes(engine).map((t) => t.gnomeId).sort(), ['door-210', 'door-220']);
      assert.equal(by(engine, 210).subtitle, 'That belongs to Zz Ada.');
      assert.equal(by(engine, 220).subtitle, 'That belongs to a neighbor.');
      assert.deepEqual(feature.verbsFor(by(engine, 210), engine).map((v) => v.id), ['report']);
      assert.equal(feature.runVerb(by(engine, 210), 'pickup', engine), false);
      assert.equal(feature.save(), undefined, 'never saved here');
    } finally { done(); }
  });

  it('only the nearest talks, and a new line hushes the last', async () => {
    const { engine, done } = await hall(answer());
    try {
      engine.player = { x: by(engine, 210).sprite.x - 20, y: X[210].ground };
      const mid = (by(engine, 210).sprite.x + by(engine, 220).sprite.x) / 2;
      assert.ok(Math.abs(by(engine, 210).sprite.x - mid) < 200, 'both boxes reach the middle');
      tick(engine, 1500);
      assert.deepEqual(engine.log.said, [['door-210', 'Hello from Ada']]);
      engine.player = { x: mid + 10, y: X[210].ground };
      tick(engine, 1500);
      assert.deepEqual(engine.log.said.map(([id]) => id), ['door-210', 'door-220']);
      assert.ok(engine.log.hushed.includes('door-210'));
      // Gone before it could speak: it says nothing from afar.
      feature._reset();
      engine.log.said.length = 0;
      tick(engine);
      engine.player = { x: by(engine, 210).sprite.x, y: X[210].ground };
      tick(engine, 300);
      engine.player = { x: by(engine, 220).sprite.x + 100, y: X[210].ground };
      tick(engine, 1500);
      assert.deepEqual(engine.log.said.map(([id]) => id), ['door-220']);
    } finally { done(); }
  });

  it('in front of a door Enter is the door\'s; beside a gnome it is the gnome\'s too', async () => {
    const { engine, done } = await hall(answer());
    try {
      for (const lot of [210, 220]) {
        engine.player = { x: X[lot].x - 60, y: X[lot].ground };
        tick(engine);
        assert.ok(gnomes(engine).every((t) => t.clickOnly === true), `at door ${lot}`);
        engine.player = { x: by(engine, lot).sprite.x, y: X[lot].ground };
        tick(engine);
        assert.equal(by(engine, lot).clickOnly, false);
      }
    } finally { done(); }
  });

  it('a player you block says nothing', async () => {
    const { engine, done } = await hall(answer(), { blocked: [7] });
    try {
      engine.player = { x: by(engine, 210).sprite.x, y: X[210].ground };
      tick(engine, 1500);
      assert.deepEqual(engine.log.said, []);
      assert.deepEqual(feature.verbsFor(by(engine, 210), engine), []);
    } finally { done(); }
  });

  it('yours too: set down, and the site\'s word that the door is not yours brings it back once', async () => {
    const { engine, box, listeners, done } = await hall(answer());
    try {
      standBy(engine, 240);
      assert.equal(feature.runPackVerb(GNOME_CLASS, 'gnome_place', engine), true);
      tick(engine);
      assert.equal(gnomes(engine).length, 3);
      assert.equal(total(engine), 1);
      box.body = answer({ lots: answer().lots.slice(0, 2), held: { lot: null, apartment: null }, holdings: [] });
      listeners.overlay({ e: 'quarter_lot' });
      await new Promise((r) => setTimeout(r, 30));
      tick(engine, 1000);
      assert.equal(engine.inv[GNOME_CLASS], 1);
      assert.equal(feature.save().placed, undefined);
      assert.equal(gnomes(engine).length, 2);
    } finally { done(); }
  });

  it('the hallway is told once for a run of changes; a report goes to the site by street and door', async () => {
    const { engine, box, emotes, done } = await hall(answer());
    engine.gnomeSaveStore = { state: 'dirty', async flush() { emotes.push('saved'); this.state = 'saved'; return 'saved'; } };
    try {
      standBy(engine, 240);
      feature.runPackVerb(GNOME_CLASS, 'gnome_place', engine);
      feature.runVerb(gnomes(engine).find((t) => !t.subtitle), 'flip', engine);
      assert.deepEqual(emotes, []);
      await new Promise((r) => setTimeout(r, 1500));
      assert.deepEqual(emotes, ['saved', 'quarter_lot'], 'both changes in one word, once the site has the save');
      await engine.query('hallGnomeReport', GT2, 210, 'Rude');
      const [url, body] = box.posts.at(-1);
      assert.match(url, /groddle\/v1\/quarter\/gnome\/report/);
      assert.deepEqual(body, { street: GT2, lot: 210, why: 'Rude' });
    } finally { done(); }
  });

  it('while the site has not said what you hold, nothing moves and nothing is set down', async () => {
    const { engine, done } = await hall(null);
    try {
      engine.inv = { [GNOME_CLASS]: 1 };
      feature.restore({ placed: [{ id: 'a', place: doorPlace(GT2, 240), x: 10, y: 10, phrases: [] }] });
      standBy(engine, 240);
      tick(engine, 1000);
      assert.equal(feature.save().placed.length, 1);
      assert.equal(feature.packVerbs(GNOME_CLASS, engine)[0].reason, D.checking);
    } finally { done(); }
  });
});

/* —— The site —— */

const skipSite = (!HAS_SITE && 'the site is not beside the game') || (!HAS_PHP && 'no php');
const php = (code) => JSON.parse(execFileSync(PHP, ['-r', `spl_autoload_register(function($c){ $f = ${JSON.stringify(SITE_DIR)} . '/src/' . basename(str_replace('\\\\', '/', $c)) . '.php'; if (is_file($f)) require $f; }); use Groddle\\Minn\\DoorGnomes; use Groddle\\Minn\\LedgerMath; use Groddle\\Minn\\Economy; ${code}`], { encoding: 'utf8' }));

describe('what the site tells the hallway (DoorGnomes.php)', { skip: skipSite }, () => {
  it('the numbers are the game\'s', () => {
    assert.equal(php('echo json_encode(DoorGnomes::REACH);'), DOOR_REACH);
    assert.equal(php('echo json_encode(DoorGnomes::place("LQF0100000001", 303));'), doorPlace('GQF0100000001', 303));
  });
  it('every spot the game sets one on is taken, on every floor; far off, up in the air, or by another door it is not', () => {
    const asks = [];
    for (const s of floors) {
      for (const d of hallDoorsOf(s)) {
        for (const nx of [d.x - 300, d.x, d.x + 300]) {
          const at = doorGnomeSpot(s, d.lot, nx);
          asks.push([s.tsid, d.lot, at.x, at.y, true]);
          asks.push([s.tsid, d.lot, at.x + 700, at.y, false], [s.tsid, d.lot, at.x, at.y - 60, false]);
        }
      }
    }
    const out = php(`$o = []; $j = []; foreach (json_decode('${JSON.stringify(asks)}', true) as [$s, $lot, $x, $y]) { $j[$s] ??= json_decode(file_get_contents('${dir}/' . $s . '.json'), true); $st = json_decode(json_encode(['systems' => ['features' => ['garden-gnome' => ['placed' => [['place' => 'street', 'x' => 1, 'y' => 1], ['place' => "door:$s:$lot", 'x' => $x, 'y' => $y, 'phrases' => []]]]]]])); $o[] = DoorGnomes::row($st, $j[$s], $s, $lot) !== null; } echo json_encode($o);`);
    out.forEach((ok, i) => assert.equal(ok, asks[i][4], JSON.stringify(asks[i])));
  });
  it('phrases: three, 150 characters, no tags, through the word filter', () => {
    const got = php('echo json_encode(DoorGnomes::phrases(["<b>Hi</b>  there", "", 5, "shit", str_repeat("a", 400), "one too many"]));');
    assert.equal(got.length, 3);
    assert.equal(got[0], 'Hi there');
    assert.doesNotMatch(got[1], /shit/);
    assert.equal(got[2].length, 150);
    assert.deepEqual(php('echo json_encode([DoorGnomes::phrases(null), DoorGnomes::row(null, null, "GQF0100000001", 303)]);'), [[], null]);
  });
  it('the ledger counts it the same by the door and in the pack', () => {
    const count = (inv, placed) => php(`echo json_encode(LedgerMath::holdings(['playerState' => json_encode(['inventory' => (object) ${inv ? `['npc_garden_gnome' => ${inv}]` : '[]'}, 'player' => ['currants' => 0], 'systems' => ['features' => ['garden-gnome' => ['placed' => ${placed ? "[['id' => 'a', 'place' => 'door:GQF0100000001:303', 'x' => 1, 'y' => 1, 'phrases' => []]]" : '[]'}]]]])], Economy::shared()));`).items.npc_garden_gnome;
    assert.equal(count(1, false), 1);
    assert.equal(count(0, true), 1);
  });
});

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipSite || phpSkip('mysqli') || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)') || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

/** Ada (7) has 303 and a gnome there, her name hidden; Bo (8) lives next door; Cy (9) has 301 and no gnome; Di (10) blocks Ada; Eve (11) is a second character of Ada's login. */
const FIXTURE = String.raw`<?php
declare(strict_types=1);
[, $engine, $extension, $public, $host, $user, $pass] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('t', 48));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    if (str_starts_with($class, 'Groddle\\Minn\\') && is_file($file = $extension . '/src/' . substr($class, 13) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);
use Groddle\Minn\{Buddies, Characters, Logins, MultiplayerSave, PlayerReports, Quarter, AdminConsole, TicketStore};
use Minn\Auth\Capabilities;
use Minn\Content\{Reader, Site};
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\{Method, Request};
use Minn\RestError;
use Minn\Runtime\DbDelta;
const ST = 'GQF0100000001';
$name = 'test_groddle_gnome_' . bin2hex(random_bytes(4));
$root = new mysqli($host, $user, $pass);
$root->query("CREATE DATABASE {$name}");
$out = [];
try {
    $conn = new mysqli($host, $user, $pass, $name);
    $conn->set_charset('utf8mb4');
    $conn->query("CREATE TABLE wp_options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name))");
    $conn->query('CREATE TABLE wp_usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id))');
    $conn->query("CREATE TABLE wp_users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID))");
    $db = new Db($conn, 'wp_');
    $site = new Site($db);
    $site->setOption('home', 'https://groddle.test');
    $site->setOption('groddle_static_root', $public);
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements['wp_' . $tn] = 'CREATE TABLE IF NOT EXISTS wp_' . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $now = gmdate('Y-m-d H:i:s');
    $save = static function (int $id, array $placed) use ($db, $now): void {
        $state = ['inventory' => (object) [], 'player' => ['currants' => 0, 'level' => 30], 'systems' => ['home' => ['owned' => true, 'style' => 'meadow'], 'features' => ['homes' => (object) [], 'garden-gnome' => ['placed' => $placed]]]];
        $db->execute('REPLACE INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$id, json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), $now]);
    };
    foreach ([7 => 'Zz Ada', 8 => 'Zz Bo', 9 => 'Zz Cy', 10 => 'Zz Di', 11 => 'Zz Eve'] as $id => $char) {
        $db->execute('INSERT INTO ' . $db->table('users') . ' (ID, user_login, user_email, user_registered, display_name) VALUES (?, ?, ?, ?, ?)', [$id, "player-{$id}", "p{$id}@groddle.test", $now, "player-{$id}"]);
        $db->execute('INSERT INTO ' . $db->table('usermeta') . ' (user_id, meta_key, meta_value) VALUES (?, ?, ?)', [$id, 'wp_capabilities', serialize(['subscriber' => true])]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), $now]);
        $save($id, []);
    }
    $gnome = static fn (int $lot, int $x, array $more = []): array => $more + ['id' => 'g' . $lot, 'place' => 'door:' . ST . ':' . $lot, 'x' => $x, 'y' => 369, 'facingLeft' => false, 'phrases' => ['Shoes off, stories on. Welcome!', 'shit']];
    $save(7, [$gnome(303, 965), $gnome(303, 940, ['phrases' => ['a second one']]), $gnome(302, 700)]);
    $save(8, [$gnome(304, 1210, ['phrases' => []])]);
    $db->execute('INSERT INTO ' . $db->table(Logins::TABLE) . ' (user_id, login_id, created_at) VALUES (11, 7, ?), (7, 7, ?)', [$now, $now]);
    $t = $db->table(Quarter::TABLE);
    foreach ([[303, 7, 0], [304, 8, 1], [301, 9, 1]] as [$lot, $id, $show]) {
        $db->execute("INSERT INTO {$t} (street, lot, user_id, kind, claimed_at, paid, show_name) VALUES (?, ?, ?, 'apartment', ?, 1000, ?)", [ST, $lot, $id, $now, $show]);
    }
    $db->execute('INSERT INTO ' . $db->table(Buddies::IGNORES) . ' (user_id, ignored_id, added_at) VALUES (10, 7, ?)', [$now]);
    $caps = Capabilities::fromDb($db);
    $call = static function (int $as, Method $m, string $path, ?array $body, Closure $work) use ($db, $site, $caps): array {
        $r = new Request($m, $path, [], $body === null ? [] : ['content-type' => 'application/json'], [], $body === null ? '' : (string) json_encode($body), true, 'groddle.test');
        try {
            $res = $work(new Quarter(new Seams($db, $site, $r, Reader::forUser($as, $caps, '', "token-{$as}"))), $r);
            return ['http' => $res->status] + (array) json_decode($res->body, true);
        } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode, 'text' => $e->getMessage()];
        }
    };
    $block = static fn (int $as): array => $call($as, Method::Get, '/groddle/v1/quarter/' . ST, null, static fn (Quarter $q, Request $r) => $q->block($r, ST));
    $lots = static fn (int $as): array => array_column($block($as)['lots'], null, 'lot');
    $report = static fn (int $as, int $lot, string $why = ''): array => $call($as, Method::Post, '/groddle/v1/quarter/gnome/report', ['street' => ST, 'lot' => $lot, 'why' => $why], static fn (Quarter $q, Request $r) => $q->gnomeReport($r));
    $out['asBo'] = $lots(8);
    $out['asAda'] = $lots(7);
    $out['asDi'] = $lots(10)[303];
    $out['report'] = $report(8, 303, 'Rude words');
    $out['again'] = $report(8, 303);
    $out['self'] = $report(7, 303);
    $out['sibling'] = $report(11, 303);
    $out['blocked'] = $report(10, 303);
    $out['silent'] = $report(9, 304);
    $out['none'] = [$report(8, 301), $report(8, 302), $report(8, 999)];
    $out['rows'] = $db->rows('SELECT reporter_id, reported_id, context_ref, chat_lines FROM ' . $db->table(PlayerReports::TABLE));
    $out['tables'] = json_encode([$db->rows('SELECT * FROM ' . $db->table(TicketStore::TABLE)), $db->rows('SELECT * FROM ' . $db->table(TicketStore::MESSAGES))]);
    $out['admin'] = PlayerReports::forTicket($db, (int) $out['report']['ticket'], []);
    $db->execute("UPDATE {$t} SET user_id = 9 WHERE lot = 303");
    $out['sold'] = $lots(8)[303];
    $db->execute("UPDATE {$t} SET user_id = 7 WHERE lot = 303");
    AdminConsole::banLogin($db, 7, 'test', 1);
    $out['banned'] = $lots(8)[303]['gnome'] ?? null;
} catch (Throwable $e) {
    $out['error'] = get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
} finally {
    $root->query("DROP DATABASE IF EXISTS {$name}");
}
echo json_encode($out);
`;

describe('the routes (a throwaway database)', { skip: skipDb }, () => {
  let out;
  before(() => {
    const tmp = mkdtempSync(join(tmpdir(), 'door-gnome-'));
    try {
      mkdirSync(join(tmp, 'x'));
      writeFileSync(join(tmp, 'x/run.php'), FIXTURE);
      out = JSON.parse(execFileSync(PHP, [...phpArgs, join(tmp, 'x/run.php'), engineDir, SITE_DIR, join(root, 'public'), db.host, db.user, db.pass], { encoding: 'utf8', maxBuffer: 1 << 26 }));
    } finally { rmSync(tmp, { recursive: true, force: true }); }
    assert.equal(out.error, undefined, out.error);
  });

  it('everyone in the hallway gets the first gnome by each held door, filtered, a hidden owner unnamed', () => {
    const g = out.asBo[303];
    assert.deepEqual([g.gnome.x, g.gnome.y, g.gnome.facingLeft, g.gnome.phrases[0]], [965, 369, false, 'Shoes off, stories on. Welcome!']);
    assert.equal(g.gnome.phrases.length, 2);
    assert.doesNotMatch(JSON.stringify(g), /shit|Zz Ada|a second one/);
    assert.deepEqual({ ...g.owner, id: 0 }, { id: 0, name: null, hidden: true });
    assert.notEqual(g.owner.id, 7, 'nor which player it is: the lot\'s stand-in number (Quarter::standIn)');
    assert.deepEqual(out.asBo[304].gnome.phrases, []);
    assert.equal(out.asBo[301].gnome, undefined);
    assert.equal(out.asBo[302], undefined, 'a gnome by a door its owner does not hold is nobody\'s to see');
    assert.equal(out.asAda[303].gnome.phrases.length, 2);
  });
  it('a block takes its words away; so does a ban; a sold door has none', () => {
    assert.deepEqual(out.asDi.gnome.phrases, []);
    assert.deepEqual(out.banned?.phrases ?? [], []);
    assert.equal(out.sold.gnome, undefined);
  });
  it('a report: a ticket and the words, naming the owner to the administrators only', () => {
    assert.deepEqual([out.report.http, out.report.status], [201, 'reported']);
    assert.deepEqual([out.again.http, out.again.status], [200, 'already']);
    assert.equal(out.rows.length, 1);
    assert.deepEqual([Number(out.rows[0].reporter_id), Number(out.rows[0].reported_id), out.rows[0].context_ref], [8, 7, 'gnome:GQF0100000001:303']);
    assert.equal(out.admin.reported.name, 'Zz Ada');
    assert.deepEqual(out.admin.lines.map((l) => l.text)[0], 'Shoes off, stories on. Welcome!');
    assert.doesNotMatch(out.tables, /Zz Ada/, 'the reporter reads the ticket');
    assert.match(out.tables, /303 Froughtful Villa Apartments/);
    assert.match(out.tables, /Rude words/);
  });
  it('refused: your own, your other character\'s, one that says nothing to you, no gnome there', () => {
    assert.deepEqual([out.self.code, out.sibling.code], ['groddle_gnome_report_self', 'groddle_gnome_report_self']);
    for (const r of [out.blocked, out.silent, ...out.none]) assert.deepEqual([r.http, r.code], [404, 'groddle_gnome_missing']);
  });
});

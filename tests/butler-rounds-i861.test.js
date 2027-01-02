/**
 * I861: during "The Good Neighbor" (2 points for each Butler you leave a package with, once a Feat) a tick stands over
 * a Butler you have given to, and the Feat's card lists those homes and the Butlers that were full when you were there.
 * What was given is the site's word; what was full is only what the visit showed; another run of the Feat starts over.
 *
 * Run: node --test tests/butler-rounds-i861.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { BUTLER_ROUNDS_TEXT, addGiven, butlerRoundRows, butlerRoundsFor, fullAgo, normalizeButlerRounds, noteButler } from '../public/js/butler-rounds.js?v=cf36217e';
import { normalizeNeighboursSlice } from '../public/js/neighbours-mp.js?v=d745bceb';
import { neighboursMpFeature } from '../public/js/features/neighbours-mp-feature.js?v=7bb26685';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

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
const skipDb = (!HAS_SITE && 'no site repo') || phpSkip('mysqli') || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found') || (!reachable && 'no MariaDB (set GRODDLE_TEST_MYSQL)');


const H = 3_600_000;
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('I861: the list (pure)', () => {
  it('given stays given, full goes once there is room, and a run of its own starts empty', () => {
    let r = butlerRoundsFor(null, 5);
    r = noteButler(r, { id: 7, name: 'Zz Ada', at: 1 * H, state: 'full' });
    r = noteButler(r, { id: 8, name: '', at: 2 * H, state: 'full' });
    r = noteButler(r, { id: 7, name: 'Zz Ada', at: 3 * H, state: 'given' });
    assert.equal(noteButler(r, { id: 7, name: 'Zz Ada', at: 4 * H, state: 'full' }), r);
    assert.equal(noteButler(r, { id: 7, name: 'Zz Ada', at: 4 * H, state: 'given' }), r, 'the first package is the one that counts');
    assert.equal(noteButler(r, { id: 9, name: 'Zz Cy', at: 4 * H, state: 'room' }), r, 'a home with room and nothing given is no row');
    assert.deepEqual(butlerRoundRows(r, { now: 4 * H }), [{ id: 7, name: 'Zz Ada', given: true, label: 'Given' }, { id: 8, name: 'Someone', given: false, label: 'Full, 2 hours ago' }]);
    assert.deepEqual(noteButler(r, { id: 8, at: 5 * H, state: 'room' }).rows.map((x) => x.id), [7]);
    assert.deepEqual(butlerRoundsFor(r, 6), { run: 6, rows: [] });
  });

  it('takes the site\'s word on what was given, and keeps the name the visit showed', () => {
    let r = noteButler(butlerRoundsFor(null, 5), { id: 7, name: 'Zz Ada', at: 5, state: 'full' });
    r = addGiven(r, { given: [{ id: 7, name: null, at: 9 }, { id: 8, name: null, at: 8 }, { id: 9, name: 'Zz Cy', at: 7 }, { id: 'x' }, null] });
    assert.deepEqual(butlerRoundRows(r).map((x) => [x.name, x.given]), [['Zz Ada', true], ['Someone', true], ['Zz Cy', true]]);
    assert.equal(addGiven(r, { given: [{ id: 9, name: 'Zz Cy', at: 7 }] }), r, 'heard again it changes nothing');
    assert.equal(addGiven(r, {}), r);
  });

  it('a save keeps it clean, and a save from before has none', () => {
    assert.deepEqual(normalizeNeighboursSlice({}).butlers, { run: 0, rows: [] });
    assert.deepEqual(normalizeButlerRounds({ run: 5, rows: [{ id: 7, name: ' A ', at: 9, state: 'given' }, { id: 7, at: 1, state: 'full' }, { id: 8, at: 1, state: 'nosy' }, { id: 0, at: 1, state: 'full' }] }), { run: 5, rows: [{ id: 7, name: 'A', at: 9, state: 'given' }] });
    assert.deepEqual([0, 59, 60, 119, 3600, 7200].map((s) => fullAgo(s * 1000)), ['just now', 'just now', '1 minute ago', '1 minute ago', '1 hour ago', '2 hours ago']);
    for (const v of Object.values(BUTLER_ROUNDS_TEXT)) assert.doesNotMatch(String(typeof v === 'function' ? v(2) : v), /[\u2013\u2014]/);
  });
});

describe('I861: on a visit', () => {
  const saved = {};
  const listeners = new Map();
  const asked = [];
  let engine;
  let session;
  let given;
  let full = false;
  let feat = 'visiting_stones';
  let run = 41;
  const start = Date.now() - 6 * H;
  const say = (type, msg) => { for (const fn of listeners.get(`msg:${type}`) || []) fn(msg); };
  const left = (over) => say('butler_left', { owner: 7, op: 'butler-0123456789abcdef', status: 'settled', item: { c: 'apple', n: 1 }, message: false, ...over });
  const list = () => neighboursMpFeature.butlerRounds(engine);
  const visit = async () => {
    assert.equal(await session.visitHome(7), true);
    await wait(5);
    return session.butler;
  };

  before(async () => {
    for (const k of ['document', 'fetch', 'groddleNeighbours', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const path = String(url).split('/wp-json/groddle/v1/')[1];
      if (path === undefined) return { status: 404, ok: false, headers: { get: () => null }, json: async () => null };
      if (path.startsWith('butler/given')) asked.push(path);
      if (path.startsWith('butler/given') && !given) return { status: 404, ok: false, headers: { get: () => null }, json: async () => ({ code: 'rest_no_route' }) };
      const out = path === 'homes/7' ? { owner: { id: 7, name: 'Zz Ada' }, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] } }, key: false, pass: { token: 'pass.sig', expiresIn: 1800 }, butler: { owned: true, name: 'Pip', parts: {}, post: null, packagesFull: full } }
        : path.startsWith('butler/given') ? given : path === 'homes/visitors' ? { allow: false } : { given: [], received: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const client = { state: 'online', me: { id: 1, name: 'Zz Bo' }, on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); }, send() { return true; } };
    const entityLayer = new Display();
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi, entityLayer, groundY: 870, streetTsid: 'GLI32N0F1UD114O', street: { label: 'Archimedes Acres', hubName: 'Groddle Meadow' }, player: { x: 100, y: 870 }, inv: { apple: 3 }, interactables: [], data: {},
      query: (hook) => (hook === 'realtimeClient' ? client : hook === 'sharedFeatRun' ? { feat, run, start, end: start + 24 * H, offset: 250 } : null),
      param: () => null, homeContext: () => ({ inHome: false, room: 'street' }), transientInstance: () => false, setData(k, v) { engine.data[k] = v; }, toast() {}, pushActivity() {}, achievement() {}, say() {}, playSound() {}, save() {}, featsIncrement() {},
      register(t) { engine.interactables.push(t); return t; },
      clear() { for (const s of [...entityLayer.children]) entityLayer.removeChild(s); neighboursMpFeature.onStreetClear?.(engine); engine.interactables = []; },
      enterScene(scene) { engine.clear(); engine.streetTsid = scene.tsid; },
      async enter(tsid) { engine.clear(); engine.streetTsid = tsid; neighboursMpFeature.onStreetEnter(engine.street, engine); },
    };
    neighboursMpFeature.onTick(16, 0, engine);
    await wait(5);
    session = globalThis.groddleNeighbours;
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('a full Butler is listed as full, then ticked once it takes a package', async () => {
    given = { given: [{ id: 12, name: 'Zz Cy', at: start + H }] };
    full = true;
    const b = await visit();
    assert.equal(asked[0], `butler/given?since=${start + 250}`, 'since the Feat began, by the server\'s clock');
    assert.deepEqual(list().map((r) => [r.name, r.label]), [['Zz Ada', 'Full, just now'], ['Zz Cy', 'Given']]);
    assert.equal(b.tick ?? null, null);
    left({ status: 'refused', why: 'full', text: "Sorry, I can't carry any more packages." });
    assert.equal(list()[0].given, false);
    left({ item: null, message: true });
    assert.equal(list()[0].given, false, 'a message alone does not count');
    left({});
    assert.deepEqual(list().map((r) => [r.name, r.label]), [['Zz Ada', 'Given'], ['Zz Cy', 'Given']]);
    assert.ok(b.tick, 'the tick is over it');
    assert.match(b.target.subtitle, /Zz Ada's Butler, you gave here this Feat/);
    await wait(5);
    assert.equal(asked.length, 1, 'the site is not asked again each time');
  });

  it('comes back ticked, and is gone on another Feat and in the next run', async () => {
    const b = await visit();
    assert.ok(b.tick);
    feat = 'pet_only';
    run = 42;
    assert.equal(list(), null, 'nothing on another Feat\'s card');
    const c = await visit();
    assert.equal(c.tick ?? null, null);
    assert.match(c.target.subtitle, /Butler$/);
    feat = 'visiting_stones';
    run = 52;
    full = false;
    given = null; // a site from before this
    assert.deepEqual(list(), []);
    await visit();
    const n = asked.length;
    left({});
    assert.deepEqual(list().map((r) => r.label), ['Given'], 'the game\'s own word is enough');
    await wait(5);
    assert.equal(asked.length, n, 'and it is not asked again');
  });
});

describe('I861 site: only your own packages', { skip: skipDb }, () => {
  it('names each home once since the Feat began, and no name its owner hides', () => {
    const r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/butler/butler-given-i861.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
    assert.equal(r.error, undefined, r.error);
    assert.deepEqual(r.given, [{ id: 11, name: null, at: r.start + 7000 }, { id: 10, name: 'Zz Cy', at: r.start + 5000 }, { id: 9, name: 'Zz Ada', at: r.start + 1000 }]);
    assert.deepEqual(r.noSince, [11, 10, 9, 13], 'two days back at most');
    assert.deepEqual(r.wrongSince, r.noSince);
    assert.deepEqual(r.cy.map((x) => x.id), [9]);
    assert.deepEqual(r.ada, []);
  });
});

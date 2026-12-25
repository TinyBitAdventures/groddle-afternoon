/**
 * #1373 (R85/R3): Butler capacity omitted & double-send race.
 *
 * - Site (`Neighbours::butlerView()` + `Neighbours::visit()`): exposes `packagesFull` and
 *   `messagesFull` computed with `ButlerParcels::room()` over both the owner's save and waiting
 *   untaken parcel rows.
 * - Site (`ButlerParcels::take()`): retrying a prior op that was voided for `short` returns
 *   `short` (`TEXT_SHORT`), never falsely `full` / `TEXT_PACKAGE_FAIL`.
 * - Game (`neighbours-mp.js` + `neighbours-mp-feature.js`):
 *   - `normalizeHomeView` preserves `packagesFull` / `messagesFull`.
 *   - `butlerVerbs()` disables `leavePackage` / `leaveMessage` when full with Glitch's reason.
 *   - #1373 Option A: Escape or X on the optional package note box cancels cleanly without sending,
 *     leaves inventory untouched, clears `leaving` and `vb.busy`; explicit "Send without note"
 *     button sends with `text: ''`.
 *   - `send()` holds `vb.busy = true` after `closeBox(false)` until `msg:butler_left` settles or
 *     refuses, eliminating the double-send race.
 *   - `msg:butler_left` clears `leaving` on refusal and updates full flags.
 *
 * Run: node --test tests/butler-capacity-race-1373.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { neighboursMpFeature } from '../public/js/features/neighbours-mp-feature.js?v=346fe486';
import { VISITOR_BUTLER_TEXT as BT, normalizeHomeView } from '../public/js/neighbours-mp.js?v=4fdbe46a';
import { createInventory } from '../public/js/inventory.js?v=f2b875a0';
import { FakeEl, Display, fakePixi } from './fake-scene.js';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

function mysql() {
  const env = process.env.GRODDLE_TEST_MYSQL;
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const src = readFileSync(cfg, 'utf8');
  const def = (k) => (src.match(new RegExp(`define\\(\\s*'${k}'\\s*,\\s*'([^']*)'`)) || [])[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}

const db = mysql();
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipWithoutSite || (!HAS_PHP && 'no php') || (!db && 'no database') || (!reachable && 'database not reachable') || (!existsSync(join(ENGINE, 'src/Minn/Autoloader.php')) && 'Minn Engine not found');

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('#1373 site: butlerView capacity flags & void-retry refusal', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(root, 'tests/fixtures/butler/butler-capacity-and-void-1373.php'), ENGINE, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true, 'throwaway database dropped');
  });

  it('Neighbours::home butlerView reports packagesFull and messagesFull from ButlerParcels::room()', () => {
    assert.equal(r.empty.packagesFull, false);
    assert.equal(r.empty.messagesFull, false);
    assert.equal(r.fivePackages.packagesFull, true, '5 waiting packages fill package capacity');
    assert.equal(r.fivePackages.messagesFull, false, '5 packages without messages still leave message room');
    assert.equal(r.fivePackagesFiveMessages.packagesFull, true);
    assert.equal(r.fivePackagesFiveMessages.messagesFull, true, '5 packagesNoMessages + 5 messages reach MESSAGE_LIMIT');
  });

  it('ButlerParcels::take retry of a voided short op returns short (TEXT_SHORT), never full / TEXT_PACKAGE_FAIL', () => {
    assert.deepEqual(r.shortFirst, { status: 'refused', why: 'short', text: "You don't have that any more." });
    assert.deepEqual(r.shortRetry, { status: 'refused', why: 'short', text: "You don't have that any more." });
  });
});

describe('#1373 client: butler full verbs, double-send busy lock, and refusal cleanup', () => {
  const saved = {};
  let engine;
  let body;
  let session;
  let currentView;
  const sent = [];
  const prompts = [];
  const said = [];
  const listeners = new Map();

  const makeView = (butlerExtra = {}) => ({
    owner: { id: 7, name: 'Ada' },
    home: { owned: true, style: 'meadow' },
    homes: { decor: { placed: [] }, cult: { items: [] } },
    key: false,
    pass: { token: 'pass.sig', expiresIn: 1800 },
    butler: { owned: true, name: 'Pip', parts: {}, post: null, ...butlerExtra },
  });

  const emit = (type, msg) => {
    for (const fn of listeners.get(type) || []) fn(msg);
  };
  const find = (attr) => body.all().find((e) => attr in e.attrs);

  before(async () => {
    for (const k of ['document', 'fetch', 'groddleNeighbours', 'GRODDLE_MP_BOOT', 'PIXI']) saved[k] = globalThis[k];
    body = new FakeEl('body');
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    currentView = makeView();
    globalThis.fetch = async (url) => {
      if (!String(url).startsWith('https://groddle.localhost/wp-json/')) return { status: 404, ok: false, headers: { get: () => null }, json: async () => null };
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      const out = path === 'homes/7' ? currentView : path === 'homes/visitors' ? { allow: false } : { given: [], received: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const client = {
      state: 'online',
      me: { id: 1, name: 'Bo' },
      on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
      send(type, msg) { sent.push([type, msg]); return true; },
    };
    const entityLayer = new Display();
    engine = {
      mode: 'multiplayer',
      started: true,
      PIXI: fakePixi,
      entityLayer,
      groundY: 870,
      streetTsid: 'GLI32N0F1UD114O',
      street: { label: 'Archimedes Acres', hubName: 'Groddle Meadow' },
      player: { x: 100, y: 870 },
      inv: createInventory({ apple: 5 }),
      interactables: [],
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null,
      homeContext: () => ({ inHome: false, room: 'street' }),
      transientInstance: () => false,
      setData() {},
      toast() {},
      pushActivity() {},
      achievement() {},
      say(_t, text) { said.push(text); },
      prompt(p) { prompts.push(p); },
      refreshPack() {},
      save() {},
      register(t) { engine.interactables.push(t); return t; },
      clear() {
        for (const s of [...entityLayer.children]) entityLayer.removeChild(s);
        neighboursMpFeature.onStreetClear?.(engine);
        engine.interactables = [];
      },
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

  beforeEach(async () => {
    sent.length = 0;
    prompts.length = 0;
    said.length = 0;
    engine.inv = createInventory({ apple: 5 });
    await engine.enter('GLI32N0F1UD114O');
  });

  it('normalizeHomeView preserves packagesFull and messagesFull when true', () => {
    const full = normalizeHomeView(makeView({ packagesFull: true, messagesFull: true }));
    assert.equal(full.butler.packagesFull, true);
    assert.equal(full.butler.messagesFull, true);
    const open = normalizeHomeView(makeView({ packagesFull: false, messagesFull: false }));
    assert.equal(open.butler.packagesFull, undefined);
    assert.equal(open.butler.messagesFull, undefined);
  });

  it('disables leavePackage / leaveMessage in butlerVerbs() when the visit view marks them full', async () => {
    currentView = makeView({ packagesFull: true, messagesFull: false });
    assert.equal(await session.visitHome(7), true);
    let verbs = Object.fromEntries(session.butlerVerbs().map((v) => [v.id, v]));
    assert.equal(verbs.mp_butler_leave_package.enabled, false);
    assert.equal(verbs.mp_butler_leave_package.reason, BT.packageFail);
    assert.equal(verbs.mp_butler_leave_message.enabled, true);
    assert.equal(verbs.mp_butler_leave_message.reason, '');
    assert.equal(session.butler.full, BT.packageFail);

    await engine.enter('GLI32N0F1UD114O');
    currentView = makeView({ packagesFull: false, messagesFull: true });
    assert.equal(await session.visitHome(7), true);
    verbs = Object.fromEntries(session.butlerVerbs().map((v) => [v.id, v]));
    assert.equal(verbs.mp_butler_leave_package.enabled, true);
    assert.equal(verbs.mp_butler_leave_message.enabled, false);
    assert.equal(verbs.mp_butler_leave_message.reason, BT.messageFail);
  });

  it('holds vb.busy = true inside send() after closeBox(false) until msg:butler_left settles/refuses (no double-send)', async () => {
    currentView = makeView();
    assert.equal(await session.visitHome(7), true);
    assert.equal(session.runButler('mp_butler_leave_package'), true);
    find('data-butler-leave').fire('click');
    assert.equal(prompts.length, 1);
    prompts[0].onChoice(true);
    const skipBtn = find('data-butler-skip');
    assert.ok(skipBtn, '"Send without note" button is shown beside the send button');
    assert.equal(skipBtn.textContent, 'Send without note');
    skipBtn.fire('click');

    // Immediately after sending (before msg:butler_left returns), vb.busy MUST remain true!
    assert.equal(sent.filter(([t]) => t === 'butler_leave').length, 1);
    assert.equal(sent.find(([t]) => t === 'butler_leave')[1].text, '');
    assert.equal(session.butler.busy, true, 'vb.busy stays true while butler_leave is in flight');
    const verbsWhileBusy = Object.fromEntries(session.butlerVerbs().map((v) => [v.id, v]));
    assert.equal(verbsWhileBusy.mp_butler_leave_package.enabled, false);
    assert.equal(verbsWhileBusy.mp_butler_leave_package.reason, BT.interactFail);
    assert.equal(verbsWhileBusy.mp_butler_leave_message.enabled, false);

    // A second attempt to leave a package or message while in flight is blocked.
    session.runButler('mp_butler_leave_package');
    session.runButler('mp_butler_leave_message');
    assert.equal(prompts.length, 1, 'no second confirm prompt while busy');
    assert.equal(sent.filter(([t]) => t === 'butler_leave').length, 1, 'no second butler_leave sent');

    // Once msg:butler_left arrives (refused as full for messages), vb.busy clears and messagesFull is marked.
    emit('msg:butler_left', { owner: 7, status: 'refused', why: 'full', text: BT.messageFail, item: null });
    assert.equal(session.butler.busy, false);
    const verbsAfter = Object.fromEntries(session.butlerVerbs().map((v) => [v.id, v]));
    assert.equal(verbsAfter.mp_butler_leave_message.enabled, false);
    assert.equal(verbsAfter.mp_butler_leave_message.reason, BT.messageFail);
    assert.equal(verbsAfter.mp_butler_leave_package.enabled, true);
  });

  it('#1373 Option A: Escape or X on the optional package note box cancels without sending or touching inventory', async () => {
    currentView = makeView();
    assert.equal(await session.visitHome(7), true);

    // 1. Pressing Escape cancels cleanly.
    assert.equal(session.runButler('mp_butler_leave_package'), true);
    find('data-butler-leave').fire('click');
    assert.equal(prompts.length, 1);
    prompts[0].onChoice(true);
    const shade = find('data-butler-shade');
    assert.equal(shade.hidden, false, 'optional note box is open');
    shade.fire('keydown', { key: 'Escape', stopPropagation() {} });

    assert.equal(shade.hidden, true, 'note box closed on Escape');
    assert.deepEqual(sent.filter(([t]) => t === 'butler_leave'), [], 'Escape does NOT send butler_leave');
    assert.equal(engine.inv.apple, 5, 'inventory untouched on Escape');
    assert.equal(session.butler.busy, false, 'vb.busy cleared on Escape');
    assert.equal(said.at(-1), BT.packageNo);

    // 2. Clicking the X close button also cancels cleanly.
    assert.equal(session.runButler('mp_butler_leave_package'), true);
    find('data-butler-leave').fire('click');
    assert.equal(prompts.length, 2);
    prompts[1].onChoice(true);
    assert.equal(shade.hidden, false);
    const closeBtn = body.all().find((e) => e.attrs['aria-label'] === 'Close' && e.attrs.class === 'keys-close');
    assert.ok(closeBtn, 'X close button exists');
    closeBtn.fire('click');

    assert.equal(shade.hidden, true, 'note box closed on X click');
    assert.deepEqual(sent.filter(([t]) => t === 'butler_leave'), [], 'X click does NOT send butler_leave');
    assert.equal(engine.inv.apple, 5, 'inventory untouched on X click');
    assert.equal(session.butler.busy, false, 'vb.busy cleared on X click');
    assert.equal(said.at(-1), BT.packageNo);
  });

  it('clears leaving on msg:butler_left refusal', () => {
    const src = readFileSync(join(root, 'public/js/features/neighbours-mp-feature.js'), 'utf8');
    const handler = src.slice(src.indexOf("client.on('msg:butler_left'"), src.indexOf("client.on('msg:butler_gift'"));
    assert.match(handler, /if \(msg\.status !== 'settled'\) \{\s*leaving = null;/);
  });
});

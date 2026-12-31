/**
 * #1507: Community Machine Room shared state across all 13 rooms (3 public + 10 Group Hall rooms).
 *
 * Verifies:
 * 1. Exact parity of all 13 rooms and all 62 fixed machines between js/machine-rooms.js,
 *    groddle-afternoon-site src/HomeMachines.php, and groddle-afternoon-server home_machines.go.
 * 2. Online client sync in machine-rooms-feature.js: initial REST fetch (including GHALLROOM00689),
 *    refuel + machines:refueled_for_others counter, realtime home_machine_changed broadcasts,
 *    start job + busy lock + off-room credit/Altar bonus + collect, idempotent ledger receipts,
 *    no pickup/move/disassemble verbs, and solo fallback.
 * 3. End-to-end PHP HomeMachines.php DB/ledger tests (when MariaDB + Minn Engine are available):
 *    auto-provisioning fixed rows, cross-player fuel persistence, busy lock, anti-theft collect,
 *    fixed-machine no-take/move/disassemble guards, Group Hall membership & Open House access
 *    control, and non-regression with player-placed machines.
 *
 * Run: node --test tests/community-machine-rooms-sync-1507.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ALL_MACHINE_ROOM_TSIDS,
  MACHINE_ROOM_TSIDS,
  fixedMachineId,
  localMachineId,
  machineRoomLayout,
  machineRoomPlace,
  machineRoomSlug,
  normalizeFixedMachine,
} from '../public/js/machine-rooms.js?v=34ffecb7';
import { HALL_ROOM_TSIDS } from '../public/js/group-hall-room.js?v=bd836a40';
import { machineRoomsFeature } from '../public/js/features/machine-rooms-feature.js?v=17c86421';
import { homeMachinesFeature } from '../public/js/features/home-machines-feature.js?v=949cfca7';
import { RECIPE_CATALOG, ensureMakingItems, loadRecipeCatalogFromFile } from '../public/js/making.js?v=ae0187e4';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { HAS_SERVER, HAS_SITE, SITE_DIR, serverPath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const streetJson = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

function php(body) {
  const code = `foreach (["HomePool", "HomeKinds", "HomeMachines"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeMachines as H; $R = H::rules(); ${body}`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}

describe('#1507: all 13 Community Machine Rooms parity (JS <-> PHP <-> Go)', () => {
  it('maps all 3 public rooms and all 10 Group Hall rooms cleanly', () => {
    assert.equal(MACHINE_ROOM_TSIDS.length, 3);
    assert.equal(HALL_ROOM_TSIDS.length, 10);
    assert.equal(ALL_MACHINE_ROOM_TSIDS.length, 13);
    assert.equal(machineRoomSlug('GCR101Q98A12EHH'), 'meadow');
    assert.equal(machineRoomSlug('LCR101Q98A12EHH'), 'meadow');
    assert.equal(machineRoomSlug('GA9MU59GB792T80'), 'besara');
    assert.equal(machineRoomSlug('GIF16EM56A12FSB'), 'forest');
    assert.equal(machineRoomSlug('GHALLROOM00689'), 'h689');
    assert.equal(machineRoomPlace('GHALLROOM00689'), 'mr:h689');
    assert.equal(machineRoomSlug('GCR10K3BPJK1U6F'), '');
    assert.equal(fixedMachineId('hall689-3'), 'rm-hall689-3');
    assert.equal(localMachineId('rm-hall689-3'), 'hall689-3');
    assert.equal(localMachineId('hm-00000000000000aa'), '');
  });

  it('normalizeFixedMachine normalizes rm-* rows and rejects hm-* player-placed rows', () => {
    const rm = normalizeFixedMachine({ id: 'rm-hall689-3', owner: 0, class: 'woodworker', place: 'mr:h689', rx: 169, fuel: 190, music: true, job: { user: 9, name: 'Board', qty: 2, at: 1000, ready: 8200 }, waiting: [7], fixed: true }, 500);
    assert.deepEqual(rm, {
      id: 'hall689-3',
      wireId: 'rm-hall689-3',
      classTsid: 'woodworker',
      place: 'mr:h689',
      rx: 169,
      fuel: 190,
      music: true,
      job: { user: '9', name: 'Board', qty: 2, startedAt: 1500, readyAt: 8700 },
      waiting: ['7'],
      fixed: true,
    });
    assert.equal(normalizeFixedMachine({ id: 'hm-00000000000000aa', class: 'woodworker', fuel: 50 }), null);
    assert.equal(normalizeFixedMachine({ id: 'rm-x', class: 'still', fuel: 50 }), null);
  });

  it('HomeMachines.php fixedRoomDefs matches js/machine-rooms.js 1-to-1 for all 13 rooms', { skip: skipSite }, () => {
    let total = 0;
    for (const tsid of ALL_MACHINE_ROOM_TSIDS) {
      const place = machineRoomPlace(tsid);
      const layout = machineRoomLayout(tsid);
      const want = layout.machines.map((m) => ({ id: fixedMachineId(m.id), class: m.classTsid, rx: m.x }));
      const got = php(`echo json_encode(H::fixedRoomDefs(${JSON.stringify(place)}));`);
      assert.deepEqual(got, want, `${tsid} (${place})`);
      assert.equal(php(`echo json_encode(H::placeId(${JSON.stringify(place)}));`), true, place);
      assert.equal(php(`echo json_encode(H::isAnyRoom(${JSON.stringify(place)}));`), true, place);
      total += got.length;
    }
    assert.equal(total, 64);
    assert.deepEqual(php('echo json_encode([H::placeId("mr:hall"), H::placeId("mr:h999"), H::isHallRoom("mr:h689"), H::isHallRoom("mr:meadow"), H::fixedId("rm-hall689-3"), H::fixedId("hm-00000000000000aa")]);'), [false, false, true, false, true, false]);
  });

  it('home_machines.go registers all 13 rooms', { skip: HAS_SERVER ? false : 'no server checkout' }, () => {
    const go = readFileSync(serverPath('home_machines.go'), 'utf8');
    for (const tsid of ALL_MACHINE_ROOM_TSIDS) {
      const place = machineRoomPlace(tsid);
      assert.match(go, new RegExp(`"${tsid}":\\s+"${place}"`), `${tsid} -> ${place}`);
    }
  });
});

describe('#1507: machine-rooms-feature multiplayer sync and solo fallback', () => {
  class Obj {
    constructor() {
      this.anchor = { set() {} };
      this.children = [];
    }
    addChild(c) { this.children.push(c); return c; }
  }
  class Gfx extends Obj {
    clear() { return this; }
    roundRect() { return this; }
    fill() { return this; }
  }
  const PIXI = { Sprite: Obj, Container: Obj, Graphics: Gfx, ImageSource: class { on() {} emit() {} }, Texture: class { constructor(o) { Object.assign(this, o); } } };
  const savedGlobals = {};
  const realNow = Date.now;
  let clock = 2_000_000;

  before(async () => {
    await loadRecipeCatalogFromFile(join(root, 'public/assets/content/recipes.json'));
    ensureMakingItems();
  });

  afterEach(() => {
    machineRoomsFeature.onStreetClear();
    machineRoomsFeature._reset();
    for (const [k, v] of Object.entries(savedGlobals)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
    Date.now = realNow;
  });

  function setupGlobals(fetchImpl) {
    for (const k of ['PIXI', 'document', 'fetch', 'GRODDLE_MP_BOOT']) {
      if (!(k in savedGlobals)) savedGlobals[k] = globalThis[k];
    }
    globalThis.PIXI = PIXI;
    globalThis.document = { baseURI: 'https://groddle.test/', createElement: () => ({ width: 1, height: 1, getContext: () => ({}) }) };
    globalThis.GRODDLE_MP_BOOT = { nonce: '0123456789' };
    globalThis.fetch = fetchImpl;
    Date.now = () => clock;
  }

  function makeMpEngine(tsid, { userId = 7, inv = {}, upgrades = [], shrineBonus = false } = {}) {
    const room = streetJson(tsid);
    const handlers = {};
    const sent = [];
    const client = {
      state: 'online',
      me: { id: userId, name: `Player${userId}` },
      on(ev, fn) {
        handlers[ev] = fn;
        return () => { if (handlers[ev] === fn) delete handlers[ev]; };
      },
      send(type, payload) {
        sent.push({ type, ...payload });
        return true;
      },
    };
    const registered = [];
    const data = {};
    const log = [];
    const toasts = [];
    const sounds = [];
    const appliedOps = new Set();
    const engine = {
      mode: 'multiplayer',
      PIXI,
      street: room,
      streetTsid: tsid,
      entityLayer: new Obj(),
      platforms: platformsScreen(room),
      player: { x: 600, y: 570 },
      pc: { energy: 100, mood: 50, xp: 0, imagination: 0, level: 5, energyMax: 100, imaginationUpgrades: upgrades },
      inv,
      learnedSkills: ['fuelmaking_1', 'blockmaking_1', 'woodworking_1', 'metalwork_1'],
      streetSlot: () => { throw new Error('online mode must not read/write local streetSlot for room tanks'); },
      register: (t) => (registered.push(t), t),
      setData: (k, v) => { data[k] = v; },
      param: (n) => (n === 'machineroomroll' ? '0' : null),
      pushActivity: (line) => log.push(line),
      toast: (line) => toasts.push(line),
      say: (target, line) => log.push(`say ${target.classId}: ${line}`),
      floatText() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      playSound: (key) => sounds.push(key),
      playSoundLoop: (key) => ({ stop: () => sounds.push(`stop ${key}`) }),
      achievement: (c, n) => log.push(`counter ${c} ${n}`),
      openMakeStation: (station) => { engine.station = station; },
      makeStationJob: ({ qty }) => ({ made: qty, xp: 10 * qty, msgs: [] }),
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'ledgerReceipt') {
          const op = String(args[0] || '');
          if (appliedOps.has(op)) return false;
          appliedOps.add(op);
          return true;
        }
        if (hook === 'hallShrinePerk' && args[0] === 'bonus') return shrineBonus;
        return null;
      },
      client,
      handlers,
      sent,
      registered,
      data,
      log,
      toasts,
      sounds,
    };
    return engine;
  }

  const flushPromises = () => new Promise((r) => setImmediate(r));

  it('GHALLROOM00689 loads shared 190/200 Woodworker fuel, syncs refuel + broadcast + use + collect, and never offers pickup/disassemble', async () => {
    const fetchUrls = [];
    setupGlobals(async (url) => {
      fetchUrls.push(String(url));
      return {
        ok: true,
        status: 200,
        headers: { get: () => null },
        json: async () => ({
          now: clock,
          room: 'h689',
          machines: [],
          fixed: [
            { id: 'rm-hall689-0', owner: 0, class: 'blockmaker', place: 'mr:h689', rx: -494, fuel: 50, music: true, job: null, waiting: [], fixed: true },
            { id: 'rm-hall689-1', owner: 0, class: 'blockmaker', place: 'mr:h689', rx: -247, fuel: 50, music: true, job: null, waiting: [], fixed: true },
            { id: 'rm-hall689-2', owner: 0, class: 'fuelmaker', place: 'mr:h689', rx: -39, fuel: 100, music: true, job: null, waiting: [], fixed: true },
            { id: 'rm-hall689-3', owner: 0, class: 'woodworker', place: 'mr:h689', rx: 169, fuel: 190, music: true, job: null, waiting: [], fixed: true },
            { id: 'rm-hall689-4', owner: 0, class: 'metalmaker', place: 'mr:h689', rx: 496, fuel: 50, music: true, job: null, waiting: [], fixed: true },
          ],
        }),
      };
    });

    const inv = { fuel_cell: 3, plank: 8, jellisac_clump: 12, peat: 8, white_gas: 2 };
    const engine = makeMpEngine('GHALLROOM00689', { userId: 7, inv, shrineBonus: true });
    machineRoomsFeature.onStreetEnter(engine.street, engine);
    await flushPromises();
    await flushPromises();

    assert.equal(fetchUrls.length, 1);
    assert.match(fetchUrls[0], /wp-json\/groddle\/v1\/machine-rooms\/h689\/machines$/);
    const ww = engine.registered.find((t) => t.roomMachine === 'hall689-3');
    assert.equal(ww.subtitle, 'Community machine · Fuel 190/200');
    assert.equal(machineRoomsFeature._state().machines.find((m) => m.id === 'hall689-3').fuel, 190);

    // Verbs never offer pickup, move, or disassemble.
    const verbs = machineRoomsFeature.verbsFor(ww, engine);
    assert.deepEqual(verbs.map((v) => v.id), ['use', 'refuel']);
    assert.equal(verbs.some((v) => /pick|disassemble|move/i.test(v.id + v.label)), false);

    // Another player starts a job on the Woodworker -> broadcast locks it for us immediately.
    engine.handlers['msg:home_machine_changed']({
      owner: 0,
      verb: 'use',
      now: clock,
      machine: { id: 'rm-hall689-3', owner: 0, class: 'woodworker', place: 'mr:h689', rx: 169, fuel: 190, music: true, job: { user: 9, name: 'Board', qty: 2, at: clock, ready: clock + 10_000 }, waiting: [], fixed: true },
    });
    assert.match(ww.subtitle, /^In use · 10 seconds left$/);
    const lockedVerbs = machineRoomsFeature.verbsFor(ww, engine);
    assert.equal(lockedVerbs[0].enabled, false);
    assert.equal(lockedVerbs[0].reason, 'Someone else is using this. 10 seconds remaining.');

    // Broadcast for a player-placed hm-* machine is ignored by machine-rooms-feature.
    engine.handlers['msg:home_machine_changed']({
      owner: 9,
      verb: 'refuel',
      now: clock,
      machine: { id: 'hm-00000000000000aa', owner: 9, class: 'woodworker', place: 'mr:h689', rx: 0, fuel: 200, music: true, job: null, waiting: [] },
    });
    assert.equal(machineRoomsFeature._state().machines.length, 5);

    // Refuel the Fuelmaker (rm-hall689-2, 100/200 -> 150/200): sends owner 0, deducts 1 fuel cell via receipt once, counts refueled_for_others.
    const fm = engine.registered.find((t) => t.roomMachine === 'hall689-2');
    machineRoomsFeature.runVerb(fm, 'refuel:1', engine);
    await flushPromises();
    const refReq = engine.sent.find((s) => s.verb === 'refuel');
    assert.ok(refReq);
    assert.equal(refReq.type, 'home_machine');
    assert.equal(refReq.owner, 0);
    assert.equal(refReq.id, 'rm-hall689-2');
    assert.ok(refReq.req >= 500_000_000);

    const refDone = {
      req: refReq.req,
      owner: 0,
      verb: 'refuel',
      op: 'hm-0000000000000001',
      status: 'settled',
      cells: 1,
      now: clock,
      receipt: { op: 'hm-0000000000000001', gave: { items: [{ c: 'fuel_cell', n: 1 }], currants: 0 } },
      machine: { id: 'rm-hall689-2', owner: 0, class: 'fuelmaker', place: 'mr:h689', rx: -39, fuel: 150, music: true, job: null, waiting: [], fixed: true },
    };
    engine.handlers['msg:home_machine_done'](refDone);
    assert.equal(inv.fuel_cell, 2, '1 Fuel Cell deducted via ledger receipt');
    assert.equal(machineRoomsFeature._state().machines.find((m) => m.id === 'hall689-2').fuel, 150);
    assert.ok(engine.log.includes('counter machines:refueled 1'));
    assert.ok(engine.log.includes('counter machines:refueled_for_others 1'));

    // Start a Fuelmaker job, leave the room, finish -> 2x Group Hall Shrine Altar bonus fires, then return & collect!
    machineRoomsFeature.runVerb(fm, 'use', engine);
    assert.equal(engine.station.startJob({ key: 'fuel_cell', recipe: RECIPE_CATALOG.fuel_cell, qty: 1 }), true);
    await flushPromises();
    const useReq = engine.sent.find((s) => s.verb === 'use');
    assert.equal(useReq.owner, 0);
    assert.equal(useReq.id, 'rm-hall689-2');
    assert.equal(useReq.key, 'fuel_cell');
    assert.equal(useReq.qty, 1);

    engine.handlers['msg:home_machine_done']({
      req: useReq.req,
      owner: 0,
      verb: 'use',
      op: 'hm-0000000000000002',
      status: 'settled',
      now: clock,
      receipt: { op: 'hm-0000000000000002', gave: { items: [{ c: 'jellisac_clump', n: 12 }, { c: 'peat', n: 8 }, { c: 'white_gas', n: 2 }], currants: 0 } },
      machine: { id: 'rm-hall689-2', owner: 0, class: 'fuelmaker', place: 'mr:h689', rx: -39, fuel: 150, music: true, job: { user: 7, name: 'Fuel Cell', qty: 1, at: clock, ready: clock + 22_200 }, waiting: [], fixed: true },
    });
    assert.equal(inv.jellisac_clump, 0);
    assert.equal(inv.peat, 0);
    assert.equal(inv.white_gas, 0);

    // Advance past readyAt while still in room -> job credits iMG + 2x Shrine Altar bonus + sends check.
    clock += 25_000;
    machineRoomsFeature.onTick(300, clock, engine);
    assert.equal(machineRoomsFeature._state().bonusPaid, 2, '2x Group Hall Shrine Altar bonus rolls paid');
    assert.ok(engine.sounds.includes('READY'));
    assert.ok(engine.sent.some((s) => s.verb === 'check' && s.id === 'rm-hall689-2'));

    // Collect output -> receipt credits fuel_cell once!
    machineRoomsFeature.runVerb(fm, 'collect', engine);
    const colReq = engine.sent.find((s) => s.verb === 'collect');
    assert.equal(colReq.owner, 0);
    assert.equal(colReq.id, 'rm-hall689-2');

    const colDone = {
      req: colReq.req,
      owner: 0,
      verb: 'collect',
      op: 'hm-0000000000000003',
      status: 'settled',
      now: clock,
      receipt: { op: 'hm-0000000000000003', got: { items: [{ c: 'fuel_cell', n: 1 }], currants: 0 } },
      machine: { id: 'rm-hall689-2', owner: 0, class: 'fuelmaker', place: 'mr:h689', rx: -39, fuel: 149, music: true, job: null, waiting: [], fixed: true },
    };
    engine.handlers['msg:home_machine_done'](colDone);
    assert.equal(inv.fuel_cell, 3, 'collected 1 Fuel Cell via ledger receipt');
    assert.ok(engine.sounds.includes('COLLECT'));
    assert.equal(machineRoomsFeature._state().machines.find((m) => m.id === 'hall689-2').fuel, 149);
  });

  it('solo mode falls back cleanly to local streetSlot with zero network calls', () => {
    let fetchCalled = false;
    setupGlobals(async () => { fetchCalled = true; throw new Error('no fetch in solo'); });
    const room = streetJson('GCR101Q98A12EHH');
    const slots = {};
    const registered = [];
    const inv = { fuel_cell: 1 };
    const engine = {
      PIXI,
      street: room,
      streetTsid: 'GCR101Q98A12EHH',
      entityLayer: new Obj(),
      platforms: platformsScreen(room),
      player: { x: 600, y: 570 },
      pc: { energy: 100, mood: 50, xp: 0, imagination: 0, level: 5, energyMax: 100, imaginationUpgrades: [] },
      inv,
      learnedSkills: ['woodworking_1'],
      streetSlot: (id, t) => ((slots[`${id}:${t}`] ||= {})),
      register: (t) => (registered.push(t), t),
      setData() {},
      param: () => null,
      pushActivity() {},
      toast() {},
      say() {},
      updateHud() {},
      refreshPack() {},
      save() {},
      playSound() {},
      playSoundLoop: () => ({ stop() {} }),
      achievement() {},
    };
    machineRoomsFeature.onStreetEnter(room, engine);
    const ww = registered.find((t) => t.classId === 'woodworker');
    machineRoomsFeature.runVerb(ww, 'refuel:1', engine);
    assert.equal(fetchCalled, false);
    assert.equal(inv.fuel_cell, 0);
    assert.equal(machineRoomsFeature._state().machines.find((m) => m.classTsid === 'woodworker').fuel, 100);
  });
});

// End-to-end PHP + MariaDB test (same pattern as tests/home-machines-ledger.test.js).
const minnEngine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
function mysqlCfg() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const db = mysqlCfg();
const dbReachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(minnEngine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found')
  || (!dbReachable && 'no MariaDB available');

describe('#1507: HomeMachines.php DB & ledger end-to-end (fixed rooms + security)', { skip: skipDb }, () => {
  let res;
  before(() => {
    const phpScript = `
      error_reporting(E_ALL);
      [$engine, $site, $host, $user, $pass] = array_slice($argv, 1);
      define('ABSPATH', sys_get_temp_dir() . '/');
      define('MINN_ENGINE_DIR', $engine);
      define('GRODDLE_REALTIME_SECRET', str_repeat('k', 48));
      require $engine . '/src/Minn/Autoloader.php';
      Minn\\Autoloader::register();
      spl_autoload_register(static function (string $class) use ($site): void {
        $prefix = 'Groddle\\\\Minn\\\\';
        if (str_starts_with($class, $prefix) && is_file($file = $site . '/src/' . substr($class, strlen($prefix)) . '.php')) {
          require $file;
        }
      });
      mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

      use Groddle\\Minn\\{Economy, Groups, HallSocial, HomeMachines, Ledger, LedgerHall, MultiplayerSave, ServiceCall};
      use Minn\\{Db, RestError};
      use Minn\\Auth\\Capabilities;
      use Minn\\Content\\{Reader, Site};
      use Minn\\Extension\\Seams;
      use Minn\\Http\\{Method, Request};

      $dbName = 'test_groddle_mr1507_' . bin2hex(random_bytes(4));
      $raw = new mysqli($host, $user, $pass);
      $raw->query("CREATE DATABASE \`{$dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
      $raw->select_db($dbName);
      $raw->set_charset('utf8mb4');
      $db = new Db($raw, 'wp_');
      $out = ['db' => $dbName, 'dropped' => false];

      try {
        $minnJson = json_decode(file_get_contents($site . '/minn.json'), true);
        foreach ($minnJson['tables'] as $tbl => $cols) {
          $sql = 'CREATE TABLE ' . $db->table($tbl) . ' (' . implode(', ', $cols) . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';
          $raw->query($sql);
        }
        $raw->query("CREATE TABLE wp_users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL DEFAULT '2026-01-01 00:00:00', user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID))");
        $raw->query("CREATE TABLE wp_usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) NULL, meta_value longtext NULL, PRIMARY KEY (umeta_id), KEY user_id (user_id))");
        $raw->query("CREATE TABLE wp_options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name))");

        $siteObj = new Site($db);
        $siteObj->setOption('home', 'https://groddle.test');
        $now = time();
        $nowStr = gmdate('Y-m-d H:i:s', $now);
        $invs = [
          7 => ['fuel_cell' => 4, 'plank' => 20],
          9 => ['plank' => 20],
          11 => ['fuel_cell' => 2],
        ];
        foreach ([7 => 'Ada', 9 => 'Bo', 11 => 'Cy'] as $uid => $name) {
          $raw->query("INSERT INTO wp_users (ID, user_login, user_nicename, display_name) VALUES ({$uid}, '{$name}', '{$name}', '{$name}')");
          $save = json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode(['inventory' => (object) $invs[$uid], 'player' => ['name' => $name, 'level' => 5, 'currants' => 0], 'systems' => ['skills' => ['learned' => ['woodworking_1', 'fuelmaking_1', 'engineering_1']], 'imagination' => ['upgrades' => []]]])]]);
          $db->execute('INSERT INTO ' . $db->table(MultiplayerSave::TABLE) . ' (user_id, data, version, updated_at) VALUES (?, ?, 1, ?)', [$uid, $save, $nowStr]);
        }
        $ledger = new Ledger($db, Economy::shared(), Ledger::RATE, Ledger::CAPACITY);
        Ledger::atomically($db, function () use ($ledger, $now): void {
          foreach ([7, 9, 11] as $uid) {
            $ledger->lock($uid, $now);
          }
        });

        // Group 42 owns built Group Hall 689; Ada (7) and Bo (9) are members; Cy (11) is NOT a member.
        $db->execute('INSERT INTO ' . $db->table(Groups::TABLE) . " (id, name, name_key, mode, created_by, created_at) VALUES (42, 'Wood Club', 'wood club', 'public', 7, ?)", [$nowStr]);
        $db->execute('INSERT INTO ' . $db->table(Groups::MEMBERS) . " (group_id, user_id, role, joined_at) VALUES (42, 7, 'admin', ?), (42, 9, 'member', ?)", [$nowStr, $nowStr]);
        $db->execute('INSERT INTO ' . $db->table(LedgerHall::TABLE) . " (claim_id, job_id, group_id, group_name, claimer_id, currants, status, claimed_at, built_at) VALUES ('cl-1', '689', 42, 'Wood Club', 7, 200, 'built', ?, ?)", [$nowStr, $nowStr]);

        $caps = Capabilities::fromDb($db);
        $seams = static fn (int $uid, Request $req): Seams => new Seams($db, $siteObj, $req, Reader::forUser($uid, $caps, '', $uid > 0 ? 'token-' . $uid : ''));
        $getRoom = static function (int $uid, string $slug) use ($seams): array {
          $r = new Request(Method::Get, "/groddle/v1/machine-rooms/{$slug}/machines", [], [], [], '', true, 'groddle.test');
          try {
            $res = (new HomeMachines($seams($uid, $r)))->room($r, $slug);
            return ['http' => $res->status, 'body' => json_decode($res->body, true)];
          } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode, 'message' => $e->getMessage()];
          }
        };
        $act = static function (array $payload) use ($seams): array {
          $json = json_encode($payload);
          $sig = ServiceCall::sign('POST', HomeMachines::ROUTE, time(), bin2hex(random_bytes(8)), $json, GRODDLE_REALTIME_SECRET);
          $r = new Request(Method::Post, HomeMachines::ROUTE, [], [ServiceCall::HEADER => $sig], [], $json, true, 'groddle.test');
          try {
            $res = (new HomeMachines($seams(0, $r)))->act($r);
            return ['http' => $res->status, 'body' => json_decode($res->body, true)];
          } catch (RestError $e) {
            return ['http' => $e->status, 'code' => $e->errorCode];
          }
        };

        // 1. Non-member Cy gets 403 on h689 GET and 409 on h689 act.
        $out['cyDeniedGet'] = $getRoom(11, 'h689');
        $out['cyDeniedAct'] = $act(['op' => 'hm-0000000000000001', 'owner' => 0, 'actor' => 11, 'place' => 'mr:h689', 'verb' => 'refuel', 'id' => 'rm-hall689-3']);

        // 2. Member Ada gets 200 -> 5 fixed machines auto-provisioned at 50 fuel!
        $out['adaGet'] = $getRoom(7, 'h689');

        // 3. Ada refuels rm-hall689-3 (Woodworker; all -> +3 cells -> 200/200).
        $out['adaRefuel'] = $act(['op' => 'hm-0000000000000002', 'owner' => 0, 'actor' => 7, 'place' => 'mr:h689', 'verb' => 'refuel', 'id' => 'rm-hall689-3', 'all' => true]);
        // Bo reads room -> sees 200/200!
        $out['boSees200'] = $getRoom(9, 'h689');

        // 4. Ada starts a Woodworker job (2 Boards = 8 Planks, 2 fuel). Bo tries to start -> busy!
        $out['adaUse'] = $act(['op' => 'hm-0000000000000003', 'owner' => 0, 'actor' => 7, 'place' => 'mr:h689', 'verb' => 'use', 'id' => 'rm-hall689-3', 'key' => 'board', 'qty' => 2]);
        $out['boBusy'] = $act(['op' => 'hm-0000000000000004', 'owner' => 0, 'actor' => 9, 'place' => 'mr:h689', 'verb' => 'use', 'id' => 'rm-hall689-3', 'key' => 'board', 'qty' => 1]);

        // 5. Fast-forward job ready timestamp so it settles; Bo tries to steal Ada's output -> refused (nothing)!
        $mt = $db->table(HomeMachines::TABLE);
        $jobJson = json_decode((string) $db->value("SELECT job FROM {$mt} WHERE id = 'rm-hall689-3'"), true);
        $jobJson['ready'] = (int) floor(microtime(true) * 1000) - 1000;
        $db->execute("UPDATE {$mt} SET job = ? WHERE id = 'rm-hall689-3'", [json_encode($jobJson)]);
        $out['boSteal'] = $act(['op' => 'hm-0000000000000005', 'owner' => 0, 'actor' => 9, 'place' => 'mr:h689', 'verb' => 'collect', 'id' => 'rm-hall689-3']);
        // Ada collects her own 2 Boards; fuel is now 198!
        $out['adaCollect'] = $act(['op' => 'hm-0000000000000006', 'owner' => 0, 'actor' => 7, 'place' => 'mr:h689', 'verb' => 'collect', 'id' => 'rm-hall689-3']);

        // 6. Fixed machine guards: take, move, disassemble all refused with why='fixed'.
        $out['noTake'] = $act(['op' => 'hm-0000000000000007', 'owner' => 0, 'actor' => 7, 'place' => 'mr:h689', 'verb' => 'take', 'id' => 'rm-hall689-3']);
        $out['noMove'] = $act(['op' => 'hm-0000000000000008', 'owner' => 0, 'actor' => 7, 'place' => 'mr:h689', 'verb' => 'move', 'id' => 'rm-hall689-3', 'rx' => 0]);
        $out['noDisassemble'] = $act(['op' => 'hm-0000000000000009', 'owner' => 0, 'actor' => 7, 'place' => 'mr:h689', 'verb' => 'disassemble', 'id' => 'rm-hall689-3']);

        // 7. Open House lets non-member Cy read h689!
        $future = gmdate('Y-m-d H:i:s', time() + 3600);
        $db->execute('INSERT INTO ' . $db->table(HallSocial::TABLE) . ' (group_id, job_id, rev, open_until, updated_at) VALUES (42, ?, 0, ?, ?)', ['689', $future, $nowStr]);
        $out['cyOpenHouse'] = $getRoom(11, 'h689');

        // 8. Public room Meadow: fixed machines in 'fixed', player-placed machines in 'machines'.
        $out['meadowGet'] = $getRoom(11, 'meadow');
      } catch (Throwable $e) {
        $out['error'] = $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine();
      } finally {
        $out['dropped'] = (bool) $raw->query("DROP DATABASE IF EXISTS \`{$dbName}\`");
      }
      echo json_encode($out);
    `;
    res = JSON.parse(execFileSync(PHP, ['-r', phpScript, minnEngine, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('provisions fixed machines, persists shared fuel, enforces busy lock, anti-theft, fixed guards, and Group Hall access', () => {
    assert.equal(res.error, undefined, res.error);
    assert.equal(res.dropped, true);
    assert.equal(res.cyDeniedGet.http, 403);
    assert.equal(res.cyDeniedAct.body.why, 'denied');
    assert.equal(res.adaGet.http, 200);
    assert.equal(res.adaGet.body.fixed.length, 5);
    assert.equal(res.adaGet.body.machines.length, 0);
    assert.equal(res.adaRefuel.body.status, 'settled');
    assert.equal(res.adaRefuel.body.cells, 3);
    assert.equal(res.boSees200.body.fixed.find((m) => m.id === 'rm-hall689-3').fuel, 200);
    assert.equal(res.adaUse.body.status, 'settled');
    assert.equal(res.boBusy.body.status, 'refused');
    assert.equal(res.boBusy.body.why, 'busy');
    assert.equal(res.boSteal.body.status, 'refused');
    assert.equal(res.boSteal.body.why, 'nothing');
    assert.equal(res.adaCollect.body.status, 'settled');
    assert.deepEqual(res.adaCollect.body.receipt.got.items, [{ c: 'board', n: 2 }]);
    assert.equal(res.adaCollect.body.machine.fuel, 198);
    assert.equal(res.noTake.body.why, 'fixed');
    assert.equal(res.noMove.body.why, 'fixed');
    assert.equal(res.noDisassemble.body.why, 'fixed');
    assert.equal(res.cyOpenHouse.http, 200);
    assert.equal(res.cyOpenHouse.body.fixed.find((m) => m.id === 'rm-hall689-3').fuel, 198);
    assert.equal(res.meadowGet.http, 200);
    assert.equal(res.meadowGet.body.fixed.length, 5);
    assert.equal(res.meadowGet.body.machines.length, 0);
  });
});

describe('#1507: home-machines-feature ignores fixed Community Machine Room messages (no duplicate refusal toast)', () => {
  const savedGlobals = {};
  afterEach(() => {
    homeMachinesFeature._reset();
    for (const [k, v] of Object.entries(savedGlobals)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('ignores msg:home_machine_done and msg:home_machine_changed when owner === 0 or req >= 500_000_000', () => {
    for (const k of ['document', 'GRODDLE_MP_BOOT', 'fetch']) {
      if (!(k in savedGlobals)) savedGlobals[k] = globalThis[k];
    }
    globalThis.document = { baseURI: 'https://groddle.test/', createElement: () => ({ width: 1, height: 1, getContext: () => ({}) }) };
    globalThis.GRODDLE_MP_BOOT = { nonce: '0123456789' };
    globalThis.fetch = async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => ({ machines: [], placed: [], taken: [] }) });

    const handlers = {};
    const toasts = [];
    const sounds = [];
    const client = {
      state: 'online',
      me: { id: 7, name: 'Player7' },
      on(ev, fn) {
        (handlers[ev] ||= []).push(fn);
        return () => {};
      },
      send() { return true; },
    };
    const engine = {
      mode: 'multiplayer',
      started: true,
      streetTsid: 'GHALLROOM00689',
      inv: {},
      pc: { energy: 100, imaginationUpgrades: [] },
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      toast: (msg) => toasts.push(msg),
      playSound: (k) => sounds.push(k),
      setData() {},
      pushActivity() {},
      save() {},
    };

    homeMachinesFeature.onTick(16, Date.now(), engine);
    assert.equal(handlers['msg:home_machine_done']?.length, 1);
    assert.equal(handlers['msg:home_machine_changed']?.length, 1);

    // Fixed machine refusal (owner: 0, req: 500_000_001) must NOT trigger a duplicate toast or failure sound.
    handlers['msg:home_machine_done'][0]({
      req: 500_000_001,
      owner: 0,
      verb: 'use',
      status: 'refused',
      why: 'busy',
      text: 'Someone else is using this.',
    });
    // Also ignored when only owner === 0 or only req >= 500_000_000.
    handlers['msg:home_machine_done'][0]({
      req: 42,
      owner: 0,
      verb: 'refuel',
      status: 'refused',
      text: 'Already full.',
    });
    handlers['msg:home_machine_done'][0]({
      req: 500_000_002,
      owner: 9,
      verb: 'use',
      status: 'refused',
      text: 'Machine rooms only.',
    });
    handlers['msg:home_machine_changed'][0]({
      owner: 0,
      verb: 'use',
      now: Date.now(),
      machine: { id: 'rm-hall689-3', owner: 0, class: 'woodworker', place: 'mr:h689', rx: 169, fuel: 190, music: true, job: null, waiting: [], fixed: true },
    });
    assert.deepEqual(toasts, []);
    assert.deepEqual(sounds, []);

    // Normal player-placed machine refusal (owner > 0, req < 500_000_000) still toasts as expected.
    handlers['msg:home_machine_done'][0]({
      req: 3,
      owner: 7,
      verb: 'use',
      status: 'refused',
      why: 'busy',
      text: 'Your machine is busy.',
    });
    assert.deepEqual(toasts, ['Your machine is busy.']);
    assert.deepEqual(sounds, ['CLICK_FAILURE']);
  });
});

/**
 * #1899: a visitor tended a street herb garden, went into the owner's Tower and came back: the garden was
 * drawn again from the home as read on arrival, so Clear, Water and Plant were refused by the site, and the
 * page never showed the plot as it is. Two causes: a tend was never written into the visit's kept view
 * (neighbours-mp-feature.js showScene draws every room from it), and the site's refusal named the plot's key
 * where the page reads the plot (src/HomeTending.php tend: PHP's `+` keeps the left key).
 *
 * With it, two found beside it. An act the owner's save had applied stayed on the site until the owner's next
 * GET homes/tending, and was done again to that save meanwhile: a friend's planting, picked and cleared by the
 * owner, stood ripe for a visitor to pick again. And the page read a Bog cellar's act (and any yard it did not
 * know) as the street's, so the owner's game put it on their street garden.
 *
 * A round trip: the page's own feature against the real HomeTending::tend, each call its own php on a
 * throwaway MariaDB database (made-up players, dropped at the end).
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/visit-garden-redraw-1899.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';
import { HAS_PHP, PHP, phpSkip } from './php.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };

const { neighboursMpFeature } = await import('../public/js/features/neighbours-mp-feature.js?v=594ddbd5');
const { normalizeCultivationState, createBackYardState } = await import('../public/js/home-cultivation.js?v=cfa5b080');
const { clearPlot, createGarden, fertilizePlot, harvestPlot, plantPlot, tickGarden, waterAllPlots, waterPlot } = await import('../public/js/garden.js?v=4e573b5b');
const { homesFeature } = await import('../public/js/features/homes-feature.js?v=1490434b');
const { normalizeTendActs, tendGardensFor } = await import('../public/js/neighbours-mp.js?v=f4321834');
const { addItem } = await import('../public/js/inventory.js?v=f2b875a0');

const realRandom = Math.random;
after(() => {
  Math.random = realRandom;
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

// —— The site: its real tend on a throwaway database (as tests/home-rooms-site-r99.test.js finds one) ——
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
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = (!HAS_SITE && 'no groddle-afternoon-site checkout')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const SITE = String.raw`<?php
declare(strict_types=1);
[, $engine, $extension, $host, $user, $pass, $name, $op] = $argv;
define('ABSPATH', sys_get_temp_dir() . '/');
define('MINN_ENGINE_DIR', $engine);
define('GRODDLE_REALTIME_SECRET', str_repeat('t', 48));
require $engine . '/src/Minn/Autoloader.php';
Minn\Autoloader::register();
spl_autoload_register(static function (string $class) use ($extension): void {
    $prefix = 'Groddle\\Minn\\';
    if (str_starts_with($class, $prefix) && is_file($file = $extension . '/src/' . substr($class, strlen($prefix)) . '.php')) {
        require $file;
    }
});
mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

use Groddle\Minn\Characters;
use Groddle\Minn\HomeTending;
use Groddle\Minn\Neighbours;
use Minn\Auth\Capabilities;
use Minn\Content\Reader;
use Minn\Content\Site;
use Minn\Db;
use Minn\Extension\Seams;
use Minn\Http\Method;
use Minn\Http\Request;
use Minn\Runtime\DbDelta;

if (!str_starts_with($name, 'test_groddle_')) {
    exit(1);
}
$in = json_decode((string) stream_get_contents(STDIN), true);
$root = new mysqli($host, $user, $pass);
if ($op === 'drop') {
    $root->query('DROP DATABASE IF EXISTS ' . $name);
    exit(0);
}
if ($op === 'home') {
    $root->query('DROP DATABASE IF EXISTS ' . $name);
    $root->query('CREATE DATABASE ' . $name);
}
$conn = new mysqli($host, $user, $pass, $name);
$conn->set_charset('utf8mb4');
$db = new Db($conn, 'wp_');
if ($op === 'home') {
    $conn->query("CREATE TABLE wp_options (option_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, option_name varchar(191) NOT NULL DEFAULT '', option_value longtext NOT NULL, autoload varchar(20) NOT NULL DEFAULT 'yes', PRIMARY KEY (option_id), UNIQUE KEY option_name (option_name)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $conn->query('CREATE TABLE wp_usermeta (umeta_id bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_id bigint(20) unsigned NOT NULL DEFAULT 0, meta_key varchar(255) DEFAULT NULL, meta_value longtext, PRIMARY KEY (umeta_id), KEY user_id (user_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    $statements = [];
    foreach (json_decode((string) file_get_contents($extension . '/minn.json'), true)['tables'] as $tn => $lines) {
        $statements['wp_' . $tn] = 'CREATE TABLE IF NOT EXISTS wp_' . $tn . " (\n" . implode(",\n", array_map(static fn (string $l): string => '  ' . trim($l), $lines)) . "\n) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_520_ci";
    }
    (new DbDelta($db))->apply($statements, true);
    $conn->query("CREATE TABLE wp_users (ID bigint(20) unsigned NOT NULL AUTO_INCREMENT, user_login varchar(60) NOT NULL DEFAULT '', user_pass varchar(255) NOT NULL DEFAULT '', user_nicename varchar(50) NOT NULL DEFAULT '', user_email varchar(100) NOT NULL DEFAULT '', user_url varchar(100) NOT NULL DEFAULT '', user_registered datetime NOT NULL, user_activation_key varchar(255) NOT NULL DEFAULT '', user_status int(11) NOT NULL DEFAULT 0, display_name varchar(250) NOT NULL DEFAULT '', PRIMARY KEY (ID)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    foreach ([7 => 'Zz Ada', 9 => 'Zz Bo', 12 => 'Zz Cy'] as $id => $char) {
        $db->execute('INSERT INTO wp_users (ID, user_login, user_registered) VALUES (?, ?, ?)', [$id, "player-{$id}", gmdate('Y-m-d H:i:s')]);
        $db->execute('INSERT INTO ' . $db->table(Characters::TABLE) . ' (user_id, name, name_key, created_at) VALUES (?, ?, ?, ?)', [$id, $char, strtolower($char), gmdate('Y-m-d H:i:s')]);
    }
}
if ($op === 'home' || $op === 'save') {
    // The owner's save: their homes, and the acts their game has applied.
    $state = ['systems' => ['home' => ['owned' => true, 'style' => 'meadow'], 'features' => ['homes' => $in['homes'], 'neighbours-mp' => ['tended' => $in['tended'] ?? []]]]];
    $db->execute('REPLACE INTO wp_groddle_mp_saves (user_id, data, version, updated_at) VALUES (7, ?, 1, ?)', [json_encode(['kind' => 'groddle-multiplayer', 'format' => 1, 'entries' => ['playerState' => json_encode($state)]]), gmdate('Y-m-d H:i:s')]);
}
if ($op === 'home') {
    Neighbours::grantKey($db, 7, 9, Neighbours::PLACE_HOUSE, true, gmdate('Y-m-d H:i:s'));
    exit(0);
}
if ($op === 'rows') {
    echo json_encode($db->rows('SELECT yard, garden, plot, act, seed FROM wp_groddle_home_tending ORDER BY at_ms, id'));
    exit(0);
}
if ($op === 'age') {
    $db->execute('UPDATE wp_groddle_home_tending SET at_ms = at_ms - ?', [$in]);
    exit(0);
}
if ($op === 'fill') {
    for ($i = 0; $i < $in; $i++) {
        $db->execute("INSERT INTO wp_groddle_home_tending (id, owner_id, visitor_id, yard, garden, plot, act, seed, at_ms, created_at) VALUES (?, 7, 9, 'street', '2', '2-2', 'water', '', ?, ?)", [sprintf('tend-%016x', $i), 1000 + $i, gmdate('Y-m-d H:i:s')]);
    }
    exit(0);
}
if ($op === 'waiting' || $op === 'seen') {
    $as = $op === 'waiting' ? 7 : 12;
    $r = new Request(Method::Get, '/groddle/v1/homes/' . ($op === 'waiting' ? 'tending' : '7'), [], [], [], '', true, 'groddle.test');
    $seams = new Seams($db, new Site($db), $r, Reader::forUser($as, Capabilities::fromDb($db), '', 'token-' . $as));
    echo ($op === 'waiting' ? (new HomeTending($seams))->waiting($r) : (new Neighbours($seams))->home($r, '7'))->body;
    exit(0);
}
$r = new Request(Method::Post, '/groddle/v1/homes/7/tend', [], ['content-type' => 'application/json'], [], (string) json_encode($in), true, 'groddle.test');
$seams = new Seams($db, new Site($db), $r, Reader::forUser((int) $op, Capabilities::fromDb($db), '', 'token-' . $op));
try {
    echo (new HomeTending($seams))->tend($r, '7')->body;
} catch (Minn\RestError $e) {
    echo json_encode(['code' => $e->errorCode, 'acts' => []]);
}
`;

const CROP = 'seed_spinach';
const HERB = 'herb_seed_purple_flower';
const OLD = 'herb_seed_yellow_crumb_flower';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const plain = (v) => JSON.parse(JSON.stringify(v));

/** A street herb garden (1), a street crop garden (2), a Tower (3), and a crop garden in the back yard (1). */
function homes() {
  const long = Date.now() - 86400000;
  const herb = createGarden({ cols: 3, rows: 2, gardenType: 'herb', now: long });
  Object.assign(herb.plots['1-1'], { state: 'dirty' });
  Object.assign(herb.plots['2-1'], { state: 'crop', seed: OLD, ripeAt: long });
  const crop = createGarden({ cols: 2, rows: 2, now: long });
  Object.assign(crop.plots['1-1'], { state: 'dirty' });
  const back = createGarden({ cols: 2, rows: 2, now: long });
  Object.assign(back.plots['1-1'], { state: 'dirty' });
  const item = (id, protoClass, rx, more = {}) => ({ id, protoClass, rx, placedAt: 0, wear: 0, ...more });
  return plain({
    decor: { placed: [] },
    cult: normalizeCultivationState({
      items: [item(1, 'proto_herb_garden_small', 900), item(2, 'proto_crop_garden_small', 1400), item(3, 'proto_furniture_tower_chassis', 2000, { endClass: 'furniture_tower_chassis' })],
      nextId: 4,
      gardens: { 1: herb, 2: crop },
    }),
    backYard: createBackYardState({ items: [item(1, 'proto_crop_garden_small', -500)], nextId: 2, gardens: { 1: back } }),
    tower: { built: true, floors: 3 },
  });
}

describe("#1899: a visited garden drawn again is the garden as the site has it", { skip }, () => {
  const name = `test_groddle_redraw_${randomBytes(4).toString('hex')}`;
  let dir;
  const site = (op, body = null) => execFileSync(PHP, [join(dir, 'site.php'), engineDir, SITE_DIR, db.host, db.user, db.pass, name, String(op)], { input: JSON.stringify(body), timeout: 60000 }).toString();
  const siteTend = (who, acts) => JSON.parse(site(who, { acts }));
  const siteRows = () => JSON.parse(site('rows')).map((r) => `${r.yard}:${r.garden}:${r.plot}:${r.act}`);

  /** What GET homes/7 answers; what the site is asked; the last refusals; a gate on a tend's answer. */
  let stored;
  let asked = [];
  let reads = 0;
  let last = null;
  /** What GET homes/tending answers this page as an owner. */
  let ownerActs = { acts: [] };
  let refused = [];
  let gate = null;
  let homeGate = null;
  /** The site before #1899: `plot` is the act's key. */
  let keyOnly = false;
  const toasts = [];
  const listeners = new Map();
  const targets = [];
  let spawned = [];
  const client = {
    state: 'online',
    me: { id: 9, name: 'Bo' },
    on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); },
    msg(m) { for (const fn of listeners.get(`msg:${m.t}`) || []) fn(m); },
    send: () => true,
  };
  const inv = {};
  const kept = { fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, buddies: globalThis.groddleBuddies };
  const engine = new Proxy({
    mode: 'multiplayer',
    started: true,
    streetTsid: 'GDOBRNDMU2V2Q34',
    player: { x: 900, y: 500 },
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    pc: { energy: 500, mood: 50, imaginationUpgrades: [] },
    inv,
    toolState: null,
    learnedSkills: [],
    query: (hook) => (hook === 'realtimeClient' ? client : null),
    homeContext: () => ({ inHome: false, room: 'street', owned: true, style: 'meadow' }),
    homeOwned: () => true,
    transientInstance: () => false,
    setData() {},
    toast: (t) => toasts.push(t),
    pushActivity() {},
    playSound() {},
    prompt: () => 'uid1',
    removePrompt() {},
    enterScene: (s) => { engine.streetTsid = s.tsid; },
    register: (t) => { targets.push(t); return t; },
    unregister() {},
    redrawDroppedStacks() {},
    refreshGarden() {},
    spawnGarden: (opts) => {
      const garden = opts.garden || createGarden({ cols: opts.cols, rows: opts.rows, gardenType: opts.gardenType });
      const e = { classId: 'garden_new', sprite: { x: opts.x, y: opts.y }, state: { garden }, opts };
      spawned.push(e);
      return e;
    },
    param: () => null,
    save() {},
    achievement() {},
    streetSlot: () => ({}),
    // game.js runVerbFinish: the features' runVerbOverride, then content.js garden_plot / water_all.
    executeVerb(target, verbId) {
      if (neighboursMpFeature.runVerbOverride(target, verbId, engine) === true) return;
      const grant = neighboursMpFeature.sharedVerbGrant?.(target, verbId, engine);
      const rolls = [...(grant?.rolls || [])];
      const opts = { inv, learned: [], upgrades: [], ...(grant?.garden ? { rng: () => (rolls.length ? rolls.shift() : Math.random()) } : {}) };
      const { garden, plotKey: key } = target.state;
      const [base, seed] = verbId.split(':');
      if (base === 'water_all') waterAllPlots(garden, engine.pc, opts);
      else if (base === 'water') waterPlot(garden, key, engine.pc, opts);
      else if (base === 'clear') clearPlot(garden, key, engine.pc, opts);
      else if (base === 'harvest') harvestPlot(garden, key, inv, engine.pc, opts);
      else if (base === 'fertilize') fertilizePlot(garden, key, inv, opts);
      else plantPlot(garden, key, inv, engine.pc, seed, { ...opts, seedId: seed, exactSeed: true });
    },
  }, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });

  let clock = Date.now();
  const tick = () => { clock += 1000; neighboursMpFeature.onTick(16, clock, engine); };
  /** The bed of that kind drawn last. */
  const bed = (type) => spawned.filter((e) => e.opts.gardenType === type).at(-1);
  const act = async (type, key, verb) => {
    const e = bed(type);
    refused = [];
    Math.random = () => 0;
    engine.executeVerb({ classId: 'garden_plot', state: { garden: e.state.garden, plotKey: key, plot: e.state.garden.plots[key], gardenEntity: e } }, verb);
    await wait(10);
    Math.random = realRandom;
  };
  const drawn = (type, key) => {
    const { garden } = bed(type).state;
    tickGarden(garden);
    const p = garden.plots[key];
    return [p.state, p.seed || null, p.wet === true];
  };
  const go = async (classId, verb) => {
    neighboursMpFeature.runVerb(targets.filter((t) => t.classId === classId).at(-1), verb, engine);
    await wait(40);
  };
  const throughTower = async () => {
    const n = spawned.length;
    await go('mp_home_tower', 'enter_tower');
    assert.equal(spawned.length, n, 'in the Tower: no garden drawn');
    await go('mp_home_tower_exit', 'leave_tower');
    assert.ok(spawned.length > n, 'the street is drawn again');
  };

  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'groddle-redraw-'));
    writeFileSync(join(dir, 'site.php'), SITE);
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.groddleBuddies = { list: { buddies: [] } };
    globalThis.fetch = async (url, init = {}) => {
      const method = init.method || 'GET';
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '').split('?')[0];
      const ok = (out) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => plain(out) });
      if (method === 'GET' && path === 'homes/7') {
        reads += 1;
        const answer = plain({ owner: { id: 7, name: 'Ada' }, home: { owned: true, style: 'meadow' }, homes: stored, key: true, inside: true, pass: { token: 'pass.sig', expiresIn: 1800 } });
        if (homeGate) await homeGate;
        return ok(answer);
      }
      if (method === 'POST' && path === 'homes/7/tend') {
        const { acts } = JSON.parse(init.body);
        asked.push(...acts);
        const answer = siteTend(9, acts);
        if (keyOnly) answer.acts.forEach((a, i) => { if (!a.ok) a.plot = acts[i].plot; });
        refused = answer.acts.filter((a) => !a.ok);
        last = answer.acts.at(-1);
        if (gate) await gate;
        return ok(answer);
      }
      if (path === 'homes/tending') return ok(ownerActs);
      if (path === 'homes/visitors') return ok({ allow: false, can: { ok: true } });
      return ok({ given: [], received: [{ id: 7, name: 'Ada', at: '', place: 'house' }], hasHouse: true, hasApartment: false });
    };
  });

  after(() => {
    if (dir) {
      site('drop');
      rmSync(dir, { recursive: true, force: true });
    }
    globalThis.fetch = kept.fetch;
    for (const [k, v] of [['GRODDLE_MP_BOOT', kept.boot], ['groddleBuddies', kept.buddies]]) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  beforeEach(async () => {
    stored = homes();
    site('home', { homes: stored });
    asked = [];
    refused = [];
    gate = null;
    homeGate = null;
    keyOnly = false;
    toasts.length = 0;
    spawned = [];
    for (const k of Object.keys(inv)) delete inv[k];
    for (const [id, n] of [['watering_can', 1], ['hoe', 1], [HERB, 5], [CROP, 5], ['guano', 5]]) addItem(inv, id, n);
    engine.pc.energy = 500;
    engine.streetTsid = 'GDOBRNDMU2V2Q34';
    tick();
    await wait(5);
    neighboursMpFeature.visitHome(7, 'Ada', engine);
    await wait(40);
    assert.ok(bed('herb') && bed('default'), 'both street gardens are drawn');
  });

  it("the site's refusal carries the plot as it stands, beside the act", () => {
    const [cleared] = siteTend(9, [{ yard: 'street', garden: '1', plot: '1-1', act: 'clear' }]).acts;
    assert.deepEqual([cleared.ok, cleared.plot], [true, '1-1']);
    siteTend(9, [{ yard: 'street', garden: '1', plot: '1-1', act: 'plant', seed: HERB }]);
    const [no] = siteTend(9, [{ yard: 'street', garden: '1', plot: '1-1', act: 'plant', seed: HERB }]).acts;
    assert.deepEqual([no.ok, no.text, no.yard, no.garden, no.act, no.seed], [false, 'That plot is not ready to plant.', 'street', '1', 'plant', HERB]);
    assert.deepEqual([no.plot?.state, no.plot?.seed], ['seeds', HERB]);
    // Without the key the back yard's plot is not said.
    const [locked] = siteTend(12, [{ yard: 'back', garden: '1', plot: '1-1', act: 'clear' }]).acts;
    assert.deepEqual([locked.ok, locked.text, locked.plot], [false, 'Only a key-holder can tend these gardens.', '1-1']);
  });

  it('street herb and crop gardens: what I did is still drawn after the Tower, and nothing is asked twice', async () => {
    for (const [type, seed] of [['herb', HERB], ['default', CROP]]) {
      for (const verb of ['clear', 'water', `plant:${seed}`]) await act(type, '1-1', verb);
      // A plot bare on arrival, planted at once.
      await act(type, '1-2', `plant:${seed}`);
    }
    await act('herb', '2-1', 'harvest');
    const n = asked.length;
    assert.equal(n, 9);
    assert.equal(siteRows().length, 9, 'the site kept each');
    await throughTower();
    for (const [type, seed] of [['herb', HERB], ['default', CROP]]) {
      assert.deepEqual(drawn(type, '1-1'), ['seeds', seed, true], type);
      assert.deepEqual(drawn(type, '1-2'), ['seeds', seed, false], type);
    }
    assert.deepEqual(drawn('herb', '2-1'), ['dirty', null, false]);
    assert.equal(bed('herb').state.garden.plots['1-1'].planter, 9, "my minute on the crop is still mine");
    // The page itself knows now: a seed is not sent to a planted plot, nor taken from the pack.
    const seeds = inv[HERB];
    await act('herb', '1-2', `plant:${HERB}`);
    await act('herb', '1-1', 'clear');
    await act('herb', '2-1', 'harvest');
    assert.equal(asked.length, n);
    assert.equal(inv[HERB], seeds);
    // And the next act goes in.
    await act('herb', '1-2', 'water');
    assert.deepEqual([refused.length, drawn('herb', '1-2')], [0, ['seeds', HERB, true]]);
  });

  it('the back yard: the same after going out and in', async () => {
    await go('mp_home_door', 'enter');
    for (const verb of ['clear', 'water', `plant:${CROP}`]) await act('default', '1-1', verb);
    await act('default', '1-2', 'water');
    assert.deepEqual(asked.map((a) => a.yard), ['back', 'back', 'back', 'back']);
    const n = spawned.length;
    await go('mp_home_front_door', 'go_outside');
    await go('mp_home_door', 'enter');
    assert.ok(spawned.length > n);
    assert.deepEqual(drawn('default', '1-1'), ['seeds', CROP, true]);
    assert.deepEqual(drawn('default', '1-2'), ['clean', null, true]);
    assert.equal(bed('default').state.garden.plots['1-1'].planter, undefined, 'no planter in the back yard');
  });

  it("a refusal corrects the drawing, now and drawn again, and costs nothing", async () => {
    // Someone else cleared and planted since I arrived, and no word of it came.
    siteTend(12, [{ yard: 'street', garden: '1', plot: '1-1', act: 'clear' }]);
    siteTend(12, [{ yard: 'street', garden: '1', plot: '1-1', act: 'plant', seed: OLD }]);
    siteTend(12, [{ yard: 'street', garden: '1', plot: '1-2', act: 'plant', seed: OLD }]);
    const pack = plain(inv);
    const { energy } = engine.pc;
    await act('herb', '1-1', 'clear');
    await act('herb', '1-2', `plant:${HERB}`);
    assert.equal(toasts.includes('That plot does not need clearing.'), true, toasts.join(' | '));
    assert.equal(toasts.includes('That plot is not ready to plant.'), true, toasts.join(' | '));
    for (const when of ['at once', 'after the Tower']) {
      assert.deepEqual(drawn('herb', '1-1'), ['seeds', OLD, false], when);
      assert.deepEqual(drawn('herb', '1-2'), ['seeds', OLD, false], when);
      await throughTower();
    }
    assert.deepEqual(plain(inv), pack, 'no seed taken');
    assert.equal(engine.pc.energy, energy, 'no energy spent');
  });

  it("walked into the Tower and out before the answer: the plot drawn meanwhile takes it", async () => {
    let open;
    gate = new Promise((r) => { open = r; });
    await act('herb', '1-2', 'water');
    await throughTower();
    assert.deepEqual(drawn('herb', '1-2'), ['clean', null, false], 'no answer yet');
    open();
    await wait(20);
    assert.deepEqual(drawn('herb', '1-2'), ['clean', null, true]);
    await throughTower();
    assert.deepEqual(drawn('herb', '1-2'), ['clean', null, true]);
  });

  it("another visitor's act heard while I am in the Tower is drawn when I come back", async () => {
    await go('mp_home_tower', 'enter_tower');
    client.msg({ t: 'home_tended', owner: 7, from: { id: 12, name: 'Cy' }, acts: [{ y: 'street', g: '1', p: '1-2', a: 'plant', s: OLD, at: Date.now() }] });
    await go('mp_home_tower_exit', 'leave_tower');
    assert.deepEqual(drawn('herb', '1-2'), ['seeds', OLD, false]);
    assert.equal(bed('herb').state.garden.plots['1-2'].planter, 12);
    // The back yard's garden 1 (and a Bog cellar's) is not the street's garden 1.
    client.msg({ t: 'home_tended', owner: 7, from: { id: 12, name: 'Cy' }, acts: ['back', 'bog_cellar'].map((y) => ({ y, g: '1', p: '1-1', a: 'clear', s: '', at: Date.now() })) });
    assert.deepEqual(drawn('herb', '1-1'), ['dirty', null, false]);
    await go('mp_home_door', 'enter');
    assert.deepEqual(drawn('default', '1-1'), ['clean', null, false]);
  });

  it('a home read that began before my act is read once more', async () => {
    let open;
    homeGate = new Promise((r) => { open = r; });
    reads = 0;
    client.msg({ t: 'home_refresh', owner: 7, what: 'home' });
    await wait(20);
    assert.equal(reads, 1);
    await act('herb', '1-2', 'water');
    // What the site answers from now on has the act on it (HomeTending::overlay).
    Object.assign(stored.cult.gardens[1].plots['1-2'], { wet: true, wetAt: Date.now() });
    homeGate = null;
    open();
    await wait(60);
    assert.equal(reads, 2);
    assert.deepEqual(drawn('herb', '1-2'), ['clean', null, true]);
    await throughTower();
    assert.deepEqual(drawn('herb', '1-2'), ['clean', null, true]);
  });

  it('Guano already in a home read before its answer came is not poured twice', async () => {
    await act('herb', '1-2', `plant:${HERB}`);
    await act('herb', '1-2', 'water');
    let open;
    gate = new Promise((r) => { open = r; });
    await act('herb', '1-2', 'fertilize');
    assert.deepEqual([last.act, last.ok], ['guano', true]);
    // The site's own overlay of it: seeds to shoots.
    Object.assign(stored.cult.gardens[1].plots['1-2'], { state: 'shoots', seed: HERB, wet: true, wetAt: last.at - 1, wetPace: 10, pace: 10, stageStartedAt: last.at, growthMs: 0, guanoAt: last.at });
    client.msg({ t: 'home_refresh', owner: 7, what: 'home' });
    await wait(40);
    open();
    await wait(20);
    await throughTower();
    assert.equal(drawn('herb', '1-2')[0], 'shoots');
    assert.equal(bed('herb').state.garden.plots['1-2'].fertilized === true, false);
  });

  it('a site from before (the key for the plot): my own acts still last, a refusal changes nothing', async () => {
    keyOnly = true;
    await act('herb', '1-2', `plant:${HERB}`);
    siteTend(12, [{ yard: 'street', garden: '1', plot: '3-1', act: 'plant', seed: OLD }]);
    await act('herb', '3-1', `plant:${HERB}`);
    assert.equal(refused[0]?.plot, '3-1');
    await throughTower();
    assert.deepEqual(drawn('herb', '1-2'), ['seeds', HERB, false]);
    assert.deepEqual(drawn('herb', '3-1'), ['clean', null, false]);
  });

  // —— The site: an act the owner's save has applied is done ——

  const street = (plot, act, seed = '') => ({ yard: 'street', garden: '1', plot, act, seed });
  /** The home as a visitor is sent it (Neighbours::home): a street plot. */
  const seen = (plot, garden = '1') => {
    const p = JSON.parse(site('seen')).homes.cult.gardens[garden].plots[plot];
    return [p.state, p.seed ?? null, p.wet === true];
  };
  const HOURS = 3600000;

  it("a friend's planting the owner has picked and cleared is not there to pick again", () => {
    const ids = siteTend(9, [street('1-2', 'plant', HERB), street('1-2', 'water')]).acts.map((a) => a.id);
    // Long enough to ripen in one watering, as the site and the game both grow it.
    site('age', 48 * HOURS);
    assert.equal(seen('1-2')[0], 'seeds', 'grown by whoever draws it');
    // The owner's game applied both acts, then the owner picked the herb and cleared the plot.
    site('save', { homes: stored, tended: ids });
    assert.equal(siteRows().length, 2, 'both rows are still on the site');
    const [picked] = siteTend(12, [street('1-2', 'harvest')]).acts;
    assert.deepEqual([picked.ok, picked.text, picked.plot?.state], [false, 'Nothing ready to harvest.', 'clean'], 'picked once already');
    assert.deepEqual(seen('1-2'), ['clean', null, false], 'a visit shows the plot as the owner left it');
    const [again] = siteTend(12, [street('1-2', 'plant', OLD)]).acts;
    assert.equal(again.ok, true, 'and it takes a seed');
    assert.deepEqual(seen('1-2'), ['seeds', OLD, false], 'an act the save has not applied shows');
    // The owner's next load: the applied rows go, the new one is theirs to apply.
    assert.deepEqual(JSON.parse(site('waiting')).acts.map((a) => a.id), [again.id]);
    assert.equal(siteRows().length, 1);
  });

  it('an act the save has not applied still counts, applied ones or not beside it', () => {
    const [cleared, planted, watered] = siteTend(9, [street('1-1', 'clear'), street('1-1', 'plant', HERB), street('1-1', 'water')]).acts;
    assert.ok(cleared.ok && planted.ok && watered.ok);
    // The owner's save has only the first: the plot clean.
    const homesNow = plain(stored);
    Object.assign(homesNow.cult.gardens[1].plots['1-1'], { state: 'clean', seed: null });
    site('save', { homes: homesNow, tended: [cleared.id] });
    assert.deepEqual(seen('1-1'), ['seeds', HERB, true]);
    assert.equal(siteTend(12, [street('1-1', 'plant', OLD)]).acts[0].ok, false);
    assert.deepEqual(JSON.parse(site('waiting')).acts.map((a) => a.id), [planted.id, watered.id]);
  });

  it('200 acts already applied take no room: the next act goes in and shows; 200 not applied are full', () => {
    site('fill', 200);
    assert.equal(siteTend(12, [street('1-2', 'plant', HERB)]).code, 'groddle_tend_busy');
    site('save', { homes: stored, tended: Array.from({ length: 200 }, (_, i) => `tend-${i.toString(16).padStart(16, '0')}`) });
    assert.equal(siteTend(12, [street('1-2', 'plant', HERB)]).acts[0]?.ok, true);
    assert.deepEqual(seen('1-2'), ['seeds', HERB, false]);
    assert.equal(JSON.parse(site('waiting')).acts.length, 1);
  });

  // —— The page: whose garden an act is on ——

  it('an act keeps its yard by either name; a yard the game does not know is no act', () => {
    const at = (row) => normalizeTendActs([{ id: 'x', garden: '1', plot: '1-1', act: 'water', ...row }]).map((a) => a.yard);
    for (const yard of ['street', 'back', 'balcony', 'balcony:2', 'bog_cellar', 'bog_cellar:1', 'tree', 'tree:3']) {
      assert.deepEqual([at({ yard }), at({ y: yard })], [[yard], [yard]]);
    }
    for (const yard of ['tree:x', 'bog_cellar:0', 'attic', 7]) assert.deepEqual(at({ yard }), [], String(yard));
    assert.deepEqual(at({}), ['street'], 'no yard named: the street, as before yards were');
  });

  it("the owner's game puts a friend's cellar acts on that cellar's garden, not the street's", async () => {
    const garden = (type = 'default') => {
      const g = createGarden({ cols: 2, rows: 2, gardenType: type, now: 0 });
      g.plots['1-1'].state = 'dirty';
      return g;
    };
    const cellar = () => ({ placed: [], bogCellar: { items: [{ id: 1, protoClass: 'proto_crop_garden_small', rx: 540, placedAt: 0, wear: 0 }], nextId: 2, gardens: { 1: garden() } } });
    const slice = plain({ ...stored, apartment: cellar(), apartmentRooms: { 1: cellar() } });
    homesFeature.restore(slice, engine);
    const st = homesFeature._state();
    const plot = (yard) => tendGardensFor(st, yard)?.gardens?.['1']?.plots?.['1-1']?.state;
    assert.deepEqual(['street', 'bog_cellar', 'bog_cellar:1'].map(plot), ['dirty', 'dirty', 'dirty']);
    const act = (n, yard) => ({ id: `tend-000000000000000${n}`, from: { id: 12, name: 'Cy' }, yard, garden: '1', plot: '1-1', act: 'clear', seed: '', at: Date.now() });
    ownerActs = { acts: [act(1, 'bog_cellar')] };
    client.msg({ t: 'home_tended', owner: 9, from: { id: 12, name: 'Cy' }, acts: [] });
    await wait(20);
    assert.deepEqual(['street', 'bog_cellar', 'bog_cellar:1'].map(plot), ['dirty', 'clean', 'dirty']);
    ownerActs = { acts: [act(1, 'bog_cellar'), act(2, 'bog_cellar:1'), act(3, 'attic')] };
    client.msg({ t: 'home_tended', owner: 9, from: { id: 12, name: 'Cy' }, acts: [] });
    await wait(20);
    assert.deepEqual(['street', 'bog_cellar', 'bog_cellar:1'].map(plot), ['dirty', 'clean', 'clean']);
    // What it applied, and only that, is named to the site: an act it cannot place stays there.
    assert.deepEqual(neighboursMpFeature.save(engine).tended, ['tend-0000000000000001', 'tend-0000000000000002']);
  });
});

/**
 * Report #846, lane auditfix: online, the Tower picture on the player page (profiles-feature drawTower ->
 * home-shot-render renderHomeLocation -> homes-feature floorShotContainer) and the camera's whole-house
 * snap left out what was dropped on the floors the owner was not standing on. Those drops are shared
 * (G1190): the realtime server tells a page only the floor it stands on, and floorShotContainer drew only
 * the save's own stacks (drawOwnStacks). The machines on every floor were fixed the same way before
 * (31cac8818de, tests/r846-tower-picture-machines.test.js): now, before the picture, the game reads what
 * lies on every floor of the owner's house and Tower from the site (groddle-afternoon-site LedgerDrop
 * homeFloors, GET groddle/v1/homes/drops, the owner's own home only) and draws each floor's stacks,
 * settled onto its floor and pieces as the live room settles them. Glitch drew everything in the location
 * (TSFrontController.as saveHomeImg, getSnapshot).
 *
 * Run: GRODDLE_SITE_DIR=<site> systemd-run --user --scope -q -p MemoryMax=6G -- node --test tests/r846-tower-picture-drops.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ledgerFloorOf } from '../public/js/drops-mp.js?v=7abc43ca';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=r846drops';
import { shotGroundStacks } from '../public/js/features/homes-feature.js?fresh=r846drops';
import { createHomeDecorState, INTERIOR } from '../public/js/home-decor.js?v=e9618c62';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const ME = 7;
const op = (n) => `drop-${String(n).padStart(16, '0')}`;
const row = (n, street, x, y, c = 'cherry', count = 3, by = ME) => ({ id: op(n), by, name: by === ME ? 'Ada' : 'Bo', street, x, y, c, n: count, at: 1 });
// What the site lists: the ground floor's and the third floor's drops, the house's and its upper floor's.
const SITE_STACKS = [
  row(1, 'TOWER-7-0', 400, 600),
  row(2, 'TOWER-7-2', 700, 600, 'apple', 2, 9),
  row(3, 'TOWER-7-2', 900, 600, 'plank', 5),
  row(4, 'HOUSE-7', 170, 600),
  row(5, 'HOUSE-7-1', 300, 600),
  // Not mine, and not a floor: never drawn in my picture.
  row(6, 'TOWER-9-0', 400, 600),
  row(7, 'HOME-7', 400, 600),
];

const root = join(import.meta.dirname, '..');
const read = (f) => readFileSync(join(root, f), 'utf8');

describe('#846 the ledger\'s floors of a home', () => {
  it('HOUSE-<owner>, its upper floors and TOWER-<owner>-<n>, as the site keeps them', () => {
    assert.deepEqual(ledgerFloorOf('HOUSE-7'), { owner: 7, room: 'interior', floor: 0 });
    assert.deepEqual(ledgerFloorOf('HOUSE-7-2'), { owner: 7, room: 'interior', floor: 2 });
    assert.deepEqual(ledgerFloorOf('TOWER-7-3'), { owner: 7, room: 'tower', floor: 3 });
    for (const s of ['', 'HOME-7', 'HOUSE-07', 'HOUSE-7-3', 'TOWER-7', 'TOWER-7-10', 'HOUSE_7', 'TOWER_7_1', 'LA5TESTSTREET00']) assert.equal(ledgerFloorOf(s), null, s);
  });
});

describe('#846 online: every floor\'s drops come from the site, read before the picture', () => {
  const saved = {};
  const asked = [];
  const client = { state: 'online', street: 'HOME_7', me: { id: ME, name: 'Ada' }, sent: [], on() { return () => {}; }, send() { return true; } };
  const engine = {
    mode: 'multiplayer',
    started: true,
    streetTsid: 'RH_HOME_EXT',
    inv: {},
    player: { x: 0, y: 0 },
    query: (hook) => (hook === 'realtimeClient' ? client : null),
    redrawDroppedStacks() {}, setData() {}, toast() {}, pushActivity() {}, playSound() {}, save() {},
  };
  before(() => {
    for (const k of ['document', 'fetch', 'GRODDLE_MP_BOOT', 'groddleDrops']) saved[k] = globalThis[k];
    globalThis.document = { baseURI: 'https://groddle.localhost/' };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      asked.push(path);
      const body = path === 'homes/drops' ? { stacks: SITE_STACKS } : String(url).includes('trade-items.json') ? { items: {}, untradeable: {} } : { drops: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    dropsMpFeature.init(engine);
    dropsMpFeature.onTick(16, 0, engine);
  });
  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  it('the picture waits for the site\'s list of my floors', async () => {
    const pending = dropsMpFeature.homeShotPrepare(engine);
    assert.equal(pending.length, 1, 'online, a promise the picture waits on');
    await Promise.all(pending);
    assert.ok(asked.includes('homes/drops'), 'my own home\'s floors');
  });

  it('each floor\'s stacks for its own picture: the Tower\'s floors, the house and its upper floor; nothing of anyone else\'s home', () => {
    const at = (room, floor) => dropsMpFeature.homeShotDrops({ room, floor }, engine).map((s) => [s.id, s.classTsid, s.count, s.x, s.y]);
    assert.deepEqual(at('tower', 0), [[op(1), 'cherry', 3, 400, 600]]);
    assert.deepEqual(at('tower', 2), [[op(2), 'apple', 2, 700, 600], [op(3), 'plank', 5, 900, 600]], 'a visitor\'s drop too: it lies there for everyone');
    assert.deepEqual(at('tower', 1), []);
    assert.deepEqual(at('interior', 0), [[op(4), 'cherry', 3, 170, 600]], 'x as kept: from the house\'s left end');
    assert.deepEqual(at('interior', 1), [[op(5), 'cherry', 3, 300, 600]]);
    const visitor = dropsMpFeature.homeShotDrops({ room: 'tower', floor: 2 }, engine).find((s) => s.id === op(2));
    assert.deepEqual(visitor.by, { id: 9, name: 'Bo' });
  });

  it('solo asks for nothing and lists nothing (the save\'s own stacks are drawn as before)', () => {
    assert.deepEqual(dropsMpFeature.homeShotPrepare({ mode: 'solo' }), []);
    assert.equal(dropsMpFeature.homeShotDrops({ room: 'tower', floor: 0 }, { mode: 'solo' }), null);
  });
});

describe('#846 a floor nobody stands on draws them where they lie', () => {
  const tower = () => createHomeDecorState({ layout: 'tower', wallSegments: 6, wall: 'grey_unfinished', floor: 'starter_crappy', ceiling: 'starter_crappy_ceiling' });

  it('settled onto the floor as the live room settles a shared stack (kept 20 px over the dropper\'s feet)', () => {
    const rows = shotGroundStacks([{ id: op(1), classTsid: 'cherry', count: 3, x: 400, y: INTERIOR.floorY - 20 }], { decor: tower() });
    assert.deepEqual(rows.map((s) => [s.x, s.y]), [[400, INTERIOR.floorY]]);
  });

  it('a house\'s ground floor: x from the house\'s left end, moved to the room in the picture', () => {
    const given = [{ id: op(4), classTsid: 'cherry', count: 3, x: 170, y: INTERIOR.floorY }];
    const rows = shotGroundStacks(given, { decor: tower(), x0: 1200, dx: 1200 });
    assert.equal(rows[0].x, 1370);
    assert.equal(given[0].x, 170, 'the list is not changed');
    assert.deepEqual(shotGroundStacks([], { decor: tower() }), []);
  });

  it('homes-feature asks for them on every floor it draws from the saved home, and game.js draws them', () => {
    const homes = read('public/js/features/homes-feature.js');
    const at = homes.indexOf('function floorShotContainer(');
    const body = homes.slice(at, homes.indexOf('\n}\n', at));
    assert.match(body, /const where = towerFloor != null \? \{ room: 'tower', floor: towerFloor \} : houseFloor != null \? \{ room: 'interior', floor: houseFloor \} : null;/);
    assert.match(body, /engine\.query\?\.\('homeShotDrops', where, engine\)/);
    assert.match(body, /engine\.drawStacks\?\.\(shotGroundStacks\(shared, \{ decor: floorDecor, room, x0, dx: where\.room === 'interior' && where\.floor === 0 \? x0 : 0 \}\), root\);/);
    // Only the owner's own picture: a visit's stops before (#808 `kept`).
    assert.ok(body.indexOf("if (!kept) return root;") < body.indexOf("'homeShotDrops'"));
    const game = read('public/game.js');
    assert.match(game, /drawStacks: \(stacks, layer\) => drawStacksInto\(stacks, layer\),/);
  });
});

describe('#846 the site lists what lies on my own home\'s floors', () => {
  const skip = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
  it('every floor of the house and the Tower, the streets the ledger keeps them on', { skip }, () => {
    const code = `require ${JSON.stringify(SITE_DIR)} . "/src/LedgerDrop.php"; use Groddle\\Minn\\LedgerDrop; $s = LedgerDrop::homeFloorStreets(7); echo json_encode([$s, array_map(fn ($x) => LedgerDrop::floorOwner($x), $s), LedgerDrop::homeFloorStreets(0)]);`;
    const [streets, owners, none] = JSON.parse(execFileSync(PHP, ['-r', code]).toString());
    assert.deepEqual(streets, ['HOUSE-7', 'HOUSE-7-1', 'HOUSE-7-2', ...Array.from({ length: 10 }, (_, i) => `TOWER-7-${i}`)]);
    assert.ok(owners.every((o) => o === 7), 'each is a floor the ledger keeps as the owner\'s');
    assert.deepEqual(none, []);
    for (const s of streets) assert.ok(ledgerFloorOf(s), `${s} is a floor the game reads`);
  });

  it('a signed-in route for my own home only (the reader\'s own id), what lies on the ground there', { skip: !HAS_SITE && 'no site checkout' }, () => {
    const src = readFileSync(join(SITE_DIR, 'src', 'LedgerDrop.php'), 'utf8');
    const at = src.indexOf("#[Route(Method::Get, '/groddle/v1/homes/drops', policy: new Policy(Access::SignedIn))]");
    assert.ok(at > 0, 'the route');
    const body = src.slice(at, src.indexOf('\n    }\n', at));
    assert.match(body, /\$me = \$this->minn->reader->userId;\s*\$streets = self::homeFloorStreets\(\$me\);/);
    assert.match(body, /WHERE status = 'ground' AND street IN \(\{\$in\}\)/);
    assert.match(body, /return Response::json\(\['stacks' => self::stacksOut\(\$rows, \$names\)\]\);/);
  });
});

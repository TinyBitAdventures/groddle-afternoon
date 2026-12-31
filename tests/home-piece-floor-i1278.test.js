/**
 * I1278: Send upstairs / Send downstairs, a cabinet, Refrigerator, Storage Display Box or
 * any other piece to the next floor with everything still inside. Glitch's floors were one location, so a full one
 * was dragged over (main.js doFurnitureMove 7051-7106); only picking it up asked for it to be empty.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/home-piece-floor-i1278.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
// The module's own import of home-decor.js, so the test holds the same one.
const src = readFileSync(join(root, 'public/js/home-piece-floor.js'), 'utf8');
const dep = (name) => import(`../public/js/${src.match(new RegExp(`${name}\\?v=[0-9a-f]+`))[0]}`);
const P = await import('../public/js/home-piece-floor.js?v=6dba95ab');
const D = await dep('home-decor\\.js');
const T = P.FLOOR_MOVE_TEXT;

const slots = (list) => Array.from({ length: 32 }, (_, i) => list[i] || null);
const inside = () => slots([{ classTsid: 'plank', count: 60 }, null, { classTsid: 'pick', count: 1, points: [31] }, { classTsid: 'bag_bigger_blue', count: 1, name: 'Odds', contents: [{ classTsid: 'apple', count: 7 }] }]);
const row = (id, classTsid, x, more = {}) => ({ id, classTsid, x, y: 620, facingRight: true, z: id, on: null, ...more });
const house = (placed, more = {}) => D.createHomeDecorState({ wallSegments: 9, starterKit: true, geo: D.DECOR_GEO, placed, ...more });

describe('I1278: which piece goes where', () => {
  const cabinet = row(5, 'bag_furniture_cabinet', 700, { contents: inside() });
  it('only where there is such a floor, and never a Door, a built-in closet or a Light Switch', () => {
    assert.deepEqual(P.pieceFloorWays(cabinet, { floor: 0, count: 1 }), []);
    assert.deepEqual(P.pieceFloorWays(cabinet, { floor: 0, count: 2 }), [{ dir: 'up', floor: 1 }]);
    assert.deepEqual(P.pieceFloorWays(cabinet, { floor: 1, count: 3 }).map((w) => w.dir), ['up', 'down']);
    assert.deepEqual(P.pieceFloorWays(cabinet, { floor: 2, count: 3 }), [{ dir: 'down', floor: 1 }]);
    for (const c of ['furniture_door', 'bag_cabinet_estate', 'furniture_light_switch', 'plank']) assert.deepEqual(P.pieceFloorWays(row(1, c, 1), { floor: 0, count: 3 }), [], c);
    assert.equal(P.pieceFloorWays(row(1, 'furniture_chair', 1), { floor: 0, count: 2 }).length, 1, 'any other piece');
  });
  it('waits while it sells, has currants on it, is for sale itself, has things on it or stands in the yard', () => {
    const state = house([cabinet, row(8, 'furniture_table', 300), row(9, 'furniture_tabledeco', 300, { on: 8 })]);
    const at = (id) => D.placedItem(state, id);
    assert.equal(P.pieceFloorHold(state, at(5)), '');
    assert.equal(P.pieceFloorHold(state, at(5), { selling: true }), T.selling);
    assert.equal(P.pieceFloorHold(state, at(5), { income: 3 }), T.collect);
    assert.equal(P.pieceFloorHold(state, at(5), { sale: 'x' }), 'x');
    assert.equal(P.pieceFloorHold(state, at(8)), T.onIt);
    assert.equal(P.pieceFloorHold(state, { ...at(5), yard: true }), T.yard);
  });
  it('says what is lost before a box or a cabinet leaves the ground floor, online only', () => {
    const on = { floor: 0, online: true };
    assert.equal(P.pieceFloorAsk({ classTsid: 'bag_furniture_sdb' }, on), T.askBox);
    for (const c of ['bag_furniture_cabinet', 'bag_furniture_refrigerator']) assert.equal(P.pieceFloorAsk({ classTsid: c }, on), T.askCabinet);
    assert.equal(P.pieceFloorAsk({ classTsid: 'furniture_chair' }, on), '');
    assert.equal(P.pieceFloorAsk({ classTsid: 'bag_furniture_sdb' }, { floor: 1, online: true }), '', 'coming down loses nothing');
    assert.equal(P.pieceFloorAsk({ classTsid: 'bag_furniture_sdb' }, { ...on, tower: true }), '', 'every Tower floor sells');
    assert.equal(P.pieceFloorAsk({ classTsid: 'bag_furniture_sdb' }, { floor: 0 }), '');
  });
  it('plain words', () => {
    for (const w of Object.values(T).map((v) => (typeof v === 'function' ? `${v('up', { inside: true })} ${v('down', { tower: true })}` : v))) assert.doesNotMatch(w, /[\u2013\u2014]|glitch|\bI\b/i, w);
    assert.equal(T.tip('up', { inside: true }), 'Stands it by the Door upstairs, with everything still inside.');
  });
});

describe('I1278: the move', () => {
  it('the row goes over whole: what is inside, its look and its wear, beside the Door, nothing left behind', () => {
    const from = house([row(5, 'bag_furniture_cabinet', 700, { contents: inside(), upgradeId: '', fg: true }), row(6, 'furniture_chair', 300)]);
    const to = house([row(1, 'furniture_door', 520)]);
    const had = JSON.stringify(D.placedItem(from, 5).contents);
    const x = P.pieceArrivalX(to, D.placedItem(from, 5), 520);
    assert.ok(Math.abs(x - 520) > 65 && Math.abs(x - 520) < 260, `beside the Door: ${x}`);
    const res = P.sendPieceToFloor(from, to, 5, { x, newId: 7, was: 5 });
    assert.equal(res.ok, true);
    assert.deepEqual(from.placed.map((r) => r.id), [6]);
    assert.deepEqual(to.placed.map((r) => [r.id, r.classTsid]), [[1, 'furniture_door'], [7, 'bag_furniture_cabinet']]);
    const item = D.placedItem(to, 7);
    assert.equal(JSON.stringify(item.contents), had);
    assert.equal(item.on, null);
    assert.ok(to.nextId > 7);
    // Saved and loaded, it still knows the number others had for it.
    const back = D.normalizeHomeDecorState(JSON.parse(JSON.stringify(to)));
    assert.equal(P.pieceSentOn([from, back], 5)?.item.id, 7);
    assert.equal(P.pieceSentOn([from, back], 6), null);
    assert.equal(JSON.stringify(D.placedItem(back, 7).contents), JSON.stringify(D.placedItem(to, 7).contents));
    // Asked twice, there is nothing more to send.
    assert.equal(P.sendPieceToFloor(from, to, 5, { x }).ok, false);
    assert.equal(to.placed.length, 2);
  });
  it('a number taken there already is not used twice, and pieces with things on them stay', () => {
    const from = house([row(8, 'furniture_table', 300), row(9, 'furniture_tabledeco', 300, { on: 8 }), row(3, 'furniture_chair', 600)]);
    const to = house([row(1, 'furniture_door', 520), row(4, 'furniture_chair', 200)]);
    assert.equal(P.sendPieceToFloor(from, to, 8, { x: 700 }).msg, T.onIt);
    assert.equal(P.sendPieceToFloor(from, to, 3, { x: 700, newId: 4 }).item.id, 5);
    assert.equal(new Set(to.placed.map((r) => r.id)).size, 3);
  });
  it('a wall piece keeps its height, a ceiling lamp the ceiling, and a lamp is in no switch\'s wires up there', () => {
    const from = house([row(2, 'furniture_shelf', 400, { y: 420 }), row(3, 'furniture_ceilinglamp', 500, { y: 207 })]);
    const y = D.placedItem(from, 2).y;
    const to = house([]);
    P.sendPieceToFloor(from, to, 2, { x: 500 });
    P.sendPieceToFloor(from, to, 3, { x: 800 });
    assert.deepEqual(to.placed.map((r) => [r.slot, r.y]), [['wall', y], ['ceiling', D.INTERIOR.ceilingY]]);
  });
  it('stands in the first gap by the Door, inside the walls', () => {
    const item = { classTsid: 'bag_furniture_cabinet', slot: 'floor' };
    const to = house([row(1, 'furniture_door', 520), row(2, 'bag_furniture_cabinet', 700)]);
    const x = P.pieceArrivalX(to, item, 520);
    assert.ok(Math.abs(x - 700) >= D.furnitureSize('bag_furniture_cabinet').w - 1, `clear of the other: ${x}`);
    const b = D.interiorBounds(to);
    const edge = P.pieceArrivalX(house([]), item, b.left + 10);
    assert.ok(edge > b.left);
  });
});

/** The database to make the throwaway one on: GRODDLE_TEST_MYSQL, else the local groddle.localhost's wp-config. */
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
const minn = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(minn, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('I1278 online: the site moves it in one step (HomePieceFloor)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/home-pieces/floor-i1278.php'), minn, SITE_DIR, db.host, db.user, db.pass, join(root, 'public')], { timeout: 90000 }).toString());
  });
  const why = (s) => `groddle_piece_${s}`;
  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });
  it('refuses what it should, and writes nothing then', () => {
    assert.deepEqual(r.refused, {
      door: why('fixed'), noFloor: why('floor'), same: why('floor'), toTower: why('floor'), towerFloorNotBuilt: why('floor'),
      otherClass: why('gone'), missing: why('gone'), thingsOnIt: why('on_it'), yard: why('yard'), selling: why('selling'), income: why('collect'),
      secondTab: why('elsewhere'), somebodyElse: why('floor'), badOp: why('invalid'), badPlace: why('floor'), listed: why('listed'),
    });
    assert.equal(r.untouched, true);
  });
  it('a key-holder\'s take the page has not heard of holds it back, and once it has, the cabinet goes with the rest inside', () => {
    assert.deepEqual([r.take, r.busy], ['settled', why('busy')]);
    assert.deepEqual(r.sent, { http: 200, status: 'moved', from: 'house', to: 'house:1', id: 3, x: 640 });
    assert.deepEqual(r.landed, { ground: [1, 6, 7, 8, 9, 10, 11], up: [[1, 'furniture_door'], [3, 'bag_furniture_cabinet']], x: 640, was: 5, left: [], nextId: 4, sameInside: true, bag: 7, wear: [31] });
    assert.deepEqual(r.afterMove.held, r.afterMove.ledger);
    assert.deepEqual(r.afterMove.held, { ...r.before.held, plank: r.before.held.plank - 10 });
  });
  it('asked again it answers the same and moves nothing more; its name is good for that move only', () => {
    assert.deepEqual(r.again, { ...r.sent, again: true });
    assert.deepEqual([r.version, r.againVersion, r.opReused], [1, 0, why('gone')]);
  });
  it('after it, a key-holder finds it on neither floor', () => assert.deepEqual([r.takeAfter, r.takeUp], ['gone', 'gone']));
  it('a save from just before landing late, and a take from it there, come out right: one cabinet, nothing twice', () => {
    assert.deepEqual([r.lateWrite, r.lateTake, r.pageWrite], [200, 'settled', { http: 200, corrected: null }]);
    assert.equal(r.settled.planks, 30, 'the take came out of the cabinet upstairs');
    assert.deepEqual(r.settled.held, r.settled.ledger);
    assert.deepEqual(r.settled.holder, { plank: 30 });
    assert.equal(r.settled.held.plank + r.settled.holder.plank, r.before.held.plank);
  });
  it('down again it has a new number and the key-holder has it back; a Tower floor to the next too', () => {
    assert.deepEqual([r.down.status, r.down.id, r.takeDown], ['moved', 40, 'settled']);
    assert.deepEqual([r.tower.status, r.towerWas, r.towerStock], ['moved', 1000001, 5]);
  });
  it('waits while anybody else holds the owner\'s save, and then goes', () => assert.deepEqual([r.waits, r.free], ['waited', 'moved']));
});

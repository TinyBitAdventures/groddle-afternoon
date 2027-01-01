/**
 * #1595 (The Catface, in a Group Hall Room: "It would nice t be able to move the Hall cabinet and safe. Not put them
 * away, but be able to put them in different places in the room when decorating."; #1168, Faereluth, before;
 * Austin's call 14 A). Since lane hallfixtures (v0.105.0) the vault and the cabinet dragged only left and right
 * along the back wall. Now, like the furniture:
 * - each has a row in Decorate's "In the room" list: Move here, Toward the wall, Toward you;
 * - each stands at the back, middle or front depth (a drag's height picks it too), drawn at that depth;
 * - their x stays the back wall's span at every depth (off the doors, clear of each other): inside the room;
 * - the depth is kept in the decor's `fixtures` (vaultPlat / cabinetPlat), checked by the site (HallSocial.php).
 *
 * Run: node --test tests/hall-fixture-depth-1595.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import {
  HALL_CABINET,
  HALL_FIXTURE_PLATS,
  HALL_VAULT,
  cleanHallFixtures,
  decorForSite,
  hallBackWall,
  hallCabinetStyle,
  hallCabinetY,
  hallFixtureBounds,
  hallFixtureDepthTarget,
  hallFixtureDy,
  hallFixtureHalf,
  hallFixturePlat,
  hallFixturePlatNear,
  hallFixtureSpots,
  hallFixtureZ,
  hallRoomDecor,
  hallRoomDoors,
  hallVaultY,
  moveHallFixture,
  stepHallFixture,
} from '../public/js/group-hall-social.js?v=2e83bf2b';
import { DOOR_KEEP_CLEAR } from '../public/js/group-hall-social.js?v=2e83bf2b';
import { PLAT_DEPTH } from '../public/js/home-decor.js?v=84ce1abb';
import { arrangeOnlyChange } from '../public/js/home-steward.js?v=9f236092';
import { createHallArrange, hallDiff, hallSnapshot } from '../public/js/hall-arrange.js?v=1b532ab0';
import { hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { setHallDemo } from '../public/js/hall-demo.js?v=b6c20447';
import { setHallExtras } from '../public/js/hall-extras.js?v=96396a42';
import { groupHallSocialFeature as F, hallSocialApi, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=e0ed78b4';
import { enterHall, groupHallStreetFeature as S, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=33f4f3a7';
import { hallExtrasFeature as X } from '../public/js/features/hall-extras-feature.js?v=1d2ef29f';

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const JOB = '692';
const HALL = HALL_STREET_JOBS[JOB];
const W = 1500;
const GROUND_Y = 620;
const fresh = () => hallRoomDecor({ placed: [] });
const clearOfDoors = (id, x, d) => hallRoomDoors(W, d).every((door) => x + hallFixtureHalf(id) <= door.x - door.w / 2 - DOOR_KEEP_CLEAR || x - hallFixtureHalf(id) >= door.x + door.w / 2 + DOOR_KEEP_CLEAR);

describe('#1595 the fixtures\' depths (pure)', () => {
  it('three depths, a floor piece\'s, back to front; the back wall\'s line when none is kept', () => {
    assert.deepEqual(HALL_FIXTURE_PLATS, ['bookshelf', 'chair', 'front']);
    assert.deepEqual(HALL_FIXTURE_PLATS.map(hallFixtureDy), [0, PLAT_DEPTH.chair - PLAT_DEPTH.bookshelf, PLAT_DEPTH.front - PLAT_DEPTH.bookshelf]);
    const d = fresh();
    assert.equal(hallFixturePlat(d, 'vault'), 'bookshelf');
    assert.equal(hallFixturePlat(d, 'cabinet'), 'bookshelf');
    assert.equal(hallFixturePlatNear(10), 'bookshelf');
    assert.equal(hallFixturePlatNear(30), 'chair');
    assert.equal(hallFixturePlatNear(200), 'front');
    assert.equal(hallFixturePlatNear(-200), 'bookshelf');
  });

  it('drawn at each depth\'s order: the back behind every piece, the middle under the avatars, the front over them', () => {
    assert.equal(hallFixtureZ('cabinet', 'bookshelf'), HALL_CABINET.z);
    assert.equal(hallFixtureZ('vault', 'bookshelf'), HALL_VAULT.z);
    for (const id of ['vault', 'cabinet']) {
      const mid = hallFixtureZ(id, 'chair');
      const front = hallFixtureZ(id, 'front');
      assert.ok(mid > 12 && mid < 50, `${id} middle ${mid}: over the back furniture, under the avatars`);
      assert.ok(front > 50 && front < 90, `${id} front ${front}: over the avatars, under the front furniture`);
    }
  });

  it('Toward you / Toward the wall: a step at a time, its x kept, the other fixture\'s depth kept, refused at each end', () => {
    const d = fresh();
    const at = hallFixtureSpots(d);
    assert.equal(hallFixtureDepthTarget(d, 'cabinet', -1), null);
    assert.equal(stepHallFixture(d, 'cabinet', -1).ok, false);
    assert.deepEqual(stepHallFixture(d, 'cabinet', 1), { ok: true, x: at.cabinet, plat: 'chair' });
    assert.deepEqual(d.fixtures, { ...at, cabinetPlat: 'chair' });
    assert.equal(stepHallFixture(d, 'cabinet', 1).plat, 'front');
    assert.deepEqual(stepHallFixture(d, 'cabinet', 1), { ok: false, reason: 'edge' });
    assert.equal(stepHallFixture(d, 'vault', 1).plat, 'chair');
    assert.deepEqual([hallFixturePlat(d, 'cabinet'), hallFixturePlat(d, 'vault')], ['front', 'chair'], 'each its own');
    // Moved along the room, each keeps its depth.
    assert.equal(moveHallFixture(d, 'vault', 1200).ok, true);
    assert.deepEqual([hallFixturePlat(d, 'cabinet'), hallFixturePlat(d, 'vault')], ['front', 'chair']);
    // Back to the wall: nothing kept for it.
    stepHallFixture(d, 'cabinet', -1);
    stepHallFixture(d, 'cabinet', -1);
    assert.equal('cabinetPlat' in d.fixtures, false);
    assert.deepEqual(hallFixtureSpots(d), { vault: d.fixtures.vault, cabinet: d.fixtures.cabinet, guestbook: d.fixtures.guestbook, radio: d.fixtures.radio }, 'the x read as before');
  });

  it('a drop picks x and depth together; a bad depth is refused; a drop where it stands at its depth is no change', () => {
    const d = fresh();
    const at = hallFixtureSpots(d);
    assert.equal(moveHallFixture(d, 'vault', at.vault, 'roof').ok, false);
    assert.equal(moveHallFixture(d, 'vault', at.vault, 'bookshelf').ok, false);
    assert.equal(d.fixtures, undefined);
    assert.deepEqual(moveHallFixture(d, 'vault', at.vault, 'front'), { ok: true, x: at.vault, plat: 'front' });
    assert.equal(moveHallFixture(d, 'vault', at.vault, 'front').ok, false);
  });

  it('inside the room at every depth: the back wall\'s span, off the doors, clear of each other', () => {
    for (const plat of HALL_FIXTURE_PLATS) {
      const d = fresh();
      moveHallFixture(d, 'vault', -400, plat);
      assert.equal(d.fixtures.vault, hallBackWall(W, d).l + hallFixtureHalf('vault'), plat);
      moveHallFixture(d, 'vault', 9000, plat);
      assert.equal(d.fixtures.vault, hallBackWall(W, d).r - hallFixtureHalf('vault'), plat);
      const mid = hallRoomDoors(W, d)[1];
      moveHallFixture(d, 'cabinet', mid.x, plat);
      assert.ok(clearOfDoors('cabinet', d.fixtures.cabinet, d), `${plat}: off the machine room door`);
      moveHallFixture(d, 'cabinet', d.fixtures.vault, plat);
      assert.ok(Math.abs(d.fixtures.cabinet - d.fixtures.vault) > hallFixtureHalf('vault') + hallFixtureHalf('cabinet'), `${plat}: clear of the vault`);
    }
  });

  it('its box (what a drag picks it up by) stands at its depth', () => {
    const d = fresh();
    const x = hallFixtureSpots(d).cabinet;
    const back = hallFixtureBounds('cabinet', x, GROUND_Y, d);
    stepHallFixture(d, 'cabinet', 1);
    stepHallFixture(d, 'cabinet', 1);
    assert.equal(hallFixtureBounds('cabinet', x, GROUND_Y, d).y, back.y + hallFixtureDy('front'));
    assert.equal(hallFixtureBounds('vault', 300, GROUND_Y, { fixtures: { vaultPlat: 'chair' } }).y + HALL_VAULT.h, hallVaultY(GROUND_Y) + hallFixtureDy('chair'));
  });

  it('kept with the hall\'s decor, cleaned, sent to the site; a Steward\'s arranging may move them', () => {
    assert.deepEqual(cleanHallFixtures({ vault: 900, vaultPlat: 'front', cabinetPlat: 'bookshelf', shelfPlat: 'chair' }), { vault: 900, vaultPlat: 'front' });
    assert.deepEqual(cleanHallFixtures({ cabinetPlat: 'roof', vaultPlat: 3 }), {});
    const d = hallRoomDecor({ placed: [], fixtures: { vault: 900, vaultPlat: 'chair' } });
    assert.deepEqual(d.fixtures, { vault: 900, vaultPlat: 'chair' });
    assert.deepEqual(decorForSite(d).fixtures, { vault: 900, vaultPlat: 'chair' });
    const was = decorForSite(hallRoomDecor({ placed: [] }));
    assert.equal(arrangeOnlyChange(was, { ...was, fixtures: { vault: 900, vaultPlat: 'front' } }), true);
  });
});

describe('#1595 Undo and Redo carry a fixture\'s depth (hall-arrange.js)', () => {
  /** decorEdit's shape: fn changes a copy, saved when ok (as tests/nudgery2.test.js). */
  function hall(decor) {
    const box = { decor };
    box.arr = createHallArrange({
      edit: async (fn) => {
        const copy = JSON.parse(JSON.stringify(box.decor));
        const res = fn(copy);
        if (!res?.ok) return false;
        box.decor = copy;
        return true;
      },
      decor: () => box.decor,
      scope: () => 'hall:692',
      learned: () => ['nudgery_1', 'nudgery_2'],
      delay: 0,
    });
    return box;
  }

  it('a depth step (its x unchanged) is one move: undone back to the wall, redone forward again', async () => {
    const h = hall(fresh());
    const x = hallFixtureSpots(h.decor).cabinet;
    await h.arr.tracked((s) => stepHallFixture(s, 'cabinet', 1), ['fx:cabinet']);
    assert.equal(hallFixturePlat(h.decor, 'cabinet'), 'chair');
    assert.equal(h.arr.state().undo, 1, 'recorded');
    assert.equal(await h.arr.undo(), true);
    assert.equal(hallFixturePlat(h.decor, 'cabinet'), 'bookshelf');
    assert.equal(hallFixtureSpots(h.decor).cabinet, x);
    assert.equal(await h.arr.redo(), true);
    assert.equal(hallFixturePlat(h.decor, 'cabinet'), 'chair');
  });

  it('a drag that changes both: undone to the old x and depth; an x-only move leaves the depth alone', async () => {
    const h = hall(fresh());
    const was = hallFixtureSpots(h.decor).vault;
    await h.arr.tracked((s) => moveHallFixture(s, 'vault', was + 300, 'front'), ['fx:vault']);
    await h.arr.tracked((s) => moveHallFixture(s, 'vault', was + 400), ['fx:vault']);
    await h.arr.undo();
    assert.deepEqual([hallFixtureSpots(h.decor).vault, hallFixturePlat(h.decor, 'vault')], [hallFixtureSpots(h.decor).vault, 'front'], 'still at the front');
    await h.arr.undo();
    assert.deepEqual([hallFixtureSpots(h.decor).vault, hallFixturePlat(h.decor, 'vault')], [was, 'bookshelf']);
    const parts = hallDiff(hallSnapshot(fresh()), hallSnapshot({ ...fresh(), fixtures: { cabinetPlat: 'front' } }), ['fx:cabinet']);
    assert.deepEqual(parts.fixturePlats, { before: { cabinet: 'bookshelf' }, after: { cabinet: 'front' } });
  });
});

describe('#1595 the site keeps and checks a fixture\'s depth (HallSocial::cleanDecor)', { skip: (!HAS_SITE || !HAS_PHP) && 'no site or php' }, () => {
  const clean = (fixtures) => JSON.parse(execFileSync(PHP, ['-r', `
    namespace Minn { if (!class_exists('Minn\\\\RestError')) { class RestError extends \\Exception { public function __construct(public string $key = '', string $m = '', public int $status = 0) { parent::__construct($m); } } } }
    namespace {
      require ${JSON.stringify(join(SITE_DIR, 'src/HallSocial.php'))};
      try {
        $d = Groddle\\Minn\\HallSocial::cleanDecor(['placed' => [], 'fixtures' => json_decode($argv[1], true)]);
        echo json_encode(['ok' => true, 'fixtures' => $d['fixtures'] ?? null]);
      } catch (\\Throwable $e) {
        echo json_encode(['ok' => false, 'status' => $e->status ?? 0]);
      }
    }
  `, JSON.stringify(fixtures)], { encoding: 'utf8' }));

  it('keeps chair and front, drops the back wall (none), refuses any other depth or fixture', () => {
    assert.deepEqual(clean({ vault: 900, vaultPlat: 'front', cabinet: 372, cabinetPlat: 'chair' }), { ok: true, fixtures: { vault: 900, vaultPlat: 'front', cabinet: 372, cabinetPlat: 'chair' } });
    assert.deepEqual(clean({ vault: 900, vaultPlat: 'bookshelf' }), { ok: true, fixtures: { vault: 900 } });
    // #1989: the guestbook too, turned either way.
    assert.deepEqual(clean({ guestbook: 800, guestbookPlat: 'chair', guestbookFlip: true }), { ok: true, fixtures: { guestbook: 800, guestbookPlat: 'chair', guestbookFlip: true } });
    assert.deepEqual(clean({ guestbook: 800, guestbookFlip: false }), { ok: true, fixtures: { guestbook: 800 } });
    for (const bad of [{ vaultPlat: 'roof' }, { cabinetPlat: 2 }, { shelfPlat: 'front' }, { vault: 3001 }, { guestbookFlip: 1 }, { vaultFlip: true }]) assert.deepEqual(clean(bad), { ok: false, status: 400 }, JSON.stringify(bad));
  });
});

/* ------------------------------------------------------------------ */
/* In the room: the hall demo, a fake page (as hall-fixtures-hallfixtures) */
/* ------------------------------------------------------------------ */

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display {
  constructor(texture) {
    super();
    this.texture = texture;
    this.anchor.copyFrom = function copyFrom(o) { this.x = o.x; this.y = o.y; return this; };
  }
}
class FakePoint { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Point: FakePoint }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

const page = { root: null, canvas: null, win: {}, made: [] };
const saved = {};
before(() => {
  for (const k of ['document', 'fetch', 'Image', 'PIXI', 'window']) saved[k] = globalThis[k];
  globalThis.PIXI = testPixi;
  globalThis.Image = class { set src(_u) {} addEventListener() {} };
  page.root = Object.assign(new FakeEl('div'), {
    removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] || []).filter((f) => f !== fn); },
  });
  page.canvas = Object.assign(new FakeEl('canvas'), { getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }) });
  globalThis.window = {
    addEventListener(t, fn) { (page.win[t] ||= []).push(fn); },
    removeEventListener(t, fn) { page.win[t] = (page.win[t] || []).filter((f) => f !== fn); },
  };
  globalThis.document = {
    baseURI: 'https://groddle.localhost/play/',
    createElement: (tag) => { const n = new FakeEl(tag); page.made.push(n); return n; },
    getElementById: (id) => (id === 'game-root' ? page.root : null),
    querySelector: (sel) => (/canvas/.test(sel) ? page.canvas : null),
    querySelectorAll: () => [],
    head: chain,
    body: chain,
  };
  globalThis.fetch = async (url) => {
    const path = String(url).replace(/^https?:\/\/[^/]+\/play\//, '').replace(/\?.*$/, '');
    const file = new URL(`../public/${path}`, import.meta.url);
    if (!existsSync(file)) return { ok: false, status: 404, headers: { get: () => null }, json: async () => null };
    const body = readFileSync(file, 'utf8');
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(body), text: async () => body };
  };
  setHallFeatures(true);
});
after(() => {
  setHallDemo(null);
  setHallExtras(false);
  resetHallSocial();
  resetGroupHallStreet();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

function demoEngine(tsid) {
  const feats = [hallGatedFeature(F), hallGatedFeature(S), hallGatedFeature(X)];
  const e = {
    mode: 'solo',
    streetTsid: tsid,
    PIXI: testPixi,
    entityLayer: new Display(),
    camera: { w: 960 },
    inv: {},
    pc: { currants: 0 },
    player: { x: 0, y: 0 },
    scenes: [],
    targets: [],
    toasts: [],
    data: {},
    setData(k, v) { e.data[k] = v; },
    toast(t) { e.toasts.push(t); },
    pushActivity() {},
    playSound() {},
    snapCamera() {},
    query(hook, ...args) {
      if (hook === 'groupHallOwner') return args[0] === JOB ? { owned: true, group: { id: 1, name: 'Zebra Club' } } : null;
      if (hook === 'groupHallLotSpot') return args[0] === JOB ? { x: 3250, y: 914 } : null;
      for (const f of feats) {
        if (typeof f[hook] !== 'function') continue;
        const v = f[hook](...args);
        if (v != null) return v;
      }
      return null;
    },
    enterScene(scene) { e.scenes.push(scene); e.streetTsid = scene.tsid; e.targets = []; e.player.x = scene.spawn.x; e.player.y = scene.spawn.y; },
    register(t) { e.targets.push(t); return t; },
    async enter(tsid) { e.streetTsid = tsid; return true; },
    travel() { return true; },
  };
  e.entityLayer.toLocal = (p) => ({ x: p.x, y: p.y });
  e.entityLayer.toGlobal = (p) => ({ x: p.x, y: p.y });
  return e;
}
const target = (e, classId) => e.targets.find((t) => t.classId === classId);
const sprite = (e, fx) => target(e, fx === 'vault' ? 'group_hall_vault' : 'group_hall_cabinet').sprite;
const plats = () => hallSocialState().room.fixturePlats;
/** The newest Decorate window's button with attribute `attr` = `value`. */
const btn = (attr, value) => page.made.filter((n) => n.attrs[attr] === value).at(-1);

function pointer(kind, type, x, y, id = 1) {
  const ev = { type, pointerType: kind, pointerId: id, isPrimary: true, button: 0, clientX: x, clientY: y, target: page.canvas, stopPropagation() { ev.stopped = true; }, preventDefault() {}, stopImmediatePropagation() {} };
  const list = type === 'pointerdown' ? page.root.listeners[type] : page.win[type];
  for (const fn of [...(list || [])]) fn(ev);
  return ev;
}

async function inRoom() {
  resetHallSocial();
  resetGroupHallStreet();
  page.root.listeners = {};
  page.win = {};
  setHallDemo('?halldemo=bank');
  setHallExtras(true);
  const e = demoEngine(HALL.lot);
  assert.equal(enterHall(e, JOB), true);
  await wait();
  assert.equal(e.scenes.length, 1, `no room: ${e.toasts.join(' / ')}`);
  return e;
}

describe('#1595 in the Hall Room (the hall demo)', () => {
  beforeEach(() => { page.made = []; });

  it('Decorate lists the vault and the cabinet with Move here and their depths (no Put away, no Flip)', async () => {
    const e = await inRoom();
    assert.equal(hallSocialApi(e).decorate(), true);
    for (const fx of ['vault', 'cabinet']) {
      const row = page.made.filter((n) => n.attrs['data-hall-fixture'] === fx).at(-1);
      assert.ok(row, `${fx}'s row`);
      const kids = row.children.map((c) => c.attrs?.['data-hall-move'] || c.attrs?.['data-hall-depth'] || c.attrs?.['data-hall-pickup'] || c.attrs?.['data-hall-flip'] || '').filter(Boolean);
      assert.deepEqual(kids, [`fx:${fx}`, `wall:fx:${fx}`, `near:fx:${fx}`]);
      assert.equal(btn('data-hall-depth', `wall:fx:${fx}`).disabled, true, 'already at the wall');
      assert.notEqual(btn('data-hall-depth', `near:fx:${fx}`).disabled, true);
    }
    assert.match(page.made.find((n) => n.attrs['data-hall-fixtures-hint'] === '').textContent, /back, middle or front/);
  });

  it('Toward you steps the cabinet to the middle, then the front: kept by the hall, drawn there; Toward the wall brings it back', async () => {
    const e = await inRoom();
    hallSocialApi(e).decorate();
    const x = hallSocialState().room.fixtures.cabinet;
    const backY = hallCabinetY(GROUND_Y, hallCabinetStyle(null));
    btn('data-hall-depth', 'near:fx:cabinet').fire('click');
    await wait(60);
    assert.deepEqual(plats(), { vault: 'bookshelf', cabinet: 'chair' });
    assert.deepEqual([sprite(e, 'cabinet').x, sprite(e, 'cabinet').y, sprite(e, 'cabinet').zIndex], [x, backY + hallFixtureDy('chair'), hallFixtureZ('cabinet', 'chair')]);
    btn('data-hall-depth', 'near:fx:cabinet').fire('click');
    await wait(60);
    assert.equal(plats().cabinet, 'front');
    assert.equal(sprite(e, 'cabinet').y, backY + hallFixtureDy('front'));
    assert.ok(sprite(e, 'cabinet').zIndex > 50, 'in front of the avatars');
    assert.equal(btn('data-hall-depth', 'near:fx:cabinet').disabled, true, 'the front is the last');
    btn('data-hall-depth', 'wall:fx:cabinet').fire('click');
    await wait(60);
    assert.equal(plats().cabinet, 'chair');
  });

  it('the vault steps forward too (hall-extras draws it; this feature sets its depth), and comes back in at that depth', async () => {
    const e = await inRoom();
    hallSocialApi(e).decorate();
    btn('data-hall-depth', 'near:fx:vault').fire('click');
    await wait(60);
    assert.equal(plats().vault, 'chair');
    assert.equal(sprite(e, 'vault').y, hallVaultY(GROUND_Y) + hallFixtureDy('chair'));
    assert.equal(sprite(e, 'vault').zIndex, hallFixtureZ('vault', 'chair'));
  });

  it('Move here stands it where you stand, the nearest legal spot (off the doors, clear of the other)', async () => {
    const e = await inRoom();
    hallSocialApi(e).decorate();
    e.player.x = 1250;
    btn('data-hall-move', 'fx:vault').fire('click');
    await wait(60);
    const at = hallSocialState().room.fixtures;
    assert.ok(Math.abs(at.vault - 1250) < 120, `near the player: ${at.vault}`);
    assert.ok(clearOfDoors('vault', at.vault, null));
    assert.equal(sprite(e, 'vault').x, at.vault);
    // On the machine room's door: beside it.
    const mid = hallRoomDoors(W)[1];
    e.player.x = mid.x;
    btn('data-hall-move', 'fx:cabinet').fire('click');
    await wait(60);
    assert.ok(clearOfDoors('cabinet', hallSocialState().room.fixtures.cabinet, null));
  });

  it('a drag down toward you stands it at the front, its ghost at that depth; dragged back up, at the wall', async () => {
    const e = await inRoom();
    hallSocialApi(e).decorate();
    const cab = sprite(e, 'cabinet');
    const x0 = cab.x;
    const from = { x: cab.x, y: cab.y - 40 };
    const down = pointer('mouse', 'pointerdown', from.x, from.y);
    assert.equal(down.stopped, true);
    pointer('mouse', 'pointermove', from.x, from.y + 20);
    pointer('mouse', 'pointermove', from.x, from.y + 90);
    assert.match(e.data.hallDrag, /^fx:cabinet:\d+:front$/);
    const ghost = e.entityLayer.children.find((c) => c.zIndex === 95);
    assert.equal(ghost.y, cab.y + hallFixtureDy('front'));
    pointer('mouse', 'pointerup', from.x, from.y + 90);
    await wait(60);
    assert.equal(plats().cabinet, 'front');
    assert.equal(hallSocialState().room.fixtures.cabinet, x0, 'straight down: the same x');
    const now = sprite(e, 'cabinet');
    pointer('mouse', 'pointerdown', now.x, now.y - 40);
    pointer('mouse', 'pointermove', now.x, now.y - 60);
    pointer('mouse', 'pointermove', now.x, now.y - 160);
    pointer('mouse', 'pointerup', now.x, now.y - 160);
    await wait(60);
    assert.equal(plats().cabinet, 'bookshelf');
  });
});

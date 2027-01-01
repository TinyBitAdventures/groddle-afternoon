/**
 * Lane hallfixtures (Austin 2026-12-11 on live v0.104.0, in a Group Hall Room: "How's decorate mode work? Can
 * we do drag and drop to move these around? Some of these are too close to the wall. The bank vault looks
 * like it's floating."). The Hall Room's two fixtures, the group's vault and the group cabinet:
 * - the vault's feet stand on the cabinet's floor line (it stood its art's bottom on the bookshelf plat, the
 *   wall's base, 21 px over the cabinet's feet), measured from both arts' alpha;
 * - their default spots keep a fair gap from the left end wall and its door and from each other, in every
 *   room width and with either end-wall look;
 * - in Decorate, a decorator drags either along the back wall (x only, mouse or touch), dropped at the
 *   nearest legal spot (off the doors, clear of the other, on the wall), stored with the hall's decor so
 *   every member and visitor sees it; nobody else can drag them.
 * The site's side (src/HallSocial.php cleanDecor keeps and checks `fixtures`) is in tests/hall-social-site.test.js.
 *
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -- node --test tests/hall-fixtures-hallfixtures.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';
import {
  DOOR_KEEP_CLEAR,
  HALL_BACK_WALL,
  HALL_CABINET,
  HALL_FIXTURE_GAP,
  HALL_TEXT,
  HALL_VAULT,
  cleanHallFixtures,
  decorForSite,
  hallBackWall,
  hallCabinetFeetY,
  hallCabinetY,
  hallFixtureBounds,
  hallFixtureClampX,
  hallFixtureDefaults,
  hallFixtureHalf,
  hallFixtureSpots,
  hallMachineDoorY,
  hallRoomDecor,
  hallRoomDoors,
  hallVaultY,
  moveHallFixture,
} from '../public/js/group-hall-social.js?v=2e9193d9';
import { hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=12bd1d08';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=e3313d1f';
import { createHomeDecorState, furnitureSize, interiorWidth, pieceArt } from '../public/js/home-decor.js?v=4a327967';
import { setHallDemo } from '../public/js/hall-demo.js?v=9831479c';
import { setHallExtras } from '../public/js/hall-extras.js?v=b0057ab2';
import { groupHallSocialFeature as F, hallSocialApi, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=06c1ae30';
import { enterHall, groupHallStreetFeature as S, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=9443b22e';
import { hallExtrasFeature as X } from '../public/js/features/hall-extras-feature.js?v=f4f0e742';

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const JOB = '692';
const HALL = HALL_STREET_JOBS[JOB];
const W = 1500; // ten wall segments: every hall's room (HALL_ROOM_SEED), at every level and upgrade
const GROUND_Y = 620;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const span = (id, x) => ({ l: x - hallFixtureHalf(id), r: x + hallFixtureHalf(id) });
const roomOf = (segments, look) => createHomeDecorState({ wallSegments: segments, place: 'hall', ...(look === 'house' ? { walls: Array(segments).fill('creamy_stripes') } : {}) });

/** Each door's frame and DOOR_KEEP_CLEAR beside it are free of box `b`. */
function clearOfDoors(b, width, decor) {
  return hallRoomDoors(width, decor).every((d) => b.r <= d.x - d.w / 2 - DOOR_KEEP_CLEAR || b.l >= d.x + d.w / 2 + DOOR_KEEP_CLEAR);
}

/** The lowest solid row of an image (tools/sprite-feet/measure.py: alpha >= 50%), or null without python3.11 and Pillow. */
function measuredFootRow(rel) {
  const r = spawnSync('python3.11', ['-I', `${ROOT}tools/sprite-feet/measure.py`], {
    input: JSON.stringify([{ key: 'k', path: `${ROOT}public/${rel}`, fw: null, fh: null, cols: null, cells: [0], derive: null, density: 1, trim: null }]),
    encoding: 'utf8',
  });
  if (r.status !== 0) return null;
  const row = JSON.parse(r.stdout).k;
  return row ? { h: row[1], footY: row[3] } : null;
}
const hasMeasure = spawnSync('python3.11', ['-I', '-c', 'import numpy, PIL'], { encoding: 'utf8' }).status === 0;

describe('hallfixtures: the vault stands on the floor with the cabinet (pure)', () => {
  it('its feet on the cabinet\'s floor line: in front of the wall\'s base, not on it', () => {
    const feet = hallCabinetFeetY(GROUND_Y);
    assert.equal(hallVaultY(GROUND_Y), feet, `the vault's feet at ${hallVaultY(GROUND_Y)}, the cabinet's at ${feet}`);
    assert.ok(hallVaultY(GROUND_Y) - hallMachineDoorY(GROUND_Y) >= 20, 'out on the floor, not on the plat line where the wall meets it');
    assert.ok(hallVaultY(GROUND_Y) <= hallCabinetY(GROUND_Y));
    assert.equal(hallVaultY(700) - hallVaultY(GROUND_Y), 80, 'moves with the walk line');
  });

  it('measured from the arts\' alpha: the cabinet\'s feet 4 px over its art\'s bottom, the vault\'s on its bottom row (shut and open)', { skip: !hasMeasure && 'no python3.11 with numpy and Pillow' }, () => {
    const cab = measuredFootRow(pieceArt(HALL_CABINET.cls).path);
    assert.deepEqual(cab, { h: 187, footY: 183 });
    assert.equal(hallCabinetFeetY(GROUND_Y), hallCabinetY(GROUND_Y) - (cab.h - cab.footY));
    for (const url of [HALL_VAULT.art, HALL_VAULT.open]) {
      const v = measuredFootRow(url.replace('@3x', ''));
      assert.deepEqual(v, { h: HALL_VAULT.h, footY: HALL_VAULT.h }, `${url}: no blank rows under its feet`);
      // Drawn bottom-centre (anchorBottomCentre): its feet are where its art ends.
      assert.equal(hallVaultY(GROUND_Y) - (v.h - v.footY), hallCabinetFeetY(GROUND_Y));
    }
  });
});

describe('hallfixtures: their default spots (pure)', () => {
  it('in every room width and either end-wall look: on the back wall, clear of every door, not touching', () => {
    for (let seg = 6; seg <= 20; seg += 1) {
      for (const look of ['hall', 'house']) {
        const d = roomOf(seg, look);
        const w = interiorWidth(d);
        const at = hallFixtureDefaults(w, d);
        const wall = hallBackWall(w, d);
        const v = span('vault', at.vault);
        const c = span('cabinet', at.cabinet);
        const tag = `${seg} segments (${w} px), ${look} ends`;
        for (const b of [v, c]) {
          assert.ok(b.l >= wall.l && b.r <= wall.r, `${tag}: on the back wall`);
          assert.ok(clearOfDoors(b, w, d), `${tag}: off the doors`);
        }
        assert.ok(v.r + HALL_FIXTURE_GAP.keep <= c.l || c.r + HALL_FIXTURE_GAP.keep <= v.l, `${tag}: apart`);
        const { guestbook, radio, ...spots } = hallFixtureSpots(d, w);
        assert.ok(guestbook > 0 && radio > 0);
        assert.deepEqual(spots, at, `${tag}: a hall with none stored stands them there`);
      }
    }
  });

  it('the halls\' rooms (ten segments, every level): a fair gap from the left end wall and its door, and between them', () => {
    for (const look of ['hall', 'house']) {
      const d = roomOf(10, look);
      const at = hallFixtureDefaults(W, d);
      const v = span('vault', at.vault);
      const c = span('cabinet', at.cabinet);
      const [lot] = hallRoomDoors(W, d);
      assert.equal(v.l - hallBackWall(W, d).l, HALL_FIXTURE_GAP.wall, `${look}: ${HALL_FIXTURE_GAP.wall} px in from the corner`);
      assert.ok(v.l - (lot.x + lot.w / 2) >= HALL_FIXTURE_GAP.wall, `${look}: well past the door`);
      assert.equal(c.l - v.r, HALL_FIXTURE_GAP.apart, `${look}: ${HALL_FIXTURE_GAP.apart} px between their boxes`);
      assert.ok(v.l < c.l, 'the vault, then the cabinet, as Austin saw them');
    }
    // Before this lane the vault stood 11 px past the hall look's corner post and into a house wall's side wall.
    assert.ok(HALL_FIXTURE_GAP.wall >= 32 && HALL_BACK_WALL.house > HALL_BACK_WALL.hall);
    assert.deepEqual(hallFixtureDefaults(W), { vault: 211, cabinet: 372 });
  });

  it('the starter kit still stands right of the cabinet, clear of it, all three narrow pieces before the middle door', () => {
    const d = hallRoomDecor(null);
    const c = span('cabinet', hallFixtureSpots(d).cabinet);
    const mid = hallRoomDoors(W, d)[1];
    const back = d.placed.filter((p) => p.plat === 'bookshelf' || p.plat === 'chair');
    for (const p of back) {
      const half = furnitureSize(p.classTsid).w / 2;
      assert.ok(p.x - half >= c.r + DOOR_KEEP_CLEAR || p.x + half <= c.l, `${p.classTsid} at ${p.x}`);
    }
    const before = d.placed.filter((p) => p.x < mid.x).map((p) => p.classTsid).sort();
    assert.deepEqual(before, ['hall_furniture_coat_stand', 'hall_furniture_lectern', 'hall_furniture_plinth']);
  });
});

describe('hallfixtures: the drag\'s clamps (pure)', () => {
  const fresh = () => hallRoomDecor({ placed: [] });

  it('x only, along the back wall: dropped past either end it stops at the wall\'s corner, off the end door', () => {
    const d = fresh();
    assert.equal(moveHallFixture(d, 'vault', -400).ok, true);
    assert.equal(d.fixtures.vault, hallBackWall(W, d).l + hallFixtureHalf('vault'));
    assert.equal(moveHallFixture(d, 'vault', 9000).ok, true);
    assert.equal(d.fixtures.vault, hallBackWall(W, d).r - hallFixtureHalf('vault'));
    assert.ok(clearOfDoors(span('vault', d.fixtures.vault), W, d));
    // Its height is the wall's line whatever its x: nothing but x is stored.
    assert.deepEqual(Object.keys(d.fixtures).sort(), ['cabinet', 'guestbook', 'radio', 'vault']);
    assert.equal(hallFixtureBounds('vault', 300, GROUND_Y).y, hallFixtureBounds('vault', 1200, GROUND_Y).y);
  });

  it('off the machine room door, to its nearer side, DOOR_KEEP_CLEAR from its frame', () => {
    const d = fresh();
    const mid = hallRoomDoors(W, d)[1];
    const reach = mid.w / 2 + DOOR_KEEP_CLEAR + hallFixtureHalf('vault');
    moveHallFixture(d, 'vault', mid.x - 5);
    assert.equal(d.fixtures.vault, Math.floor(mid.x - reach));
    moveHallFixture(d, 'vault', mid.x + 5);
    assert.equal(d.fixtures.vault, Math.ceil(mid.x + reach));
  });

  it('clear of each other: dropped on the other, it stands beside it, the nearer side, the other unmoved', () => {
    const d = fresh();
    const { cabinet, guestbook, radio } = hallFixtureSpots(d);
    const reach = hallFixtureHalf('vault') + HALL_FIXTURE_GAP.keep + hallFixtureHalf('cabinet');
    moveHallFixture(d, 'vault', cabinet + 10);
    assert.deepEqual(d.fixtures, { vault: cabinet + reach, cabinet, guestbook, radio });
    moveHallFixture(d, 'cabinet', d.fixtures.vault - 3);
    assert.equal(d.fixtures.cabinet, d.fixtures.vault - reach, 'the cabinet the other side of it');
    const back = hallFixtureSpots(d);
    assert.deepEqual([back.vault, back.cabinet], [d.fixtures.vault, d.fixtures.cabinet], 'read back where they were dropped');
  });

  it('a drop where it stands is no change; a bad id or x is refused', () => {
    const d = fresh();
    const at = hallFixtureSpots(d);
    assert.equal(moveHallFixture(d, 'vault', at.vault).ok, false);
    assert.equal(moveHallFixture(d, 'shelf', 500).ok, false);
    assert.equal(moveHallFixture(d, 'vault', 'left').ok, false);
    assert.equal(d.fixtures, undefined);
  });

  it('a stored spot that no longer fits (the end walls papered over) is read at the nearest legal one', () => {
    const d = hallRoomDecor({ placed: [], fixtures: { vault: 150, cabinet: 750 }, walls: Array(10).fill('creamy_stripes') });
    const at = hallFixtureSpots(d);
    const [lot] = hallRoomDoors(W, d);
    const half = hallFixtureHalf('vault');
    // On a house wall the back wall starts 133 px in, and the house's door (84 px in, 75 wide) reaches past that.
    assert.equal(at.vault, Math.max(HALL_BACK_WALL.house + half, Math.ceil(lot.x + lot.w / 2 + DOOR_KEEP_CLEAR + half)));
    assert.ok(clearOfDoors(span('cabinet', at.cabinet), W, d));
    assert.equal(hallFixtureClampX('cabinet', 750, { width: W, decor: d }), at.cabinet);
  });
});

describe('hallfixtures: kept with the hall\'s decor (pure)', () => {
  it('the room keeps its stored spots, cleaned, and sends them to the site with the pieces', () => {
    const d = hallRoomDecor({ placed: [], fixtures: { vault: 900, cabinet: 1200.5, shelf: 3 } });
    assert.deepEqual(d.fixtures, { vault: 900 });
    assert.deepEqual(decorForSite(d).fixtures, { vault: 900 });
    assert.equal(hallRoomDecor({ placed: [] }).fixtures, undefined, 'none stored: the defaults');
    assert.deepEqual(cleanHallFixtures({ vault: -1, cabinet: 3001 }), {});
    assert.deepEqual(cleanHallFixtures([1, 2]), {});
  });
});

/* ------------------------------------------------------------------ */
/* In the room: the hall demo, a fake page with pointer events         */
/* ------------------------------------------------------------------ */

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display {
  constructor(texture) {
    super();
    this.texture = texture;
    // Pixi's ObservablePoint copies (the hover glow and the ghost copy the art's anchor).
    this.anchor.copyFrom = function copyFrom(o) { this.x = o.x; this.y = o.y; return this; };
  }
}
class FakePoint { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Point: FakePoint }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

// The page: #game-root takes the capture listeners, the canvas is 960 css px wide at 1:1 with the room.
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
  // The room's px are the canvas's (camera at the room's left end, 1:1).
  e.entityLayer.toLocal = (p) => ({ x: p.x, y: p.y });
  e.entityLayer.toGlobal = (p) => ({ x: p.x, y: p.y });
  return e;
}
const target = (e, classId) => e.targets.find((t) => t.classId === classId);

/** A pointer at room (x, y): down on the canvas through #game-root's capture listener, then moves and up on the window. */
function pointer(kind, type, x, y, id = 1) {
  const ev = { type, pointerType: kind, pointerId: id, isPrimary: true, button: 0, clientX: x, clientY: y, target: page.canvas, stopPropagation() { ev.stopped = true; }, preventDefault() {}, stopImmediatePropagation() {} };
  const list = type === 'pointerdown' || type === 'pointerleave' || (type === 'pointermove' && kind === 'hover') ? page.root.listeners[type] : page.win[type];
  for (const fn of [...(list || [])]) fn(type === 'pointermove' && kind === 'hover' ? { ...ev, pointerType: 'mouse' } : ev);
  return ev;
}
async function drag(kind, from, toX) {
  const down = pointer(kind, 'pointerdown', from.x, from.y);
  for (let x = from.x; Math.abs(x - toX) > 0; x += Math.sign(toX - x) * Math.min(40, Math.abs(toX - x))) pointer(kind, 'pointermove', x, from.y);
  pointer(kind, 'pointermove', toX, from.y);
  pointer(kind, 'pointerup', toX, from.y);
  await wait(60);
  return down;
}
const middleOf = (spr) => ({ x: spr.x, y: spr.y - spr.height / 2 });

async function inRoom(role = '') {
  resetHallSocial();
  resetGroupHallStreet();
  page.root.listeners = {};
  page.win = {};
  setHallDemo(`?halldemo=bank${role ? `&hallrole=${role}` : ''}`);
  setHallExtras(true);
  const e = demoEngine(HALL.lot);
  assert.equal(enterHall(e, JOB), true);
  await wait();
  assert.equal(e.scenes.length, 1, `no room: ${e.toasts.join(' / ')}`);
  return e;
}

describe('hallfixtures: in the Hall Room (the hall demo)', () => {
  beforeEach(() => { page.made = []; });

  it('both drawn at their spots, the vault\'s feet on the cabinet\'s line; the Decorate window says they drag', async () => {
    const e = await inRoom();
    const vault = target(e, 'group_hall_vault').sprite;
    const cab = target(e, 'group_hall_cabinet').sprite;
    const at = hallSocialState().room.fixtures;
    assert.deepEqual([vault.x, cab.x], [at.vault, at.cabinet]);
    assert.equal(vault.y, hallVaultY(GROUND_Y));
    assert.equal(cab.y - (187 - 183), vault.y, 'feet on one line');
    assert.equal(e.data.hallFixtures, `vault:${at.vault},cabinet:${at.cabinet}`);
    assert.equal(hallSocialApi(e).decorate(), true);
    const hint = page.made.find((n) => n.attrs['data-hall-fixtures-hint'] === '');
    // #1595: along the room and to the back, middle or front (tests/hall-fixture-depth-1595.test.js).
    assert.equal(hint?.textContent, 'The vault and the cabinet move too: drag them along the room, to the back, middle or front.');
    assert.equal(HALL_TEXT.decorateFixturesHint(false), 'The cabinet moves too: drag it along the room, to the back, middle or front.');
    assert.match(HALL_TEXT.decorateDragHint, /^Drag furniture in the room to move it/);
    for (const t of [HALL_TEXT.decorateDragHint, hint.textContent]) assert.doesNotMatch(t, /—/);
  });

  it('the Decorate window stands on the side away from what is worked on (#1564: not the player), so the vault and the cabinet by the left end stay in sight', async () => {
    const e = await inRoom();
    const win = () => page.made.filter((n) => n.attrs['data-hall-deco'] === '').at(-1);
    const api = hallSocialApi(e);
    // The vault last pressed: the window goes right, wherever the player stands.
    e.player.x = 1200;
    api.arrange('select', 'fx:vault');
    assert.equal(api.decorate(), true);
    assert.equal(win().dataset.side, 'right');
    // The canvas is 960 px wide; the window (360 px when not measured) ends 16 px short of its right edge.
    assert.equal(win().style.left, `${960 - 360 - 16}px`);
    // A piece at the right end last pressed: the window goes left, wherever the player stands.
    const far = hallSocialState().room.placed.reduce((a, b) => (b.x > a.x ? b : a));
    e.player.x = hallSocialState().room.fixtures.vault;
    api.arrange('select', far.id);
    assert.equal(api.decorate(), true);
    assert.equal(win().dataset.side, 'left');
    assert.equal(win().style.left, '', 'back at its stylesheet spot, the left edge');
  });

  for (const kind of ['mouse', 'touch']) {
    it(`a decorator drags the vault by ${kind}: a ghost along the wall, dropped at the nearest legal spot, kept by the hall`, async () => {
      const e = await inRoom();
      hallSocialApi(e).decorate();
      const vault = target(e, 'group_hall_vault').sprite;
      const mid = hallRoomDoors(W)[1];
      const down = pointer(kind, 'pointerdown', ...Object.values(middleOf(vault)));
      assert.equal(down.stopped, true, 'the press is the drag\'s, not a walk or a verb menu');
      pointer(kind, 'pointermove', vault.x + 60, vault.y - 60);
      assert.match(e.data.hallDrag, /^fx:vault:\d+$/);
      const ghost = e.entityLayer.children.find((c) => c.zIndex === 95);
      assert.ok(ghost, 'its ghost');
      assert.equal(ghost.y, vault.y, 'on the back wall\'s line, whatever the pointer\'s height');
      assert.equal(vault.alpha, 0.3, 'the vault dims where it stood');
      // Dropped on the machine room's door: beside it, its nearer (left) side.
      pointer(kind, 'pointermove', mid.x - 10 + (vault.x - middleOf(vault).x), 100);
      pointer(kind, 'pointerup', mid.x - 10, 100);
      await wait(60);
      const want = Math.floor(mid.x - mid.w / 2 - DOOR_KEEP_CLEAR - hallFixtureHalf('vault'));
      assert.equal(hallSocialState().room.fixtures.vault, want);
      const now = target(e, 'group_hall_vault').sprite;
      assert.equal(now.x, want, 'redrawn there');
      assert.equal(now.y, hallVaultY(GROUND_Y));
      assert.equal(e.data.hallDrag, '');
    });
  }

  it('the cabinet drags too, and stops clear of the vault; the vault stays put', async () => {
    const e = await inRoom();
    hallSocialApi(e).decorate();
    const before = hallSocialState().room.fixtures;
    const cab = target(e, 'group_hall_cabinet').sprite;
    await drag('mouse', middleOf(cab), before.vault - 30);
    const after = hallSocialState().room.fixtures;
    assert.equal(after.vault, before.vault);
    const reach = hallFixtureHalf('vault') + HALL_FIXTURE_GAP.keep + hallFixtureHalf('cabinet');
    assert.ok(Math.abs(after.cabinet - after.vault) >= reach, `${after.cabinet} clear of the vault at ${after.vault}`);
    assert.equal(target(e, 'group_hall_cabinet').sprite.x, after.cabinet);
  });

  it('the mouse hover glows and shows the grab hand on a fixture, as on a piece', async () => {
    const e = await inRoom();
    hallSocialApi(e).decorate();
    const vault = target(e, 'group_hall_vault').sprite;
    const n = vault.parent.children.length;
    pointer('hover', 'pointermove', ...Object.values(middleOf(vault)));
    assert.equal(page.canvas.style.cursor, 'grab');
    assert.equal(vault.parent.children.length, n + 1, 'a glow behind it');
    assert.ok(vault.parent.children.at(-1).zIndex < vault.zIndex);
  });

  it('a press without a drag, Escape or a cancelled pointer moves nothing', async () => {
    const e = await inRoom();
    hallSocialApi(e).decorate();
    const before = hallSocialState().room.fixtures;
    const vault = target(e, 'group_hall_vault').sprite;
    const p = middleOf(vault);
    pointer('touch', 'pointerdown', p.x, p.y);
    pointer('touch', 'pointerup', p.x + 2, p.y);
    pointer('touch', 'pointerdown', p.x, p.y);
    pointer('touch', 'pointermove', p.x + 300, p.y);
    pointer('touch', 'pointercancel', p.x + 300, p.y);
    await wait(60);
    assert.deepEqual(hallSocialState().room.fixtures, before);
    assert.equal(vault.alpha, 1);
  });

  it('every member and visitor reads the same spot: the hall keeps it, and the next one in sees it there', async () => {
    const a = await inRoom();
    assert.equal(await hallSocialApi(a).moveFixture('vault', 1000), true);
    const moved = hallSocialState().room.fixtures.vault;
    // A piece moved afterwards keeps it (every change sends the room whole).
    const piece = hallSocialState().room.placed[0];
    await hallSocialApi(a).move(piece.id, { x: piece.x + 20 });
    assert.equal(hallSocialState().room.fixtures.vault, moved);
    // Someone else comes in (the module's room cleared, the demo's site kept): drawn at the hall's spot.
    resetHallSocial();
    resetGroupHallStreet();
    setHallExtras(true);
    const b = demoEngine(HALL.lot);
    assert.equal(enterHall(b, JOB), true);
    await wait();
    assert.equal(target(b, 'group_hall_vault').sprite.x, moved);
    assert.equal(target(b, 'group_hall_cabinet').sprite.x, hallSocialState().room.fixtures.cabinet);
  });

  it('only decorators: a member the group has not let decorate cannot open Decorate, drag, or save a spot', async () => {
    const e = await inRoom('member');
    assert.equal(hallSocialState().room.decorate, false);
    const before = hallSocialState().room.fixtures;
    assert.equal(hallSocialApi(e).decorate(), false);
    const vault = target(e, 'group_hall_vault').sprite;
    const down = await drag('mouse', middleOf(vault), vault.x + 400);
    assert.notEqual(down.stopped, true, 'the press is left to the game (Enter, the vault\'s menu)');
    assert.equal(await hallSocialApi(e).moveFixture('vault', 1000), false);
    assert.deepEqual(hallSocialState().room.fixtures, before);
    assert.ok(e.toasts.includes(HALL_TEXT.decorateNot));
  });

  it('outside Decorate (opened and closed again) the vault and the cabinet are used as before', async () => {
    const e = await inRoom();
    hallSocialApi(e).decorate();
    page.made.find((n) => n.className === 'hall-x').fire('click');
    const vault = target(e, 'group_hall_vault');
    const down = pointer('mouse', 'pointerdown', ...Object.values(middleOf(vault.sprite)));
    assert.notEqual(down.stopped, true);
    assert.equal(X.verbsFor(vault, e)[0].id, 'hx_vault_open');
    assert.equal(F.verbsFor(target(e, 'group_hall_cabinet'), e)[0].id, 'hall_cabinet_open');
  });
});

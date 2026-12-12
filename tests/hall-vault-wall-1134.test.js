/**
 * #1134 (compostghost) / #1168 (Faereluth), lane auditfix: the Group Hall's vault (the group bank's safe)
 * stood on the walk line, a little in from the right door, out in front of the wall. It stands back against
 * the wall as the group cabinet does since lane hallseats (3103aca34be): its foot on the bookshelf plat
 * (home-decor.js restY; lane hallfixtures: its feet on the cabinet's floor line), drawn behind the furniture and the avatars, clear of the doors and the cabinet and
 * the pieces by the wall, still opened from the walk line in front of it.
 *
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -- node --test tests/hall-vault-wall-1134.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

import { Display, chain, fakePixi } from './fake-scene.js';
import {
  DOOR_KEEP_CLEAR,
  HALL_CABINET,
  HALL_VAULT,
  hallCabinetFeetY,
  hallCabinetX,
  hallCabinetY,
  hallDoorClearX,
  hallMachineDoorY,
  hallRoomDecor,
  hallRoomDoors,
  hallVaultX,
  hallVaultY,
} from '../public/js/group-hall-social.js?v=36deb20d';
import { hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=25fd8b34';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=f386afed';
import { furnitureSize, restY } from '../public/js/home-decor.js?v=a4df433b';
import { setHallDemo } from '../public/js/hall-demo.js?v=5fdb6859';
import { setHallExtras } from '../public/js/hall-extras.js?v=7d83fe2c';
import { DEMO_DECOR, groupHallSocialFeature as F, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=6bb12b86';
import { enterHall, groupHallStreetFeature as S, resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=aaff7cff';
import { hallExtrasFeature as X } from '../public/js/features/hall-extras-feature.js?v=66d9b419';

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const JOB = '692';
const HALL = HALL_STREET_JOBS[JOB];
const W = 1500; // ten wall segments (HALL_ROOM_SEED)
const GROUND_Y = 620; // the Hall Room's walk line
const AVATAR_Z = 50;
const FURNITURE_Z = 12; // homes-feature's furniture holders start here

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

const saved = {};
before(() => {
  for (const k of ['document', 'fetch', 'Image', 'PIXI']) saved[k] = globalThis[k];
  globalThis.PIXI = testPixi;
  globalThis.Image = class { set src(_u) {} addEventListener() {} };
  globalThis.document = { baseURI: 'https://groddle.localhost/play/', createElement: () => chain, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: chain, body: chain };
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

/** A solo page on the hall demo's bank state at `tsid`: the hall features and stage 3's answer its questions. */
function demoEngine(tsid) {
  const feats = [hallGatedFeature(F), hallGatedFeature(S), hallGatedFeature(X)];
  const e = {
    mode: 'solo',
    streetTsid: tsid,
    PIXI: testPixi,
    entityLayer: new Display(),
    inv: {},
    pc: { currants: 0 },
    player: { x: 0, y: 0 },
    scenes: [],
    targets: [],
    toasts: [],
    setData() {},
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
    async enter(tsid, opts) { e.streetTsid = tsid; return true; },
    travel() { return true; },
  };
  return e;
}
const target = (e, classId) => e.targets.find((t) => t.classId === classId);

/** A sprite's box as drawn (bottom-centre anchor). */
const spanOf = (spr) => ({ l: spr.x - spr.width / 2, r: spr.x + spr.width / 2 });

describe('#1134 / #1168: the vault stands against the back wall (pure)', () => {
  it('its feet on the cabinet\'s floor line, in front of the wall\'s base (lane hallfixtures: it floated on the plat line)', () => {
    // The art's feet are its bottom row (measured: no blank rows under them), the cabinet's 4 px over its art's bottom.
    assert.equal(hallVaultY(GROUND_Y), hallCabinetFeetY(GROUND_Y));
    assert.equal(hallVaultY(GROUND_Y), GROUND_Y - 44);
    assert.ok(hallVaultY(GROUND_Y) < GROUND_Y, 'off the walk line');
    assert.ok(hallVaultY(GROUND_Y) > hallMachineDoorY(GROUND_Y) && hallVaultY(GROUND_Y) <= hallCabinetY(GROUND_Y), 'with the cabinet, on the floor in front of the wall\'s base');
    assert.equal(hallVaultY(700), 700 - 44, 'moves with the walk line');
  });

  it('between the left door and the cabinet, clear of both and of every door, whatever the end walls', () => {
    const half = HALL_VAULT.w / 2;
    const cabHalf = furnitureSize(HALL_CABINET.cls).w / 2;
    for (const decor of [null, { walls: ['creamy_stripes'] }]) {
      const x = hallVaultX(W, decor);
      const [lot] = hallRoomDoors(W, decor);
      assert.equal(hallDoorClearX(x, Math.ceil(half), W, 'near', decor), x, `x ${x} is off the doors`);
      assert.ok(x - half >= lot.x + lot.w / 2 + DOOR_KEEP_CLEAR, 'right of the left door');
      assert.ok(x + half <= hallCabinetX(W, decor) - cabHalf - DOOR_KEEP_CLEAR, 'left of the cabinet');
    }
    assert.equal(hallVaultX(1800), hallVaultX(W), 'the left end is the same in a wider room');
  });

  it('clear of the pieces by the wall: the starter kit, the hall demo\'s room and the old demo\'s', () => {
    const half = HALL_VAULT.w / 2;
    const x = hallVaultX(W);
    const back = (decor) => decor.placed.filter((p) => p.plat === 'bookshelf' || p.plat === 'chair');
    for (const decor of [hallRoomDecor(null), hallRoomDecor({ ...DEMO_DECOR })]) {
      for (const p of back(decor)) {
        const w = furnitureSize(p.classTsid).w / 2;
        assert.ok(p.x - w >= x + half || p.x + w <= x - half, `${p.classTsid} at ${p.x} stands clear of the vault at ${x}`);
      }
    }
  });
});

describe('#1134 / #1168: the vault in the Hall Room (the hall demo\'s bank)', () => {
  beforeEach(() => {
    resetHallSocial();
    resetGroupHallStreet();
    setHallDemo('?halldemo=bank');
    setHallExtras(true);
  });

  it('drawn by the wall behind the furniture and the avatars, clear of the cabinet and the room\'s pieces, opened from the walk line', async () => {
    const e = demoEngine(HALL.lot);
    assert.equal(enterHall(e, JOB), true);
    await wait();
    assert.equal(e.scenes.length, 1, `no room: ${e.toasts.join(' / ')}`);
    const t = target(e, 'group_hall_vault');
    assert.ok(t, 'the vault is in the room');
    const vault = t.sprite;
    assert.equal(vault.y, hallVaultY(GROUND_Y), `its foot at ${vault.y}: by the wall, not on the walk line (${GROUND_Y})`);
    const room = hallSocialState().room;
    assert.equal(vault.x, hallVaultX(W, { wall: room.wall }));
    assert.ok(vault.zIndex < FURNITURE_Z && vault.zIndex < AVATAR_Z, 'behind the furniture and the avatars');
    const cab = target(e, 'group_hall_cabinet').sprite;
    assert.equal(vault.zIndex, cab.zIndex, 'at the cabinet\'s depth');
    const v = spanOf(vault);
    const c = spanOf(cab);
    assert.ok(v.r <= c.l || v.l >= c.r, 'not over the cabinet');
    // The hall demo's own room, decorated before: nothing by the wall stands over it (a piece on the front plat stands before it).
    assert.ok(room.placed.length > 5, 'the hall demo\'s room, decorated before');
    for (const p of room.placed.filter((q) => q.plat === 'bookshelf' || q.plat === 'chair')) {
      const w = furnitureSize(p.classTsid).w / 2;
      assert.ok(p.x - w >= v.r || p.x + w <= v.l, `${p.classTsid} at ${p.x} by the wall stands clear of it`);
    }
    // In reach from the walk line in front of it (game.js interactDistance: feet to its box; Enter takes < 100).
    assert.ok(GROUND_Y - vault.y < 100, `${GROUND_Y - vault.y} px from your feet`);
    e.player.x = vault.x;
    const verbs = X.verbsFor(t, e);
    assert.equal(verbs[0].id, 'hx_vault_open');
    assert.equal(verbs[0].primary, true);
  });
});

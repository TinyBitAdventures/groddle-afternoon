/**
 * #1378 (Doon-Doon-Doon's Library):
 * 1. R12: Library Globe (`library_furniture_globe`) has `foot: -7` so its rear tripod legs
 *    (which end 6.3 px above art bottom) land cleanly on the floor on the `bookshelf` plat
 *    (`y = 562`, rear legs at `555.7 > 555`) instead of hovering on the back wall.
 * 2. R74: Hall & Library Decorate exposes Bring Forward / Send Back (`restackFurniture`),
 *    wired into Hall undo/redo history (`hall-arrange.js`), so players can reorder the
 *    Library armchair behind the Reading Table or restack Hall tables and benches.
 * 3. (Reversed by #1597, Austin 2026-12-19: the bay signs are painted on the back wall, behind the
 *    furniture and the avatars; tests/library-bay-signs-1597.test.js.)
 *
 * Run: node --test tests/hall-library-decor-1378.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';
import { LIBRARY_FURNITURE_DECOR } from '../public/js/group-hall-furniture.js?v=efc6c979';
import { LIBRARY_ROOM, libraryRoomDecor, libraryTsid } from '../public/js/group-hall-library.js?v=8a2009c9';
import { HALL_TEXT } from '../public/js/group-hall-social.js?v=f7e61033';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { hallGatedFeature, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { setHallDemo } from '../public/js/hall-demo.js?v=bd30e0a5';
import { INTERIOR, createHomeDecorState, furnitureSize, moveFurniture, platLineY, renderOrder, restY } from '../public/js/home-decor.js?v=61fa3d1f';
import { BAY_LABEL_Z, hallLibraryFeature as L } from '../public/js/features/hall-library-feature.js?v=10cebdb3';
import { groupHallSocialFeature as F, hallSocialApi, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=6323d7a5';
import { resetGroupHallStreet } from '../public/js/features/group-hall-street-feature.js?v=a4c69a28';

const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

describe('#1378 R12: Library Globe rests on the floor instead of hovering', () => {
  it('library_furniture_globe sets foot: -7 so rear tripod legs sit cleanly on the floor', () => {
    const def = LIBRARY_FURNITURE_DECOR.library_furniture_globe;
    assert.equal(def.art.foot, -7);
    const backY = restY('library_furniture_globe', 'bookshelf');
    assert.equal(backY, platLineY('bookshelf') + 7);
    assert.equal(backY, 562);
    // Rear tripod legs end 6.3 px above the art bottom: 562 - 6.3 = 555.7 >= 555 (floor seam).
    assert.ok(backY - 6.3 >= LIBRARY_ROOM.floorY, `rear legs on floor (${backY - 6.3} >= ${LIBRARY_ROOM.floorY})`);
    // Chair and front plats also stay within the floor band.
    assert.equal(restY('library_furniture_globe', 'chair'), 597);
    const frontY = restY('library_furniture_globe', 'front');
    assert.equal(frontY, 647);
    assert.ok(frontY <= INTERIOR.floorFront, `front plat inside floorFront (${frontY} <= ${INTERIOR.floorFront})`);
  });
});

describe('#1378 / #1597: Library bay signs are painted on the back wall, behind moved furniture and the avatars', () => {
  it('#1597 reverses #1378\'s BAY_LABEL_Z 92: in the room\'s backdrop, or with none just over the shelves, under home-furniture (12) and the avatars (50)', () => {
    assert.ok(BAY_LABEL_Z > 7 && BAY_LABEL_Z < 12, `BAY_LABEL_Z (${BAY_LABEL_Z}) between the shelves (7) and home-furniture (12)`);

    // Moving the starter Reading Table to chair plat deletes `sink`, and the table stands in front of the plinth.
    const room = createHomeDecorState(libraryRoomDecor(null));
    const table = room.placed.find((r) => r.classTsid === 'library_furniture_table');
    moveFurniture(room, table.id, { x: 750, plat: 'chair' });
    assert.equal(table.sink, undefined);
    const tableTop = table.y - furnitureSize(table.classTsid).h;
    assert.ok(tableTop < LIBRARY_ROOM.floorY, `moved table top (${tableTop}) overlaps plinth area (< ${LIBRARY_ROOM.floorY})`);

    const layer = new Display();
    const engine = { PIXI: fakePixi, entityLayer: layer, setData() {}, register: (t) => t, unregister() {}, query: () => null };
    L._reset();
    L.hallLibraryShown({ job: '692', group: 1, name: 'Doon-Doon-Doon', background: null }, engine);
    for (const B of LIBRARY_ROOM.bays) {
      const label = layer.children.find((c) => c.label === `hall-library-bay-${B.bay}-name`);
      assert.ok(label, `bay ${B.bay} label`);
      assert.equal(label.zIndex, BAY_LABEL_Z);
      assert.ok(label.zIndex < 12, `bay ${B.bay} label zIndex (${label.zIndex}) under the furniture (12)`);
    }
    L._reset();
  });
});

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

describe('#1378 R74: Send Back / Bring Forward in Hall & Library Decorate with undo/redo', () => {
  const saved = {};
  const made = [];

  before(() => {
    for (const k of ['document', 'fetch', 'Image', 'PIXI', 'window']) saved[k] = globalThis[k];
    globalThis.PIXI = testPixi;
    globalThis.Image = class { set src(_u) {} addEventListener() {} };
    globalThis.window = { addEventListener() {}, removeEventListener() {} };
    globalThis.document = {
      baseURI: 'https://groddle.localhost/play/',
      createElement: (tag) => {
        const node = new FakeEl(tag);
        made.push(node);
        return node;
      },
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      head: { append() {} },
      body: { append() {}, addEventListener() {}, removeEventListener() {} },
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
    resetHallSocial();
    resetGroupHallStreet();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  beforeEach(() => {
    made.length = 0;
    resetHallSocial();
    resetGroupHallStreet();
  });

  function makeEngine() {
    const gatedF = hallGatedFeature(F);
    const e = {
      mode: 'solo',
      streetTsid: HALL_STREET_JOBS[692].tsid,
      PIXI: testPixi,
      entityLayer: new Display(),
      inv: {},
      pc: { currants: 0 },
      player: { x: 750, y: 620 },
      targets: [],
      toasts: [],
      setData() {},
      toast(t) { e.toasts.push(t); },
      pushActivity() {},
      playSound() {},
      snapCamera() {},
      save() {},
      updateHud() {},
      homeContext: () => ({ inHome: false }),
      query(hook, ...args) {
        if (hook === 'groupHallLibrary') return 'built';
        if (hook === 'groupHallOwner') return args[0] === '692' ? { owned: true, group: { id: 1, name: 'Doon-Doon-Doon' } } : null;
        if (hook === 'groupHallLotSpot') return args[0] === '692' ? { x: 3250, y: 914 } : null;
        if (typeof gatedF[hook] === 'function') {
          const v = gatedF[hook](...args);
          if (v != null) return v;
        }
        return null;
      },
      enterScene(scene) {
        e.streetTsid = scene.tsid;
        e.entityLayer = new Display();
        e.targets = [];
        e.player.x = scene.spawn.x;
        e.player.y = scene.spawn.y;
      },
      register(t) { e.targets.push(t); return t; },
      unregister(t) { e.targets = e.targets.filter((x) => x !== t); },
      async enter() { return true; },
    };
    return e;
  }

  it('HALL_TEXT has In front / Behind labels (draw order, #1564) without em-dashes', () => {
    assert.equal(HALL_TEXT.bringForward, 'In front');
    assert.equal(HALL_TEXT.sendBack, 'Behind');
    assert.match(HALL_TEXT.bringForwardTip, /in front/);
    assert.match(HALL_TEXT.sendBackTip, /behind/);
    for (const v of [HALL_TEXT.bringForward, HALL_TEXT.sendBack, HALL_TEXT.bringForwardTip, HALL_TEXT.sendBackTip]) {
      assert.doesNotMatch(v, /—/);
    }
  });

  it('Library Decorate renders Forward and Back buttons and restacks the armchair behind the table with undo/redo', async () => {
    setHallDemo('?halldemo=built&halllib=built');
    const e = makeEngine();
    const api = hallSocialApi(e);
    assert.equal(await api.enterLibrary('692'), true);
    assert.equal(e.streetTsid, libraryTsid('692'));

    // Open Decorate window and confirm every piece row has Forward and Back controls.
    assert.equal(api.decorate(), true);
    const deco = made.filter((n) => n.attrs['data-hall-deco'] === '').at(-1);
    assert.ok(deco, 'Decorate window rendered');
    const all = deco.all();
    const st0 = hallSocialState().room;
    const table = st0.placed.find((p) => p.classTsid === 'library_furniture_table');
    const chair = st0.placed.find((p) => p.classTsid === 'library_furniture_armchair');
    assert.ok(table && chair, 'table and armchair placed');
    assert.equal(table.plat, 'front');
    assert.equal(chair.plat, 'front');

    const backBtn = all.find((n) => n.attrs['data-hall-back'] === String(chair.id));
    const fwdBtn = all.find((n) => n.attrs['data-hall-forward'] === String(chair.id));
    assert.ok(backBtn, 'Send Back button rendered for armchair');
    assert.ok(fwdBtn, 'Bring Forward button rendered for armchair');
    assert.equal(backBtn.attrs.title, HALL_TEXT.sendBackTip);
    assert.equal(fwdBtn.attrs.title, HALL_TEXT.bringForwardTip);

    // Initially chair was placed after table in LIBRARY_STARTER, so chair.z > table.z.
    const zOf = (id) => hallSocialState().room.placed.find((p) => p.id === id).z;
    const chairZ0 = zOf(chair.id);
    const tableZ0 = zOf(table.id);
    assert.ok(chairZ0 > tableZ0, `starter armchair z (${chairZ0}) starts above table z (${tableZ0})`);

    // Click Send Back on the armchair -> armchair moves behind table!
    backBtn.fire('click');
    await wait();
    assert.ok(zOf(chair.id) < zOf(table.id), `armchair z (${zOf(chair.id)}) now behind table z (${zOf(table.id)})`);
    const orderedAfterBack = renderOrder({ placed: hallSocialState().room.placed }).map((p) => p.id);
    assert.ok(orderedAfterBack.indexOf(chair.id) < orderedAfterBack.indexOf(table.id), 'renderOrder draws armchair behind table');

    // Hall undo restores the armchair's previous z.
    assert.equal(api.arrange('state').undo, 1, 'restack recorded in Hall undo history');
    assert.equal(await api.arrange('undo'), true);
    assert.equal(zOf(chair.id), chairZ0, 'undo restored armchair z');

    // Redo puts it back behind the table.
    assert.equal(await api.arrange('redo'), true);
    assert.ok(zOf(chair.id) < zOf(table.id), 'redo put armchair behind table again');

    // Bring Forward puts the armchair back in front of the table.
    assert.equal(await api.bringForward(chair.id), true);
    assert.ok(zOf(chair.id) > zOf(table.id), 'bringForward put armchair in front of table');
  });

  it('Hall Room Decorate also exposes Send Back / Bring Forward for Hall tables and benches', async () => {
    setHallDemo('?halldemo=built');
    const e = makeEngine();
    const api = hallSocialApi(e);
    assert.equal(await api.enterRoom('692', 'lot'), true);

    const bench = hallSocialState().room.placed.find((p) => p.classTsid === 'hall_furniture_bench');
    const table = hallSocialState().room.placed.find((p) => p.classTsid === 'hall_furniture_table');
    assert.ok(bench && table);
    const zOf = (id) => hallSocialState().room.placed.find((p) => p.id === id).z;

    assert.equal(await api.sendBack(bench.id), true);
    assert.ok(zOf(bench.id) < zOf(table.id), 'bench sent behind table');
    assert.equal(await api.bringForward(bench.id), true);
    assert.ok(zOf(bench.id) > zOf(table.id), 'bench brought forward');
    assert.equal(api.arrange('state').undo, 2);
  });
});

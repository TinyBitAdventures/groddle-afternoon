/**
 * Regression tests for #1425 (strung Glitchmas Tree item loss on pickup/stow/sale + Bog pod reachability)
 * and #1428 (Bog grand basement ladder floating porthole frame removal).
 *
 * Run: node --test tests/glitchmas-pickup-bog-porthole-1425-1428.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, beforeEach, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy(
  {
    ImageSource: FakeSource,
    Texture: FakeTexture,
    Sprite: FakeTexSprite,
    Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
const pixiBefore = globalThis.PIXI;
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};

const { KEEPSAKE_ART, KEEPSAKE_CLASS, KEEPSAKE_ITEM, STRING_CLASS, STRING_ITEM, keepsakeStrung } = await import('../public/js/glitchmas-keepsake.js?v=d540a171');
const { INTERIOR, createHomeDecorState, pickUpFurniture, placeFurniture } = await import('../public/js/home-decor.js?v=4a327967');
const { buybackRoom, restoreBuybackRoom } = await import('../public/js/home-buyback.js?v=262f5b13');
const { countItem, ensureItem } = await import('../public/js/inventory.js?v=f2b875a0');
const { behindFloor } = await import('../public/js/reach.js?v=1cb48301');
const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=1f5b2a60');
const {
  BOG_STYLE_META,
  bogApartmentFloorLines,
  bogApartmentHoleForeground,
  bogStyleSpec,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=c731bf4d');
const { setBogApartment } = await import('../public/js/apartment.js?v=fc07f816');
const { homesFeature, apartmentGiveBack, treehouseGiveBack } = await import('../public/js/features/homes-feature.js?v=8339dc9d');
const { glitchmasKeepsakeFeature, packStringPlan } = await import('../public/js/features/glitchmas-keepsake-feature.js?v=e052df16');
const { trophyInfoFeature } = await import('../public/js/features/trophy-info-feature.js?v=eba7d4e3');
const { potionsFeature } = await import('../public/js/features/potions-feature.js?v=cc47ffab');
const mb = await import('../public/js/features/moving-box-feature.js?v=bd08a1af');
const { createDroppedItemState } = await import('../public/js/world-items.js?v=db0b7e34');

const ROOT = join(import.meta.dirname, '..');

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  globalThis.PIXI = pixiBefore;
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function makeEngine({ packRoom = Infinity, streetTsid = 'RH_HOME_INT', playerX = 400, playerY = 620 } = {}) {
  const registered = [];
  const toasts = [];
  const activities = [];
  let packRefreshes = 0;
  let hudUpdates = 0;
  let saves = 0;
  const base = {
    PIXI: testPixi,
    streetTsid,
    entityLayer: new Display(),
    fxLayer: new Display(),
    inv: {},
    pc: { level: 60, imagination: 1_000_000, currants: 50000 },
    learnedSkills: [],
    player: { x: playerX, y: playerY },
    droppedItems: createDroppedItemState(),
    droppedItemsChanged() {},
    param: () => null,
    save() { saves += 1; },
    setData() {},
    toast(msg) { toasts.push(msg); },
    pushActivity(msg) { activities.push(msg); },
    playSound() {},
    refreshPack() { packRefreshes += 1; },
    updateHud() { hudUpdates += 1; },
    refreshHomeScene() {},
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'meadow' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister(t) {
      const idx = registered.indexOf(t);
      if (idx >= 0) registered.splice(idx, 1);
    },
    spawnGarden(opts) { return { sprite: new Display(), state: { garden: opts.garden || {} } }; },
    streetSlot: () => ({}),
    query(hook, ...args) {
      if (hook === 'packRoom') return packRoom;
      if (hook === 'movingBoxPack') return mb.movingBoxFeature.movingBoxPack(args[0], engine);
      return null;
    },
    registered,
    toasts,
    activities,
    get packRefreshes() { return packRefreshes; },
    get hudUpdates() { return hudUpdates; },
    get saves() { return saves; },
  };
  const engine = new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
  return engine;
}

describe('#1425 (1A): Strung Glitchmas Tree preserves string_of_lights on pickup, stow, sale, and buyback', () => {
  beforeEach(() => {
    mb._resetMovingBox();
    ensureItem(KEEPSAKE_CLASS, { ...KEEPSAKE_ITEM, tags: [...KEEPSAKE_ITEM.tags] });
    ensureItem(STRING_CLASS, { ...STRING_ITEM, tags: [...STRING_ITEM.tags] });
  });

  it('pickUpFurniture stays pure and reports strings count (1 when strung, 0 when unstrung or other furniture)', () => {
    const state = createHomeDecorState({ starterKit: true });
    state.storage[KEEPSAKE_CLASS] = 2;
    const p1 = placeFurniture(state, {}, KEEPSAKE_CLASS, { x: 300 }, { from: 'storage' });
    const p2 = placeFurniture(state, {}, KEEPSAKE_CLASS, { x: 600 }, { from: 'storage' });
    assert.equal(p1.ok && p2.ok, true);
    p1.item.strung = true;

    const r1 = pickUpFurniture(state, p1.item.id);
    assert.equal(r1.ok, true);
    assert.equal(r1.strings, 1);
    assert.equal(r1.pieces[0].strung, true);
    assert.equal(state.storage[KEEPSAKE_CLASS], 1);

    const r2 = pickUpFurniture(state, p2.item.id);
    assert.equal(r2.ok, true);
    assert.equal(r2.strings, 0);
    assert.equal(r2.pieces[0].strung, undefined);
    assert.equal(state.storage[KEEPSAKE_CLASS], 2);
  });

  it('homes-feature pickup refunds string_of_lights to engine.inv, refuses when pack is full, and Undo/Redo cannot duplicate lights', () => {
    // 1. Pack full -> refused cleanly without touching tree or inventory.
    const fullEng = makeEngine({ packRoom: 0 });
    homesFeature.restore({
      decor: {
        starterKit: true,
        placed: [{ id: 10, classTsid: KEEPSAKE_CLASS, slot: 'floor', x: 400, y: INTERIOR.floorY, facingRight: true, z: 1, on: null, lit: true, strung: true }],
        nextId: 11,
        storage: {},
      },
    }, fullEng);
    const fullScene = homesFeature.homeScene('interior', fullEng);
    fullScene.spawnTargets();
    fullScene.enter();
    homesFeature._setMode(fullEng, 'decorate');
    homesFeature.homeArrange('select', 'furniture', 10, fullEng);
    const blocked = homesFeature._runFurnitureAction(fullEng, 'pickup');
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, 'pack');
    assert.match(blocked.msg, /pack is full/i);
    assert.doesNotMatch(blocked.msg, /[—–]/);
    assert.equal(homesFeature._state().decor.placed.length, 1, 'tree stays placed when pack is full');
    assert.equal(homesFeature._state().decor.placed[0].strung, true, 'strung stays intact');
    assert.equal(countItem(fullEng.inv, STRING_CLASS), 0, 'no string refunded on refusal');
    assert.equal(fullEng.toasts.at(-1), blocked.msg);

    // 2. Pack has room -> flip (creates an Undo entry), pick up (refunds 1 string_of_lights), then Undo & Redo -> NO dupe.
    const eng = makeEngine({ packRoom: 5 });
    homesFeature.restore({
      decor: {
        starterKit: true,
        placed: [{ id: 10, classTsid: KEEPSAKE_CLASS, slot: 'floor', x: 400, y: INTERIOR.floorY, facingRight: true, z: 1, on: null, lit: true, strung: true }],
        nextId: 11,
        storage: {},
      },
    }, eng);
    const built = homesFeature.homeScene('interior', eng);
    built.spawnTargets();
    built.enter();
    homesFeature._setMode(eng, 'decorate');
    homesFeature.homeArrange('select', 'furniture', 10, eng);
    // Flip to record an arrange undo entry for id 10.
    const flipped = homesFeature._runFurnitureAction(eng, 'flip');
    assert.equal(flipped.ok, true);
    assert.ok(homesFeature.homeArrange('state', eng).undo >= 1, 'undo entry recorded for flip');

    const picked = homesFeature._runFurnitureAction(eng, 'pickup');
    assert.equal(picked.ok, true);
    assert.equal(picked.strings, 1);
    assert.equal(countItem(eng.inv, STRING_CLASS), 1, 'String of Lights refunded to pack');
    assert.equal(homesFeature._state().decor.placed.length, 0, 'tree removed from room');
    assert.equal(homesFeature._state().decor.storage[KEEPSAKE_CLASS], 1, 'tree moved to furniture storage');
    assert.ok(eng.packRefreshes >= 1, 'pack refreshed');
    assert.ok(eng.hudUpdates >= 1, 'HUD updated');
    assert.ok(eng.activities.some((a) => /String of Lights/i.test(a)), 'activity log mentions returned String of Lights');
    for (const msg of [...eng.activities, ...eng.toasts]) assert.doesNotMatch(msg, /[—–]/, `dash in copy: ${msg}`);

    // Attempt Undo & Redo in active Decorate mode: neither can restore the picked-up tree or duplicate string_of_lights.
    const undone = homesFeature.homeArrange('undo', eng);
    assert.equal(undone.ok, false, 'undo refuses because the picked-up tree is gone');
    assert.equal(undone.reason, 'gone', 'undo specifically hits applyArrange gone check (not mode)');
    assert.equal(homesFeature._state().decor.placed.length, 0, 'tree NOT resurrected by undo');
    assert.equal(countItem(eng.inv, STRING_CLASS), 1, 'still exactly 1 String of Lights after undo');

    const redone = homesFeature.homeArrange('redo', eng);
    assert.equal(redone.ok, false, 'redo has nothing to restore');
    assert.equal(redone.reason, 'empty');
    assert.equal(homesFeature._state().decor.placed.length, 0);
    assert.equal(countItem(eng.inv, STRING_CLASS), 1, 'still exactly 1 String of Lights after redo');
    homesFeature._setMode(eng, null);
  });

  it('apartmentGiveBack and treehouseGiveBack move string_of_lights into Moving Box, and home-buyback never restores strung', () => {
    const eng = makeEngine();
    homesFeature.restore({
      decor: { storage: {} },
      apartment: {
        placed: [{ id: 1, classTsid: KEEPSAKE_CLASS, slot: 'floor', x: 500, y: INTERIOR.floorY, facingRight: true, z: 2, on: null, lit: true, strung: true }],
        nextId: 2,
      },
      treehouse: {
        placed: [{ id: 1, classTsid: KEEPSAKE_CLASS, slot: 'floor', x: 500, y: INTERIOR.floorY, facingRight: true, z: 2, on: null, lit: true, strung: true }],
        nextId: 2,
      },
    }, eng);

    const aptRes = apartmentGiveBack(eng, {
      where: '101 Froughtful Villa',
      keep: { street: FROUGHTFUL_VILLA_TSID, lot: 101, settings: {} },
    });
    assert.equal(aptRes.ok, true, 'apartmentGiveBack passes #873 census guard');
    assert.equal(homesFeature._state().houseDecor.storage[KEEPSAKE_CLASS], 1, 'apartment tree moved to storage');
    const aptBoxItems = mb._movingBoxState().boxes.flatMap((b) => b.items);
    assert.deepEqual(aptBoxItems.map((s) => [s.classTsid, s.count]), [[STRING_CLASS, 1]], 'apartment String of Lights packed in Moving Box');

    // Buyback snapshot must NOT keep strung.
    // #2071: the snapshot is kept by the apartment's address, not one for every apartment.
    const snap = homesFeature._state().buyback[`apartment:${FROUGHTFUL_VILLA_TSID.slice(1)}:101`];
    assert.ok(snap?.room?.pieces?.length === 1);
    assert.equal(snap.room.pieces[0].lit, true, 'lit state kept');
    assert.equal(snap.room.pieces[0].strung, undefined, 'strung NOT kept in buyback snapshot');

    // Even if a legacy snapshot had strung: true, restoreBuybackRoom must NOT restore strung!
    const room = createHomeDecorState({ starterKit: false });
    room.storage[KEEPSAKE_CLASS] = 1;
    const legacyKept = buybackRoom({
      placed: [{ id: 1, classTsid: KEEPSAKE_CLASS, x: 500, y: INTERIOR.floorY, facingRight: true, z: 2, on: null, lit: true, strung: true }],
    });
    assert.equal(legacyKept.pieces[0].strung, undefined, 'buybackRoom drops strung');
    legacyKept.pieces[0].strung = true; // simulate pre-fix saved snapshot
    const restored = restoreBuybackRoom(room, legacyKept);
    assert.deepEqual(restored.placed, [KEEPSAKE_CLASS]);
    assert.equal(room.placed[0].lit, true);
    assert.equal(room.placed[0].strung, undefined, 'restoreBuybackRoom refuses to duplicate strung');

    // Treehouse give-back also packs String of Lights cleanly.
    mb._resetMovingBox();
    const treeRes = treehouseGiveBack(eng, { keep: { street: 'GTREE1', lot: 1001, settings: {} } });
    assert.equal(treeRes.ok, true, 'treehouseGiveBack passes #873 census guard');
    const treeBoxItems = mb._movingBoxState().boxes.flatMap((b) => b.items);
    assert.deepEqual(treeBoxItems.map((s) => [s.classTsid, s.count]), [[STRING_CLASS, 1]], 'treehouse String of Lights packed in Moving Box');
  });

  it('group-hall-social-feature guards Put away on a strung Glitchmas Tree in Group Halls (TEXT_HALLS_OWN)', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/group-hall-social-feature.js'), 'utf8');
    assert.match(src, /function hallPickUpFurniture\(s, id\)/);
    assert.match(src, /r\.classTsid === 'glitchmas_tree' && r\.strung === true/);
    assert.match(src, /if \(pickBtn && strungLock\) markOff\(pickBtn, HALL_STRUNG_PICKUP_MSG\);/);
    const msgMatch = src.match(/const HALL_STRUNG_PICKUP_MSG = '([^']+)';/);
    assert.ok(msgMatch, 'HALL_STRUNG_PICKUP_MSG defined');
    assert.doesNotMatch(msgMatch[1], /[—–]/, 'no em-dash or en-dash in hall strung pickup lock message');
  });
});

describe('#1425 (1B): Bog upper-left pod Glitchmas Tree, Trophy, and Rug world Y offsets + 2D packStringPlan', () => {
  it('registers Glitchmas Tree hit box at world y = 294 (not 610) in grand Bog upper-left pod so behindFloor is false', () => {
    const spec = bogStyleSpec('grand');
    assert.equal(spec.y0, -316);
    const eng = makeEngine({ streetTsid: 'RH_HOME_APT', playerX: 420, playerY: 294 });
    // Place a Glitchmas Tree on the grand upper-left pod floor (world x = 455 -> room x = -15; world y = 294 -> room y = 610).
    const row = { id: 42, classTsid: KEEPSAKE_CLASS, slot: 'floor', x: -15, y: 610, facingRight: true, z: 1, on: null };
    const layer = new Display();
    layer.x = spec.x0;
    layer.y = spec.y0;
    const view = new Display();
    view.x = row.x;
    view.y = row.y;
    layer.addChild(view);

    const realState = homesFeature._state;
    try {
      homesFeature._state = () => ({
        scene: { room: 'interior', construction: false, furnitureViews: new Map([[row.id, view]]), background: { houseX: spec.x0, houseY: spec.y0 } },
        decor: { placed: [row] },
        mode: null,
      });
      glitchmasKeepsakeFeature.onStreetClear(eng);
      glitchmasKeepsakeFeature.onStreetEnter({ tsid: 'RH_HOME_APT' }, eng);
      glitchmasKeepsakeFeature.onTick(16, 1000, eng);

      const target = eng.registered.find((t) => t.classId === 'glitchmas_keepsake');
      assert.ok(target, 'keepsake interactable registered');
      assert.equal(target.sprite.x, 455, 'world x = 470 + (-15) = 455');
      assert.equal(target.sprite.y, 294, 'world y = -316 + 610 = 294 (NOT 610!)');

      const floors = bogApartmentFloorLines('grand');
      const playerBody = { x: 420, y: 294 - 50 };
      const hw = (KEEPSAKE_ART.w * 0.8) / 2;
      const goodBox = { left: target.sprite.x - hw, right: target.sprite.x + hw, top: target.sprite.y - KEEPSAKE_ART.h, bottom: target.sprite.y };
      assert.equal(behindFloor(floors, playerBody, goodBox, null, { feetY: 294 }), false, 'tree at world y=294 is reachable from upper-left pod floor');

      const buggyBox = { left: 455 - hw, right: 455 + hw, top: 610 - KEEPSAKE_ART.h, bottom: 610 };
      assert.equal(behindFloor(floors, playerBody, buggyBox, null, { feetY: 294 }), true, 'sanity check: old buggy y=610 was blocked behind the upper-left floor');
    } finally {
      glitchmasKeepsakeFeature.onStreetClear(eng);
      homesFeature._state = realState;
    }
  });

  it('packStringPlan uses 2D distance so stacked Bog pods choose the tree on the player floor', () => {
    const spec = bogStyleSpec('grand');
    const upperTree = { id: 1, classTsid: KEEPSAKE_CLASS, slot: 'floor', x: -15, y: 610 }; // world (455, 294)
    const lowerTree = { id: 2, classTsid: KEEPSAKE_CLASS, slot: 'floor', x: -15, y: 904 }; // world (455, 588)
    const layer = new Display();
    layer.x = spec.x0;
    layer.y = spec.y0;
    const vUpper = new Display();
    vUpper.x = upperTree.x;
    vUpper.y = upperTree.y;
    const vLower = new Display();
    vLower.x = lowerTree.x;
    vLower.y = lowerTree.y;
    layer.addChild(vUpper);
    layer.addChild(vLower);

    const eng = makeEngine({ streetTsid: 'RH_HOME_APT', playerX: 460, playerY: 294 });
    const realState = homesFeature._state;
    try {
      homesFeature._state = () => ({
        scene: { room: 'interior', construction: false, furnitureViews: new Map([[1, vUpper], [2, vLower]]) },
        decor: { placed: [upperTree, lowerTree] },
        mode: null,
      });
      assert.equal(packStringPlan(eng).tree.row.id, 1, 'standing in upper-left pod picks upper-left tree');
      eng.player.y = 588;
      assert.equal(packStringPlan(eng).tree.row.id, 2, 'standing in lower-left pod picks lower-left tree');
    } finally {
      homesFeature._state = realState;
    }
  });

  it('bonus same-root-cause fixes: trophy-info-feature and potions-feature Rug targets include houseY / furnitureLayer.y', () => {
    const spec = bogStyleSpec('grand');
    const eng = makeEngine({ streetTsid: 'RH_HOME_APT', playerX: 420, playerY: 294 });
    const trophyRow = { id: 51, classTsid: 'trophy_gem', slot: 'floor', x: -15, y: 610 };
    const rugRow = { id: 52, classTsid: 'furniture_rug', slot: 'rug', x: -15, y: 610 };
    const layer = new Display();
    layer.x = spec.x0;
    layer.y = spec.y0;
    const rugView = new Display();
    rugView.x = rugRow.x;
    rugView.y = rugRow.y;
    layer.addChild(rugView);

    const realState = homesFeature._state;
    try {
      homesFeature._state = () => ({
        scene: {
          room: 'interior',
          construction: false,
          background: { houseX: spec.x0, houseY: spec.y0 },
          furnitureLayer: layer,
          furnitureViews: new Map([[rugRow.id, rugView]]),
        },
        decor: { placed: [trophyRow, rugRow] },
        mode: null,
      });

      trophyInfoFeature.onStreetClear(eng);
      trophyInfoFeature.onTick(16, 1000, eng);
      const trophyTarget = eng.registered.find((t) => t.classId === 'home_trophy');
      assert.ok(trophyTarget, 'trophy target registered');
      assert.equal(trophyTarget.sprite.x, 455);
      assert.equal(trophyTarget.sprite.y, 294, 'trophy world y includes houseY (-316)');

      potionsFeature.onStreetClear?.(eng);
      potionsFeature.onTick(16, 1000, eng);
      const rugTarget = eng.registered.find((t) => t.classId === 'furniture_rug');
      assert.ok(rugTarget, 'rug target registered');
      assert.equal(rugTarget.sprite.x, 455);
      assert.equal(rugTarget.sprite.y, 294, 'rug world y includes furnitureLayer.y (-316)');
    } finally {
      trophyInfoFeature.onStreetClear(eng);
      potionsFeature.onStreetClear?.(eng);
      homesFeature._state = realState;
    }
  });
});

describe('#1428: Bog grand basement ladder has no floating porthole frame', () => {
  it('sets grand.porthole to null, mounts no bog-porthole-frame child, and updates grand meta desc without dashes', () => {
    assert.equal(bogStyleSpec('grand').porthole, null);
    assert.doesNotMatch(BOG_STYLE_META.grand.desc, /porthole/i);
    assert.doesNotMatch(BOG_STYLE_META.grand.desc, /[—–]/);

    const eng = makeEngine();
    const fg = bogApartmentHoleForeground(
      eng,
      {
        textureFromUrl: () => FakeTexture.EMPTY,
        decoUrl: (s) => `/assets/decos/groddle/${s}.webp`,
        isLoaded: () => true,
        onLoaded: () => {},
      },
      'grand',
    );
    assert.equal(fg.children.find((c) => c.label === 'bog-porthole-frame'), undefined, 'no bog-porthole-frame child on grand');
  });
});

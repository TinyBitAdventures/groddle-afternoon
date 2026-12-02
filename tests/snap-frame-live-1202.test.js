/**
 * #897 online review (2026-12-02, integ090): three faults of the Snap Frame in play.
 *
 * 1. A framed Snap made private by its owner, or hidden by a moderator, stayed on every frame showing
 *    it (37 s and more, the owner's own frame too) until the player left and came back. Now, online,
 *    the frames on show ask the site again every FRAMED_RECHECK_MS while the page is in view and are
 *    drawn again where the answer changed; the owner's change also reaches the visitors at once
 *    (snaps-feature -> query snapChanged -> home_refresh "home", which every visitor's frames answer).
 * 2. Coming back within 30 s still showed the old state: each frame's site answer was kept 30 s and
 *    only onStreetEnter forgot them, which a visited house (a feature scene, engine.enterScene) never
 *    gets and which runs after a home's frames have asked. Now onStreetClear forgets them, before the
 *    next place is built.
 * 3. On your own house online, a click on a Snap Frame's picture where a Shelf's sale hit box overlapped
 *    it opened the Shelf's menu (Set sale price, Upgrade): the sale box (home-street-mp-feature
 *    drawSales) was a bare hit area drawn in front of every piece, and the pick (js/pick.js) gave the
 *    smaller rectangle the click. Now the sale box names the piece's art (saleHitBox rimArt), so the
 *    pick tests pixels front to back as Glitch did (LocationRenderer.as getMostLikelyItemstackFromList
 *    1863-1953): the frame drawn over the shelf takes the click on its picture.
 *
 * Run: node --test tests/snap-frame-live-1202.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readImage } from '../tools/builder/art-image.mjs';
import {
  FRAMED_KEEP_MS,
  FRAMED_RECHECK_MS,
  SNAP_FRAME_CLASS,
  framedHolderKey,
  framedRecheckDue,
  framedShownKey,
  framedSnapPicture,
  refreshFramedHolder,
  setFramedSnapSource,
  snapFramedIn,
} from '../public/js/snap-frame.js?v=3afa9ae2';
import { homesFeature } from '../public/js/features/homes-feature.js?v=055c2a64';
import { snapFrameFeature } from '../public/js/features/snap-frame-feature.js?v=16832a92';
import { furnitureDef, furnitureSize, pieceArt, pieceScale, renderOrder } from '../public/js/home-decor.js?v=4a6a1c3a';
import { saleHitBox } from '../public/js/home-street-mp.js?v=f0984736';
import { pickTarget } from '../public/js/pick.js?v=a43f94f8';

const OWNER = 77;
const pic = (id) => ({ id, picture: `/players/${OWNER}/snaps/${id}/small`, caption: 'Our garden' });
const tick = () => new Promise((r) => setTimeout(r, 0));

/** A visited house's frame as neighbours-mp-feature hands it over, with the picture holder homes-feature draws. */
function visitPiece(uid, snap) {
  const holder = { snapOwner: OWNER, snapAskId: snap, snapShown: pic(snap), snapId: snap, snapPainted: true };
  return { item: { id: uid, classTsid: SNAP_FRAME_CLASS, x: 500, y: 300, snap, frameOwner: OWNER }, box: { x: 500, y: 300, parent: { x: 100 }, snapPicture: holder } };
}

function fakeEngine(extra = {}) {
  return {
    mode: 'multiplayer',
    streetTsid: `MPH_${OWNER}_IN`,
    homeContext: () => ({ inHome: false }),
    toast: () => {},
    setData: () => {},
    register: (t) => t,
    unregister: () => {},
    query: () => null,
    ...extra,
  };
}

/** The site: `answers` is a function (owner, id) -> answer; every ask is recorded. */
function site(answers) {
  const asked = [];
  setFramedSnapSource(async (owner, id) => {
    asked.push([owner, id]);
    return answers(owner, id);
  });
  return asked;
}

let painted;
let origPaint;
beforeEach(() => {
  painted = [];
  origPaint = homesFeature.paintFramedSnap;
  // The test's painter: what homes-feature paintFramedSnap leaves on the holder.
  homesFeature.paintFramedSnap = (engine, holder, answer) => {
    painted.push(answer ? framedShownKey(answer) : '');
    holder.snapHidden = answer?.hidden === true;
    holder.snapShown = answer?.picture ? answer : null;
  };
});
afterEach(() => {
  homesFeature.paintFramedSnap = origPaint;
  setFramedSnapSource(null);
  snapFrameFeature.onStreetClear(fakeEngine());
  snapFrameFeature.snapFrameVisit(null, fakeEngine({ mode: 'solo' }));
});

describe('2: entering a place forgets what the site said about its frames', () => {
  it('a house you visit (a scene: onStreetClear, no onStreetEnter) asks again on the way back in', async () => {
    const e = fakeEngine();
    snapFrameFeature.init(e);
    let open = true;
    const asked = site(() => (open ? pic(9) : null));
    // In the house: the frame asks once and the answer is kept.
    assert.deepEqual(await framedSnapPicture(OWNER, 9, 1000), pic(9));
    // The owner makes it private; I leave (the next scene clears the world) and come back 10 s later.
    open = false;
    snapFrameFeature.onStreetClear(e);
    assert.equal(await framedSnapPicture(OWNER, 9, 11_000), null, 'the frame is empty on the way back in');
    assert.equal(asked.length, 2, 'asked the site again, inside FRAMED_KEEP_MS');
    assert.ok(11_000 - 1000 < FRAMED_KEEP_MS);
  });
});

describe('1: the frames on show ask again while you stay', () => {
  it('the re-check is due every FRAMED_RECHECK_MS (15-20 s), only while the page is in view', () => {
    assert.ok(FRAMED_RECHECK_MS >= 15_000 && FRAMED_RECHECK_MS <= 20_000);
    assert.equal(framedRecheckDue(1000, 1000 + FRAMED_RECHECK_MS - 1), false);
    assert.equal(framedRecheckDue(1000, 1000 + FRAMED_RECHECK_MS), true);
    assert.equal(framedRecheckDue(1000, 1000 + FRAMED_RECHECK_MS, false), false, 'never while the page is hidden');
  });

  it('a visitor standing in the house sees a Snap made private, then hidden, leave the frame within the re-check', async () => {
    const e = fakeEngine();
    snapFrameFeature.init(e);
    let answer = pic(9);
    const asked = site(() => answer);
    const piece = visitPiece(3, 9);
    snapFrameFeature.snapFrameVisit({ owner: OWNER, name: 'Zz Owner', room: 'interior', floor: 0, spots: { pieces: [piece], roomX: 100 } }, e);
    const t0 = 5_000_000;
    snapFrameFeature.onTick(16, t0, e); // the clock starts
    answer = null; // made private
    snapFrameFeature.onTick(16, t0 + FRAMED_RECHECK_MS - 1, e);
    await tick();
    assert.equal(asked.length, 0, 'not yet');
    snapFrameFeature.onTick(16, t0 + FRAMED_RECHECK_MS, e);
    await tick();
    await tick();
    assert.deepEqual(asked, [[OWNER, 9]], 'asked the site, not the kept answer');
    assert.deepEqual(painted, [''], 'drawn again empty');
    assert.equal(framedHolderKey(piece.box.snapPicture), '');
    // Nothing changed: no repaint.
    snapFrameFeature.onTick(16, t0 + 2 * FRAMED_RECHECK_MS, e);
    await tick();
    await tick();
    assert.equal(asked.length, 2);
    assert.equal(painted.length, 1);
    // Public again: back in the frame at the next re-check.
    answer = pic(9);
    snapFrameFeature.onTick(16, t0 + 3 * FRAMED_RECHECK_MS, e);
    await tick();
    await tick();
    assert.deepEqual(painted, ['', `9:${pic(9).picture}`]);
  });

  it('the owner\'s own frame shows "hidden by moderators" after the re-check', async () => {
    let answer = pic(9);
    const asked = site(() => answer);
    const holder = { snapOwner: 0, snapAskId: 9 };
    await refreshFramedHolder(holder, (h, a) => homesFeature.paintFramedSnap(null, h, a));
    assert.deepEqual(painted, [`9:${pic(9).picture}`], 'the first answer always paints');
    answer = { id: 0, picture: '', caption: '', hidden: true };
    await refreshFramedHolder(holder, (h, a) => homesFeature.paintFramedSnap(null, h, a), { fresh: true });
    assert.deepEqual(painted.at(-1), 'hidden');
    assert.equal(asked.length, 2);
  });

  it('the latest ask wins: an older answer arriving late is dropped', async () => {
    const waits = [];
    setFramedSnapSource((owner, id) => new Promise((r) => waits.push(r)));
    const holder = { snapOwner: OWNER, snapAskId: 9 };
    const paint = (h, a) => homesFeature.paintFramedSnap(null, h, a);
    const first = refreshFramedHolder(holder, paint, { fresh: true });
    const second = refreshFramedHolder(holder, paint, { fresh: true });
    await tick();
    waits[1](null);
    assert.equal(await second, true);
    waits[0](pic(9));
    assert.equal(await first, false, 'the older answer is dropped');
    assert.deepEqual(painted, ['']);
  });

  it('solo: no re-check (no site)', async () => {
    const e = fakeEngine({ mode: 'solo' });
    snapFrameFeature.init(e);
    const asked = site(() => null);
    snapFrameFeature.onTick(16, 1, e);
    snapFrameFeature.onTick(16, 1 + 10 * FRAMED_RECHECK_MS, e);
    await tick();
    assert.equal(asked.length, 0);
  });
});

describe('1: the owner\'s change reaches the visitors at once (an existing home message)', () => {
  function fakeClient() {
    const on = new Map();
    const sent = [];
    return {
      state: 'online',
      sent,
      on: (kind, fn) => on.set(kind, fn),
      send: (kind, payload) => {
        sent.push([kind, payload]);
        return true;
      },
      emit: (kind, msg) => on.get(kind)?.(msg),
    };
  }

  it('home_refresh "home" from the owner: a visitor\'s frames ask the site at once', async () => {
    const client = fakeClient();
    const e = fakeEngine({ query: (name) => (name === 'realtimeClient' ? client : null) });
    snapFrameFeature.init(e);
    const asked = site(() => null);
    snapFrameFeature.snapFrameVisit({ owner: OWNER, name: 'Zz Owner', room: 'interior', floor: 0, spots: { pieces: [visitPiece(3, 9)], roomX: 100 } }, e);
    snapFrameFeature.onTick(16, 1000, e);
    client.emit('msg:home_refresh', { t: 'home_refresh', owner: OWNER + 1, what: 'home' });
    await tick();
    assert.equal(asked.length, 0, 'another home: nothing');
    client.emit('msg:home_refresh', { t: 'home_refresh', owner: OWNER, what: 'poles' });
    await tick();
    assert.equal(asked.length, 0, 'not the house');
    client.emit('msg:home_refresh', { t: 'home_refresh', owner: OWNER, what: 'home' });
    await tick();
    await tick();
    assert.deepEqual(asked, [[OWNER, 9]]);
    assert.deepEqual(painted, ['']);
  });

  it('making a framed Snap private tells everyone at your home; a Snap in no frame tells nobody', () => {
    const client = fakeClient();
    const e = fakeEngine({ query: (name) => (name === 'realtimeClient' ? client : null) });
    snapFrameFeature.init(e);
    site(() => null);
    const house = homesFeature._state().houseDecor;
    const row = { id: 9001, classTsid: SNAP_FRAME_CLASS, slot: 'wall', x: 400, y: 300, z: 99, snap: 9 };
    house.placed.push(row);
    try {
      assert.equal(snapFramedIn([house], 9), true);
      snapFrameFeature.snapChanged({ id: 12, what: 'private' }, e);
      assert.deepEqual(client.sent, [], 'not framed');
      snapFrameFeature.snapChanged({ id: 9, what: 'private' }, e);
      assert.deepEqual(client.sent, [['home_refresh', { what: 'home' }]]);
    } finally {
      house.placed.splice(house.placed.indexOf(row), 1);
    }
  });
});

/* ------------------------------------------------------------------ */
/* 3: the click on a frame's picture over a shelf                       */
/* ------------------------------------------------------------------ */

let magick = true;
try {
  execFileSync('magick', ['-version'], { stdio: 'ignore' });
} catch {
  magick = false;
}

class Node {
  constructor() {
    Object.assign(this, { x: 0, y: 0, scale: { x: 1, y: 1 }, children: [], parent: null, zIndex: 0, visible: true, alpha: 1, sortableChildren: false });
  }
  addChild(c) {
    c.parent = this;
    this.children.push(c);
    return c;
  }
  toGlobal(p) {
    let { x, y } = p;
    for (let n = this; n; n = n.parent) {
      x = x * n.scale.x + n.x;
      y = y * n.scale.y + n.y;
    }
    return { x, y };
  }
  toLocal(g) {
    const chain = [];
    for (let n = this; n; n = n.parent) chain.unshift(n);
    let { x, y } = g;
    for (const n of chain) {
      x = (x - n.x) / n.scale.x;
      y = (y - n.y) / n.scale.y;
    }
    return { x, y };
  }
}
class Container extends Node {}
class Graphics extends Node {
  rect() {
    return this;
  }
  fill() {
    return this;
  }
}
class Sprite extends Node {
  constructor(texture) {
    super();
    this.texture = texture;
    this.anchor = { x: 0, y: 0 };
  }
  get width() {
    return Math.abs(this.texture.orig.width * this.scale.x);
  }
  get height() {
    return Math.abs(this.texture.orig.height * this.scale.y);
  }
}
const PIXI = { Container, Sprite, Graphics, Texture: { EMPTY: {} } };

function texture(path, w, h) {
  const img = readImage(new URL(`../public/${path}`, import.meta.url).pathname);
  return { frame: { x: 0, y: 0, width: w, height: h }, orig: { width: w, height: h }, trim: null, source: { width: w, resource: { width: img.w }, img } };
}
function pixelsOf(tex) {
  const { img } = tex.source;
  const k = img.w / tex.source.width;
  const w = Math.round(tex.frame.width * k);
  const h = Math.round(tex.frame.height * k);
  const rgba = new Uint8Array(w * h * 4);
  for (let y = 0; y < h && y < img.h; y++) {
    for (let x = 0; x < w && x < img.w; x++) rgba.set(img.px.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 4), (y * w + x) * 4);
  }
  return { rgba, w, h };
}

const ROOM_X = 1000;
/**
 * My own house online, as the game draws it: the pieces' art in the furniture holder (z 12) in render
 * order; the Snap Frame's target (snap-frame-feature draw: an invisible box at z 13 naming the frame's
 * art); every piece's sale hit box (home-street-mp-feature drawSales, z 13). `bareShelf`: the shelf's
 * sale box as it was before (no art named).
 */
function ownHouse({ bareShelf = false } = {}) {
  const entityLayer = new Container();
  entityLayer.sortableChildren = true;
  const back = entityLayer.addChild(new Container());
  back.sortableChildren = true;
  back.zIndex = 12;
  back.x = ROOM_X;
  // The review's room: a Shelf on the wall, the frame hung over it afterwards (drawn in front).
  const rows = [
    { id: 7, classTsid: 'furniture_shelf', slot: 'wall', x: 700, y: 410, z: 7 },
    { id: 10, classTsid: SNAP_FRAME_CLASS, slot: 'wall', x: 720, y: 428, z: 10, snap: 9 },
  ];
  const views = new Map();
  renderOrder({ placed: rows }).forEach((row, i) => {
    const art = pieceArt(row.classTsid);
    const s = pieceScale(row.classTsid);
    const view = new Container();
    const spr = view.addChild(new Sprite(texture(art.path, art.w, art.h)));
    spr.anchor = { x: 0.5, y: 1 };
    spr.scale = { x: s, y: s };
    view.x = row.x;
    view.y = row.y;
    view.zIndex = i;
    view.art = spr;
    back.addChild(view);
    views.set(row.id, view);
  });
  const targets = [];
  // home-street-mp-feature drawSales, in its own order (registered first).
  for (const row of rows) {
    const { w, h } = furnitureSize(row.classTsid);
    const art = row.classTsid === SNAP_FRAME_CLASS || (bareShelf && row.id === 7) ? null : () => views.get(row.id)?.art || null;
    const box = entityLayer.addChild(saleHitBox(PIXI, { x: ROOM_X + row.x, y: row.y, w, h, art }));
    targets.push({ classId: 'home_furniture_sale', label: furnitureDef(row.classTsid).label, sprite: box });
  }
  // snap-frame-feature draw.
  const frame = rows[1];
  const hit = entityLayer.addChild(new Container());
  hit.x = ROOM_X + frame.x;
  hit.y = frame.y;
  hit.zIndex = 13;
  hit._worldHitW = 174;
  hit._worldHitH = 100;
  hit.rimArt = () => views.get(frame.id)?.art || null;
  targets.push({ classId: 'snap_frame', label: 'Snap Frame', sprite: hit });
  return { entityLayer, targets, rows };
}
const pickIn = (house, x, y) => {
  const t = pickTarget(house.targets, ROOM_X + x, y, { PIXI, layer: house.entityLayer, pixelsOf });
  return t ? `${t.classId}:${t.label}` : '';
};

describe('3: a Snap Frame hung over a Shelf takes the click on its picture', { skip: !magick && 'ImageMagick (magick) is not installed' }, () => {
  // The frame's picture: 144 x 70 centred 50 px over its point (x 720, y 428): y 343 to 413.
  // y 358 is on the picture, inside the shelf's padded rectangle (its art from y 363) but not on the shelf.
  it('before: the shelf\'s bare sale box won the picture (the smaller rectangle)', () => {
    assert.equal(pickIn(ownHouse({ bareShelf: true }), 720, 358), 'home_furniture_sale:Shelf');
  });

  it('now: the frame, wherever its picture is; the shelf where its plank is drawn in front', () => {
    const house = ownHouse();
    for (const [x, y] of [[720, 358], [700, 380], [760, 400], [650, 350]]) assert.equal(pickIn(house, x, y), 'snap_frame:Snap Frame', `picture at ${x},${y}`);
    // Off the frame's art, on the shelf's plank (inside the frame's padded rectangle, and outside it): the shelf.
    assert.equal(pickIn(house, 629, 390), 'home_furniture_sale:Shelf');
    assert.equal(pickIn(house, 600, 390), 'home_furniture_sale:Shelf');
  });

  it('the sale box names the piece\'s art and keeps its rectangle', () => {
    const art = {};
    const box = saleHitBox(PIXI, { x: 10.4, y: 20, w: 50, h: 30, art: () => art });
    assert.deepEqual([box.x, box.y, box.zIndex, box._worldHitW, box._worldHitH], [10, 20, 13, 50, 30]);
    assert.equal(box.rimArt(), art);
    assert.equal(saleHitBox(PIXI, { w: 5, h: 5 }).rimArt, undefined);
  });
});

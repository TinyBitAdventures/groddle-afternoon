/**
 * #1167 (desktop 1536x702, in the apartment): a placed Rug's click box (its Munch target, potions-feature
 * syncRugs) stands at the Rug's room x in world x, while the house draws the Rug in a furniture layer
 * shifted by the room's start (addFurnitureLayers(engine, A.x0 = 600) in the apartment, houseX past a
 * yard, T.x0 on a Tower floor). The box should sit over the drawn Rug.
 * Run from the spike: node --test <this file> (copy into tests/ so the relative imports resolve).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=cf2b304f';
import { potionsFeature } from '../public/js/features/potions-feature.js?v=2b3f3196';
import { homesFeature } from '../public/js/features/homes-feature.js?v=38eb9e4f';
import { APARTMENT } from '../public/js/apartment.js?v=e3ecb913';
import { furnitureSize } from '../public/js/home-decor.js?v=243ae09e';
import { TREEHOUSE } from '../public/js/treehouse.js?v=053d0ea1';
import { pickTarget } from '../public/js/pick.js?v=634401b1';

const publicRoot = join(dirname(fileURLToPath(import.meta.url)), '../public');
before(async () => { await loadContentCatalogsFromDir(join(publicRoot, 'assets/content')); });

class Sprite {
  constructor() { this.x = 0; this.y = 0; this.anchor = { x: 0, y: 0, set: (a, b) => { this.anchor.x = a; this.anchor.y = b ?? a; } }; this.scale = { x: 1, y: 1 }; this.destroyed = false; }
}

describe('#1167 the Rug is clicked where it is drawn', () => {
  it('in the apartment the Munch box covers the drawn Rug (room x + 600)', () => {
    const rug = { id: 7, classTsid: 'furniture_rug', slot: 'floor', x: 900, y: 520, facingRight: true, z: 0, on: null };
    const layerX = APARTMENT.x0;
    const real = homesFeature._state;
    homesFeature._state = () => ({ ...real.call(homesFeature), mode: null, decor: { placed: [rug] }, scene: { room: 'interior', apartment: true, background: { houseX: layerX }, furnitureLayer: { x: layerX } } });
    const registered = [];
    const engine = {
      PIXI: { Sprite, Texture: { EMPTY: {} } },
      entityLayer: { addChild: () => {} },
      register: (t) => { registered.push(t); return t; },
      unregister: () => {}, setData: () => {}, param: () => null, streetTsid: 'RH_HOME_APT', inv: {}, interactables: [],
      homeContext: () => ({ inHome: true, owned: true }), player: { x: 0, y: 0 },
    };
    try {
      potionsFeature._reset?.();
      potionsFeature.onStreetEnter({ tsid: 'RH_HOME_APT' }, engine);
    } finally {
      homesFeature._state = real;
    }
    const t = registered.find((r) => r.classId === 'furniture_rug');
    assert.ok(t, 'a Rug target is registered');
    const { w } = furnitureSize('furniture_rug', '');
    const drawnCentre = layerX + rug.x;
    console.log(`drawn rug centre ${drawnCentre}, click box centre ${t.sprite.x}, rug width ${w}, offset ${(drawnCentre - t.sprite.x) / w} widths`);
    assert.equal(t.sprite.x, drawnCentre, 'the click box centre is the drawn Rug centre');
  });
});

/** The Rug's click target in a room whose furniture layer starts at layerX (the drawn view optional). */
function rugTargetIn(sceneExtra, { view = null, styleVerb = null, home = { inHome: true, owned: true }, runIds = [] } = {}) {
  const rug = { id: 11, classTsid: 'furniture_rug', slot: 'floor', x: 640, y: 600, facingRight: true, z: 0, on: null };
  const real = homesFeature._state;
  const realStyle = homesFeature.pieceStyleVerb;
  const realOpen = homesFeature.openPieceStyle;
  const opened = [];
  const views = new Map(view ? [[rug.id, view]] : []);
  homesFeature._state = () => ({ ...real.call(homesFeature), mode: null, decor: { placed: [rug] }, scene: { room: 'interior', furnitureViews: views, ...sceneExtra } });
  homesFeature.pieceStyleVerb = (id) => (styleVerb && Number(id) === rug.id ? styleVerb : null);
  homesFeature.openPieceStyle = (id) => { opened.push(id); return true; };
  const registered = [];
  const engine = {
    PIXI: { Sprite, Texture: { EMPTY: {} } },
    entityLayer: { addChild: () => {} },
    register: (t) => { registered.push(t); return t; },
    unregister: () => {}, setData: () => {}, param: () => null, streetTsid: 'RH_HOME', inv: {}, interactables: [],
    homeContext: () => home, player: { x: 0, y: 0 }, toast: () => {},
  };
  try {
    potionsFeature._reset?.();
    potionsFeature.onStreetEnter({ tsid: 'RH_HOME' }, engine);
    const t = registered.find((r) => r.classId === 'furniture_rug');
    const ran = runIds.map((id) => potionsFeature.runVerb(t, id, engine));
    return { rug, t, verbs: t ? potionsFeature.verbsFor(t, engine) : [], ran, opened, rim: t?.sprite?.rimArt?.() };
  } finally {
    homesFeature._state = real;
    homesFeature.pieceStyleVerb = realStyle;
    homesFeature.openPieceStyle = realOpen;
  }
}

describe('#1167 the Rug is clicked where it is drawn, in every room the house draws', () => {
  for (const [room, extra, layerX] of [
    ['a house room past its back yard', { place: 'house', background: { houseX: 1840 } }, 1840],
    ['a Tower floor', { tower: 1, background: { houseX: -1400 } }, -1400],
    ['the treehouse', { treehouse: true, background: { houseX: TREEHOUSE.x0 } }, TREEHOUSE.x0],
    ['a room drawn from x 0', { background: { houseX: 0 } }, 0],
  ]) {
    it(`in ${room} the box stands on the Rug (layer x ${layerX})`, () => {
      const { rug, t } = rugTargetIn({ ...extra, furnitureLayer: { x: layerX } });
      assert.equal(t.sprite.x, layerX + rug.x);
      assert.equal(t.sprite.y, rug.y);
    });
  }

  it('the drawn view wins: its layer x plus its own x, its art the rim', () => {
    const layer = { x: 600 };
    const art = { label: 'rug-art' };
    const view = { x: 640, y: 600, parent: layer, art, destroyed: false };
    const { t, rim } = rugTargetIn({ apartment: true, furnitureLayer: layer }, { view });
    assert.equal(t.sprite.x, 1240);
    assert.equal(rim, art, 'the box rims the Rug\'s own art');
  });

  it('holding the Rug still lifts it: the box names the piece (state.uid)', () => {
    const { rug, t } = rugTargetIn({ apartment: true, furnitureLayer: { x: 600 } });
    assert.equal(Number(t.state?.uid), rug.id);
  });

  it('with the box over the Rug, its menu offers Change Style (and it opens the style picker)', () => {
    const styleVerb = { id: 'change_style', label: 'Change Style', sort: 56, enabled: true, reason: '', energy: 0, durationMs: 0 };
    const { rug, verbs, ran, opened } = rugTargetIn({ apartment: true, furnitureLayer: { x: 600 } }, { styleVerb, runIds: ['change_style'] });
    assert.deepEqual(verbs.map((v) => v.id), ['munch', 'change_style']);
    assert.deepEqual(ran, [true]);
    assert.deepEqual(opened, [rug.id]);
  });

  it('no style row for a room that is not yours', () => {
    const styleVerb = { id: 'change_style', label: 'Change Style', enabled: true };
    const { verbs } = rugTargetIn({ apartment: true, furnitureLayer: { x: 600 } }, { styleVerb, home: { inHome: true, owned: false } });
    assert.deepEqual(verbs.map((v) => v.id), ['munch']);
  });
});

describe('#1167 follow-up (#729): a stack set down on the Rug still takes the pointer', () => {
  // A small scene as the game draws it: the house's furniture holder (z 12) with the Rug's art, the
  // Rug's click box in the entity layer, and a stack of Cherries (z 20) lying on the Rug whose art is
  // see-through between the cherries, where the pointer is.
  class Node {
    constructor() { this.x = 0; this.y = 0; this.scale = { x: 1, y: 1 }; this.children = []; this.parent = null; this.zIndex = 0; this.visible = true; this.alpha = 1; this.sortableChildren = false; this.anchor = { x: 0, y: 0, set: (a, b) => { this.anchor.x = a; this.anchor.y = b ?? a; } }; }
    addChild(c) { c.parent = this; this.children.push(c); return c; }
    toGlobal(p) { let { x, y } = p; for (let n = this; n; n = n.parent) { x = x * n.scale.x + n.x; y = y * n.scale.y + n.y; } return { x, y }; }
    toLocal(g) { const chain = []; for (let n = this; n; n = n.parent) chain.unshift(n); let { x, y } = g; for (const n of chain) { x = (x - n.x) / n.scale.x; y = (y - n.y) / n.scale.y; } return { x, y }; }
  }
  const tex = (w, h, solidAt) => ({ frame: { width: w, height: h }, orig: { width: w, height: h }, source: { resource: { width: w, height: h } }, w, h, solidAt });
  const pixelsOf = (t) => {
    const rgba = new Uint8ClampedArray(t.w * t.h * 4);
    for (let v = 0; v < t.h; v++) for (let u = 0; u < t.w; u++) rgba[(v * t.w + u) * 4 + 3] = t.solidAt(u, v) ? 255 : 0;
    return { rgba, w: t.w, h: t.h };
  };

  it('between its cherries the stack, not the Rug, is picked (the Rug picks by its box)', () => {
    const root = new Node();
    root.sortableChildren = true;
    const furniture = root.addChild(new Node());
    furniture.zIndex = 12;
    furniture.x = 750;
    const rugArt = furniture.addChild(new Node());
    rugArt.texture = tex(200, 40, () => true);
    rugArt.anchor = { x: 0.5, y: 1 };
    rugArt.x = 420;
    rugArt.y = 644;
    const rug = { id: 10, classTsid: 'furniture_rug', slot: 'floor', x: 420, y: 644, facingRight: true, z: 0, on: null };
    const real = homesFeature._state;
    homesFeature._state = () => ({ ...real.call(homesFeature), mode: null, decor: { placed: [rug] }, scene: { room: 'interior', furnitureLayer: furniture, furnitureViews: new Map([[rug.id, { x: 420, y: 644, parent: furniture, art: rugArt }]]) } });
    const registered = [];
    const engine = {
      PIXI: { Sprite: class extends Node {}, Texture: { EMPTY: {} } },
      entityLayer: { addChild: (c) => root.addChild(c) },
      register: (t) => { registered.push(t); return t; },
      unregister: () => {}, setData: () => {}, param: () => null, streetTsid: 'RH_HOME', inv: {}, interactables: [],
      homeContext: () => ({ inHome: true, owned: true }), player: { x: 0, y: 0 },
    };
    let rugTarget;
    try {
      potionsFeature._reset?.();
      potionsFeature.onStreetEnter({ tsid: 'RH_HOME' }, engine);
      rugTarget = registered.find((r) => r.classId === 'furniture_rug');
      assert.equal(rugTarget.sprite.x, 1170, 'the box is on the drawn Rug');
      // 12 Cherries on the Rug: 40 x 30 art, solid only in a ring of cherries round a see-through middle.
      const stackArt = root.addChild(new Node());
      stackArt.zIndex = 20;
      stackArt.texture = tex(40, 30, (u, v) => u < 8 || u >= 32 || v < 6);
      stackArt.anchor = { x: 0.5, y: 1 };
      stackArt.x = 1170;
      stackArt.y = 640;
      stackArt._worldHitW = 40;
      stackArt._worldHitH = 30;
      const stack = { classId: 'dropped_item', label: 'Cherry', sprite: stackArt };
      const art = (t) => (t.sprite.rimArt ? [t.sprite.rimArt()].filter(Boolean) : [t.sprite]);
      const pick = (x, y) => pickTarget([rugTarget, stack], x, y, { layer: root, artParts: art, pixelsOf })?.classId;
      assert.equal(pick(1170, 625), 'dropped_item', 'between the cherries, over the Rug');
      assert.equal(pick(1153, 625), 'dropped_item', 'on a cherry');
      assert.equal(pick(1100, 630), 'furniture_rug', 'the Rug beside the stack');
      assert.equal(rugTarget.sprite.rimArt(), rugArt, 'the Rug still rims its own art');
    } finally {
      homesFeature._state = real;
    }
  });
});

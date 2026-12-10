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
import { potionsFeature } from '../public/js/features/potions-feature.js?v=35361898';
import { homesFeature } from '../public/js/features/homes-feature.js?v=67ee14e8';
import { APARTMENT } from '../public/js/apartment.js?v=e3ecb913';
import { furnitureSize } from '../public/js/home-decor.js?v=58e390b3';
import { TREEHOUSE } from '../public/js/treehouse.js?v=053d0ea1';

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

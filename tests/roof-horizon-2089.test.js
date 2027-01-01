/**
 * #2089 (Osprey: "when I climb out on my roof all I see is the empty sky"; Austin 2026-12-29: on the roof or jumping
 * off the back of it, the background stays more or less the same, but for a minor change of perspective with the
 * height). A house's yard has one background: its style's own layers follow the view up (js/roof-horizon.js). This
 * checks the pure rules, then runs the real drawLandscape on a fake Pixi for every built yard look: from the ground
 * each layer stands where it always did; as the view climbs each moves smoothly and stays near its place in the view,
 * nearer ones sinking more; no sky shows between the hills and the field; and a two-floor house's roof, a scene of
 * its own, shows the same pieces at the same places as the yard under it.
 * Run: node --test tests/roof-horizon-2089.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { readFileSync } from 'node:fs';
import { roofViewClimb, roofViewRise } from '../public/js/roof-horizon.js?v=28ff2770';

/** A fake Graphics that keeps its rectangles. */
class RectGraphics extends Display {
  constructor() {
    super();
    this.rects = [];
  }
  rect(x, y, w, h) {
    this.rects.push({ x, y, w, h });
    return this;
  }
  fill() {
    return this;
  }
}
const pixi = new Proxy({ Graphics: RectGraphics }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

let mod;
let styles;
before(async () => {
  globalThis.document ??= { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
  globalThis.Image ??= class { set src(_) {} };
  globalThis.PIXI ??= fakePixi;
  mod = await import('../public/js/features/homes-feature.js?v=e8053734');
  styles = await import('../public/js/home-styles.js?v=b142872e');
});

describe('#2089 how the layers follow the view up', () => {
  it('counts the climb from where the view rests on the ground', () => {
    assert.equal(roofViewClimb(740, -60, 800), 0, 'resting on the ground: no climb');
    assert.equal(roofViewClimb(740, 40, 800), 0, 'never under 0');
    assert.equal(roofViewClimb(740, -426, 800), 366);
    assert.equal(roofViewClimb(undefined, 0, 800), 0);
  });

  it('keeps every layer near its place in the view, the nearer sinking a little more', () => {
    for (const f of [0.02, 0.1, 0.3, 0.55, 0.9]) {
      const sinks = 400 - roofViewRise(400, f);
      assert.ok(sinks > 0 && sinks < 100, `f ${f} sinks ${sinks} of a 400 px climb`);
      assert.equal(roofViewRise(0, f), 0);
    }
    assert.ok(roofViewRise(400, 0.05) > roofViewRise(400, 0.5));
    assert.equal(roofViewRise(400, 1), 0, 'what scrolls with the ground stays on it');
  });
});

describe('#2089 one background in every yard look', () => {
  const VIEW_H = 800;
  const PLAY_H = 668; // over the pack's strip
  const WORLD_H = 740;
  const X0 = 760;
  const DROP = 460;
  const looks = () => styles.INTERIOR_STYLES.filter((r) => r.built).map((r) => [r.key, styles.yardLook(r.key)]);
  function scene(look, { width = 1700, drop = 0, view } = {}) {
    const root = new pixi.Container();
    const land = mod.drawLandscape({ PIXI: pixi, renderer: null, setData() {} }, root, look, 'seed', { width, groundY: mod.BACK_YARD_GROUND_Y + drop, lift: 60 + drop, view });
    return {
      root,
      layers: root.children.filter((c) => Number.isFinite(c.parallaxF)),
      field: root.children.find((c) => c.label === 'roof-view-field'),
      at: (camX, camY) => land.update(camX, camY, 1280, VIEW_H, PLAY_H),
    };
  }
  const yard = (look) => scene(look, { view: { restBottom: () => WORLD_H } });
  const rest = WORLD_H - PLAY_H;

  it('from the ground each layer stands where the style puts it, as without the view', () => {
    for (const [key, look] of looks()) {
      const a = yard(look);
      const b = scene(look);
      a.at(300, rest);
      b.at(300, rest);
      assert.deepEqual(a.layers.map((l) => [l.x, Math.abs(l.y)]), b.layers.map((l) => [l.x, 0]), key);
      assert.equal(a.field.visible, false, key);
      assert.equal(b.field, undefined, `${key}: only a house's yard has it`);
    }
  });

  it('climbing, each layer moves as smoothly as the view and never jumps or swaps', () => {
    for (const [key, look] of looks()) {
      const a = yard(look);
      let last = null;
      for (let climb = 0; climb <= 840; climb += 10) {
        a.at(300, rest - climb);
        const now = a.layers.map((l) => l.y - (rest - climb)); // where it stands in the view
        if (last) now.forEach((y, i) => assert.ok(y - last[i] >= 0 && y - last[i] <= (a.layers[i].parallaxF < 1 ? 2.5 : 10.001), `${key} layer ${i} at climb ${climb}: ${y - last[i]}`));
        last = now;
      }
    }
  });

  it('from the roof the field runs back to the nearest layer, across the whole view', () => {
    for (const [key, look] of looks()) {
      const a = yard(look);
      const { fieldTop } = mod.landscapeGeometry(look, mod.BACK_YARD_GROUND_Y);
      a.at(300, rest - 370);
      const f = a.field;
      const near = a.layers.filter((l) => l.parallaxF < 1).at(-1);
      assert.equal(f.visible, true, key);
      assert.ok(Math.abs(f.y - (fieldTop + near.y)) < 1e-9, `${key}: starts where the field's back edge rose to`);
      assert.ok(f.y + f.scale.y >= fieldTop, `${key}: reaches the field`);
      assert.ok(f.zIndex > near.zIndex && f.zIndex < -40, `${key}: over the layers, under the field`);
      const r = f.rects[0];
      assert.ok(r.x <= 300 && r.x + r.w >= 300 + 1280, `${key}: across the view`);
    }
  });

  it('a two-floor house\'s roof shows the yard\'s own pieces where the yard shows them', () => {
    for (const [key, look] of looks()) {
      const below = yard(look);
      const above = scene(look, { width: 1700 - X0, drop: DROP, view: { restBottom: () => WORLD_H + DROP, originX: X0 } });
      // The same eye: x 0 upstairs is X0 in the yard, and upstairs the yard's ground lies DROP further down.
      const camY = rest - 700;
      below.at(X0 + 100, camY);
      above.at(100, camY + DROP);
      above.layers.forEach((l, i) => {
        const b = below.layers[i];
        const pic = (scn, layer, camX, cy) => layer.children.filter((c) => !c.rects).map((c) => [Math.round((layer.x + c.x - camX) * 100) / 100, Math.round((layer.y + c.y - cy) * 100) / 100]).filter(([x]) => x > -200 && x < 1480);
        assert.deepEqual(pic(above, l, 100, camY + DROP), pic(below, b, X0 + 100, camY), `${key} layer ${i}`);
      });
    }
  });
});

describe('#2089 where the climb is measured from', () => {
  const src = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');

  it('the camera\'s own rest in the yard on this screen, the same from both scenes; a picture\'s frame, the scene\'s bottom', () => {
    const game = src('game.js');
    const fn = game.slice(game.indexOf('function cameraRestBottomAt('), game.indexOf('function activeCameraWorldHeight('));
    assert.match(fn, /homeInterior: false/, 'outdoors\' camera height wherever the player stands');
    assert.match(fn, /return cameraTargetY\(floorY, activeCameraWorldHeight\(anchor, \{ floorY \}\), viewH, anchor\) \+ viewH;/);
    const homes = src('js/features/homes-feature.js');
    assert.equal(homes.split('viewRestBottom(engine, root, picture)').length - 1, 2, 'the yard, and a taller house\'s roof');
    assert.match(homes, /viewRestBottom\(engine, root, picture\) \+ ROOF_LAND_DROP, originX: houseX0\(yardCult\)/);
    // viewAt gives no `reach`, the live view always does.
    assert.match(game, /updateParallax\?\.\(frame\.x, frame\.y, frame\.w, frame\.h, frame\.h \+ PACK_VIEW_RESERVE, parallaxSnap\(\)\);/);
    assert.match(homes, /land\.update\(camX, camY, vpW, skyH, vpH, reach === undefined\)/);
  });
});

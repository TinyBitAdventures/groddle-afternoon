/**
 * #1627 (Osprey: "Could the moon be tied to the distant scenery like the sun?"; Austin 2026-12-20, call 196 A): at
 * home the sun and moon drifted at 0.28 of the camera's travel, as on a public street, which kept pace with Sunset
 * Strip's first conifer row (0.25) and made the moon look close. Now each home landscape sets its own drift from its
 * layers, just slower than its first tree row (about 0.15 in Sunset Strip, whose far hills move 0.06), so the moon
 * stays behind the trees, and never as slow as the farthest layer, whose moon "followed them around" (#1402).
 * Public streets keep 0.28. A QA ?skyorbdepth= still wins.
 * Run: node --test tests/moon-parallax-1627.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HOME_ORB_MIN_DEPTH,
  HOME_ORB_ROW_F,
  ORB_DEPTH,
  homeOrbDepth,
  lookOwnOrb,
  orbInSky,
  sceneOrbDepth,
  skyOrbsAt,
} from '../public/js/sky-orb.js?v=e576c424';
import { clockSkyView, farOrbLayer } from '../public/js/sky-clock-view.js?v=6dc6a0c8';
import { EXTERIOR_STYLES, INTERIOR_STYLES } from '../public/js/home-styles-data.js?v=3059a358';
import { streetLook, yardLook } from '../public/js/home-styles.js?v=7a8a172f';
import { SCENE_STYLES } from '../public/js/features/neighbour-scene.js?v=8ead5ef1';
import { resetSkyOrbRun, skyOrbFeature, skyOrbRun } from '../public/js/features/sky-orb-feature.js?v=379bdfa3';

const SUNSET_STRIP = 'forest_sunset_ext_1_high';
const midnightMoon = () => skyOrbsAt(0).find((b) => b.body === 'moon');

function fakePixi() {
  class Node {
    constructor() { this.children = []; this.scale = { set() {} }; this.anchor = { set() {} }; this.visible = true; this.alpha = 1; this.x = 0; this.y = 0; }
    addChild(...c) { this.children.push(...c); return c[0]; }
    destroy() { this.destroyed = true; }
  }
  class Graphics extends Node { circle() { return this; } fill() { return this; } rect() { return this; } poly() { return this; } }
  class Sprite extends Node { constructor(t) { super(); this.texture = t || { width: 100, height: 100 }; } }
  return { Container: Node, Sprite, Graphics, Texture: { from: () => ({ width: 100, height: 100 }) } };
}

/** On screen, a layer of parallax `f` moves by -f of the camera's travel (homes-feature.js: lc.x = camX * (1 - f)). */
const layerShift = (f, walk) => -walk * f;

/** The landscape's layers that are scenery (not a colour band alone, not a painted sun or moon), slowest first. */
const sceneryFs = (look) => (look.layers || [])
  .filter((l) => l.f >= 0 && l.f < 1 && !(l.band && !l.items?.length))
  .filter((l) => !(l.items?.length && lookOwnOrb({ layers: [l] }) && l.items.every((it) => lookOwnOrb({ layers: [{ items: [it] }] }))))
  .map((l) => l.f)
  .sort((a, b) => a - b);

/** Every home landscape the orb can show over: home streets, back yards, neighbour scenes. */
function homeLooks() {
  const out = [];
  for (const row of EXTERIOR_STYLES.filter((r) => r.built)) out.push([`street ${row.key}`, streetLook(row.key)]);
  for (const row of INTERIOR_STYLES.filter((r) => r.built)) out.push([`yard ${row.key}`, yardLook(row.key)]);
  for (const [key, look] of Object.entries(SCENE_STYLES)) out.push([`scene ${key}`, look]);
  return out.filter(([, look]) => look?.layers?.length);
}

describe('#1627: a home landscape sets its moon just slower than its first tree row', () => {
  afterEach(() => resetSkyOrbRun());

  it('Sunset Strip: about 0.15, behind the first conifer row (0.25), faster than the far hills (0.06)', () => {
    const look = streetLook(SUNSET_STRIP);
    const hills = Math.min(...look.layers.map((l) => l.f));
    const conifers = look.layers.find((l) => l.items?.some((it) => /^tree_coniferous_\d/.test(it.s))).f;
    assert.equal(hills, 0.06);
    assert.equal(conifers, 0.25);
    const far = farOrbLayer(look.layers);
    assert.equal(far.f, 0.06, 'the farthest layer is still there for ?skyorbdepth=layer');
    assert.ok(Math.abs(far.orb - 0.15) <= 0.01, `Sunset Strip's moon drifts at ${far.orb}`);

    // Through the home street's sky view, as the game draws it: walk 1000 px and compare on-screen moves.
    const view = clockSkyView(fakePixi(), new (fakePixi().Container)(), { streetW: 3600, horizonY: 640, far });
    const layer = view.skyOrbLayer();
    const at = midnightMoon();
    const seen = (camX) => {
      view.place(camX, 200, 1829, 1061, 1061);
      const depth = sceneOrbDepth(ORB_DEPTH, layer.orbDepth);
      return orbInSky(at, { layerX: layer.layerX, layerY: layer.layerY, layerW: layer.layerW, layerH: layer.layerH, horizonY: layer.horizonY, skyBandH: layer.skyBandH, vpW: layer.viewW, vpH: layer.viewH, camX: layer.camX, streetW: layer.streetW, depth }).x;
    };
    const walk = 1000;
    const moved = seen(walk) - seen(0);
    assert.ok(Math.abs(moved) < Math.abs(layerShift(conifers, walk)), `moon moved ${moved}, the first conifer row ${layerShift(conifers, walk)}`);
    assert.ok(Math.abs(moved) > Math.abs(layerShift(hills, walk)) * 2, `moon moved ${moved}: noticeably more than the far hills ${layerShift(hills, walk)}, so it does not follow you`);
    assert.ok(Math.abs(moved) < walk * ORB_DEPTH, 'slower than the old 0.28');
  });

  it('every home landscape: slower than its first tree row, never slower than its far scenery or HOME_ORB_MIN_DEPTH', () => {
    let checked = 0;
    for (const [name, look] of homeLooks()) {
      const d = homeOrbDepth(look.layers);
      const fs = sceneryFs(look);
      const row = fs.find((f, i) => i > 0 && f >= HOME_ORB_ROW_F);
      if (row === undefined) {
        assert.equal(d, ORB_DEPTH, `${name}: no row in front of its far scenery, the street drift`);
        continue;
      }
      checked++;
      assert.ok(d < row, `${name}: ${d} slower than its first tree row ${row}`);
      assert.ok(d >= fs[0], `${name}: ${d} at least its far scenery ${fs[0]}`);
      assert.ok(d >= Math.min(HOME_ORB_MIN_DEPTH, row) - 1e-9, `${name}: ${d} does not crawl with the player`);
      // Every layer from the first tree row forward passes in front of it.
      for (const f of fs.filter((x) => x >= row)) assert.ok(d < f, `${name}: ${d} behind layer ${f}`);
    }
    assert.ok(checked >= 60, `checked ${checked} landscapes`);
  });

  it('public streets keep 0.28; a QA ?skyorbdepth= still wins over the landscape', () => {
    assert.equal(ORB_DEPTH, 0.28);
    assert.equal(sceneOrbDepth(ORB_DEPTH, undefined), ORB_DEPTH, 'a public street orb layer has no orbDepth');
    assert.equal(sceneOrbDepth(ORB_DEPTH, 0), ORB_DEPTH);
    assert.equal(sceneOrbDepth(ORB_DEPTH, 0.155), 0.155);
    assert.equal(sceneOrbDepth(0.5, 0.155), 0.5);
    assert.equal(sceneOrbDepth('layer', 0.155), 'layer');
    assert.equal(sceneOrbDepth('auto', 0.155), 'auto');
    assert.equal(homeOrbDepth([]), ORB_DEPTH);
    assert.equal(farOrbLayer([]), null);
  });

  it('the feature moves the moon by the layer\'s own drift', () => {
    const far = farOrbLayer(streetLook(SUNSET_STRIP).layers);
    const view = clockSkyView(fakePixi(), new (fakePixi().Container)(), { streetW: 3600, horizonY: 640, far });
    const layer = view.skyOrbLayer();
    view.place(0, 200, 1829, 1061, 1061);
    const data = {};
    const p = new URLSearchParams('skyorbstyle=minimal&skyorbtime=0');
    const engine = {
      started: true,
      mode: 'solo',
      PIXI: fakePixi(),
      param: (k) => p.get(k),
      skyOrbSky: () => ({ hour: 0, followsClock: true, layer }),
      indoorReason: () => null,
      street: { tsid: 'RH_HOME_EXT', layers: [] },
      setData: (k, v) => { data[k] = v; },
    };
    skyOrbFeature.onTick(16, 0, engine);
    const moon = skyOrbRun().bodies.moon;
    // #1880: placed for another frame (game.js viewAt, the profile's street), the moon is there at once.
    const seenAt = moon.x;
    view.place(1000, 200, 1680, 720, 720);
    assert.notEqual(moon.x, seenAt);
    view.place(0, 200, 1829, 1061, 1061);
    assert.equal(moon.x, seenAt, 'and back');
    assert.equal(moon.visible, true, data.skyOrb);
    const x0 = moon.x;
    view.place(1000, 200, 1829, 1061, 1061);
    skyOrbFeature.onTick(16, 0, engine);
    assert.equal(x0 - moon.x, Math.round(1000 * far.orb), `walking 1000 px moved the moon ${x0 - moon.x}`);
  });
});

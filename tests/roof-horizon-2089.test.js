/**
 * #2089 (Osprey; Austin's pick A on /explainer/dec-29-night-check): "when I climb out on my roof all I see is the
 * empty sky. I was hoping I would see the panorama of the world around me." A home scene's far layers stand at
 * ground level, under the roof line. js/roof-horizon.js draws a distant copy of the yard or street style's own
 * furthest layers, on their own ground, near the eye, faded in only once the view has climbed well over the
 * ground (so the yard and the street look as before from below). This checks the pure rules, then runs the real
 * drawLandscape on a fake Pixi for every built yard and street look: from the ground nothing shows; from a roof
 * the horizon is there, made of the look's own pieces, standing on ground that reaches down past the view's
 * bottom (nothing floats), with its hills above the roof's line on screen.
 * Run: node --test tests/roof-horizon-2089.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, describe, it } from 'node:test';

import { Display, FakeEl, fakePixi } from './fake-scene.js';
import { ROOF_HORIZON, roofHorizonAlpha, roofHorizonClimb, roofHorizonHazeStops, roofHorizonItem, roofHorizonLayers, roofHorizonY } from '../public/js/roof-horizon.js?v=cea30ddf';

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
  mod = await import('../public/js/features/homes-feature.js?v=37a51737');
  styles = await import('../public/js/home-styles.js?v=7a8a172f');
});

describe('#2089 roof horizon rules', () => {
  it('fades in only once the view has climbed well over its rest', () => {
    assert.equal(roofHorizonClimb(740, -60, 800), 0, 'resting on the ground: no climb');
    assert.equal(roofHorizonClimb(740, 40, 800), 0, 'never under 0');
    assert.equal(roofHorizonClimb(740, -426, 800), 366);
    assert.equal(roofHorizonAlpha(0), 0);
    assert.equal(roofHorizonAlpha(ROOF_HORIZON.fadeFrom), 0);
    assert.equal(roofHorizonAlpha(ROOF_HORIZON.fadeTo), ROOF_HORIZON.alpha);
    assert.equal(roofHorizonAlpha(5000), ROOF_HORIZON.alpha);
    const mid = roofHorizonAlpha((ROOF_HORIZON.fadeFrom + ROOF_HORIZON.fadeTo) / 2);
    assert.ok(mid > 0.3 && mid < 0.7, `halfway is about half (${mid})`);
  });

  it('stands its ground line near the eye, sinking only a little as the view climbs on', () => {
    const at = (climb) => roofHorizonY({ camY: -400, viewH: 800, climb, groundY: 500 }) + 500 - -400;
    assert.equal(at(ROOF_HORIZON.fadeTo), Math.round(800 * ROOF_HORIZON.groundAt));
    assert.ok(at(ROOF_HORIZON.fadeTo + 200) > at(ROOF_HORIZON.fadeTo));
    assert.equal(at(99999) - at(ROOF_HORIZON.fadeTo), ROOF_HORIZON.driftMax);
  });

  it('hazes clear up high (the stars stay bright), thin over the hills, thick at their ground line and under it', () => {
    const stops = roofHorizonHazeStops(1);
    assert.deepEqual(stops[0], [0, 0]);
    assert.deepEqual(stops[1], [ROOF_HORIZON.hazeFrom, 0]);
    assert.ok(stops[2][1] > 0.3 && stops[2][1] < 0.6);
    assert.ok(Math.abs(stops.at(-2)[0] - (ROOF_HORIZON.groundAt + ROOF_HORIZON.mistBelow)) < 0.001 && stops.at(-2)[1] === 1);
    for (let i = 1; i < stops.length; i += 1) assert.ok(stops[i][0] >= stops[i - 1][0] && stops[i][1] >= stops[i - 1][1], 'never thins going down');
    // The canvas runs on under the location view (the pack's strip): the stops follow the view, not the canvas.
    const short = roofHorizonHazeStops(600 / 732);
    assert.ok(Math.abs(short.at(-2)[0] - (ROOF_HORIZON.groundAt + ROOF_HORIZON.mistBelow) * (600 / 732)) < 0.001);
  });

  it('copies the furthest layers that stand on ground, furthest first, their pieces between the yard\'s own', () => {
    const look = { layers: [{ f: 0.5, items: [{ s: 'a' }] }, { f: 0.08, items: [{ s: 'b' }] }, { f: 0.02, items: [] }, { f: 0.16, items: [{ s: 'c' }] }, { f: 0.1, items: [{ s: 'sky' }] }] };
    const groundOf = (_look, layer) => (layer.items[0].s === 'sky' ? null : { y: 400, color: 1 });
    assert.deepEqual(roofHorizonLayers(look, groundOf).map((r) => r.li), [1, 3]);
    assert.deepEqual(roofHorizonItem({ s: 'x', every: 760, offset: 10 }), { s: 'x', every: 760, offset: 390 });
    // Tiny Speck's pinehills_distant_1 (2038 px at 0.34: 693 px drawn) every 900 leaves gaps: closed to 0.7 of its width.
    const pine = roofHorizonItem({ s: 'pinehills_distant_1', w: 2038, h: 668, scale: 0.34, every: 900 });
    assert.equal(pine.every, Math.round(2038 * 0.34 * ROOF_HORIZON.close));
    assert.equal(pine.offset, Math.round(pine.every * ROOF_HORIZON.shift));
    assert.equal(roofHorizonItem({ s: 'tree', w: 100, scale: 0.5, every: 30 }).every, 30, 'already close: kept');
  });
});

describe('#2089 the horizon in every yard and street look', () => {
  const VIEW_H = 800;
  const engine = () => {
    const data = {};
    return { PIXI: pixi, renderer: null, data, setData: (k, v) => { data[k] = v; } };
  };
  function scene(look, { groundY, worldH }) {
    const eng = engine();
    const root = new pixi.Container();
    const land = drawLandscape(eng, root, look, 'seed', { width: 2400, groundY, lift: 60, horizon: { worldH: () => worldH } });
    const box = root.children.find((c) => c.label === 'roof-horizon');
    return { eng, root, land, box };
  }
  let drawLandscape;
  before(() => {
    ({ drawLandscape } = mod);
  });

  for (const kind of ['yard', 'street']) {
    it(`${kind} looks: nothing from the ground, the look's own far pieces from a roof`, () => {
      const rows = kind === 'yard' ? styles.INTERIOR_STYLES.filter((r) => r.built).map((r) => [r.key, styles.yardLook(r.key)]) : styles.EXTERIOR_STYLES.filter((r) => r.built).map((r) => [r.key, styles.streetLook(r.key)]);
      assert.ok(rows.length > 10);
      const groundY = kind === 'yard' ? mod.BACK_YARD_GROUND_Y : mod.STREET_GROUND_Y;
      const worldH = kind === 'yard' ? 740 : mod.STREET_WORLD_H;
      let with_ = 0;
      for (const [key, look] of rows) {
        const { eng, root, land, box } = scene(look, { groundY, worldH });
        const want = roofHorizonLayers(look, mod.layerGround);
        if (!want.length) {
          assert.equal(box, undefined, `${key}: no ground-standing layer, no horizon`);
          continue;
        }
        with_ += 1;
        assert.equal(box.zIndex, ROOF_HORIZON.z);
        assert.equal(box.publicPicture, 'hide', `${key}: left out of the profile's picture`);
        // On the ground (the view resting on the world's bottom), and in a jump.
        land.update(300, worldH - VIEW_H, 1280, VIEW_H, VIEW_H);
        assert.equal(box.visible, false, `${key}: hidden from the ground`);
        const haze = root.children.find((c) => c.label === 'roof-horizon-haze');
        assert.equal(haze.visible, false, `${key}: no haze from the ground`);
        assert.equal(eng.data.roofHorizon, '0');
        land.update(300, worldH - VIEW_H - 100, 1280, VIEW_H, VIEW_H);
        assert.equal(box.visible, false, `${key}: hidden in a jump`);
        // From a one-floor house's roof (the view's bottom ~370 px over its rest).
        const camY = worldH - VIEW_H - 370;
        land.update(300, camY, 1280, VIEW_H, VIEW_H);
        assert.equal(box.visible, true, `${key}: shown from the roof`);
        assert.equal(haze.visible, true);
        assert.ok(haze.zIndex > box.zIndex && haze.zIndex < -90, `${key}: haze over the horizon, under the look's own layers`);
        assert.ok(Math.abs(haze.alpha - ROOF_HORIZON.mist * box.alpha / ROOF_HORIZON.alpha) < 1e-9);
        assert.deepEqual([haze.x, haze.y, haze.width, haze.height], [300, camY, 1280, VIEW_H], `${key}: haze lies exactly over the sky`);
        assert.equal(haze.publicPicture, 'hide');
        assert.ok(box.alpha > 0.8 && box.alpha <= ROOF_HORIZON.alpha);
        assert.equal(box.children.length, want.length);
        box.children.forEach((lc, i) => {
          const layer = want[i].layer;
          assert.equal(lc.horizonF, layer.f);
          assert.equal(lc.x, 300 * (1 - layer.f), `${key}: scrolls at its layer's parallax`);
          const [strip, ...pieces] = lc.children;
          assert.ok(pieces.length > 0, `${key}: has pieces`);
          // Smaller (further off), scaled about its own ground line, which stays where it is.
          const k = ROOF_HORIZON.scale;
          assert.equal(lc.scale.x, k);
          const r = strip.rects[0];
          assert.equal(lc.pivot.y, r.y);
          assert.equal(lc.y, r.y);
          // Its ground reaches past the view's bottom: no sky under the hills.
          assert.ok(box.y + r.y + r.h * k > camY + VIEW_H + 200, `${key}: ground runs under the view`);
          assert.ok(lc.x + r.x * k <= 300 && lc.x + (r.x + r.w) * k >= 300 + 1280, `${key}: ground runs across the view`);
        });
        // The nearest layer's ground line stands groundAt down the view.
        const near = box.children.at(-1).children[0].rects[0];
        const wantAt = VIEW_H * ROOF_HORIZON.groundAt + Math.min(ROOF_HORIZON.driftMax, (370 - ROOF_HORIZON.fadeTo) * ROOF_HORIZON.drift);
        assert.ok(Math.abs(box.y + near.y - camY - wantAt) <= 1, `${key}: ground line at ${box.y + near.y - camY}, want ${wantAt}`);
      }
      assert.ok(with_ >= rows.length * 0.8, `${kind}: most looks have a horizon (${with_} of ${rows.length})`);
    });
  }

  it('a scene that says it has no roof shows none however high the view goes', () => {
    const eng = engine();
    const root = new pixi.Container();
    const land = drawLandscape(eng, root, styles.yardLook(styles.START_YARD_STYLE), 's', { width: 2000, groundY: mod.BACK_YARD_GROUND_Y, lift: 60, horizon: { worldH: () => 740, on: () => false } });
    land.update(0, -1000, 1280, 800, 800);
    assert.equal(root.children.find((c) => c.label === 'roof-horizon').visible, false);
  });

  it('the home street asks for none: a Tower top already has the street\'s own hills in view', () => {
    const src = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
    assert.equal(src.match(/\n\s+horizon: \{/g).length, 2);
    const street = src.slice(src.indexOf('function streetBackground('));
    assert.doesNotMatch(street.slice(0, street.indexOf('\n}\n')), /horizon: \{/);
  });

  it('without the horizon option nothing is added (Tower floors, apartments)', () => {
    const root = new pixi.Container();
    drawLandscape(engine(), root, styles.yardLook(styles.START_YARD_STYLE), 's', { width: 2000, groundY: mod.BACK_YARD_GROUND_Y, lift: 60 });
    assert.equal(root.children.find((c) => c.label === 'roof-horizon'), undefined);
  });
});

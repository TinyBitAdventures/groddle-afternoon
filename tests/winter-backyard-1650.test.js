/**
 * #1650 (emdot, R33): winter backyard (Tjorn Trample, aranna_int_1_hor_high) and winter street
 * (Vatn Road, aranna_ext_1_high) placed standalone snowcap_heights_coniferous_1_al1 overlay decos
 * (white snow patches only, no trunk!) without the base tree_coniferous_1 pine beneath them.
 *
 * Verifies every built home street and back-yard look:
 * - No snowcap_heights_coniferous_* overlay appears without a matching coniferous tree trunk
 *   drawn directly before it in the same layer with identical scale, spacing, offset, jitter: 0,
 *   and noFlip: true (so trunk and snowcap never drift or mirror apart).
 * - aranna_ext_1_high and aranna_int_1_hor_high draw aligned tree_coniferous_1 + snowcap pairs
 *   in drawLandscape, and stylePreviewLayout never picks a bare snowcap overlay.
 *
 * Run: node --test tests/winter-backyard-1650.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

import { EXTERIOR_STYLES, INTERIOR_STYLES, streetLook, yardLook } from '../public/js/home-styles.js?v=7a8a172f';
import {
  BACK_YARD_GROUND_Y,
  STREET_GROUND_Y,
  drawLandscape,
  stylePreviewLayout,
} from '../public/js/features/homes-feature.js?v=5ef0f02b';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

class FakeTexture {
  constructor({ source, label } = {}) {
    this.source = source || {};
    this.label = label || '';
  }
  static from(x) {
    return new FakeTexture({ label: String(x || '') });
  }
}
class TrackedSprite extends Display {
  constructor(texture) {
    super();
    this.texture = texture;
  }
}
const trackedPixi = new Proxy({ Sprite: TrackedSprite, Texture: FakeTexture }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

const SNOWCAP_RE = /^snowcap_heights_coniferous_/;
const CONIFER_TRUNK_RE = /^(?:tree|heights)_coniferous_/;

function allBuiltLooks() {
  return [
    ...EXTERIOR_STYLES.filter((r) => r.built).map((r) => ({ key: r.key, label: r.label, look: streetLook(r.key) })),
    ...INTERIOR_STYLES.filter((r) => r.built).map((r) => ({ key: `yard:${r.key}`, label: r.label, look: yardLook(r.key) })),
  ];
}

describe('#1650 winter home styles pair snowcap coniferous overlays with trunks', () => {
  const saved = {};
  before(() => {
    saved.document = globalThis.document;
    saved.PIXI = globalThis.PIXI;
    globalThis.PIXI = trackedPixi;
    globalThis.document = {
      baseURI: 'https://groddle.localhost/',
      createElement: (t) => new FakeEl(t),
      head: new FakeEl('head'),
      body: new FakeEl('body'),
      getElementById: () => null,
      querySelector: () => null,
    };
  });
  after(() => {
    globalThis.document = saved.document;
    globalThis.PIXI = saved.PIXI;
  });

  it('no built exterior or interior home style places a standalone snowcap_heights_coniferous_* overlay', () => {
    let capCount = 0;
    for (const { key, look } of allBuiltLooks()) {
      for (const [li, layer] of (look.layers || []).entries()) {
        const items = layer.items || [];
        items.forEach((it, idx) => {
          const names = [it.s, ...(it.alts || []).map((a) => a.s)];
          if (!names.some((n) => SNOWCAP_RE.test(n))) return;
          capCount += 1;
          assert.equal(it.jitter || 0, 0, `${key} layer ${li}: snowcap must not jitter independently`);
          assert.equal(it.noFlip, true, `${key} layer ${li}: snowcap must set noFlip so it cannot mirror away from its trunk`);
          const trunk = items.slice(0, idx).find((prev) => (
            CONIFER_TRUNK_RE.test(prev.s)
            && prev.scale === it.scale
            && prev.every === it.every
            && (prev.offset || 0) === (it.offset || 0)
            && (prev.jitter || 0) === 0
            && prev.noFlip === true
          ));
          assert.ok(trunk, `${key} layer ${li}: ${it.s} has no matching coniferous trunk drawn beneath it`);
        });
      }
      for (const near of look.near || []) {
        assert.ok(!SNOWCAP_RE.test(near.s), `${key} near: standalone snowcap ${near.s}`);
      }
    }
    assert.ok(capCount >= 2, `expected snowcap overlays in winter looks, found ${capCount}`);
  });

  it('Vatn Road (aranna_ext_1_high) and Tjorn Trample (aranna_int_1_hor_high) draw aligned trunk + snowcap sprites', () => {
    const cases = [
      { key: 'aranna_ext_1_high', look: streetLook('aranna_ext_1_high'), groundY: STREET_GROUND_Y },
      { key: 'aranna_int_1_hor_high', look: yardLook('aranna_int_1_hor_high'), groundY: BACK_YARD_GROUND_Y },
    ];
    for (const { key, look, groundY } of cases) {
      const root = new trackedPixi.Container();
      drawLandscape({ PIXI: trackedPixi, renderer: null }, root, look, key, {
        width: 2400,
        groundY,
        lift: groundY - 620,
      });
      const layers = root.children.filter((c) => Number.isFinite(c.parallaxF) && c.zIndex > -99);
      let checkedPairs = 0;
      look.layers.forEach((layer, li) => {
        const sprites = layers[li].children.filter((c) => typeof c.texture?.label === 'string');
        const caps = sprites.filter((spr) => spr.texture.label.includes('snowcap_heights_coniferous_1_al1'));
        const trunks = sprites.filter((spr) => spr.texture.label.includes('tree_coniferous_1'));
        if (!caps.length) return;
        assert.equal(caps.length, trunks.length, `${key} layer ${li}: every snowcap has a trunk`);
        for (const cap of caps) {
          const trunk = trunks.find((t) => Math.abs(t.x - cap.x) < 0.01);
          assert.ok(trunk, `${key} layer ${li}: snowcap at x=${cap.x} has no trunk at the same x`);
          // Trunk is drawn before (behind) the snowcap, both unflipped.
          assert.ok(sprites.indexOf(trunk) < sprites.indexOf(cap), `${key} layer ${li}: trunk must draw behind snowcap`);
          assert.ok(trunk.scale.x > 0 && cap.scale.x > 0, `${key} layer ${li}: trunk and snowcap must match orientation`);
          // Snowcap sits over the pine boughs: its top is just below the tree's top, and its bottom leaves the bare trunk exposed (~14%).
          const trunkTop = trunk.y - trunk.height;
          const capTop = cap.y;
          const capBottom = cap.y + cap.height;
          const topGap = capTop - trunkTop;
          const trunkExposed = (trunk.y - capBottom) / trunk.height;
          assert.ok(topGap >= -4 && topGap <= 8, `${key} layer ${li}: snowcap top gap ${topGap.toFixed(1)} px`);
          assert.ok(trunkExposed >= 0.12 && trunkExposed <= 0.16, `${key} layer ${li}: bare trunk fraction ${trunkExposed.toFixed(3)}`);
          checkedPairs += 1;
        }
      });
      assert.ok(checkedPairs >= 4, `${key}: checked ${checkedPairs} aligned snow-capped pines`);

      // Style preview tile must never draw a bare snowcap without its trunk.
      const { parts } = stylePreviewLayout(look);
      assert.ok(!parts.some((p) => p.s && SNOWCAP_RE.test(p.s)), `${key}: stylePreviewLayout must not pick bare snowcap`);
      assert.ok(parts.some((p) => p.s === 'tree_coniferous_1'), `${key}: stylePreviewLayout draws tree_coniferous_1`);
    }
  });
});

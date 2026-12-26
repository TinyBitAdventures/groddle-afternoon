/**
 * #1664 Vada Widens (GHV140E5N352BGF, flask, Root R22): wide-viewport parallax ground deco gap.
 *
 * In the 1x layers (`new asset mg` z=-1 + `middleplus` z=1), the curved top-left corner of
 * `z=17 dirt_horizon` (x=3518, y=931, 1080x97) leaves a transparent wedge at
 * x=[3020..3097], y=[838..851] right at flask's feet (x=3053, y=836). Behind it, `bg_1`
 * (w=5400, z=-3) has an empty 63 px strip across y=[759..822] and nothing left of
 * `z=26 dirt_horizon` (x=[2643..3555], y=[822..904]) down to y=907.
 *
 * At Glitch's 1000 px viewport width, by the time `bg_1` slid `z=26 dirt_horizon` past
 * worldX=3020, the wedge had scrolled off the left edge. On wide viewports (vpW >= 1280, e.g.
 * flask's vpW=1660), when camCenter=3500..3900, bright yellow sky (#FFDE59) showed through the
 * dirt. `STREET_FIXES.GHV140E5N352BGF` adds a backing `dirt_horizon` (1080x97) at z=-1 in
 * `new asset mg` (`T_1308589170049`, w=6000) so the wedge is sealed at every camera angle.
 *
 * Run: node --test tests/vada-widens-gap-1664.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyStreetFixes, streetFixFor } from '../public/js/street-fixes.js?v=b0d20c64';
import { streetFixesFeature } from '../public/js/features/street-fixes-feature.js?v=f0acce22';
import { parallaxLayerOffset } from '../public/js/street-render.js?v=685672a8';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TSID = 'GHV140E5N352BGF';
const loadStreet = () => JSON.parse(readFileSync(join(root, `public/assets/streets/${TSID}.json`), 'utf8'));

// Exact reported transparent wedge and generous surrounding verification box in 1x screen coords.
const WEDGE = { x0: 3020, x1: 3097, y0: 838, y1: 851 };
const MARGIN_BOX = { x0: 3000, x1: 3120, y0: 825, y1: 865 };

/**
 * Guaranteed-solid (alpha === 255) interior of a `dirt_horizon` deco (1080x97):
 * `dirt_horizon.webp` tapers along its top 24 px and outer ~40 px left/right and bottom ~8 px;
 * inside [x - w/2 + 40 .. x + w/2 - 40, y - h + 24 .. y - 8] every pixel is 100% opaque.
 */
function dirtHorizonSolidBox(deco, offsetX = 0) {
  const sx = deco.w / 1080;
  const sy = deco.h / 97;
  return {
    x0: deco.x - deco.w / 2 + 40 * sx + offsetX,
    x1: deco.x + deco.w / 2 - 40 * sx + offsetX,
    y0: deco.y - deco.h + 24 * sy,
    y1: deco.y - 8 * sy,
  };
}

function covers(box, target) {
  return box.x0 <= target.x0 && box.x1 >= target.x1 && box.y0 <= target.y0 && box.y1 >= target.y1;
}

describe('#1664 Vada Widens: wide-viewport parallax ground deco gap', () => {
  it('reproduces the unpatched wide-viewport bg_1 exposure math at vpW=1660 (and not at Glitch vpW=1000)', () => {
    const s = loadStreet();
    const W = s.bounds.r - s.bounds.l;
    const H = s.bounds.b - s.bounds.t;
    assert.equal(W, 6000);
    assert.equal(H, 1000);

    const bg1 = s.layers.find((l) => l.id === 'bg_1');
    assert.ok(bg1 && bg1.w === 5400);
    // In bg_1, z=26 dirt_horizon covers [2643..3555, 822..904]; nothing left of x=2643 covers y=838..851.
    const bg1Dirt26 = bg1.decos.find((d) => d.z === 26 && d.sprite === 'dirt_horizon');
    assert.ok(bg1Dirt26);
    const bg1LeftEdge = bg1Dirt26.x - bg1Dirt26.w / 2;
    assert.equal(bg1LeftEdge, 2643);

    const exposedCams = (vpW) => {
      const hits = [];
      for (let camCenter = vpW / 2; camCenter <= W - vpW / 2; camCenter += 10) {
        const camX = camCenter - vpW / 2;
        const wedgeVisible = WEDGE.x1 > camX && WEDGE.x0 < camX + vpW;
        if (!wedgeVisible) continue;
        const offX = parallaxLayerOffset({ w: bg1.w, h: bg1.h, far: true }, camX, 0, vpW, 880, W, H, NaN, 0).x;
        // Once bg_1's z=26 left edge slides right past WEDGE.x0, sky shows through the left side of the wedge.
        if (bg1LeftEdge + offX > WEDGE.x0 + 4) hits.push(camCenter);
      }
      return hits;
    };

    assert.deepEqual(exposedCams(1000), [], 'Glitch 1000 px viewport never exposes the wedge');
    const wideHits = exposedCams(1660);
    assert.ok(wideHits.length > 20, `expected wide-viewport exposure at vpW=1660, got ${wideHits.length}`);
    assert.ok(wideHits.some((c) => c >= 3500 && c <= 3900), `expected exposure in camCenter 3500..3900: ${wideHits[0]}..${wideHits.at(-1)}`);
  });

  it('keeps the source street JSON untouched and adds the backing dirt_horizon to new asset mg on prepareStreet', () => {
    const raw = loadStreet();
    const namgRaw = raw.layers.find((l) => l.id === 'T_1308589170049');
    assert.ok(namgRaw && namgRaw.name === 'new asset mg');
    assert.ok(!namgRaw.decos.some((d) => d.id === 'fix_1664_vada_ground_backing'), 'source JSON stays untouched');

    assert.ok(streetFixFor(TSID), 'Vada Widens registered in STREET_FIXES');
    streetFixesFeature.prepareStreet(raw);
    const backing = namgRaw.decos.find((d) => d.id === 'fix_1664_vada_ground_backing');
    assert.ok(backing, 'backing deco added to new asset mg');
    assert.equal(backing.sprite, 'dirt_horizon');
    assert.equal(backing.layer, undefined, 'routing layer field stripped from deco');
    assert.ok(backing.z < Math.min(...namgRaw.decos.filter((d) => d !== backing).map((d) => d.z)), 'backing sits strictly behind all existing new asset mg decos');
    assert.equal(applyStreetFixes(raw), 0, 'idempotent on second apply');
  });

  it('covers the wedge [3020..3097, 838..851] and margin [3000..3120, 825..865] at every viewport width and camera angle', () => {
    const s = loadStreet();
    const W = s.bounds.r - s.bounds.l;
    const H = s.bounds.b - s.bounds.t;
    assert.equal(applyStreetFixes(s), 1);

    const namg = s.layers.find((l) => l.id === 'T_1308589170049');
    const backing = namg.decos.find((d) => d.id === 'fix_1664_vada_ground_backing');
    assert.ok(backing);

    for (const vpW of [1000, 1280, 1660, 1920]) {
      for (const reach of [0, 322]) {
        const minCenter = vpW / 2;
        const maxCenter = W - vpW / 2 + reach;
        for (let camCenter = minCenter; camCenter <= maxCenter; camCenter += 25) {
          const camX = camCenter - vpW / 2;
          const offX = parallaxLayerOffset({ w: namg.w, h: namg.h, far: true }, camX, 0, vpW, 880, W, H, NaN, reach).x;
          assert.ok(Math.abs(offX) < 1e-9, `1x layer new asset mg has zero parallax shift (vpW=${vpW}, camCenter=${camCenter}, offX=${offX})`);
          const solid = dirtHorizonSolidBox(backing, offX);
          assert.ok(
            covers(solid, WEDGE),
            `vpW=${vpW} reach=${reach} camCenter=${camCenter}: backing ${JSON.stringify(solid)} must cover wedge ${JSON.stringify(WEDGE)}`,
          );
          assert.ok(
            covers(solid, MARGIN_BOX),
            `vpW=${vpW} reach=${reach} camCenter=${camCenter}: backing ${JSON.stringify(solid)} must cover margin ${JSON.stringify(MARGIN_BOX)}`,
          );
        }
      }
    }

    // Explicit dense check over flask's reported sweep (vpW=1660, camCenter=2500..4200, step 5).
    for (let camCenter = 2500; camCenter <= 4200; camCenter += 5) {
      const camX = camCenter - 1660 / 2;
      const offX = parallaxLayerOffset({ w: namg.w, h: namg.h, far: true }, camX, 0, 1660, 880, W, H, NaN, 0).x;
      assert.ok(covers(dirtHorizonSolidBox(backing, offX), WEDGE), `camCenter=${camCenter}`);
    }
  });
});

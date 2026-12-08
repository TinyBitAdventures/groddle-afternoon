/**
 * #800 (Sylvan Grove, 1687 x 967, Original zoom): in Modern on a computer the street's front layers
 * (foreground and middleplus) ended 25.7 world px over the street's bottom and covered feet and
 * patches. The parallax slide counted the camera as at the bottom only at streetH - LOCATION_VIEW_H,
 * but since G1157 a computer's camera stops higher, over the pack row's measured cover (Modern's row
 * is 63 CSS px), so the slide never finished. It now ends at the camera's lowest y, as Glitch's
 * LocationRenderer.as recomputeParallax ended it at loc.b - vp_h (CameraMan.as bounds the camera there).
 * Numbers from the live game: Modern vpH 441, scale 1.687, cover 63; Classic vpH 600, scale 1.253, cover 164.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parallaxLayerOffset, parallaxSlideEndY } from '../public/js/street-render.js?v=ca936063';
import { phoneGroundWorldHeight, reachableFloorY, sceneBottomLine } from '../public/js/location-view.js?v=07597f37';
import { cameraWorldHeightForGround, MIN_GROUND_CLEARANCE } from '../public/js/movement.js?v=aed0c7e6';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PACK = 132;
const VIEWS = {
  modern: { vpH: 441, scale: 1.687, coverCss: 63 },
  classic: { vpH: 600, scale: 1.253, coverCss: 164 },
};

/** game.js activeCameraWorldHeight on a computer (computerGroundBottom = sceneBottomLine - 1), less the view: parallaxLowestY. */
function lowestCamY({ worldH, line, floorY, deepest }, { vpH, scale, coverCss }) {
  const world = cameraWorldHeightForGround(worldH, deepest, vpH, 0.75);
  const ground = phoneGroundWorldHeight({ worldHeight: world, groundLine: line, floorY, packReserve: PACK, packCoverCss: coverCss, scale, clearance: MIN_GROUND_CLEARANCE });
  return Math.max(0, ground - vpH);
}

describe("front layers meet the street's bottom with the camera at its lowest (#800)", () => {
  const W = 6000, H = 1000;
  const FRONTS = [{ id: 'foreground', w: 6500, h: 850 }, { id: 'middleplus', w: 6000, h: 850 }];
  const sylvan = { worldH: H, line: 999, floorY: 972, deepest: 972 };

  for (const [ui, view] of Object.entries(VIEWS)) {
    it(`${ui}: Sylvan Grove's foreground and middleplus end on the street's bottom`, () => {
      const camY = lowestCamY(sylvan, view);
      for (const layer of FRONTS) {
        const at = parallaxLayerOffset(layer, 3000, camY, 1000, view.vpH, W, H, camY);
        assert.ok(Math.abs(at.y + layer.h - H) <= 1, `${layer.id} bottom at ${(at.y + layer.h).toFixed(1)} (camY ${camY.toFixed(1)})`);
      }
    });
  }

  it('Modern on Sylvan Grove was 25.7 px short before: the old slide end is streetH - vpH', () => {
    const camY = lowestCamY(sylvan, VIEWS.modern);
    const old = parallaxLayerOffset(FRONTS[0], 3000, camY, 1000, VIEWS.modern.vpH, W, H);
    assert.ok(H - (old.y + FRONTS[0].h) > 20, 'without the camera\'s lowest y the layer ends short');
  });

  it('without a lowest y (a phone, a pinned view) every offset is what it was', () => {
    for (const camY of [-50, 0, 120, 400, 559, 800]) {
      for (const layer of [...FRONTS, { w: 5000, h: 1000 }, { w: 4800, h: 1200 }]) {
        const a = parallaxLayerOffset(layer, 1200, camY, 1000, 441, W, H);
        const b = parallaxLayerOffset(layer, 1200, camY, 1000, 441, W, H, NaN);
        assert.deepEqual(a, b);
      }
    }
    assert.equal(parallaxSlideEndY(559, NaN), 559);
    assert.equal(parallaxSlideEndY(559, 0), 559);
    assert.equal(parallaxSlideEndY(559, 700), 559, 'a camera that goes lower holds the layers at the bottom as before (#483)');
    assert.equal(parallaxSlideEndY(559, 464.1), 464.1);
  });

  it('the slide still starts at the street\'s top and holds past its ends', () => {
    const layer = FRONTS[0];
    assert.equal(parallaxLayerOffset(layer, 0, 0, 1000, 441, W, H, 464).y, 0);
    assert.equal(parallaxLayerOffset(layer, 0, -30, 1000, 441, W, H, 464).y, 0);
    assert.equal(parallaxLayerOffset(layer, 0, 600, 1000, 441, W, H, 464).y, H - layer.h);
  });

  it('every street: at the camera\'s lowest y, each front layer\'s bottom is within 1 px of the street\'s bottom', () => {
    const dir = join(root, 'public', 'assets', 'streets');
    const misses = [];
    let checked = 0;
    for (const f of readdirSync(dir).filter((n) => /^G[A-Z0-9]+\.json$/.test(n))) {
      const street = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      if (!street.bounds || !Array.isArray(street.layers)) continue;
      const H2 = street.bounds.b - street.bounds.t;
      const W2 = street.bounds.r - street.bounds.l;
      const fronts = street.layers.filter((l) => l.name !== 'middleground' && Number(l.z) > 0 && l.w > 0 && l.h > 0);
      if (!fronts.length) continue;
      const platforms = (street.platforms || []).map((p) => ({ ...p, y1: p.y1 - street.bounds.t, y2: p.y2 - street.bounds.t, x1: p.x1 - street.bounds.l, x2: p.x2 - street.bounds.l }));
      const deepest = platforms.reduce((d, p) => Math.max(d, p.y1 || 0, p.y2 || 0), 0);
      const scene = {
        worldH: H2,
        line: sceneBottomLine({ sourceWorldH: H2, worldH: H2, street: { tsid: street.tsid } }) - 1,
        floorY: reachableFloorY(platforms, 0, W2),
        deepest,
      };
      for (const [ui, view] of Object.entries(VIEWS)) {
        if (H2 - view.vpH <= 0) continue; // no slide on a street no taller than the view
        const camY = lowestCamY(scene, view);
        for (const layer of fronts) {
          checked++;
          const at = parallaxLayerOffset(layer, 0, camY, 1000, view.vpH, W2, H2, camY);
          const miss = at.y + layer.h - H2;
          if (Math.abs(miss) > 1) misses.push(`${street.tsid} ${ui} ${layer.name}: ${miss.toFixed(1)}`);
        }
      }
    }
    assert.ok(checked > 100, `checked ${checked} layers`);
    assert.deepEqual(misses, []);
  });

  it('game.js ends the slide at the camera\'s lowest y on a computer only', () => {
    const game = readFileSync(join(root, 'public', 'game.js'), 'utf8');
    const fn = game.slice(game.indexOf('function parallaxLowestY()'), game.indexOf('\n}\n', game.indexOf('function parallaxLowestY()')));
    assert.match(fn, /if \(TOUCH_PHONE \|\| PINNED_VIEW_H > 0 \|\| !bgLayer\) return NaN;/);
    // #990: Camera Mode looking down lets the slide reach the scene's bottom (cameraModeWorldHeight).
    assert.match(fn, /cameraModeWorldHeight\(activeCameraWorldHeight\(streetCameraAnchor\(\)\)\) - LOCATION_VIEW_H/);
    const calls = game.match(/bgLayer\?\.updateParallax\?\.\(-world\.x, -world\.y, VIEW_W, LOCATION_VIEW_H, VIEW_H, parallaxSnap\(\), parallaxLowestY\(\), parallaxReach\(\)\);/g) || [];
    assert.equal(calls.length, 2);
  });
});

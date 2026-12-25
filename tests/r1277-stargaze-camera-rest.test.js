/**
 * #1277 sibling: the rooftop stargazer's look (js/rooftop.js stargazeLookFor) had the Glitchmas tree's shape.
 * It read how low the feet stand from the camera as it is now, which is still easing toward the look, so
 * where the feet-keep limit binds (a short view) the look and the camera chased each other: a 2 px bob,
 * found with this model of game.js's camera step (cameraTargetY + easeCameraAxis) on the real modules.
 * The look now takes the engine's anchor (engine.cameraAnchorY) and top (engine.cameraTopY).
 * The tree's own check runs in Chrome: tests/r1277-tree-camera-rest-browser.test.js.
 * Run: node --test tests/r1277-stargaze-camera-rest.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { STARGAZE, easeLook, stargazeLookFor } from '../public/js/rooftop.js?v=b2264ed0';
import { easeCameraAxis } from '../public/js/camera-feel.js?v=b4da5b89';
import { cameraTargetY, dampingAlpha } from '../public/js/movement.js?v=9e4bf130';

const root = join(import.meta.dirname, '..');

/** The camera's travel over the last 5 s of 20 s standing still on a roof, the look fed as rooftop-feature does. */
function settle({ viewH, res, feetY, anchor = 0.6, worldH = 3000 }) {
  let camY = cameraTargetY(feetY, worldH, viewH, anchor, 0);
  let rest = { rest: false, dir: 0 };
  let look = 0;
  const ys = [];
  for (let f = 0; f < 1200; f++) {
    look = easeLook(look, stargazeLookFor({ camY, camH: viewH, feetY, look, anchorY: viewH * anchor, topY: 0 }), 16);
    rest = easeCameraAxis(camY, cameraTargetY(feetY + look, worldH, viewH, anchor, 0), dampingAlpha(0.12, 1), res, rest);
    camY = rest.value;
    ys.push(camY);
  }
  const tail = ys.slice(-300);
  return { span: Math.max(...tail) - Math.min(...tail), look };
}

describe('#1277 the stargazer\'s camera comes to rest', () => {
  it('where the feet-keep limit binds, the camera holds still once the look settles', () => {
    for (const viewH of [560, 640, 727]) {
      for (const res of [1, 1.45, 2]) {
        for (let feetY = 1500; feetY < 1503; feetY += 0.13) {
          const r = settle({ viewH, res, feetY });
          assert.ok(r.span < 0.25, `view ${viewH} res ${res} feet ${feetY.toFixed(2)}: moved ${r.span.toFixed(2)} px (look ${r.look})`);
        }
      }
    }
  });

  it('the look from the engine: the feet kept feetKeep over the view\'s bottom, or the full look by the street\'s top', () => {
    // 560 high, the feet 336 under the top: 0.12 of 560 over the bottom allows 336 - 492.8 = -156.8.
    assert.equal(stargazeLookFor({ camH: 560, feetY: 1500, anchorY: 336, topY: 0 }), -157);
    // Whatever the camera shows now, the answer is the same.
    assert.equal(stargazeLookFor({ camY: 1100, camH: 560, feetY: 1500, look: -80, anchorY: 336, topY: 0 }), -157);
    // A tall view: the full look.
    assert.equal(stargazeLookFor({ camH: 1000, feetY: 1500, anchorY: 600, topY: 0 }), STARGAZE.lookUp);
    // Near the street's top the camera stops before the feet get low: the full look.
    assert.equal(stargazeLookFor({ camH: 560, feetY: 400, anchorY: 336, topY: 0 }), STARGAZE.lookUp);
  });

  it('rooftop-feature hands it the engine\'s anchor and top, which game.js gives', () => {
    const feat = readFileSync(join(root, 'public/js/features/rooftop-feature.js'), 'utf8');
    assert.match(feat, /stargazeLookFor\(\{[^}]*anchorY: engine\.cameraAnchorY, topY: engine\.cameraTopY \}\)/);
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /get cameraAnchorY\(\) \{\s*return LOCATION_VIEW_H \* streetCameraAnchor\(\);/);
    assert.match(game, /get cameraTopY\(\) \{\s*return -cameraTopLimit\(\);/);
    const tree = readFileSync(join(root, 'public/js/features/glitchmas-tree-feature.js'), 'utf8');
    assert.match(tree, /const engineAnchor = Number\(engine\.cameraAnchorY\);/);
    assert.doesNotMatch(tree, /feetBase = p\.y \+/, 'never measured from the easing camera');
  });
});

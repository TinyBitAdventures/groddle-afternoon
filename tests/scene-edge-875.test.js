/**
 * #875 (desktop 1440x727, Modern): Bureaucratic Hall's far right showed light blue on screen and black
 * in the report's picture. A hall is a feature scene (engine.enterScene), and the camera keeps a
 * street's framing there, its right end left of the Social drawer (syncCameraSafeArea, at most 0.42 of
 * the view), so the view ran past the hall's 2212 px end around the drawer. Streets mirror their
 * art there (street-render attachEdgeMirrors, G582); scenes drew nothing, so the renderer's clear
 * colour (STAGE_CLEAR 0x8ec8e8) showed, and the report's read-back (transparent there) made a JPEG
 * with no fill: black.
 *   1. The report's picture goes over the colour the screen clears to (filledCanvas, encodePicture).
 *   2. Scenes get the streets' edge treatment: the scene's right end mirrored past it
 *      (game.js syncSceneEdgeMirror), keeping Glitch's framing (TSMainView.as loc_vp_w: the view
 *      ended beside the right column, the location's end always in sight, nothing past it shown).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as report from '../public/js/features/bug-report-feature.js?v=0abe2ad7';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const fn = (name) => {
  const start = game.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return game.slice(start, game.indexOf('\n}\n', start));
};

/** A 2D canvas that records what is drawn on it, in order. */
function recordingDoc() {
  const made = [];
  return {
    made,
    createElement() {
      const ops = [];
      const ctx = {
        set fillStyle(v) { ops.push(['fillStyle', v]); },
        fillRect: (...a) => ops.push(['fillRect', ...a]),
        drawImage: (img) => ops.push(['drawImage', img]),
        set imageSmoothingEnabled(v) {},
        set imageSmoothingQuality(v) {},
      };
      const c = { width: 0, height: 0, ops, getContext: () => ctx, toDataURL: () => 'data:image/jpeg;base64,AAAA' };
      made.push(c);
      return c;
    },
  };
}

describe('#875 the report picture shows what the screen shows past a scene\'s end', () => {
  it('fills the stage\'s clear colour behind the read-back before the JPEG', () => {
    assert.equal(typeof report.filledCanvas, 'function');
    const doc = recordingDoc();
    const frame = { width: 1440, height: 727, stageFill: '#8ec8e8' };
    const out = report.filledCanvas(frame, doc);
    assert.notEqual(out, frame);
    assert.deepEqual(out.ops.slice(0, 2), [['fillStyle', '#8ec8e8'], ['fillRect', 0, 0, 1440, 727]]);
    assert.deepEqual(out.ops[2], ['drawImage', frame]);
    // A frame with no fill named is used as it is.
    const bare = { width: 10, height: 10 };
    assert.equal(report.filledCanvas(bare, doc), bare);
  });

  it('the location-view picture is filled with that colour too, not white', () => {
    const doc = recordingDoc();
    const pic = report.encodePicture({ width: 1440, height: 727, stageFill: '#8ec8e8' }, doc);
    assert.ok(pic);
    assert.deepEqual(doc.made[0].ops[0], ['fillStyle', '#8ec8e8']);
  });

  it('the picture with the UI is made from the filled canvas', () => {
    const src = readFileSync(join(root, 'public/js/features/bug-report-feature.js'), 'utf8');
    assert.match(src, /const worldUrl = filledCanvas\(world, doc\)\.toDataURL\('image\/jpeg', 0\.92\);/);
    // engine.snapshotCanvas names the colour the renderer clears to.
    const snap = game.slice(game.indexOf('  snapshotCanvas({ width = VIEW_W } = {}) {'), game.indexOf('  setStageDock('));
    assert.match(snap, /canvas\.stageFill = app\.renderer\.background\?\.color\?\.toHex\?\.\(\)/);
  });
});

describe('#875 a scene\'s right end carries on where the view shows past it, as a street\'s does', () => {
  it('runs every frame for any scene enterScene made, once the camera shows past the end', () => {
    assert.match(fn('followDrawerInset'), /syncSceneEdgeMirror\(\);/);
    const sync = fn('syncSceneEdgeMirror');
    assert.match(sync, /engine\.inScene\?\.\(\)/);
    assert.match(sync, /cameraRightInset > 0/);
    assert.match(sync, /-world\.x \+ VIEW_W <= WORLD_W \+ 0\.5/);
    // A scene left (a street or another scene loaded) drops its strip.
    assert.match(sync, /sceneMirror\.bg !== bgLayer/);
  });

  it('draws one column of the scene just inside its end on past it, just above the background', () => {
    // Root R34 (edge1201): a flipped copy of the end drew Bureaucratic Hall's cabinets twice; the
    // band is the wall and floor only (tests/scene-edge-band.test.js).
    const build = fn('buildSceneEdgeMirror');
    assert.match(build, /PIXI\.RenderTexture\.create\(\{ width: 1, height, resolution \}\)/);
    assert.match(build, /new PIXI\.Matrix\(1, 0, 0, 1, -sx, 0\)/);
    assert.doesNotMatch(build, /scale\.x = -1/);
    assert.match(build, /sprite\.position\.set\(bg\.x \+ sx, bg\.y\);/);
    assert.match(build, /sprite\.width = WORLD_W \+ width - sx;/);
    assert.match(build, /world\.addChildAt\(sprite, world\.getChildIndex\(bg\) \+ 1\);/);
    // A scene that draws its own art that far past its end (a house's outer wall) is left alone.
    assert.match(build, /right >= WORLD_W \+ width - 1/);
  });
});

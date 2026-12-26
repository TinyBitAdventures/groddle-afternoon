/**
 * G1166 (#621, #622: an iPad-class Apple GPU whose report said "restores 2"): what a lost and
 * restored WebGL context must draw again, and what a report says about it. A restored context
 * gives every render texture back empty. Reproduced in Chrome with WEBGL_lose_context (two
 * restores): the edge mirrors and the ground skirt stayed empty (tests/edge-mirror.test.js,
 * tests/textures.test.js), and so did every cacheAsTexture picture: a signpost's number keys (canvas
 * textures since #1030, which upload themselves again).
 * The skin and the rocks were not reproduced, so the report's device line now also counts the
 * bakes the last restore dropped and the destroyed-texture draws since it.
 * Run: node --test tests/g1166-context-restore.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderProbeLine } from '../public/js/render-probe.js?v=a3ce655a';
import { reportContext } from '../public/js/features/bug-report-feature.js?v=8d8709a8';

const PUBLIC = join(import.meta.dirname, '..', 'public');
const read = (p) => readFileSync(join(PUBLIC, p), 'utf8');

// #1030 (R66): nothing is drawn through cacheAsTexture any more (the key caps and the job "!" are canvas
// textures, which upload themselves again), so a restore has no cached picture to mark (redrawCachedTextures
// is gone).
describe('G1166 no cached pictures to draw again after a restored context', () => {
  it('no module bakes with cacheAsTexture; game.js no longer marks any on restore', () => {
    const game = read('game.js');
    assert.doesNotMatch(game, /redrawCachedTextures|\.cacheAsTexture\(/);
    assert.doesNotMatch(read('js/pixi-fixes.js'), /export function redrawCachedTextures/);
    // #1000: the one restore path for every backend (js/graphics-loss.js watchGraphicsLoss).
    assert.match(game, /watchGraphicsLoss\(\{[\s\S]{0,900}onRestored: \(\) => \{[\s\S]{0,700}bgLayer\?\.dropBakes\?\.\(\)/);
  });
});

describe('G1166 a report says what the last restore dropped and what drew as nothing since', () => {
  const probe = { ok: true, plain: true, maxTexture: 16384, maxRenderbuffer: 16384, api: 'webgl2', gl: 'Apple GPU' };

  it('adds the dropped bakes and the dead draws once there was a restore', () => {
    assert.equal(
      renderProbeLine(probe, { resolution: 2.35, restores: 2, dropped: 25, dead: 3 }),
      'rt ok (plain ok) · res 2.35 · tex 16384 · rb 16384 · restores 2 · bakes dropped 25 · dead draws 3 · webgl2 · Apple GPU',
    );
    // No restore: the line as before, unless something destroyed was drawn (since boot).
    assert.equal(renderProbeLine(probe, { resolution: 2, restores: 0, dropped: 9 }), 'rt ok (plain ok) · res 2 · tex 16384 · rb 16384 · restores 0 · webgl2 · Apple GPU');
    assert.equal(renderProbeLine(probe, { resolution: 2, restores: 0, dead: 4 }), 'rt ok (plain ok) · res 2 · tex 16384 · rb 16384 · restores 0 · dead draws 4 · webgl2 · Apple GPU');
    assert.ok(renderProbeLine({ ...probe, gl: 'x'.repeat(400) }, { restores: 9, dropped: 99999, dead: 99999 }).length <= 200);
  });

  it('rides in the report context as the gpu line', () => {
    const line = renderProbeLine(probe, { resolution: 2.35, restores: 2, dropped: 25, dead: 0 });
    const ctx = reportContext({ renderProbeLine: () => line, renderProbe: probe }, [], {});
    assert.match(ctx.gpu, /restores 2 · bakes dropped 25 · dead draws 0/);
  });

  it('game.js counts the draws since the last restore and the drops of that restore', () => {
    const game = read('game.js');
    // The guard's count is the game's, not the boot block's own.
    assert.match(game, /\nlet destroyedDraws = 0;\nlet destroyedDrawsAtRestore = 0;\nlet contextBakesDropped = 0;/);
    // A player (12-05): and the losses (js/renderer-fallback.js createContextLossWatch).
    assert.match(game, /return \{ restores: contextRestores, dropped: contextBakesDropped, dead: destroyedDraws - destroyedDrawsAtRestore, \.\.\.\(contextLossWatch\?\.counts\(\) \|\| \{\}\) \};/);
    assert.match(game, /onDestroyed: \(source\) => \{\s*destroyedDraws \+= 1;/);
    assert.match(game, /contextRestores \+= 1;[\s\S]{0,120}destroyedDrawsAtRestore = destroyedDraws;/);
    assert.match(game, /const dropped = bgLayer\?\.dropBakes\?\.\(\) \?\? 0;\s*contextBakesDropped = dropped;/);
    assert.equal((game.match(/renderProbeLine\(renderProbe, \{ resolution: app\??\.renderer\?\.resolution, (?:fps: [^{}]*? \|\| null, )?\.\.\.contextLossCounts\(\), motion: motionPreference\(\) \}\)/g) || []).length, 2);
  });
});

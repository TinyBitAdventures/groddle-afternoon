/**
 * Faereluth (Intel UHD, 12-05): the game's graphics went mid-session and never came back, with no word: nothing
 * but Pixi listened for webglcontextlost, and js/renderer-fallback.js spoke only at boot. Now a loss not restored
 * within 3 s gets a plain notice with a Reload button (both skins, the backup-renderer notice's style), and the
 * report's render-probe line says "lost N (not back)". Fails on main 233abe6ff46 (no watch, no "lost" in the line).
 * The browser part: scratchpad fix1205b/loss2.mjs (WEBGL_lose_context on Kobbaya Shii, Chrome, Modern and Classic).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as fallback from '../public/js/renderer-fallback.js?v=513c86be';
import { renderProbeLine } from '../public/js/render-probe.js?v=e70ad15f';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

/** Timers the test moves by hand. */
function fakeTimers() {
  let now = 0;
  let next = 1;
  const due = new Map();
  return {
    setTimeout: (fn, ms) => (due.set(next, { fn, at: now + ms }), next++),
    clearTimeout: (id) => due.delete(id),
    advance(ms) {
      now += ms;
      for (const [id, t] of [...due]) if (t.at <= now) (due.delete(id), t.fn());
    },
  };
}

describe('a lost WebGL context that does not come back says so', () => {
  it('the watch: a loss restored within 3 s says nothing; one not back says so once, with a Reload button', () => {
    assert.equal(typeof fallback.createContextLossWatch, 'function', 'renderer-fallback.js createContextLossWatch');
    const timers = fakeTimers();
    let stuck = 0;
    let back = 0;
    const w = fallback.createContextLossWatch({ timers, onStuck: () => stuck++, onBack: () => back++ });
    w.lost();
    timers.advance(1000);
    w.restored();
    timers.advance(5000);
    assert.deepEqual([stuck, back, w.counts()], [0, 0, { lost: 1, stuck: false }], 'Pixi got it back: no notice');
    w.lost();
    timers.advance(2999);
    assert.equal(stuck, 0);
    timers.advance(1);
    assert.deepEqual([stuck, w.counts()], [1, { lost: 2, stuck: true }]);
    timers.advance(60_000);
    assert.equal(stuck, 1, 'once per loss');
    w.restored();
    assert.deepEqual([back, w.counts().stuck], [1, false]);
    assert.equal(fallback.CONTEXT_LOST_WAIT_MS, 3000);
    const html = fallback.contextLostHtml();
    assert.match(html, /<button type="button" class="renderer-fallback-close context-lost-reload">Reload<\/button>/, 'the backup-renderer notice\'s button style, both skins');
    assert.ok(html.includes(fallback.CONTEXT_LOST_TEXT));
    assert.doesNotMatch(fallback.CONTEXT_LOST_TEXT, /—/);
  });

  it('the report\'s render-probe line records the losses, and "(not back)" while one is', () => {
    const probe = { ok: true, plain: true, resolution: 1, api: 'webgl2' };
    assert.doesNotMatch(renderProbeLine(probe, { restores: 0 }), /lost/);
    assert.match(renderProbeLine(probe, { restores: 1, lost: 2, stuck: true }), /lost 2 \(not back\) · restores 1/);
    assert.match(renderProbeLine(probe, { restores: 2, lost: 2, stuck: false }), /lost 2 · restores 2/);
  });

  it('game.js listens for webglcontextlost, feeds the watch to the report line, and reloads on the button', () => {
    const game = read('public/game.js');
    // #1000: every backend's loss lands here (js/graphics-loss.js watchGraphicsLoss), not only WebGL's.
    assert.match(game, /onLost: \(\) => \{\n\s*contextLossWatch\.lost\(\);/);
    assert.match(game, /onRestored: \(\) => \{\n\s*contextLossWatch\.restored\(\);/);
    assert.match(game, /function contextLossCounts\(\) \{\n\s*return \{[^\n]*\.\.\.\(contextLossWatch\?\.counts\(\) \|\| \{\}\) \};/);
    assert.match(game, /closest\?\.\('\.context-lost-reload'\)\) location\.reload\(\)/);
    assert.match(game, /notify\.notice\(CONTEXT_LOST_TEXT, \{ ms: RENDERER_FALLBACK_MS, html: contextLostHtml\(\), log: false \}\)/);
    assert.match(game, /onBack: \(\) => \{\n\s*if \(contextLostNotice\?\.id\) notify\.dismiss\(contextLostNotice\.id\);/, 'back after all: the notice goes');
  });
});

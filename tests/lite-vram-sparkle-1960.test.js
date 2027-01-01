/**
 * #1960 (Rascalmom iPad party OOM) & W192 (Amythien Sparkle Powder 79-frame SVG OOM reload):
 * - Lite mode skips sharp decos (WebP & unbounded SVG), vector clips, @4x/@5x dense sprites, and SVG overlays.
 * - playWindowOverlay rejects full-screen multi-frame SVG pre-decode past WINDOW_VECTOR_BUDGET_BYTES (64 MB)
 *   so overlay_sparkle_powder never spikes 0.5-2.0 GB of bitmap RAM: its stars are filled from their outlines (W520),
 *   its 418 KB WebP sheet only when those cannot be had.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { denseSprite, setDenseSpritesOff } from '../public/js/sprite-dense.js?v=c985ae8e';
import {
  WINDOW_VECTOR_BUDGET_BYTES,
  setVectorOverlaysOff,
  vectorDensity,
  vectorFitsWindowBudget,
  vectorOverlaysDisabled,
} from '../public/js/overlay-art.js?v=1b604155';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const more = JSON.parse(readFileSync(join(root, 'public/assets/sprites/overlays/overlays-more.json'), 'utf8'));

describe('#1960 & W192: Lite-mode VRAM & Sparkle Powder window overlay budget', () => {
  afterEach(() => {
    setDenseSpritesOff(false);
    setVectorOverlaysOff(false);
  });

  it('denseSprite returns null when Lite mode disables dense @4x/@5x sheets', () => {
    const orb = 'assets/sprites/meditation/focusing_orb-tool.webp';
    assert.ok(denseSprite(orb, 2), 'enabled off Lite mode');
    setDenseSpritesOff(true);
    assert.equal(denseSprite(orb, 2), null, 'disabled in Lite mode');
  });

  it('vectorOverlaysOff suppresses SVG overlay pre-decode in Lite/Safe mode', () => {
    const countdown = more['321_countdown'];
    assert.ok(vectorDensity(countdown, 2.5) > 0);
    setVectorOverlaysOff(true);
    assert.equal(vectorOverlaysDisabled(), true);
    assert.equal(vectorDensity(countdown, 2.5), 0);
  });

  it('overlay_sparkle_powder exceeds WINDOW_VECTOR_BUDGET_BYTES while compact window overlays stay vector', () => {
    const sparkle = more.overlay_sparkle_powder;
    const sparkleDensity = vectorDensity(sparkle, 1.5);
    assert.ok(sparkleDensity > 0);
    assert.equal(vectorFitsWindowBudget(sparkle, sparkleDensity), false, '79x1028x699 SVG exceeds 64 MB budget');
    assert.equal(vectorFitsWindowBudget(more['321_countdown'], 2), true, 'compact 321 countdown stays vector');
    assert.equal(vectorFitsWindowBudget(more.right_arrow, 2), true, 'compact right arrow stays vector');
    assert.equal(WINDOW_VECTOR_BUDGET_BYTES, 96 * 1024 * 1024);
  });

  it('street-render skips sharp decos and vector clips in Lite mode, and sparkleWindow deduplicates', () => {
    const render = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
    assert.match(render, /const sharpPick = \(url, far = false, blur = 0, slack = farSlack\) => \(renderer && !safeMode && !\(liteScale > 0\)/);
    assert.match(render, /const vectorOff = safeMode \|\| liteScale > 0 \|\|/);
    const powders = readFileSync(join(root, 'public/js/features/powders-feature.js'), 'utf8');
    assert.match(powders, /if \(activeSparkle\) \{\s*activeSparkle\.stop\(\);/);
  });
});

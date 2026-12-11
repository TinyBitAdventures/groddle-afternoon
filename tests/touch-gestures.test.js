/**
 * TOUCH: under a finger (a phone, and since #829 a tablet or a touch laptop: html.touch-input) the page itself never zooms, reloads or selects under the game's UI (the mobile QA,
 * 2026-11-12: only the canvas had touch-action none; a double tap or pinch on the HUD, pack or panels
 * could zoom the page, a pull down reload it on Chrome for Android, a long press select HUD words or
 * open the iOS callout).
 * Run: node --test tests/touch-gestures.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(root, 'public/style.css'), 'utf8');

describe('page gestures under touch input', () => {
  it('no overscroll (pull to refresh), pans only (no pinch or double tap zoom), no selection or callout', () => {
    assert.match(css, /:root\.touch-input, :root\.touch-input body \{ overscroll-behavior: none; \}/);
    assert.match(css, /:root\.touch-input body \{ touch-action: pan-x pan-y; -webkit-tap-highlight-color: transparent; \}/);
    // No selection or callout: the NO SELECT block does it for every pointer since 2026-12-11 (tests/no-select.test.js).
    assert.match(css, /\nbody \{ -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; \}/);
  });
  it('typing fields and the logs still select', () => {
    const m = css.match(/:where\(([^{]*)\) \{ -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; \}/);
    assert.ok(m, 'the NO SELECT opt-in rule');
    for (const sel of ['input', 'textarea', 'select', '[contenteditable]', '.activity-log-list', '.social-log']) assert.ok(m[1].includes(sel), sel);
  });
});

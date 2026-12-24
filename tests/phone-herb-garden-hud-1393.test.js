/**
 * #1393: Phone (430x873) herb garden HUD & speech bubble overlap fixes.
 * Run: node --test tests/phone-herb-garden-hud-1393.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatBuffRemaining } from '../public/js/buffs.js?v=e7374609';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const css = readFileSync(join(root, 'public/style.css'), 'utf8');

describe('#1393 phone herb garden HUD & speech bubble overlap', () => {
  it('formatBuffRemaining returns compact text for untimed buffs on narrow viewports while keeping full text by default', () => {
    const untimed = { appliedAt: 1000, activated: true, expiresAt: null };
    assert.equal(formatBuffRemaining(untimed, 2000), 'until used or ended');
    assert.equal(formatBuffRemaining(untimed, 2000, { compact: true }), 'Active');

    const timed = { appliedAt: 1000, activated: true, expiresAt: 127_000 };
    assert.equal(formatBuffRemaining(timed, 2000), '2:05');
    assert.equal(formatBuffRemaining(timed, 2000, { compact: true }), '2:05');

    const pending = { appliedAt: 17_000, activated: false, expiresAt: 77_000 };
    assert.equal(formatBuffRemaining(pending, 2000, { compact: true }), 'in 15s');
  });

  it('cameraTopSlack includes #buff-strip when visible and renderBuffStrip uses compact text on narrow/phone viewports', () => {
    const slackFn = game.slice(game.indexOf('function cameraTopSlack()'), game.indexOf('function cameraTopLimit()'));
    assert.match(slackFn, /measureTopHudCss\(\['buff-strip'\]\)/);

    const stripFn = game.slice(game.indexOf('function renderBuffStrip('), game.indexOf('function pulsePurpleJunk('));
    assert.match(stripFn, /const compactStrip = TOUCH_PHONE \|\| window\.innerWidth <= 760;/);
    assert.match(stripFn, /formatBuffRemaining\(row, now, \{ compact: compactStrip \}\)/);
    assert.match(stripFn, /cameraTopHudAt = -Infinity;/);
  });

  it('.buff-strip container passes through taps (pointer-events: none), only interactive pills catch taps, and under-speech disables pills', () => {
    const stripBlock = /\.buff-strip\s*\{[^}]*\}/.exec(css)?.[0] || '';
    assert.match(stripBlock, /pointer-events:\s*none;/);

    const chipBlock = /(?:^|\n)\.buff-chip\s*\{[^}]*\}/.exec(css)?.[0] || '';
    assert.match(chipBlock, /pointer-events:\s*auto;/);

    assert.match(css, /\.buff-strip\[data-under-speech\]\s+\.buff-chip\s*\{\s*pointer-events:\s*none;\s*\}/);

    const buffSection = css.slice(css.indexOf('.buff-strip[data-under-speech]'), css.indexOf('.buff-strip[data-under-speech]') + 800);
    assert.match(buffSection, /@media \(max-width: 760px\) \{[\s\S]*\.buff-strip\s+\.buff-chip\s*\{[^}]*height:\s*28px;[^}]*white-space:\s*nowrap;/s);
  });

  it('showSpeechBubble dedupes garden talkback bubbles per gardenEntity instead of per individual garden_plot', () => {
    const fn = game.slice(game.indexOf('function showSpeechBubble('), game.indexOf('const body = new PIXI.Text', game.indexOf('function showSpeechBubble(')));
    assert.match(fn, /const speechOwner = target\.state\?\.gardenEntity \|\| target;/);
    assert.match(fn, /\(prev\.state\?\.gardenEntity \|\| prev\) === speechOwner/);
  });
});

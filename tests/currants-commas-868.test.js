/**
 * #868 aside (iPhone 402x812): the top bar wrote iMG with commas (#878, statAmount) but currants as plain
 * digits (1234567). Currants now take the same rule: whole with commas, the phone still shortening both
 * over 9,999 (72.7K). The game's own currants call is read from game.js and run against drawHudCount.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { drawHudCount } from '../public/js/ui/topbar.js?v=bb4e7c74';
import { statAmount } from '../public/js/stat-icons.js?v=bda12122';

const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
const doc = { querySelector: (s) => (s === 'header.top-bar' ? { dataset: { overflow: '' } } : null) };

/** The game's currants call (updateHud), with its whole-number argument run on n. */
function drawCurrants(n, phone) {
  const call = game.match(/drawHudCount\(document, curEl, cur, TOUCH_PHONE(?:, ([^;]+))?\);/);
  assert.ok(call, 'the currants call in game.js updateHud');
  const el = { dataset: {}, textContent: '' };
  const whole = call[1] ? new Function('statAmount', 'pc', `return ${call[1]};`)(statAmount, { currants: n }) : undefined;
  drawHudCount(doc, el, String(n), phone, whole);
  return el.textContent;
}

describe('#868: currants follow the iMG number rule on the top bar', () => {
  it('desktop: 1,234,567 currants', () => assert.equal(drawCurrants(1234567, false), '1,234,567'));
  it('phone under 10,000: 7,250 currants', () => assert.equal(drawCurrants(7250, true), '7,250'));
  it('phone over 9,999 still shortens (72.7K)', () => assert.equal(drawCurrants(72700, true), '72.7K'));
  it('#pack-currants uses the same words', () => {
    assert.match(game, /if \(packCur\) packCur\.textContent = statAmount\(pc\.currants\);/);
  });
});

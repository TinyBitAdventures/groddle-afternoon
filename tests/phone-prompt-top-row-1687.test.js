/**
 * #1687's picture (a 430 px wide phone, a treehouse block): the hint over a door high on the
 * street ("Tap 1105 Marylpole Mount Quarter") lay over Report a problem, Social and the Menu.
 * The chip steps below the top row and the street's name (js/touch-controls.js phoneChipShift).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { phoneChipShift } from '../public/js/touch-controls.js?v=f92dbb0c';

const box = (left, top, right, bottom) => ({ left, top, right, bottom });
// The player's own screen, in css px from under the status bar.
const pill = box(317, 5, 422, 49);
const stats = box(8, 5, 221, 49);
const name = box(8, 50, 394, 76);
const act = box(270, 624, 334, 688);
const jump = box(340, 652, 420, 732);
const controls = [act, jump, stats, pill, name];
const moved = (c, dy) => box(c.left, c.top + dy, c.right, c.bottom + dy);
const meets = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe('#1687 a phone hint chip keeps off the top row', () => {
  it('the door hint steps below the pill and the street name', () => {
    const chip = box(231, 11, 418, 30);
    const dy = phoneChipShift(chip, controls);
    assert.ok(dy > 0, `moves down (${dy})`);
    for (const o of controls) assert.ok(!meets(moved(chip, dy), o));
    assert.ok(dy < 80, 'and stays near its door');
  });
  it('over Act and Jump it still rises', () => {
    const chip = box(280, 660, 400, 680);
    const dy = phoneChipShift(chip, controls);
    assert.ok(dy < 0);
    for (const o of controls) assert.ok(!meets(moved(chip, dy), o));
  });
  it('clear of everything it stays put', () => {
    assert.equal(phoneChipShift(box(100, 300, 200, 320), controls), 0);
  });
  it('steps past a notice in the way, and waits when nothing near is free', () => {
    const chip = box(231, 11, 418, 30);
    const notice = box(200, 80, 420, 140);
    const dy = phoneChipShift(chip, controls, [notice]);
    assert.ok(dy > 0 && !meets(moved(chip, dy), notice));
    assert.equal(phoneChipShift(chip, controls, [box(0, 0, 430, 600)]), null);
  });
  it('the game reads the top row and the street name among the boxes it keeps off', () => {
    const src = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(src, /\.touch-jump, #game-root #quest-pins, \.top-bar \.hud-stats, \.top-bar \.top-actions, #street-nameplate'/);
  });
});

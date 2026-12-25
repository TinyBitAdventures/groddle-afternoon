/**
 * Austin 2026-12-25: Classic's header icons stand on one line. Quests sat 7 px low (style.css makes #quest-btn
 * relative, and an id beats Classic's classes) and an unread count pushed the envelope up.
 * Run: node --test tests/classic-bar-icons.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';

const css = readFileSync(new URL('../public/css/classic.css', import.meta.url), 'utf8');
const rule = (sel) => css.slice(css.indexOf(`:root[data-ui="classic"] .top-bar ${sel} {`)).split('}')[0];

it('Quests, Mail and the volume icon keep to the header\'s line', () => {
  assert.match(rule('#quest-btn'), /position: absolute;/);
  assert.match(rule('#mail-unread-badge'), /position: absolute;/);
  const top = Number(/top: calc\((\d+) \* var\(--cu\)\)/.exec(rule('.hud-actions #sound-btn'))[1]);
  // The speaker's middle is 15.5 down its 34 u frame; the bug's and the help button's is 20 to 20.5.
  assert.ok(Math.abs(top + 15.5 - 20.25) <= 0.5);
});

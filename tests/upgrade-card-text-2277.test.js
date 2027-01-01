/**
 * #2277: a white box 1 px wide showed round an Upgrade card's price and name while the card moved (Firefox on Windows). Those two
 * had the only blurred text shadows on a card, and a blurred shadow is drawn in a box of its own: on a card that moves, none may be.
 * Run: node --test tests/upgrade-card-text-2277.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';

it('no text on an Upgrade card has a blurred shadow', () => {
  const css = readFileSync(join(import.meta.dirname, '../public/js/features/imagination-feature.js'), 'utf8');
  const rules = [...css.matchAll(/^\s*(\.img-(?:front|back|card)[^{\n]*)\{([^}]*)\}/gm)].filter(([, , body]) => /text-shadow:(?!none)/.test(body));
  assert.ok(rules.length >= 4);
  for (const [, selector, body] of rules) assert.match(body, /text-shadow:0 -?\d+(?:px)? 0 /, selector);
});

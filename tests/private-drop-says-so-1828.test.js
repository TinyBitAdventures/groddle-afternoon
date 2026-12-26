/**
 * #1828: a wrapped Gift Box set down on a public street stays the player's own (the shared ground carries single
 * stacks), and nothing said so: a present hidden for others to find that only its giver could see. The drop's line and
 * the stack's menu say it now, for every drop that stays private there (a bag with things in it, what can't be traded).
 * And Walk Toward the Light's first hint says to jump until a light has been touched.
 * Run: node --test tests/private-drop-says-so-1828.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';
import { DROP_TEXT, isPublicStreet } from '../public/js/drops-mp.js?v=ee0c9f48';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?v=227acee8';

const game = readFileSync(join(import.meta.dirname, '..', 'public/game.js'), 'utf8');
const feature = readFileSync(join(import.meta.dirname, '..', 'public/js/features/drops-mp-feature.js'), 'utf8');

it('says who can see it, in plain words', () => {
  assert.equal(DROP_TEXT.onlyYou, 'Only you can see it here.');
  assert.match(feature, /session\?\.onPublic \? DROP_TEXT\.onlyYou : ''/);
  assert.equal(isPublicStreet('HOUSE_7'), false, 'at home the stack has its own mark (js/home-stack-marks.js)');
});
it('says nothing in solo, where every drop is the player\'s own', () => {
  assert.equal(dropsMpFeature.privateDropNote({ mode: 'solo' }), '');
});
it('every line for a drop that stays private carries it, and its menu', () => {
  assert.equal((game.match(/\$\{privateDropNote\(\)\}`/g) || []).length, 3);
  assert.match(game, /in this pile`\)\}\$\{stack\.subtitle \|\| stack\.shared \? '' : privateDropNote\(\)/);
});

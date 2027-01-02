/**
 * The Rube's trade, the party cards (a pack's instructions, the Party ATM, an invite) and the Firefly Whistle's code box are
 * the dialog card (W465, W593): style.css draws them in Modern and css/classic.css in Classic, where colours written into the
 * markup had left pale words on cream.
 * Run: node --test tests/rube-party-dialog-card.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const rube = read('public/js/features/rube-feature.js');
const party = read('public/js/features/party-spaces-feature.js');
const code = read('public/js/quest-rooms/firefly-whistle.js');

describe('cards of their own wear the dialog card', () => {
  it('no card writes its own look over the card, anywhere in the game', () => {
    for (const src of [rube, party, code, read('public/game.js')]) assert.doesNotMatch(src, /class="quest-dialogue-card"[^>]*style=/);
  });

  it('each says it is the plain card, and has the parts Classic draws', () => {
    assert.match(rube, /el\.dataset\.look = 'plain';/);
    assert.match(party, /id: 'party-modal',[^\n]*'data-look': 'plain'/);
    assert.match(code, /wrap\.dataset\.look = 'plain';/);
    for (const src of [rube, party, code]) assert.match(src, /<h2><\/h2>[\s\S]{0,900}class="quest-dialogue-actions"/);
  });

  it('the Rube and the party cards have their picture on the card\'s edge', () => {
    assert.match(rube, /dressDialogCard\(m\.el, \{ title: RUBE_NAME, kicker: RUBE_NAME, text, card: \{ art: RUBE_ART \} \}\);/);
    assert.match(party, /dressDialogCard\(m\.el, \{ title, kicker, text: null, card: \{ art \} \}\);/);
    assert.ok(existsSync(join(root, 'public', /RUBE_ART = '([^']+)'/.exec(rube)[1])));
  });

  it('the yes, another offer and the way out: the last stands quiet under the two', () => {
    assert.match(rube, /buttons\.toggleAttribute\('data-out-below', offer\);/);
    assert.match(rube, /btn-glitch-primary" data-rube="yes"[\s\S]{0,120}<button type="button" data-rube="redo">[\s\S]{0,120}quest-dialogue-cancel" data-rube="no" data-enter-cancel>/);
    assert.match(read('public/style.css'), /\.quest-dialogue-actions\[data-out-below\] \.quest-dialogue-cancel \{ order: 2; grid-column: 1 \/ -1;/);
  });
});

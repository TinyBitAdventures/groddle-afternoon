// #1041 review (v0.97): on a sideways phone the crab's tune bubble drew over the Enter chooser
// (bubble at --z-overlay + 1, chooser at --z-hud + 15). The bubble steps aside while a menu or the
// chooser of several things is open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../public/js/features/crabs-feature.js', import.meta.url), 'utf8');

test('the crab bubble hides while the Enter chooser or the verb menu is open', () => {
  assert.match(src, /#game-root:has\(:is\(#enter-chooser, #verb-menu\):not\(\[hidden\]\)\) #crab-talk \{ visibility: hidden; \}/);
});

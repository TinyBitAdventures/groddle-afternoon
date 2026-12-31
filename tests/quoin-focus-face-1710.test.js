/**
 * #1710 (Austin 2026-12-22): Quoin Focus's card shows what it does: Tiny Speck's three quoins, the two behind in
 * grey, the front one in its colours (tools/imagination/quoin-focus-art.mjs from art_quoinmultiple, left as it was).
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readFileSync } from 'node:fs';
import { FROM, OUT, quoinFocusArt } from '../tools/imagination/quoin-focus-art.mjs';
import { REMAKE_CARDS } from '../public/js/imagination-remake-cards.js?v=8c645e6a';

const from = readFileSync(FROM, 'utf8');
const art = readFileSync(OUT, 'utf8');
/** Each outline of a drawing, in a list that doesn't care how they are grouped. */
const outlines = (svg) => [...svg.matchAll(/\sd="([^"]*)"/g)].flatMap((m) => m[1].trim().split(/(?=M)/)).map((s) => s.trim()).sort();

it('the card uses it, and the file is what the tool makes', () => {
  assert.equal(REMAKE_CARDS.quoin_focus.config.art, 'quoinfocus');
  assert.equal(art, quoinFocusArt(from));
});

it('every outline is Tiny Speck\'s: only colours change', () => {
  assert.deepEqual(outlines(art), outlines(from));
});

it('one quoin green, two grey', () => {
  assert.equal((from.match(/fill="#97c11a"/g) || []).length, 1, 'one path holds all three');
  assert.equal((art.match(/fill="#97c11a"/g) || []).length, 1);
  assert.equal((art.match(/fill="#a1a1a1"/g) || []).length, 1);
  // Its shading: one green gradient left of three.
  assert.equal((from.match(/#bddb56/g) || []).length, 3);
  assert.equal((art.match(/#bddb56/g) || []).length, 1);
  // Nothing refers to a part that is not there.
  for (const [, id] of art.matchAll(/(?:href="#|url\(#)([\w-]+)/g)) assert.ok(art.includes(`id="${id}"`), id);
  assert.equal(new Set([...art.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])).size, [...art.matchAll(/\sid="([^"]+)"/g)].length);
});

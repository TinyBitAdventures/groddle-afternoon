/**
 * The General Building Permit's encyclopedia facts read "and so does each extra Tower floor
 * (floors to )": the search facts (tools/encyclopedia/search-facts.mjs) took a sentence ending in
 * "9)." for a list item and stripped its numbers. A sentence ending in a number or a closing
 * bracket now stays whole, and a list item that loses its numbers loses their scaffold too
 * ("( of )", "( to )", "( )", "from to"), so a missing value never prints blank.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';

import { NUMBER_GAPS, listWords, pageFacts } from '../tools/encyclopedia/search-facts.mjs';

const ENCY = new URL('../public/encyclopedia/', import.meta.url);
const GAP = /\(\s*\)|\(\s*[\w ]*\bto\s*\)|\bto\s*\)|\b(?:from|between)\s+(?:and|to)\b|\bnumbered\s+to\b|\(\s*of\s*\)|\w \.(?:\n|$)/;

describe('encyclopedia facts never print a blank number', () => {
  it('keeps a sentence that ends in a number range whole', () => {
    const html = '<main><section><h2>What it is for</h2><ul><li>Building your home street Tower takes one General Building Permit, and so does each extra Tower floor (floors 3 to 9).</li></ul></section></main>';
    assert.deepEqual(pageFacts(html), ['What it is for: Building your home street Tower takes one General Building Permit, and so does each extra Tower floor (floors 3 to 9).']);
  });

  it('a list item drops the scaffold with its numbers', () => {
    assert.equal(listWords('A Piece of Street Creator Dirt Trophy (1 of 4)'), 'A Piece of Street Creator Dirt Trophy');
    assert.equal(listWords('each extra Tower floor (floors 3 to 9)'), 'each extra Tower floor');
    assert.equal(listWords("It's Educational II (2/6)"), "It's Educational II");
    assert.equal(listWords('Expand your daily quoin limit from 100 to 150'), 'Expand your daily quoin limit');
    assert.equal(listWords('Egg Plants (of course) can'), 'Egg Plants (of course) can', 'words in brackets stay');
    assert.equal(listWords('Croaked 1009 times.'), 'Croaked.', 'no stray stop where the count was');
    assert.ok(NUMBER_GAPS.flags.includes('g'));
  });

  it('the built facts name the permit’s floors and hold no blank range anywhere', () => {
    const items = JSON.parse(readFileSync(new URL('items/facts.json', ENCY), 'utf8'));
    assert.match(items.general_building_permit, /each extra Tower floor \(floors 3 to 9\)\./);
    assert.match(items.potion_keycutter_tonic, /numbered 1 to 6\)\./);
    const files = [new URL('items/facts.json', ENCY), ...readdirSync(new URL('facts/', ENCY)).filter((f) => f.endsWith('.json')).map((f) => new URL(`facts/${f}`, ENCY))];
    const gaps = [];
    for (const file of files) {
      for (const [id, text] of Object.entries(JSON.parse(readFileSync(file, 'utf8')))) {
        for (const line of String(text).split('\n')) if (GAP.test(line)) gaps.push(`${id}: ${line.slice(0, 120)}`);
      }
    }
    assert.deepEqual(gaps, []);
  });
});

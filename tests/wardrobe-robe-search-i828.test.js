/**
 * I828 (flask, 2026-12-25): the black robe with a white collar is the third colour of a coat called Mandarin outfit, so
 * nobody searching for a robe found it. Search words find it, and then its tile shows the black one and a click wears it
 * (js/avatar-tiles.js SEARCH_ALIASES, SEARCH_COLOURWAY). The name and the colours stay.
 * Run: node --test tests/wardrobe-robe-search-i828.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SEARCH_ALIASES, SEARCH_COLOURWAY, filterOptions, pickPart, searchColourway, tileFields } from '../public/js/avatar-tiles.js?v=3206641c';

const PUB = new URL('../public/', import.meta.url);
const catalog = JSON.parse(readFileSync(new URL('assets/avatar/catalog.json', PUB), 'utf8'));
const coats = [{ name: 'none', label: 'None' }, ...catalog.types.coat.map((a) => ({ name: a.name, label: a.label }))];
const robe = coats.find((o) => o.name === 'mandarin_outfit');

describe('I828 the black robe', () => {
  it('its words find the coat, in black', () => {
    for (const q of ['priest', 'Vicar', 'cassock', 'robe', ' robe ', 'black robe', 'cler']) {
      assert.ok(filterOptions(coats, q).includes(robe), q);
      assert.equal(searchColourway('coat', robe, q), 2, q);
    }
    const black = catalog.types.coat.find((a) => a.name === 'mandarin_outfit').variants[2];
    assert.equal(black.id, 1043);
  });

  it('its own name, or no search, shows the first colour as before', () => {
    assert.equal(robe.label, 'Mandarin outfit');
    for (const q of ['', '  ', null, 'mandarin', 'outfit', 'r']) assert.equal(searchColourway('coat', robe, q), null, String(q));
  });

  it('a click wears the black one; the tile shows it too, even while another colour of the coat is on', () => {
    assert.deepEqual(pickPart({ outfit: { coat: 'bath_robe' }, variant: { coat: 1, shoes: 3 } }, 'coat', robe.name, 2).variant, { coat: 2, shoes: 3 });
    assert.equal(pickPart({ outfit: {} }, 'coat', robe.name, null).variant, undefined);
    const blue = { outfit: { coat: robe.name }, variant: { coat: 1 } };
    assert.equal(tileFields(blue, 'coat', robe.name, robe.name, 2).variant.coat, 2);
    assert.equal(tileFields(blue, 'coat', robe.name, robe.name).variant.coat, 1);
    assert.equal(blue.variant.coat, 1, 'the look itself is not touched');
  });

  it('no other search changes a colour', () => {
    for (const o of coats) if (o !== robe) for (const q of ['robe', 'priest', 'party', 'winter']) assert.equal(searchColourway('coat', o, q), null, o.name);
    for (const [key, i] of Object.entries(SEARCH_COLOURWAY)) {
      const [type, name] = key.split('/');
      assert.ok(catalog.types[type].find((a) => a.name === name).variants[i], key);
      assert.ok(SEARCH_ALIASES[name]?.length, key);
    }
  });

  it('the builder hands the colour to the picture and to the pick', () => {
    const game = readFileSync(new URL('game.js', PUB), 'utf8');
    assert.match(game, /onPick: \(name, colourway\) => .*pickPart\(v, type, name, colourway\)/);
    assert.match(game, /draw: \(canvas, name, cssPx, colourway\) => .*, colourway\)\)/);
  });
});

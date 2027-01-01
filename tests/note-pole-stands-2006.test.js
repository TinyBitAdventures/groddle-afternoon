/**
 * #2006 (flask): "I would like to see it more movable, to foreground, or against wall. more like other furnitures." A Note
 * Pole indoors stands on any of the floor's four lines (home-decor.js PLAT_DEPTH), set in Decorate.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fitThingsDelta, dropThingsBy } from '../public/js/home-things-arrange.js?v=ae686417';
import { POLE_BANDS, POLE_BAND_Z, normalizeHomeStreetSlice, normalizePole } from '../public/js/home-street-mp.js?v=80b8026c';
import { skipWithoutSite, sitePath } from '../tools/repos.mjs';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');

describe('#2006: where a Note Pole stands', () => {
  it('its line is kept with it indoors, and no other word is', () => {
    for (const room of ['house', 'tower']) for (const band of POLE_BANDS) assert.equal(normalizePole({ id: 1, room, rx: 5, band }).band, band);
    assert.equal('band' in normalizePole({ id: 1, room: 'street', rx: 5, band: 'front' }), false, 'the street has one line');
    for (const band of ['rug', 'roof', 7, null]) assert.equal('band' in normalizePole({ id: 1, room: 'house', rx: 5, band }), false);
    const back = normalizeHomeStreetSlice(JSON.parse(JSON.stringify({ poles: [{ id: 3, room: 'tower', floor: 2, rx: 90, band: 'front' }] })));
    assert.equal(back.poles[0].band, 'front');
    assert.ok(POLE_BAND_Z.bookshelf < 12 && POLE_BAND_Z.front > 45, 'behind the furniture at the wall, in front of you in the foreground');
  });

  it('slides along its own line, beside a thing on a table', () => {
    const seen = [];
    const rest = (x, y, t) => { seen.push(Boolean(t?.floorOnly)); return { x, y: t?.floorOnly ? 640 : 500, on: t?.floorOnly ? null : 9 }; };
    const res = fitThingsDelta([{ key: 'pole', x: 100, y: 640, on: null, floorOnly: true }, { key: 'icon', x: 50, y: 500, on: 9 }], 30, rest);
    assert.deepEqual(res.moves.map((m) => [m.key, m.x, m.y]), [['pole', 130, 640], ['icon', 80, 500]]);
    assert.deepEqual(seen, [true, false]);
    assert.equal(dropThingsBy([{ key: 'pole', x: 100, y: 640, floorOnly: true }], 5, -90, (x, y, t) => ({ x, y: t.floorOnly ? 555 : 0, on: null })).moves[0].y, 555);
  });

  it('Decorate takes hold of it, never sets it on a table, and never lets a piece carry it off', () => {
    const homes = read('js/features/homes-feature.js');
    assert.match(homes, /const thingSpotAt = \(t, p\) => \(t\?\.floorOnly \? floorLineSpot\(p\) : stackSpotAt\(p\)\);/);
    assert.match(homes, /const things = placedThings\(engine\)\.filter\(\(t\) => !t\.floorOnly\);/);
    assert.match(read('js/features/home-street-mp-feature.js'), /homePlacedThings\(engine\) \{\n\s+return ensure\(engine\)\?\.polesPlaced\?\.\(\) \|\| null;/);
  });

  it('visitors are told of it (the site)', { skip: skipWithoutSite }, () => {
    assert.match(readFileSync(sitePath('src', 'HomeStreet.php'), 'utf8'), /in_array\(\$p->band \?\? null, \['bookshelf', 'chair', 'front'\], true\)/);
  });
});

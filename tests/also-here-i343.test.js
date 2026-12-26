/**
 * I343 (ours): the arrival card's "Also here:" line names a street's Subway station, Bureaucratic Hall and
 * apartments, from the lists each of those already keeps.
 * Run: node --test tests/also-here-i343.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alsoHereLine, alsoHerePlaces } from '../public/js/map-also-here.js?v=bd8ecb66';
import { HALL_DOORS, bureaucraticHallsFeature } from '../public/js/features/bureaucratic-halls-feature.js?v=4584bd64';
import { SUBWAY_LINE } from '../public/js/subway-line.js?v=d74b3ee0';
import { DINO_DOOR_STREETS } from '../public/js/map-graph.js?v=c92721e0';

const halls = Object.values(HALL_DOORS);
const STREETS = JSON.parse(readFileSync(new URL('../public/assets/streets/index.json', import.meta.url), 'utf8')).streets;
const plain = (s) => s.replace(/<[^>]+>/g, '');

describe('I343: Also here', () => {
  it('Gregarious Grange has all three, under either name', () => {
    assert.equal(plain(alsoHereLine('GLI32G3NUTD100I', { halls })), 'Also here: a Subway station, the Bureaucratic Hall and apartments.');
    assert.equal(alsoHereLine('LLI32G3NUTD100I', { halls }), alsoHereLine('GLI32G3NUTD100I', { halls }));
  });

  it('one place, and none', () => {
    assert.equal(plain(alsoHereLine('GA5I10NJDL52TKD', { halls })), 'Also here: the Andra Bureaucratic Hall.');
    assert.equal(plain(alsoHereLine('GTJ103U2KJK1BLG', { halls })), 'Also here: apartments.');
    assert.equal(alsoHereLine('GLI2V0UN7RD1T2J', { halls }), '');
    assert.equal(alsoHereLine('', { halls }), '');
  });

  it('every station, and every street it names is one of the game', () => {
    for (const s of SUBWAY_LINE.stations) {
      assert.equal(alsoHerePlaces(s.surfaceStreetTsid)[0]?.kind, 'subway', s.name);
      assert.ok(STREETS[s.surfaceStreetTsid], s.name);
    }
  });

  it('a place that is still being built is left out', () => {
    const closed = (to) => to === 'GCR177QO65T1EON';
    assert.equal(plain(alsoHereLine('GLI32G3NUTD100I', { halls, closed })), 'Also here: the Bureaucratic Hall and apartments.');
    const engine = { query: (hook) => (hook === 'streetUnderConstruction' ? { note: 'closed' } : null) };
    assert.equal(bureaucraticHallsFeature.alsoHere('GLI32G3NUTD100I', engine), null);
  });

  it('fox preserves, Dino doors and hidden rooms are never named', () => {
    for (const t of DINO_DOOR_STREETS) assert.doesNotMatch(alsoHereLine(t, { halls }), /ino/, t);
    const words = Object.keys(STREETS).map((t) => plain(alsoHereLine(t, { halls }))).filter(Boolean).join(' ');
    assert.doesNotMatch(words, /[Ff]ox|[Dd]ino|[Pp]reserve/);
  });

  it('the card adds it to the early list and to the built street\'s', () => {
    const src = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.equal((src.match(/withAlsoHere\(/g) || []).length, 3);
  });
});

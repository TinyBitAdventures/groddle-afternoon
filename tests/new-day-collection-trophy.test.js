/**
 * The New Day screen's look back at yesterday draws a finished collection's trophy (game.js newDayRecapIcon,
 * COLLECTION_TROPHIES from js/collection-trophies.js). game.js used the table without importing it, so a New Day
 * after a collection badge threw a ReferenceError and the screen never showed (found in review, 2026-12-09).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const game = readFileSync(fileURLToPath(new URL('../public/game.js', import.meta.url)), 'utf8');

describe('the New Day recap finds a collection trophy', () => {
  it('game.js imports COLLECTION_TROPHIES from js/collection-trophies.js wherever it reads it', () => {
    assert.match(game, /COLLECTION_TROPHIES\[id\]\?\.trophy/);
    assert.match(game, /import \{[^}]*\bCOLLECTION_TROPHIES\b[^}]*\} from '\.\/js\/collection-trophies\.js/);
  });
});

/**
 * #1566 follow-up: online, the Crafty Bot's overflow waits in the pack for the server's Drop answer; the bags
 * feature's rock line must not announce those units as the magic rock's (rockLinesLessHeld).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rockLinesLessHeld } from '../public/js/features/bags-feature.js?v=223aaa2c';

describe('rock line less a waiting drop (#1566)', () => {
  it('takes held units off the rock line, class by class', () => {
    assert.deepEqual(rockLinesLessHeld([{ cls: 'element_red', n: 20 }, { cls: 'element_blue', n: 4 }], { element_red: 20 }), [{ cls: 'element_blue', n: 4 }]);
    assert.deepEqual(rockLinesLessHeld([{ cls: 'element_red', n: 25 }], { element_red: 20 }), [{ cls: 'element_red', n: 5 }]);
    assert.deepEqual(rockLinesLessHeld([{ cls: 'apple', n: 3 }], {}), [{ cls: 'apple', n: 3 }]);
  });
  it('reconcile asks for the held drops before saying the rock line', () => {
    const src = readFileSync(new URL('../public/js/features/bags-feature.js', import.meta.url), 'utf8');
    const at = src.indexOf("engine.query?.('packHeld', engine)");
    assert.ok(at > 0 && at < src.indexOf('if (changes.holding.length) noteRockWent(engine, changes.holding);'));
  });
});

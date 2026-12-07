/**
 * #1045 (R59e): js/byte-lru.js, the byte-budget LRU the SVG deco rasters are kept in.
 * Run: node --test tests/byte-lru.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createByteLru } from '../public/js/byte-lru.js?v=3c09d03e';

describe('js/byte-lru.js', () => {
  it('drops the least recently used entries once the budget is passed', () => {
    const gone = [];
    const lru = createByteLru({ budget: 100, onEvict: (v, k) => gone.push(k) });
    lru.set('a', 'A', 40);
    lru.set('b', 'B', 40);
    assert.equal(lru.bytes, 80);
    assert.equal(lru.get('a'), 'A', 'a is now the most recent');
    lru.set('c', 'C', 40);
    assert.deepEqual(gone, ['b'], 'b was the least recently used');
    assert.deepEqual(lru.keys(), ['a', 'c']);
    assert.equal(lru.bytes, 80);
    assert.equal(lru.get('b'), undefined);
  });

  it('never keeps an entry bigger than the whole budget, and replacing a key counts its new size', () => {
    const lru = createByteLru({ budget: 100 });
    assert.equal(lru.set('huge', 'H', 101), false);
    assert.equal(lru.has('huge'), false);
    lru.set('a', 'A', 30);
    lru.set('a', 'A2', 60);
    assert.equal(lru.bytes, 60);
    assert.equal(lru.size, 1);
    assert.equal(lru.get('a'), 'A2');
    lru.set('b', 'B', 50);
    assert.deepEqual(lru.keys(), ['b'], 'a (60) went to fit b (50)');
    assert.equal(lru.bytes, 50);
  });

  it('counts hits, misses and evictions, and delete/clear give the bytes back', () => {
    const lru = createByteLru({ budget: 10, onEvict: () => { throw new Error('a hook that throws'); } });
    lru.set('x', 1, 6);
    lru.get('x');
    lru.get('y');
    lru.set('z', 2, 6);
    assert.deepEqual(lru.stats(), { entries: 1, mb: 0, budgetMB: 0, hits: 1, misses: 1, evictions: 1 });
    assert.equal(lru.delete('z'), true);
    assert.equal(lru.delete('z'), false);
    assert.equal(lru.bytes, 0);
    lru.set('q', 3, 4);
    lru.clear();
    assert.equal(lru.size, 0);
    assert.equal(lru.bytes, 0);
  });
});

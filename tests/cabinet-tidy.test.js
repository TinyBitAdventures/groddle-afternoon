/**
 * Stack up and Sort on your own cabinet or refrigerator (Austin 2026-12-29): the same things in another
 * order. Nothing may appear, vanish, or swap wear or words with another copy.
 *
 * Run: node --test tests/cabinet-tidy.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { cabinetCounts, cabinetSort, cabinetStackUp, slotRoom } from '../public/js/home-storage.js?v=f7a77faa';

const max = (cls) => ({ apple: 100, hoe: 1, bag_bigger: 1 })[cls] ?? 250;
const units = (slots) => slots.filter(Boolean).flatMap((s) => Array.from({ length: s.count }, (_, i) => `${s.classTsid}|${s.points?.[i] ?? ''}|${JSON.stringify(s.tags?.[i] ?? null)}|${JSON.stringify(s.contents || null)}|${s.name || ''}`)).sort();

describe('a cabinet tidied', () => {
  it('fills part stacks from the earliest, closes the gaps, keeps the order', () => {
    const s = [null, { classTsid: 'grain', count: 200 }, null, { classTsid: 'apple', count: 60 }, { classTsid: 'grain', count: 100 }, { classTsid: 'apple', count: 70 }];
    assert.equal(cabinetStackUp(s, max), true);
    assert.deepEqual(s, [{ classTsid: 'grain', count: 250 }, { classTsid: 'apple', count: 100 }, { classTsid: 'grain', count: 50 }, { classTsid: 'apple', count: 30 }, null, null]);
    assert.equal(cabinetStackUp(s, max), false, 'a tidy one is left alone');
  });

  it('sorts by the rank given, bags last, a tie by the bigger stack', () => {
    const s = [{ classTsid: 'bag_bigger', count: 1 }, { classTsid: 'grain', count: 5 }, null, { classTsid: 'apple', count: 30 }, { classTsid: 'apple', count: 90 }];
    assert.equal(cabinetSort(s, { max, rank: (x) => [x.classTsid.startsWith('bag') ? 1 : 0, x.classTsid] }), true);
    assert.deepEqual(s.map((x) => x && `${x.classTsid}:${x.count}`), ['apple:100', 'apple:20', 'grain:5', 'bag_bigger:1', null]);
  });

  it('never merges a bag that holds something, and wear and words stay with their unit', () => {
    let seed = 7;
    const rnd = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
    for (let run = 0; run < 400; run += 1) {
      const s = Array.from({ length: 16 }, () => {
        const r = rnd(6);
        if (r === 0) return null;
        if (r === 1) return { classTsid: 'hoe', count: 1, points: [rnd(100)] };
        if (r === 2) return { classTsid: 'bag_bigger', count: 1, ...(rnd(2) ? { contents: [{ classTsid: 'grain', count: 1 + rnd(9) }], name: `n${rnd(9)}` } : {}) };
        if (r === 3) { const n = 1 + rnd(4); return { classTsid: 'book', count: n, tags: Array.from({ length: n }, () => (rnd(2) ? `t${rnd(99)}` : null)) }; }
        return { classTsid: r === 4 ? 'apple' : 'grain', count: 1 + rnd(max(r === 4 ? 'apple' : 'grain')) };
      });
      const had = units(s);
      const counts = cabinetCounts(s);
      (run % 2 ? cabinetSort : (a, o) => cabinetStackUp(a, o.max))(s, { max });
      assert.equal(s.length, 16);
      assert.deepEqual(units(s), had);
      assert.deepEqual(cabinetCounts(s), counts);
      for (const x of s) if (x) assert.ok(x.count >= 1 && x.count <= max(x.classTsid));
      const gap = s.indexOf(null);
      if (gap >= 0) assert.ok(s.slice(gap).every((x) => x === null), 'gaps at the end');
      const part = s.filter((x) => x && !x.contents && !x.name && slotRoom(x, x.classTsid, max(x.classTsid)) > 0).map((x) => x.classTsid);
      assert.equal(new Set(part).size, part.length, 'one part stack a class');
    }
  });

  it('is offered on your own cabinet only, and Undo only while nothing moved since', () => {
    const f = readFileSync(new URL('../public/js/features/home-storage-feature.js', import.meta.url), 'utf8');
    assert.match(f, /tidy: owner \? null : \{/);
    assert.match(f, /if \(!win \|\| win\.kind !== 'cabinet' \|\| win\.owner\) return false;\n {2}const row = ownRow\(win\.uid\);\n {2}if \(!row\?\.contents\) return false;/);
    assert.match(f, /win\.undo\.after !== before\) return false;/);
  });
});

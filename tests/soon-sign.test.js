/**
 * The sign for homes that are on their way (js/quarter.js soonSignAt, features/quarter-feature.js soonSign; Austin
 * 2026-12-27: "ship them closed. Maybe says 'coming soon'"): it stands on the parent street of a quarter that waits,
 * says so, leads nowhere, and is gone by itself once the quarter is open.
 * Run: node --test tests/soon-sign.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { QUARTERS, WAITING_QUARTERS, groundYAt, soonSignAt } from '../public/js/quarter.js?v=e5701197';
import { signpostSpan } from '../public/js/street-furniture.js?v=c2c8a09f';

const pub = join(import.meta.dirname, '..', 'public');
const street = (tsid) => JSON.parse(readFileSync(join(pub, 'assets/streets', `${tsid}.json`), 'utf8'));

describe('the Coming soon sign', () => {
  it('stands on the floor of each waiting quarter\'s parent street, by either tsid, clear of its signposts', () => {
    // Not for a quarter of Bottletree homes: players are told nothing of one that waits (tests/bog-quarters.test.js).
    for (const q of WAITING_QUARTERS.filter((w) => !w.outdoors)) {
      const s = street(q.parent);
      const at = soonSignAt(s);
      // With its model homes open already its signpost stands there, and only the note goes on it.
      const own = s.signposts.find((p) => p.quarter);
      if (own) assert.deepEqual([own.quarter.soon, own.x, at.posted], [true, at.x, true]);
      delete at.posted;
      assert.deepEqual(at, { name: q.name, x: q.parentSignX, y: groundYAt(s.platforms, q.parentSignX) });
      assert.deepEqual(soonSignAt({ ...s, tsid: `L${q.parent.slice(1)}` }), { ...at, ...(own ? { posted: true } : {}) });
      const mine = signpostSpan({ x: at.x, w: 150, quarter: { label: q.name }, connects: [] }, at.x);
      for (const post of s.signposts.filter((p) => p !== own)) {
        const span = signpostSpan(post, post.x);
        assert.ok(span.r < mine.l || span.l > mine.r || Math.abs(post.y - at.y) > 250, `${post.id} is under it`);
      }
    }
  });

  it('nowhere else: not on an open quarter\'s parent, a street of its own or no street', () => {
    for (const q of QUARTERS) assert.equal(soonSignAt(street(q.parent)), null, q.name);
    for (const none of [null, undefined, {}, { tsid: '' }, { tsid: 'GQRAM1100BLOCK1', platforms: [] }]) assert.equal(soonSignAt(none), null);
  });

  it('is drawn with nothing to pick: no target for the chooser, and gone with the street', () => {
    const src = readFileSync(join(pub, 'js/features/quarter-feature.js'), 'utf8');
    const fn = /function soonSign\(engine, street\) \{[\s\S]*?\n\}/.exec(src)[0];
    assert.doesNotMatch(fn, /engine\.register/);
    assert.match(fn, /views\.push\(\{ sign: box \}\)/);
    assert.match(fn, /jethimadh_tower_sign_comingsoon/);
    assert.ok(existsSync(join(pub, 'assets/decos/groddle/jethimadh_tower_sign_comingsoon.webp')));
  });
});

/**
 * I760: the museum answers a donation with a thank-you, not a receipt. Some lines are for pieces, some
 * for whole relics; the same one never comes twice in a row; nothing is given.
 * Run: node --test tests/museum-thanks-i760.test.js
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { ARTIFACT_MAP, MUSEUM_THANKS, museumThanks, pickMuseumThanks } from '../public/js/artifacts.js?v=d42f7c62';
import { artifactsFeature } from '../public/js/features/artifacts-feature.js?v=9d281851';
import { holdMs } from '../public/js/read-time.js?v=3151fb1a';
import { DROP_ITEMS } from '../public/js/drop-tables-data.js?v=c696dc0a';

const PIECE = 'artifact_chicken_brick_piece1';
const MIRROR = 'artifact_mirror_with_scribbles';

function makeEngine(inv) {
  const log = [];
  const toasts = [];
  return {
    log,
    toasts,
    inv,
    pc: { currants: 50, imagination: 100, xp: 300 },
    pushActivity: (m) => log.push(m),
    toast: (m, ms) => toasts.push([m, ms]),
    achievement: () => assert.fail('no badge counter'),
    refreshPack: () => {},
    save: () => {},
    setData: () => {},
    param: () => null,
  };
}

describe('I760: the lines', () => {
  it('every line names what was given, reads right for one and for several, and fits the notice', () => {
    for (const { artifact } of Object.values(ARTIFACT_MAP)) {
      const { label, plural } = DROP_ITEMS[artifact];
      for (const kind of ['piece', 'relic']) {
        MUSEUM_THANKS[kind].forEach((_, i) => {
          for (const n of [1, 3]) {
            const line = museumThanks(kind, i, { n, label, plural });
            const name = label.replace(/^A /, '');
            assert.ok(line.includes(kind === 'relic' && n > 1 ? plural : name), line);
            if (n > 1) assert.match(line, /\b3\b/);
            assert.doesNotMatch(line, /undefined|the A |[\u2013\u2014]|\bglitch\b/i, line);
            assert.match(line, /thank/i, line);
            assert.ok(line.length <= 215, `${line.length}: ${line}`);
          }
        });
      }
    }
  });

  it('never picks the last one again, and every line can come up', () => {
    for (const count of [4, 5]) {
      for (let last = -1; last < count; last += 1) {
        const got = new Set();
        for (let r = 0; r < 100; r += 1) got.add(pickMuseumThanks(count, last, () => r / 100));
        assert.equal(got.has(last), false);
        assert.equal(got.size, last < 0 ? count : count - 1);
        for (const i of got) assert.ok(i >= 0 && i < count);
      }
    }
  });
});

describe('I760: donating', () => {
  beforeEach(() => artifactsFeature._reset());

  it('pieces and relics each get their own lines, never twice in a row, and nothing else', () => {
    const e = makeEngine({ [PIECE]: 40, [MIRROR]: 40 });
    for (const [id, name] of [[PIECE, 'Chicken-Shaped Brick'], [MIRROR, 'Mirror with Scribbles On It']]) {
      e.log.length = 0;
      for (let i = 0; i < 30; i += 1) assert.equal(artifactsFeature.runPackVerb(id, 'donate:1', e), true);
      assert.equal(e.inv[id], 10);
      e.log.forEach((line, i) => {
        assert.ok(line.includes(name), line);
        if (i) assert.notEqual(line, e.log[i - 1]);
      });
    }
    assert.deepEqual(e.pc, { currants: 50, imagination: 100, xp: 300 });
  });

  it('stays up longer than the plain line', () => {
    const e = makeEngine({ [MIRROR]: 1 });
    artifactsFeature.runPackVerb(MIRROR, 'donate:1', e);
    assert.equal(e.toasts.length, 1);
    assert.ok(holdMs(e.toasts[0][0], e.toasts[0][1]) > 2000 + holdMs('You donated 1 piece to the Archaeological Museum.', 3600));
  });
});

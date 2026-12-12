/**
 * Lane neonfix: 5b6b139 kept trant-looks.js's decoded bitmaps in a 32 MB LRU that closes what it
 * evicts. draw() waits on its bare still and its fruit atlas together, so the atlas arriving could
 * evict (and close) the still before draw pasted it: drawImage of a closed ImageBitmap throws, and
 * the tree never drew. Now a draw pins the bitmaps it waits on; an evicted one closes when the last
 * draw holding it is done.
 *
 * Run: node --test tests/trant-bitmap-pin.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { setTrantTables } from '../public/js/trants.js?v=cf0fe1a3';

const root = join(import.meta.dirname, '..');
setTrantTables(JSON.parse(readFileSync(join(root, 'public/assets/content/trants.json'), 'utf8')));

/** Bitmaps 2100 px square (17.6 MB each): a still and its atlas together pass the 32 MB budget. */
const SIDE = 2100;
const made = [];
const drawnClosed = [];
class FakeBitmap {
  constructor(url) {
    Object.assign(this, { url, width: SIDE, height: SIDE, closed: false });
    made.push(this);
  }
  close() { this.closed = true; }
}
globalThis.createImageBitmap = async (blob) => new FakeBitmap(blob.url);
/** The still answers at once, the fruit atlas a moment later (so the still is cached first). */
globalThis.fetch = async (url) => {
  const u = String(url);
  if (/_m\d+(_h\d+)?_fruit/.test(u)) await new Promise((r) => setTimeout(r, 5));
  return { ok: true, status: 200, blob: async () => ({ url: u }) };
};
globalThis.document = {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => ({
      clearRect() {},
      drawImage(bmp) {
        if (bmp.closed) {
          drawnClosed.push(bmp.url);
          throw new Error('InvalidStateError: The image source is detached');
        }
      },
    }),
  }),
};
globalThis.PIXI = {
  CanvasSource: class { constructor(o) { Object.assign(this, o); } },
  Texture: class { constructor(o) { Object.assign(this, o); this.orig = { width: 1, height: 1 }; } },
};

const { loadTrantLook, trantLook } = await import('../public/js/trant-looks.js?v=375585eb');

describe('neonfix: trant bitmaps are not closed under a draw', () => {
  it('a fruit tree whose atlas evicts its still from the cache still draws, and the still closes after', async () => {
    const look = trantLook('trant_fruit', 10, { classTsid: 'trant_fruit', maturity: 10, health: 10, fruitCount: 20, fruitCapacity: 40 });
    assert.ok(look.atlas && look.pieces.length && !look.url, 'a count between bare and full: still plus pieces');
    const texture = await loadTrantLook(look);
    assert.deepEqual(drawnClosed, [], 'no closed bitmap pasted');
    assert.ok(texture, 'the tree drew');
    const still = made.find((b) => !/_m\d+(_h\d+)?_fruit/.test(b.url));
    const atlas = made.find((b) => /_m\d+(_h\d+)?_fruit/.test(b.url));
    assert.equal(still.closed, true, 'the evicted still is closed once the draw is done');
    assert.equal(atlas.closed, false, 'the atlas stays cached');
  });
});

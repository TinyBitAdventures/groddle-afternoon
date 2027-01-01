/** W520 (Austin 2027-01-01, a picture of the fireworks show): the sparkle's stars were a half-size sheet stretched 2.7 times. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAT_OVERLAYS, drawFlatFrame, flatFrames } from '../public/js/overlay-art.js?v=1b604155';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../public/assets/sprites/overlays');
const json = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const more = json('overlays-more.json');

describe('W520: sharp sparkle stars', () => {
  it('every FLAT_OVERLAYS overlay is flat shapes through and through, one frame for each the sheet plays', () => {
    for (const key of FLAT_OVERLAYS) {
      const data = json(more[key].vector.file);
      const flat = flatFrames(data);
      assert.ok(flat, key);
      assert.equal(flat.frames.length, data.frames.length);
      // Nothing dropped on the way: every <use> is a shape to fill.
      flat.frames.forEach((f, i) => assert.equal(f.uses.length, (data.frames[i].match(/<use/g) || []).length));
      assert.ok(more[key].vector.order.every((c) => flat.frames[c]));
      for (const f of flat.frames) assert.deepEqual(f.view, more[key].box);
    }
  });

  it('a frame with a ramp, a filter or words is not flat', () => {
    const svg = (x) => `<svg xmlns="x" viewBox="0 0 10 10"><defs></defs>${x}</svg>`;
    const defs = '<path id="_p0" d="M0 0L1 1Z"/>';
    const use = '<use href="#_p0" transform="matrix(1 0 0 1 2 3)" fill="rgb(1,2,3)"/>';
    assert.equal(flatFrames({ defs, frames: [svg(use)] }).frames[0].uses[0].alpha, 1);
    assert.equal(flatFrames({ defs: `${defs}<filter id="_f0"></filter>`, frames: [svg(use)] }), null);
    assert.equal(flatFrames({ defs, frames: [svg(`<g>${use}</g>`)] }), null);
    assert.equal(flatFrames({ defs, frames: [svg(use.replace('_p0', '_p9'))] }), null);
    assert.equal(flatFrames({ defs, frames: [] }), null);
  });

  it('a star lands where the stage puts it, at the canvas\'s own size', () => {
    const calls = [];
    globalThis.Path2D ||= class { constructor(d) { this.d = d; } };
    const ctx = { setTransform: (...m) => calls.push(m), clearRect() {}, fill(p, rule) { calls.push(['fill', rule, this.globalAlpha]); } };
    const flat = { shapes: { _p0: { d: 'M0 0Z', rule: 'evenodd' } }, frames: [{ view: [-32, 14, 1000, 500], uses: [{ id: '_p0', m: [1, 0, 0, 1, 468, 264], fill: '#fff', alpha: 0.5 }] }] };
    drawFlatFrame(ctx, flat, 0, 2000, 1000);
    assert.deepEqual(calls[1], [2, 0, 0, 2, 1000, 500]);
    assert.deepEqual(calls[2], ['fill', 'evenodd', 0.5]);
  });
});

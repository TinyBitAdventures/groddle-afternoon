/**
 * I705: Camera Mode's whole-place button in the hallway of a single-room apartment building (js/bog-apartments.js:
 * all its floors and doors on one street): "Snap the whole building", one live frame of the street with whoever is there.
 * Those buildings only. Rules: js/home-shot.js buildingShotState; drawn by js/home-shot-render.js renderHomeShot;
 * asked and saved by features/snaps-feature.js (wholeState, snapWhole), the same way as a whole home's.
 * Run: node --test tests/whole-building-snap-i705.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HOME_SHOT_COPY, buildingShotState } from '../public/js/home-shot.js?v=06e8d0a9';
import { renderHomeShot } from '../public/js/home-shot-render.js?v=bae09061';
import { isBogApartmentStreet } from '../public/js/bog-apartments.js?v=6451e660';
import { WHOLE_SNAP } from '../public/js/snaps.js?v=6b6ed85c';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '../public/assets/streets');
const streets = readdirSync(dir).filter((f) => /^G[A-Z0-9]{12,14}\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));

describe('I705 the button', () => {
  it('is offered in the single-room buildings and on no other street', () => {
    const offered = streets.filter((s) => buildingShotState(s));
    assert.equal(offered.length, 4);
    for (const s of offered) assert.equal(isBogApartmentStreet(s.tsid), true, s.label);
    const st = buildingShotState(offered[0]);
    assert.equal(st.kind, 'building');
    assert.equal(st.label, 'Snap the whole building');
    assert.equal(st.failed, HOME_SHOT_COPY.buildingFailed);
  });

  it('is not the building\'s inside a home there, your own or one you visit', () => {
    const villa = streets.find((s) => s.quarter?.single);
    assert.equal(buildingShotState(villa, { inHome: true }), null);
    assert.equal(buildingShotState(villa, { visiting: true }), null);
    assert.equal(buildingShotState(null), null);
    assert.equal(buildingShotState({ quarter: villa.quarter }), null, 'no bounds: no picture');
  });
});

describe('I705 the picture', () => {
  it('is one live frame with every door in it, inside the sizes the site takes', async () => {
    for (const s of streets.filter((x) => x.quarter?.single)) {
      const st = buildingShotState(s);
      for (const d of s.quarter.lots) {
        const x = d.x - s.bounds.l;
        const y = d.y - s.bounds.t;
        assert.ok(x - d.w / 2 >= 0 && x + d.w / 2 <= st.frame.w && y - d.h >= 0 && y <= st.frame.h, `door ${d.lot}`);
      }
      const reads = [];
      const world = { children: [], x: -300, y: -80 };
      const engine = { entityLayer: { parent: world }, viewAt: (f, fn) => fn(), withoutHighlights: (fn) => fn() };
      const io = { read(c, o) { reads.push({ live: c === world, ...o }); return { width: Math.round(o.width * o.resolution), height: Math.round(o.height * o.resolution) }; } };
      for (const resolution of [1, 3]) {
        const shot = await renderHomeShot(engine, st, { resolution, io, timeoutMs: 0, maxW: WHOLE_SNAP.maxW, maxH: WHOLE_SNAP.maxH });
        assert.ok(shot.w <= WHOLE_SNAP.maxW && shot.h <= WHOLE_SNAP.maxH, `${shot.w}x${shot.h}`);
        assert.ok(Math.abs(shot.w / shot.h - st.frame.w / st.frame.h) < 0.01);
        assert.equal(shot.kind, 'building');
      }
      assert.equal(reads.length, 2);
      assert.ok(reads.every((r) => r.live), 'the scene itself, so whoever is there is in it');
    }
  });

  it('goes through the same Snap as any other (its place, its hidden names, its sizes)', () => {
    const src = readFileSync(join(here, '../public/js/features/snaps-feature.js'), 'utf8');
    assert.match(src, /if \(building\) return building;/);
    assert.match(src, /st\.frame \? renderHomeShot\(engine, st, fit\) : renderHomeLocation\(/);
    assert.match(src, /encodeSnap\(shot\.canvas, WHOLE_SNAP\)/);
  });
});

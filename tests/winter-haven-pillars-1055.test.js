/**
 * I1055: Winter Haven's pillars burn away and come back at another height when you jump into the icicles on the branches
 * (js/winter-haven-pillars.js, read off the recording WlAMZpSGPgQ).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as m from '../public/js/winter-haven-pillars.js?v=4f040f3c';
import { WINTER_HAVEN_BOARDWALK_Y, WINTER_HAVEN_BOUNDS, winterHavenStreet } from '../public/js/winter-walk-streets.js?v=b00dd0c7';
import { reachStreet } from '../public/js/builder/reach-graph.js?v=9a6c3272';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const away = { x: 700, y: 600 };
const inside = (ic) => ({ x: ic.x, y: ic.foot + 40 });
const run = (state, from, to, feet = null) => {
  const seen = { touched: [], stood: [] };
  for (let t = from; t <= to; t += 16) {
    const r = m.stepHaven(state, feet, t);
    seen.touched.push(...r.touched);
    seen.stood.push(...r.stood);
  }
  return seen;
};

describe('Winter Haven\'s changing pillars', () => {
  it('each branch\'s icicle works its own pillar: short, middle, tall, and round again', () => {
    for (const i of [0, 1, 2]) {
      const s = m.createHavenState();
      const heights = [s.heights[i]];
      let now = 1000;
      for (let k = 0; k < 3; k += 1) {
        assert.deepEqual(m.stepHaven(s, inside(m.HAVEN_PILLARS[i].icicle), now).touched, [i]);
        assert.deepEqual(run(s, now + 16, now + 3000, away).stood, [i]);
        heights.push(s.heights[i]);
        now += 4000;
      }
      const a = m.HAVEN_PILLARS[i].start;
      assert.deepEqual(heights, [a, (a + 1) % 3, (a + 2) % 3, a]);
      for (const j of [0, 1, 2]) if (j !== i) assert.equal(s.heights[j], m.HAVEN_PILLARS[j].start);
    }
  });

  it('goes as the recording does: fire at once, gone by 0.65 s, out at 1.5 s, empty, the icicle, standing at 2.5 s', () => {
    const s = m.createHavenState();
    m.stepHaven(s, inside(m.HAVEN_PILLARS[2].icicle), 0);
    const at = (t) => { m.stepHaven(s, away, t); return m.pillarNow(s, 2, t); };
    assert.ok(at(150).fire === 1 && at(150).solid && at(150).alpha === 1);
    const gone = at(700);
    assert.ok(gone.alpha === 0 && !gone.solid && gone.fire === 1);
    const dark = at(1800);
    assert.ok(dark.fire === 0 && dark.alpha === 0 && dark.drop === null);
    assert.ok(at(2250).drop > 0);
    const up = at(2700);
    assert.deepEqual([up.alpha, up.solid, up.drop, up.walk], [1, true, null, 434]);
  });

  it('holding on in the icicle is one touch, and a pillar already changing takes no other', () => {
    const s = m.createHavenState();
    const ic = m.HAVEN_PILLARS[0].icicle;
    assert.deepEqual(run(s, 0, 5000, inside(ic)).touched, [0]);
    const t = m.createHavenState();
    m.stepHaven(t, inside(ic), 0);
    m.stepHaven(t, away, 200);
    assert.deepEqual(m.stepHaven(t, inside(ic), 400).touched, []);
    m.stepHaven(t, null, 3000);
    assert.deepEqual(m.stepHaven(t, null, 3100).touched, [], 'feet on something: no touch');
  });

  it('the high one brings the fourth pillar down, once', () => {
    const s = m.createHavenState();
    m.stepHaven(s, inside(m.HAVEN_FOURTH.icicle), 0);
    assert.equal(m.fourthNow(s, 1800).loose, 0);
    assert.ok(m.fourthNow(s, 2200).loose > 0);
    assert.ok(m.fourthNow(s, 2700).solid);
    m.stepHaven(s, away, 5000);
    assert.deepEqual(m.stepHaven(s, inside(m.HAVEN_FOURTH.icicle), 9000).touched, []);
    assert.ok(m.fourthNow(s, 9000).solid);
    assert.match(m.havenSummary(s, 9000), /\+4$/);
  });

  it('the low icicles are in a jump\'s reach from the boardwalk, clear of a standing head, and the high one only from a tall pillar', () => {
    const floor = WINTER_HAVEN_BOARDWALK_Y - WINTER_HAVEN_BOUNDS.t;
    const jump = 136;
    for (const p of m.HAVEN_PILLARS) {
      assert.ok(floor - m.HAVEN_BODY.h > p.icicle.foot, `${p.id}: over a standing head`);
      assert.ok(floor - jump - m.HAVEN_BODY.h <= p.icicle.foot, `${p.id}: in a jump`);
    }
    const f = m.HAVEN_FOURTH.icicle;
    assert.ok(floor - jump - m.HAVEN_BODY.h > f.foot);
    assert.ok(m.HAVEN_PILLARS[2].at[0].walk - jump - m.HAVEN_BODY.h > f.foot, 'not from a short one');
  });

  it('at every mix of heights nothing strands you, the exit is reached, and each height is one jump from the next', () => {
    for (let k = 0; k < 54; k += 1) {
      const h = [k % 3, Math.floor(k / 3) % 3, Math.floor(k / 9) % 3];
      const street = winterHavenStreet();
      const B = WINTER_HAVEN_BOUNDS;
      const line = (id, x, half, walk) => ({ ...street.platforms.find((p) => p.id === 'plat_wh_pillar_1'), id, x1: x - half + B.l, x2: x + half + B.l, y1: walk + B.t, y2: walk + B.t });
      street.platforms = street.platforms.filter((p) => !/pillar/.test(p.id));
      m.HAVEN_PILLARS.forEach((p, i) => street.platforms.push(line(`plat_wh_pillar_${i + 1}`, p.x, p.at[h[i]].half, p.at[h[i]].walk)));
      if (k >= 27) street.platforms.push(line('plat_wh_pillar_4', m.HAVEN_FOURTH.x, m.HAVEN_FOURTH.half, m.HAVEN_FOURTH.walk));
      const res = reachStreet(street, [{ x: B.l + 250, y: WINTER_HAVEN_BOARDWALK_Y - 4, from: 'left' }]);
      assert.deepEqual(res.traps, [], h.join());
      assert.ok(res.surfaces.some((q) => q.line === 'plat_wh_landing' && q.reached), h.join());
    }
    const [a, b, c] = m.HAVEN_PILLARS[0].at;
    assert.ok(703 - a.walk <= 136 && a.walk - b.walk <= 136 && b.walk - c.walk <= 136);
  });

  it('the street starts with them as they stand, with every moving piece named, and the flames ship', () => {
    const decos = winterHavenStreet().layers.flatMap((l) => l.decos);
    for (const id of [...m.HAVEN_PILLARS.map((p) => p.id), 'haven_pillar_4', 'haven_twig_4', 'haven_twig_4b', 'haven_big_icicle']) assert.ok(decos.find((d) => d.id === id), id);
    assert.equal(decos.find((d) => d.id === 'haven_pillar_4').hidden, true);
    for (const p of m.HAVEN_PILLARS) assert.equal(decos.find((d) => d.id === p.id).h, p.at[p.start].h);
    assert.ok(existsSync(join(root, 'public', m.HAVEN_FLAME_ART)));
    assert.match(readFileSync(join(root, 'public/js/features/rebuilt-rooms-feature.js'), 'utf8'), /tickHaven\(engine, now\)/);
  });
});

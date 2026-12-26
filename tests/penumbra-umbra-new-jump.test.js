/**
 * Austin 2026-12-13: Penumbra's two steps (f2l to f2r 97 px, f3r to f4 95 px) and Umbra's climb from the
 * Seeyam Far door to the Penumbra teleporter (rises of 75 to 118 px) were over a new character's jump
 * (x0.7105 of the base, about 72 px): the trace (reach-graph) had a new character stuck on f2l and on
 * Umbra's far left ledge. Penumbra's steps are 60 px now, and Umbra has a half step beside each tall rise
 * (js/penumbra.js UMBRA_HALF_STEPS, through puzzle-triggers.json `platforms`). Checked with a margin at x0.62.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reachStreet, streetBuff } from '../public/js/builder/reach-graph.js?v=16d73812';
import { UMBRA_TSID, GIMBAP_BOP_TSID, collisionTeleportersOn } from '../public/js/collision-teleporters.js?v=bc9c3d63';
import { FLOORS, UMBRA_HALF_STEPS } from '../public/js/penumbra.js?v=e1992949';

const root = join(import.meta.dirname, '..');
const json = (rel) => JSON.parse(readFileSync(join(root, 'public', rel), 'utf8'));
const NEW = 0.7105;
const MARGIN = 0.62;
const floor = (id) => FLOORS.find((f) => f.id === id).y;

function reach(street, arrivals, jump) {
  const base = streetBuff(street).buff;
  return reachStreet(street, arrivals, { jumpGrab: true, buff: { ...base, jump: (base.jump ?? 1) * jump } });
}
const door = (id, x, y, w = 40, h = 60) => ({ id, x, y, w, h, connect: { label: id } });

describe('Penumbra: a new character climbs both steps', () => {
  const pen = json('assets/streets/GIFM2QAIQ1C31JV.json');
  // Every switch wall open (the squares opened them), as the trace did.
  const open = { ...pen, barriers: pen.barriers.filter((b) => !/^wall_w[035]$/.test(b.id)), doors: [] };
  open.doors = [door('f2r', 1800, floor('f2r')), door('f3r', 2000, floor('f3r')), door('f4', 1300, floor('f4')), door('exit', 1330, 618, 120, 152)];
  it('the steps are 60 px', () => {
    assert.equal(floor('f2l') - floor('f2r'), 60);
    assert.equal(floor('f3r') - floor('f4'), 60);
  });
  for (const jump of [NEW, MARGIN]) {
    it(`from the window room floor (f2l) at x${jump}: up to f2r, f3r, the top floor and the exit`, () => {
      const r = reach(open, [{ x: 1000, y: floor('f2l') - 14, from: 'f2l' }], jump);
      const missed = r.targets.filter((t) => t.kind === 'door' && !t.reachedFrom[0]).map((t) => t.id);
      assert.deepEqual(missed, []);
    });
  }
});

describe('Umbra: a new character climbs from the Seeyam Far door to the Penumbra teleporter', () => {
  const umbra = json('assets/streets/GDOSHD9J6NT2HUJ.json');
  const entry = json('assets/content/puzzle-triggers.json').streets.GDOSHD9J6NT2HUJ;
  const tp = door('to_penumbra', 640, 434, 60, 100);
  // The top floor's teleporter to Gimbap Bop (js/collision-teleporters.js), past the 103 px step at x 1196.
  const topRow = collisionTeleportersOn(UMBRA_TSID).find((r) => r.to === GIMBAP_BOP_TSID);
  const top = door('to_gimbap_bop', topRow.box.x, topRow.box.y, topRow.box.w, topRow.box.h);
  it('the puzzle entry carries every half step as a one-way line', () => {
    assert.equal(entry.platforms.length, UMBRA_HALF_STEPS.length);
    for (const p of entry.platforms) assert.equal(p.pc_perm, -1);
  });
  it('without the half steps a new character is stuck (the trace)', () => {
    const r = reach({ ...umbra, doors: [tp, top] }, [{ x: 1770, y: 1400, from: 'Seeyam' }], NEW);
    assert.equal(r.targets.find((t) => t.id === 'to_penumbra').reachedFrom[0], false);
    assert.equal(r.targets.find((t) => t.id === 'to_gimbap_bop').reachedFrom[0], false);
  });
  for (const jump of [NEW, MARGIN]) {
    it(`with them, at x${jump}: the Penumbra teleporter and the top one to Gimbap Bop`, () => {
      const plats = [...umbra.platforms, ...entry.platforms.map(({ why, ...p }) => p)];
      const r = reach({ ...umbra, platforms: plats, doors: [tp, top] }, [{ x: 1770, y: 1400, from: 'Seeyam' }], jump);
      assert.equal(r.targets.find((t) => t.id === 'to_penumbra').reachedFrom[0], true);
      assert.equal(r.targets.find((t) => t.id === 'to_gimbap_bop').reachedFrom[0], true, 'and on up to the top teleporter');
    });
  }
});

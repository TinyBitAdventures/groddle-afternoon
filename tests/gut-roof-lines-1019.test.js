/**
 * #1019 (reopened 2026-12-06): on the gut tubes, with gravity turned over, the head rose through
 * some of a tube's roof lines into the rock and on into the next tube. Those lines are Tiny Speck's
 * pc_perm -1 (solid from above only): Duodenal Browns' inner roof plat_1352511238156 (added
 * 2012-11-10) and its sibling ..155, and more found here. gut-gravity.js gutCeilingIds counted only
 * pc_perm 1 or null as ceilings. Austin 2026-12-06: patch them, solid from below while gravity is
 * reversed only (GUT_ROOF_LINES; the street data stays Tiny Speck's, inventions ours-gut-roof-lines).
 *
 * The check: on each of the five gut streets, stand on every reached floor under every pc_perm -1
 * line with room for the body, where no tube opens over the line (a ceiling a body height up: a
 * tube's floor is entered from below, as Glitch's one-way floors are), and turn gravity over. A
 * head that ends more than THROUGH px over the line went through it.
 * Run: node --test tests/gut-roof-lines-1019.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { flipArc, reachStreet, streetWorld } from '../public/js/builder/reach-graph.js?v=135e7df0';
import { GUT_ROOF_LINES, ceilingYAt, gutCeilingIds } from '../public/js/gut-gravity.js?v=a4f3939b';
import { gravityFlipStreets, shippedStreetFiles } from '../tools/builder/validator-context.mjs';
import { shippedArrivals } from '../tools/builder/calibrate.mjs';

const root = join(import.meta.dirname, '..');
const readStreet = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const THROUGH = 8;
const STREETS = [...gravityFlipStreets()].sort();
const { byStreet } = shippedArrivals(shippedStreetFiles());

/**
 * The street's reach with gravity turned over, and the rises through one-way lines. `patched`
 * false: as before GUT_ROOF_LINES (gutCeilingIds keys them by tsid, so the copy's is changed).
 */
function rises(tsid, patched) {
  const street = patched ? readStreet(tsid) : { ...readStreet(tsid), tsid: `${tsid}-unpatched` };
  const r = reachStreet(street, byStreet.get(tsid.slice(1)) || [], { gravityFlip: true });
  const runs = r.surfaces.filter((q) => q.reached && q.line);
  const reachedAt = (id, x) => runs.some((q) => q.line === id && x >= Math.min(q.x1, q.x2) - 6 && x <= Math.max(q.x1, q.x2) + 6);
  const world = streetWorld(street, { gravityFlip: true });
  world.onLand = () => 0;
  const h = world.flip.height;
  const through = new Map();
  for (const L of world.lines) {
    if (L.pcPerm !== -1) continue;
    for (let i = 1; i < 12; i += 1) {
      const x = L.x1 + ((L.x2 - L.x1) * i) / 12;
      const yL = ceilingYAt(L, x);
      let below = null;
      let above = null;
      for (const p of world.lines) {
        if (p === L) continue;
        const y = ceilingYAt(p, x);
        if (y == null) continue;
        if (y > yL + 1 && (!below || y < below.y)) below = { p, y };
        if (y < yL - 1 && (!above || y > above.y)) above = { p, y };
      }
      if (!below || !(below.p.pcPerm === -1 || below.p.pcPerm == null) || !reachedAt(below.p.id, x)) continue;
      if (below.y - yL < h) continue;
      if (above && (above.p.pcPerm === 1 || above.p.pcPerm == null) && yL - above.y >= h) continue;
      const a = flipArc(world, { x, y: below.y - 0.5, vx: 0, vy: 0, onGround: true }, { inverted: true });
      const past = yL - ((a.rest ? a.rest.y : a.minY) - h);
      if (past > THROUGH) through.set(L.id, Math.max(through.get(L.id) || 0, Math.round(past)));
    }
  }
  const reached = new Set(runs.filter((q) => !String(q.line).startsWith('floor@')).map((q) => q.line));
  return { through, reached };
}

const before = new Map(STREETS.map((t) => [t, rises(t, false)]));
const after = new Map(STREETS.map((t) => [t, rises(t, true)]));

describe('#1019 the gut tubes\' one-way roof lines hold a head while gravity is turned over', () => {
  it('repro: unpatched, the head rises through Duodenal Browns\' inner roof (..156) and its sibling (..155)', () => {
    const d = before.get('GA9TKSRJ7LD3SGK').through;
    assert.ok(d.get('plat_1352511238156') > 300, `..156: ${d.get('plat_1352511238156')} px`);
    assert.ok(d.get('plat_1352511238155') > 20, `..155: ${d.get('plat_1352511238155')} px`);
  });

  it('the patch is exactly the lines a head rose through, street by street', () => {
    for (const tsid of STREETS) {
      const leaks = [...before.get(tsid).through.keys()].sort();
      assert.deepEqual(leaks, [...(GUT_ROOF_LINES[tsid] || [])].sort(), tsid);
    }
    assert.deepEqual(Object.keys(GUT_ROOF_LINES).filter((t) => !STREETS.includes(t)), [], 'only gut streets');
  });

  it('patched, no head goes through any one-way line on the five streets', () => {
    for (const tsid of STREETS) assert.deepEqual([...after.get(tsid).through], [], tsid);
  });

  it('every patched line is Tiny Speck\'s pc_perm -1 and stays so in the street data', () => {
    for (const [tsid, ids] of Object.entries(GUT_ROOF_LINES)) {
      const street = readStreet(tsid);
      for (const id of ids) assert.equal(street.platforms.find((p) => p.id === id)?.pc_perm, -1, `${tsid} ${id}`);
      for (const id of ids) assert.ok(gutCeilingIds(street).has(id), `${id} holds a reversed head`);
    }
    assert.equal(gutCeilingIds({ tsid: 'GA9TKSRJ7LD3SGK', platforms: [{ id: 'plat_1351817177530', pc_perm: -1 }] }).size, 0, 'other one-way lines do not');
  });

  it('holding them loses no reach (..156 is now reached as a roof a head presses, not a floor on the rock)', () => {
    // #1019 (second review): unpatched, Greyving Grays' left shaft wall piece (..106) lets the head
    // through into the rock, and the model's only way onto ..106, ..108 and the left wall's teeth
    // (..518, ..520) went that way. The game lands on ..106 and ..108 from the grey beam's rise
    // (gut-sweep-1019.test.js), a rise the model does not flip back from (it drops an arrival to
    // the floor and flips back within 45 frames); no flip from a floor lands on any of the four.
    // #1611 (7cc9bc097): a ceiling end now closes where a wall carries on up past it, so the unpatched model no
    // longer reaches those four through the rock either: holding the roof lines loses nothing anywhere.
    const throughRock = {};
    for (const tsid of STREETS) {
      const lost = [...before.get(tsid).reached].filter((id) => !after.get(tsid).reached.has(id)).sort();
      assert.deepEqual(lost, throughRock[tsid] || [], tsid);
    }
  });

  it('with gravity the right way up nothing changes: only the reversed step asks gutCeilingIds', () => {
    const src = readFileSync(join(root, 'public/js/features/puzzles-feature.js'), 'utf8');
    assert.match(src, /ceilings: def\.ceilings \? gutCeilingIds\(street\) : null/);
    assert.equal(streetWorld(readStreet('GA9TKSRJ7LD3SGK')).flip, null);
  });

  it('an inventions entry says it departs from Tiny Speck\'s data', () => {
    const inv = JSON.parse(readFileSync(join(root, 'tools/inventions/inventions.json'), 'utf8'));
    const e = inv.entries.find((x) => x.id === 'ours-gut-roof-lines');
    assert.ok(e, 'ours-gut-roof-lines');
    assert.match(e.why, /pc_perm -1/);
    assert.ok(e.where.some((w) => w.symbol === 'GUT_ROOF_LINES'));
  });
});

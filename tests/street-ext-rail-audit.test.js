/**
 * RAIL AUDIT (lane seam1114, after #1114): every shipped street extension swept at the rail screen
 * (1912 x 914, the Social drawer folded to its rail, ~41 to 60 world px past the end). The gate had
 * swept 1,023 of the 1,382 on the four drawer-open screens only. The commonest fault there: a copy
 * that reaches back over the end, cut straight by the extension's clip where the end's own art is
 * open (a pale grass slab on the savanna's front layer, rock pillars, Seeyam Far's cliff faces).
 * The builder's REPAIR rules (STRADDLE) leave such copies out; these streets were not on its list.
 * Each street below is now built with the REPAIR rules (repair.json), was swept before and after at every
 * gate screen (both rail screens too) and passed, and shows less straight edge at the end beside the rail by eye.
 * Run: node --test tests/street-ext-rail-audit.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SEAM_NEAR, decoBox, fileHash, readGate, readRepair, readSeam, spriteAlpha, straddleKeep } from '../tools/street-ext/build.mjs';
import { GATE_SCREENS } from '../tools/street-ext/gate.mjs';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

/** Batches 1 and 3 (rail audit): street, name. */
export const RAIL_AUDIT_FIXED = Object.freeze({
  GA5134PC0J52VC3: "Rube's Way 5",
  GA513S9U0J52SKD: 'Boor Bane F',
  GA5GILERBSB25H2: 'Diami Quarry',
  GA5J0NEMIMB2OQ0: 'Tachyl Grit',
  // Batch 3: bushes and rock faces on the middleground cut at the end.
  GCR10157DMK1L0G: 'Addingfoot Trip',
  GCR101UN0NJ1QPQ: 'Middle Arbor',
  GA9DNG6KMHP2AKF: 'Zatar Matar',
  GA9LU1276F92KDP: 'Yuca Litt',
  GA9G6MA4P6923PH: 'Canary Send',
  GCR10S7GVKJ1ABI: 'Verdant Green',
  GA9IUTR8JJN28MF: 'Bobo Mondo',
  GCR29V8S4Q12IF4: 'Yan Jaggery',
  // Batch 6 (v0.102.0): rock pillars and blocks cut at the end.
  GDO97PV01MQ236V: 'Billore Crys',
  GHV2JBHA9152QAS: 'Laroo Ledge',
  GHVT7SA9QT221J2: 'Malaren Urge',
  GHVLCNLR783251B: 'Mien Evoke',
  // Batch 7 (v0.102.0): a rock face or dark block cut straight at the end.
  GIFDIDJT0GU1CR8: 'Ratin Jot Jog',
  GIFF72DU3O727EA: 'Balkao Blvd',
  GIFK06CR2JC2K51: 'Zalaib Labra',
});

/** The copies the builder's STRADDLE reader (with NEAR STRADDLE) would leave out of a shipped extension. */
function wallsIn(tsid) {
  const street = json(`public/assets/streets/${tsid}.json`);
  const ext = json(`public/assets/street-ext/${tsid}.json`);
  const W = street.bounds.r - street.bounds.l;
  const walls = [];
  for (const [id, list] of Object.entries(ext.right.layers)) {
    const layer = street.layers.find((l) => l.id === id);
    const mg = id === 'middleground';
    const lw = mg ? W : layer.w;
    const loc = (d) => (mg ? { x: d.x - street.bounds.l, y: d.y - street.bounds.t } : { x: d.x, y: d.y });
    const own = (layer.decos || []).map((deco, index) => ({ deco, index, at: loc(deco), box: decoBox(deco, loc(deco)) }));
    const copies = list.map((deco, index) => {
      const at = loc(deco);
      return { p: { deco, index, at, box: decoBox(deco, at) }, x: at.x, y: at.y, z: deco.z };
    });
    const kept = straddleKeep(copies, own, lw, spriteAlpha, null, SEAM_NEAR);
    for (const c of copies) if (!kept.includes(c)) walls.push(`${id}:${c.p.deco.sprite}@${c.p.deco.x},${c.p.deco.y}`);
  }
  return walls;
}

describe('rail audit batches 1 and 3: no copy cut straight at the end', () => {
  const index = json('public/assets/street-ext/index.json').streets;
  const gate = readGate().streets;
  const listed = readRepair();
  for (const [tsid, name] of Object.entries(RAIL_AUDIT_FIXED)) {
    it(`${name} (${tsid})`, () => {
      assert.equal(index[tsid], 1, 'ships its extension');
      assert.ok(listed.has(tsid), 'built with the REPAIR rules');
      assert.deepEqual(wallsIn(tsid), [], 'copies cut straight at the end where the end is open');
      const g = gate[tsid];
      const text = readFileSync(join(root, 'public/assets/street-ext', `${tsid}.json`), 'utf8');
      assert.equal(g.file, fileHash(text), 'the gate swept this very file');
      assert.equal(g.pass, true);
      for (const sc of GATE_SCREENS) assert.ok(g.screens[sc] && !g.screens[sc].missing, `swept at ${sc}`);
    });
  }
});

/**
 * Batch 2 (rail audit): with the cut copies left out, the backstop stood as a slab past the end
 * (the gate's slab class at austin and fhd-wide), so these ship the repair build by hand with no
 * backstop, as Seeyam Far does (#1114).
 */
export const RAIL_AUDIT_HAND = Object.freeze({
  GA53D0DJQMB2B4S: 'Meion Nsut',
  GA5IUQRKIMB2SGF: 'Larvik Skarn',
  // Batch 4: a blurred shadow box cut at the end.
  GA9RKS1O05F33Q1: 'Mental Space',
  // Batch 6 (v0.102.0): a sky-coloured or pale block where the backstop stood past the end.
  GHFJ78CBJ6J2MLM: 'Tsava Tsokola',
  GHFHUF5304J2F70: "Bon'thu Bins",
  GHFM9ORBM1J2BS4: 'Kilamu Lamme',
  // Batch 7 (v0.102.0): the backstop stood as a pale sky block above the hill.
  GIF5JTDA5EC2A02: 'Marl Pegma',
});

describe('rail audit batch 2: no copy cut straight at the end, and no backstop slab', () => {
  const index = json('public/assets/street-ext/index.json').streets;
  const gate = readGate().streets;
  for (const [tsid, name] of Object.entries(RAIL_AUDIT_HAND)) {
    it(`${name} (${tsid})`, () => {
      assert.equal(index[tsid], 1, 'ships its extension');
      const hand = json(`tools/street-ext/hand/${tsid}.json`);
      assert.equal(hand.made, 'hand');
      assert.equal(hand.repair, 1, 'the repair build');
      const ext = json(`public/assets/street-ext/${tsid}.json`);
      assert.deepEqual(ext.right.backstop, [], 'no backstop');
      assert.deepEqual(wallsIn(tsid), [], 'copies cut straight at the end where the end is open');
      const g = gate[tsid];
      const text = readFileSync(join(root, 'public/assets/street-ext', `${tsid}.json`), 'utf8');
      assert.equal(g.file, fileHash(text), 'the gate swept this very file');
      assert.equal(g.pass, true);
      for (const sc of GATE_SCREENS) assert.ok(g.screens[sc] && !g.screens[sc].missing, `swept at ${sc}`);
    });
  }
});

/** The gate swept the shipped file at every screen, both rail screens too, and it passed. */
function assertGated(tsid) {
  const g = readGate().streets[tsid];
  const text = readFileSync(join(root, 'public/assets/street-ext', `${tsid}.json`), 'utf8');
  assert.equal(g.file, fileHash(text), 'the gate swept this very file');
  assert.equal(g.pass, true);
  for (const sc of GATE_SCREENS) assert.ok(g.screens[sc] && !g.screens[sc].missing, `swept at ${sc}`);
}

/** Copies of `sprite` on the walking layers that start before the layer's end (cut straight at it). */
function cutCopies(tsid, sprite) {
  const street = json(`public/assets/streets/${tsid}.json`);
  const ext = json(`public/assets/street-ext/${tsid}.json`);
  const cut = [];
  for (const [id, list] of Object.entries(ext.right.layers)) {
    if (id === 'middleground') continue;
    const layer = street.layers.find((l) => l.id === id);
    for (const d of list) if (d.sprite === sprite && decoBox(d, { x: d.x, y: d.y }).x0 < layer.w) cut.push(`${id}@${d.x},${d.y}`);
  }
  return cut;
}

describe('rail audit batch 5', () => {
  const index = json('public/assets/street-ext/index.json').streets;
  it('Boor Bane A (GA5132LA0J526JJ): no plank copy cut straight at the end (hand)', () => {
    assert.equal(index.GA5132LA0J526JJ, 1);
    assert.equal(json('tools/street-ext/hand/GA5132LA0J526JJ.json').made, 'hand');
    assert.deepEqual(cutCopies('GA5132LA0J526JJ', 'stalagmite_base_3'), []);
    assertGated('GA5132LA0J526JJ');
  });
  for (const [tsid, name] of Object.entries({ GA9IROT9NAO2D0T: 'Vatch Val', GA9RM4IT05F3B4M: 'Savanna Sunset' })) {
    it(`${name} (${tsid}): no backstop block past the end (hand)`, () => {
      assert.equal(index[tsid], 1);
      assert.equal(json(`tools/street-ext/hand/${tsid}.json`).made, 'hand');
      assert.deepEqual(json(`public/assets/street-ext/${tsid}.json`).right.backstop, []);
      assertGated(tsid);
    });
  }
  for (const [tsid, name] of Object.entries({ GA51B2OQAK623EF: 'Murrukku Meander', GA5OO9PJC8T26KE: 'Bossam Preserve' })) {
    it(`${name} (${tsid}): built with the SEAM rules`, () => {
      assert.equal(index[tsid], 1);
      assert.ok(readSeam().has(tsid));
      assert.equal(json(`public/assets/street-ext/${tsid}.json`).seam, 1);
      assertGated(tsid);
    });
  }
});

/**
 * #993 (lane artpicks, 2026-12-11): the straight edges still seen past street ends with the Social
 * panel folded to its rail (tools/gaps/public-gaps.json F525's streets and Vada Widens, swept at both
 * rail screens). Dust Path 1A showed a plank copy cut straight at the end, a rectangle beside the
 * rail; it ships the repair build by hand without it. Tried and kept as they ship: Bokkeum Habitat,
 * Arkose Gabbro, High Jumper's Gully and Doora Dooms (the REPAIR rules drew the same at the rail;
 * END CUT drew High Jumper's Gully's cliff cut straight), Motala Dun (the repair build stood a
 * backstop slab, and with none a dark block showed), Bon'thu Bins and Vada Widens (hand files already).
 */
describe('#993: no rectangle cut at the end beside the rail', () => {
  const index = json('public/assets/street-ext/index.json').streets;
  it("Dust Path 1A (GA5P9MNTJK42IJS): no plank copy cut straight at the end (hand)", () => {
    assert.equal(index.GA5P9MNTJK42IJS, 1);
    const hand = json('tools/street-ext/hand/GA5P9MNTJK42IJS.json');
    assert.equal(hand.made, 'hand');
    assert.equal(hand.repair, 1, 'the repair build');
    assert.deepEqual(cutCopies('GA5P9MNTJK42IJS', 'stalagmite_base_3'), []);
    assertGated('GA5P9MNTJK42IJS');
  });
});

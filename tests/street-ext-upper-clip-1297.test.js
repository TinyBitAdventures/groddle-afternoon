/**
 * #1297 (Kaiya Kit GHFR1N2PUMI2C7A and ~68 tall sibling streets, root R34): copied upper-tier
 * decos that straddle the extension clip boundary (x = lw) into open air were vertically sliced
 * by street-render's street-ext-clip mask because:
 *   1. isLedge missed pieces whose top sat more than LEDGE_NEAR (50 px) above the platform;
 *   2. endOccupancy (OCCUPY_W = 240) picked up ledges ending short of the boundary across open air;
 *   3. straddleKeep only ran on repair.json streets;
 *   4. tools/edge-sweep/sweep.mjs only framed the bottom walk tier on tall streets (H >= 1400).
 *
 * Fix: UPPER STRADDLE in tools/street-ext/build.mjs runs straddleKeep on upper-tier copies
 * (y1 < lgy - GROUND_BAND) for tall streets (H >= UPPER_STRADDLE_H) without touching ground-tier
 * copies, lifts, or backstop; tools/edge-sweep/score.mjs + sweep.mjs (--upper) can frame upper
 * tiers on tall streets too.
 * Run: node --test tests/street-ext-upper-clip-1297.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GROUND_BAND,
  UPPER_STRADDLE_H,
  buildExtension,
  decoBox,
  fileHash,
  readGate,
  spriteAlpha,
  straddleKeep,
  upperStraddleKeep,
} from '../tools/street-ext/build.mjs';
import { TALL_STREET_H, UPPER_TIER_MIN_ABOVE, upperTierYs } from '../tools/edge-sweep/score.mjs';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { edgeMirrorGroundY } from '../public/js/street-render.js?v=ef03e18d';

const root = join(import.meta.dirname, '..');
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const manifest = new Set(json('public/assets/decos/manifest.json'));
const index = json('public/assets/street-ext/index.json').streets;

const KAIYA_KIT = 'GHFR1N2PUMI2C7A';
const TALL_SIBLINGS = [
  'GHFR1N2PUMI2C7A', // Kaiya Kit (1500x2000)
  'GLI1D5DO1671QPA', // The Other Drop (2000x4000)
  'GIF28GT9KE72QQG', // Bebingka Bridge (1500x2400)
  'GDOVUDD84DD2U4U', // Boorgal Broods (2000x1500)
  'GA5DVVGJQQ5237U', // Firdaus Finds (1500x2000)
  'GA5JI29VIMB2SDT', // Essec Zyte (2000x3000)
];

function upperStraddlersIn(tsid, ext = json(`public/assets/street-ext/${tsid}.json`)) {
  const street = json(`public/assets/streets/${tsid}.json`);
  const W = street.bounds.r - street.bounds.l;
  const H = street.bounds.b - street.bounds.t;
  const gy = edgeMirrorGroundY(platformsScreen(street), 'right', H);
  const bad = [];
  for (const [id, list] of Object.entries(ext.right.layers || {})) {
    const layer = street.layers.find((l) => l.id === id);
    const mg = id === 'middleground';
    const lw = mg ? W : layer.w;
    const lh = mg ? H : layer.h;
    const lgy = gy - (H - lh);
    const loc = (d) => (mg ? { x: d.x - street.bounds.l, y: d.y - street.bounds.t } : { x: d.x, y: d.y });
    const own = (layer.decos || []).map((deco, i) => ({ deco, index: i, at: loc(deco), box: decoBox(deco, loc(deco)) }));
    const copies = list.map((deco, i) => {
      const at = loc(deco);
      return { p: { deco, index: i, at, box: decoBox(deco, at) }, x: at.x, y: at.y, z: deco.z };
    });
    const upper = copies.filter((c) => c.p.box.y1 < lgy - GROUND_BAND);
    if (!upper.length) continue;
    const kept = new Set(straddleKeep(upper, own, lw, spriteAlpha));
    for (const c of upper) {
      if (!kept.has(c)) bad.push(`${id}:${c.p.deco.sprite}@${c.p.deco.x},${c.p.deco.y}`);
    }
  }
  return bad;
}

describe('#1297: upperStraddleKeep (pure)', () => {
  const piece = (sprite, x, y, w, h, index) => {
    const deco = { sprite, x, y, w, h };
    return { deco, index, at: { x, y }, box: decoBox(deco, { x, y }) };
  };
  const solid = () => null;

  it('drops an upper-tier copy straddling lw against open air, while preserving ground-tier and backed upper copies', () => {
    const lw = 1500;
    const lgy = 1766;
    const ceiling = piece('ceiling_rock', 1400, 120, 300, 120, 0);
    const openLedge = piece('alakol_beach_1', 827, 895, 648, 73, 1);
    const groundPiece = piece('ground_dirt', 900, 1820, 400, 120, 2);
    const own = [ceiling, openLedge, groundPiece];
    const copies = [
      { p: ceiling, x: 1550, y: 120, z: 1 }, // upper, backed at lw by own ceiling
      { p: openLedge, x: 1777, y: 890, z: 2 }, // upper (y1=890 < 1566), straddles lw=1500 in open air
      { p: groundPiece, x: 1650, y: 1820, z: 3 }, // ground tier (y1=1820 >= 1566), never touched by upperStraddleKeep
    ];
    const kept = upperStraddleKeep(copies, own, lw, lgy, solid);
    assert.deepEqual(kept.map((c) => c.p.deco.sprite), ['ceiling_rock', 'ground_dirt']);
  });
});

describe('#1297: Kaiya Kit and tall extended sibling streets have no sliced upper-tier straddlers', () => {
  it('Kaiya Kit (GHFR1N2PUMI2C7A) removes the sliced mid-tier alakol_beach_1 and keeps its ground extension shipped', () => {
    assert.equal(index[KAIYA_KIT], 1, 'Kaiya Kit stays shipped');
    const text = readFileSync(join(root, 'public/assets/street-ext', `${KAIYA_KIT}.json`), 'utf8');
    const ext = JSON.parse(text);
    const g = readGate().streets[KAIYA_KIT];
    assert.equal(g.pass, true);
    assert.equal(g.file, fileHash(text), 'gate hash matches the regenerated file');
    const layer = ext.right.layers.T_1309194693410 || [];
    assert.ok(layer.length >= 60, 'ground and backed ceiling art stay intact');
    assert.ok(!layer.some((d) => d.sprite === 'alakol_beach_1' && d.y === 890 && d.x === 1777), 'sliced mid-tier beach ledge is gone');
    assert.deepEqual(upperStraddlersIn(KAIYA_KIT, ext), []);
    const rebuilt = buildExtension(json(`public/assets/streets/${KAIYA_KIT}.json`), { available: manifest });
    assert.deepEqual(upperStraddlersIn(KAIYA_KIT, rebuilt), []);
  });

  it('key tall sibling streets carry zero vertically sliced upper-tier open-air straddlers', () => {
    for (const tsid of TALL_SIBLINGS) {
      assert.equal(index[tsid], 1, `${tsid} stays shipped`);
      assert.deepEqual(upperStraddlersIn(tsid), [], `${tsid}: no sliced upper-tier open-air straddlers`);
    }
  });

  it('every shipped generated tall street (H >= UPPER_STRADDLE_H) has zero upper-tier open-air straddlers', () => {
    const remaining = [];
    for (const tsid of Object.keys(index)) {
      const street = json(`public/assets/streets/${tsid}.json`);
      const H = street.bounds.b - street.bounds.t;
      if (H < UPPER_STRADDLE_H) continue;
      const ext = json(`public/assets/street-ext/${tsid}.json`);
      if (ext.made === 'hand') continue;
      const bad = upperStraddlersIn(tsid, ext);
      if (bad.length) remaining.push(`${tsid}: ${bad.join(', ')}`);
    }
    assert.deepEqual(remaining, []);
  });
});

describe('#1297: edge-sweep upper-tier sampling for tall streets', () => {
  it('returns no upper tiers for standard-height streets and finds upper tiers on tall streets', () => {
    assert.deepEqual(upperTierYs([{ x1: 0, y1: 300, x2: 1000, y2: 300, pcPerm: -1 }], 1000, 900), []);
    const kaiya = json(`public/assets/streets/${KAIYA_KIT}.json`);
    const H = kaiya.bounds.b - kaiya.bounds.t;
    const plats = platformsScreen(kaiya);
    const gy = edgeMirrorGroundY(plats, 'right', H);
    assert.ok(H >= TALL_STREET_H);
    const tiers = upperTierYs(plats, H, gy);
    assert.ok(tiers.length >= 2, `Kaiya Kit upper tiers: ${tiers}`);
    assert.ok(tiers.every((y) => y < gy - UPPER_TIER_MIN_ABOVE), 'every tier is well above the bottom walk line');
    assert.ok(tiers.some((y) => y >= 800 && y <= 1100), 'includes the mid-tier cave ledge band');
  });

  it('wires --upper in tools/edge-sweep/sweep.mjs without changing default gate runs', () => {
    const src = readFileSync(join(root, 'tools/edge-sweep/sweep.mjs'), 'utf8');
    assert.match(src, /upperTierYs\(plats, H, groundY\)/);
    assert.match(src, /if \(args\.upper && at\.tiers\.length\)/);
  });
});

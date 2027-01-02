/**
 * Street art fixes (js/street-fixes.js, features/street-fixes-feature.js): small mends to Tiny
 * Speck's street art, kept out of the street files and listed with their reason.
 * Run: node --test tests/street-fixes.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STREET_FIXES, applyStreetFixes, streetFixBarriers, streetFixDecos, streetFixFor, streetFixLadders, streetFixPlatforms } from '../public/js/street-fixes.js?v=68034705';
import { ladderTopDeck, platformsScreen, wallsScreen } from '../public/js/street-model.js?v=baab7932';
import { LADDER_GAP_FIXES } from '../public/js/ladder-gap-fixes.js?v=5fdf3b27';
import { drawnSpan, findLadderGaps, LADDER_ART, LADDER_PIECE } from '../tools/ladder-gaps.mjs';
import { vineTiles } from '../public/js/tower-rooms.js?v=e636bd28';
import { STREET_FIXES_FEATURE_ID, streetFixesFeature } from '../public/js/features/street-fixes-feature.js?v=43447c1e';
import { FEATURES } from '../public/js/features/index.js?v=0c5ff694';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const street = (tsid) => JSON.parse(readFileSync(join(pub, 'assets/streets', `${tsid}.json`), 'utf8'));
const middle = (s) => s.layers.find((l) => l.id === 'middleground');

describe('the fixes table', () => {
  it('every fix names a shipped street, says why, and adds only decos whose art ships, patches existing ladders, or adds valid platforms', () => {
    for (const [tsid, fix] of Object.entries(STREET_FIXES)) {
      assert.ok(existsSync(join(pub, 'assets/streets', `${tsid}.json`)), tsid);
      assert.ok(fix.why && fix.why.length > 20, `${tsid} why`);
      const decos = fix.decos || [];
      const ladders = fix.ladders || [];
      const platforms = fix.platforms || [];
      assert.ok(decos.length > 0 || ladders.length > 0 || platforms.length > 0, `${tsid} decos, ladders, or platforms`);
      const s = street(tsid);
      const ids = new Set();
      for (const d of decos) {
        assert.match(d.id, /^fix_g?\d+_/, `${tsid} deco ids name their register or report row`);
        assert.ok(!ids.has(d.id), d.id);
        ids.add(d.id);
        assert.ok(existsSync(join(pub, 'assets/decos/groddle', `${d.sprite}.webp`)), `${d.sprite} art`);
        if (d.layer !== undefined) {
          assert.ok(s.layers.some((l) => l.id === d.layer), `${tsid} layer ${d.layer} exists in street`);
        }
        for (const k of ['x', 'y', 'w', 'h', 'z', 'r']) assert.ok(Number.isFinite(d[k]), `${d.id} ${k}`);
      }
      const ladIds = new Set();
      for (const l of ladders) {
        assert.ok(l.id && !ladIds.has(l.id), `${tsid} unique ladder id`);
        ladIds.add(l.id);
        assert.ok(s.ladders.some((sl) => sl.id === l.id), `${tsid} ladder ${l.id} exists in street`);
        assert.ok(['x', 'y', 'w', 'h'].some((k) => Number.isFinite(l[k])), `${tsid} ladder ${l.id} has numeric override`);
      }
      const platIds = new Set();
      for (const p of platforms) {
        assert.match(p.id, /^fix_/, `${tsid} platform id starts with fix_`);
        assert.ok(!platIds.has(p.id), `${tsid} unique platform id ${p.id}`);
        platIds.add(p.id);
        for (const k of ['x1', 'y1', 'x2', 'y2']) assert.ok(Number.isFinite(p[k]), `${p.id} ${k}`);
        assert.equal(p.pc_perm, -1, `${p.id} standable`);
        assert.equal(p.item_perm, -1, `${p.id} item standable`);
      }
    }
    assert.equal(streetFixFor('NOPE'), null);
  });

  it('the street files stay as the source has them: a fix is added at load, once', () => {
    for (const tsid of Object.keys(STREET_FIXES)) {
      const s = street(tsid);
      const beforeByLayer = new Map(s.layers.map((l) => [l.id, (l.decos || []).length]));
      const beforePlats = s.platforms.length;
      const fixDecos = STREET_FIXES[tsid].decos || [];
      const fixLadders = STREET_FIXES[tsid].ladders || [];
      const fixPlatforms = STREET_FIXES[tsid].platforms || [];
      const fixBarriers = STREET_FIXES[tsid].barriers || [];
      const fixFlags = STREET_FIXES[tsid].lineEndsAtWalls ? 1 : 0;
      for (const l of s.layers) {
        assert.ok(!(l.decos || []).some((d) => String(d.id || '').startsWith('fix_')), `${tsid} ${l.id} holds no fix`);
      }
      assert.ok(!s.platforms.some((p) => String(p.id || '').startsWith('fix_')), `${tsid} file holds no platform fix`);
      assert.equal(applyStreetFixes(s), fixDecos.length + fixLadders.length + fixPlatforms.length + fixBarriers.length + fixFlags);
      assert.equal(applyStreetFixes(s), 0, 'not twice');
      for (const l of s.layers) {
        const expected = fixDecos.filter((d) => (d.layer || 'middleground') === l.id).length;
        assert.equal((l.decos || []).length, beforeByLayer.get(l.id) + expected, `${tsid} ${l.id} deco count`);
      }
      assert.equal(s.platforms.length, beforePlats + fixPlatforms.length);
    }
    assert.equal(applyStreetFixes({ tsid: 'GHV140E5N352BGF', layers: [] }), 0);
    assert.equal(applyStreetFixes(null), 0);
  });
});

describe('Cebarkul hanging vine ladder (report #1401)', () => {
  const TSID = 'GIF12PMQ5121D68';
  const LADDER_ID = 'ladder_1332910180960';

  it('extends ladder_1332910180960 from h 70 to h 256 at load so climbing reaches the floating island deck', () => {
    const s = street(TSID);
    const raw = s.ladders.find((l) => l.id === LADDER_ID);
    assert.ok(raw, 'source ladder exists');
    assert.equal(raw.h, 70, 'source street JSON stays untouched');
    assert.equal(streetFixLadders(TSID).length, 1);

    assert.equal(applyStreetFixes(s), 1);
    assert.equal(raw.h, 256);
    assert.equal(raw.y - raw.h, -545, 'ladder top reaches floating island pl1266767856551 at y = -545');
    assert.equal(applyStreetFixes(s), 0, 'idempotent on second call');

    const walls = wallsScreen(s);
    const wall = walls.find((w) => w.id === LADDER_ID);
    assert.ok(wall, 'patched ladder appears in wallsScreen');
    const plats = platformsScreen(s);
    const deck = ladderTopDeck(plats, wall.x, wall.yTop, wall.yBot);
    assert.ok(deck != null, 'ladderTopDeck finds the floating island deck at wall.yTop');
    // Screen y = world y - bounds.t = -545 - (-1000) = 455
    assert.equal(deck, 455);
  });
});

describe("Harbinger Heath's leftmost ladder (report #161, G615)", () => {
  const TSID = 'GTJ102GGGJK1VDO';

  it('I1607: the stretch with no rungs was the half of a piece our picture tool cut off, so it needs no mend', () => {
    const s = street(TSID);
    const ladder = s.ladders.find((l) => l.id === 'ladder_1300532628840');
    assert.ok(ladder, 'the ladder is still in the street file');
    const piece = middle(s).decos.find((d) => d.sprite === 'ladder_tile_center_01_interior');
    const [top, foot] = drawnSpan(piece);
    // Its foot reaches the three steps below, whose own top is at -358.
    assert.ok(top < -458 && foot >= -358 && foot < -350, `${top}..${foot}`);
    assert.deepEqual(findLadderGaps(s), []);
    assert.equal(streetFixFor(TSID), null);
    assert.equal(applyStreetFixes(s), 0);
  });
});

describe('I1607: the sandy road edge has no hairline where two lengths meet', () => {
  const LONG = 1253 / 204.65; // the drawing over its page
  for (const tsid of ['GHFFV931FRF3TMS', 'GA9R6BM705F3L3N']) {
    it(tsid, () => {
      const s = street(tsid);
      const own = middle(s).decos.filter((d) => d.sprite === 'ground_curb_1');
      applyStreetFixes(s);
      const added = middle(s).decos.filter((d) => String(d.id).startsWith('fix_1607_'));
      assert.ok(added.length >= 1);
      for (const d of added) {
        const row = own.filter((o) => o.y === d.y).sort((a, b) => a.x - b.x);
        assert.equal(row.length, 2);
        const span = (o) => [o.x - o.w / 2, o.x - o.w / 2 + o.w * LONG];
        const [from, to] = span(d);
        assert.ok(row.every((o) => o.w === d.w && o.h === d.h && d.z < o.z), 'the same piece, behind both');
        assert.ok(from < span(row[0])[1] && to > span(row[1])[0], 'over the joint');
        assert.ok(from >= span(row[0])[0] && to <= span(row[1])[1], 'nowhere past the two');
      }
    });
  }
});

describe('the feature', () => {
  it('is registered, and mends the street before it is built', () => {
    assert.ok(FEATURES.includes(streetFixesFeature));
    assert.equal(streetFixesFeature.id, STREET_FIXES_FEATURE_ID);
    const ids = FEATURES.map((f) => f.id);
    assert.ok(ids.indexOf(STREET_FIXES_FEATURE_ID) < ids.indexOf('street-objects'));
    const s = street('GHV140E5N352BGF');
    streetFixesFeature.prepareStreet(s);
    assert.ok(s.layers.some((l) => (l.decos || []).some((d) => d.id === 'fix_1664_vada_ground_backing')));
    let data = null;
    streetFixesFeature.onStreetEnter(s, { setData: (k, v) => { data = [k, v]; } });
    assert.deepEqual(data, ['streetFixes', '1']);
    const plain = street('GLI3272LOTD1B1F');
    streetFixesFeature.prepareStreet(plain);
    streetFixesFeature.onStreetEnter(plain, { setData: (k, v) => { data = [k, v]; } });
    assert.deepEqual(data, ['streetFixes', '0']);
  });
});

describe('the missing steps of loose-piece ladders (#381, G826, tools/ladder-gaps.mjs)', () => {
  const root = join(pub, '..');
  const files = readdirSync(join(pub, 'assets/streets')).filter((n) => /^G.*\.json$/.test(n));

  it('the generated table is current, names shipped streets and art, and mends only middleground ladders', () => {
    execFileSync(process.execPath, [join(root, 'tools/ladder-gaps.mjs'), '--check'], { cwd: root, stdio: 'pipe' });
    const ids = new Set();
    for (const [tsid, rows] of Object.entries(LADDER_GAP_FIXES)) {
      assert.ok(existsSync(join(pub, 'assets/streets', `${tsid}.json`)), tsid);
      assert.ok(!STREET_FIXES[tsid], `${tsid}: a hand fix and generated steps would both apply`);
      for (const d of rows) {
        assert.match(d.id, /^fix_g826_ladder_/, d.id);
        assert.ok(!ids.has(d.id), d.id);
        ids.add(d.id);
        assert.match(d.sprite, LADDER_PIECE);
        assert.ok(LADDER_ART[d.sprite], d.sprite);
        assert.ok(existsSync(join(pub, 'assets/decos/groddle', `${d.sprite}.webp`)), `${d.sprite} art`);
        for (const k of ['x', 'y', 'w', 'h', 'z', 'r']) assert.ok(Number.isFinite(d[k]), `${d.id} ${k}`);
      }
    }
    // I1607: 19 of the 42 steps were drawn by pieces our picture tool had cut; the other 23 are real gaps.
    assert.equal(Object.values(LADDER_GAP_FIXES).flat().length, 23);
  });

  it('every street has its ladders whole once its fixes are added (and only ladder pieces were added)', () => {
    let withGaps = 0;
    for (const f of files) {
      const s = JSON.parse(readFileSync(join(pub, 'assets/streets', f), 'utf8'));
      if (findLadderGaps(s).length) withGaps += 1;
      const beforeMiddle = middle(s)?.decos?.length ?? 0;
      const beforeTotal = (s.layers || []).reduce((n, l) => n + (l.decos?.length ?? 0), 0);
      const fixDecos = streetFixDecos(s.tsid);
      const expectedMiddle = fixDecos.filter((d) => !d.layer || d.layer === 'middleground').length;
      const expectedDecos = fixDecos.length;
      const added = applyStreetFixes(s);
      if (middle(s)) assert.equal(middle(s).decos.length, beforeMiddle + expectedMiddle);
      const afterTotal = (s.layers || []).reduce((n, l) => n + (l.decos?.length ?? 0), 0);
      assert.equal(afterTotal, beforeTotal + expectedDecos);
      assert.equal(added, expectedDecos + streetFixLadders(s.tsid).length + streetFixPlatforms(s.tsid).length + streetFixBarriers(s.tsid).length + (streetFixFor(s.tsid)?.lineEndsAtWalls ? 1 : 0));
      assert.deepEqual(findLadderGaps(s).map((g) => `${g.ladder.id} ${Math.round(g.top)}..${Math.round(g.bottom)}`), [], s.tsid);
    }
    assert.equal(withGaps, 10);
  });

  it('Nandak Intention gets its missing steps, each the street\'s own centre piece, filling the gap exactly', () => {
    const s = street('GA9DNT3I2U22RS7');
    const [gap] = findLadderGaps(s);
    assert.equal(Math.round(gap.bottom - gap.top), 78);
    applyStreetFixes(s);
    const steps = middle(s).decos.filter((d) => String(d.id).startsWith('fix_g826_')).sort((a, b) => b.y - a.y);
    assert.equal(steps.length, 2);
    assert.ok(Math.abs(steps[0].y - gap.bottom) < 0.1 && Math.abs(steps[1].y - steps[1].h - gap.top) < 0.1);
    assert.ok(Math.abs(steps[0].y - steps[0].h - steps[1].y) < 0.1);
    for (const d of steps) {
      const own = middle(s).decos.find((o) => o.sprite === d.sprite && !o.id);
      assert.equal(d.w, own.w);
    }
  });

  it('I1607: Peatland Moors and ten more streets need no step: their ladder tops are whole again', () => {
    for (const tsid of ['GLICF642CTI16R1', 'GA91120N5LA249C', 'GA99CL11LSA2M35', 'GA99VU1246A2VND', 'GA9CO2B02OA2BG0', 'GA9M05J386A296V', 'GA9P334396A2GHP', 'GA9QOQAL96A2L2K', 'GIF1Q3IQM7122SP', 'GIF4SAD3FGU1NJ4', 'GTJ112E9DIO1BPE']) {
      assert.deepEqual(findLadderGaps(street(tsid)), [], tsid);
      assert.ok(!LADDER_GAP_FIXES[tsid], tsid);
    }
  });

  it('a mend is never a piece that runs past its own page: it would draw over the step below', () => {
    for (const d of Object.values(LADDER_GAP_FIXES).flat()) {
      const [, H, from, rows] = LADDER_ART[d.sprite];
      assert.ok(from >= 0 && from + rows <= H, `${d.id} ${d.sprite}`);
    }
  });
});

describe('the rebuilt tower rooms draw their ladders whole (#381, G826)', () => {
  it('Room 4 and the Mezzanine (ladder()), Rooms 8 and 15 (vineTiles) need no mend', () => {
    for (const tsid of ['GIF1Q6PMN7123NQ', 'GIFGJ2246R72LJL', 'GIF1FHA10312KLV', 'GIF1G7Q75312T8B']) {
      const s = street(tsid);
      assert.deepEqual(findLadderGaps(s).map((g) => Math.round(g.bottom - g.top)), [], tsid);
      assert.ok(!LADDER_GAP_FIXES[tsid], tsid);
    }
    // Room 4's corridor ladder: the 3-step pieces, then the centre pieces that reach its cap.
    const room4 = middle(street('GIF1Q6PMN7123NQ')).decos;
    assert.equal(room4.filter((d) => d.sprite === 'ladder_tile_center_01_interior').length, 2);
  });

  it('vineTiles reaches the cap exactly, in steps of at most 120 px', () => {
    const rows = vineTiles(1000, 470);
    assert.equal(rows.length, 5);
    assert.equal(rows[0].y, 1000);
    const last = rows.at(-1);
    assert.ok(Math.abs(last.y - (last.h - 2) - 470) < 0.2, JSON.stringify(last));
    for (const r of rows) assert.ok(r.h - 2 <= 120);
    assert.deepEqual(vineTiles(400, 470), []);
  });
});


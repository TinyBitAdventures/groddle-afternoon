/**
 * Player report #1062 (phone 384x644): rule-placed Mortar Barnacles faced into their walls, sat over
 * grass, or hung off the leg they were on (Nandu Pitha 2104 and 5798, Tambra Tiss 4284 and 1362,
 * Vilong Hari 2944). Each rule barnacle now faces its own side of its wall and sits whole on its art
 * with nothing drawn in front of it; a moved one keeps its key. The 42 snap-measured streets do not move.
 * Run: node --test tests/r1062-barnacle-face-seat.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MEASURED_NODE_SPOTS, setStreetEcologyCatalog, streetReservedSpots } from '../public/js/street-ecology.js?v=f6070c58';
import { BARNACLE_VARIANT_FACES, RULE_VARIANTS, barnacleSeats, barnacleWallSpots, shellPoints } from '../public/js/barnacle-walls.js?v=7e40b1de';
import { BARNACLE_LEFTOVER_SPOTS, BARNACLE_WALL_SPOTS } from '../public/js/barnacle-wall-spots-data.js?v=757cdaef';
import { BARNACLE_SPOTS } from '../public/js/barnacle-spots-data.js?v=cea3daec';
import { nudgedBarnacleSpots } from '../public/js/barnacle-nudges.js?v=159f11bf';
import { HAS_SERVER, serverPath } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
setStreetEcologyCatalog(read('public/assets/content/street-ecology.json'));
const masks = read('tools/barnacle-wall-masks.json').masks;
const index = read('public/assets/streets/index.json').streets;
const street = (tsid) => read(`public/${index[tsid].file}`);

const NANDU = 'GA9DURMSIAA2S1T';
const TAMBRA = 'GA9T7IFRDIA2N0K';
const VILONG = 'GA99VU1246A2VND';

/** The way a row's barnacle is drawn facing: its variant's own way, or the other when mirrored. */
const facing = ([, , v, , m]) => (m === 1 ? (BARNACLE_VARIANT_FACES[v] === 'left' ? 'right' : 'left') : BARNACLE_VARIANT_FACES[v]);
/** The decos the row's barnacle sits on whole, as drawn. */
const seats = (tsid, row) => barnacleSeats(street(tsid), masks, row[0], row[1], row[2], row[4] === 1);

/** Every rule row (tier 1-3) of the builder's streets and the snapped streets' leftovers: [tsid, key index, row]. */
function ruleRows() {
  const out = [];
  for (const [tsid, rows] of Object.entries(BARNACLE_WALL_SPOTS)) rows.forEach((r, i) => r[3] >= 1 && out.push([tsid, i, r]));
  for (const [tsid, rows] of Object.entries(BARNACLE_LEFTOVER_SPOTS)) {
    const n = BARNACLE_SPOTS[tsid].length;
    rows.forEach((r, i) => r[3] >= 1 && out.push([tsid, n + i, r]));
  }
  return out;
}

describe('#1062: each complaint', () => {
  it('Nandu Pitha 2104 (mortar_barnacle:4): on the right of its legs, faces right', () => {
    const row = BARNACLE_WALL_SPOTS[NANDU][4];
    assert.ok(Math.abs(row[0] - 2104) <= 24, `about where it was: ${row}`);
    assert.equal(facing(row), 'right', `${row}`);
    assert.ok(seats(NANDU, row).some((s) => /^legs_/.test(s.sprite) && s.face === 'right'), JSON.stringify(seats(NANDU, row)));
  });

  it('Nandu Pitha 5798 (mortar_barnacle:6): on the root pipe with no grass tuft over it', () => {
    const row = BARNACLE_WALL_SPOTS[NANDU][6];
    assert.ok(Math.abs(row[0] - 5798) <= 24, `about where it was: ${row}`);
    const on = seats(NANDU, row);
    assert.ok(on.some((s) => s.sprite === 'ground_rootpipe2' && s.face === facing(row)), JSON.stringify(on));
    // grass_solid_5_1 (street 5824, 832, drawn after the pipe) covered the old spot's shell.
    assert.equal(barnacleSeats(street(NANDU), masks, 5798, 788, 1, true).length, 0, 'the old spot sat under the grass');
  });

  it('Tambra Tiss 4284 (mortar_barnacle:6): on the left of the window burb, faces left', () => {
    const row = BARNACLE_WALL_SPOTS[TAMBRA][6];
    assert.ok(Math.abs(row[0] - 4284) <= 24, `about where it was: ${row}`);
    assert.equal(facing(row), 'left', `${row}`);
    assert.ok(seats(TAMBRA, row).some((s) => s.sprite === 'bottletree_burb_wndw_1' && s.face === 'left'));
  });

  it('Tambra Tiss 1362 (mortar_barnacle:3): its whole shell on the leg, none of it hanging off', () => {
    const row = BARNACLE_WALL_SPOTS[TAMBRA][3];
    assert.ok(Math.abs(row[0] - 1362) <= 24, `about where it was: ${row}`);
    assert.ok(seats(TAMBRA, row).some((s) => /^legs_/.test(s.sprite)), JSON.stringify(row));
    assert.equal(barnacleSeats(street(TAMBRA), masks, 1362, 684, 4, false).length, 0, 'the old spot hung off the leg');
  });

  it('Vilong Hari 2944 (mortar_barnacle:3): on the left of its legs, faces left', () => {
    const row = BARNACLE_WALL_SPOTS[VILONG][3];
    assert.ok(Math.abs(row[0] - 2944) <= 24 && Math.abs(row[1] - 793) <= 24, `about where it was: ${row}`);
    assert.equal(facing(row), 'left', `${row}`);
    assert.ok(seats(VILONG, row).some((s) => /^legs_/.test(s.sprite) && s.face === 'left'));
  });
});

describe('#1062: every rule-placed barnacle', () => {
  const rows = ruleRows();

  it('sits whole on a wall with nothing in front of it, and faces its side of that wall', () => {
    assert.ok(rows.length > 200, `${rows.length}`);
    const bad = [];
    for (const [tsid, i, row] of rows) {
      const on = seats(tsid, row);
      if (!on.length) bad.push(`${index[tsid].label} ${i} ${row}: not seated whole`);
      else if (!on.some((s) => s.face === facing(row) || s.face === null)) bad.push(`${index[tsid].label} ${i} ${row}: faces ${facing(row)}, its wall says ${on.map((s) => `${s.sprite} ${s.face}`)}`);
    }
    assert.deepEqual(bad, []);
  });

  it('keeps its key: the rule lists spots in the order G936 placed them, a moved one where it was', () => {
    for (const tsid of [NANDU, TAMBRA, VILONG]) {
      const s = street(tsid);
      const reserved = streetReservedSpots(s).filter((r) => !r.pen && !String(r.key || '').startsWith('node:mortar_barnacle:'));
      const spots = barnacleWallSpots(s, BARNACLE_WALL_SPOTS[tsid].filter((r) => r[3] >= 1).length, { reserved, masks, variants: RULE_VARIANTS });
      const at = spots.map((p) => p.from || p);
      for (let i = 1; i < at.length; i += 1) assert.ok(at[i - 1].x < at[i].x || (at[i - 1].x === at[i].x && at[i - 1].y <= at[i].y), `${tsid} ${i}`);
      assert.ok(spots.some((p) => p.from), `${tsid} has a moved spot`);
    }
    // The shell turns with the mirror.
    assert.deepEqual(shellPoints(1, true).map(([x, y]) => [-x, y]), shellPoints(1, false));
  });

  it('the server lays each one out at its row, by key (data/objects.json, y 2 px lower as every barnacle)', { skip: !HAS_SERVER && 'no server checkout' }, () => {
    const objects = JSON.parse(readFileSync(serverPath('data', 'objects.json'), 'utf8')).streets;
    for (const [tsid, i, row] of rows) {
      const node = (objects[tsid]?.nodes || []).find((n) => n[0] === `mortar_barnacle:${i}`);
      assert.deepEqual(node && [node[2], node[3]], [row[0], row[1] + 2], `${index[tsid].label} mortar_barnacle:${i}`);
    }
  });
});

describe('#1062: the snap-measured streets stay exactly as they were', () => {
  const sha = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);
  const snapped = Object.keys(BARNACLE_SPOTS).filter((t) => BARNACLE_SPOTS[t]?.length).sort();
  const measured = nudgedBarnacleSpots(BARNACLE_SPOTS);

  it('their 201 measured spots are byte-identical and keep mortar_barnacle:0..n-1', () => {
    assert.equal(snapped.length, 42);
    assert.equal(sha(snapped.map((t) => [t, measured[t]])), '683bea93489c0b53');
    for (const t of snapped) {
      assert.equal(BARNACLE_WALL_SPOTS[t], undefined, t);
      assert.deepEqual(MEASURED_NODE_SPOTS.mortar_barnacle.streets[t].slice(0, measured[t].length), measured[t], t);
    }
  });

  it('the server keeps them where they were', { skip: !HAS_SERVER && 'no server checkout' }, () => {
    const file = serverPath('data', 'objects.json');
    assert.ok(existsSync(file));
    const objects = JSON.parse(readFileSync(file, 'utf8')).streets;
    const nodes = snapped.map((t) => [t, (objects[t]?.nodes || []).filter((n) => n[1] === 'mortar_barnacle' && Number(n[0].split(':')[1]) < measured[t].length)]);
    assert.equal(nodes.reduce((a, [, n]) => a + n.length, 0), 201);
    assert.equal(sha(nodes), '8a8e0a0df317b2fe');
  });
});

/**
 * #1196 (Austin 2026-12-11): the station's back-wall ledge (back_platform_1) stood 27 px too high
 * (its top at -367) and at 1x, and the narrow wall crack (wall_crack_2, z -62) drew its foot over the
 * ledge's light band (z -64). All 12 of the 2012 station snaps (research/eleven-snaps/Subway/cleops,
 * snap y - 719 = world y) put the ledge's top at -340 and its light band to -314: the art at 1.2 times
 * its size, as the wall crack is. Now: top -340 at 1.2x, cut at the floor's top edge (F - 120), and the
 * crack's foot runs behind it. The walking line, the stairs and the boarding spot do not move.
 * Run: node --test tests/subway-ledge-1196.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
  STATIONS,
  STATION_FLOOR,
  STATION_LEDGE_SCALE,
  STATION_LEDGE_TOP,
  SUBWAY_ART,
  stationArt,
  stationStreet,
} from '../public/js/subway.js?v=132d381e';
import { GAME_DIR } from '../tools/repos.mjs';

const SNAPS = join(homedir(), 'Documents/glitch-audit/research/eleven-snaps/Subway/cleops');
const noSnaps = existsSync(SNAPS) ? false : 'needs the 2012 station snaps (research, not in the repo)';
const F = STATION_FLOOR;

describe('#1196 the station ledge and the narrow crack, as the 2012 snaps', () => {
  for (const st of STATIONS) {
    it(`${st.name}: ledge top -340 at 1.2x, cut at the floor; the crack's foot behind it`, () => {
      const rows = stationArt(st);
      const ledges = rows.filter((r) => r.piece === 'back_platform_1');
      const crack = rows.find((r) => r.piece === 'wall_crack_2');
      assert.ok(ledges.length >= 2);
      const [, lw, lh] = SUBWAY_ART.back_platform_1;
      for (const ledge of ledges) {
        assert.equal(ledge.y - ledge.h, -340, 'the ledge\'s top, as every snap (snap row 379)');
        assert.equal(ledge.y, F - 120, 'nothing behind the floor reaches below its top edge');
        assert.equal(ledge.w, Math.round(lw * 1.2));
        assert.deepEqual(ledge.frame, [0, 0, lw, Math.round(ledge.h / 1.2)]);
        assert.ok(ledge.frame[3] <= lh);
        // The light band ends 21.3 art px down (back_platform_1 rows 0-32 at 1.5x): -314 as drawn, as the snaps.
        assert.ok(Math.abs(ledge.y - ledge.h + 21.3 * STATION_LEDGE_SCALE - -314) <= 1);
      }
      // The ledge runs the whole station.
      const left = Math.min(...ledges.map((r) => r.x - r.w / 2));
      const right = Math.max(...ledges.map((r) => r.x + r.w / 2));
      assert.ok(left <= -750 && right >= 750, `${left}..${right}`);
      // The crack's foot reaches the ledge and runs behind it (snaps: the light band cuts it), top about -460.
      assert.ok(crack.y >= STATION_LEDGE_TOP, `crack foot ${crack.y}`);
      assert.ok(crack.z < ledges[0].z, `crack z ${crack.z} under the ledge's ${ledges[0].z}`);
      assert.ok(Math.abs(crack.y - crack.h - -460) <= 4, `crack top ${crack.y - crack.h}`);
    });
  }

  it('the walking line, the stairs and the step-off spot do not move', () => {
    for (const st of STATIONS) {
      const street = stationStreet(st).street ?? stationStreet(st);
      const plats = Object.fromEntries((street.platforms || []).map((p) => [p.id, p]));
      assert.deepEqual([plats.plat_subway_platform.y1, plats.plat_subway_platform.y2], [-136, -136]);
      assert.deepEqual([plats.plat_subway_stairs.y1, plats.plat_subway_stairs.y2], [-244, -136]);
      const built = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/streets', `${street.tsid}.json`), 'utf8'));
      assert.deepEqual(built.platforms, street.platforms, `${st.name}: built street is current (node tools/build-subway.mjs)`);
      const ledge = built.layers[0].decos.find((d) => d.sprite === 'back_platform_1');
      assert.equal(ledge.y - ledge.h, -340, `${st.name}: built street has the moved ledge`);
    }
  });

  it('every 2012 station snap: the ledge\'s top at -340 and its light band to -314', { skip: noSnaps }, () => {
    const py = `
import sys, glob, json
from PIL import Image
out = {}
for f in sorted(glob.glob(sys.argv[1] + '/*Station_cleops.png')):
    im = Image.open(f).convert('L')
    got = []
    for x in (250, 330, 420):
        col = [im.getpixel((x, y)) for y in range(330, 440)]
        top = next((330 + i for i in range(1, len(col)) if col[i] - col[i - 1] >= 12 and col[i] > 100), None)
        drop = next((330 + i for i in range(1, len(col)) if col[i - 1] > 130 and col[i] < 70), None)
        got.append([top - 719 if top else None, drop - 719 if drop else None])
    out[f.rsplit('/', 1)[1]] = got
print(json.dumps(out))
`;
    let out;
    try {
      out = JSON.parse(execFileSync('python3', ['-I', '-c', py, SNAPS], { encoding: 'utf8' }));
    } catch (err) {
      if (/No module named 'PIL'/.test(String(err.stderr || ''))) return;
      throw err;
    }
    assert.equal(Object.keys(out).length, 12);
    for (const [file, cols] of Object.entries(out)) for (const c of cols) assert.deepEqual(c, [-340, -314], file);
  });
});

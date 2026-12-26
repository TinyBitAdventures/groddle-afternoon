/**
 * #1282: Jellisacs in the middle of paths. Glitch set them by hand (items/jellisac.js 298 obey_physics
 * false): 168 of the 211 measured sit in hollows in the ground, never on a walk line. The planner still
 * seated up to four more on a flat floor wherever a street's file named more than its measured spots
 * (node-spots-data.js) and hole spots (jellisac-hole-spots-data.js) hold: 8 of 261 on six streets
 * (Valia Shede, Quinmchary, Clam Calumny 2, Mullat, Nilpsama, Fjarcke 2). Now none is planned on a floor:
 * a street has the Jellisacs it has spots for.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PLANNED_NODE_CAPS, measuredNodeSpots } from '../public/js/street-ecology.js?v=ae5a0d6d';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs?v=00000000';

const root = join(import.meta.dirname, '..');

describe('#1282: no Jellisac planned on a floor', () => {
  it('plans none beyond the measured and hole spots', () => {
    assert.equal(PLANNED_NODE_CAPS.jellisac, 0);
  });

  it('the server seats only Jellisacs on their spots: the 8 floor ones are gone, the 253 others stay', { skip: skipWithoutServer }, () => {
    const data = JSON.parse(readFileSync(serverPath('data/objects.json'), 'utf8'));
    const eco = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
    const row = (tsid) => eco.streets[tsid] || eco.streets[`L${tsid.slice(1)}`];
    let total = 0;
    const off = [];
    for (const [tsid, street] of Object.entries(data.streets)) {
      const jellisacs = (street.nodes || []).filter((n) => n[1] === 'jellisac');
      if (!jellisacs.length) continue;
      total += jellisacs.length;
      const spots = measuredNodeSpots(tsid)?.jellisac || [];
      for (const n of jellisacs) {
        if (!spots.some((s) => Math.abs(s.x - n[2]) < 3 && Math.abs(s.y - n[3]) < 5)) off.push(`${row(tsid)?.label || tsid} ${n[2]},${n[3]}`);
      }
    }
    assert.deepEqual(off, [], 'every Jellisac stands on a measured or hole spot');
    assert.equal(total, 253, 'the 261 before, less the 8 that were planned on floors');
    // Nilpsama's (GTJ10B0UHQQ172V) planned one at 2693,656 on the path.
    assert.ok(!(data.streets.GTJ10B0UHQQ172V?.nodes || []).some((n) => n[1] === 'jellisac' && Math.round(n[2]) === 2693 && Math.round(n[3]) === 656));
  });
});

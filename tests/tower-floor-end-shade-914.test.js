/**
 * #914 (Austin 2026-12-02): past the right end of a reopened apartment tower floor the camera showed
 * sky over a mirrored, smeared floor (street-render edge mirrors, G582), where the towers' basements
 * fade to black (their own end shadow decos). Interim, until the street-ends project (G1360) reaches
 * them: those floors carry `endShade`, and the renderer draws a fade to black past both ends
 * instead of mirrors (street-render END SHADE; inventions: tower-floor-end-shade).
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOWERS, towerFloorLayout } from '../public/js/tower-floors.js?v=df91afd0';
import { apartmentQuarterField } from '../public/js/quarter.js?v=a0819652';
import { END_SHADE, endShadeAlpha } from '../public/js/street-render.js?v=220048d9';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));

it('#914: every reopened tower floor fades to black past its ends; the boarded towers\' floors keep theirs', () => {
  let shaded = 0;
  for (const tower of TOWERS) {
    for (const floor of tower.floors) {
      if (!towerFloorLayout(floor) || !existsSync(join(root, 'public/assets/streets', `${floor.tsid}.json`))) continue;
      const open = Boolean(apartmentQuarterField(floor.tsid));
      assert.equal(street(floor.tsid).endShade === true, open, `${floor.label}`);
      if (open) shaded += 1;
    }
  }
  assert.equal(shaded, 7, 'Sabudana Drama Towers 4 and Gregarious Towers 3');
  assert.equal(street('GDOBROOMU2V2GCK').endShade, true, 'Gregarious Towers, floor 3 (the report\'s)');
  assert.equal(street('GDONEDVHC4030KF').endShade, undefined, 'the basement keeps its own art');
});

it('#914: the shade is clear inside the hall, black past the end', () => {
  assert.equal(endShadeAlpha(-END_SHADE.inside - 10), 0);
  assert.equal(endShadeAlpha(-END_SHADE.inside), 0);
  assert.ok(endShadeAlpha(0) > 0.3 && endShadeAlpha(0) < 0.7, 'half dark at the end');
  assert.equal(endShadeAlpha(END_SHADE.ramp), 1);
  assert.equal(endShadeAlpha(5000), 1);
});

it('#914: a street with endShade draws the shade and no edge mirror', () => {
  const src = readFileSync(join(root, 'public/js/street-render.js'), 'utf8');
  const at = src.indexOf('if (street.endShade && opts.edgeMirror && opts.renderer) {');
  assert.ok(at > 0);
  const branch = src.slice(at, src.indexOf('root.decoDrawn = drawn;', at));
  assert.match(branch, /root\.endShade = attachEndShade\(PIXI, front, W, sourceH\);\n {2}\} else if \(opts\.edgeMirror && opts\.renderer\) \{/);
  assert.match(branch, /attachEdgeMirrors\(/, 'every other street keeps its mirror');
});

/**
 * #1178 (Estevan Hummock's Group Hall, GIF3E4IKDPB2SCK, hall job 689): a pale sky strip ran across the
 * street between the far hills' grass and the walk's grass, on a phone and a computer. A template hall
 * (js/group-hall-template.js composeTemplateStreet) took its sky and far layers from its lot street and
 * its ground from the template; Estevan Hummock's walk is high (ground_y -375), so its far hills were
 * drawn to stop 117-141 px over the bottom of their layers, while Buckward Vale's walk (the template,
 * ground_y -150) sits lower: between the far art's bottom edge and the template's ground the sky showed.
 * Waylon Way's hall (691, ground_y -340) had a wider one.
 *
 * The rule (Austin 2026-12-11): a template hall's far layers are its lot street's unless they leave a
 * gap above its ground; then they are the template's own (HALL_TEMPLATE_HALLS far: 'template'), under the
 * lot's sky.
 *
 * Check: at every camera the walk can give (phone and computer view heights, camera inside the street),
 * for each screen column with ground on screen, the lowest far-layer deco box (the non-sky layers behind
 * the middleground, placed by street-render.js parallaxLayerOffset) reaches the highest ground deco box
 * (the middleground's and near layers' ground pieces). Deco boxes, not art alpha: a gap here is a real gap.
 *
 * Run: node --test tests/hall-far-layers-1178.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { composeTemplateStreet } from '../public/js/group-hall-template.js?v=cc185c66';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=7f9e97a5';
import { parallaxLayerOffset } from '../public/js/street-render.js?v=66477adb';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
const GROUND = /^(evenground|mound|crosssection|dirt|grass_transition|transition|ground|platform|groddle_ground|patch_)/;
// A computer, a small window, an upright iPhone (402 x 812 less the top bar, either way of measuring).
const VIEWS = [[1430, 493], [960, 408], [402, 873], [402, 898]];
const SLACK = 8; // px of rounding and the ground's own top fringe

/** The widest sky gap (px) between far art and ground over the street, and where. */
function worstGap(s) {
  const B = s.bounds;
  const W = B.r - B.l;
  const H = B.b - B.t;
  const far = s.layers.filter((l) => l.z < 0 && l.name !== 'sky' && l.w > 0 && l.h > 0);
  const mg = s.layers.find((l) => l.name === 'middleground');
  const near = s.layers.filter((l) => l.z > 0 && l.w > 0 && l.h > 0);
  let worst = { gap: 0 };
  for (const [vpW, vpH] of VIEWS) {
    const maxY = Math.max(0, H - vpH);
    for (let camX = 0; camX <= W - vpW; camX += 100) {
      for (const camY of [maxY, maxY * 0.75]) {
        const farBottom = new Array(vpW).fill(-Infinity);
        const groundTop = new Array(vpW).fill(Infinity);
        const paint = (arr, x0, x1, v, better) => {
          for (let x = Math.max(0, Math.floor(x0)); x < Math.min(vpW, Math.ceil(x1)); x++) arr[x] = better(arr[x], v);
        };
        for (const l of far) {
          const at = parallaxLayerOffset(l, camX, camY, vpW, vpH, W, H);
          for (const d of l.decos) paint(farBottom, at.x + d.x - d.w / 2 - camX, at.x + d.x + d.w / 2 - camX, at.y + d.y - camY, Math.max);
        }
        for (const d of mg.decos.filter((q) => GROUND.test(q.sprite))) {
          paint(groundTop, d.x - B.l - d.w / 2 - camX, d.x - B.l + d.w / 2 - camX, d.y - B.t - d.h - camY, Math.min);
        }
        for (const l of near) {
          const at = parallaxLayerOffset(l, camX, camY, vpW, vpH, W, H);
          for (const d of l.decos.filter((q) => GROUND.test(q.sprite))) {
            paint(groundTop, at.x + d.x - d.w / 2 - camX, at.x + d.x + d.w / 2 - camX, at.y + d.y - d.h - camY, Math.min);
          }
        }
        for (let x = 0; x < vpW; x += 4) {
          if (!Number.isFinite(groundTop[x]) || groundTop[x] > vpH) continue; // no ground on screen there
          const gap = groundTop[x] - farBottom[x];
          if (gap > worst.gap) worst = { gap: Math.round(gap), view: `${vpW}x${vpH}`, streetX: Math.round(camX + x), camY: Math.round(camY) };
        }
      }
    }
  }
  return worst;
}

const say = (w) => `sky gap ${w.gap} px at street x ${w.streetX}, view ${w.view}, camY ${w.camY}`;

describe('#1178 every Group Hall street: the far layers reach the ground (no sky above the walk)', () => {
  for (const [job, row] of Object.entries(HALL_STREET_JOBS)) {
    it(`hall ${job} (${row.lotName}, ${row.tsid}${row.compose?.far ? `, far: ${row.compose.far}` : ''})`, () => {
      const w = worstGap(street(row.tsid));
      assert.ok(w.gap <= SLACK, say(w));
    });
  }
});

describe('#1178 a template hall keeps its lot street\'s far layers unless they leave a gap above its ground', () => {
  for (const [job, row] of Object.entries(HALL_STREET_JOBS)) {
    if (!row.compose) continue;
    it(`hall ${job} (${row.lotName}): ${row.compose.far === 'template' ? 'the lot\'s leave a gap, so the template\'s' : 'the lot\'s, with no gap'}`, () => {
      const { far, ...lotFar } = row.compose;
      const withLot = worstGap(composeTemplateStreet(street(row.template), street(row.lot), lotFar).street);
      if (far === 'template') {
        assert.ok(withLot.gap > SLACK, `the lot's far layers would leave no gap (${withLot.gap} px): keep them`);
        assert.ok(worstGap(composeTemplateStreet(street(row.template), street(row.lot), row.compose).street).gap <= SLACK);
      } else {
        assert.ok(withLot.gap <= SLACK, `the lot's far layers leave a gap: ${say(withLot)} (set far: 'template')`);
      }
    });
  }
});

describe('#1178 control: the streets as Tiny Speck laid them', () => {
  for (const [name, tsid] of [['Buckward Vale (meadow-1)', 'GCR144H8APK1OJS'], ['Nightshade Woods (meadow-2)', 'GCR11JA67NJ15N3'], ['Estevan Hummock (lot of 689)', 'GLI32KHF0UD1AOK'], ['Waylon Way (lot of 691)', 'GLI334UG2UD1IKQ']]) {
    it(name, () => {
      const w = worstGap(street(tsid));
      assert.ok(w.gap <= SLACK, say(w));
    });
  }
});

/**
 * Dec 29 evening /groddle-check fixes:
 *  - #2093: houseHatchX falls back to best clearance when ceiling pieces saturate span
 *  - #2089: onInteriorRoof detects player on interior roof for "Climb back inside"
 *  - #2064: modelSpotAt refuses cross-storey snaps (roof pointer never snaps 850px down to basement)
 *  - #2067: stuckPromptDue stops once a quest instance is solved
 *  - #2078: unused multi-use powders allowed in Group Hall Shop Boxes
 *  - #2083: Tester's Lab guide links "Players and their report points" to /contribute/#thanks
 *
 * Run: node --test tests/groddle-check-dec29-night.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ROOF_HATCH_TEXT, houseHatchX, onInteriorRoof } from '../public/js/roof-hatch.js?v=dfce2f9c';
import { modelSpotAt, createModelYardState } from '../public/js/home-cultivation.js?v=4db3a3ac';
import { keepModelHome } from '../public/js/model-home-rooms.js?v=417b734e';
import { stuckPromptDue } from '../public/js/quest-instance.js?v=93e005e8';
import { isShopBoxPowder, shopStockMax } from '../public/js/group-hall-social.js?v=e257952f';
import { bindToolInventory, createToolConditionState } from '../public/js/tools.js?v=b7d8e78e';

const root = join(import.meta.dirname, '..');

describe('Dec 29 night /groddle-check fixes', () => {
  it('#2093: houseHatchX never hides the hatch when ceiling pieces crowd a top floor', () => {
    const crowded = [150, 260, 370, 480, 590, 700, 810, 900];
    const x = houseHatchX({ floor: 1, floors: 2, width: 1050, avoidX: crowded });
    assert.ok(Number.isInteger(x) && x >= 150 && x <= 900, `expected valid fallback x, got ${x}`);
    // Non-top floor still returns null
    assert.equal(houseHatchX({ floor: 0, floors: 2, width: 1050, avoidX: [] }), null);
  });

  it('#2089: onInteriorRoof detects standing on the interior roof vs inside on the floor', () => {
    const lines = [
      { id: 'home-floor', x1: 0, x2: 1200, y1: 620, y2: 620 },
      { id: 'home-roof', x1: 0, x2: 1200, y1: -66, y2: -66, roof: true },
    ];
    assert.equal(onInteriorRoof(lines, -66), true);
    assert.equal(onInteriorRoof(lines, -70), true);
    assert.equal(onInteriorRoof(lines, 620), false);
    assert.equal(onInteriorRoof([{ id: 'home-floor', x1: 0, x2: 1200, y1: 620, y2: 620 }], -66), false);
    assert.equal(ROOF_HATCH_TEXT.backVerb, 'Climb back inside');
  });

  it('#2064: modelSpotAt never snaps a roof pointer down to a basement bed ~850px below', () => {
    const large = JSON.parse(readFileSync(join(root, 'public/assets/home-interiors/alakol-large.json'), 'utf8'));
    keepModelHome('alakol-large', large);
    const st = createModelYardState({ layout: 'alakol-large' });
    // Directly over roof_1 (x=2370, y=408)
    assert.equal(modelSpotAt(st, 2370, 446)?.id, 'roof_1');
    // Gap between roof_1 (ends 2530) and roof_2 (starts 2738) at roof height y=446: right above yard_4 (y=1314)
    assert.equal(modelSpotAt(st, 2650, 446), null, 'must not snap 868px down to basement yard_4');
    // Same X down in the basement (y=1314) still matches yard_4 cleanly
    assert.equal(modelSpotAt(st, 2650, 1314)?.id, 'yard_4');
  });

  it('#2067: stuckPromptDue stops firing once a quest instance is solved', () => {
    const now = 1_000_000;
    assert.equal(stuckPromptDue({ status: 'active', stuckAt: now - 10, stuckAsking: false }, now), true);
    assert.equal(stuckPromptDue({ status: 'solved', stuckAt: now - 10, stuckAsking: false }, now), false);
  });

  it('#2078: unused multi-use powders may be stocked in Group Hall Shop Boxes; used copies stay out', () => {
    for (const cls of ['fertilidust_lite', 'fairly_hallowed_shrine_powder', 'fertilidust', 'sneezing_powder', 'bog_sac_powder']) {
      assert.equal(isShopBoxPowder(cls), true, cls);
      const inv2 = { [cls]: 2 };
      const st2 = createToolConditionState({ condition: { [cls]: { copies: [5, 3], remaining: 3, broken: false, uses: 2, repairs: 0 } } });
      bindToolInventory(st2, inv2);
      const inv1 = { [cls]: 1 };
      const st1 = createToolConditionState({ condition: { [cls]: { copies: [2], remaining: 2, broken: false, uses: 3, repairs: 0 } } });
      bindToolInventory(st1, inv1);
      assert.equal(shopStockMax(cls, inv2, st2), 1, `${cls}: only full copy`);
      assert.equal(shopStockMax(cls, inv1, st1), 0, `${cls}: used copy refused`);
    }
    assert.equal(isShopBoxPowder('potion_rook_balm'), false);
    assert.equal(isShopBoxPowder('random_kindness'), false);
  });

  it('#2083: Tester\'s Lab guide links Players and their report points to /contribute/#thanks', () => {
    const html = readFileSync(join(root, 'public/guide/testers-lab/index.html'), 'utf8');
    assert.match(html, /href="\.\.\/\.\.\/contribute\/#thanks">Players and their report points<\/a>/);
  });
});

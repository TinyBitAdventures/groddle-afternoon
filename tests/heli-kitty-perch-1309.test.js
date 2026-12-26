import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import {
  ANIMAL_BODY,
  ANIMAL_PATROL,
  BIG_THING_GROUPS,
  PLACEMENT_FOOTPRINTS,
  branchFreeGroup,
  planStreetPlacements,
} from '../public/js/street-ecology.js?v=fe499c55';
import { platformsScreen, streetWidth } from '../public/js/street-model.js?v=4ded635c';
import { WALKER_REACH, walkerSpan } from '../public/js/street-creatures.js?v=8161c791';
import { HAS_SERVER, SERVER_DIR } from '../tools/repos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('Report #1309 (R2): Heli Kitties, crabs, and Fire Dragons keep off narrow perches', () => {
  it('gives kitty, crabs, and fire-dragons walker footprints, slope limits, and branch guards', () => {
    for (const key of ['kitty', 'crabs', 'fire-dragons']) {
      assert.ok(ANIMAL_BODY[key] > 0, `${key} has ANIMAL_BODY`);
      assert.ok(ANIMAL_PATROL[key] > 0, `${key} has ANIMAL_PATROL`);
      assert.equal(PLACEMENT_FOOTPRINTS[key], ANIMAL_BODY[key] + 2 * ANIMAL_PATROL[key], `${key} footprint`);
      assert.ok(BIG_THING_GROUPS.includes(key), `${key} in BIG_THING_GROUPS`);
      assert.equal(branchFreeGroup(key), true, `${key} in BRANCH_FREE_GROUPS`);
    }
  });

  it('keeps a planned Heli Kitty on Gopra Byle off the 91 px pillar top', () => {
    const street = JSON.parse(readFileSync(join(root, 'public/assets/streets/GA934IQQT8A26SV.json'), 'utf8'));
    const plats = platformsScreen(street);
    const worldW = streetWidth(street);
    const plan = planStreetPlacements(plats, [{ key: 'kitty', count: 3, clearance: 90 }], {
      worldW,
      seed: street.tsid,
    });
    assert.equal(plan.groups.kitty.length, 3);
    for (const spot of plan.groups.kitty) {
      const span = walkerSpan(plats, spot.x, spot.y, { worldW, ...WALKER_REACH.kitty });
      assert.ok(span, `spot (${spot.x}, ${spot.y}) has a walker span`);
      assert.ok(span.r - span.l >= PLACEMENT_FOOTPRINTS.kitty, `span ${Math.round(span.r - span.l)} px >= ${PLACEMENT_FOOTPRINTS.kitty}`);
    }
  });

  it('baked server objects.json has zero Heli Kitties trapped on <240 px perches across all 33 streets', { skip: !HAS_SERVER }, () => {
    const objs = JSON.parse(readFileSync(join(SERVER_DIR, 'data/objects.json'), 'utf8'));
    const streets = objs.streets || objs;
    let total = 0;
    const trapped = [];
    for (const [tsid, st] of Object.entries(streets)) {
      const kitties = st.kitties || [];
      if (!kitties.length) continue;
      const street = JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
      const plats = platformsScreen(street);
      const worldW = streetWidth(street);
      for (const [id, x, y] of kitties) {
        total += 1;
        const span = walkerSpan(plats, x, y, { worldW, ...WALKER_REACH.kitty });
        const width = span ? Math.round(span.r - span.l) : 0;
        if (width < 240) trapped.push({ tsid, id, x, y, width });
      }
    }
    assert.ok(total >= 90, `checked ${total} kitties`);
    assert.deepEqual(trapped, [], `trapped kitties: ${JSON.stringify(trapped)}`);
  });
});

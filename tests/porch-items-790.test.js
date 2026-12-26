/**
 * #790 (round 2, Austin 2026-11-28: "Porch items as in Glitch"): a stack let go over a house's porch
 * rests on it, wherever the source marks the line as holding items. The chassis plats carry
 * platform_item_perm (items/catalog_furniture.js furniture_chassis 3334-3523): -1 on every porch, step,
 * branch, deck and roof line, 0 on the Frog House's tongue stairs, which hold players only. A stack
 * obeying physics falls to the first line that holds items (takeable.js takeable_drop 164-167,
 * PlatformLine.as getPlatsSolidFromTopForItems; walk-surface.js stackRestY / isItemSolid), on the home
 * street and on a quarter lot alike. Online the stack's y goes to the realtime server with the drop
 * (drops-mp-feature ground_drop), which keeps it and sends it to everyone on the street (drops.go), and
 * the site keeps it (LedgerDrop.php), so a visitor draws it on the same porch.
 * Run: node --test tests/porch-items-790.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FURNITURE_PLATS } from '../public/js/furniture-plats-data.js?v=c15fdb7d';
import { houseLines } from '../public/js/home-house.js?v=389e2c38';
import { landingY, restingStackYAt, settleStackY, stackRestY } from '../public/js/walk-surface.js?v=a5f17b4c';
import { normalizeGroundStack } from '../public/js/drops-mp.js?v=76bde3af';
import { QUARTER_TSID } from '../public/js/quarter.js?v=16fc30c2';
import { platformsScreen } from '../public/js/street-model.js?v=4ded635c';
import { lotHouseLines } from '../public/js/features/quarter-feature.js?v=e8b739a2';
import { HAS_SERVER, HAS_SITE, SITE_DIR, serverPath } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const G = 870;
const street = (house) => [{ id: 'home-ground', x1: 0, y1: G, x2: 4000, y2: G, pc_perm: -1 }, ...houseLines(house, 1000, G)];
const FIREBOG = { chassis: 'firebog', facingRight: false };
const FROG = { chassis: 'frog', facingRight: false };
const mid = (l) => Math.round((l.x1 + l.x2) / 2);

describe('#790 things let go over a house porch rest on it, as in Glitch', () => {
  it('the data keeps each line\'s item perm: the Frog House\'s tongue stairs hold players only', () => {
    const ups = FURNITURE_PLATS.furniture_chassis.upgrades;
    assert.deepEqual(ups['201'].map((r) => r[4]), [0, 0, 0, 0, -1, -1, -1, -1, -1]);
    for (const id of ['213', '220', '249', '709', '711']) assert.ok(ups[id].every((r) => r[4] === -1), id);
    assert.deepEqual(houseLines(FROG, 0, G).map((l) => l.item_perm), [0, 0, 0, 0, -1, -1, -1, -1, -1]);
    assert.ok(houseLines(FIREBOG, 0, G).every((l) => l.item_perm === -1 && l.pc_perm === -1));
  });

  it('on the home street a stack falls onto the Firebog step; over the Frog tongue it falls to the ground', () => {
    const lines = street(FIREBOG);
    const step = lines[1];
    assert.equal(Math.round(settleStackY(lines, mid(step), G - 100)), G - 60, 'onto the step');
    // Set down from the pack by a player on the ground under the step (pc.y - 20): the ground.
    assert.equal(landingY(lines, mid(step), G - 20), G);
    const frog = street(FROG);
    const tongue = frog[1];
    assert.equal(settleStackY(frog, mid(tongue), G - 150), G, 'the tongue holds no things');
    const roof = frog[7];
    assert.ok(Math.abs(settleStackY(frog, mid(roof), G - 400) - (G - 340)) <= 4, 'the Frog House\'s roof does');
  });

  it('a shared stack keeps its porch y: a visitor draws it on the step', () => {
    const lines = street(FIREBOG);
    const x = mid(lines[1]);
    const s = normalizeGroundStack({ id: 'drop-00000000000000a1', c: 'apple', n: 1, x, y: G - 60, by: { id: 7, name: 'Owner' } }, 'HOME_7');
    assert.equal(s.y, G - 60);
    assert.equal(Math.round(restingStackYAt(lines, s.x, s.y, { place: 'home-street' })), G - 60);
    // The drop sends its y; the realtime server keeps it and the site stores it.
    const src = readFileSync(join(root, 'public/js/features/drops-mp-feature.js'), 'utf8');
    assert.match(src, /client\.send\('ground_drop', \{ ref, item, [^\n]*x: dropping\.x, y: dropping\.y/);
  });

  it('the realtime server and the site keep a drop\'s y', { skip: !(HAS_SERVER && HAS_SITE) && 'needs the server and site repos' }, () => {
    const go = readFileSync(serverPath('drops.go'), 'utf8');
    assert.match(go, /Y: int\(math\.Round\(y\)\)/);
    assert.match(go, /"y": s\.Y/);
    const php = readFileSync(join(SITE_DIR, 'src/LedgerDrop.php'), 'utf8');
    assert.match(php, /'y' => \(int\) \$r\['y'\]/);
  });

  it('on a quarter lot whose own house is a Firebog House too: a stack let go over its porch rests on it', () => {
    const block = JSON.parse(readFileSync(join(root, `public/assets/streets/${QUARTER_TSID}.json`), 'utf8'));
    const at = block.quarter.lots[0];
    // #775: a lot's lines are its own house's (no block lays a chassis house yet: quarter-house-lines-790).
    const spot = { lot: at.lot, x: at.x - block.bounds.l, y: at.y - block.bounds.t, house: FIREBOG };
    const lines = [...platformsScreen(block), ...lotHouseLines(spot)];
    const porch = lotHouseLines(spot)[1];
    assert.ok(Math.abs(stackRestY(lines, porch.x1 + 10, spot.y - 150) - (spot.y - 135)) <= 2);
  });
});

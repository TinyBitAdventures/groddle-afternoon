/**
 * Umbra and Penumbra's EXIT (trace 2026-12-13): the dead-end exit hung in engine.entityLayer, which carries
 * the street's middleground colour matrix (game.js enterStreet, G1171); Umbra's and Penumbra's is black, so the
 * wooden sign drew as a plain black arrow. Back from Penumbra you land on Umbra's return ledge
 * (plat_1351549922585, pc_perm -1, item_perm 0), and the exit's floor rule skipped item_perm 0 lines, so it
 * stood 345 px under you on the floor below. Now it hangs outside the filter and stands where you can stand.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deadEndExitSpot, floorAt } from '../public/js/dead-ends.js?v=30009e8c';

const root = join(import.meta.dirname, '..');
const street = (tsid) => JSON.parse(readFileSync(join(root, 'public/assets/streets', `${tsid}.json`), 'utf8'));
/** The street's lines in screen space (street-render platformsScreen: world less the bounds' left and top). */
function screen(s) {
  const { l, t } = s.bounds;
  return s.platforms.map((p) => ({ ...p, x1: p.x1 - l, x2: p.x2 - l, y1: p.y1 - t, y2: p.y2 - t }));
}

describe('Umbra: back from Penumbra the EXIT stands on the ledge you land on', () => {
  const umbra = street('GDOSHD9J6NT2HUJ');
  const plats = screen(umbra);
  const ledge = plats.find((p) => p.id === 'plat_1351549922585');
  it('the return ledge is one you stand on that items fall through', () => {
    assert.equal(ledge.pc_perm, -1);
    assert.equal(ledge.item_perm, 0);
    assert.equal(ledge.y1, 206);
  });
  it('landed on it (Penumbra returns you at 300,120 and you fall to the ledge), the exit stands on it', () => {
    const spot = deadEndExitSpot({ platforms: plats, arrival: { x: 300, y: ledge.y1 }, width: umbra.bounds.r - umbra.bounds.l });
    assert.equal(spot.y, ledge.y1, `the exit at ${JSON.stringify(spot)}, the ledge at y ${ledge.y1}`);
    assert.ok(spot.x >= Math.min(ledge.x1, ledge.x2) && spot.x <= Math.max(ledge.x1, ledge.x2), `on the ledge: ${spot.x}`);
    assert.equal(floorAt(plats, 300, 120), ledge.y1, 'the floor under the arrival is the ledge');
  });
  it('a line you cannot stand on is still no floor for it', () => {
    assert.equal(floorAt([{ x1: 0, x2: 100, y1: 50, y2: 50, pc_perm: 0, item_perm: -1 }], 50, 40), null);
    assert.equal(floorAt([{ x1: 0, x2: 100, y1: 50, y2: 50, pc_perm: 1 }], 50, 40), null);
    assert.equal(floorAt([{ x1: 0, x2: 100, y1: 50, y2: 50, pc_perm: -1, item_perm: 0 }], 50, 40), 50);
  });
});

describe('Umbra and Penumbra: the EXIT hangs outside the street\'s colour filter', () => {
  it('the feature hangs it in its own unfiltered container under entityLayer, or over the front art that would cover it', () => {
    const src = readFileSync(join(root, 'public/js/features/dead-ends-feature.js'), 'utf8');
    assert.match(src, /world\.addChildAt\(unfiltered, over && over\.parent === world \? world\.getChildIndex\(over\) \+ 1 : world\.getChildIndex\(ents\)\);/);
    assert.match(src, /\(exitLayer\(engine, frontCovers\(engine, spot\)\) \|\| engine\.entityLayer\)\.addChild\(root\);/);
    assert.doesNotMatch(src, /unfiltered\.filters\s*=/);
  });
  it('Umbra\'s middleground is the black matrix that made it a black arrow (Penumbra keeps it, js/penumbra.js)', () => {
    const umbra = street('GDOSHD9J6NT2HUJ');
    const mg = (umbra.layers || []).find((l) => /middleground/i.test(l.name || l.id || ''));
    assert.ok(mg?.filters, 'Umbra has a middleground filter');
    assert.equal(mg.filters.brightness, -100);
  });
});

/**
 * #1163 follow-up: the treehouse's old gutter (under the room, past the trunk) is closed now (the trunk
 * wall to the scene foot, the deck solid from below). What was saved there before:
 *
 * - The avatar. A home place's load never stands you on your saved spot: a reload resumes the stay with
 *   renderHomeScene(room, { spawnX }) (no exact arrival, no saved y), so the treehouse's spawnFor gives its
 *   arrival (TREEHOUSE.arriveX, by the front door) and spawnYFor no y (the deck, GROUND_Y); a trip back home
 *   (arriveInHome) keeps the x and drops the saved y, so x in the room is the deck again. Checked in the
 *   browser (2026-12-10): a save at (900, 1260), under the room, reloaded at (1180, 620) on the deck.
 *   These pin that: if a load ever takes the saved y, a save under every floor must not come back.
 * - Dropped stacks saved at the scene foot under the room still come up onto the deck (walk-surface.js
 *   underFloorRestY / settleStackY / restingStackYAt, place 'room'): the deck, solid both ways now, still
 *   holds items, so none is lost under it.
 * Run: node --test tests/treehouse-gutter-saves-1163.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TREEHOUSE, setTreehouseGround, treehouseFloorLines } from '../public/js/treehouse.js?v=fcc69c71';
import { landingSurface, restingStackYAt, settleStackY, underFloorRestY } from '../public/js/walk-surface.js?v=fa5ff992';
import { isItemSolid, isStandable } from '../public/js/street-model.js?v=b305b14d';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const DECK = 620;
const Y = TREEHOUSE.yard;
const GUTTER = [450, 700, 900, 1100, 1300];

describe('#1163 what was saved under the treehouse', () => {
  it('a home load never takes a saved y: a reload stands you at the arrival, a trip home keeps only x', () => {
    const game = read('public/game.js');
    // The reload's resume into a home place: an x only, no exact arrival.
    assert.match(game, /await renderHomeScene\(homeState\.room, \{ spawnX: homeState\.room === 'interior' \? 1030 : 250 \}\);/);
    // A trip back into a home place (enterStreet -> arriveInHome): the x, exact; the saved y dropped.
    assert.match(game, /async function arriveInHome\(tsid, opts = \{\}\) \{[\s\S]{0,400}const at = Number\.isFinite\(opts\.spawnX\) \? \{ spawnX: opts\.spawnX, arrive: 'exact' \} : \{\};\n\s+const load = \(\) => renderHomeScene\(homeState\.room, at\);/);
    // The treehouse: no exact arrival is its arrival by the front door; a room x has no y of its own (the deck).
    const homes = read('public/js/features/homes-feature.js');
    const scene = homes.slice(homes.indexOf('function treehouseScene(engine) {'), homes.indexOf('spawnTargets() {', homes.indexOf('function treehouseScene(engine) {')));
    assert.match(scene, /return T\.arriveX;\n\s+\},/);
    assert.match(scene, /if \(Number\.isFinite\(opts\.spawnY\)\) return opts\.spawnY;/);
    assert.match(scene, /return Number\.isFinite\(x\) && x < treehouseLedge\(INTERIOR\.floorY\)\.endX \? T\.yard\.floorY : undefined;/);
    // And that arrival, and any gutter x (clamped to the room's walk), stands on the deck.
    setTreehouseGround(false);
    const lines = treehouseFloorLines(DECK);
    for (const x of [TREEHOUSE.arriveX, ...GUTTER.map((g) => Math.max(TREEHOUSE.walkLeft, Math.min(TREEHOUSE.walkRight, g)))]) {
      const floor = lines.filter(isStandable).map((p) => (x >= Math.min(p.x1, p.x2) && x <= Math.max(p.x1, p.x2) ? p.y1 : null)).filter((y) => y != null);
      assert.ok(floor.includes(DECK), `x ${x}: on the deck`);
    }
    // A gutter spot is under every floor: nothing stands there.
    for (const x of GUTTER) assert.equal(underFloorRestY(lines, x, Y.bottom, isStandable), DECK, `(${x}, ${Y.bottom}): under every floor`);
  });

  it('stacks saved at the scene foot under the room come up onto the deck, solid from below or not', () => {
    setTreehouseGround(false);
    const lines = treehouseFloorLines(DECK);
    const deck = lines.find((p) => p.id === 'home-floor');
    assert.equal(isItemSolid(deck), true, 'the deck holds items');
    for (const x of GUTTER) {
      assert.equal(underFloorRestY(lines, x, Y.bottom), DECK, `x ${x}`);
      assert.equal(settleStackY(lines, x, Y.bottom), DECK, `x ${x}: settles onto the deck`);
      assert.equal(restingStackYAt(lines, x, Y.bottom, { place: 'room' }), DECK, `x ${x}: drawn on the deck`);
      assert.equal(restingStackYAt(lines, x, Y.bottom, { place: 'room', floats: true }), DECK, `x ${x}: a floating class too`);
    }
    // And one dropped over the deck now lands on it (game.js packDropPoint).
    assert.equal(landingSurface(lines, 900, DECK - 20)?.y, DECK);
  });
});

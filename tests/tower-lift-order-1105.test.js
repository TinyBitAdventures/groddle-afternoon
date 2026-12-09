/**
 * #1105 (a player, 12-08: "going to the top floor requires picking the bottommost option"): a visitor's Tower
 * Elevator listed the Ground Floor first and the top floor last, upside down from the owner's Elevator panel
 * (home-tower-feature renderElevator: top first) and from Glitch's elevator, which stacked its Lobby under the
 * floor buttons (LocationSelectorDialog.as 474). Now the visitor's rides go top floor first, ground floor last.
 * Failed on main 8697a88294b (ground floor first).
 * Run: node --test tests/tower-lift-order-1105.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { elevatorStops } from '../public/js/home-tower.js?v=f32b6902';
import * as visitor from '../public/js/features/neighbours-mp-feature.js?v=8152c386';

const read = (rel) => readFileSync(join(import.meta.dirname, '..', rel), 'utf8');

describe('#1105 the visitor\'s Tower Elevator, top floor first', () => {
  const tower = { built: true, floors: 4, floorLabels: { 3: 'Penthouse' }, expanding: true };

  it('lists the floors top first and the ground floor last, the floor you are on off', () => {
    assert.equal(typeof visitor.liftVerbs, 'function', 'neighbours-mp-feature.js liftVerbs');
    const verbs = visitor.liftVerbs(elevatorStops(tower), 2);
    assert.deepEqual(verbs.map((v) => v.label), ['ride to Under Construction', 'ride to Penthouse', 'ride to Floor 2', 'ride to Floor 1', 'ride to Ground Floor']);
    assert.deepEqual(verbs.map((v) => v.id), ['ride:4', 'ride:3', 'ride:2', 'ride:1', 'ride:0']);
    assert.deepEqual(verbs.map((v) => v.enabled), [true, true, false, true, true]);
    assert.equal(verbs[2].reason, 'You are here.');
  });

  it('the order is the owner\'s panel\'s, and the visitor\'s menu takes it', () => {
    assert.match(read('public/js/features/home-tower-feature.js'), /for \(const stop of \[\.\.\.elevatorStops\(tower\)\]\.reverse\(\)\)/);
    assert.match(read('public/js/features/neighbours-mp-feature.js'), /if \(target\.classId === CLASS_LIFT\) return liftVerbs\(towerStops\(visitorHomeState\(visit\.view\)\.tower\), visit\.floor\);/);
  });
});

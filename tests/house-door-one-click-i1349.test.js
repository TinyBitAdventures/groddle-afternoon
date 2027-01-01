/**
 * I1349 (Austin 2026-12-31): a click, a tap or Enter on the Door between the floors of a house goes
 * through it, in your house and in one you visit, as a street's door does. Change style stays in
 * Decorate and on the right-click menu; a Door still being built opens its menu.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOUSE_ONE_CLICK_DOORS, isOneClick, isOneClickDoor, oneClickChoice, oneClickVerbId, worldContextAction } from '../public/js/world-context-menu.js?v=d1719b0d';
import { DOOR_CLASS } from '../public/js/home-floors.js?v=4c920234';
import { isWayVerb } from '../public/js/action-timing.js?v=bc8ea39a';

const read = (p) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');
const mine = { classId: DOOR_CLASS, state: { doorId: 'd1', floor: 0 } };
const theirs = { classId: 'mp_home_floor_door', state: { owner: 7 } };
const go = { id: 'door_go', label: 'Go up', enabled: true, durationMs: 0 };
const style = { id: 'door_change_style', label: 'Change style', enabled: true, durationMs: 0 };

describe('I1349: a house Door is a door', () => {
  it('a click and Enter go through your own Door, Change style beside it or not', () => {
    assert.equal(HOUSE_ONE_CLICK_DOORS[DOOR_CLASS], 'door_go');
    assert.ok(isOneClick(mine) && isOneClickDoor(mine));
    assert.equal(oneClickVerbId(mine), 'door_go');
    assert.deepEqual(oneClickChoice(mine, [go, style]), { kind: 'run', verb: go });
  });

  it("and through a Door of somebody's you visit", () => {
    const row = { id: 'floor_go', enabled: true };
    assert.ok(isOneClickDoor(theirs));
    assert.deepEqual(oneClickChoice(theirs, [row]), { kind: 'run', verb: row });
  });

  it('one still being built opens its menu, and so does a right-click on any', () => {
    assert.deepEqual(oneClickChoice(mine, [{ id: 'door_create', enabled: true }, style]), { kind: 'menu' });
    assert.deepEqual(oneClickChoice(mine, []), { kind: 'menu' });
    assert.deepEqual(worldContextAction({ thing: mine }), { kind: 'menu' });
  });

  it('a double click never goes up and straight back down', () => {
    assert.ok(isWayVerb('door_go') && isWayVerb('floor_go'));
  });

  it('Decorate keeps Change style on a Door, and a click there never goes through it', () => {
    assert.match(read('public/game.js'), /const one = !currentAction && !features\.query\('homeEditMode', engine\) \? oneClickChoice\(best/);
    const homes = read('public/js/features/homes-feature.js');
    assert.match(homes, /id: `door_\$\{row\.id\}`, label: row\.label/);
    assert.match(homes, /\[\{ id: 'door_go'[^\n]*\}, \.\.\.style\]/);
  });
});

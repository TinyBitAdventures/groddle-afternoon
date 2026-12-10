/**
 * #1108 (a player, 12-08: "Teleporting from inside my treehouse to my tower shows the loading card for my tower but
 * then kicks me back into my treehouse"): /tower from the treehouse went straight to the Tower's ground floor, a step
 * only taken from home proper (its street, the house, a Tower floor), skipping the trip home that the apartment
 * (#865) takes. The treehouse is a place of its own (js/homes.js homePlaceOf), so /tower, /home and /house from it
 * go home first now (game.js teleportHome leaves the treehouse by its door). Failed on main 8697a88294b.
 * Follow-up (Austin 2026-12-09: "/home should go to the person's primary home. Maybe add a new /treehouse?"): /treehouse
 * goes to your treehouse's door (treehouse-feature treehouseShortcutGo), as /apartment does (#865).
 * Run: node --test tests/treehouse-slash-1108.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COMMAND_HELP, REMAKE_COMMANDS, SLASH_TEXT, slashPlan } from '../public/js/slash-commands.js?v=83eb5946';

const ctx = (place, extra = {}) => ({ home: { owned: true, inHome: true, room: 'interior', place }, towerBuilt: true, ...extra });

describe('#1108 slash commands from the treehouse go home first', () => {
  it('/tower, /home and /house from the treehouse take the trip home, as from the apartment', () => {
    assert.deepEqual(slashPlan('/tower', ctx('treehouse')).travel, ['teleport', 'tower']);
    assert.deepEqual(slashPlan('/home', ctx('treehouse')).travel, ['teleport']);
    assert.deepEqual(slashPlan('/house', ctx('treehouse')).travel, ['teleport-inside']);
    assert.deepEqual(slashPlan('/tower', ctx('apartment')).travel, ['teleport', 'tower']);
  });

  it('from home proper they move within it, as before', () => {
    assert.deepEqual(slashPlan('/tower', ctx('house')).travel, ['tower']);
    assert.deepEqual(slashPlan('/tower', ctx('street', { home: { owned: true, inHome: true, room: 'street', place: 'street' } })).travel, ['tower']);
    assert.deepEqual(slashPlan('/house', ctx('tower', { onTowerFloor: true })).travel, ['house-from-tower']);
    assert.deepEqual(slashPlan('/tower', { home: { owned: true, inHome: false }, towerBuilt: true }).travel, ['teleport', 'tower']);
  });
});

describe('/treehouse goes to your treehouse\'s door', () => {
  const read = (rel) => readFileSync(join(import.meta.dirname, '..', rel), 'utf8');

  it('no treehouse: says so; inside it: nothing; anywhere else: the treehouse shortcut, under Teleport home\'s rules', () => {
    assert.equal(SLASH_TEXT.noTreehouse, "You don't have a treehouse!");
    assert.equal(slashPlan('/treehouse', ctx('house')).say, SLASH_TEXT.noTreehouse);
    assert.equal(slashPlan('/treehouse', ctx('treehouse', { treehouse: true })).silent, true);
    assert.equal(slashPlan('/treehouse', ctx('house', { treehouse: true })).treehouse, true);
    assert.equal(slashPlan('/treehouse', ctx('apartment', { treehouse: true })).treehouse, true);
    assert.equal(slashPlan('/treehouse', { home: { owned: true, inHome: false }, treehouse: true }).treehouse, true);
    // Teleport home's refusal answers first, as for /apartment.
    const block = { reason: 'instance', msg: 'Not from here.' };
    assert.equal(slashPlan('/treehouse', { home: { owned: true, inHome: false }, treehouse: true, homeTrip: block }).say, slashPlan('/apartment', { home: { owned: true, inHome: false }, apartment: true, homeTrip: block }).say);
  });

  it('is in the help list and the remake\'s commands, and runs treehouseShortcutGo with treehouseShortcut as its ctx', () => {
    assert.deepEqual(COMMAND_HELP.find(([c]) => c === '/treehouse'), ['/treehouse', "Go to your treehouse's door, if you have one"]);
    assert.ok(REMAKE_COMMANDS['/treehouse']);
    const feature = read('public/js/features/slash-commands-feature.js');
    assert.match(feature, /treehouse: engine\.query\?\.\('treehouseShortcut', engine\) != null,/);
    assert.match(feature, /\} else if \(plan\.treehouse\) \{[\s\S]{0,200}engine\.query\?\.\('treehouseShortcutGo', engine\)/);
    assert.match(read('public/js/features/treehouse-feature.js'), /treehouseShortcutGo\(engine\) \{/);
  });
});

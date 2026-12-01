/**
 * #845: a Door Drink (potion_chris.js points_capacity 3, display_wear 1) showed no uses bar in the
 * pack while Rook Balm did: game.js drew .pack-slot-wear only for tools.js conditions, and the Door
 * Drink keeps its own count (door-drink.js group.bottleUses). The pack now reads that one count
 * through the door-drink feature's packMeter (no second count in tools.js). And a first door, with no
 * door before it, says Glitch's own line and then how to link it.
 * Run: node --test tests/door-drink-meter-845.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as tools from '../public/js/tools.js?v=e147c237';
import * as dd from '../public/js/door-drink.js?v=a75153b7';
import { doorDrinkFeature } from '../public/js/features/door-drink-feature.js?v=ac591b04';

const gameJs = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');

describe('#845 Door Drink uses bar', () => {
  it('Rook Balm has a pack meter (control)', () => {
    const c = tools.getToolCondition(tools.createToolConditionState(), 'potion_rook_balm');
    assert.equal(c.tracked, true);
    assert.equal(tools.copyMeterNote('potion_rook_balm', c), 'Uses 5/5');
  });

  it('keeps one count: the portal group, not a tools.js copy', () => {
    assert.equal(tools.TOOL_CONDITION_CATALOG.potion_chris, undefined);
    assert.equal(tools.getToolCondition(tools.createToolConditionState(), 'potion_chris').tracked, false);
  });

  it('reads the uses left from that count (3, then 2 after one pour, full again on the next bottle)', () => {
    const g = dd.createPortalGroup();
    const inv = { potion_chris: 2 };
    let m = dd.doorDrinkMeter(g, inv.potion_chris);
    assert.equal(m.tracked, true);
    assert.equal(m.capacity, dd.DOOR_DRINK_USES);
    assert.equal(m.remaining, 3);
    assert.equal(tools.copyMeterNote('potion_chris', m), 'Uses 3/3');
    dd.useDoorDrink(g, inv);
    m = dd.doorDrinkMeter(g, inv.potion_chris);
    assert.equal(m.remaining, 2);
    assert.equal(Math.round(m.percent * 100), 67);
    assert.equal(tools.copyMeterNote('potion_chris', m), 'Uses 2/3');
    dd.useDoorDrink(g, inv);
    dd.useDoorDrink(g, inv);
    assert.equal(inv.potion_chris, 1);
    assert.equal(dd.doorDrinkMeter(g, inv.potion_chris).remaining, 3);
    assert.equal(dd.doorDrinkMeter(g, 0), null);
  });

  it('one to a slot: the bottle being poured shows the count, the ones after it are full', () => {
    const g = dd.createPortalGroup({ bottleUses: 1 });
    assert.equal(dd.doorDrinkMeter(g, 2, 0).remaining, 1);
    assert.equal(dd.doorDrinkMeter(g, 2, 1).remaining, 3);
    assert.equal(dd.doorDrinkMeter(g, 2, null).remaining, 1);
  });

  it('the feature answers the pack with the saved count', () => {
    doorDrinkFeature.restore({ bottleUses: 1 });
    const m = doorDrinkFeature.packMeter('potion_chris', { inv: { potion_chris: 2 } }, { unit: 0 });
    assert.equal(m.remaining, 1);
    assert.equal(doorDrinkFeature.packMeter('potion_chris', { inv: { potion_chris: 2 } }, { unit: 1 }).remaining, 3);
    assert.equal(doorDrinkFeature.packMeter('potion_rook_balm', { inv: {} }), null);
    doorDrinkFeature.restore({});
  });

  it('the pack slot, its menu card and its redraw check all read packCondition', () => {
    assert.match(gameJs, /function packCondition\(classTsid, opts = \{\}, unit = null\) \{[\s\S]{0,200}features\.query\('packMeter', classTsid, engine, \{ unit \}\)/);
    assert.match(gameJs, /const trackedCondition = packCondition\(s\.classTsid, [^\n]*s\.meterUnit\)/);
    assert.match(gameJs, /const trackedCondition = packCondition\(classTsid, toolCopy, packSelectedUnit\(classTsid\)\)/);
    assert.match(gameJs, /const c = packCondition\(s\.classTsid, [^\n]*s\.meterUnit\)/);
    assert.match(gameJs, /features\.query\('packMeter', slot\.cls, engine\)\) \{[\s\S]{0,200}entry\.meterUnit = rank/);
  });
});

describe('#845 a first door', () => {
  it("says Glitch's line, then how to link the doors", () => {
    const g = dd.createPortalGroup();
    const inv = { potion_chris: 1 };
    assert.equal(dd.useDoorDrink(g, inv).usesLeft, 2);
    const id = dd.addPortal(g, { tsid: 'GHV9BF0AUJ42CLQ', x: 0, y: 0 });
    const check = dd.canEnter(g.portals[id]);
    assert.equal(check.msg, "This portal's destination has yet to be created.");
    assert.equal(check.hint, 'Pour another Door Drink somewhere else to link the doors.');
    const id2 = dd.addPortal(g, { tsid: 'GCR10NQRPKJ16H6', x: 10, y: 0 });
    assert.equal(g.portals[id].target.tsid, 'GCR10NQRPKJ16H6');
    assert.equal(g.portals[id2].target.tsid, 'GHV9BF0AUJ42CLQ');
    assert.equal(dd.canEnter(g.portals[id]).hint, undefined);
  });

  it('the Enter verb and a refused Enter both carry the line after it', () => {
    doorDrinkFeature.restore({ active: 'p1', seq: 1, portals: { p1: { tsid: 'GHV9BF0AUJ42CLQ', x: 0, y: 0, createdAt: 1 } } });
    const [verb] = doorDrinkFeature.verbsFor({ classId: 'portal', portalId: 'p1' });
    assert.equal(verb.enabled, false);
    assert.equal(verb.reason, "This portal's destination has yet to be created. Pour another Door Drink somewhere else to link the doors.");
    const lines = [];
    const toasts = [];
    doorDrinkFeature.runVerb({ classId: 'portal', portalId: 'p1' }, 'enter', {
      pushActivity: (m) => lines.push(m),
      toast: (m) => toasts.push(m),
    });
    assert.deepEqual(lines, ["This portal's destination has yet to be created.", 'Pour another Door Drink somewhere else to link the doors.']);
    assert.equal(toasts.length, 1);
    doorDrinkFeature.restore({});
  });
});

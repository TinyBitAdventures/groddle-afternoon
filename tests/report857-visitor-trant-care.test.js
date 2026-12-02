/**
 * Report #857: a visitor on another player's home street petted and watered
 * the owner's Gas Plant "10++ times", each time for the full reward, and the
 * plant never got better.
 *
 * Cause: a trant's petted and watered marks belong to the game day of its
 * last day turn (tree.resetAt). The owner's game only turns a home tree's day
 * when it is on the home street at midnight or walks onto it later
 * (js/patches.js resetPlotDayIfStale), so most of the time the stored tree is
 * still on an earlier day. The owner's game then applied a visitor's care to
 * that old day: the site (src/HomeYard.php plotNow) and the visitor's copy
 * (visitorTreeState) both read a mark from an earlier day as gone, so the
 * plant asked again, and yesterday's marks swallowed today's care, so the
 * plant never healed.
 *
 * Glitch (items/include/trants.js performPetting / performWatering 26-110,
 * performTending 670-684, onTendable 691-695): a trant takes one pet and one
 * water, from anyone, until its next tendable time; once both landed its
 * health goes up, and until then it says it doesn't need them.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';

import { applyYardAct, gameDayStart, treeActs, treeSnapshot, visitorTreeState } from '../public/js/yard-verbs-mp.js?v=8894a4af';
import { resetPlotDayIfStale } from '../public/js/patches.js?v=84d117ca';
import { GAME_DAY_MS } from '../public/js/game-day.js?v=72598839';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;

/** The owner's grown Gas Plant whose last day turn was yesterday (the owner was not home at midnight). */
function staleGasPlant(now, marks = {}) {
  return {
    stage: 'tree',
    tree: {
      classId: 'trant_gas',
      grownAt: now - 3 * GAME_DAY_MS,
      resetAt: gameDayStart(now) - GAME_DAY_MS + 60_000,
      state: { classTsid: 'trant_gas', maturity: 7, health: 5, fruitCount: 0, fruitCapacity: 12, harvestsToday: 0, petted: false, watered: false, ...marks },
    },
  };
}

const act = (n, verb, at) => ({ id: `yd-000000000000085${n}`, from: { id: 9, name: 'Visitor' }, kind: 'tree', target: 'patch:0', verb, took: 0, at });

describe('report #857: a visitor\'s care on a home trant sticks for the day', () => {
  const now = gameDayStart(Date.now()) + GAME_DAY_MS / 2;

  it('a water applied by the owner\'s game still shows as watered to the next visitor read', () => {
    const plot = staleGasPlant(now);
    // The visitor waters their copy; the act goes out.
    const copy = visitorTreeState(plot, 'patch:0', {}, now);
    const before = treeSnapshot(copy);
    copy.watered = true;
    assert.deepEqual(treeActs(before, treeSnapshot(copy)), ['water']);
    // The owner's game applies it to the stored tree (applyOwn), and the site drops it from waiting.
    applyYardAct({ plots: { 'patch:0': plot } }, act(1, 'water', now));
    // The next read of the yard (refreshVisit) is drawn from the stored tree.
    const again = visitorTreeState(plot, 'patch:0', {}, now + 5000);
    assert.equal(again.watered, true, 'the plant stops asking for water today');
    assert.deepEqual(treeActs(treeSnapshot(again), treeSnapshot(again)), []);
  });

  it('yesterday\'s marks do not swallow today\'s care: pet and water heal the plant once', () => {
    const plot = staleGasPlant(now, { petted: true, watered: true });
    const own = { plots: { 'patch:0': plot } };
    applyYardAct(own, act(2, 'pet', now));
    applyYardAct(own, act(3, 'water', now + 1000));
    assert.equal(plot.tree.state.health, 6, 'one tending, one health');
    assert.equal(plot.tree.state.petted, true);
    assert.equal(plot.tree.state.watered, true);
    // A second round the same day changes nothing.
    applyYardAct(own, act(4, 'pet', now + 2000));
    applyYardAct(own, act(5, 'water', now + 3000));
    assert.equal(plot.tree.state.health, 6);
  });

  it('the owner walking onto the home street later that day keeps the visitor\'s care', () => {
    const plot = staleGasPlant(now);
    applyYardAct({ plots: { 'patch:0': plot } }, act(6, 'water', now));
    // The owner's game saw the day turn after the act landed (it loaded, then went home).
    assert.equal(resetPlotDayIfStale(plot, now + 60_000, Math.random, now + 120_000), false);
    assert.equal(plot.tree.state.watered, true);
    // A real new day still turns it.
    assert.equal(resetPlotDayIfStale(plot, now + GAME_DAY_MS, Math.random, now + GAME_DAY_MS + 1000), true);
    assert.equal(plot.tree.state.watered, false);
  });

  it('a mark from an earlier day than the tree\'s last turn stays gone', () => {
    const plot = staleGasPlant(now);
    plot.tree.resetAt = now;
    applyYardAct({ plots: { 'patch:0': plot } }, act(7, 'water', now - GAME_DAY_MS));
    assert.equal(plot.tree.state.watered, false);
  });

  it('the site refuses the second water once the owner\'s game applied the first', { skip: skipSite }, () => {
    const plot = staleGasPlant(now);
    applyYardAct({ plots: { 'patch:0': plot } }, act(8, 'water', now));
    const state = {
      systems: { home: { owned: true }, features: { homes: { cult: { items: [{ id: 1, protoClass: 'proto_patch', endClass: 'patch', rx: 470 }] } } } },
      world: { streets: { RH_HOME_EXT: { features: { patches: { plots: { 'patch:0': plot } } } } } },
    };
    const code = `foreach (["HomePool", "HomeYard"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";`
      + ` use Groddle\\Minn\\HomeYard as Y; $s = json_decode(${JSON.stringify(JSON.stringify(state))});`
      + ` echo json_encode(Y::judge(Y::rules(), $s, [], [], [], 'tree', 'patch:0', 'water', ${now + 5000}));`;
    const out = JSON.parse(execFileSync(PHP, ['-r', code]).toString());
    assert.equal(out.why, 'tended', 'I don\'t want to be watered!');
  });
});

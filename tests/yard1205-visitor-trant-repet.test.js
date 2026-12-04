/**
 * Live v0.93.0 (Austin, no ticket): visiting another player's home street, Pet and Water on their
 * trees worked endlessly: "You pet a Spice Plant +5 iMG", then "I don't want to be petted!", then
 * Pet worked again, over and over.
 *
 * Cause: with the owner not online since the game day turned, the site's yard view (HomeYard
 * plotNow) clears the stored tree's old marks and lays the visitor's waiting pet on today's, so it
 * reads petted; the visitor's copy (visitorTreeState) saw the stored tree's old day turn (resetAt)
 * and cleared the marks again, so Pet was offered again. Each time the verb ran on the copy and
 * paid, the site refused, R31 took back the energy, mood and iMG, but the quest and achievement
 * counters (trees_petted, trants_petted:<class>) stayed. Siblings: a Wood Tree copy dropped my own
 * 5-minute clocks on every read, and another visitor's act on a tree wiped my marks on my copy.
 *
 * Glitch: include/trants.js 28 performPetting `if (this.pettings) return false;` (117 the same for
 * watering) ran on the server, which refused before anything was paid; wood_tree.js canPet /
 * canWater 614-640 keep each player's own 5-minute clock (pet_intervals[pc]).
 *
 * Now the copy keeps the site's word (it clears marks only when the game day turned since the read),
 * a Wood Tree copy carries my own clocks from the site (mine "petat:" / "waterat:"), another visitor's
 * act lands on my copy's own day, and every tree, animal and Patch verb on a visit asks the site
 * first and runs (and pays, and counts) only on its yes.
 *
 * Run: node --test tests/yard1205-visitor-trant-repet.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';

import { applyYardAct, gameDayStart, normalizeYardView, turnVisitorTreeDay, visitorTreeState } from '../public/js/yard-verbs-mp.js?v=f0f1e506';
import { GAME_DAY_MS } from '../public/js/game-day.js?v=1d62b128';
import { quoteTrantCare } from '../public/js/trant-care.js?v=3990004c';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
const now = gameDayStart(Date.now()) + GAME_DAY_MS / 2;
const MIN = 60_000;

function php(body) {
  const code = `foreach (["HomePool", "HomeYard"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\HomeYard as Y; ${body}`;
  return JSON.parse(execFileSync(PHP, ['-r', code]).toString());
}

/** The owner's Spice Plant, its last day turn on an earlier game day (the owner offline since). */
function staleSpice() {
  return {
    stage: 'tree',
    tree: {
      classId: 'trant_spice',
      grownAt: now - 3 * GAME_DAY_MS,
      resetAt: gameDayStart(now) - GAME_DAY_MS + MIN,
      state: { classTsid: 'trant_spice', maturity: 10, health: 7, fruitCount: 192, fruitCapacity: 200, harvestsToday: 0, petted: false, watered: false },
    },
  };
}

describe('the visitor\'s copy keeps the site\'s word on a trant', () => {
  it('a waiting pet on an owner-offline Spice Plant keeps the copy petted, and Pet is refused locally', { skip: skipSite }, () => {
    const waiting = [{ id: 'yd-0000000000000001', kind: 'tree', target: 'patch:0', verb: 'pet', took: 0, what: null, at_ms: now - 10_000 }];
    const view = php(`echo json_encode(Y::plotNow(json_decode(${JSON.stringify(JSON.stringify(staleSpice()))}), 'patch:0', json_decode(${JSON.stringify(JSON.stringify(waiting))}, true), ${now}, Y::rules()));`);
    assert.equal(view.tree.state.petted, true, 'the site: petted (it refuses a second pet)');
    const copy = visitorTreeState(view, 'patch:0', {}, now);
    assert.equal(copy.petted, true, 'the visitor copy stays petted');
    const q = quoteTrantCare(copy, 'trant_spice', 'pet', { pc: { energy: 500 }, learned: [] });
    assert.equal(q.ok, false, 'Pet is refused locally, not run and paid before the site refuses');
    assert.equal(q.msg, "I don't want to be petted!");
  });

  it('clears the marks only when the game day turned since the site read them', () => {
    const plot = staleSpice();
    plot.tree.state.petted = true;
    assert.equal(visitorTreeState(plot, 'patch:0', {}, now, now - MIN).petted, true, 'read today: today\'s marks');
    assert.equal(visitorTreeState(plot, 'patch:0', {}, now, gameDayStart(now) - MIN).petted, false, 'read yesterday: gone');
    const state = { petted: true, watered: true, harvestsToday: 2 };
    assert.equal(turnVisitorTreeDay('trant_spice', state, gameDayStart(now), now), false, 'the same day: kept');
    assert.deepEqual(state, { petted: true, watered: true, harvestsToday: 2 });
    assert.equal(turnVisitorTreeDay('trant_spice', state, gameDayStart(now) - GAME_DAY_MS, now), true);
    assert.deepEqual(state, { petted: false, watered: false, harvestsToday: 0 });
    const wood = { harvestedToday: true, petAt: now - MIN };
    turnVisitorTreeDay('wood_tree', wood, gameDayStart(now) - GAME_DAY_MS, now);
    assert.deepEqual(wood, { harvestedToday: false, petAt: now - MIN }, 'a Wood Tree\'s day harvest opens; my clock stays');
  });

  it('another visitor\'s water lands on my copy\'s own day and keeps my pet', () => {
    const state = { classTsid: 'trant_spice', maturity: 10, health: 7, fruitCount: 5, harvestsToday: 0, petted: true, watered: false };
    const act = { id: 'yd-0000000000000002', kind: 'tree', target: 'patch:0', verb: 'water', took: 0, at: now };
    applyYardAct({ plots: { 'patch:0': { stage: 'tree', tree: { classId: 'trant_spice', state, resetAt: gameDayStart(now) } } } }, act);
    assert.deepEqual([state.petted, state.watered, state.health], [true, true, 8], 'both marks: the health tick');
    const old = { ...state, petted: true, watered: false, health: 7 };
    applyYardAct({ plots: { 'patch:0': { stage: 'tree', tree: { classId: 'trant_spice', state: old, resetAt: 0 } } } }, act);
    assert.equal(old.petted, false, 'resetAt 0 (before) wiped my pet: Pet was offered again');
  });
});

describe('a Wood Tree copy keeps my own 5-minute clocks', () => {
  it('reads my last pet and water from the site\'s `mine`, never one from before the tree grew', () => {
    const plot = { stage: 'tree', tree: { classId: 'wood_tree', grownAt: now - 30 * MIN, state: { maturity: 3, petAt: now - 1000, waterAt: now - 1000 } } };
    const mine = { 'petat:patch:0': now - 2 * MIN, 'waterat:patch:0': now - 40 * MIN };
    const s = visitorTreeState(plot, 'patch:0', mine, now);
    assert.equal(s.petAt, now - 2 * MIN, 'my pet two minutes ago');
    assert.equal(s.waterAt, 0, 'my water was the Seedling\'s (before it grew)');
    assert.equal(quoteTrantCare(s, 'wood_tree', 'pet', { pc: { energy: 500 }, now }).ok, false, 'refused here, as the site refuses it');
    assert.equal(visitorTreeState(plot, 'patch:0', {}, now).petAt, 0, 'not the owner\'s clock');
    const view = normalizeYardView({ owner: 7, mine: { ...mine, 'pet:patch:0': 1 } });
    assert.deepEqual(view.mine, { ...mine, 'pet:patch:0': 1 }, 'the view keeps the clocks');
  });

  it('the site sends them (HomeYard::careMine, mineOf)', { skip: skipSite }, () => {
    const out = php(`echo json_encode(Y::careMine(['pet:patch:0' => 1700000000000, 'water:b:patch:1' => 1700000001000, 'bad' => 5, 'pet:patch:2' => 0]));`);
    assert.deepEqual(out, { 'petat:patch:0': 1700000000000, 'waterat:b:patch:1': 1700000001000 });
    const back = php(`echo json_encode(Y::placeKeyed(Y::careMine(['water:b:patch:1' => 1700000001000]), 'yard'));`);
    assert.deepEqual(back, { 'waterat:patch:1': 1700000001000 }, 'the back yard\'s, bare');
  });
});

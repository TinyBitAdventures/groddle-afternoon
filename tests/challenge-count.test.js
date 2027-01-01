/**
 * The count on a game challenge: glitch-client ActionRequestUI.as:91 drew
 * "got/need joined" on every game challenge, need = min_players - 1 fixed
 * (inc_games.js:2392) and got from updateActionRequest (2511, 2568, 2592).
 * The Game of Crowns, race and Math Mayhem prompts show it; the server keeps
 * need fixed and sends got (crowns.go, races.go, mayhem.go; skipped without
 * the server repo).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import { challengeGot, joinedCount, withJoinedCount } from '../public/js/challenge-count.js?v=2e4746e3';
import { CROWNS_TICKET } from '../public/js/game-of-crowns.js?v=44ed32e6';
import { MAYHEM_TEXT } from '../public/js/math-mayhem.js?v=c2e47788';
import { crownsFeature, crownsMpChallenge } from '../public/js/features/crowns-feature.js?v=e65ecd01';
import { racesFeature } from '../public/js/features/races-feature.js?v=43db18f6';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

function fakeClient() {
  const handlers = new Map();
  return {
    state: 'online', street: 'LHV2H026E492IAF', me: { id: 7, name: 'Ada' }, players: [{ id: 8 }, { id: 9 }],
    on(t, fn) { handlers.set(t, fn); },
    send() { return true; },
    fire(k, m) { return handlers.get(`msg:${k}`)?.({ t: k, ...m }); },
  };
}

function fakeEngine(client, inv = {}) {
  const prompts = [];
  const removed = [];
  const engine = {
    mode: 'multiplayer', inv, pc: { currants: 10, imagination: 0, xp: 0 }, player: { x: 0, y: 0 }, streetTsid: 'LHV2H026E492IAF',
    query: (h) => (h === 'realtimeClient' ? client : h === 'ledgerReceipt' ? true : null),
    toast() {}, pushActivity() {}, achievement() {}, updateHud() {}, save() {}, setData() {}, playSound() {},
    prompt: (p) => { prompts.push(p.text); return `p${prompts.length}`; },
    removePrompt: (uid) => removed.push(uid),
  };
  return { engine, prompts, removed };
}

describe('the count', () => {
  it('reads got/need joined, nothing without a need', () => {
    assert.equal(joinedCount(1, 3), '1 of 3 others joined');
    assert.equal(joinedCount(0, 1), '0 of 1 other joined');
    assert.equal(joinedCount(2, 0), '');
    assert.equal(withJoinedCount('Waiting for other players...', 1, 3), 'Waiting for other players... 1 of 3 others joined');
    assert.equal(withJoinedCount('Waiting for other players...', 1, 0), 'Waiting for other players...');
    assert.equal(challengeGot({ got: 2, have: 1 }), 2);
    assert.equal(challengeGot({ have: 1 }), 1);
  });
});

describe('Game of Crowns prompts', () => {
  const client = fakeClient();
  const { engine, prompts, removed } = fakeEngine(client, { [CROWNS_TICKET]: 1 });
  it('the challenger waits with the count', () => {
    crownsFeature.restore({}, engine);
    assert.equal(crownsMpChallenge(CROWNS_TICKET, engine), true);
    client.fire('crown_waiting', { from: 7, text: 'Waiting for other players...', timeout: 60, got: 0, need: 3 });
    assert.equal(prompts.at(-1), 'Waiting for other players... 0 of 3 others joined');
    client.fire('crown_waiting', { from: 7, text: 'Waiting for other players...', timeout: 60, got: 1, need: 3 });
    assert.equal(prompts.at(-1), 'Waiting for other players... 1 of 3 others joined');
  });
  it('the street sees the count on the challenge, and a new count changes only an open prompt', () => {
    const ch = { from: { id: 4, name: 'Bo' }, title: 'Game of Crowns', text: 'Bo is looking for a challenger for Game of Crowns.', timeout: 60 };
    client.fire('crown_challenged', { ...ch, got: 0, need: 3 });
    assert.equal(prompts.at(-1), 'Bo is looking for a challenger for Game of Crowns. 0 of 3 others joined');
    const n = prompts.length;
    client.fire('crown_challenged', { ...ch, got: 2, need: 3, update: true });
    assert.equal(prompts.at(-1), 'Bo is looking for a challenger for Game of Crowns. 2 of 3 others joined');
    assert.ok(removed.includes(`p${n}`));
    client.fire('crown_challenged', { ...ch, from: { id: 5, name: 'Cy' }, got: 1, need: 3, update: true });
    assert.equal(prompts.length, n + 1, 'an update never opens a challenge prompt');
  });
});

describe('race and Math Mayhem prompts', () => {
  it('a race challenge counts', () => {
    const client = fakeClient();
    const { engine, prompts } = fakeEngine(client);
    racesFeature.onTick(16, 0, engine);
    client.fire('race_challenged', { from: { id: 4, name: 'Bo' }, course: 'grab_em_good', text: "Bo is looking for a challenger for Grab 'Em Good.", timeout: 60, got: 0, need: 1 });
    assert.equal(prompts.at(-1), "Bo is looking for a challenger for Grab 'Em Good. 0 of 1 other joined");
  });
  it("Math Mayhem's street prompt counts like a challenge", () => {
    assert.equal(MAYHEM_TEXT.joinPrompt('Di', 3, 3), 'Di wants to play Math Mayhem. 3 of 3 others joined');
  });
});

describe('the server', () => {
  it('keeps need at min_players-1 and sends got', { skip: skipWithoutServer }, () => {
    const crowns = readFileSync(serverPath('crowns.go'), 'utf8');
    const races = readFileSync(serverPath('races.go'), 'utf8');
    const mayhem = readFileSync(serverPath('mayhem.go'), 'utf8');
    assert.doesNotMatch(crowns, /need := m\.need\(\) - len\(inv\.opponents\)/);
    assert.doesNotMatch(races, /need := game\.min - 1 - len\(inv\.opponents\)/);
    assert.match(crowns, /"got": len\(inv\.opponents\), "need": m\.need\(\)/);
    assert.match(races, /"got":\s+len\(inv\.opponents\), "need": m\.need\(inv\)/);
    // shared_instance_manager.js:336 "is ready to play. Need N more." is Glitch's and stays.
    assert.match(mayhem, /" is ready to play\. Need " \+ itoa\(need\) \+ " more\."/);
    assert.match(mayhem, /"got": len\(rm\.live\(\)\) - 1, "need": m\.a\.Players\.Min - 1/);
  });
});

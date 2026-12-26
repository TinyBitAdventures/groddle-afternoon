/**
 * Austin 2026-12-24: only players who are there count in a Rook fight. The page's lone rule (anyone may
 * stun and prime) goes by the server's "away" list on the attack (groddle-afternoon-server
 * rook_away.go), so it never disagrees with the server about who is alone. An older server sends no
 * list: anyone on the street counts, as before.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { rookAttackFeature } from '../public/js/features/rook-attack-feature.js?v=9ac66a25';
import { MP_ROOK_TEXT } from '../public/js/rook-mp.js?v=e6d6155f';

const TSID = 'LIF12PMQ5121D68';
const BO = { id: 8, name: 'Bo', x: 500, y: 800 };
const CY = { id: 9, name: 'Cy', x: 600, y: 800 };

function rig(players) {
  const handlers = {};
  const client = { me: { id: 7 }, state: 'online', street: TSID, players, on: (k, fn) => { (handlers[k] ||= []).push(fn); }, send: () => true };
  const slots = {};
  const engine = {
    started: true, mode: 'multiplayer', street: { tsid: TSID, hubId: '27' }, streetTsid: TSID, interactables: [], player: { x: 400, y: 800 },
    pc: { energy: 500, mood: 500 }, inv: { focusing_orb: 1 }, camera: { x: 0, y: 0, w: 1280 },
    inScene: () => false, transientInstance: () => false, homeContext: () => ({ inHome: false }), busy: () => false, acting: () => false,
    param: () => null, setData: () => {}, say: () => {}, save: () => {}, toast: () => {}, pushActivity: () => {}, playSound() {},
    updateHud() {}, refreshPack() {}, achievement() {}, floatText() {},
    streetSlot: (id) => (slots[id] ||= {}), query: (k) => (k === 'realtimeClient' ? client : null), learnedSkills: [],
  };
  return { engine, client, handlers };
}

// The feature binds the first client it sees: one rig for the file.
const { engine, client, handlers } = rig([]);
rookAttackFeature.onStreetClear(engine);
for (let i = 0, t = 10000; i < 10; i++) { t += 500; rookAttackFeature.onTick(500, t, engine); }

function hear(away) {
  const attack = { phase: 'build_up', health: 100, maxHealth: 100, stun: 0, maxStun: 125, crowd: 1, clock: 600000, orbs: [], ...(away === undefined ? {} : { away }) };
  for (const fn of handlers['msg:rook'] || []) fn({ street: TSID, attack, rooked: {} });
}
const stun = () => rookAttackFeature.packVerbs('focusing_orb', engine).find((v) => v.id === 'rook_stun');

describe('A Rook online beside players who are away', () => {
  it('is fought as alone when everyone else is away', () => {
    client.players = [BO, CY];
    hear([8, 9]);
    assert.equal(stun().enabled, true, stun().reason);
  });

  it('keeps the original rule while anyone else is there, a new arrival and one who came back included', () => {
    client.players = [BO];
    hear([8]);
    assert.equal(stun().enabled, true, stun().reason);
    client.players = [BO, CY]; // Cy walked in: no word about them yet
    assert.equal(stun().enabled, false);
    assert.equal(stun().reason, MP_ROOK_TEXT.needsMartial);
    client.players = [BO];
    hear([]); // Bo is back
    assert.equal(stun().enabled, false);
  });

  it('counts everyone on the street with a server that sends no list, or a bad one', () => {
    client.players = [BO];
    for (const away of [undefined, null, 8, { 8: true }]) {
      hear(away);
      assert.equal(stun().enabled, false);
    }
    client.players = [];
    hear(undefined);
    assert.equal(stun().enabled, true, stun().reason);
  });
});

/**
 * "… And Ask Nothing in Return" online (a chat question about the live Feat): kindnesses wait on the
 * street until you leave it (feats_get_for_commit), and solo says so on the Feat's card, "N waiting:
 * leave the street to count them." Online said nothing: the card (renderWorld) had no such line, and after
 * the first contribution's words (feat_first) nothing told a player their pets were waiting. The same
 * line now shows online while today's Feat is that one.
 * Run: node --test tests/feat-waiting-online.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RUN_MS } from '../public/js/feats-mp.js?v=695611da';
import { pendingNote, soloFeatsFeature, worldPendingNote } from '../public/js/features/solo-feats-feature.js?v=df5a32ab';

const root = join(import.meta.dirname, '..');

function client() {
  const listeners = new Map();
  return {
    state: 'online',
    me: { id: 7, name: 'Ada' },
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type).delete(fn);
    },
    send() { return true; },
    deliver(msg) { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); },
  };
}

function mpEngine(c) {
  return {
    mode: 'multiplayer',
    started: true,
    inv: {},
    pc: { currants: 0, mood: 10, energy: 10, xp: 0, giantFavor: {} },
    player: { x: 0, y: 0 },
    streetTsid: 'GA5101HF7F429V5',
    questState: { completed: [], doneAt: {} },
    quoinState: { qurazyFound: 0 },
    hasBuff: () => false,
    inScene: () => false,
    param: () => null,
    query: (name) => (name === 'realtimeClient' ? c : null),
    achievement() {},
    grantAchievement: () => true,
    award() {},
    pushActivity() {},
    toast() {},
    refreshPack() {},
    playSound() {},
    save() {},
    setData() {},
  };
}

describe('the waiting kindnesses online', () => {
  it('pets on the street show the solo line on the shared Feat\'s card, only while it is today\'s Feat', () => {
    const c = client();
    const engine = mpEngine(c);
    soloFeatsFeature.init(engine);
    soloFeatsFeature.restore({}, engine);
    soloFeatsFeature.onStreetEnter({ tsid: engine.streetTsid }, engine);
    const now = Date.now();
    c.deliver({ t: 'feat_state', now, run: 5400, feat: 'pet_only', start: now - 60_000, end: now + RUN_MS, total: 0, goal: 30, bonus: 60, super: 90, tier: 0, count: 0, mine: 0, place: 0, top: [] });
    soloFeatsFeature.onEvent('npc_piggy:pet', 1, engine);
    soloFeatsFeature.onEvent('trants_petted:trant_bean', 1, engine);
    const run = globalThis.groddleFeats?.run;
    assert.equal(run?.feat, 'pet_only');
    assert.equal(soloFeatsFeature.save().pending, 2);
    assert.equal(worldPendingNote(run, soloFeatsFeature.save().pending), '2 waiting: leave the street to count them.');
    // Solo's line, word for word.
    assert.equal(worldPendingNote(run, 2), pendingNote(2));
    // Nothing waiting, or another Feat today: no line.
    assert.equal(worldPendingNote(run, 0), '');
    assert.equal(worldPendingNote({ ...run, feat: 'animal_love' }, 2), '');
    assert.equal(worldPendingNote(null, 2), '');
  });

  it('the card online draws it, as solo\'s card does', () => {
    const src = readFileSync(join(root, 'public/js/features/solo-feats-feature.js'), 'utf8');
    const world = src.slice(src.indexOf('\nfunction renderWorld('), src.indexOf('\n}\n', src.indexOf('\nfunction renderWorld(')));
    assert.match(world, /worldPendingNote\(run, state\.pending\)/);
    const solo = src.slice(src.indexOf('\nfunction render('), src.indexOf('\n}\n', src.indexOf('\nfunction render(')));
    assert.match(solo, /pendingNote\(row\.pending\)/);
  });
});

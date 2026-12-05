/**
 * Live chat 2026-12-02 (flask, CoffeeSnob): a Feat kept counting about 40 minutes after two players stopped.
 * Contributions go to the server one report at a time at the Feat's pace (feats-mp.js MP_PACE, about 30 a
 * minute for animal_love; js/feat-owed.js retryDelay), so a big burst drains slowly, and the card said
 * nothing: only "… And Ask Nothing in Return" had a line under it (its kindnesses waiting on the street).
 * Austin 2026-12-04: keep the pace, and show "N still counting" on every Feat's card while any are owed.
 * Run: node --test tests/feat-still-counting.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MP_PACE, RUN_MS } from '../public/js/feats-mp.js?v=f4399061';
import * as feature from '../public/js/features/solo-feats-feature.js?v=7885230d';

const { soloFeatsFeature } = feature;
const owedNote = (n) => (typeof feature.owedNote === 'function' ? feature.owedNote(n) : '(no line)');

const root = join(import.meta.dirname, '..');

function client() {
  const listeners = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 7, name: 'Ada' },
    sent,
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type).delete(fn);
    },
    send(t, body) { sent.push({ t, ...body }); return true; },
    deliver(msg) { for (const fn of listeners.get(`msg:${msg.t}`) || []) fn(msg); },
  };
}

function mpEngine(c, data) {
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
    setData(k, v) { data[k] = v; },
  };
}

describe('a Feat says what of yours is still counting', () => {
  it('the line, in plain words, and none with nothing owed', () => {
    assert.equal(owedNote(1200), '1,200 of yours still counting.');
    assert.equal(owedNote(1), '1 of yours still counting.');
    assert.equal(owedNote(0), '');
    assert.equal(owedNote(-3), '');
  });

  it('a burst on an ordinary Feat (Animal Love) is owed at its pace, and the card counts it down', () => {
    const c = client();
    const data = {};
    const engine = mpEngine(c, data);
    soloFeatsFeature.init(engine);
    soloFeatsFeature.restore({}, engine);
    soloFeatsFeature.onStreetEnter({ tsid: engine.streetTsid }, engine);
    const now = Date.now();
    c.deliver({ t: 'feat_state', now, run: 6454, feat: 'animal_love', start: now - 60_000, end: now + RUN_MS, total: 0, goal: 3000, bonus: 6000, super: 9000, tier: 0, count: 0, mine: 0, place: 0, top: [] });
    const feats = globalThis.groddleFeats;
    assert.equal(feats?.run?.feat, 'animal_love');
    for (let i = 0; i < 60; i += 1) feats.report('animal_love', 1);
    let asks = c.sent.filter((m) => m.t === 'feat_add');
    assert.equal(asks.length, 1, 'one report asked at a time');
    c.deliver({ t: 'feat_counted', id: asks[0].id, run: 6454, feat: 'animal_love', n: 1, reason: '', done: 1, want: 1, total: 1, mine: 1, place: 1 });
    assert.equal(feats.owedLeft?.(), 59);
    // The rest went as one report; the server takes its burst and paces the rest (feats.go add: "pace").
    asks = c.sent.filter((m) => m.t === 'feat_add');
    assert.equal(asks.length, 2);
    assert.equal(asks[1].n, 59);
    const burst = MP_PACE.animal_love.burst;
    c.deliver({ t: 'feat_counted', id: asks[1].id, run: 6454, feat: 'animal_love', n: burst, reason: 'pace', done: burst, want: 59, total: 1 + burst, mine: 1 + burst, place: 1 });
    assert.equal(feats.owedLeft?.(), 59 - burst);
    assert.equal(owedNote(feats.owedLeft?.()), `${59 - burst} of yours still counting.`);
    assert.equal(data.mpFeatOwedLeft, 59 - burst, 'the QA hook');
  });

  it('the card online draws the line for any Feat, beside pet_only\'s waiting line', () => {
    const src = readFileSync(join(root, 'public/js/features/solo-feats-feature.js'), 'utf8');
    const start = src.indexOf('\nfunction renderWorld(');
    const world = src.slice(start, src.indexOf('\n}\n', start));
    assert.match(world, /owedNote\(left\)/);
    assert.match(world, /owedCount\(owed, run\.feat\)\.amount/);
    assert.doesNotMatch(world.slice(world.indexOf('owedNote(left)') - 200, world.indexOf('owedNote(left)')), /pet_only/);
  });
});

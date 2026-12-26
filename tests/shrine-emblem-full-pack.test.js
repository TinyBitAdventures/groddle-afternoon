/**
 * A shrine with an emblem to give and a pack with no room (npc_shrine_*.js donate_to conditions 346-348,
 * onPlayerCollision 592-601): its words, the greyed donation, and the emblem once there is room.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as S from '../public/js/shrines.js?v=6efd0c3e';

const gsjs = join(import.meta.dirname, '..', '..', 'glitch-GameServerJS');
const waiting = (favor = 1000, emblems = {}) => S.createShrineState({ favor: { alph: favor }, emblems });

describe('a waiting emblem and a full pack', () => {
  it('uses the shrine\'s own words', { skip: !existsSync(gsjs) }, () => {
    const src = readFileSync(join(gsjs, 'items', 'npc_shrine_alph.js'), 'utf8');
    assert.ok(src.includes(S.EMBLEM_PACK_FULL_LINE));
    assert.ok(src.includes(S.EMBLEM_FIRST_REASON));
  });

  it('greys Donate to with the reason, and leaves the rest of the menu alone', () => {
    const verbs = [{ id: 'donate_to', enabled: true }, { id: 'check_favor', enabled: true }];
    const shrine = { classId: 'npc_shrine_alph' };
    const held = S.shrineMenuVerbs(shrine, verbs, true);
    assert.deepEqual(held[0], { id: 'donate_to', enabled: false, reason: S.EMBLEM_FIRST_REASON });
    assert.equal(held[1], verbs[1]);
    assert.equal(S.shrineMenuVerbs(shrine, verbs, false), verbs);
    assert.equal(S.shrineMenuVerbs({ classId: 'npc_piggy' }, verbs, true), verbs);
  });

  it('never takes a gift while the emblem waits', () => {
    const state = waiting();
    const inv = { sammich: 3 };
    const pc = { mood: 50, xp: 0, imagination: 0 };
    const r = S.donateToShrine(state, 'alph', inv, pc, 'sammich', 1, { rng: () => 0.5 });
    assert.equal(r.reason, 'emblem_first');
    assert.equal(r.text, S.EMBLEM_FIRST_REASON);
    assert.deepEqual([inv.sammich, pc.xp, state.donations], [3, 0, 0]);
    assert.equal(S.claimShrineEmblem(state, 'alph', inv, pc, { fits: true }).ok, true);
    assert.equal(S.donateToShrine(state, 'alph', inv, pc, 'sammich', 1, { rng: () => 0.5 }).ok, true);
  });

  it('holds a first emblem on a walk past, but not the one a donation brings', () => {
    assert.equal(S.claimShrineEmblem(waiting(), 'alph', {}, null, { fits: false }).reason, 'pack_full');
    assert.equal(S.claimShrineEmblem(waiting(), 'alph', {}, null, { fits: false, donated: true }).ok, true);
    assert.equal(S.claimShrineEmblem(waiting(1100, { alph: 1 }), 'alph', {}, null, { fits: false, donated: true }).reason, 'pack_full');
  });

  it('Check Favor says why, and a part of a point never rounds up to ready', () => {
    const state = waiting();
    assert.equal(S.shrineCheckFavorSummary(state, 'alph', { held: true }), S.EMBLEM_PACK_FULL_LINE);
    assert.doesNotMatch(S.shrineFavorLabelText(state, 'alph', { held: true }), /Ready to claim/);
    assert.match(S.shrineFavorLabelText(state, 'alph'), /Ready to claim/);
    const near = waiting(1199.65, { alph: 2 });
    assert.equal(S.canClaimEmblem(near, 'alph'), false);
    assert.match(S.shrineFavorLabelText(near, 'alph'), /1,199 \/ 1,200/);
  });
});

describe('the shrine\'s reach', () => {
  it('is the player\'s body against the 400 x 400 box: a path 76 px below counts, far away never', () => {
    const shrine = { x: 0, y: 0 };
    assert.equal(S.inEmblemHitbox(shrine, 0, 76), true);
    assert.equal(S.inEmblemHitbox(shrine, 229, 0), true);
    assert.equal(S.inEmblemHitbox(shrine, 230, 0), false);
    assert.equal(S.inEmblemHitbox(shrine, 0, 112), false);
    assert.equal(S.inEmblemHitbox(shrine, 0, -400), false);
    assert.equal(S.inEmblemHitbox(shrine, 1000, 76), false);
  });

  /** Runs frames: `w` is the world the shrine reads. */
  const frames = (w) => {
    const walk = {};
    return (now, over = {}) => {
      Object.assign(w, over);
      return S.emblemWalkStep(walk, { key: w.key, ready: () => w.ready, room: () => w.room, blocked: () => Boolean(w.blocked), now });
    };
  };

  it('says it once a visit, and gives the emblem as soon as there is room', () => {
    const step = frames({ key: 'a', ready: true, room: false });
    assert.equal(step(0), 'say');
    for (let t = 16; t < 8000; t += 16) assert.equal(step(t), null);
    assert.equal(step(9000, { room: true }), 'give');
    assert.equal(step(9300, { ready: false }), null);
  });

  it('says it again on the next visit', () => {
    const step = frames({ key: 'a', ready: true, room: false });
    assert.equal(step(0), 'say');
    assert.equal(step(500, { key: '' }), null);
    assert.equal(step(1000, { key: 'a' }), 'say');
  });

  it('a screen in the way does not lose the visit', () => {
    const step = frames({ key: 'a', ready: true, room: true, blocked: true });
    assert.equal(step(0), null);
    assert.equal(step(5000, { blocked: false }), 'give');
  });

  it('favor filled while standing there waits for the donation\'s own answer first', () => {
    const step = frames({ key: 'a', ready: false, room: false });
    assert.equal(step(0), null);
    assert.equal(step(1000, { ready: true }), null);
    assert.equal(step(2000), null);
    assert.equal(step(1000 + S.EMBLEM_PACK_FULL_MS), 'say');
  });

  it('asks nothing of the pack away from a shrine or with nothing to give', () => {
    const boom = () => { throw new Error('asked'); };
    assert.equal(S.emblemWalkStep({}, { key: '', ready: boom, room: boom, blocked: boom }), null);
    assert.equal(S.emblemWalkStep({}, { key: 'a', ready: () => false, room: boom, blocked: boom }), null);
  });
});

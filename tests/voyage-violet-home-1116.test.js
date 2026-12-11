/**
 * #1116: Le Voyage Violet never started at home. An Essence of Purple drunk in your house (or your
 * yards, or on your home street) played its countdown and purple haze, then waited for a world
 * street that never came; each new sip started the countdown again, and a reload after the room
 * was due dropped the sip without a word. Glitch took you in from anywhere, a home too, and kept
 * where you were as the way back (players/inc_instances.js instances_enter 81-85): your own house
 * for its owner (get_simple_location), the house's outside for a visitor
 * (pols_get_entrance_outside; a home street is public, so a visitor there comes back to it), and
 * instances_left 168-176 sent you back there at the end.
 * Run: node --test tests/voyage-violet-home-1116.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fakePixi, FakeEl } from './fake-scene.js';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=cf2b304f';
import { purpleJourneyFeature as F, VOYAGE_SCENE } from '../public/js/features/purple-journey-feature.js?v=7795e648';
import { JOURNEY_BUFF, PURPLED_OUT_BUFF, purpleTimeline } from '../public/js/purple-journey.js?v=5e078ed8';
import { sharedHomeStreet } from '../public/js/neighbours-mp.js?v=7558b273';
import { neighboursMpFeature } from '../public/js/features/neighbours-mp-feature.js?v=e10967ac';

const SPIKE = join(import.meta.dirname, '..');
const GSJS = join(SPIKE, '..', 'glitch-GameServerJS');
const TIMELINE = purpleTimeline();
const ENTER_ROW = TIMELINE.findIndex((r) => r.enter);
const HOUSE = 'RH_HOME_INT';

const kept = {};
before(async () => {
  await loadContentCatalogsFromDir(join(SPIKE, 'public/assets/content'));
  kept.document = globalThis.document;
  kept.PIXI = globalThis.PIXI;
  globalThis.PIXI = fakePixi;
  globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
});
after(() => {
  globalThis.document = kept.document;
  globalThis.PIXI = kept.PIXI;
});
beforeEach(() => F._reset());

function eng({ tsid = HOUSE, inHome = true, transient = false, visit = null, buffs = [] } = {}) {
  const said = [], toasts = [], set = new Set(buffs), trips = [], asked = [];
  const e = {
    started: true, inv: { essence_of_purple: 3 }, pc: { mood: 50, moodMax: 100 }, player: { x: 640, y: 512 },
    streetTsid: tsid, unlockedAchievements: [], PIXI: new Proxy(fakePixi, { get: (t, k) => (k === 'AnimatedSprite' ? undefined : t[k]) }), // no Scions or quoins drawn here
    hasBuff: (b) => set.has(b), applyBuff: (b) => (set.add(b), { ok: true }), removeBuff: (b) => set.delete(b),
    achievement() {}, pushActivity: (t) => said.push(t), toast: (t) => toasts.push(t),
    playEmotion() {}, playSound() {}, refreshPack() {}, save() {}, setData() {}, param: () => null,
    metabolicGate: () => ({ ok: true }), homeContext: () => ({ inHome }), transientInstance: () => transient || Boolean(visit), busy: ({ ignoreHome = false } = {}) => Boolean(inHome) && !ignoreHome,
    stopFollowing() {}, closeMap() {},
    entered: null,
    enterScene(scene) { e.entered = scene; e.streetTsid = scene.tsid; },
    async enter(to, opts) { trips.push({ tsid: to, x: opts?.spawnX, y: opts?.spawnY }); e.streetTsid = to; },
    query(hook, ...args) {
      if (hook === 'homeVisitHere') return visit;
      if (hook === 'homeVisitAgain') return (asked.push(args[0]), true);
      return null;
    },
  };
  return { e, said, toasts, set, trips, asked };
}

/** One sip, then the clock two minutes past the room's due time. */
function sipAndWait(e) {
  F.runPackVerb('essence_of_purple', 'imbibe', e);
  const t0 = F._state().startedAt;
  F.onTick(16, t0 + 15_000 + TIMELINE[ENTER_ROW].at + 120_000, e);
}

/** The journey runs out in the room: the buff goes, the next tick takes you back. */
async function endJourney(e, set) {
  set.delete(JOURNEY_BUFF);
  F.onTick(16, Date.now(), e);
  await new Promise((r) => setTimeout(r, 0));
}

describe('#1116 Glitch took you in from a home and back to it', () => {
  it('the source: no home refusal; the owner keeps the house as the way back, a visitor its outside', () => {
    const inst = readFileSync(join(GSJS, 'players/inc_instances.js'), 'utf8');
    assert.match(inst, /if \(this\.location\.pols_is_pol\(\) && !this\.location\.pols_is_owner\(this\) && !this\.location\.getProp\('is_public'\)\)\{\s*this\.instances\.previously\[id\] = this\.location\.pols_get_entrance_outside\(\);\s*\}\s*else\{\s*this\.instances\.previously\[id\] = this\.get_simple_location\(\);/);
    const special = readFileSync(join(GSJS, 'players/inc_special_locations.js'), 'utf8');
    assert.match(special, /callback: 'instances_create_delayed',[^}]*instance_id: 'purple_journey'/s);
  });
});

describe('#1116 in your own home', () => {
  it('a sip in your house takes you into the room, its way back your house where you stood', async () => {
    const { e, set, trips } = eng();
    sipAndWait(e);
    assert.equal(e.entered?.tsid, VOYAGE_SCENE, 'into Le Voyage Violet');
    assert.deepEqual(e.entered.returnTo, { tsid: HOUSE, x: 640, y: 512 });
    assert.equal(e.inv.essence_of_purple, 2, 'one Essence for one journey');
    assert.ok(set.has(JOURNEY_BUFF));
    await endJourney(e, set);
    assert.deepEqual(trips, [{ tsid: HOUSE, x: 640, y: 512 }], 'back into your house at the spot you left');
    assert.ok(set.has(PURPLED_OUT_BUFF));
  });

  it('your home street and yard the same (each its own home place)', () => {
    for (const tsid of ['RH_HOME_EXT', 'RH_HOME_APT', 'RH_HOME_TREE']) {
      F._reset();
      const { e } = eng({ tsid });
      sipAndWait(e);
      assert.equal(e.entered?.tsid, VOYAGE_SCENE, tsid);
      assert.equal(e.entered.returnTo.tsid, tsid);
    }
  });

  it('a quest room still holds the room until you are out of it (the countdown is not lost)', () => {
    const { e } = eng({ tsid: 'GQUEST', inHome: false, transient: true });
    sipAndWait(e);
    assert.equal(e.entered, null);
    assert.ok(F._state().startedAt > 0, 'still due');
    e.transientInstance = () => false;
    F.onTick(16, Date.now() + 999_999, e);
    assert.equal(e.entered?.tsid, VOYAGE_SCENE);
  });
});

describe('#1116 a reload never drops the sip', () => {
  it('reloaded long after the room was due: the trip starts, no lines played again', () => {
    const { e, said } = eng();
    const startedAt = Date.now() - 15_000 - TIMELINE[ENTER_ROW].at - 10 * 60_000;
    F.restore({ version: 1, taken: true, startedAt, cursor: 3, counterAt: 0 });
    assert.ok(F._state().startedAt > 0, 'the sip is kept');
    assert.equal(F._state().cursor, ENTER_ROW, 'the lines it missed are not replayed');
    F.onTick(16, Date.now(), e);
    assert.equal(e.entered?.tsid, VOYAGE_SCENE);
    assert.deepEqual(said, []);
  });

  it('a reload in the room keeps the way back it was entered with (the house, exactly)', async () => {
    const first = eng();
    sipAndWait(first.e);
    const slice = F.save();
    assert.deepEqual(slice.back, { tsid: HOUSE, x: 640, y: 512 });
    F._reset();
    // The boot puts you in the house at its door spot, not where you stood.
    const { e, set, trips } = eng({ buffs: [JOURNEY_BUFF] });
    e.player = { x: 1030, y: 600 };
    F.restore(slice);
    F.reloadLocation({ tsid: VOYAGE_SCENE, x: 500, y: 600, back: slice.back }, e);
    F.onTick(16, Date.now(), e);
    assert.equal(e.entered?.tsid, VOYAGE_SCENE, 'back in the room');
    assert.deepEqual(e.entered.returnTo, { tsid: HOUSE, x: 640, y: 512 });
    await endJourney(e, set);
    assert.deepEqual(trips, [{ tsid: HOUSE, x: 640, y: 512 }]);
  });
});

describe('#1116 visiting someone else\'s home (online)', () => {
  const visit = { owner: 42, room: 'interior', floor: 0, through: '', via: '', wayBack: { tsid: 'GWORLD', x: 300, y: 400 } };

  it('a visitor goes in too, and comes back outside the house they were in', async () => {
    const { e, set, trips, asked } = eng({ tsid: 'MPH_42_IN', inHome: false, visit });
    sipAndWait(e);
    assert.equal(e.entered?.tsid, VOYAGE_SCENE, 'a home visit is no quest room');
    assert.equal(e.entered.returnTo.tsid, 'GWORLD', 'the scene leads back to the street the visit came from');
    await endJourney(e, set);
    assert.deepEqual(trips, [{ tsid: 'GWORLD', x: 300, y: 400 }]);
    assert.deepEqual(asked, [{ owner: 42, room: 'interior', floor: 0, x: 640, through: '', via: '' }], 'and the visit is asked for again (its outside)');
  });

  it('the neighbours feature answers nothing with no visit under way, and asks for a visit only online', () => {
    const engine = { mode: 'solo', streetTsid: 'MPH_42_IN' };
    assert.equal(neighboursMpFeature.homeVisitHere(engine), null);
    assert.equal(neighboursMpFeature.homeVisitAgain(visit, engine), null);
  });
});

describe('#1116 online: the room is no part of your home', () => {
  it('in the room (entered from your house) others do not see you in your house', () => {
    assert.equal(sharedHomeStreet({ me: 7, inHome: true, room: 'interior' }), 'HOUSE_7');
    assert.equal(sharedHomeStreet({ me: 7, inHome: true, room: 'interior', away: true }), '');
  });
});

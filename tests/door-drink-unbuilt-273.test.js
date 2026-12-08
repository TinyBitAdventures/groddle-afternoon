/**
 * I273 (#845, mr granberry; Austin 2026-12-07): a Door Drink's door never leads to a street still
 * being built. Glitch's way (items/portal.js initPortal 101-107): a door poured on a street locked by
 * a street project (locations/inc_jobs.js jobs_is_street_locked 723-735) never joins the portal
 * chain, so no other door leads to it and the next pour links to the last door on a built street.
 * The trip itself stays refused into a street under construction for you (players/inc_teleportation.js
 * 219-223 refused a teleport there).
 * Run: node --test tests/door-drink-unbuilt-273.test.js
 */
import { after, before, describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyStreetIndex } from '../public/js/street-loader.js?v=9319d081';
import { streetJobsFeature } from '../public/js/features/street-jobs-feature.js?v=cff457f7';
import {
  DOOR_DRINK,
  DOOR_DRINK_COPY,
  addPortal,
  canEnter,
  createPortalGroup,
  normalizePortalGroup,
  prunePortals,
  sharedDoor,
} from '../public/js/door-drink.js?v=3e487ea2';
import { doorDrinkFeature, completePour } from '../public/js/features/door-drink-feature.js?v=27525ae7';

const A = 'GLI2V0UN7RD1T2J';
const B = 'GCR10NQRPKJ16H6';
const UNBUILT = 'GHV9BF0AUJ42CLQ';
const C = 'GCR101LVKUJ1EQU';
const locked = (tsid) => tsid === UNBUILT;

describe('I273 the chain skips a street still being built', () => {
  it('a door poured on an unbuilt street stands alone: no destination, not linked, never retargeted', () => {
    const g = createPortalGroup();
    const p1 = addPortal(g, { tsid: A, x: 1, y: 1 }, 1000, { locked });
    const p2 = addPortal(g, { tsid: UNBUILT, x: 2, y: 2 }, 2000, { locked });
    assert.equal(g.portals[p2].target, null);
    assert.equal(g.portals[p2].locked, true);
    assert.equal(g.active, p1, 'the unbuilt door is not the active one');
    assert.equal(g.portals[p1].target, null, 'the door before it does not lead to it');
    const p3 = addPortal(g, { tsid: B, x: 3, y: 3 }, 3000, { locked });
    assert.deepEqual(g.portals[p3].target, { tsid: A, x: 1, y: 1 }, 'the next door picks the last built one');
    assert.deepEqual(g.portals[p1].target, { tsid: B, x: 3, y: 3 });
    assert.equal(g.portals[p2].target, null);
    assert.equal(g.portals[p2].deleteAt, 0);
    addPortal(g, { tsid: C, x: 4, y: 4 }, 4000, { locked });
    prunePortals(g, 60_000);
    assert.ok(g.portals[p2], 'it stays, as a Glitch door outside the group did');
    assert.equal(g.portals[p2].target, null);
  });

  it('an older door left on an unbuilt street is no destination for the next pour', () => {
    const g = normalizePortalGroup({ active: 'p1', seq: 1, portals: { p1: { tsid: UNBUILT, x: 0, y: 0, createdAt: 1 } } });
    const p2 = addPortal(g, { tsid: A, x: 5, y: 5 }, 2000, { locked });
    assert.equal(g.portals[p2].target, null);
    assert.ok(g.portals.p1.deleteAt > 0, 'the old door goes as the chain moves on');
  });

  it('keeps the flag through a save and says why the door goes nowhere', () => {
    const g = normalizePortalGroup({ active: null, seq: 1, portals: { p1: { tsid: UNBUILT, x: 0, y: 0, createdAt: 1, locked: true } } });
    assert.equal(g.portals.p1.locked, true);
    const check = canEnter(g.portals.p1);
    assert.equal(check.ok, false);
    assert.equal(check.msg, DOOR_DRINK_COPY.noDestination);
    assert.equal(check.hint, DOOR_DRINK_COPY.unbuiltDoor);
  });

  it('reads the server\'s word that a door stands alone', () => {
    assert.deepEqual(sharedDoor({ id: 3, x: 0, y: 0, locked: true }), { id: 's3', x: 0, y: 0, target: null, locked: true });
    assert.equal('locked' in sharedDoor({ id: 3, x: 0, y: 0 }), false);
  });
});

describe('I273 the feature', () => {
  beforeEach(() => doorDrinkFeature._reset());

  function engineAt(tsid, x, y, extra = {}) {
    const log = { activity: [], entered: [] };
    const engine = {
      inv: { [DOOR_DRINK]: 2 },
      player: { x, y },
      streetTsid: tsid,
      street: { hubId: '58', bounds: { l: 0, t: 0 }, signposts: [] },
      homeContext: () => ({ inHome: false }),
      transientInstance: () => false,
      inScene: () => false,
      pushActivity: (m) => log.activity.push(m),
      toast: () => {},
      achievement: () => {},
      refreshPack: () => {},
      save: () => {},
      setData: () => {},
      enter: (t, o) => log.entered.push([t, o]),
      travelGate: () => ({ ok: true }),
      query: (name, t) => (name === 'streetLocked' ? locked(t) : null),
      ...extra,
    };
    return { engine, log };
  }

  it('a pour on an unbuilt street stands a door that leads nowhere; the next links past it', () => {
    const p1 = completePour(engineAt(A, 10, 20).engine, 1000);
    const lone = engineAt(UNBUILT, 30, 40);
    const p2 = completePour(lone.engine, 2000);
    assert.equal(lone.log.activity.at(-1), DOOR_DRINK_COPY.poured);
    const [verb] = doorDrinkFeature.verbsFor({ classId: 'portal', portalId: p2 });
    assert.equal(verb.enabled, false);
    assert.equal(verb.reason, `${DOOR_DRINK_COPY.noDestination} ${DOOR_DRINK_COPY.unbuiltDoor}`);
    const third = engineAt(B, 50, 60);
    const p3 = completePour(third.engine, 3000);
    doorDrinkFeature._enterDoor(third.engine, p3);
    assert.deepEqual(third.log.entered, [[A, { spawnX: 10, spawnY: 20, teleport: true }]]);
    assert.deepEqual(doorDrinkFeature._state().group.portals[p1].target, { tsid: B, x: 50, y: 60 });
  });

  it('a door whose street is under construction for you does not take you there', () => {
    doorDrinkFeature.restore({ active: 'p2', seq: 2, portals: {
      p1: { tsid: UNBUILT, x: 0, y: 0, createdAt: 1, target: { tsid: A, x: 1, y: 1 } },
      p2: { tsid: A, x: 1, y: 1, createdAt: 2, target: { tsid: UNBUILT, x: 0, y: 0 } },
    } });
    const road = 'The road to Somewhere is still under construction.';
    const { engine, log } = engineAt(A, 1, 1, {
      query: (name, t) => (name === 'streetUnderConstruction' && t === UNBUILT ? { tsid: UNBUILT, road } : null),
    });
    doorDrinkFeature._enterDoor(engine, 'p2');
    assert.deepEqual(log.entered, []);
    assert.equal(log.activity.at(-1), road);
  });
});

describe('I273 which streets lock a door out (street-jobs-feature streetLocked)', () => {
  const PUB = new URL('../public/', import.meta.url);
  const read = (rel) => readFileSync(new URL(rel, PUB), 'utf8');
  const realFetch = globalThis.fetch;
  const engine = { started: true, mode: 'solo', streetTsid: A, questState: { active: {}, done: {} }, param: () => null, setData() {}, save() {}, updateHud() {} };
  let closed = null;
  before(async () => {
    globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(read(String(url).split('?')[0])) });
    applyStreetIndex(JSON.parse(read('assets/streets/index.json')));
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    for (let i = 0; i < 300 && !closed?.length; i += 1) {
      closed = streetJobsFeature.closedRoads(engine);
      if (!closed?.length) await new Promise((r) => setTimeout(r, 10));
    }
  });
  after(() => {
    globalThis.fetch = realFetch;
    streetJobsFeature.restore({}, engine);
  });

  it('a street still being built is locked, even one you have stood on; an open one is not', () => {
    const [shut] = closed;
    assert.ok(shut, 'a fresh world has closed streets');
    assert.equal(streetJobsFeature.streetLocked(shut, engine), true);
    assert.equal(streetJobsFeature.streetLocked(A, engine), null);
    streetJobsFeature.restore({ initialized: true, grandfathered: [shut] }, engine);
    assert.equal(streetJobsFeature.streetUnderConstruction(shut, engine), null, 'open for you');
    assert.equal(streetJobsFeature.streetLocked(shut, engine), true, 'still locked for the chain');
  });
});

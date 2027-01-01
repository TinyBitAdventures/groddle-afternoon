/**
 * #1168: a reload in a Group Hall's Hall Room (HALLCLUB_<job>) came back in the hall's Community
 * Machine Room instead of the hall's lot street (the hall room's reload rule was hidden behind the
 * hall gate, which online opens only with the realtime server's hello, after the boot), so the page
 * never got the hall's project row (it comes only on the lot street) and the machine room's door out
 * said "This group hall isn't built yet." to a member of the group that owns it.
 *
 * R83: the hall gate hides a feature's verbs and UI, never its boot rules and saved state.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, it } from 'node:test';
import { setHallFeatures, hallGatedFeature, HALL_STREETS, HALL_GATE_KEEPS } from '../public/js/group-hall-lot.js?v=69600f67';
import { groupHallStreetFeature, enterHall } from '../public/js/features/group-hall-street-feature.js?v=0d789af6';
import { groupHallSocialFeature } from '../public/js/features/group-hall-social-feature.js?v=57eb40ff';
import { hallBooksFeature } from '../public/js/features/hall-books-feature.js?v=159c3542';
import { hallLibraryFeature } from '../public/js/features/hall-library-feature.js?v=e6eb2849';
import { hallGuestbookFeature } from '../public/js/features/hall-guestbook-feature.js?v=134d257e';
import { hallSignAboutFeature } from '../public/js/features/hall-sign-about-feature.js?v=1f056238';
import { hallRadioFeature } from '../public/js/features/hall-radio-feature.js?v=75047c89';
import { hallTourFeature } from '../public/js/features/hall-tour-feature.js?v=ba05ce66';
import { hallGoalsFeature } from '../public/js/features/hall-goals-feature.js?v=a2e927b6';
import { hallExtrasFeature } from '../public/js/features/hall-extras-feature.js?v=ea2d05ac';
import { groupHallShrineFeature } from '../public/js/features/group-hall-shrine-feature.js?v=56bd090f';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { sceneLocationRecord, sceneWayBack } from '../public/js/scene-reload.js?v=0ee7081b';
import { groupOwningHall, hallOwnerRow, HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const JOB = '693';
const LOT = HALL_STREETS[JOB].tsid; // Welldale
const HALL_STREET = 'GA51072NDPB2RPN';
const MACHINE_ROOM = 'GHALLROOM00693';

afterEach(() => setHallFeatures(true));

// game.js boot: legalize || features.query('reloadLocation') || sceneWayBack.
function bootStart(saved, features) {
  for (const f of features) {
    const fn = f.reloadLocation;
    const r = typeof fn === 'function' ? fn.call(f, saved) : null;
    if (r) return r;
  }
  return sceneWayBack(saved, { isPlace: (t) => /^G[A-Z0-9]{14}$/.test(t) && !t.startsWith('GHALL') || t.startsWith('GHALLROOM') });
}

/** An online page whose server row for the hall has not come (never stood on the lot street). */
function memberEngine(extra = {}) {
  return {
    mode: 'multiplayer', streetTsid: MACHINE_ROOM, setData() {}, toasts: [], trips: [],
    toast(t) { this.toasts.push(t); },
    travel(tsid, opts) { this.trips.push({ tsid, ...opts }); },
    query(hook) {
      if (hook === 'realtimeClient') return { state: 'online' };
      if (hook === 'groupHallOwner') return null;
      if (hook === 'myGroupList') return [{ id: 77, name: 'Pickle', role: 'admin', hall: { job: JOB } }]; // the site: your group owns 693
      if (hook === 'myGroupIds') return [77];
      if (hook === 'hallOpenHouse') return false;
      return null;
    },
    ...extra,
  };
}

describe('#1168: out of a group hall machine room after a reload in the hall room', () => {
  it('a reload in the Hall Room starts at the lot street, as the hall room promises', () => {
    setHallFeatures(false); // online boot: off until the realtime server's hello
    const features = [groupHallStreetFeature, hallGatedFeature(groupHallSocialFeature)]; // features/index.js
    // I415: the Hall Room's way back is the hall street in front of its building now; a save written
    // before it still names the machine room. Both start at the lot.
    for (const back of [{ tsid: HALL_STREET, x: 2548, y: 749 }, { tsid: MACHINE_ROOM, x: 1262, y: 560 }]) {
      const saved = sceneLocationRecord({ tsid: `HALLCLUB_${JOB}`, x: 900, y: 600, back });
      const start = bootStart(saved, features);
      assert.equal(start?.tsid, LOT, `boot starts in ${start?.tsid} (its way back), not the lot street`);
      // The feature host's query, as game.js asks it.
      const host = createFeatureHost(features);
      assert.equal(host.query('reloadLocation', saved, {})?.tsid, LOT);
    }
  });

  it("the machine room's door lets a member of the owning group out before the lot street's row has come", () => {
    setHallFeatures(true); // the hello came
    const gate = groupHallStreetFeature.travelGate(HALL_STREET, memberEngine());
    assert.equal(gate, null, `the door says: ${gate?.msg}`);
  });

  it('Go to my hall takes a member there before the row has come, named for the group', () => {
    const engine = memberEngine({ streetTsid: 'HOME_1' });
    assert.equal(enterHall(engine, JOB), true, `refused: ${engine.toasts.join(' / ')}`);
    assert.equal(engine.trips[0]?.tsid, HALL_STREET);
    assert.match(String(engine.trips[0]?.label), /Pickle/);
  });

  it('still refuses someone whose groups own no hall here, and a group owning another hall', () => {
    const engine = memberEngine();
    engine.query = (hook) => (hook === 'realtimeClient' ? { state: 'online' } : hook === 'myGroupList' ? [{ id: 5, name: 'Other', hall: { job: '692' } }] : hook === 'myGroupIds' ? [5] : null);
    assert.equal(groupHallStreetFeature.travelGate(HALL_STREET, engine)?.ok, false);
  });

  it('one owner source: the server row when built, else the site list (the hall room\'s ownerOf rule)', () => {
    const groups = [{ id: 77, name: 'Pickle', hall: { job: JOB } }, { id: 8, name: 'NoHall', hall: null }];
    assert.equal(groupOwningHall(groups, JOB)?.id, 77);
    assert.equal(groupOwningHall(groups, '692'), null);
    assert.equal(groupOwningHall(null, JOB), null);
    const row = { owned: true, group: { id: 77, name: 'Pickle' } };
    assert.equal(hallOwnerRow(JOB, { row, groups: [] }), row);
    assert.deepEqual(hallOwnerRow(JOB, { row: null, groups }), { owned: true, group: { id: 77, name: 'Pickle' }, fromGroups: true });
    assert.deepEqual(hallOwnerRow(JOB, { row: { owned: false }, groups: [] }), { owned: false });
  });

  it('Back to Ur after a Teleport home from the machine room, the Hall Room or the hall street lands at the lot', () => {
    const hall = HALL_STREET_JOBS[JOB];
    for (const tsid of [MACHINE_ROOM, `HALLCLUB_${JOB}`, HALL_STREET]) {
      const to = groupHallStreetFeature.homeReturnTo({ tsid, x: 1, y: 2, label: 'Machine Room' });
      assert.equal(to?.tsid, LOT, `from ${tsid}`);
      assert.deepEqual([to.x, to.y], [hall.lotOut.x, hall.lotOut.y]);
    }
    assert.equal(groupHallStreetFeature.homeReturnTo({ tsid: 'LA9MBGNHUS620KS' }), null);
    assert.equal(groupHallStreetFeature.homeReturnTo(null), null);
  });

  it('game.js asks homeReturnTo for the way out of home (homeReturnDestination)', () => {
    const src = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(src, /function homeReturnDestination[\s\S]{0,300}queryHomeReturnTo\(back\)/);
    assert.match(src, /function queryHomeReturnTo[\s\S]{0,200}features\.query\('homeReturnTo', back, engine\)/);
  });
});

describe('R83: the hall gate hides verbs and UI, never boot rules and saved state', () => {
  const GATED = { groupHallSocialFeature, hallBooksFeature, hallLibraryFeature, hallGoalsFeature, hallExtrasFeature, hallGuestbookFeature, hallSignAboutFeature, hallRadioFeature, groupHallShrineFeature, hallTourFeature };

  it('this test covers every hall-gated feature in features/index.js', () => {
    const src = readFileSync(join(root, 'public/js/features/index.js'), 'utf8');
    const named = [...src.matchAll(/hallGatedFeature\((\w+)\)/g)].map((m) => m[1]).sort();
    assert.deepEqual(named, Object.keys(GATED).sort());
  });

  it('with the gate shut, each keeps reloadLocation, restore and save, and hides its verbs and ticks', () => {
    setHallFeatures(false);
    for (const [name, raw] of Object.entries(GATED)) {
      const f = hallGatedFeature(raw);
      for (const key of HALL_GATE_KEEPS) {
        assert.equal(f[key], raw[key], `${name}.${key}`);
        assert.equal(key in f, key in raw, `${name} has ${key}`);
      }
      for (const key of ['verbsFor', 'runVerb', 'onTick', 'onStreetEnter']) {
        if (typeof raw[key] === 'function') {
          assert.equal(f[key], undefined, `${name}.${key} hidden`);
          assert.equal(key in f, false);
        }
      }
      assert.equal(f.id, raw.id);
    }
  });

  it('an online boot with a late hello round-trips every saved slice (openings, blessedDay, applied rewards)', () => {
    const slices = {
      [groupHallSocialFeature.id]: { openings: [JOB] },
      [groupHallShrineFeature.id]: { version: 2, blessedDays: { [JOB]: 20431 } },
      [hallGoalsFeature.id]: { applied: ['hgr-693-1', 'hgs-693-2'] },
    };
    groupHallShrineFeature._reset?.();
    hallGoalsFeature._reset?.();
    groupHallSocialFeature.restore(undefined);
    setHallFeatures(false); // online boot: the hello has not come
    const host = createFeatureHost(Object.values(GATED).map(hallGatedFeature));
    host.restore(structuredClone(slices), { mode: 'multiplayer' });
    // An autosave before the hello keeps every slice.
    const early = host.save();
    for (const [id, slice] of Object.entries(slices)) assert.deepEqual(early[id], slice, `${id} saved before the hello`);
    setHallFeatures(true); // the hello came
    const late = host.save();
    for (const [id, slice] of Object.entries(slices)) assert.deepEqual(late[id], slice, `${id} saved after the hello`);
    assert.deepEqual(groupHallShrineFeature._state().blessedDays, { [JOB]: 20431 }, "the shrine's blessing days are kept");
    assert.deepEqual(hallGoalsFeature._state().applied, ['hgr-693-1', 'hgs-693-2'], "hall-goal rewards' applied set is read (none applied twice)");
    // The grand-opening card is not shown again: the opening seen before the reload stays seen.
    const card = groupHallSocialFeature.hallGrandOpening({ job: JOB, group: { id: 77 }, doneAt: 1 }, memberEngine());
    assert.equal(card, null, 'the grand opening card does not come again');
  });
});

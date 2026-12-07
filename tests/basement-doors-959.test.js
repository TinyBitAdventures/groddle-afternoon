/**
 * #959: the tower basements' locked doors (keys 1-5) took the player back up to the lobby. In Glitch a
 * door with `destinations` never read its connect: main.js doStartDoorMove 1143-1185 checks
 * `door.destinations` before `connect = door.connect`, picks one (choose_one, ten tries to miss
 * pc.last_random_destination) and lands on its Teleport Marker; locations/location.js 2414-2422 labels
 * such a door "An Unknown Destination". The five basements' locked doors list the seven Underground
 * Puzzles streets, and Purplysa's, Fernucopia's and Amberlyza's exits list the five basements (the
 * only way from one tower to another). The other four levels' exits lead to themselves in the data
 * and are given the same five basements (ours, puzzle-triggers.json `exit.destinations`).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOOR_TEXT, TELEPORT_MARKERS, doorDestination, doorTooltip, normalizeDoorState } from '../public/js/doors.js?v=b91097e9';
import { COLOUR_LEVEL_STREETS, exitDestinations } from '../public/js/puzzle-triggers.js?v=03a37b81';
import { platformYBelow } from '../public/js/location-navigation.js?v=e9221d85';
import { doorsFeature } from '../public/js/features/doors-feature.js?v=e79c5641';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const street = (tsid) => JSON.parse(read(`public/assets/streets/${tsid}.json`));
const gsjs = (p) => readFileSync(join(root, '../glitch-GameServerJS', p), 'utf8');
const puzzles = JSON.parse(read('public/assets/content/puzzle-triggers.json')).streets;

/** Each basement, its lobby, and the key its locked door takes (the location XML key_id). */
const BASEMENTS = Object.freeze({
  GA9EBPF8M2031HB: { lobby: 'GA9H1V6OGRU2FSB', key: 1 }, // Hauki Seeks Manor
  GHV6HOCAH203RMF: { lobby: 'GHVUFJ6HGRU2V0E', key: 2 }, // Hakusan Heaps Towers
  GHVEI9NVJ203LRO: { lobby: 'GHVUR3UKGRU2SD2', key: 3 }, // Egret Taun Towers
  GIF84CCRN203N7P: { lobby: 'GIFI4FP9GRU2CC8', key: 4 }, // Sabudana Drama Towers
  GDONEDVHC4030KF: { lobby: 'GA5134UPLRU29OH', key: 5 }, // Gregarious Towers
});

const onFloor = (tsid, at) => {
  const t = street(tsid);
  const floor = platformYBelow(t.platforms, at.x + t.bounds.l, at.y + t.bounds.t - 2);
  return floor != null && floor - (at.y + t.bounds.t) <= 4;
};
const lockedDoor = (tsid) => street(tsid).doors.find((d) => d.key_id);
const prepared = (tsid) => {
  const st = street(tsid);
  exitDestinations(st, puzzles[tsid]);
  return st;
};

describe('#959: Gregarious Towers Basement locked door (the report)', () => {
  const st = street('GDONEDVHC4030KF');
  const locked = lockedDoor('GDONEDVHC4030KF');

  it('leads where Glitch sent you, a random Underground Puzzles street, not the lobby', () => {
    assert.equal(locked.key_id, 5);
    assert.equal(locked.connect.street, 'GA5134UPLRU29OH', 'its connect still names the lobby');
    const puzzlesListed = locked.destinations.map((d) => d.street);
    for (let i = 0; i < 7; i += 1) {
      const dest = doorDestination(locked, { rng: () => (i + 0.5) / 7 });
      assert.equal(dest.street, puzzlesListed[i]);
      assert.equal(dest.random, true);
      assert.deepEqual(dest.arrive, { ...TELEPORT_MARKERS[dest.street] });
    }
    assert.ok(st.doors.some((d) => !d.key_id && d.connect.street === 'GA5134UPLRU29OH'), 'its stairs still go up');
  });

  it('its hover reads like Glitch: An Unknown Destination', () => {
    assert.equal(doorTooltip(locked), 'An Unknown Destination');
    assert.equal(DOOR_TEXT.unknown, 'An Unknown Destination');
    assert.match(gsjs('locations/location.js'), /label \t: 'An Unknown Destination'/);
  });

  it('follows the source order: destinations before connect', () => {
    const src = gsjs('main.js');
    const fn = src.slice(src.indexOf('function doStartDoorMove('), src.indexOf('function doStartMove('));
    assert.ok(fn.indexOf('door.destinations && num_keys(door.destinations)') < fn.indexOf('connect = door.connect;'));
    assert.match(fn, /while \(\(!target \|\| target\.tsid == pc\.last_random_destination\) && attempts < 10\);/);
  });
});

describe('every basement locked door leads to the seven puzzle streets', () => {
  it('each of the five takes its own key and lists all seven colour levels, every one in the build', () => {
    for (const [tsid, { lobby, key }] of Object.entries(BASEMENTS)) {
      const door = lockedDoor(tsid);
      assert.equal(door.key_id, key, tsid);
      assert.equal(door.connect.street, lobby, tsid);
      const to = door.destinations.map((d) => d.street);
      assert.deepEqual([...to].sort(), [...COLOUR_LEVEL_STREETS].sort(), tsid);
      for (const t of to) {
        assert.ok(existsSync(join(root, `public/assets/streets/${t}.json`)), `${t} is in the build`);
        assert.ok(puzzles[t]?.strict && puzzles[t].exit?.door === true, `${t} has its puzzle (strict scripts, an exit door)`);
        assert.ok(onFloor(t, TELEPORT_MARKERS[t]), `${t}: lands on a floor`);
      }
    }
  });
});

describe('every puzzle exit leads back to a tower basement', () => {
  it('the seven exits (as the puzzles feature prepares them) list the five basements', () => {
    for (const tsid of COLOUR_LEVEL_STREETS) {
      const doors = prepared(tsid).doors;
      assert.equal(doors.length, 1, tsid);
      const to = doors[0].destinations.map((d) => d.street);
      assert.deepEqual([...to].sort(), Object.keys(BASEMENTS).sort(), puzzles[tsid].name);
      for (let i = 0; i < to.length; i += 1) {
        const dest = doorDestination(doors[0], { rng: () => (i + 0.5) / to.length });
        assert.ok(BASEMENTS[dest.street], `${puzzles[tsid].name} -> ${dest.street}`);
        assert.ok(onFloor(dest.street, dest.arrive), `${dest.street}: lands on a floor`);
      }
    }
  });

  it('three come from the data; the four given them are marked ours with their why', () => {
    const fromData = COLOUR_LEVEL_STREETS.filter((t) => street(t).doors[0].destinations?.length).sort();
    assert.deepEqual(fromData, ['GHVDKQ2O6S23LVJ', 'GHVP7QOKT403F5Q', 'GHVQMS17V813FN7']);
    const given = COLOUR_LEVEL_STREETS.filter((t) => puzzles[t].exit.destinations).sort();
    assert.deepEqual(given, ['GHVCKEPHO403BN5', 'GHVOD0F3T403694', 'GHVP6H0KT403N8A', 'GHVP8TCLT40336S']);
    const purplysa = street('GHVP7QOKT403F5Q').doors[0].destinations.map((d) => d.tsid);
    for (const t of given) {
      assert.deepEqual(puzzles[t].exit.destinations, purplysa, 'the same five, in the same order');
      assert.match(puzzles[t].exit.destinationsWhy, /^Ours \(report #959\)/);
      assert.equal(street(t).doors[0].connect.street, t, 'its door leads to itself in the data');
    }
    assert.equal(exitDestinations(prepared('GHVP7QOKT403F5Q'), puzzles.GHVP7QOKT403F5Q), 0, 'a door with its own is left alone');
  });
});

describe('the Teleport Marker stand-ins (js/doors.js TELEPORT_MARKERS)', () => {
  it('a puzzle street lands at its level start, where the Map card sets you down', () => {
    for (const t of COLOUR_LEVEL_STREETS) assert.deepEqual({ ...TELEPORT_MARKERS[t] }, puzzles[t].start, puzzles[t].name);
  });

  it("a basement lands where its lobby's stairs door sets you down", () => {
    for (const [tsid, { lobby }] of Object.entries(BASEMENTS)) {
      const stairs = street(lobby).doors.find((d) => d.connect?.street === tsid);
      assert.deepEqual({ ...TELEPORT_MARKERS[tsid] }, stairs.connect.arrive, tsid);
    }
    assert.deepEqual(Object.keys(TELEPORT_MARKERS).sort(), [...Object.keys(BASEMENTS), ...COLOUR_LEVEL_STREETS].sort());
  });
});

describe('through the door (features/doors-feature.js)', () => {
  function fakeEngine(tsid) {
    const log = { entered: [], trips: [], said: [], data: {} };
    const engine = {
      log,
      started: true,
      streetTsid: tsid,
      street: street(tsid),
      player: { x: 0, y: 0 },
      pc: { level: 10 },
      inv: { door_key_5: 2 },
      setData: (k, v) => { log.data[k] = v; },
      say: (_t, msg) => log.said.push(msg),
      toast() {},
      save() {},
      refreshPack() {},
      transientInstance: () => false,
      homeContext: () => ({ inHome: false }),
      travelGate: () => ({ ok: true }),
      query: (hook, ...args) => (hook === 'doorTrip' ? (log.trips.push(args[0]), null) : null),
      enter: async (to, opts) => { log.entered.push([to, opts]); engine.streetTsid = to; },
    };
    return engine;
  }

  it('the locked door takes a key, tells the puzzle street, lands on its marker and remembers it', async () => {
    doorsFeature.restore({});
    const engine = fakeEngine('GDONEDVHC4030KF');
    const door = lockedDoor('GDONEDVHC4030KF');
    const target = { classId: 'street_door', featureId: 'doors', door, sprite: null };
    assert.equal(doorsFeature.doorEnter(target, engine), true);
    assert.equal(engine.inv.door_key_5, 1, 'one key used');
    doorsFeature.onTick(16, Date.now() + 5000, engine);
    await new Promise((r) => setTimeout(r, 0));
    const [to, opts] = engine.log.entered[0];
    assert.ok(COLOUR_LEVEL_STREETS.includes(to), `went to ${to}`);
    assert.deepEqual(opts, { spawnX: TELEPORT_MARKERS[to].x, spawnY: TELEPORT_MARKERS[to].y });
    assert.deepEqual(engine.log.trips, [to]);
    assert.equal(doorsFeature.save().lastRandom, to);
    assert.equal(normalizeDoorState({ lastRandom: to }).lastRandom, to, 'kept in the save');
  });

  it('a door that is not the doors feature\'s is left to its owner', () => {
    assert.equal(doorsFeature.doorEnter({ classId: 'other' }, fakeEngine('GDONEDVHC4030KF')), null);
  });
});

describe("a colour level's Exit goes through its door (features/puzzles-feature.js)", () => {
  const src = read('public/js/features/puzzles-feature.js');

  it('the Exit verb pays the finish and hands the door to the doors feature', () => {
    assert.match(src, /complete\(engine, \{ door: target \}\);/);
    const done = src.slice(src.indexOf('function complete(engine'), src.indexOf('/* Map card'));
    assert.match(done, /if \(door\?\.door\?\.destinations\?\.length\) \{[\s\S]*engine\.query\?\.\('doorEnter', door, engine\)/);
  });

  it('prepares each street with its exit destinations, and a door trip starts a run (G888)', () => {
    assert.match(src, /exitDestinations\(street, def\);/);
    assert.match(src, /doorTrip\(tsid\) \{\n    if \(COLOUR_LEVEL_STREETS\.includes\(key\(tsid\)\)\) cardTrip = key\(tsid\);/);
  });
});

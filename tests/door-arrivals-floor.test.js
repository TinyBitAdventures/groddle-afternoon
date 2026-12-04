// Report #794: leaving Jethimadh Tower by the Stairs' EXIT door stood you at the street door's own
// point on Tower St West, 91 px under the tower steps with no floor below, so players fell into the
// gutter. Every door and signpost arrival must have a floor at or below it, as the game computes it
// (js/doors.js doorDestination: a random-destination door lands on its target's Teleport Marker stand-in,
// js/doors.js TELEPORT_MARKERS, and never reads its connect, #959).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { platformYBelow } from '../public/js/location-navigation.js?v=e9221d85';
import { doorDestination } from '../public/js/doors.js?v=b91097e9';
import { exitDestinations } from '../public/js/puzzle-triggers.js?v=9d6ebd6e';

const puzzles = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'content', 'puzzle-triggers.json'), 'utf8')).streets;

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets', 'streets');
const cache = new Map();
const load = (k) => {
  if (!cache.has(k)) {
    try {
      cache.set(k, JSON.parse(readFileSync(join(dir, `${k}.json`), 'utf8')));
    } catch {
      cache.set(k, null);
    }
  }
  return cache.get(k);
};

/**
 * Arrivals with no floor under them that the game does not use as written, each with why. Keyed
 * "<from street> <door or signpost id> -> <target street>". A new one fails the class test.
 */
const KNOWN = Object.freeze({
  // Party Space templates: signpost_1 is the instance exit, rewritten on arrival to the street the
  // party came from (features/party-spaces-feature.js partyExitSignpost; groups/party.js).
  'GDOE67MFL6E2FBR signpost_1 -> GDOE67MFL6E2FBR': 'party exit signpost, rewritten to the way back',
  'GDOGBH4BG1E2BM0 signpost_1 -> GDOGBH4BG1E2BM0': 'party exit signpost, rewritten to the way back',
  'GDOGNQICG1E2PNI signpost_1 -> GDOGNQICG1E2PNI': 'party exit signpost, rewritten to the way back',
  'GDOOS17UPNJ2HT7 signpost_1 -> GDOOS17UPNJ2HT7': 'party exit signpost, rewritten to the way back',
  // A hidden connect: the client never drew it or offered it (js/doors.js visibleDoors, checkDoorEntry).
  'GCR18H2DTFS17FB door_1300743182545 -> GCR18H2DTFS17FB': 'hidden door, never offered',
  // The gut's foot: arriving in its bottom 550 px reverses gravity (puzzle-triggers.json arrival
  // gut_from_bottom), so the avatar rises onto the gut's lines instead of falling.
  'GA9BT2I0ILD340S signpost_5 -> GA9U27HN7LD3FVE': 'gut arrival reverses gravity and rises',
  // Yellow Yawning has no lines under the right end: the source arrival (2700, -265) stands beside
  // its own Shim Shiri signpost (2917, -234), which is also drawn under the right-end ledge (-444).
  // Its physics and events were not archived, so whether the street ran upside down is unknown; the
  // light beam's own arrival (2269, -345) stands on a floor. Left as Glitch had it until known.
  'GA9BT2I0ILD340S signpost_2 -> GA9UIKNQ7LD3SN0': 'source arrival beside a signpost under the ledge; street physics lost',
});

function arrivals() {
  const rows = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    const src = load(f.slice(0, -5));
    if (!src) continue;
    // The doors as the puzzles feature prepares them (#959: every colour level's exit is random).
    if (puzzles[src.tsid]) exitDestinations(src, puzzles[src.tsid]);
    for (const door of src.doors || []) {
      if (door.destinations?.length) {
        // Every pick it can make (doorDestination with each roll).
        door.destinations.forEach((_, i, all) => {
          const dest = doorDestination(door, { rng: () => (i + 0.5) / all.length });
          if (dest?.arrive) rows.push({ key: `${src.tsid} ${door.id} -> ${dest.street}`, street: dest.street, arrive: dest.arrive });
        });
        continue;
      }
      if (!door.connect?.street) continue;
      const dest = doorDestination(door);
      if (dest?.arrive) rows.push({ key: `${src.tsid} ${door.id} -> ${dest.street}`, street: dest.street, arrive: dest.arrive });
    }
    for (const post of src.signposts || []) {
      for (const c of post.connects || []) {
        const street = c.street || c.tsid?.replace(/^L/, 'G');
        if (c.arrive && street) rows.push({ key: `${src.tsid} ${post.id} -> ${street}`, street, arrive: c.arrive });
      }
    }
  }
  return rows;
}

function hasFloor(row) {
  const t = load(row.street);
  if (!t?.bounds || !t.platforms?.length) return true;
  const wx = row.arrive.x + t.bounds.l;
  const wy = row.arrive.y + t.bounds.t;
  return platformYBelow(t.platforms, wx, wy - 2) != null;
}

test('#794 the Stairs exit stands you on the tower steps on Tower St West', () => {
  const door = load('GIFFUV4ATQ72I6D').doors.find((d) => d.id === 'door_st_tower_st_west');
  const street = load('GIF5UU8FO3029OK');
  const wx = door.connect.arrive.x + street.bounds.l;
  const wy = door.connect.arrive.y + street.bounds.t;
  const floor = platformYBelow(street.platforms, wx, wy - 2);
  assert.notEqual(floor, null, `no floor at or below arrival world ${wx},${wy}`);
  assert.ok(Math.abs(floor - wy) <= 1, `arrives ${Math.round(floor - wy)} px above the steps`);
});

test('#959: a basement locked door never reads its connect (#794 misread it as a broken way to the lobby)', () => {
  for (const tsid of ['GA9EBPF8M2031HB', 'GDONEDVHC4030KF', 'GHVEI9NVJ203LRO']) {
    const basement = load(tsid);
    const unset = basement.doors.find((d) => d.connect.x === 0 && d.connect.y === 0);
    assert.ok(unset.key_id && unset.destinations.length === 7, basement.label);
    const dest = doorDestination(unset, { rng: () => 0 });
    assert.notEqual(dest.street, unset.connect.street, `${basement.label}: not the lobby`);
    assert.ok(hasFloor({ street: dest.street, arrive: dest.arrive }), `${basement.label}: lands on a floor`);
  }
});

test('#794 class: every door and signpost arrival has a floor at or below it', () => {
  const rows = arrivals();
  assert.ok(rows.length > 4900, `checked ${rows.length} arrivals`);
  const bad = rows.filter((row) => !hasFloor(row)).map((row) => row.key);
  assert.deepEqual(bad.filter((key) => !KNOWN[key]), [], 'arrivals with no floor under them');
  const stale = Object.keys(KNOWN).filter((key) => !bad.includes(key));
  assert.deepEqual(stale, [], 'allowlisted arrivals that now have a floor: drop them from KNOWN');
});

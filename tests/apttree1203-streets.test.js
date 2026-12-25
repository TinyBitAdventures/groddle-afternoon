/**
 * Report #1203: the Apt Tree rebuilt (js/apt-tree.js, tools/build-rebuilt-rooms.mjs) and the
 * dead-door check (tools/dead-doors.mjs, build-street-navigation.mjs).
 *
 * - No visible door on any street leads nowhere (Abbasid Walkway's door to Apt Tree Lobby was the
 *   last), and the exception list is empty.
 * - Abbasid Walkway's door leads into the Lobby and the Lobby's lift leads back.
 * - Every trunk leads both ways: each up post (a ladder-top post) has a down post (buried) on the
 *   floor above at the same trunk, and the landing stands on the target's floor beside that trunk.
 * - The four are marked reconstructed, in their street JSON and index rows, and are empty rooms.
 *
 * Run: node --test tests/apttree1203-streets.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { assertStreetGeometry, buriedSignpostUnder, climbWallsWorld, isBuriedSignpost, worldToScreen } from '../public/js/street-model.js?v=4ded635c';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=e9221d85';
import { checkDoorEntry, doorDestination } from '../public/js/doors.js?v=c68aff30';
import { ladderTopSignpostFor, ladderTopSignposts } from '../public/js/ladder-top-signposts.js?v=0b8651a4';
import {
  ABBASID_WALKWAY_DOOR,
  ABBASID_WALKWAY_TSID,
  APT_TREE_GUESSES,
  APT_TREE_LIFT_DOOR,
  APT_TREE_LOBBY_TSID,
  APT_TREE_STREETS,
  APT_TREE_TSIDS,
  aptTreeEcology,
} from '../public/js/apt-tree.js?v=3cc15252';
import { DEAD_DOOR_EXCEPTIONS, deadDoors } from '../tools/dead-doors.mjs';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'public/assets/streets');
const read = (tsid) => JSON.parse(readFileSync(join(dir, `${tsid}.json`), 'utf8'));
const INDEX = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).streets;
const G = (t) => `G${String(t).slice(1)}`;

describe('#1203: no visible door leads nowhere', () => {
  it('every visible door on every street reaches a street of the index (or a feature runs it)', () => {
    const streets = readdirSync(dir)
      .filter((f) => /^[GL][A-Z0-9]+\.json$/.test(f))
      .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
    assert.deepEqual(deadDoors(streets, Object.keys(INDEX)), []);
  });

  it('keeps no deliberate exceptions', () => {
    assert.deepEqual([...DEAD_DOOR_EXCEPTIONS], []);
  });

  it('finds a dead door, and lets a listed exception through', () => {
    const street = { tsid: 'GX', label: 'X', doors: [{ id: 'd1', hidden: false, connect: { tsid: 'LNOWHERE', street: null } }, { id: 'd2', hidden: true, connect: { tsid: 'LNOWHERE' } }] };
    assert.deepEqual(deadDoors([street], ['GY']).map((d) => d.door), ['d1']);
    assert.deepEqual(deadDoors([street], ['GY'], { exceptions: [{ street: 'GX', door: 'd1' }] }), []);
    assert.deepEqual(deadDoors([street], ['GNOWHERE']), []);
  });
});

describe('#1203: Apt Tree Lobby behind Abbasid Walkway', () => {
  const walkway = read(ABBASID_WALKWAY_TSID);
  const lobby = read(APT_TREE_LOBBY_TSID);

  it('the walkway door leads to the Lobby, on its floor', () => {
    const door = walkway.doors.find((d) => d.id === ABBASID_WALKWAY_DOOR);
    const dest = doorDestination(door);
    assert.equal(dest.street, APT_TREE_LOBBY_TSID);
    assert.equal(checkDoorEntry(door, { level: 1, hasKey: () => false, destination: dest }).ok, true);
    const at = arrivalInTarget(lobby, door.connect.x, door.connect.y);
    assert.ok(at.snapped);
    assert.deepEqual(dest.arrive, { x: at.x, y: at.y });
  });

  it('the Lobby lift leads back, in front of the walkway door', () => {
    const lift = lobby.doors.find((d) => d.id === APT_TREE_LIFT_DOOR);
    assert.equal(lift.hidden, false);
    const dest = doorDestination(lift);
    assert.equal(dest.street, ABBASID_WALKWAY_TSID);
    const wd = walkway.doors.find((d) => d.id === ABBASID_WALKWAY_DOOR);
    assert.ok(Math.abs(dest.arrive.x - wd.x) < 120, `lands at ${dest.arrive.x}, the door is at ${wd.x}`);
  });
});

describe('#1203: the Apt Tree trunks lead both ways', () => {
  const streets = new Map(APT_TREE_TSIDS.map((t) => [t, read(t)]));

  for (const [tsid, street] of streets) {
    it(`${street.label}: geometry, flags, ecology`, () => {
      assertStreetGeometry(street);
      assert.equal(street.reconstructed, true);
      assert.equal(INDEX[tsid]?.reconstructed, true);
      assert.ok(street.why?.guessed?.length > 40, 'lists what was guessed');
      const eco = aptTreeEcology(tsid);
      assert.equal(eco.interior, true);
      assert.deepEqual(eco.counts, {});
    });

    it(`${street.label}: every up post is a ladder-top post, every down post a buried one`, () => {
      const up = street.signposts.filter((s) => s.id.endsWith('_up'));
      const down = street.signposts.filter((s) => s.id.endsWith('_down'));
      const tops = new Set(ladderTopSignposts(street).map((p) => p.signpost.id));
      for (const s of up) assert.ok(tops.has(s.id), `${s.id} is reached by climbing`);
      for (const s of down) {
        assert.ok(isBuriedSignpost(street, s), `${s.id} is buried`);
        // The trunk's ladder runs on under the floor: its bottom is in the hole.
        const wall = climbWallsWorld(street).find((w) => Math.abs((w.x1 ?? w.x) - s.x) < 40 || Math.abs(w.x - s.x) < 40);
        assert.ok(wall, `a ladder over ${s.id}`);
        const pos = worldToScreen(street, s.x, -10);
        assert.ok(buriedSignpostUnder(street, pos.x, pos.y), `falling off ${s.id}'s ladder takes it`);
      }
      for (const s of up) assert.ok(ladderTopSignpostFor(street, `ladder_apt_tree_${s.id.includes('_left_') ? 'left' : 'right'}`) === s);
    });
  }

  it('each leg has its way back at the same trunk, landing on the floor beside it', () => {
    const legs = [];
    for (const [tsid, street] of streets) {
      for (const s of street.signposts) {
        for (const c of s.connects) {
          const target = streets.get(G(c.tsid));
          assert.ok(target, `${street.label} ${s.id} leads to an Apt Tree street`);
          const at = arrivalInTarget(target, c.arrive.x + target.bounds.l, c.arrive.y + target.bounds.t);
          assert.ok(at.snapped);
          assert.deepEqual(c.arrive, { x: at.x, y: at.y });
          const side = s.id.includes('_left_') ? 'left' : 'right';
          const back = target.signposts.find((b) => b.id === `signpost_apt_tree_${side}_${s.id.endsWith('_up') ? 'down' : 'up'}`);
          assert.ok(back, `${target.label} has the way back from ${street.label} (${side})`);
          assert.equal(G(back.connects[0].tsid), tsid);
          assert.ok(Math.abs(back.x - (c.arrive.x + target.bounds.l)) <= 140, 'lands beside the same trunk, past the hole it goes down through (#1832)');
          legs.push(`${street.label}>${target.label}`);
        }
      }
    }
    assert.equal(legs.length, 12);
  });

  it('the floors stack: Basement, Lobby, Floor 1, Floor 2', () => {
    assert.deepEqual(Object.values(APT_TREE_STREETS).map((s) => [s.label, s.up, s.down]), [
      ['Apt Tree Lobby', 'floor1', 'basement'],
      ['Apt Tree Floor 1', 'floor2', 'lobby'],
      ['Apt Tree Floor 2', null, 'floor1'],
      ['Apt Tree Basement', 'lobby', null],
    ]);
    for (const list of Object.values(APT_TREE_GUESSES)) assert.ok(list.length >= 2);
  });
});

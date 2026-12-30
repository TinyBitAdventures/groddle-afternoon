/**
 * The one table of home kinds (js/home-kinds.js): no two homes share a name, prefix or number, a name reads back to the
 * same home, and an unknown kind or a bare 'model' is refused, never read as another home.
 * Run: node --test tests/home-kinds.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { HOME_KINDS, HOME_KIND_NAMES, HOME_KIND_ROOM_BOXES, HOME_KIND_ROOM_MAX, homeKindRow, isRoomOf, placeOf, readPlace } from '../public/js/home-kinds.js?v=c82a73fb';
import { skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';

describe('the kinds of home', () => {
  it('every kind has names of its own', () => {
    for (const field of ['scene', 'realtime', 'visit', 'things', 'boxes']) {
      const all = HOME_KIND_NAMES.map((k) => HOME_KINDS[k][field]);
      assert.equal(new Set(all).size, all.length, field);
    }
    const yards = HOME_KIND_NAMES.flatMap((k) => Object.entries(HOME_KINDS[k].yards));
    assert.equal(new Set(yards.map(([name]) => name)).size, yards.length, 'yard names');
    assert.equal(new Set(yards.map(([, kept]) => kept)).size, yards.length, 'yard letters');
    const saved = HOME_KIND_NAMES.flatMap((k) => [HOME_KINDS[k].saved, HOME_KINDS[k].savedRooms]).filter(Boolean);
    assert.equal(new Set(saved).size, saved.length, 'save slices');
  });
  it('no name starts another, so no prefix test takes one home for another', () => {
    for (const field of ['scene', 'realtime']) {
      for (const a of HOME_KIND_NAMES) for (const b of HOME_KIND_NAMES) if (a !== b) assert.ok(!HOME_KINDS[a][field].startsWith(HOME_KINDS[b][field]), `${a} ${b}`);
    }
  });
  it('the cabinets of the last room of a kind end before the next kind starts', () => {
    const starts = HOME_KIND_NAMES.map((k) => HOME_KINDS[k].boxes).sort((a, b) => a - b);
    for (let i = 1; i < starts.length; i += 1) assert.ok(starts[i] - starts[i - 1] >= (HOME_KIND_ROOM_MAX + 1) * HOME_KIND_ROOM_BOXES);
  });
  it('a place reads back to the same home', () => {
    const seen = new Set();
    for (const kind of HOME_KIND_NAMES) for (const n of [0, 1, 2, 99]) {
      const name = placeOf(kind, n);
      if (!isRoomOf(kind, n)) { assert.equal(name, ''); continue; }
      assert.ok(!seen.has(name)); seen.add(name);
      assert.deepEqual(readPlace(name), { kind, room: n });
    }
    assert.equal(seen.size, 4 + 4 + 4 + 3); // a Quarter lot has rooms too (#2071)
  });
  it('refuses what is no home', () => {
    for (const bad of ['model', 'model:0', 'model:100', 'house:1', 'shed', 'apartment:0', 'apartment:01', 'constructor', '', null, undefined, 'apartment:1\n']) assert.equal(readPlace(bad), null, String(bad));
    for (const bad of ['shed', 'constructor', '__proto__', null]) assert.equal(homeKindRow(bad), null);
  });
  it('the site and the server have the same rows', { skip: skipWithoutSite || skipWithoutServer }, () => {
    execFileSync(process.execPath, [join(import.meta.dirname, '../tools/build-home-kinds.mjs'), '--check']);
  });
});

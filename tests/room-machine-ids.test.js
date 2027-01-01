/**
 * A room machine's id is a row on the site that keeps its class, tank and running job for good (HomeMachines.php
 * ensureFixedRoom, INSERT IGNORE), so an id never moves to a machine of another class. These are the ids as released
 * in v0.129.0; W262 put the rooms in another order and would have shown a Woodworker the site knew as a Blockmaker.
 * Run: node --test tests/room-machine-ids.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { ALL_MACHINE_ROOM_TSIDS, machineRoomLayout } from '../public/js/machine-rooms.js?v=8ce4b309';
import { hallRoomJob } from '../public/js/group-hall-room.js?v=455924f5';

const RELEASED = {
  GCR101Q98A12EHH: { IA56S8OHNQ52CNI: 'blockmaker', IDOM9CJS0UJ2SQ6: 'blockmaker', IDOOVGC4SRJ2PBN: 'fuelmaker', IA5RL1JTRQS2J4J: 'woodworker', IA5A0MC9AHV27GT: 'metalmaker' },
  GA9MU59GB792T80: { IHV17TANAHV25N4: 'fuelmaker', IA9LA103LQA2J8U: 'blockmaker', IHV10AAIAHV2S0H: 'metalmaker', IHV13PMKAHV2IEG: 'woodworker' },
  GIF16EM56A12FSB: { 'forest-0': 'fuelmaker', 'forest-1': 'blockmaker', 'forest-2': 'fuelmaker' },
};
const HALL = ['blockmaker', 'blockmaker', 'fuelmaker', 'woodworker', 'metalmaker'];
const SITE = join(import.meta.dirname, '../../groddle-afternoon-site/src/HomeMachines.php');
const PLACES = { GCR101Q98A12EHH: 'mr:meadow', GA9MU59GB792T80: 'mr:besara', GIF16EM56A12FSB: 'mr:forest' };

describe('room machines keep the id and class they were released with', () => {
  for (const tsid of ALL_MACHINE_ROOM_TSIDS) {
    const job = hallRoomJob(tsid);
    const want = RELEASED[tsid] || Object.fromEntries(HALL.map((c, i) => [`hall${job}-${i}`, c]));
    it(tsid, () => {
      const machines = machineRoomLayout(tsid).machines;
      const have = Object.fromEntries(machines.map((m) => [m.id, m.classTsid]));
      assert.equal(Object.keys(have).length, machines.length, 'no id twice');
      for (const [id, cls] of Object.entries(want)) assert.equal(have[id], cls, id);
    });
  }

  it('the site says the same, id for id and spot for spot', { skip: !existsSync(SITE) && 'no site checkout' }, () => {
    const places = ALL_MACHINE_ROOM_TSIDS.map((t) => PLACES[t] || `mr:h${hallRoomJob(t)}`);
    const code = 'require dirname($argv[1]) . "/HomePool.php"; require $argv[1]; echo json_encode(array_map(fn ($p) => Groddle\\Minn\\HomeMachines::fixedRoomDefs($p), json_decode($argv[2])));';
    const site = JSON.parse(execFileSync('/usr/bin/php', ['-r', code, SITE, JSON.stringify(places)], { encoding: 'utf8' }));
    ALL_MACHINE_ROOM_TSIDS.forEach((t, i) => {
      assert.deepEqual(site[i].map((m) => [m.id, m.class, m.rx]), machineRoomLayout(t).machines.map((m) => [`rm-${m.id}`, m.classTsid, m.x]), t);
    });
  });
});

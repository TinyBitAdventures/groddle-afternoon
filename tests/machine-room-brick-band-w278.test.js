// W278 (Austin 2026-12-29): the Community Machine Rooms show the grey brick band over the ceiling,
// as players' pictures do. The room art (bldg_int_machine, community_machine_room_int) draws it in
// its top 70 px; the camera's 1280 x 800 view cut it off until the rooms asked for their whole height.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { machineRoomsFeature } from '../public/js/features/machine-rooms-feature.js?v=50311656';

const here = path.dirname(fileURLToPath(import.meta.url));
const street = (tsid) => JSON.parse(fs.readFileSync(path.join(here, '../public/assets/streets', `${tsid}.json`), 'utf8'));

test('each machine room asks for its whole height, brick band included', () => {
  for (const tsid of ['GCR101Q98A12EHH', 'GA9MU59GB792T80', 'GIF16EM56A12FSB']) {
    const s = street(tsid);
    assert.equal(machineRoomsFeature.streetFitViewH(s), 700, tsid);
    const room = s.layers.flatMap((l) => l.decos || []).find((d) => d.sprite === 'community_machine_room_int');
    assert.ok(room.y - room.h <= s.bounds.t, `${tsid}: the room art's top (its bricks) is inside the view asked for`);
  }
});

test('other streets keep their own camera', () => {
  assert.equal(machineRoomsFeature.streetFitViewH({ tsid: 'GLI23FELDHD1O3C', bounds: { t: -1000, b: 0 } }), null);
  assert.equal(machineRoomsFeature.streetFitViewH(null), null);
});

test('game.js hands the answer to the stage', () => {
  const game = fs.readFileSync(path.join(here, '../public/game.js'), 'utf8');
  assert.match(game, /features\.query\('streetFitViewH', data, engine\)/);
  assert.match(game, /bgLayer\.fitViewH = roomFitH/);
});

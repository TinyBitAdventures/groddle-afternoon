// Ticket 823: a Pooped player who dies of cold in A Wintry Place could not walk out by its
// signposts ("You are too Pooped to teleport"). Glitch refused Pooped only for a teleport
// (GSJS players/inc_teleportation.js teleportation_can_teleport 155-159). Signposts and doors
// (main.js doStartSignpostMove 1037-1110, doStartMove 1252+), collision teleporters
// (items/teleporter.js), the subway gate (items/subway_gate.js 55-108: papers and contraband
// only) and going home (players/inc_houses.js houses_go_to_new_house 807-915,
// houses_teleport_to 1037-1061: dead and busy making only) never checked it.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hellFeature } from '../public/js/features/hell-feature.js?v=89fee329';
import { HELL_TEXT } from '../public/js/hell.js?v=9d42ca2d';

const NOW = Date.now();
const pooped = { deathsToday: 1, pooped: { kind: 'pooped', appliedAt: NOW - 1000, expiresAt: NOW + 3_600_000 } };
const NORTHWEST_PASSAGE = 'GLI23D3LDHD1FQA'; // A Wintry Place signpost_2
const NEWCOT_CLOSE = 'GCRHJHOFQNL1PHP'; // A Wintry Place signpost_1
const engine = {};

describe('ticket 823: Pooped in A Wintry Place', () => {
  it('a teleport is refused while Pooped (inc_teleportation.js 155-159)', () => {
    hellFeature.restore(pooped);
    const gate = hellFeature.travelGate(NORTHWEST_PASSAGE, engine, { via: 'teleport' });
    assert.equal(gate?.msg, HELL_TEXT.teleportPooped);
  });
  for (const via of ['signpost', 'door', 'teleporter', 'subway', 'home', undefined]) {
    it(`leaving by ${via || 'a scripted move'} is not a teleport and works while Pooped`, () => {
      hellFeature.restore(pooped);
      assert.equal(hellFeature.travelGate(via === 'door' ? NEWCOT_CLOSE : NORTHWEST_PASSAGE, engine, { via }), null);
    });
  }
});

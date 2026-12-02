/**
 * #819: a Map teleport whose street trip failed said "You teleported to <street>." anyway, and
 * counted the teleport's badge events.
 *
 * Live: Gregarious Towers floor 1 -> Teleport Here on Marylpole Mount (Firefox, v0.83.0). The
 * Spriggan shrine sheet stalled, enterStreet threw from `await spawnShrine`, R46 tried once more and
 * put the player back on floor 1 (game.js enterStreetOrStay restore -> enterStreet ->
 * features.streetEnter). That re-entry ran teleportation-feature onStreetEnter, which still held
 * `arrival` and announced it; then the trip said "Couldn't reach Marylpole Mount. Try again."
 * Now only the street the jump was for is an arrival (arrivedAt). Map teleports, teleport points,
 * scripts and summons all land through the same `arrival`.
 * Here engine.enter does what the failed trip does: re-enters the floor, then answers false.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';

import { arrivedAt, teleportationFeature as tp } from '../public/js/features/teleportation-feature.js?fresh=r819';
import { TELEPORT_MOVE_DELAY_MS } from '../public/js/teleportation.js?v=36174d91';

const FLOOR = 'GDOBRLULU2V24DS';
const MARYLPOLE = { tsid: 'GLI32HBOUTD1GQV', label: 'Marylpole Mount', hubId: '58', hubName: 'Groddle Meadow' };

function makeEngine({ arrives }) {
  const lines = [];
  const badges = [];
  const engine = {
    started: true,
    mode: 'multiplayer',
    inv: {},
    toolState: {},
    pc: { energy: 400, mood: 50, xp: 0, imagination: 0, energyMax: 500 },
    learnedSkills: ['teleportation_1', 'teleportation_2', 'teleportation_3', 'teleportation_4'],
    player: { x: 1174, y: 535, vx: 0, vy: 0, onGround: true, height: 96 },
    street: { label: 'Gregarious Towers, floor 1', hubId: '58', hubName: 'Groddle Meadow' },
    streetTsid: FLOOR,
    entered: null,
    param: () => null,
    setData() {},
    toast: (t) => lines.push(`toast: ${t}`),
    pushActivity: (t) => lines.push(`activity: ${t}`),
    achievement: (c, n) => badges.push(`${c}:${n}`),
    updateHud() {},
    save() {},
    playHit() {},
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    streetExists: () => true,
    visitedStreets: () => [MARYLPOLE.tsid],
    travelGate: () => ({ ok: true }),
    closeMap() {},
    busy: () => false,
    query: () => null,
    async enter(tsid) {
      engine.entered = tsid;
      if (arrives) {
        // The index may name the street by its L name; the built street is the G one.
        tp.onStreetEnter({ tsid: MARYLPOLE.tsid }, engine);
        return true;
      }
      // The failed trip: R46's restore builds floor 1 again (features.streetEnter), then the trip says so and answers false.
      tp.onStreetEnter({ tsid: FLOOR }, engine);
      lines.push(`toast: Couldn't reach ${MARYLPOLE.label}. Try again.`);
      return false;
    },
  };
  return { engine, lines, badges };
}

async function jump(engine) {
  tp.restore({}, engine);
  assert.equal(tp.mapTeleport('check', MARYLPOLE, engine).ok, true, 'Teleport Here is offered from the floor');
  assert.equal(tp.mapTeleport('go', MARYLPOLE, engine), true);
  tp.onTick(16, Date.now() + TELEPORT_MOVE_DELAY_MS + 50, engine);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(engine.entered, MARYLPOLE.tsid, 'the jump asked for Marylpole Mount');
}

it('a Map teleport whose trip failed never says you teleported, nor counts it', async () => {
  const { engine, lines, badges } = makeEngine({ arrives: false });
  await jump(engine);
  const said = lines.filter((l) => /You teleported to/.test(l));
  assert.deepEqual(said, [], `said after a failed trip: ${JSON.stringify(lines)}`);
  assert.deepEqual(badges, [], 'no teleport badge counters for a trip that never arrived');
  // The failed jump left nothing behind: another can be asked for.
  assert.equal(tp.mapTeleport('check', MARYLPOLE, engine).ok, true, 'not stuck "already teleporting"');
});

it('a Map teleport that arrived says so once and counts its badge events', async () => {
  const { engine, lines, badges } = makeEngine({ arrives: true });
  await jump(engine);
  assert.equal(lines.filter((l) => /You teleported to Marylpole Mount/.test(l)).length, 1, JSON.stringify(lines));
  assert.ok(badges.length > 0, 'the arrival counts its badge events');
});

it('arrivedAt: the target street by either of its names, nothing else', () => {
  assert.equal(arrivedAt({ tsid: 'GLI32HBOUTD1GQV' }, { tsid: 'LLI32HBOUTD1GQV' }), true);
  assert.equal(arrivedAt({ tsid: 'GLI32HBOUTD1GQV' }, { tsid: 'GLI32HBOUTD1GQV' }), true);
  assert.equal(arrivedAt({ tsid: FLOOR }, { tsid: 'GLI32HBOUTD1GQV' }), false);
  assert.equal(arrivedAt({ tsid: '' }, { tsid: '' }), false);
  assert.equal(arrivedAt(null, { tsid: 'GLI32HBOUTD1GQV' }), false);
});

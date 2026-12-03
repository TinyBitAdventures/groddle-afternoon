/**
 * #819 (leftover): a failed Map teleport gives its cooldown back (R46), yet the buff mirror had
 * already started Teleportation Cooldown while the jump was in flight, so the game said
 * "Teleportation Cooldown kicks in!" for a cooldown that never held. The buff now waits for the
 * landing (teleportationFeature.inFlight); a jump that arrives still shows it.
 * The "kicks in" line is game.js's answer to the buff's activation, so here an activation of
 * teleportation_cooldown stands for the line.
 */
import { it, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buffTriggersFeature } from '../public/js/features/buff-triggers-feature.js?v=e594b342';
import { teleportationFeature as tp } from '../public/js/features/teleportation-feature.js?v=798531ae';
import { TELEPORT_MOVE_DELAY_MS } from '../public/js/teleportation.js?v=36252e84';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';
import { applyBuff, createBuffState, hasBuff, removeBuff } from '../public/js/buffs.js?v=9c496b41';

const FLOOR = 'GDOBRLULU2V24DS';
const MARYLPOLE = { tsid: 'GLI32HBOUTD1GQV', label: 'Marylpole Mount', hubId: '58', hubName: 'Groddle Meadow' };

function makeEngine({ arrives }) {
  const buffs = createBuffState();
  const activated = [];
  let syncAt = 0;
  const engine = {
    started: true,
    mode: 'multiplayer',
    inv: {},
    toolState: {},
    pc: { energy: 400, mood: 50, xp: 0, imagination: 0, energyMax: 500, moodMax: 100, imaginationUpgrades: [] },
    learnedSkills: ['teleportation_1', 'teleportation_2', 'teleportation_3', 'teleportation_4'],
    questState: { active: {}, completed: [] },
    player: { x: 1174, y: 535, vx: 0, vy: 0, onGround: true, height: 96, facing: 'right' },
    street: { label: 'Gregarious Towers, floor 1', hubId: '58', hubName: 'Groddle Meadow' },
    streetTsid: FLOOR,
    param: () => null,
    setData() {},
    toast() {},
    pushActivity() {},
    achievement() {},
    updateHud() {},
    save() {},
    playHit() {},
    refreshPack() {},
    transientInstance: () => false,
    homeContext: () => ({ inHome: false }),
    streetExists: () => true,
    visitedStreets: () => [MARYLPOLE.tsid],
    travelGate: () => ({ ok: true }),
    metabolicGate: () => ({ ok: true }),
    closeMap() {},
    busy: () => false,
    query: () => null,
    hasBuff: (id) => hasBuff(buffs, id, Date.now()),
    applyBuff(id, { durationSec = 0 } = {}) {
      const res = applyBuff(buffs, id, engine.pc, Date.now());
      if (res.ok && durationSec > 0) res.buff.expiresAt = res.buff.appliedAt + durationSec * 1000;
      if (res.ok) activated.push(id);
      return res;
    },
    removeBuff: (id) => removeBuff(buffs, id, engine.pc, Date.now()),
    buffRow: (id) => (hasBuff(buffs, id, Date.now()) ? buffs.active[id] : null),
    async enter() {
      if (arrives) {
        tp.onStreetEnter({ tsid: MARYLPOLE.tsid }, engine);
        return true;
      }
      tp.onStreetEnter({ tsid: FLOOR }, engine); // R46's restore of the street you left
      return false;
    },
  };
  engine.sync = () => buffTriggersFeature.onTick(16, (syncAt += 1000), engine);
  engine.activated = activated;
  return engine;
}

async function jump(engine) {
  tp.restore({}, engine);
  assert.equal(tp.mapTeleport('go', MARYLPOLE, engine), true);
  engine.sync(); // the mirror looks while the warp plays
  assert.equal(tp.inFlight(), true);
  tp.onTick(16, Date.now() + TELEPORT_MOVE_DELAY_MS + 50, engine);
  await new Promise((r) => setTimeout(r, 20));
  engine.sync();
}

before(async () => {
  await loadContentCatalogsFromDir(join(dirname(fileURLToPath(import.meta.url)), '../public/assets/content'));
});
beforeEach(() => buffTriggersFeature._reset());

it('a failed jump never starts Teleportation Cooldown, so never says it kicks in', async () => {
  const engine = makeEngine({ arrives: false });
  await jump(engine);
  assert.equal(tp.inFlight(), false);
  assert.deepEqual(engine.activated.filter((id) => id === 'teleportation_cooldown'), [], 'no cooldown buff after a refunded jump');
  assert.equal(engine.hasBuff('teleportation_cooldown'), false);
});

it('a jump that arrives starts Teleportation Cooldown once', async () => {
  const engine = makeEngine({ arrives: true });
  await jump(engine);
  assert.equal(engine.activated.filter((id) => id === 'teleportation_cooldown').length, 1);
  assert.equal(engine.hasBuff('teleportation_cooldown'), true);
});

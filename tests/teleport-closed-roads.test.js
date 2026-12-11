/**
 * Lane cmds (Austin 2026-12-09: "Players shouldn't be able to use the teleport command to teleport
 * where the game wouldn't normally let them"): two ways a player was moved onto a street still being
 * built, which every road and teleport refuses (players/inc_teleportation.js 219-223 "Your
 * teleportation target is unavailable."; js/street-jobs.js roadClosure) and which then stayed open
 * for them (#294, noteArrival):
 *  - the Camera's Go there! (features/snaps-feature.js), to another player's Snap: Glitch's
 *    doSnapTravel (main.js 7605-7615) teleported straight there, as nobody could stand on a locked
 *    street to take one; here a player who stood there before the project closed it can, so the
 *    travel gate now asks as a snap (street-jobs-feature refuses it with the teleport line);
 *  - a summons (Teleportation V, features/summon-mp-feature.js): the summoner may stand on a street
 *    still closed for the summoned player; their game now answers "They cannot be summoned right
 *    now." without asking, and the arrival (teleportation-feature arriveSummoned) is gated too.
 * A street the player has already stood on stays open for them, as for every road.
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyStreetIndex } from '../public/js/street-loader.js?v=9319d081';
import { streetJobsFeature } from '../public/js/features/street-jobs-feature.js?v=1c0ec21f';
import { snapTravelGateOk } from '../public/js/features/snaps-feature.js?v=b668dda7';
import { teleportationFeature } from '../public/js/features/teleportation-feature.js?v=f58fd85e';

const PUB = new URL('../public/', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, PUB), 'utf8');

describe('teleports onto a street still being built', () => {
  const realFetch = globalThis.fetch;
  const toasts = [];
  const engine = {
    started: true,
    mode: 'solo',
    streetTsid: 'GLI2V0UN7RD1T2J',
    questState: { active: {}, done: {} },
    pc: { energy: 100 },
    learnedSkills: [],
    param: () => null,
    setData() {},
    save() {},
    updateHud() {},
    closeMap() {},
    playHit() {},
    toast: (t) => toasts.push(t),
    transientInstance: () => false,
    streetExists: () => true,
    travelGate: (tsid, meta) => streetJobsFeature.travelGate(tsid, engine, meta) || { ok: true },
  };
  let closed = null;
  let index = null;
  before(async () => {
    globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(read(String(url).split('?')[0])) });
    index = JSON.parse(read('assets/streets/index.json'));
    applyStreetIndex(index);
    streetJobsFeature.init(engine);
    streetJobsFeature.restore({}, engine);
    for (let i = 0; i < 300 && !closed?.length; i += 1) {
      closed = streetJobsFeature.closedRoads(engine);
      if (!closed?.length) await new Promise((r) => setTimeout(r, 10));
    }
    closed = closed.filter((t) => index.streets[t]);
  });
  after(() => {
    globalThis.fetch = realFetch;
  });

  it("the Camera's Go there! to a Snap on a closed street is refused with the teleport line", () => {
    assert.ok(closed.length >= 2, 'a fresh world has closed streets');
    const [shut] = closed;
    toasts.length = 0;
    assert.equal(snapTravelGateOk(engine, { tsid: shut }), false);
    assert.match(toasts[0], /is still under construction, so you can't teleport there yet\./);
    // An open street still goes.
    assert.equal(snapTravelGateOk(engine, { tsid: engine.streetTsid }), true);
  });

  it('a summons to a closed street: the arrival is refused, and the ask answers busy', () => {
    const [shut] = closed;
    assert.equal(teleportationFeature.teleportSummon('arrive', { street: shut, x: 10, y: 10 }, engine), false);
    const feature = read('js/features/summon-mp-feature.js');
    assert.match(feature, /engine\.travelGate\?\.\(street, \{ via: 'summoned' \}\)\?\.ok === false/);
  });

  it('a street the player has already stood on stays open for both', () => {
    const [mine] = closed;
    streetJobsFeature.restore({ initialized: true, grandfathered: [mine] }, engine);
    try {
      assert.equal(streetJobsFeature.travelGate(mine, engine, { via: 'snap' }), null);
      assert.equal(streetJobsFeature.travelGate(mine, engine, { via: 'summoned' }), null);
      assert.equal(snapTravelGateOk(engine, { tsid: mine }), true);
    } finally {
      streetJobsFeature.restore({}, engine);
    }
  });

  it('only the road closure is new for snaps and summons: Pooped and Naraka keep their own rules', () => {
    // hell-feature asks canTeleport with teleport only for via 'teleport' (Glitch's doSnapTravel checked none).
    assert.match(read('js/features/hell-feature.js'), /\{ teleport: meta\?\.via === 'teleport' \}/);
  });
});

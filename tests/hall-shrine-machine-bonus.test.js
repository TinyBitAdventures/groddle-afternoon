/**
 * Regression tests for the Group Hall Shrine 5,000 Favor 2nd Machine Bonus:
 * 1. `altarBonus` / `finishJob` / `payAltarBonus` use the job's origin street (`job.room` / `job.place`)
 *    instead of `engine.streetTsid`, so walking out of the Machine Room before a job finishes does NOT
 *    lose the 2nd bonus roll, and finishing a public room job while standing in a Group Hall Machine Room
 *    does NOT falsely grant a 2nd roll.
 * 2. `group-hall-shrine-feature` syncs the shrine when entering or ticking in a Group Hall Machine Room
 *    (`GHALLROOM*`), so reloading directly there or visiting during open house knows whether the 5K
 *    `bonus` perk is active.
 * 3. `group-hall-social-feature` announces the Shrine's extra bonus roll when `hallShrinePerk('bonus', job)`
 *    is active (and re-announces once when `bonus` turns on after async sync), and draws a clean plaque
 *    over `sign_community_machine_room`'s bottom plank (no em-dashes or en-dashes).
 *
 * Run: node --test tests/hall-shrine-machine-bonus.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fakePixi } from './fake-scene.js';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { hallRoomTsid } from '../public/js/group-hall-room.js?v=bd836a40';
import { HALL_TEXT } from '../public/js/group-hall-social.js?v=d813a1e3';
import { groupHallShrineFeature as shrineFeature } from '../public/js/features/group-hall-shrine-feature.js?v=f0c1ee16';
import { groupHallSocialFeature as socialFeature, machineSignPlaqueSpot, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=b7b2cfdd';
import { machineRoomsFeature, payAltarBonus } from '../public/js/features/machine-rooms-feature.js?v=14609542';

setHallFeatures(true);

const root = join(import.meta.dirname, '..');
const ROOM_692 = hallRoomTsid('692'); // GHALLROOM00692
const PUBLIC_STREET = 'GLI2V0UN7RD1T2J';
const TEMPLATE_STREET = JSON.parse(readFileSync(join(root, 'public/assets/streets/GCR101Q98A12EHH.json'), 'utf8'));

afterEach(() => {
  shrineFeature._reset();
  resetHallSocial();
  machineRoomsFeature._reset();
});

describe('Group Hall Shrine 5K Machine Bonus: origin-street altarBonus rolls', () => {
  function bonusEngine({ streetTsid, perkJobs = new Set(['692']) } = {}) {
    const activity = [];
    const toasts = [];
    const inv = {};
    return {
      streetTsid,
      inv,
      pc: { currants: 0, xp: 0, mood: 100, energy: 100, moodMax: 100, energyMax: 100 },
      player: { x: 400, y: 500 },
      activity,
      toasts,
      param: (k) => (k === 'machineroomroll' ? '0' : null),
      query: (hook, id, job) => (hook === 'hallShrinePerk' && id === 'bonus' ? perkJobs.has(String(job)) : null),
      makeStationJob: ({ qty }) => ({ made: qty, xp: 5, msgs: [] }),
      pushActivity: (line) => activity.push(line),
      toast: (line) => toasts.push(line),
      floatText() {},
      playSound() {},
      updateHud() {},
      save() {},
      setData() {},
    };
  }

  it('walking out of the Group Hall Machine Room before a job finishes still pays 2 altar bonus rolls', () => {
    const engine = bonusEngine({ streetTsid: PUBLIC_STREET });
    // Restore a finished job that was started in GHALLROOM00692, while the player is now elsewhere.
    machineRoomsFeature.restore({
      jobs: {
        [`${ROOM_692}:fuelmaker:1`]: {
          room: ROOM_692,
          classTsid: 'fuelmaker',
          key: 'fuel_cell',
          recipeId: '192',
          name: 'Fuel Cell',
          qty: 1,
          held: {},
          startedAt: 1,
          readyAt: 2,
          user: 'solo',
        },
      },
      contents: {},
    });
    // Tick past 250ms to settle finished jobs while standing on PUBLIC_STREET.
    machineRoomsFeature.onTick(300, Date.now(), engine);
    assert.equal(machineRoomsFeature._state().bonusPaid, 2, '2 bonus rolls paid using job.room even after leaving the room');
  });

  it('payAltarBonus uses the passed origin room/place rather than engine.streetTsid', () => {
    // Player is standing on PUBLIC_STREET, job originated in GHALLROOM00692 -> 2 rolls.
    const away = bonusEngine({ streetTsid: PUBLIC_STREET });
    payAltarBonus(away, 'fuelmaker', '192', 1, ROOM_692);
    assert.equal(machineRoomsFeature._state().bonusPaid, 2, 'origin GHALLROOM pays 2 rolls while away');

    machineRoomsFeature._reset();

    // Player is standing in GHALLROOM00692, but job originated in Meadow public room -> 1 roll.
    const inHallForPublic = bonusEngine({ streetTsid: ROOM_692 });
    payAltarBonus(inHallForPublic, 'fuelmaker', '192', 1, 'mr:meadow');
    assert.equal(machineRoomsFeature._state().bonusPaid, 1, 'public room job pays 1 roll even while standing in a hall machine room');
  });
});

describe('Group Hall Shrine 5K Machine Bonus: shrine sync in GHALLROOM', () => {
  function mpEngine(tsid) {
    const sent = [];
    const handlers = {};
    const client = { id: 'sock-1', state: 'online', send: (t, body) => sent.push({ t, ...body }), on: (k, fn) => { handlers[k] = fn; } };
    return {
      mode: 'multiplayer',
      streetTsid: tsid,
      sent,
      handlers,
      client,
      data: {},
      setData: (k, v) => { /* record */ },
      param: () => null,
      busy: () => false,
      query: (hook) => (hook === 'realtimeClient' ? client : hook === 'groupHallOwner' ? { owned: true, group: { id: 12, name: 'Zz Club' } } : hook === 'myGroupList' ? [] : null),
    };
  }

  it('syncs the shrine on enter and on socket-ready tick when reloading or visiting directly in GHALLROOM', () => {
    const engine = mpEngine(ROOM_692);
    shrineFeature.onStreetEnter({ tsid: ROOM_692 }, engine);
    assert.deepEqual(engine.sent, [{ t: 'hall_shrine_sync', job: '692' }], 'syncs on enter in GHALLROOM');

    engine.handlers['msg:hall_shrine']({ job: '692', shrine: { giant: 'cosma', favor: 5200, vote: null, nextVote: 0, blessed: false, given: 0 } });
    assert.equal(shrineFeature.hallShrinePerk('bonus', '692'), true, '5K bonus perk is active right after sync');

    // Socket comes up on tick after reload (socket offline during onStreetEnter, then comes online).
    shrineFeature._reset();
    const reloadEng = mpEngine(ROOM_692);
    reloadEng.client.state = 'connecting';
    shrineFeature.onStreetEnter({ tsid: ROOM_692 }, reloadEng);
    assert.equal(reloadEng.sent.length, 0, 'does not send while offline');
    reloadEng.client.state = 'online';
    shrineFeature.onTick(16, 100, reloadEng);
    assert.deepEqual(reloadEng.sent, [{ t: 'hall_shrine_sync', job: '692' }], 'syncs on tick once socket is online in GHALLROOM');
  });
});

describe('Group Hall Shrine 5K Machine Bonus: wall sign plaque and entry message', () => {
  function socialEngine({ tsid = ROOM_692, bonusOn = false } = {}) {
    const activity = [];
    const toasts = [];
    const client = { state: 'online', send: () => {}, on: () => {} };
    const eng = {
      mode: 'multiplayer',
      streetTsid: tsid,
      bonusOn,
      PIXI: fakePixi,
      entityLayer: new fakePixi.Container(),
      activity,
      toasts,
      pushActivity: (t) => activity.push(t),
      toast: (t) => toasts.push(t),
      setData() {},
      param: () => null,
      query: (hook, id, job) => {
        if (hook === 'realtimeClient') return client;
        if (hook === 'hallShrinePerk' && id === 'bonus' && String(job) === '692') return eng.bonusOn;
        return null;
      },
    };
    return eng;
  }

  it('has clean player-facing copy with no em-dashes or en-dashes', () => {
    for (const s of [HALL_TEXT.machineBonus, HALL_TEXT.machineBonusShrine, HALL_TEXT.machineSignShrine]) {
      assert.ok(typeof s === 'string' && s.length > 0);
      assert.doesNotMatch(s, /[\u2013\u2014]/, `no em-dash or en-dash in: ${s}`);
    }
  });

  it('positions the plaque over sign_community_machine_room bottom plank, clear of divider and rivets', () => {
    const spot = machineSignPlaqueSpot(TEMPLATE_STREET);
    // sign_community_machine_room: world (-24, -305), bounds (-700, -700) -> bottom-centre (676, 395), 417x118
    assert.equal(spot.x, 676);
    assert.ok(spot.w > 300 && spot.w < 380, `width ${spot.w} covers text while clearing rivets`);
    assert.ok(spot.h >= 22 && spot.h <= 34, `height ${spot.h} fits bottom plank`);
    const top = spot.y - spot.h / 2;
    const bottom = spot.y + spot.h / 2;
    // Divider is at y = 395 - 46 = 349; bottom text is y = 357..369; sign bottom is y = 395.
    assert.ok(top >= 349, `plaque top (${top}) stays below horizontal rule (349)`);
    assert.ok(bottom <= 385, `plaque bottom (${bottom}) stays above plank bottom edge`);
    assert.ok(top <= 357 && bottom >= 369, 'plaque covers the +5% BONUS line completely');
  });

  it('draws the plaque and announces the shrine bonus on enter, or once when the perk syncs in on tick', () => {
    const street = { ...TEMPLATE_STREET, tsid: ROOM_692 };

    // Case 1: Enter before shrine sync finishes (bonusOn=false), then shrine syncs (bonusOn=true).
    const eng = socialEngine({ bonusOn: false });
    socialFeature.onStreetEnter(street, eng);
    assert.deepEqual(eng.activity, [HALL_TEXT.machineBonus]);
    assert.equal(eng.entityLayer.children.find((c) => c.label === 'hall-machine-shrine-plaque'), undefined, 'no plaque without 5K bonus');

    // Shrine sync arrives on tick: announces shrine bonus ONCE and draws the plaque.
    eng.bonusOn = true;
    socialFeature.onTick(16, 100, eng);
    socialFeature.onTick(16, 200, eng);
    assert.deepEqual(eng.activity, [HALL_TEXT.machineBonus, HALL_TEXT.machineBonusShrine], 're-announces once when shrine bonus turns on');
    const plaques = eng.entityLayer.children.filter((c) => c.label === 'hall-machine-shrine-plaque');
    assert.equal(plaques.length, 1, 'draws exactly one plaque over the wall sign');
    assert.equal(plaques[0].zIndex, 2);

    // Leaving clears the plaque.
    socialFeature.onStreetClear();
    assert.equal(eng.entityLayer.children.filter((c) => c.label === 'hall-machine-shrine-plaque').length, 0);

    // Case 2: Enter when shrine bonus is already synced -> announces shrine bonus directly, no duplicate.
    resetHallSocial();
    const eng2 = socialEngine({ bonusOn: true });
    socialFeature.onStreetEnter(street, eng2);
    socialFeature.onTick(16, 100, eng2);
    assert.deepEqual(eng2.activity, [HALL_TEXT.machineBonusShrine], 'announces shrine bonus once on enter');
    assert.equal(eng2.entityLayer.children.filter((c) => c.label === 'hall-machine-shrine-plaque').length, 1);
  });
});

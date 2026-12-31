/**
 * We're Off to See the Lizard (public/js/quest-rooms/back-alley.js): source
 * constants and dialogue from quests/fuelmaking_refuel_robot.js,
 * items/npc_bureaucrat.js and items/npc_maintenance_bot.js; the subway door
 * table against the imported streets; the bot on the real stations (js/subway.js)
 * and the world hooks on a stub context; the one Back Alley set it shares with
 * Legalize It.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

import * as kit from '../public/js/quest-rooms/kit.js?v=854b1155';
import {
  ALLEY,
  EXIT_PROMPT_MS,
  ALLEY_SPAWN_SOURCE,
  BOT_EXIT_PATH,
  BOT_HITBOX,
  BOT_SOURCE,
  BOT_SPEED,
  BOT_TEXT,
  COLLIDE,
  DANCE_FAMILIAR,
  DANCE_FAMILIAR_AT,
  DANCE_STEPS,
  FUEL_HINT,
  PROPOSITION,
  PUFF_DY,
  QUEST,
  REVIVE,
  SUBWAY_STREETS,
  alleyPlatforms,
  botVerbs,
  botSpot,
  botWaits,
  inBotBox,
  nearestStation,
  room,
  stationForDoor,
} from '../public/js/quest-rooms/back-alley.js?v=91afd959';
import * as alleySet from '../public/js/quest-rooms/back-alley-set.js?v=56328e46';
import { STATION_FLOOR, STATIONS, stationArrival, stationByTsid, surfaceStation } from '../public/js/subway.js?v=0e5cd8a5';
import { BACK_ALLEY } from '../public/js/quest-rooms/back-alley-room-art.js?v=e2640fa3';
import { QUEST_ROOMS } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(homedir(), 'Documents/glitch-audit/glitch-GameServerJS');
const BAND = 160;
const read = (rel) => readFileSync(join(GSJS, rel), 'utf8');
const hasGsjs = existsSync(join(GSJS, 'quests/fuelmaking_refuel_robot.js'));
// GSJS escapes ' and / inside its strings; compare on unescaped text.
const unescape = (s) => s.replace(/\\(['"/])/g, '$1');

describe("We're Off to See the Lizard (fuelmaking_refuel_robot) source", () => {
  it('maps to the room and keeps the source numbers', () => {
    assert.equal(QUEST_ROOMS[QUEST], 'back_alley');
    assert.equal(room.id, 'back_alley');
    assert.equal(EXIT_PROMPT_MS, 180_000);
    assert.deepEqual(ALLEY_SPAWN_SOURCE, { x: 715, y: -73 });
    assert.deepEqual(BOT_SOURCE, { x: 198, y: -140 });
    assert.deepEqual(BOT_HITBOX, { w: 200, h: 100 });
    assert.equal(BOT_SPEED, 300);
    assert.equal(PUFF_DY, 140);
    assert.deepEqual(DANCE_STEPS.map((s) => s.hit), ['hit1', 'hit2', 'hit1', 'hit2', 'hit1']);
    assert.equal(DANCE_FAMILIAR_AT, 3000);
    const quests = JSON.parse(readFileSync(join(root, 'public/assets/content/quests.json'), 'utf8'));
    const def = (quests.quests || quests)[QUEST];
    assert.deepEqual(def.requirements.map((r) => r.name), ['talk_to_bureaucrat', 'made_fuel_cell', 'refuel_bot']);
    assert.equal(def.rewards.xp, 1000);
    assert.equal(def.rewards.currants, 600);
    assert.equal(def.rewards.mood, 100);
    assert.deepEqual(def.rewards.favor['0'], { giant: 'alph', points: 100 });
    assert.deepEqual(def.offerTriggers, [{ type: 'skill', skill: 'fuelmaking_1' }]);
    if (!hasGsjs) return;
    const quest = read('quests/fuelmaking_refuel_robot.js');
    assert.match(quest, /instance_id: 'back_alley', x: 715, y: -73, exit_delay: 3\*60/);
    assert.match(quest, /pc\.back_alley_business = 'fuelmaking'/);
    assert.match(read('locations/inc_transit.js'), /createAndReturnItem\('npc_maintenance_bot', 1, 198, -140/);
    const bot = read('items/npc_maintenance_bot.js');
    assert.match(bot, /apiSetHitBox\(200, 100\)/);
    assert.match(bot, /apiMoveToXY\(46,-349, 300/);
    assert.match(bot, /apiMoveToXY\(-850,-349, 300/);
    assert.match(bot, /delta_y: 140/);
    assert.deepEqual(BOT_EXIT_PATH, [{ x: 46, y: -349 }, { x: -850, y: -349 }]);
    assert.match(read('items/fuelmaker.js'), /pc\.quests_set_flag\('made_fuel_cell'\)/);
  });

  it('quotes the source conversations word for word', { skip: !hasGsjs }, () => {
    const bureaucrat = unescape(read('items/npc_bureaucrat.js'));
    for (const beat of PROPOSITION) {
      assert.ok(bureaucrat.includes(beat.text), beat.text.slice(0, 40));
      assert.ok(bureaucrat.includes(`butt_txt="${beat.response}"`), beat.response);
    }
    const bot = unescape(read('items/npc_maintenance_bot.js'));
    for (const beat of [...COLLIDE, ...REVIVE]) {
      assert.ok(bot.includes(`"${beat.text}"`), beat.text.slice(0, 40));
      assert.ok(bot.includes(`txt: "${beat.response}"`), beat.response);
    }
    assert.ok(bot.includes(FUEL_HINT.replace(/"/g, '\\"')) || bot.includes(FUEL_HINT), 'fuel cell hint');
    assert.ok(bot.includes(DANCE_FAMILIAR[0].text) && bot.includes(DANCE_FAMILIAR[1].text));
    for (const text of Object.values(BOT_TEXT)) assert.ok(bot.includes(text), text);
  });

  it('ships its art', () => {
    assert.ok(existsSync(join(root, 'public', room.icon)));
    for (const f of ['bot_move.webp', 'bot_attract.webp']) assert.ok(existsSync(join(root, 'public/assets/sprites/quest-rooms/back_alley', f)), f);
    for (const f of ['bot_talk.webp']) assert.ok(existsSync(join(root, 'public/assets/sprites/quest-rooms/le_miserable', f)), f);
    // The place: Tiny Speck's own pieces where a player's whole-room picture has them, all shipped, nothing drawn by hand.
    const pieces = BACK_ALLEY.layers.flatMap((l) => l.decos);
    for (const n of new Set(pieces.map(([p]) => p))) assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${n}.webp`)), n);
    assert.ok(pieces.length >= 50);
    const set = readFileSync(join(root, 'public/js/quest-rooms/back-alley-set.js'), 'utf8');
    assert.doesNotMatch(set, /Graphics\(|kit\.deco\(|new PIXI\./);
  });
});

describe('Maintenance bot rules', () => {
  it('offers refuel and dance with the source conditions', () => {
    const fresh = botVerbs({ cells: 0 });
    assert.deepEqual(fresh.map((v) => v.id), ['refuel', 'dance']);
    assert.equal(fresh[0].enabled, false);
    assert.equal(fresh[0].reason, BOT_TEXT.needCell);
    assert.equal(fresh[1].enabled, true);
    const ready = botVerbs({ cells: 2, danced: true });
    assert.equal(ready[0].enabled, true);
    assert.equal(ready[1].enabled, false);
    assert.equal(ready[1].reason, BOT_TEXT.danced);
    const done = botVerbs({ cells: 2, revived: true });
    assert.deepEqual(done.map((v) => v.id), ['refuel']);
    assert.equal(done[0].reason, BOT_TEXT.revived);
  });

  it('uses the 200 x 100 hit box', () => {
    const bot = { x: 1000, y: 600 };
    assert.equal(inBotBox(bot, 1100, 600), true);
    assert.equal(inBotBox(bot, 1101, 600), false);
    assert.equal(inBotBox(bot, 1000, 499), false);
    assert.equal(inBotBox(bot, 920, 560), true);
  });
});

describe('Subway stations', () => {
  it('lists every imported street with a subway door, matching its data', () => {
    for (const row of SUBWAY_STREETS) {
      const street = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${row.street}.json`), 'utf8'));
      assert.equal(street.label, row.label);
      assert.equal(String(street.hubId), row.hubId);
      const door = (street.doors || []).find((d) => d.id === row.door);
      assert.ok(door, `${row.label} ${row.door}`);
      assert.deepEqual(stationForDoor(door)?.station, row.station);
    }
    assert.equal(new Set(SUBWAY_STREETS.map((r) => r.street)).size, SUBWAY_STREETS.length);
  });

  it('recognises station doors only', () => {
    assert.equal(stationForDoor({ connect: { label: 'Bureaucratic Hall', tsid: 'x' } }), null);
    assert.equal(stationForDoor(null), null);
    assert.equal(stationForDoor({ connect: { label: 'Kongu Hop Subway Station', tsid: 'LA59' } }).station, 'Kongu Hop Subway Station');
  });

  it('names the closest station by hub', () => {
    assert.equal(nearestStation('56').street, 'GLI3272LOTD1B1F');
    assert.equal(nearestStation('58').label, 'Gregarious Grange');
    assert.equal(nearestStation('999').label, 'Gregarious Grange');
  });

  it('puts every street in the table on a real station of the Ur subway', () => {
    for (const row of SUBWAY_STREETS) {
      const station = surfaceStation(row.street);
      assert.ok(station, row.label);
      assert.equal(stationByTsid(station.streetTsid), station);
    }
    assert.equal(STATIONS.length, SUBWAY_STREETS.length, 'all twelve stations');
  });

  it('keeps the bot waiting on any station from the meeting until it is refuelled', () => {
    assert.equal(botWaits({ active: true, talked: false, station: true }), false, 'not before the Bureaucrat has spoken');
    assert.equal(botWaits({ active: true, talked: true, station: true }), true);
    assert.equal(botWaits({ active: true, talked: true, station: false }), false, 'stations only');
    assert.equal(botWaits({ active: true, talked: true, refueled: true, station: true }), false);
    assert.equal(botWaits({ active: false, talked: true, station: true }), false);
  });
});

describe('Back Alley and station geometry', () => {
  it('stages the alley on one floor with the trigger between spawn and Bureaucrat', () => {
    const [floor] = alleyPlatforms(kit);
    assert.deepEqual([floor.x1, floor.x2, floor.y1, floor.y2], [0, ALLEY.W, ALLEY.FLOOR, ALLEY.FLOOR]);
    assert.deepEqual([ALLEY.W, ALLEY.H], BACK_ALLEY.size);
    assert.ok(ALLEY.spawnX > ALLEY.triggerX && ALLEY.triggerX > ALLEY.bureaucratX);
    assert.equal(ALLEY.spawnX, ALLEY.W / 2 + ALLEY_SPAWN_SOURCE.x, 'GSJS x 0 is the middle');
    assert.ok(Math.abs(ALLEY.H + ALLEY_SPAWN_SOURCE.y - ALLEY.FLOOR) <= 20, 'its y -73 is over the line the Snap has you on');
    assert.ok(Math.abs(ALLEY.triggerX - 693) <= 4, 'the Snap and the recording: he talks with you at 693');
  });

  it('has the picture\'s places: the hall\'s wall, the cabinet behind the Bureaucrat, the log, the fir, the wood before you', () => {
    const at = (n) => BACK_ALLEY.layers.flatMap((l) => l.decos.map((d) => ({ front: Boolean(l.front), n: d[0], x: d[1], y: d[2], w: d[3], h: d[4] }))).filter((d) => d.n === n);
    const [hall] = at('bureaucratic_hall_exterior_1');
    assert.ok(Math.abs(hall.x + hall.w / 2 - 686) < 2 && hall.y > ALLEY.H, 'the hall runs off to the left, its foot in the ground');
    const [cabinet] = at('cubicle_cabinet_stack');
    assert.ok(cabinet.x - 131 < ALLEY.bureaucratX && ALLEY.bureaucratX < cabinet.x, 'on its side behind him');
    const [log] = at('tree_dead_1');
    assert.ok(log.x - log.w / 2 < ALLEY.triggerX && log.x > ALLEY.triggerX, 'he starts to talk as you pass along the log');
    assert.equal(at('tree_stack_base_4').length, 1);
    assert.equal(at('light_shafts').length, 1);
    for (const n of ['tree_coniferous_fg_1', 'tree_coniferous_fg_2', 'heights_bush_3', 'heights_bush_4']) assert.ok(at(n).length && at(n).every((d) => d.front), `${n} stands before you`);
    assert.ok(alleySet.SHADY.y < ALLEY.FLOOR, 'he stands a little further back than you');
  });

  it('stands the bot at the source x 198 on the station floor, 778 px from the stairs arrival', () => {
    const spot = botSpot();
    const arrive = stationArrival(-580);
    assert.equal(spot.x - arrive.x, 778);
    assert.equal(spot.y, arrive.y, 'on the platform floor');
    assert.equal(STATION_FLOOR, -136);
    assert.ok(Math.abs(STATION_FLOOR - BOT_SOURCE.y) <= 10, 'the source y -140 is the floor');
  });

  it('is the one set Legalize It draws too', () => {
    assert.equal(alleySet.BACK_ALLEY_TSID, 'LIF177DTS6T1KFG');
    assert.equal(ALLEY, alleySet.ALLEY);
    assert.ok(alleySet.inEnteredBox(ALLEY.triggerX) && !alleySet.inEnteredBox(ALLEY.spawnX));
    assert.equal(alleySet.SHADY.x, ALLEY.bureaucratX);
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /import \{ ALLEY, SHADY, drawAlley, inEnteredBox \} from '\.\/js\/quest-rooms\/back-alley-set\.js\?v=[0-9a-f]{8}';/);
    assert.match(game, /const layer = drawAlley\(PIXI, engine\);/);
  });
});

describe('World hooks', () => {
  function world(progress = {}, opts = {}) {
    const log = { progress: [], turnIn: 0, started: [] };
    const wctx = {
      engine: { streetTsid: opts.street || 'GLI32G3NUTD100I', street: { label: 'Gregarious Grange', hubName: 'Groddle Meadow' }, questState: { active: { [QUEST]: { progress } } } },
      questActive: (q) => q === QUEST && opts.active !== false,
      questProgress: (q, name) => Number(progress[name]) || 0,
      progressQuest: (q, name) => { progress[name] = 1; log.progress.push(name); },
      turnInQuest: () => { log.turnIn += 1; },
      startInstance: (q) => { log.started.push(q); },
    };
    return { wctx, log };
  }
  const subwayDoor = { classId: 'street_door', door: { connect: { label: 'Gregarious Grange Subway Station', tsid: 'LCR177QO65T1EON' } } };

  it('leaves subway doors to the subway feature: the stations are the real ones', () => {
    assert.equal(room.world.verbOverride, undefined);
    assert.equal(room.world.runVerbOverride, undefined);
    const { wctx } = world({ talk_to_bureaucrat: 1 });
    assert.deepEqual(room.world.verbs(wctx, subwayDoor), []);
  });

  it('puts no bot on a street that is not a station, nor before the meeting', () => {
    const calls = [];
    const stub = (progress, tsid) => {
      const { wctx } = world(progress);
      wctx.register = (t) => { calls.push(t); return t; };
      wctx.setData = () => {};
      room.world.onStreetEnter(wctx, { tsid });
      return wctx;
    };
    const station = surfaceStation('GLI32G3NUTD100I').streetTsid;
    stub({ talk_to_bureaucrat: 1 }, 'GLI32G3NUTD100I');
    stub({}, station);
    stub({ talk_to_bureaucrat: 1, refuel_bot: 1 }, station);
    assert.equal(calls.length, 0);
  });

  it('counts a Fuelmaker run and turns in when the bot is already fixed', () => {
    const a = world({ talk_to_bureaucrat: 1 });
    room.world.onEvent(a.wctx, 'making_tool_output:metalmaker:plain_metal', 1);
    assert.deepEqual(a.log.progress, []);
    room.world.onEvent(a.wctx, 'making_tool_output:fuelmaker:fuel_cell', 1);
    assert.deepEqual(a.log.progress, ['made_fuel_cell']);
    assert.equal(a.log.turnIn, 0);
    const b = world({ talk_to_bureaucrat: 1, refuel_bot: 1 });
    room.world.onEvent(b.wctx, 'making_tool_output:fuelmaker:fuel_cell', 1);
    assert.equal(b.log.turnIn, 1);
  });

  it('starts in the alley, asking "Are you stuck?" after 3 * 60 (no clock), before the meeting', () => {
    const { wctx } = world({});
    wctx.param = () => '';
    room.world.onTick(wctx);
    assert.equal(room.firstStage(QUEST), 'alley');
    assert.equal(room.durationFor, undefined);
    assert.equal(room.durationMs, 0);
    assert.equal(room.exitPromptMs, EXIT_PROMPT_MS);
    assert.equal(room.expireText, undefined);
    // onExitLocation: leaving the alley unsolved is a fail (the runtime fails unsolved runs).
    assert.deepEqual(room.onLeave(), { leaveFlag: false });
  });
});

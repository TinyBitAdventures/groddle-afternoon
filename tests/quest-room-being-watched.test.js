/**
 * Being Watched (public/js/quest-rooms/being-watched.js): source constants
 * from quests/stale_but_necessary.js, the room as players' whole-street pictures have it,
 * built of Tiny Speck's own pieces (W267), and the Bureaucrat's words from those pictures.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

import * as kit from '../public/js/quest-rooms/kit.js?v=f59f3d22';
import {
  DRINK_TEXT,
  FLAGS,
  BUTTONS,
  FLOOR,
  H,
  STOPS,
  WAITING_FLOOR,
  floorAt,
  INTERROGATION_INTRO,
  INTERROGATION_OUTRO,
  INTERROGATION_QUESTION,
  MONITORS,
  EXIT_PROMPT_MS,
  POST,
  QUEST,
  SPAWN,
  TV,
  VEIL_TALK,
  VEIL_X,
  W,
  WATCH_RANGE,
  ZONES,
  canPeek,
  facing,
  napPlatforms,
  room,
  watching,
} from '../public/js/quest-rooms/being-watched.js?v=bb187e04';
import { CLIFF_PIECES, PIECE_SIZE } from '../public/js/quest-rooms/being-watched-art.js?v=94421bbb';
import { QUEST_ROOMS } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(homedir(), 'Documents/glitch-audit/glitch-GameServerJS');

describe('Being Watched (stale_but_necessary) source', () => {
  it('keeps the quest, the exit delay and flags', () => {
    assert.equal(QUEST_ROOMS[QUEST], room.id);
    assert.equal(room.id, 'being_watched');
    assert.equal(EXIT_PROMPT_MS, 300_000);
    assert.equal(room.durationMs, 0);
    assert.equal(room.exitPromptMs, EXIT_PROMPT_MS);
    assert.equal(room.expireText, undefined);
    assert.deepEqual(FLAGS, { peek: 'convo_end', leave: 'leave' });
    const quests = JSON.parse(readFileSync(join(root, 'public/assets/content/quests.json'), 'utf8'));
    const def = (quests.quests || quests)[QUEST];
    assert.deepEqual(def.requirements.map((r) => r.name).sort(), ['convo_end', 'leave']);
    assert.deepEqual(def.rewards, { xp: 750, energy: 100, mood: 100 });
    assert.equal(def.acceptLabel, 'Take nap');
    const file = join(GSJS, 'quests/stale_but_necessary.js');
    if (!existsSync(file)) return;
    const src = readFileSync(file, 'utf8');
    assert.match(src, /questInstanceLocation\(pc, location_id, marker\.x, marker\.y, 5\*60\)/);
    assert.match(src, /"prod_tsid"\s*:\s*"LIFHAO6QB4A34MO"/);
    assert.match(src, /this\.set_flag\(pc, 'leave'\);\s*if \(!this\.is_complete\)\{\s*pc\.failQuest/);
    assert.match(readFileSync(join(GSJS, 'items/cup_of_water.js'), 'utf8'), new RegExp(DRINK_TEXT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  });

  it('ships its icon and every CC0 deco it renders', () => {
    assert.ok(existsSync(join(root, 'public', room.icon)), room.icon);
    for (const deco of [
      'bureaucratic_hall_tv_1',
      'bureaucratic_hall_bg',
      'hanging_lightbulb',
      ...new Set(CLIFF_PIECES.map((r) => r[0])),
      'sign_waiting_area',
      'light_spot',
      'groddle_light_pool',
    ]) {
      assert.ok(existsSync(join(root, 'public/assets/decos/groddle', `${deco}.webp`)), deco);
    }
    const art = readFileSync(join(root, 'public/js/quest-rooms/being-watched.js'), 'utf8');
    for (const m of art.matchAll(/`\$\{LEGALIZE\}([^`]+)`/g)) {
      assert.ok(existsSync(join(root, 'public/assets/sprites/quests/legalize', m[1])), m[1]);
    }
  });
});

describe('Being Watched, as the pictures have it (W267)', () => {
  const src = readFileSync(join(root, 'public/js/quest-rooms/being-watched.js'), 'utf8');

  it('stands in the picture\'s own px: the hall, the cliff, the subway car, the waiting area', () => {
    assert.deepEqual([W, H], [6000, 1000]);
    assert.equal(ZONES.hall.x2, 2212);
    assert.equal(ZONES.subway.x2 - ZONES.subway.x1, 1200, 'subway_interior_1 at its own width');
    assert.ok(ZONES.cliff.x2 < ZONES.subway.x1 && ZONES.subway.x2 < ZONES.waiting.x1);
    assert.ok(ZONES.waiting.blackoutX > ZONES.waiting.bureaucratX, 'you pass him in the dark, as in frame 10');
    assert.equal(TV.sprite, 'bureaucratic_hall_tv_1_animated');
    assert.equal(MONITORS.length, 1, 'frame 1 has one TV');
  });

  it('is built of Tiny Speck pieces, none of it drawn by hand', () => {
    assert.ok(CLIFF_PIECES.length > 35);
    for (const [name, x, , w, h] of CLIFF_PIECES) {
      assert.ok(PIECE_SIZE[name], name);
      assert.ok(w > 0 && h > 0 && x > 0 && x < ZONES.cliff.x2, name);
    }
    const rocks = CLIFF_PIECES.filter((r) => r[0] === 'cliff_cover_2');
    assert.equal(rocks.length, 5);
    for (const r of rocks) assert.deepEqual(r.slice(3, 6), [421, 714, 170]);
    // Graphics only for black, masks and the click boxes.
    assert.doesNotMatch(src, /roundRect|quadraticCurveTo|\.lineTo\(/);
  });

  it('turns each TV screen toward the player and hangs it on its short post', () => {
    for (const m of MONITORS) {
      for (const dx of [-600, -150, -20, 20, 150, 600]) {
        const toPlayer = Math.sign(dx);
        assert.equal(Math.sign(facing(m, m.x + dx)), toPlayer);
        assert.equal(watching(m, m.x + dx), Math.abs(dx) <= WATCH_RANGE);
        assert.equal(watching(m, m.x + dx, -toPlayer), false);
      }
    }
    assert.match(src, /set\.tv\.scale\.x = set\.s \* set\.turn/);
    assert.match(src, /set\.post\.scale\.x = set\.s \* set\.turn/);
    const [, , w, h] = POST.clip;
    assert.ok(h <= 60 && w >= 24);
    assert.equal(POST.clip[1], 0);
  });

  it('runs one unbroken floor from end to end, with the table under the first button', () => {
    const plats = napPlatforms(kit);
    const floor = plats.filter((p) => p.id.startsWith('bw_floor'));
    assert.equal(floor[0].x1, 0);
    assert.equal(floor.at(-1).x2, W);
    for (let i = 1; i < floor.length; i += 1) assert.deepEqual([floor[i].x1, floor[i].y1], [floor[i - 1].x2, floor[i - 1].y2]);
    for (const x of [0, 2212, 2400, 2700, 3500, 4300, 5900]) {
      const p = floor.find((f) => x >= f.x1 && x <= f.x2);
      assert.ok(Math.abs(kit.surfaceAt(p, x) - floorAt(x)) < 1.5, `x ${x}`);
    }
    const ledge = plats.find((p) => p.id === 'bw_ledge');
    assert.ok(BUTTONS.hall.x > ledge.x1 && BUTTONS.hall.x < ledge.x2);
    assert.ok(ledge.y1 - BUTTONS.hall.y < 110 && FLOOR - ledge.y1 < 120);
  });

  it('holds you at the hall wall and the end of the car until their buttons are pressed', () => {
    const btn = { hall: {}, subway: {} };
    const ctx = { data: { sets: [], hallBtn: btn.hall, subwayBtn: btn.subway }, engine: { nudgeCamera() {} }, player: { x: 2500, y: FLOOR, vx: 3 }, sound() {} };
    room.tick(ctx, 16, 0);
    assert.equal(ctx.player.x, STOPS.hall);
    assert.equal(ctx.player.vx, 0);
    assert.equal(room.verbs(ctx, btn.hall)[0].enabled, true);
    assert.equal(room.runVerb(ctx, btn.hall, 'press'), true);
    assert.equal(room.verbs(ctx, btn.hall)[0].enabled, false);
    ctx.player.x = 4060;
    room.tick(ctx, 16, 0);
    assert.equal(ctx.player.x, STOPS.subway);
    assert.equal(room.runVerb(ctx, btn.subway, 'press'), true);
    ctx.player.x = 4300;
    room.tick(ctx, 16, 0);
    assert.equal(ctx.player.x, 4300);
  });
});

describe('Being Watched has no half lit places (Austin 2026-12-29)', () => {
  const at = (x, data = {}) => {
    const spr = () => ({ alpha: 1, visible: true });
    const scene = { hall: spr(), skyCliff: spr(), caption: spr(), subway: { lit: spr(), out: { alpha: 0 } }, subwayBtn: spr(), blackout: { alpha: 0 } };
    const ctx = { data: { sets: [], scene, cliff: true, ...data }, engine: { nudgeCamera() {} }, player: { x, y: FLOOR, vx: 0 }, sound() {} };
    for (let i = 0; i < 400; i += 1) room.tick(ctx, 16, i * 16);
    return { cliff: scene.skyCliff.alpha, car: scene.subway.lit.alpha * (1 - scene.subway.out.alpha) };
  };
  it('lights the place you stand in and no other, going back too', () => {
    assert.deepEqual(at(2400), { cliff: 1, car: 0 });
    assert.deepEqual(at(3300), { cliff: 0, car: 1 });
    assert.deepEqual(at(3300, { subwayOut: true }), { cliff: 0, car: 0 }, 'the whole car is out');
    assert.deepEqual(at(2400, { subwayOut: true }), { cliff: 1, car: 0 });
    assert.deepEqual(at(4300, { subwayOut: true }), { cliff: 0, car: 0 });
  });
});

describe('Being Watched verbatim Bureaucrat interrogation', () => {
  it('contains the exact Tiny Speck interrogation lines and Up!/Down? choice', () => {
    assert.equal(INTERROGATION_INTRO[0].text, 'We have brought you here.');
    assert.equal(INTERROGATION_INTRO[2].text, 'We have been watching you.');
    assert.equal(INTERROGATION_QUESTION.text, 'Butter side up or butter side down?');
    assert.deepEqual(INTERROGATION_QUESTION.choices.map((c) => c.label), ['Up!', 'Down?']);
    assert.equal(INTERROGATION_OUTRO[0].text, 'Hmm. I see.');
    assert.equal(INTERROGATION_OUTRO[0].response, 'Was that right?');
    assert.equal(VEIL_TALK.length, 7);
    assert.ok(VEIL_TALK.every((b) => !/—/.test(b.text)), 'no em dashes');
  });

  function stubCtx() {
    const log = { progress: [], solved: 0, left: 0, convos: [] };
    const target = { classId: 'quest_veil' };
    const ctx = {
      data: { veilTarget: target },
      engine: {},
      player: { x: VEIL_X + 200, y: WAITING_FLOOR },
      sound() {},
      wait: () => Promise.resolve(),
      converse: async (opts) => { log.convos.push(opts); return 'up'; },
      progress: (name) => log.progress.push(name),
      solve: () => { log.solved += 1; },
      activity() {},
      fx: () => false,
      leave: () => { log.left += 1; },
    };
    return { ctx, target, log };
  }

  it('interrogates in the Waiting Area: lights out, 3-part verbatim dialog, convo_end, wakes up', async () => {
    const { ctx, target, log } = stubCtx();
    const verbs = room.verbs(ctx, target);
    assert.equal(verbs[0].id, 'peek');
    assert.equal(verbs[0].enabled, true);
    assert.equal(room.runVerb(ctx, target, 'peek'), true);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(ctx.data.lightsOut, true);
    assert.equal(log.convos.length, 3);
    assert.equal(log.convos[1].choices.length, 2);
    assert.ok(log.convos.every((c) => c.size === 'bubble' && c.title === 'Bureaucrat'), 'talk bubbles over him');
    assert.deepEqual(log.progress, ['convo_end']);
    assert.equal(log.solved, 1);
    assert.equal(log.left, 1);
    assert.equal(ctx.data.peeked, true);
    assert.deepEqual(room.onLeave(ctx), {});
  });

  it('will not start interrogation from far away', () => {
    const { ctx, target } = stubCtx();
    ctx.player = { x: 400, y: FLOOR };
    const [verb] = room.verbs(ctx, target);
    assert.equal(verb.enabled, false);
    assert.equal(canPeek(400, FLOOR), false);
    assert.equal(canPeek(VEIL_X + 200, WAITING_FLOOR), true);
  });
});

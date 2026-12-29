/**
 * Being Watched (public/js/quest-rooms/being-watched.js): source constants
 * from quests/stale_but_necessary.js, authentic 3-panel room rebuilt from
 * Being Watched_Full.png & Being Watched_cleops.png (W263, overturning F768),
 * and verbatim Bureaucrat interrogation dialogue.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir } from 'node:os';

import * as kit from '../public/js/quest-rooms/kit.js?v=d94a8919';
import {
  DAIS,
  DRINK_TEXT,
  FLAGS,
  FLOOR,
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
} from '../public/js/quest-rooms/being-watched.js';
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
      'bureaucratic_hall_waitingroom_1',
      'hanging_lightbulb',
      'clouds_bg_middleplus_01a_newxp',
      'cloud_fluffy_2',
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

describe('Being Watched 3-panel room (W263, overturning F768)', () => {
  const src = readFileSync(join(root, 'public/js/quest-rooms/being-watched.js'), 'utf8');

  it('lays out all 3 authentic zones in order (sky-cliff, subway car, waiting area)', () => {
    assert.ok(W >= 5000);
    assert.ok(ZONES.cliff.x2 < ZONES.subway.x1);
    assert.ok(ZONES.subway.x2 < ZONES.waiting.x1);
    assert.ok(ZONES.waiting.bureaucratX > ZONES.waiting.x1 && ZONES.waiting.bureaucratX < W);
    assert.equal(TV.sprite, 'bureaucratic_hall_tv_1_animated');
    assert.ok(MONITORS.length >= 3);
    assert.ok(MONITORS[0].x - SPAWN.x > 600 && MONITORS[0].x - SPAWN.x < 800);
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

  it('runs a single continuous floor across all three zones', () => {
    const plats = napPlatforms(kit);
    assert.deepEqual(plats.map((p) => p.id), ['bw_floor']);
    assert.deepEqual([plats[0].x1, plats[0].y1, plats[0].x2, plats[0].y2], [0, FLOOR, W, FLOOR]);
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
      player: { x: VEIL_X - 80, y: FLOOR },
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
    assert.equal(canPeek(VEIL_X - 80, FLOOR), true);
  });
});

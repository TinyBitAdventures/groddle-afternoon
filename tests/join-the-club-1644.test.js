/**
 * #1644 (The Devils Pancake, Root R81/R36): Join the Club (`join_club` & `join_club_reminisce`)
 * triple-jump bypass into the closed clubhouse, painting/signpost soft-lock without `solved_puzzle`,
 * and save recovery for players already stuck with `instance_exit_via_signpost` done.
 *
 * Run: node --test tests/join-the-club-1644.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as kit from '../public/js/quest-rooms/kit.js?v=8f2d4e25';
import * as club from '../public/js/quest-rooms/clubhouse.js?v=612683ed';
import {
  JUMP_SPEED,
  NORMAL_BUFF,
  REMAKE_ROOM_PHYSICS,
  avatarGround,
  stepAvatar,
  steerBody,
} from '../public/js/avatar-step.js?v=91deacc2';
import { avatarHeadReach, barriersScreen } from '../public/js/street-model.js?v=4ded635c';

const { CLUBHOUSE, CLUB_H, CLUB_UNDERSIDE_Y, CLUB_W, DECKS, DOOR_LOCKED_LINE, FLOOR, FRAMES, PART_1, REMINISCE, SIGNPOST, room } = club;

function makeScene(open = false) {
  const platforms = club.clubPlatforms(kit);
  const barriers = club.clubBarriers(open);
  const street = {
    tsid: 'QI_clubhouse_clubhouse',
    bounds: { l: 0, r: CLUB_W, t: 0, b: CLUB_H },
    platforms,
    barriers,
  };
  return { street, platforms, barriers };
}

const CLUB_BUFF = { ...NORMAL_BUFF, speed: 1.3, jump: 1.3 * REMAKE_ROOM_PHYSICS.jump, gravity: REMAKE_ROOM_PHYSICS.gravity, airFriction: 0 };

function stepPhysics(body, scene, { dir = 0, buff = CLUB_BUFF, frames = 1 } = {}) {
  for (let i = 0; i < frames; i += 1) {
    steerBody(body, dir, buff, 1);
    const barriers = barriersScreen(scene.street);
    stepAvatar(body, {
      dt: 1,
      buff,
      platforms: scene.platforms,
      barriers,
      worldW: CLUB_W,
      worldH: CLUB_H,
      ground: (x, y, vy) => avatarGround(scene.platforms, x, y, vy, { street: scene.street, fallback: FLOOR }),
    });
  }
  return body;
}

/** Launch a supercharged triple jump and step through its full arc, tracking min y and max x. */
function runTripleJump(scene, startX, startY, { dir = 0, launchMult = 1.9, frames = 140 } = {}) {
  const buff = CLUB_BUFF;
  const body = { x: startX, y: startY, vx: 0, vy: JUMP_SPEED * buff.jump * launchMult, onGround: false, tripleJumping: true };
  let minY = startY;
  let maxX = startX;
  for (let i = 0; i < frames; i += 1) {
    stepPhysics(body, scene, { dir, buff, frames: 1 });
    minY = Math.min(minY, body.y);
    maxX = Math.max(maxX, body.x);
  }
  return { body, minY, maxX };
}

function makeRoomCtx(questId = PART_1) {
  const barriers = club.clubBarriers(false);
  const progress = [];
  const toasts = [];
  const stages = [];
  const leaves = [];
  let solvedCalls = 0;
  const buttons = [
    ...FRAMES.map((f, i) => ({
      id: f.id,
      index: i,
      x: CLUBHOUSE.frameXs[i],
      out: { visible: true },
      inn: { visible: false },
      upAt: 0,
      target: { clubButton: { id: f.id, index: i, x: CLUBHOUSE.frameXs[i] } },
    })),
    {
      id: 'enter',
      index: -1,
      x: CLUBHOUSE.enterX,
      out: { visible: true },
      inn: { visible: false },
      upAt: 0,
      target: { clubButton: { id: 'enter', index: -1, x: CLUBHOUSE.enterX } },
    },
  ];
  const picture = { classId: 'club_house_picture' };
  const signpost = { classId: 'clubhouse_signpost' };
  const ctx = {
    questId,
    stage: 'clubhouse',
    player: { x: CLUBHOUSE.enterX, y: DECKS.club.y, vx: 0, vy: 0 },
    engine: { street: { barriers } },
    data: {
      solved: false,
      phase: 'puzzle',
      choices: club.initialChoices(),
      buttons,
      frames: [],
      quoins: [],
      barriers,
      picture,
      signpost,
      prevX: CLUBHOUSE.enterX,
    },
    near(x, y, reach) {
      return Math.hypot(ctx.player.x - x, ctx.player.y - y) <= reach;
    },
    progress(name) { progress.push(name); },
    toast(msg) { toasts.push(msg); },
    sound() {},
    floatText() {},
    fx: () => false,
    wait: () => Promise.resolve(),
    solve() { solvedCalls += 1; },
    async gotoStage(stage) {
      stages.push(stage);
      ctx.stage = stage;
    },
    leave(opts) { leaves.push(opts); },
  };
  return { ctx, barriers, progress, toasts, stages, leaves, solvedCount: () => solvedCalls };
}

function makeWorldCtx(activeQuests, { busy = false } = {}) {
  const active = {};
  for (const [id, prog] of Object.entries(activeQuests)) active[id] = { progress: { ...prog } };
  const turnedIn = [];
  const progressed = [];
  let saves = 0;
  const data = {};
  const w = {
    engine: {
      busy: () => busy,
      setData: (k, v) => { data[k] = v; },
    },
    questActive: (id) => Boolean(active[id]),
    questProgress: (id, name) => Number(active[id]?.progress?.[name]) || 0,
    progressQuest: (id, name, amount = 1) => {
      if (!active[id]) return false;
      active[id].progress[name] = (Number(active[id].progress[name]) || 0) + amount;
      progressed.push([id, name]);
      return true;
    },
    turnInQuest: async (id, opts) => {
      turnedIn.push({ id, opts });
      delete active[id];
      return true;
    },
    save: () => { saves += 1; },
  };
  return { w, active, turnedIn, progressed, data, saves: () => saves };
}

describe('#1644: closed clubhouse cannot be bypassed from below or from the porch', () => {
  it('blocks triple-jumping up through deck_club and around its right end from FLOOR', () => {
    const scene = makeScene(false);
    const minAllowedFeetY = CLUB_UNDERSIDE_Y + avatarHeadReach(1).reach;
    for (const startX of [CLUBHOUSE.door.x1 + 10, CLUBHOUSE.fireplaceX, DECKS.club.x2 - 20, DECKS.club.x2 + 50]) {
      const { body, minY } = runTripleJump(scene, startX, FLOOR, { dir: 0 });
      assert.ok(minY >= minAllowedFeetY - 1, `startX=${startX} stayed under underside (${minY} >= ${minAllowedFeetY})`);
      assert.equal(body.y, FLOOR, `startX=${startX} landed back on FLOOR`);
    }
    // Steering left from past the right edge of deck_club still cannot reach the interior floor.
    const { body, minY } = runTripleJump(scene, DECKS.club.x2 + 60, FLOOR, { dir: -1 });
    assert.ok(minY >= minAllowedFeetY - 1, `curved right-edge jump blocked (${minY} >= ${minAllowedFeetY})`);
    assert.equal(body.y, FLOOR);
  });

  it('blocks mid-air arcs jumping up from FLOOR under the porch and steering right past the door', () => {
    const scene = makeScene(false);
    for (const startX of [3320, 3360, 3395]) {
      const { body, maxX } = runTripleJump(scene, startX, FLOOR, { dir: 1 });
      assert.ok(
        body.y > DECKS.club.y + 80 || maxX < CLUBHOUSE.door.x1,
        `startX=${startX} cannot land inside closed clubhouse (final y=${body.y}, maxX=${maxX})`,
      );
    }
  });

  it('blocks walking or jumping right from the outer porch before solving, while porch & ground stay unobstructed', () => {
    const scene = makeScene(false);
    // Walking on FLOOR beneath the clubhouse passes freely under club_door_wall.
    const walker = { x: 3250, y: FLOOR, vx: 0, vy: 0, onGround: true };
    stepPhysics(walker, scene, { dir: 1, frames: 90 });
    assert.ok(walker.x > CLUBHOUSE.fireplaceX, `ground floor walk passes freely (x=${walker.x})`);
    assert.equal(walker.y, FLOOR);

    // Outer porch (ladder l3 top through ENTER button) is walkable and unobstructed.
    const porch = { x: 2920, y: DECKS.club.y, vx: 0, vy: 0, onGround: true };
    stepPhysics(porch, scene, { dir: 1, frames: 120 });
    assert.ok(porch.x >= CLUBHOUSE.enterX, `reached ENTER button on porch (x=${porch.x})`);
    assert.ok(porch.x < CLUBHOUSE.door.x1, `stopped before shut door barrier (x=${porch.x})`);
    assert.equal(porch.y, DECKS.club.y);

    // Triple-jumping right from the porch cannot clear the closed door barrier.
    const { maxX } = runTripleJump(scene, CLUBHOUSE.enterX, DECKS.club.y, { dir: 1 });
    assert.ok(maxX < CLUBHOUSE.door.x1, `porch triple-jump stopped at door barrier (maxX=${maxX})`);
  });

  it('opens the door barrier once solved so the player can walk into the clubhouse', () => {
    const scene = makeScene(true);
    const body = { x: CLUBHOUSE.enterX, y: DECKS.club.y, vx: 0, vy: 0, onGround: true };
    stepPhysics(body, scene, { dir: 1, frames: 80 });
    assert.ok(body.x > CLUBHOUSE.fireplaceX, `walked past open door to fireplace (x=${body.x})`);
    assert.equal(body.y, DECKS.club.y);
  });
});

describe('#1644: Curious Painting and Pintura Prosa signpost require solved_puzzle', () => {
  it('refuses painting jump_in and signpost exit while unsolved', async () => {
    const { ctx, progress, toasts, stages, leaves, solvedCount } = makeRoomCtx(PART_1);
    ctx.player.x = CLUBHOUSE.fireplaceX;
    ctx.player.y = DECKS.club.y;

    const verbs = room.verbs(ctx, ctx.data.picture);
    assert.equal(verbs.length, 1);
    assert.equal(verbs[0].id, 'jump_in');
    assert.equal(verbs[0].enabled, false);
    assert.equal(verbs[0].reason, DOOR_LOCKED_LINE);

    room.runVerb(ctx, ctx.data.picture, 'jump_in');
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(stages, []);
    assert.equal(toasts.at(-1), DOOR_LOCKED_LINE);

    // Even if somehow placed at Pintura Prosa's Exit signpost without solving, exit refuses.
    ctx.stage = 'pintura';
    ctx.player.x = SIGNPOST.x;
    ctx.player.y = SIGNPOST.y;
    room.runVerb(ctx, ctx.data.signpost, 'exit');
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(progress, []);
    assert.equal(solvedCount(), 0);
    assert.deepEqual(leaves, []);
    assert.equal(toasts.at(-1), DOOR_LOCKED_LINE);
  });

  it('solves the 4 frames + ENTER, opens the door, allows painting jump_in and signpost exit for both quests', async () => {
    for (const questId of [PART_1, REMINISCE]) {
      const { ctx, barriers, progress, stages, leaves, solvedCount } = makeRoomCtx(questId);
      assert.equal(barriers[0].pc_perm, null, `${questId}: door barrier starts closed`);

      const need = club.pressesToSolve(ctx.data.choices);
      for (const [i, count] of need.entries()) {
        const btn = ctx.data.buttons[i];
        ctx.player.x = btn.x;
        for (let k = 0; k < count; k += 1) room.runVerb(ctx, btn.target, 'press');
      }
      const enter = ctx.data.buttons.find((b) => b.id === 'enter');
      ctx.player.x = enter.x;
      room.runVerb(ctx, enter.target, 'press');

      assert.equal(ctx.data.solved, true, `${questId}: puzzle solved`);
      assert.deepEqual(progress, ['solved_puzzle']);
      assert.equal(barriers[0].pc_perm, 0, `${questId}: door barrier opened`);

      // Now standing by the painting enables Jump in and moves to Pintura Prosa.
      ctx.player.x = CLUBHOUSE.fireplaceX;
      ctx.player.y = DECKS.club.y;
      const verbs = room.verbs(ctx, ctx.data.picture);
      assert.equal(verbs[0].enabled, true);
      room.runVerb(ctx, ctx.data.picture, 'jump_in');
      await new Promise((r) => setImmediate(r));
      assert.deepEqual(stages, ['pintura']);

      // At the Exit signpost in Pintura Prosa: sets instance_exit_via_signpost and leaves cleanly.
      ctx.player.x = SIGNPOST.x;
      ctx.player.y = SIGNPOST.y;
      room.runVerb(ctx, ctx.data.signpost, 'exit');
      await new Promise((r) => setImmediate(r));
      assert.deepEqual(progress, ['solved_puzzle', 'instance_exit_via_signpost']);
      assert.equal(solvedCount(), 1);
      assert.equal(leaves.length, 1);
      assert.equal(leaves[0].via, 'signpost');
    }
  });
});

describe('#1644: save recovery unsticks already-affected saves without opening exploits', () => {
  it('recovers join_club stuck at 2/3 (instance_exit_via_signpost + talk_to_butler done, solved_puzzle missing)', async () => {
    const { w, active, turnedIn, progressed, saves } = makeWorldCtx({
      [PART_1]: { solved_puzzle: 0, instance_exit_via_signpost: 1, talk_to_butler: 1 },
    });
    room.world.onTick(w);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(progressed, [[PART_1, 'solved_puzzle']]);
    assert.equal(saves(), 1);
    assert.equal(turnedIn.length, 1);
    assert.equal(turnedIn[0].id, PART_1);
    assert.equal(active[PART_1], undefined);
  });

  it('recovers join_club stuck at 1/3 (instance_exit_via_signpost done, solved_puzzle + talk_to_butler missing, no Butler)', async () => {
    const { w, active, turnedIn, progressed, saves } = makeWorldCtx({
      [PART_1]: { solved_puzzle: 0, instance_exit_via_signpost: 1, talk_to_butler: 0 },
    });
    room.world.onTick(w);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(progressed, [[PART_1, 'solved_puzzle'], [PART_1, 'talk_to_butler']]);
    assert.equal(saves(), 1);
    assert.equal(turnedIn.length, 1);
    assert.equal(turnedIn[0].id, PART_1);
    assert.equal(active[PART_1], undefined);
  });

  it('recovers join_club_reminisce stuck at 1/2 (instance_exit_via_signpost done, solved_puzzle missing)', async () => {
    const { w, active, turnedIn, progressed, saves } = makeWorldCtx({
      [REMINISCE]: { solved_puzzle: 0, instance_exit_via_signpost: 1 },
    });
    room.world.onTick(w);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(progressed, [[REMINISCE, 'solved_puzzle']]);
    assert.equal(saves(), 1);
    assert.equal(turnedIn.length, 1);
    assert.equal(turnedIn[0].id, REMINISCE);
    assert.equal(active[REMINISCE], undefined);
  });

  it('credits solved_puzzle on busy ticks and waits until free to turn in', async () => {
    const { w, active, turnedIn, progressed, saves } = makeWorldCtx(
      { [REMINISCE]: { solved_puzzle: 0, instance_exit_via_signpost: 1 } },
      { busy: true },
    );
    room.world.onTick(w);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(progressed, [[REMINISCE, 'solved_puzzle']]);
    assert.equal(saves(), 1);
    assert.equal(turnedIn.length, 0, 'waits while engine is busy');
    assert.equal(active[REMINISCE].progress.solved_puzzle, 1);

    w.engine.busy = () => false;
    room.world.onTick(w);
    await new Promise((r) => setImmediate(r));
    assert.equal(turnedIn.length, 1);
    assert.equal(turnedIn[0].id, REMINISCE);
  });

  it('never credits solved_puzzle when instance_exit_via_signpost is not already set', async () => {
    const { w, turnedIn, progressed, saves } = makeWorldCtx({
      [PART_1]: { solved_puzzle: 0, instance_exit_via_signpost: 0, talk_to_butler: 0 },
      [REMINISCE]: { solved_puzzle: 0, instance_exit_via_signpost: 0 },
    });
    assert.equal(club.recoverClubhouseSave(w), false);
    room.world.onTick(w);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(progressed, []);
    assert.equal(saves(), 0);
    assert.deepEqual(turnedIn, []);
  });
});

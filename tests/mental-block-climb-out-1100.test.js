/**
 * #1100: Mental Block station 3 solved the designer's way (3,3,3,0,1,1,2) leaves a 224 px pocket on the
 * shelf at x 4136-4360, between the 2-blue column and the pedestal tower. A missed step jump drops you in
 * it, and the only way out was Reset on a block, which wipes the station's 7 blocks. Austin 2026-12-08,
 * "Add Climb out": in a pocket you can't leave you are offered Climb out, back to the start of the
 * station with the blocks where they are; Reset stays the fresh start (ours: inventions mental-block-climb-out).
 * Every such pocket in Mental Block 1 and 2 (1 in MB1, 4 in MB2 for the designer's plans) gets it.
 * Run: node --test tests/mental-block-climb-out-1100.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CELL, CLIMB_OUT_TEXT, LEVELS, POCKET_OFFER_MS, SHELF_Y, canClimb, columnsAfter, levelGeometry, pocketAt, room, stationStart,
} from '../public/js/quest-rooms/mental-block.js?v=6947dab6';

/** Every pocket of the solved stations, scanning the shelf and the heights a block stacks to. */
function solvedPockets(stage) {
  const out = [];
  levelGeometry(stage).sections.forEach((s, i) => {
    const cols = columnsAfter(s, LEVELS[stage].sections[i].plan);
    for (let x = s.x0 - 6; x < s.cliff.x; x += 4) {
      for (let h = 0; h <= 5; h += 1) {
        const got = pocketAt(s, cols, x, SHELF_Y - h * CELL);
        if (got && !out.some((k) => k.i === i && k.x1 === got.x1)) out.push({ i, x: got.x1, x1: got.x1, x2: got.x2, cols, s });
      }
    }
  });
  return out;
}

describe('#1100 Mental Block: Climb out of a pocket the blocks leave', () => {
  it('finds every trapping pocket of the solved stations: 1 in Mental Block 1, 3 in Mental Block 2', () => {
    // check1208/1100/pockets.mjs also named a 4 px sliver between a column and the Mental Block 2 tower
    // (x 3166-3170): no avatar fits there, so it is no pocket (POCKET_MIN_W).
    assert.deepEqual(solvedPockets('mb1').map((k) => [k.i, k.x1, k.x2]), [[2, 4136, 4360]]);
    assert.deepEqual(solvedPockets('mb2').map((k) => [k.i, k.x1, k.x2]), [[1, 2986, 3094], [2, 4676, 4860], [2, 5226, 5304]]);
    for (const { s, x1, x2, cols } of [...solvedPockets('mb1'), ...solvedPockets('mb2')]) {
      const mid = Math.round((x1 + x2) / 2);
      // Each is a dead end: from it the ledge can't be reached (the canClimb model from there).
      assert.equal(canClimb({ ...s, x0: x1 + 6 }, cols), false, `station at ${s.x0}: x ${mid}`);
      assert.equal(pocketAt(s, cols, mid, SHELF_Y).y, SHELF_Y);
      // Still in it at the top of a jump.
      assert.ok(pocketAt(s, cols, mid, SHELF_Y - 100));
      // The start of the station is no pocket.
      assert.equal(pocketAt(s, cols, s.x0 + 20, SHELF_Y), null);
    }
  });

  it('no pocket with the blocks cleared, or on the bare shelf', () => {
    const s = levelGeometry('mb1').sections[2];
    assert.equal(pocketAt(s, s.positions.map(() => []), 4200, SHELF_Y), null);
  });

  it('in the room: offered after a moment in the pocket; Climb out puts you at the station start, blocks kept', async () => {
    const { fakeClock, fakeRoomCtx } = await import('./room-autoplay-harness.js');
    const clock = fakeClock().install();
    try {
      const ctx = fakeRoomCtx(room, { clock, stage: 'mb1', params: { mbstation: '3' } });
      const prompts = [];
      ctx.prompt = (opts) => new Promise((resolve) => prompts.push({ opts, resolve }));
      const built = room.build(ctx, 'mb1');
      ctx.place(built.spawn.x, built.spawn.y);
      room.enter(ctx);
      const s = ctx.data.geo.sections[2];
      const solved = columnsAfter(s, s.plan);
      ctx.data.state[2].cols = solved.map((c) => [...c]);
      ctx.data.state[2].next = s.plan.length;
      // The missed step jump: down in the pocket at x 4200.
      ctx.place(4200, SHELF_Y);
      await ctx.wait(POCKET_OFFER_MS / 2);
      assert.equal(prompts.length, 0, 'not straight away');
      assert.match(room.objective(ctx).text, /Climb out/);
      const verbs = room.verbs(ctx, { mbColumn: { section: 2, pos: 1, top: 0 } }).map((v) => v.label);
      assert.deepEqual(verbs, ['Climb out', 'Reset']);
      await ctx.wait(POCKET_OFFER_MS);
      assert.equal(prompts.length, 1);
      assert.equal(prompts[0].opts.text, CLIMB_OUT_TEXT);
      assert.deepEqual(prompts[0].opts.choices.map((c) => c.label), ['Climb out', 'Not now']);
      prompts[0].resolve('climb');
      await Promise.resolve();
      const at = stationStart(s);
      assert.equal(ctx.player.x, at.x);
      assert.ok(Math.abs(ctx.player.y - at.y) <= 2);
      assert.deepEqual(ctx.data.state[2].cols, solved, 'the blocks stay where they are');
      assert.equal(ctx.data.state[2].next, s.plan.length);
      assert.equal(ctx.data.state[2].resets, 0, 'not a Reset');
      // Out of the pocket: only Reset on a block, and no second offer.
      await ctx.wait(POCKET_OFFER_MS * 2);
      assert.equal(prompts.length, 1);
      assert.deepEqual(room.verbs(ctx, { mbColumn: { section: 2, pos: 1, top: 0 } }).map((v) => v.label), ['Reset']);
      // From the start the solved blocks still climb to the ledge.
      assert.equal(canClimb(s, ctx.data.state[2].cols), true);
    } finally {
      clock.restore();
    }
  });

  it('Not now keeps you there; the block verb still offers Climb out', async () => {
    const { fakeClock, fakeRoomCtx } = await import('./room-autoplay-harness.js');
    const clock = fakeClock().install();
    try {
      const ctx = fakeRoomCtx(room, { clock, stage: 'mb2', params: { mbstation: '2' } });
      const prompts = [];
      ctx.prompt = (opts) => new Promise((resolve) => prompts.push({ opts, resolve }));
      room.build(ctx, 'mb2');
      room.enter(ctx);
      const [pocket] = solvedPockets('mb2').filter((k) => k.i === 1);
      pocket.x = pocket.x1 + 10;
      ctx.data.state[1].cols = pocket.cols.map((c) => [...c]);
      ctx.place(pocket.x + 20, SHELF_Y);
      await ctx.wait(POCKET_OFFER_MS * 2);
      assert.equal(prompts.length, 1);
      prompts[0].resolve('no');
      await Promise.resolve();
      assert.equal(ctx.player.x, pocket.x + 20);
      assert.equal(room.runVerb(ctx, { mbColumn: { section: 1, pos: 0, top: 0 } }, 'climb_out'), true);
      assert.equal(ctx.player.x, stationStart(pocket.s).x);
      assert.deepEqual(ctx.data.state[1].cols, pocket.cols);
    } finally {
      clock.restore();
    }
  });
  it('QA &mbsolved=1 lays the start station\'s plan, not yet climbed', async () => {
    const { fakeClock, fakeRoomCtx } = await import('./room-autoplay-harness.js');
    const clock = fakeClock().install();
    try {
      const ctx = fakeRoomCtx(room, { clock, stage: 'mb1', params: { mbstation: '3', mbsolved: '1' } });
      room.build(ctx, 'mb1');
      room.enter(ctx);
      const s = ctx.data.geo.sections[2];
      assert.deepEqual(ctx.data.state[2].cols, columnsAfter(s, s.plan));
      assert.equal(ctx.data.state[2].cleared, false);
      assert.equal(ctx.data.view[2].blocks.flat().length, 7);
    } finally {
      clock.restore();
    }
  });
});

/**
 * Stuck press 13 (2026-12-19, live v0.115.0): Mental Block, x 4150 on mb_shelf2, holding Left, no way
 * out. Station 3 stood solved the designer's way (the picture: red, 2 blue, red on the slab, 3 blue on
 * the pedestal) and two of its quoins still hung over the columns. Once its ledge is reached the
 * station is cleared, and a player who goes back for those quoins and misses a step drops into the
 * #1100 pocket (x 4136-4360; since the level is measured from the players' pictures, 2026-12-29, the
 * station's pocket is the shelf between the pedestal and the cliff, x 5013-5106). Climb out skipped cleared stations (playerPocket), and the objective
 * said "Drop down and step into the teleporter.", so the only ways left were Reset on a block (not
 * offered in words) or "I'm stuck", which leaves the room before the teleporter.
 * A cleared station's pocket gets the same offer, the block verb and the pocket line.
 * Run: node --test tests/mental-block-cleared-pocket-stuck13.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CLIMB_OUT_TEXT, POCKET_OFFER_MS, columnsAfter, lineYAt, room, stationStart } from '../public/js/quest-rooms/mental-block.js?v=4ffc0b45';

describe('stuck 13: Mental Block, the pocket under a cleared station', () => {
  it('offers Climb out after the last station\'s ledge was reached', async () => {
    const { fakeClock, fakeRoomCtx } = await import('./room-autoplay-harness.js');
    const clock = fakeClock().install();
    try {
      const ctx = fakeRoomCtx(room, { clock, stage: 'mb1', params: { mbstation: '3' } });
      ctx.engine.buildStreetScene = () => new ctx.PIXI.Container();
      const prompts = [];
      ctx.prompt = (opts) => new Promise((resolve) => prompts.push({ opts, resolve }));
      const built = room.build(ctx, 'mb1');
      ctx.place(built.spawn.x, built.spawn.y);
      room.enter(ctx);
      const s = ctx.data.geo.sections[2];
      const solved = columnsAfter(s, s.plan);
      ctx.data.state[2].cols = solved.map((c) => [...c]);
      ctx.data.state[2].next = s.plan.length;
      // Up on the ledge: the station (the last) is cleared.
      ctx.place(s.cliff.x + 60, lineYAt(s.plateau, s.cliff.x + 60));
      await ctx.wait(100);
      assert.equal(ctx.data.state[2].cleared, true);
      assert.ok(ctx.data.state.every((st) => st.cleared));
      // Back for the quoins, a missed step into the station's pocket.
      ctx.place(5060, s.shelfY);
      await ctx.wait(POCKET_OFFER_MS / 2);
      assert.match(room.objective(ctx).text, /Climb out/);
      assert.deepEqual(room.verbs(ctx, { mbColumn: { section: 2, pos: 1, top: 0 } }).map((v) => v.label), ['Climb out', 'Reset']);
      await ctx.wait(POCKET_OFFER_MS);
      assert.equal(prompts.length, 1);
      assert.equal(prompts[0].opts.text, CLIMB_OUT_TEXT);
      prompts[0].resolve('climb');
      await Promise.resolve();
      assert.equal(ctx.player.x, stationStart(s).x);
      assert.deepEqual(ctx.data.state[2].cols, solved, 'the blocks stay where they are');
      assert.equal(ctx.data.state[2].cleared, true, 'still cleared');
      assert.equal(room.objective(ctx).text, 'Drop down and step into the teleporter.');
    } finally {
      clock.restore();
    }
  });
});

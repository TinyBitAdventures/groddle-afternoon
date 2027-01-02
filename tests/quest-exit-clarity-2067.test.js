/**
 * #2067: quest completion exit clarity & stuck-prompt fixes.
 *  1. quest-instances-feature.js: ctx.solve() calls cancelStuckPrompt() when solveQuestInstance(run) succeeds.
 *  2. top-of-tree.js: after crown turn-in, JUMP_OFF_LINE stays visible (no 10s timeout) with a "Go back now" button.
 *  3. le-miserable.js: after Part 2 turn-in + solve, objective() clearly says the quest is complete and a
 *     non-blocking prompt offers "Go back now" or staying for crawl-space quoins.
 *  4. firefly-whistle.js: maybePromptStuck stops firing once d.done or ctx.run.status === 'solved'.
 *
 * Run: node --test tests/quest-exit-clarity-2067.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import * as topOfTree from '../public/js/quest-rooms/top-of-tree.js?v=6392c69d';
import * as leMiserable from '../public/js/quest-rooms/le-miserable.js?v=1fe2fee4';
import * as fireflyWhistle from '../public/js/quest-rooms/firefly-whistle.js?v=39775fac';

const root = join(import.meta.dirname, '..');
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('#2067: quest completion exit clarity & stuck-prompt fixes', () => {
  it('quest-instances-feature.js: ctx.solve immediately cancels any open stuck prompt', () => {
    const src = readFileSync(join(root, 'public/js/features/quest-instances-feature.js'), 'utf8');
    assert.match(
      src,
      /solve:\s*\(\)\s*=>\s*\{\s*const ok = Boolean\(run && solveQuestInstance\(run\)\);\s*if \(ok\) \{\s*cancelStuckPrompt\(\);\s*pokeScreenQueue\(\);\s*\}\s*return ok;\s*\}/,
    );
  });

  it('top-of-tree.js: keeps JUMP_OFF_LINE visible with no timeout and a "Go back now" button', async () => {
    const prompts = [];
    const leaves = [];
    let solved = 0;
    let progressed = [];
    let resolvePrompt;
    const ctx = {
      player: { x: topOfTree.TRUNK_X, y: topOfTree.CROWN_Y, onGround: true },
      data: { highest: topOfTree.CROWN_Y, spinachActivated: true, nagged: 2, spinach: [], quoins: [] },
      fx: () => true,
      count: () => 0,
      hasProgress: () => false,
      dialogOpen: () => false,
      sound() {},
      progress: (flag) => progressed.push(flag),
      solve: () => { solved += 1; return true; },
      turnIn: () => Promise.resolve(true),
      prompt: (opts) => new Promise((resolve) => {
        prompts.push(opts);
        resolvePrompt = resolve;
      }),
      leave: (opts) => leaves.push(opts),
    };

    topOfTree.room.tick(ctx);
    await flush();

    assert.deepEqual(progressed, ['top_of_tree']);
    assert.equal(solved, 1);
    assert.equal(ctx.data.jumpOff, true);
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].text, topOfTree.JUMP_OFF_LINE);
    assert.equal(prompts[0].timeout, undefined, 'completion prompt must stay visible (no 10s timeout)');
    assert.equal(prompts[0].timeoutValue, undefined);
    const goBack = prompts[0].choices.find((c) => c.label === 'Go back now');
    assert.ok(goBack, 'offers an explicit Go back now choice');
    assert.equal(goBack.value, 'leave');

    resolvePrompt('leave');
    await flush();
    assert.equal(leaves.length, 1);
    assert.deepEqual(leaves[0], { transition: true });
    assert.equal(ctx.data.leaving, true);

    // Jumping onto the ground after clicking Go back now does not trigger a second leave.
    ctx.player.y = topOfTree.GROUND;
    topOfTree.room.tick(ctx);
    assert.equal(leaves.length, 1);
  });

  it('top-of-tree.js: dismissing JUMP_OFF_LINE with Ok still lets jumping off return home', async () => {
    const leaves = [];
    const ctx = {
      player: { x: topOfTree.TRUNK_X, y: topOfTree.CROWN_Y, onGround: true },
      data: { highest: topOfTree.CROWN_Y, spinachActivated: true, nagged: 2, spinach: [], quoins: [] },
      fx: () => false,
      count: () => 0,
      hasProgress: () => false,
      dialogOpen: () => false,
      sound() {},
      progress() {},
      solve: () => true,
      turnIn: () => Promise.resolve(true),
      prompt: () => Promise.resolve(''),
      leave: (opts) => leaves.push(opts),
    };

    topOfTree.room.tick(ctx);
    await flush();
    assert.equal(leaves.length, 0);

    ctx.player.y = topOfTree.GROUND;
    topOfTree.room.tick(ctx);
    assert.equal(leaves.length, 1);
  });

  it('le-miserable.js: updates objective() and shows a non-blocking completion prompt after Part 2 turn-in', async () => {
    const prompts = [];
    const leaves = [];
    let turnedIn = 0;
    let solved = 0;
    let resolvePrompt;
    const botTarget = { classId: 'npc_maintenance_bot' };
    const part2 = {
      active: () => !ctx.data.part2Done,
      complete: () => true,
      turnIn: async () => { turnedIn += 1; return true; },
    };
    const ctx = {
      questId: leMiserable.PART_1,
      data: {
        part1Done: true,
        part2Done: false,
        machineOn: true,
        small: false,
        grown: false,
        talking: false,
        botTarget,
        bot: { destroyed: true },
        botTalk: { frames: [] },
        botIdle: { frames: [] },
      },
      events: { flag: () => true },
      quest: () => part2,
      fx: () => true,
      solve: () => { solved += 1; return true; },
      prompt: (opts) => new Promise((resolve) => {
        prompts.push(opts);
        resolvePrompt = resolve;
      }),
      leave: (opts) => leaves.push(opts),
    };

    assert.equal(leMiserable.room.runVerb(ctx, botTarget, 'talk_to'), true);
    await flush();

    assert.equal(turnedIn, 1);
    assert.equal(solved, 1);
    assert.equal(ctx.data.part2Done, true);
    assert.equal(ctx.data.talking, false, 'prompt must be non-blocking');
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].timeout, undefined);
    assert.match(prompts[0].text, /Quest complete/i);
    assert.ok(prompts[0].choices.some((c) => c.label === 'Go back now' && c.value === 'leave'));
    assert.ok(prompts[0].choices.some((c) => c.value === 'stay'));

    // objective() clearly reflects completion in all three post-completion states.
    const objNormal = leMiserable.room.objective(ctx).text;
    assert.match(objNormal, /Quest complete/i);
    assert.match(objNormal, /Go back/i);
    ctx.data.small = true;
    const objSmall = leMiserable.room.objective(ctx).text;
    assert.match(objSmall, /Quest complete/i);
    assert.match(objSmall, /Go back/i);
    ctx.data.small = false;
    ctx.data.grown = true;
    const objGrown = leMiserable.room.objective(ctx).text;
    assert.match(objGrown, /Quest complete/i);
    assert.match(objGrown, /Go back/i);

    resolvePrompt('leave');
    await flush();
    assert.equal(leaves.length, 1);
    assert.deepEqual(leaves[0], { transition: true });
  });

  it('firefly-whistle.js: maybePromptStuck stops spamming once d.done or run.status === solved', async () => {
    const prompts = [];
    const makeCtx = (overrides = {}) => ({
      stage: 'main',
      run: { status: 'active' },
      player: null,
      data: {
        done: false,
        prompting: false,
        exiting: false,
        promptAt: 1000,
        codeBox: null,
        opts: {},
        ...overrides,
      },
      dialogOpen: () => false,
      cardOpen: () => false,
      fx: () => true,
      stuckPromptMs: (ms) => ms,
      prompt: (opts) => {
        prompts.push(opts);
        return Promise.resolve('no');
      },
      leave() {},
    });

    // While active and due, it prompts once (with tag: 'stuck' so cancelStuckPrompt can dismiss it).
    const activeCtx = makeCtx();
    fireflyWhistle.room.tick(activeCtx, 16, 2000);
    await flush();
    assert.equal(prompts.length, 1);
    assert.equal(prompts[0].text, fireflyWhistle.STUCK_TEXT);
    assert.equal(prompts[0].tag, 'stuck');

    // Once d.done is true, never prompts again even well past promptAt.
    const doneCtx = makeCtx({ done: true, promptAt: 1000 });
    fireflyWhistle.room.tick(doneCtx, 16, 999_999);
    await flush();
    assert.equal(prompts.length, 1, 'no stuck prompt after d.done');

    // Once ctx.run.status === 'solved', never prompts again even if d.done is still false.
    const solvedCtx = makeCtx({ done: false, promptAt: 1000 });
    solvedCtx.run.status = 'solved';
    fireflyWhistle.room.tick(solvedCtx, 16, 999_999);
    await flush();
    assert.equal(prompts.length, 1, 'no stuck prompt after run.status === solved');
  });
});

/**
 * Report #764 ("Request from original game: mid-air items"). In Glitch a stack's menu held the avatar
 * where it was, mid-air included (InteractionMenu.as 1500-1502 stops_avatar_on_focus true; TSMainView.as
 * blur 544-548 stopAvatar when the menu takes focus, focus 569-574 startAvatar when it gives it back: a
 * verb done or the menu shut). Drop put the stack in at the feet, pc.x, pc.y - 20 (takeable.js
 * takeable_drop 164-170), and only a class that obeys physics fell from there: about 415 classes with
 * itemDef obey_physics false (cubimals, furniture, machines, letter blocks) stayed, mid-air included.
 * Ours held the avatar only under a world menu (menuTarget), let it fall under the pack's menu, dropped
 * everything onto the line below, and settled every saved stack onto the floor on load (R57, #728).
 *
 * Austin's ruling: Glitch's way, on streets and in houses; the floating set comes from GSJS
 * (tools/build-item-floats.mjs --check), saved floating stacks are exempt from settle-on-load, and no
 * drop floats anywhere the avatar could not stand (the feet; the server's drops.go dropFloatAt).
 *
 * Run: node --test tests/midair-drop-764.test.js
 * (GRODDLE_TEST_PURE=1 skips the browser check.)
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FLOATING_CLASSES, floatsWhereDropped } from '../public/js/item-floats-data.js?v=9e0726de';
import { restingStackYAt } from '../public/js/walk-surface.js?v=ba5ef893';
import { settleStacksOntoFloor } from '../public/js/features/homes-feature.js?v=226f117a';
import { buildItemFloats } from '../tools/build-item-floats.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const game = read('public/game.js');

let playwright = null;
try { playwright = await import('playwright'); } catch { /* no browser */ }

describe('#764 the floating set comes from GSJS obey_physics', () => {
  it('is every class whose itemDef has obey_physics false, and the builder says it is current', () => {
    const built = buildItemFloats();
    assert.deepEqual([...FLOATING_CLASSES].sort(), built);
    assert.ok(built.length > 400 && built.length < 430, `about 415 classes (${built.length})`);
    const run = spawnSync(process.execPath, [join(root, 'tools/build-item-floats.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
  });

  it('cubimals, furniture, machines and letter blocks float; fruit, tools and bags fall', () => {
    for (const c of ['npc_cubimal_fox', 'npc_cubimal_piggy', 'furniture_chair', 'letter_block', 'woodworker', 'metalmaker']) assert.equal(floatsWhereDropped(c), true, c);
    for (const c of ['cherry', 'apple', 'pick', 'bag_generic', 'plank', '', null, undefined]) assert.equal(floatsWhereDropped(c), false, String(c));
  });

  it('the realtime server\'s trade table carries the same flag (drops.go dropFloatAt)', () => {
    const table = JSON.parse(read('public/assets/content/trade-items.json'));
    for (const [cls, row] of Object.entries(table.items)) assert.equal(Boolean(row.float), floatsWhereDropped(cls), cls);
    assert.equal(table.items.npc_cubimal_fox?.float, true);
  });
});

// A street: a floor at 600, a ledge at 400 from x 0 to 300.
const FLOOR = 600;
const lines = [
  { id: 'floor', x1: 0, y1: FLOOR, x2: 2000, y2: FLOOR },
  { id: 'ledge', x1: 0, y1: 400, x2: 300, y2: 400 },
];

describe('#764 a floating stack stays where it was put; the rest settle', () => {
  for (const place of ['', 'room', 'home-street']) {
    const where = place || 'a public street';
    it(`${where}: a cubimal 200 px over the floor stays there, a cherry falls to the floor`, () => {
      assert.equal(restingStackYAt(lines, 1000, FLOOR - 200, { place, floats: true }), FLOOR - 200);
      assert.equal(restingStackYAt(lines, 1000, FLOOR - 200, { place, floats: false }), FLOOR);
    });
    it(`${where}: a cubimal under the floor comes up onto it (nothing was ever dropped under a floor)`, () => {
      assert.equal(restingStackYAt(lines, 1000, FLOOR + 60, { place, floats: true }), FLOOR);
      // Between the ledge and the floor (under the ledge, over the floor) it stays.
      assert.equal(restingStackYAt(lines, 200, 500, { place, floats: true }), 500);
    });
  }

  it('settle-on-load (R57): a saved cubimal mid-air keeps its height, a cherry lands, a buried cubimal comes up', () => {
    const rows = [
      { id: 'a', classTsid: 'npc_cubimal_fox', count: 1, x: 1000, y: FLOOR - 200 },
      { id: 'b', classTsid: 'cherry', count: 1, x: 1100, y: FLOOR - 200 },
      { id: 'c', classTsid: 'furniture_chair', count: 1, x: 1200, y: FLOOR + 60 },
      { id: 'd', classTsid: 'letter_block', count: 1, x: 1300, y: FLOOR - 1 },
    ];
    const moved = settleStacksOntoFloor(rows, lines);
    assert.equal(rows[0].y, FLOOR - 200, 'the cubimal stays in the air');
    assert.equal(rows[1].y, FLOOR, 'the cherry falls');
    assert.equal(rows[2].y, FLOOR, 'the chair under the floor comes up');
    assert.equal(rows[3].y, FLOOR - 1, 'the letter block stays');
    assert.equal(moved, 2);
  });

  it('game.js draws every dropped stack (shared ones too) with its class\'s floats', () => {
    assert.match(game, /function restingStackY\(x, y, stack = null\) \{[\s\S]{0,300}floats: floatsWhereDropped\(stack\?\.classTsid\)/);
    assert.match(read('public/js/features/homes-feature.js'), /restingStackYAt\(lines, Number\(row\.x\), Number\(row\.y\), \{ place: 'room', floats: floatsWhereDropped\(row\.classTsid\) \}\)/);
  });
});

describe('#764 Drop in the air goes in at the feet, and the menu holds the avatar', () => {
  const body = (name) => {
    const at = game.indexOf(`function ${name}(`);
    assert.ok(at >= 0, name);
    return game.slice(at, game.indexOf('\n}\n', at));
  };

  it('in the air: x and y at the feet (pc.x, pc.y - 20); a floating class stays, the rest land', () => {
    const src = body('packDropPoint');
    assert.match(src, /if \(!player\.onGround\) \{/);
    assert.match(src, /const x = Math\.round\(edge\(player\.x\)\);/);
    assert.match(src, /const feet = Math\.round\(player\.y - 20\);/);
    assert.match(src, /if \(floatsWhereDropped\(classTsid\)\) return \{ x, y: feet \};/);
    assert.match(src, /landingY\(streetPlatforms, x, feet\)/);
  });

  it('Drop and a bag\'s Drop both take that point', () => {
    assert.match(body('dropPackItem'), /const \{ x, y \} = packDropPoint\(classTsid\);/);
    assert.match(body('dropPackBag'), /const \{ x, y \} = packDropPoint\(classTsid\);/);
  });

  it('physics holds under the pack\'s stack menu as under a world menu', () => {
    assert.match(body('physics'), /\} else if \(menuTarget \|\| currentAction \|\| isPackPopoverOpen\(\)\) \{/);
  });
});

const LOCK_WAIT_MS = 30 * 60_000;

describe('#764 in the game: a cubimal dropped mid-jump on Cebarkul stays in the air (Chrome, 384x748)', { skip: (!playwright && 'no playwright') || (process.env.GRODDLE_TEST_PURE === '1' && 'GRODDLE_TEST_PURE') }, () => {
  let server = null;
  let br = null;
  before(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    server = await startServer({ root: join(root, 'public') });
    try {
      br = await openBrowser({ label: '#764 test', waitMs: LOCK_WAIT_MS });
    } catch (e) { console.error(`no chromium: ${e.message}`); br = null; }
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await br?.close();
    await server?.stop();
  });

  it('the menu holds the jump; Drop leaves the cubimal at the feet and lets a plank fall; a reload keeps it there', { timeout: 120_000 }, async (t) => {
    if (!br) { t.skip('no chromium'); return; }
    const ctx = await br.browser.newContext({ viewport: { width: 384, height: 748 } });
    const tab = await ctx.newPage();
    tab.setDefaultTimeout(5000);
    const errors = [];
    tab.on('pageerror', (e) => errors.push(String(e.message || e)));
    // Cebarkul, where a 2012 photo shows cubimals hanging in the sky.
    const url = `http://127.0.0.1:${server.port ?? server.address().port}/play/?autostart=1&questoffer=off&hstip=0&streetdemo=GIF12PMQ5121D68`;
    const ready = () => tab.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden') && window.groddlePack?.grant && window.groddleQA?.snapshot, null, { timeout: 35_000 });
    // A put-down stack is a dropped_item named by its class's label (game.js spawnDroppedItemStack).
    const LABELS = { npc_cubimal_fox: /Fox Cubimal/, plank: /^Plank/ };
    const stacks = (cls) => tab.evaluate((re) => window.groddleQA.snapshot().interactables
      .filter((i) => i.classId === 'dropped_item' && new RegExp(re).test(i.label))
      .map((i) => ({ x: Math.round(i.x), y: Math.round(i.y) })), LABELS[cls].source);
    const grounded = () => tab.waitForFunction(() => window.groddleQA.snapshot().player.onGround, null, { timeout: 8000 });
    /** Jump, open the class's stack menu at once, wait, read, then Drop. */
    const jumpAndDrop = async (cls) => {
      await grounded();
      const floor = await tab.evaluate(() => window.groddleQA.snapshot().player.y);
      await tab.locator('canvas').first().focus().catch(() => {});
      await tab.keyboard.down('Space');
      await tab.waitForTimeout(180);
      await tab.keyboard.up('Space');
      const open = await tab.evaluate((c) => {
        const find = () => document.querySelector(`.pack-slot[data-tsid="${c}"]`);
        const p0 = window.groddleQA.snapshot().player;
        if (!find()) for (const b of document.querySelectorAll('.pack-slot[data-pack-bag]')) { b.click(); if (find()) break; b.click(); }
        find()?.click();
        return { ...p0, menu: Boolean(document.querySelector('#pack-popover [data-pack-drop]')) };
      }, cls);
      await tab.waitForTimeout(800);
      const held = await tab.evaluate(() => window.groddleQA.snapshot().player);
      await tab.click('#pack-popover [data-pack-drop]');
      // More than one: How many is a level of the same menu (InteractionMenuController.as 976-985), still held.
      const confirm = tab.locator('#pack-popover [data-pack-drop-confirm]');
      if (await confirm.count()) {
        assert.equal(await tab.evaluate(() => window.groddleQA.snapshot().player.onGround), false, 'still held under How many');
        await confirm.click();
      }
      await tab.waitForTimeout(600);
      return { floor, open, held, after: await tab.evaluate(() => window.groddleQA.snapshot().player), stacks: await stacks(cls) };
    };
    try {
      await tab.goto(url);
      await ready();
      await tab.evaluate(() => {
        for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === 'Got it' && b.offsetParent) b.click();
        window.groddlePack.grant('npc_cubimal_fox', 1);
        // A plank, not food: a street Piggy eats dropped food at once (npc_piggy.js onContainerItemAdded).
        window.groddlePack.grant('plank', 1);
      });
      const cub = await jumpAndDrop('npc_cubimal_fox');
      console.log('cubimal', JSON.stringify(cub));
      assert.equal(cub.open.onGround, false, 'the menu opened mid-jump');
      assert.ok(cub.open.menu, 'the stack menu opened');
      assert.equal(cub.held.onGround, false, 'the avatar is still in the air under the menu');
      assert.ok(Math.abs(cub.held.y - cub.open.y) < 4, `held at the height it opened at (${cub.open.y} -> ${cub.held.y})`);
      assert.equal(cub.stacks.length, 1, 'one cubimal on the street');
      const [c] = cub.stacks;
      assert.ok(Math.abs(c.x - cub.held.x) <= 2, `at the feet across (${c.x} vs ${cub.held.x})`);
      assert.ok(Math.abs(c.y - (cub.held.y - 20)) <= 2, `at the feet, 20 px up (${c.y} vs ${cub.held.y})`);
      assert.ok(c.y < cub.floor - 30, `in the air, over the floor at ${cub.floor} (${c.y})`);
      assert.ok(cub.after.y > cub.held.y || cub.after.onGround, 'the avatar goes on falling once the menu shuts');

      const plank = await jumpAndDrop('plank');
      console.log('plank', JSON.stringify(plank));
      assert.equal(plank.held.onGround, false);
      assert.equal(plank.stacks.length, 1, 'one plank on the street');
      assert.ok(Math.abs(plank.stacks[0].x - plank.held.x) <= 2, `dropped at the feet across (${plank.stacks[0].x} vs ${plank.held.x})`);
      assert.ok(Math.abs(plank.stacks[0].y - plank.floor) <= 10, `the plank falls to the floor at ${plank.floor} (${plank.stacks[0].y})`);

      await tab.reload();
      await ready();
      await tab.waitForTimeout(500);
      const again = await stacks('npc_cubimal_fox');
      assert.deepEqual(again, cub.stacks, 'a reload leaves the cubimal where it was dropped');
      assert.deepEqual(errors, []);
    } finally {
      await ctx.close();
    }
  });
});

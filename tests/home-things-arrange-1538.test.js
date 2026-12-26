// #1538: Icons and Garden Gnomes arrange with Nudgery II and III (js/home-things-arrange.js).
import test, { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { THINGS_TEXT, dropThingsBy, fitThingsDelta, lineUpThings, slideThings, spaceThingsEvenly, thingGuideBox, thingsInBox } from '../public/js/home-things-arrange.js?v=6dad57ab';
import { STEWARD_TOOLS_TEXT } from '../public/js/home-steward.js?v=9338ed03';

// A room: the floor at y 600 from x 100 to 1100; a shelf at y 400 from x 300 to 500 (piece 7).
const FLOOR = { y: 600, l: 100, r: 1100 };
const SHELF = { y: 400, l: 300, r: 500, on: 7 };
function restAt(x, y) {
  if (y <= SHELF.y && x >= SHELF.l && x <= SHELF.r) return { x, y: SHELF.y, on: SHELF.on };
  return { x: Math.max(FLOOR.l, Math.min(FLOOR.r, x)), y: FLOOR.y, on: null };
}
const icon = (key, x, y = FLOOR.y, on = null) => ({ key, x, y, on, w: 60 });

test('a nudge slides a thing along its own line, and stops at its edge', () => {
  const r = slideThings([icon('a', 200)], 10, restAt);
  assert.deepEqual(r, { ok: true, moves: [{ key: 'a', x: 210, y: 600, on: null, dx: 10 }] });
  const off = slideThings([icon('s', 495, 400, 7)], 10, restAt);
  assert.equal(off.ok, false);
  assert.equal(off.msg, THINGS_TEXT.edge);
  const wall = slideThings([icon('w', 1095)], 10, restAt);
  assert.equal(wall.ok, false, 'the wall stops it');
});

test('a group slides all together or not at all, and fits as far as it can', () => {
  const group = [icon('a', 200), icon('b', 1080)];
  const all = slideThings(group, 30, restAt);
  assert.equal(all.ok, false);
  assert.equal(all.msg, STEWARD_TOOLS_TEXT.blocked);
  const fit = fitThingsDelta(group, 30, restAt);
  assert.equal(fit.ok, true);
  assert.equal(fit.dx, 20);
  assert.deepEqual(fit.moves.map((m) => m.x), [220, 1100]);
  assert.equal(fitThingsDelta([icon('z', 1100)], 5, restAt).ok, false);
});

test('a dragged group rests where it is let go, keeping its gaps', () => {
  const r = dropThingsBy([icon('a', 350), icon('b', 420)], 20, -210, restAt);
  assert.equal(r.ok, true);
  assert.deepEqual(r.moves.map((m) => [m.x, m.y, m.on]), [[370, 400, 7], [440, 400, 7]]);
});

test('Space evenly keeps the outer two and spreads the rest', () => {
  const r = spaceThingsEvenly([icon('c', 700), icon('a', 200), icon('b', 260), icon('d', 1000)], restAt);
  assert.equal(r.ok, true);
  assert.deepEqual(Object.fromEntries(r.moves.map((m) => [m.key, m.x])), { b: 467, c: 733 });
  const again = spaceThingsEvenly([icon('a', 200), icon('b', 467), icon('c', 733), icon('d', 1000)], restAt);
  assert.equal(again.reason, 'same');
  assert.equal(spaceThingsEvenly([icon('a', 200), icon('b', 300)], restAt).reason, 'few');
  // One that would slide off its shelf stops them all.
  const shelf = spaceThingsEvenly([icon('a', 100), icon('s', 480, 400, 7), icon('d', 1100)], restAt);
  assert.equal(shelf.ok, false);
});

test('Line up brings things onto the first one’s line where it runs under them', () => {
  const r = lineUpThings([icon('s', 350, 400, 7), icon('a', 420), icon('b', 480)], 's', restAt);
  assert.equal(r.ok, true);
  assert.deepEqual(r.moves.map((m) => [m.key, m.y, m.on]), [['a', 400, 7], ['b', 400, 7]]);
  const short = lineUpThings([icon('s', 350, 400, 7), icon('far', 900)], 's', restAt);
  assert.equal(short.ok, false);
  assert.equal(short.msg, THINGS_TEXT.lineNone);
  assert.equal(lineUpThings([icon('a', 200), icon('b', 900)], 'a', restAt).reason, 'same');
});

test('boxes for the guides and the box pick', () => {
  assert.deepEqual(thingGuideBox({ x: 130, y: 490, w: 60, h: 110 }, 100, 0), { l: 30, c: 60, r: 90, t: 490, b: 600, m: 545 });
  const list = [{ key: 'a', box: { x: 170, y: 490, w: 60, h: 110 } }, { key: 'b', box: { x: 600, y: 490, w: 60, h: 110 } }];
  assert.deepEqual(thingsInBox(list, { x: 150, y: 580 }, { x: 400, y: 450 }), ['a']);
  assert.deepEqual(thingsInBox(list, { x: 700, y: 620 }, { x: 100, y: 300 }), ['a', 'b']);
});

// In the real game: a room of Icons (the QA &iconroom=7) arranged in Decorate.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome: Icons in Decorate (#1538)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'home-things-arrange-1538 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  async function room(query) {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1400, height: 820 } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&hstip=0&homedemo=decorate&iconroom=5${query}`);
    await tab.waitForFunction(() => (window.groddleHomeArrange?.('state')?.things || []).length >= 5, null, { timeout: 60_000 });
    await tab.waitForTimeout(1200);
    const qa = (...a) => tab.evaluate((args) => window.groddleHomeArrange(...args), a);
    const xs = async () => (await qa('state')).things.map((t) => t.x);
    // A thing's middle on screen (its feet are its y).
    const at = (i) => tab.evaluate((i) => {
      const t = window.groddleHomeArrange('state').things[i];
      const f = window.groddleQA.cameraFrame();
      const r = document.querySelector('canvas').getBoundingClientRect();
      const k = r.width / f.viewW;
      return { x: r.left + (t.x - f.camX) * k, y: r.top + (t.y - 50 - f.camY) * k };
    }, i);
    return { ctx, tab, qa, xs, at, errors };
  }

  it('Nudgery III: Shift-click and a box pick Icons, they move, space out and undo together', { timeout: 120_000 }, async () => {
    const { ctx, tab, qa, xs, at, errors } = await room('&nudgery=3');
    const start = await xs();
    assert.equal(start.length, 5);
    // One selected: the arrows nudge it along (Shift a grid step); up is refused, it stands on the floor.
    const a = await at(0);
    await tab.mouse.click(a.x, a.y);
    assert.equal((await qa('state')).things[0].key, await tab.evaluate(() => document.querySelector('canvas').dataset.homeThingSelected));
    await tab.keyboard.press('ArrowRight');
    await tab.keyboard.press('ArrowRight');
    assert.equal((await xs())[0], start[0] + 2);
    await tab.keyboard.press('ArrowUp');
    assert.equal((await qa('state')).last, 'nudge:axis');
    // Shift-click a second.
    const b = await at(1);
    await tab.keyboard.down('Shift');
    await tab.mouse.click(b.x, b.y);
    await tab.keyboard.up('Shift');
    assert.equal((await qa('state')).pickedThings.length, 2);
    // A box from bare floor round all of them.
    await tab.keyboard.press('Escape');
    const last = await at(4);
    await tab.mouse.move(last.x + 140, last.y + 115);
    await tab.mouse.down();
    await tab.mouse.move(last.x - 200, last.y, { steps: 5 });
    await tab.mouse.move(a.x - 80, a.y - 90, { steps: 8 });
    await tab.mouse.up();
    assert.equal((await qa('state')).pickedThings.length, 5, 'the box picked all five Icons');
    // Dragging one moves them all, keeping their gaps.
    const before = await xs();
    const c = await at(2);
    await tab.mouse.move(c.x, c.y);
    await tab.mouse.down();
    await tab.mouse.move(c.x + 30, c.y, { steps: 4 });
    await tab.mouse.move(c.x + 60, c.y, { steps: 4 });
    await tab.mouse.up();
    const dragged = await xs();
    const d = dragged[0] - before[0];
    assert.ok(d > 10, `they moved (${d})`);
    assert.deepEqual(dragged.map((x, i) => x - before[i]), before.map(() => d), 'all by the same amount');
    // Space evenly: the outer two stay.
    const spaced = await qa('space');
    assert.equal(spaced.ok, true);
    const after = await xs();
    assert.equal(after[0], dragged[0]);
    assert.equal(after[4], dragged[4]);
    // Undo, undo: back to where the drag began, then to before it.
    await tab.keyboard.press('Control+z');
    assert.deepEqual(await xs(), dragged);
    await tab.keyboard.press('Control+z');
    assert.deepEqual(await xs(), before);
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it('without Nudgery II an Icon is selected but does not nudge, and Shift-click picks nothing', { timeout: 120_000 }, async () => {
    const { ctx, tab, qa, xs, at, errors } = await room('&nudgery=1');
    const start = await xs();
    const a = await at(0);
    await tab.mouse.click(a.x, a.y);
    await tab.keyboard.press('ArrowRight');
    assert.deepEqual(await xs(), start);
    const b = await at(1);
    await tab.keyboard.down('Shift');
    await tab.mouse.click(b.x, b.y);
    await tab.keyboard.up('Shift');
    assert.deepEqual((await qa('state')).pickedThings, []);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
});

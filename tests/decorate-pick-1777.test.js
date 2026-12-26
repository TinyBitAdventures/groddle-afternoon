/**
 * #1777 (Explainer dec-23-evening-calls A): in Decorate a press takes the piece whose picture is under the pointer, a second
 * click the one behind it; dropped items nudge along as Icons do, Icons flip; [ and ] reach everything set down.
 * #1780: a ladder's Exit sign can be hidden. #1726: a carried bag shows no fill line.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { nextBehind, solidFrontFirst } from '../public/js/pick.js?v=2ce6fadc';
import { createIconState, normalizeVisitIcons } from '../public/js/giant-icons.js?v=e15688ff';

const root = join(import.meta.dirname, '..');
const read = (f) => readFileSync(join(root, f), 'utf8');

describe('#1777 the pick', () => {
  // A 10 x 10 picture solid in its left half, at (x, 0), in a sorted layer.
  const layer = { sortableChildren: true, children: [], parent: null };
  const stage = { children: [layer], parent: null };
  layer.parent = stage;
  const piece = (id, x, zIndex) => {
    const art = {
      zIndex, parent: layer, visible: true, alpha: 1, anchor: { x: 0, y: 0 }, children: [],
      texture: { frame: { width: 10, height: 10 }, orig: { width: 10, height: 10 }, source: { resource: { width: 10 } } },
      toLocal: (p) => ({ x: p.x - x, y: p.y }),
    };
    layer.children.push(art);
    return { id, art };
  };
  const halfSolid = () => {
    const rgba = new Uint8ClampedArray(400);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 5; x++) rgba[(y * 10 + x) * 4 + 3] = 255;
    return { rgba, w: 10, h: 10 };
  };
  const back = piece('back', 6, 1);
  const front = piece('front', 0, 5);
  const mid = piece('mid', 0, 3);
  const at = (x) => solidFrontFirst([back, mid, front], { x, y: 5 }, (i) => i.art, halfSolid).map((i) => i.id);

  it('takes what is drawn there, front first, never an empty corner', () => {
    assert.deepEqual(at(2), ['front', 'mid']);
    assert.deepEqual(at(8), ['back'], "the front ones' boxes reach here, their pictures do not");
  });

  it('a click on the selected one goes to the one behind, round to the front', () => {
    const is = (id) => (h) => h === id;
    assert.equal(nextBehind(['a', 'b', 'c'], is('a')), 'b');
    assert.equal(nextBehind(['a', 'b', 'c'], is('c')), 'a');
    assert.equal(nextBehind(['a'], is('a')), null);
    assert.equal(nextBehind(['a', 'b'], is('z')), null);
  });
});

it('#1777 a flipped Icon is kept, and shown to visitors', () => {
  const row = { id: 'icon3', giant: 'alph', x: 10, y: 20, actions: 4, flip: true };
  assert.equal(createIconState({ placed: { 'home:house': [row] } }).placed['home:house'][0].flip, true);
  assert.equal('flip' in createIconState({ placed: { 'home:house': [{ ...row, flip: 1 }] } }).placed['home:house'][0], false);
  assert.equal(normalizeVisitIcons([{ ...row, place: 'house' }])[0].flip, true);
  assert.match(read('../groddle-afternoon-site/src/Neighbours.php'), /\(\$r->flip \?\? false\) === true \? \['flip' => true\]/);
});

it('#1726 a carried bag leaves its fill line behind, by mouse and by touch', () => {
  assert.match(read('public/style.css'), /\.pack-slot\.is-lifting \.pack-bag-opener,\n\.pack-slot\.pack-touch-ghost \.pack-bag-opener \{ visibility: hidden; \}/);
  assert.match(read('public/game.js'), /slot\.classList\.add\('is-lifting'\);\s+requestAnimationFrame\(\(\) => slot\.classList\.remove\('is-lifting'\)\);/);
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome (#1777, #1780)', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'decorate-pick-1777', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await h.chrome?.close();
    await h.server?.stop();
  });
  const open = async (query, ready) => {
    const ctx = await h.chrome.browser.newContext({ viewport: { width: 1400, height: 820 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${h.server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&hstip=0&homedemo=decorate${query}`);
    await page.waitForFunction(ready, null, { timeout: 60_000 });
    await page.waitForTimeout(1200);
    return { ctx, page, errors, qa: (...a) => page.evaluate((args) => window.groddleHomeArrange(...args), a) };
  };

  it('clicks through a pile, holds the one reached, nudges a dropped item and flips an Icon', { timeout: 120_000 }, async () => {
    const { ctx, page, errors, qa } = await open('&nudgery=2&iconroom=2', () => (window.groddleHomeArrange?.('state')?.things || []).length >= 2);
    const icon = (await qa('state')).things[0];
    const roomX = await page.evaluate(() => window.groddleHomeArrange('state').things[0].x) - 0;
    assert.ok(roomX);
    const x0 = await qa('roomx');
    assert.equal((await qa('drop', 'cherry', icon.x - x0, icon.y)).ok, true);
    await page.waitForTimeout(500);
    const cherry = (await qa('state')).stacks.find((s) => s.classTsid === 'cherry');
    assert.ok(cherry, 'dropped');
    const at = (x, y) => page.evaluate(([x, y]) => {
      const f = window.groddleQA.cameraFrame();
      const r = document.querySelector('canvas').getBoundingClientRect();
      const k = r.width / f.viewW;
      return { x: r.left + (x - f.camX) * k, y: r.top + (y - f.camY) * k };
    }, [x, y]);
    const p = await at(cherry.x, cherry.y - 10);
    const sel = async () => (await qa('state')).selected;
    await page.mouse.click(p.x, p.y);
    const first = await sel();
    assert.ok(['stack', 'thing'].includes(first.kind), JSON.stringify(first));
    // At once again (a double click) keeps it; a later click takes the one behind.
    await page.mouse.click(p.x, p.y);
    assert.deepEqual(await sel(), first);
    await page.waitForTimeout(450);
    await page.mouse.click(p.x, p.y);
    const second = await sel();
    assert.notDeepEqual(second, first);
    // The one reached is the one a drag holds.
    const spot = async (s) => { const st = await qa('state'); return s.kind === 'stack' ? st.stacks.find((r) => r.id === s.id)?.x : st.things.find((t) => t.key === s.id)?.x; };
    const was = [await spot(first), await spot(second)];
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + 40, p.y, { steps: 5 });
    await page.mouse.move(p.x + 90, p.y, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    assert.equal(await spot(first), was[0], 'the front one stayed');
    assert.ok(Math.abs(await spot(second) - was[1]) > 20, 'the one behind moved');
    // Nudge the dropped item: a pixel a press, one undo.
    await qa('selectstack', cherry.id);
    const x = await spot({ kind: 'stack', id: cherry.id });
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    assert.equal(await spot({ kind: 'stack', id: cherry.id }), x + 2);
    await page.waitForTimeout(600);
    assert.equal(await spot({ kind: 'stack', id: cherry.id }), x + 2, 'kept once saved');
    await page.keyboard.press('Control+z');
    assert.equal(await spot({ kind: 'stack', id: cherry.id }), x);
    // Flip an Icon, and undo it.
    await qa('selectthing', icon.key);
    await page.locator('[data-home-thing="flip"]:visible').first().click();
    const flipped = (await qa('state')).things.find((t) => t.key === icon.key);
    assert.deepEqual([flipped.flip, flipped.facing], [true, -1]);
    await page.keyboard.press('Control+z');
    const back = (await qa('state')).things.find((t) => t.key === icon.key);
    assert.deepEqual([back.flip, back.facing], [false, 1]);
    // ] walks to everything set down too.
    const seen = new Set();
    const n = (await qa('state')).pieces.length + 6;
    for (let i = 0; i < n; i += 1) { await page.keyboard.press(']'); seen.add((await sel()).kind); }
    assert.ok(seen.has('stack') && seen.has('thing') && seen.has('furniture'), [...seen].join());
    assert.deepEqual(errors, []);
    await ctx.close();
  });

  it("hides a ladder's Exit sign and brings it back", { timeout: 90_000 }, async () => {
    const { ctx, page, errors } = await open('&homeapt=bog4', () => Boolean(document.querySelector('[data-bog-list]')));
    // I581: the sign's switch is in the Built-in things list.
    await page.locator('[data-bog-list]:visible').first().click();
    const btn = page.locator('[data-bog-fixture="sign"]:visible').first();
    assert.deepEqual([(await btn.textContent()).trim(), await btn.getAttribute('aria-checked')], ['Exit sign', 'true']);
    await btn.click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('[data-bog-fixture="sign"]:visible').first().getAttribute('aria-checked'), 'false');
    if (process.env.SHOT_1780) await page.screenshot({ path: process.env.SHOT_1780 });
    assert.deepEqual(errors, []);
    await ctx.close();
  });
});

/**
 * #1588 (from #1546, v0.115.0): flowers set on a table drew behind an Icon on the same table, whichever
 * was set there last. A stack on a piece hangs in that piece's holder just above it (game.js
 * placeOnPiece), the whole holder sorting as one child of the entity layer at z 12 (back) or 90
 * (front), while a placed Icon stayed in the entity layer at z 22 and a Garden Gnome at 14. Glitch put
 * every item set on furniture in that piece's layer just above it (LocationRenderer.as 1477-1497,
 * MiddleGroundRenderer.addItemJustAboveOtherItem 303-305). Now homes-feature homeHangOnPiece hangs an
 * Icon or a gnome on a piece in the same slot as the stacks there, in the order each was set there.
 *
 * Browser part: 1660x891, Modern, solo, homedemo=decorate + icondemo + gnomedemo, a Coffee Table. Holds
 * the browser lock under 55 s. Run: node --test tests/icon-stack-order-1588.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import { gardenGnomeFeature } from '../public/js/features/garden-gnome-feature.js?v=c0122be6';
import { giantIconsFeature } from '../public/js/features/giant-icons-feature.js?v=a33ed2a5';

const root = join(import.meta.dirname, '..');

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

describe('#1588: when each thing was set on its piece is kept', () => {
  it('an Icon on a piece keeps its time through a save; one off every piece drops it', () => {
    giantIconsFeature._reset();
    giantIconsFeature.restore({
      placed: { 'home:house': [{ id: 'icon1', giant: 'mab', x: 700, y: 350, actions: 20, on: 4 }, { id: 'icon2', giant: 'mab', x: 900, y: 395, actions: 20 }] },
      setAt: { icon1: 1_700_000_000_000, icon2: 1_700_000_000_001, bad: 'x' },
    });
    const out = giantIconsFeature.save();
    assert.deepEqual(out.setAt, { icon1: 1_700_000_000_000 });
    assert.equal(out.placed['home:house'][0].on, 4);
    giantIconsFeature._reset();
  });

  it('a gnome on a piece too', () => {
    gardenGnomeFeature._reset();
    gardenGnomeFeature.restore({
      placed: [{ id: 'g1', place: 'house', x: 1, y: 2, on: 7 }, { id: 'g2', place: 'house', x: 1, y: 2 }],
      setAt: { g1: 1_700_000_000_000, g2: 1_700_000_000_001 },
    });
    assert.deepEqual(gardenGnomeFeature.save().setAt, { g1: 1_700_000_000_000 });
    gardenGnomeFeature._reset();
  });
});

describe('#1588 in Chrome (1660x891, solo)', { skip: !chromium && 'no playwright' }, () => {
  it('Icons, a gnome and a stack on one table draw in its holder, the one set there last in front', { timeout: 32 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const chrome = await openBrowser({ label: 'icon-stack-order-1588', waitMs: 30 * 60_000 });
    const out = {};
    let hard;
    try {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1660, height: 891 }, deviceScaleFactor: 1 });
      const run = (async () => {
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&homedemo=decorate&homesegments=12&icondemo=1&gnomedemo=1&awardautoclose=1&discovery=off&ui=modern`);
        await page.waitForFunction(() => globalThis.groddleHomePieces?.mode() === 'decorate', null, { timeout: 40_000 });
        await page.waitForTimeout(800);
        const P = (fn, ...a) => page.evaluate(([f, args]) => globalThis.groddleHomePieces[f](...args), [fn, a]);
        // Clear of the demo room's pieces (225-856).
        const tableId = await P('place', 'furniture_coffeetable', 1000);
        await page.waitForTimeout(800);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !globalThis.groddleHomePieces.mode(), null, { timeout: 5000 });
        await page.waitForTimeout(400);
        out.tableId = tableId;
        const floorY = Math.round((await page.evaluate(() => globalThis.groddleQA.snapshot())).player.y);
        const tablePoint = await P('point', tableId);
        const tableWorldX = await page.evaluate((px) => {
          const s = globalThis.groddleQA.snapshot();
          const cam = globalThis.groddleQA.cameraFrame();
          const left = document.querySelector('canvas').getBoundingClientRect().left;
          const sx = (s.player.page.x - left) / (s.player.x + cam.worldX);
          return (px - left) / sx - cam.worldX;
        }, tablePoint.x);
        // Place sets an Icon 70 px ahead of you.
        const placeIcon = async (cls, dx) => {
          await page.evaluate(([x, y]) => globalThis.groddleQA.placeAvatar(x, y), [tableWorldX - 70 + dx, floorY - 30]);
          await page.waitForTimeout(500);
          const bags = await page.locator('.pack-slot.pack-bag').count();
          for (let i = 0; i < bags && !(await page.locator(`.pack-slot[data-tsid="${cls}"]`).count()); i += 1) {
            await page.locator('.pack-slot.pack-bag').nth(i).click();
            await page.waitForTimeout(300);
          }
          await page.locator(`.pack-slot[data-tsid="${cls}"]`).first().click({ timeout: 5000 });
          await page.waitForTimeout(250);
          await page.locator('.vm-row', { hasText: 'Place' }).first().click({ timeout: 5000 });
          await page.waitForTimeout(600);
          await page.keyboard.press('Escape');
        };
        // The game's own homes-feature and home-decor modules (the keyed URLs index.js loads).
        await page.evaluate(async () => {
          const idx = await (await fetch('/js/features/index.js')).text();
          const homesUrl = idx.match(/homes-feature\.js\?v=[0-9a-f]+/)[0];
          const homesSrc = await (await fetch(`/js/features/${homesUrl}`)).text();
          globalThis.__t1588 = {
            homes: (await import(`/js/features/${homesUrl}`)).homesFeature,
            decor: await import(`/js/${homesSrc.match(/home-decor\.js\?v=[0-9a-f]+/)[0]}`),
          };
        });
        // What the table's slot holds, back to front as Pixi draws it, and whether it sorts over the table.
        const look = () => page.evaluate((id) => {
          const table = globalThis.__t1588.homes._state().scene.furnitureViews.get(id);
          const holder = table?.parent;
          if (!holder) return { found: false };
          const slot = holder.children.find((c) => c.label === 'home-stack-band' && c._onPiece === table.furnitureId);
          const sorted = (o) => o.children.map((c, i) => [c, i]).sort((a, b) => (a[0].zIndex || 0) - (b[0].zIndex || 0) || a[1] - b[1]).map(([c]) => c);
          // Rims and hover outlines left out: a stack, an Icon (game.js-free sprite, 90 px hit box) or a gnome (its holder).
          const kind = (c) => (c._outlineSource || c.label === 'hover-outline' ? null : c.label === 'world-item-stack' ? 'stack' : c._worldHitW === 90 ? 'icon' : c.children?.length ? 'gnome' : `other:${c.label || c.constructor?.name}`);
          const kinds = slot ? sorted(slot).map(kind).filter(Boolean) : [];
          const order = sorted(holder);
          return { found: true, holder: holder.label, slotOver: slot ? order.indexOf(slot) > order.indexOf(table) : false, kinds };
        }, tableId);
        await placeIcon('icon_mab', 0);
        out.things1 = await P('things');
        out.afterIcon1 = await look();
        // The flowers (any stack) on the table top, after the Icon.
        out.down = await page.evaluate((id) => {
          const { homes, decor } = globalThis.__t1588;
          const st = homes._state();
          const row = st.decor.placed.find((r) => r.id === id);
          const top = decor.stackSurfaceAt(st.decor, row.x + 20, row.y - 60);
          return globalThis.groddleHomePieces.setDown('essence_of_purple', row.x + 20, top.y);
        }, tableId);
        await page.waitForTimeout(900);
        out.afterStack = await look();
        // A second Icon, after the stack.
        await P('pack', 'icon_alph', 1);
        await page.waitForTimeout(300);
        await placeIcon('icon_alph', 40);
        out.afterIcon2 = await look();
        // A gnome last.
        await page.evaluate(([x, y]) => globalThis.groddleQA.placeAvatar(x, y), [tableWorldX + 20, floorY - 30]);
        await page.waitForTimeout(500);
        out.gnomePlaced = await page.evaluate(() => globalThis.groddleGnome?.place());
        await page.waitForTimeout(600);
        out.afterGnome = await look();
        // A redraw (a restyle) keeps them in order over the table.
        await P('style', tableId, '');
        await page.waitForTimeout(600);
        out.redrawn = await look();
        out.things = await P('things');
        out.errors = errors;
      })();
      await Promise.race([run, new Promise((_, no) => { hard = setTimeout(() => no(new Error('over 55 s')), 55_000); })]);
      await ctx.close().catch(() => {});
    } finally {
      clearTimeout(hard);
      await chrome.close();
      await server.stop?.();
    }
    const msg = JSON.stringify(out);
    console.log(msg);
    assert.ok(out.things.filter((t) => t.on === out.tableId).length >= 3, `two Icons and a gnome on the table: ${msg}`);
    assert.deepEqual(out.afterIcon1.kinds, ['icon'], `the Icon hangs over its table: ${msg}`);
    assert.equal(out.down?.on, out.tableId, `the stack is on the table: ${msg}`);
    assert.deepEqual(out.afterStack.kinds, ['icon', 'stack'], `the stack set after the Icon draws in front of it: ${msg}`);
    assert.deepEqual(out.afterIcon2.kinds, ['icon', 'stack', 'icon'], `an Icon set after the stack draws in front of it: ${msg}`);
    assert.deepEqual(out.afterGnome.kinds, ['icon', 'stack', 'icon', 'gnome'], `the gnome last: ${msg}`);
    assert.deepEqual(out.redrawn.kinds, out.afterGnome.kinds, `a redraw keeps the order: ${msg}`);
    assert.ok(out.redrawn.slotOver, `all of it over the table: ${msg}`);
    assert.deepEqual(out.errors, []);
  });
});

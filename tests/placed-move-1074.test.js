/**
 * #1074 (R74): a Giant Icon or a Garden Gnome set down in your house moves as a stack does. Glitch
 * kept both as pickupable stacks in the location (icon_*.js and npc_garden_gnome.js keys_in_location
 * p: pickup, Item.as 417), so HandOfDecorator.as dragged them in and out of Decoration Mode (551,
 * 1250-1323) onto the plat under the pointer, furniture tops included (956-967), and takeable_drop let
 * one down onto the first item plat under it. Since #867 a placed Icon is its own row
 * (js/giant-icons.js placed), so neither drag saw it, and Place skipped a table top over 44 px
 * (walk-surface.js landingY).
 *
 * Now one hook (features' homePlacedThings, homes-feature placedThings) lets Decoration Mode and a
 * press-and-drag move them onto the surfaces stacks use; the row keeps `on` (the piece it rests on)
 * and rides that piece; Place in a room asks homes-feature homeRestSpot; and where they stand is part
 * of the "home" print visitors are told about (js/home-live.js).
 *
 * Browser part: 1660x891, Modern, solo, homedemo=decorate + icondemo + gnomedemo, a Coffee Table (top
 * 45 px). Holds the browser lock under 55 s. Run: node --test tests/placed-move-1074.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homeLivePrints, changedHomeKinds } from '../public/js/home-live.js?v=ea5b9cc6';
import { createIconState, placeIcon, pickUpIcon } from '../public/js/giant-icons.js?v=bd87f6dd';
import { normalizeGnomeSlice } from '../public/js/garden-gnome.js?v=32b7c1a2';
import { settleStacks } from '../public/js/home-decor.js?v=1b110ef9';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

const homeSave = (icons, gnomes) => ({
  systems: { home: { owned: true }, features: { homes: {}, 'giant-icons': { placed: icons }, 'garden-gnome': { placed: gnomes } } },
  world: { streets: {} },
});

describe('#1074: placed things in a home', () => {
  it('a placed Icon and a gnome keep the piece they rest on through a save', () => {
    const s = createIconState({ placed: { 'home:house': [{ id: 'icon1', giant: 'mab', x: 700, y: 350, actions: 20, on: 4 }, { id: 'icon2', giant: 'mab', x: 900, y: 395, actions: 20, on: 'x' }] } });
    assert.equal(s.placed['home:house'][0].on, 4);
    assert.equal('on' in s.placed['home:house'][1], false, 'only a piece id');
    const g = normalizeGnomeSlice({ placed: [{ id: 'g1', place: 'house', x: 1, y: 2, on: 7 }, { id: 'g2', place: 'house', x: 1, y: 2 }] });
    assert.equal(g.placed[0].on, 7);
    assert.equal('on' in g.placed[1], false);
  });

  it('Place on a piece records it, and Pick up still gives the one Icon back (#867)', () => {
    const s = createIconState({ pack: { mab: [20] } });
    const inv = { icon_mab: 1 };
    const res = placeIcon(s, inv, 'mab', 'home:house', 700, 350, { on: 4 });
    assert.equal(res.ok, true);
    assert.equal(res.row.on, 4);
    assert.equal(inv.icon_mab, undefined);
    assert.equal(pickUpIcon(s, inv, 'home:house', res.row.id).ok, true);
    assert.equal(inv.icon_mab, 1);
    assert.deepEqual(s.placed, {});
  });

  it('an Icon or a gnome on a table stays on its top as the table changes, and falls when it goes (settleStacks)', () => {
    const decor = { placed: [{ id: 4, classTsid: 'furniture_coffeetable', x: 700, y: 620, z: 1, slot: 'floor' }], wallSegments: 7 };
    const icon = { id: 'icon1', giant: 'mab', x: 700, y: 575, on: 4 };
    settleStacks(decor, [icon], 0);
    const top = icon.y;
    assert.ok(top < 620 - 30, `on the table top (${top})`);
    // A move carries it by the piece's dx (homes-feature placeAtPointer, as stacks); settling keeps it on.
    decor.placed[0].x = 850;
    icon.x += 150;
    settleStacks(decor, [icon], 0);
    assert.equal(icon.on, 4);
    assert.deepEqual([icon.x, icon.y], [850, top]);
    decor.placed = [];
    settleStacks(decor, [icon], 0);
    assert.equal(icon.on ?? null, null);
    assert.ok(icon.y > top, 'fell to the floor');
  });

  it('moving an Icon or a gnome in the home changes the "home" print visitors read; an Icon\'s count does not', () => {
    const icons = (x, actions = 20) => ({ 'home:house': [{ id: 'icon1', giant: 'mab', x, y: 395, actions }], RH_STREET: [{ id: 'icon2', giant: 'mab', x: 5, y: 5, actions: 20 }] });
    const gnome = (x) => [{ id: 'g1', place: 'house', x, y: 395, facingLeft: true, phrases: [] }];
    const a = homeLivePrints(homeSave(icons(700), gnome(500)));
    assert.deepEqual(changedHomeKinds(a, homeLivePrints(homeSave(icons(760), gnome(500)))), ['home']);
    assert.deepEqual(changedHomeKinds(a, homeLivePrints(homeSave(icons(700), gnome(540)))), ['home']);
    assert.deepEqual(changedHomeKinds(a, homeLivePrints(homeSave(icons(700, 3), gnome(500)))), [], 'counts go by home_icon_tell');
  });

  it('wiring: both features answer homePlacedThings; Place asks homeRestSpot; a visit redraws on a move', () => {
    const icons = read('public/js/features/giant-icons-feature.js');
    const gnome = read('public/js/features/garden-gnome-feature.js');
    const homes = read('public/js/features/homes-feature.js');
    for (const src of [icons, gnome]) {
      assert.match(src, /homePlacedThings\(engine\) \{/);
      assert.match(src, /query\?\.\('homeRestSpot'/);
      assert.match(src, /drawnVisitPrint/);
    }
    assert.match(homes, /engine\.collect\('homePlacedThings', engine\)/);
    assert.match(homes, /homeRestSpot\(x, y\) \{/);
    // #867 kept: an Icon still never goes down by Drop or a pack drag in Decoration Mode.
    assert.match(icons, /packDropBlockReason\(classTsid\) \{\s+return giantForIcon\(classTsid\) \? PLACE_TEXT\.useInstead : null;/);
  });
});

describe('#1074 in Chrome (1660x891, solo)', { skip: !chromium && 'no playwright' }, () => {
  it('Place lands on a low table; a drag moves an Icon in play and Decoration Mode; a gnome too; both ride the table', { timeout: 32 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const chrome = await openBrowser({ label: 'placed-move-1074', waitMs: 30 * 60_000 });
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
        const things = () => P('things');
        const thing = async (prefix) => (await things()).find((t) => t.key.startsWith(prefix));
        const drag = async (from, to) => {
          await page.mouse.move(from.x, from.y);
          await page.mouse.down();
          await page.mouse.move(from.x + 12, from.y - 12, { steps: 3 });
          await page.mouse.move(to.x, to.y, { steps: 10 });
          await page.waitForTimeout(200);
          await page.mouse.up();
          await page.waitForTimeout(500);
        };
        // Clear of the demo room's pieces (225-856).
        const tableId = await P('place', 'furniture_coffeetable', 1000);
        await page.waitForTimeout(800);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !globalThis.groddleHomePieces.mode(), null, { timeout: 5000 });
        await page.waitForTimeout(400);
        const tableRow = (await P('list')).find((r) => r.id === tableId);
        out.floorY = Math.round((await page.evaluate(() => globalThis.groddleQA.snapshot())).player.y);
        // Stand 70 px short of the table's middle (Place sets the Icon 70 px ahead) and Place.
        const tablePoint = await P('point', tableId);
        const tableWorldX = await page.evaluate((px) => {
          const s = globalThis.groddleQA.snapshot();
          const cam = globalThis.groddleQA.cameraFrame();
          const left = document.querySelector('canvas').getBoundingClientRect().left;
          const sx = (s.player.page.x - left) / (s.player.x + cam.worldX);
          return (px - left) / sx - cam.worldX;
        }, tablePoint.x);
        out.tableWorldX = Math.round(tableWorldX);
        await page.evaluate(([x, y]) => globalThis.groddleQA.placeAvatar(x, y), [tableWorldX - 70, out.floorY - 30]);
        await page.waitForTimeout(700);
        {
          // Through the pack, as a player does.
          const bags = await page.locator('.pack-slot.pack-bag').count();
          for (let i = 0; i < bags && !(await page.locator('.pack-slot[data-tsid="icon_mab"]').count()); i += 1) {
            await page.locator('.pack-slot.pack-bag').nth(i).click();
            await page.waitForTimeout(300);
          }
          await page.locator('.pack-slot[data-tsid="icon_mab"]').first().click({ timeout: 5000 });
          await page.waitForTimeout(250);
          await page.locator('.vm-row', { hasText: 'Place' }).first().click({ timeout: 5000 });
        }
        await page.waitForTimeout(700);
        out.icon0 = await thing('giant-icons:');
        // The gnome, standing at the table's middle.
        await page.evaluate(([x, y]) => globalThis.groddleQA.placeAvatar(x, y), [tableWorldX + 20, out.floorY - 30]);
        await page.waitForTimeout(600);
        out.gnomePlaced = await page.evaluate(() => globalThis.groddleGnome?.place());
        await page.waitForTimeout(500);
        out.gnome0 = await thing('garden-gnome:');
        // A. Play mode: drag the Icon 200 px right, down to the floor (the gnome on the table is in front of it: its left end).
        await page.evaluate(([x, y]) => globalThis.groddleQA.placeAvatar(x, y), [tableWorldX - 300, out.floorY - 30]);
        await page.waitForTimeout(600);
        const i0 = await thing('giant-icons:');
        await drag({ x: i0.point.x - 25, y: i0.point.y }, await P('client', tableWorldX + 260, out.floorY - 10));
        await page.keyboard.press('Escape');
        out.icon1 = await thing('giant-icons:');
        // B. Decoration Mode (its camera starts on you): the Icon back onto the table, the gnome off it.
        await page.evaluate(([x, y]) => globalThis.groddleQA.placeAvatar(x, y), [tableWorldX + 100, out.floorY - 30]);
        await page.waitForTimeout(500);
        await page.evaluate(() => document.getElementById('homes-decorate-btn')?.click());
        await page.waitForFunction(() => globalThis.groddleHomePieces.mode() === 'decorate', null, { timeout: 5000 });
        await page.waitForTimeout(700);
        const i1 = await thing('giant-icons:');
        await drag(i1.point, await P('client', tableWorldX + 10, out.icon0.y - 30));
        out.icon2 = await thing('giant-icons:');
        const g1 = await thing('garden-gnome:');
        await drag(g1.point, await P('client', tableWorldX - 260, out.floorY - 10));
        out.gnome1 = await thing('garden-gnome:');
        // C. Move the table: the Icon on it rides along.
        const t2 = await P('point', tableId);
        await drag({ x: t2.x + 40, y: t2.y + 8 }, { x: t2.x + 190, y: t2.y + 8 });
        out.table2 = (await P('list')).find((r) => r.id === tableId);
        out.icon3 = await thing('giant-icons:');
        out.tableRow = tableRow;
        await page.screenshot({ path: join(root, 'shots', 'placed-move-1074.png') }).catch(() => {});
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
    assert.ok(out.icon0, `Icon placed: ${msg}`);
    assert.equal(out.icon0.on, out.tableRow.id, `Place beside a low table: on its top: ${msg}`);
    assert.ok(out.icon0.y < out.floorY - 30, msg);
    assert.ok(out.gnome0 && out.gnome0.on === out.tableRow.id, `gnome Place at a table: on its top: ${msg}`);
    assert.ok(out.icon1.x > out.icon0.x + 200 && out.icon1.on == null && out.icon1.y === out.floorY, `play-mode drag moved it to the floor: ${msg}`);
    assert.equal(out.icon2.on, out.tableRow.id, `Decoration Mode drag set it on the table: ${msg}`);
    assert.ok(out.gnome1.x < out.gnome0.x - 200 && out.gnome1.on == null, `Decoration Mode drag moved the gnome off: ${msg}`);
    assert.ok(out.table2.x > out.tableRow.x + 50, `the table moved: ${msg}`);
    assert.ok(out.icon3.on === out.tableRow.id && out.icon3.x - out.icon2.x === out.table2.x - out.tableRow.x && out.icon3.y === out.icon2.y, `the Icon rode the table: ${msg}`);
    assert.deepEqual(out.errors, []);
  });
});

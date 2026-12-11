/**
 * hallux #10 (the halls UX walk, 2026-12-08): a player's own clicks take them from a finished hall's
 * lot into its room. Since lane hallobby (Austin 2026-12-11) the Hall Room is the hall's lobby: the lot
 * building's Enter goes straight into it by its left door; its right door ("Out to the hall street")
 * goes out to the hall street in front of the hall building, whose door ("Enter the Hall", one click
 * goes through) comes back in by the right door; its middle door ("To the Machine Room") leads to the
 * Community Machine Room, whose arch (one Exit, one click) comes back by the middle door; and its left
 * door's Leave goes back out to the lot.
 *
 * The walk found the doors "did nothing": the rock's quest card (the familiar look, no shade), up on
 * arrival, ate every click on the street (game.js worldPress, isScreenFxBlocking's quest card). Glitch's
 * dialogs were windows, not modal (view/ui/Dialog.as), so a click round the rock's card now acts;
 * other quest cards still keep the street still.
 *
 * - pure: the click guard and the card's CSS;
 * - the real game, in Chrome at 1280x800 on the solo hall demo (js/hall-demo.js, ?halldemo=built):
 *   mouse clicks only from the lot into the hall room, out to the street, back in, round the machine
 *   room and out to the lot again, the rock's card up for the hut door's click.
 * Run: node --test tests/hall-doors-real-click.test.js (GRODDLE_TEST_PURE=1: the pure checks only).
 */
import { after as afterAll, before as beforeAll, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('#10 a click round the rock\'s card still acts (pure)', () => {
  it('worldPress lets the rock\'s card through; other quest cards still hold the street', () => {
    const game = read('public/game.js');
    assert.match(game, /function worldPress\(e\) \{\n\s+if \(!state\.started \|\| menuTarget \|\| isMapOpen\(\) \|\| isScreenFxBlocking\(\{ questCard: !rockCardUp\(\) \}\)\) return;/);
    assert.match(game, /worldPressBlocked: \(\) => [^\n]*isScreenFxBlocking\(\{ questCard: !rockCardUp\(\) \}\),/, 'a slide starts where a click acts (#730)');
    assert.match(game, /function rockCardUp\(\) \{\n\s*const qd = document\.getElementById\('quest-dialogue'\);\n\s*return Boolean\(qd && !qd\.hidden && qd\.dataset\.look === 'familiar'\);/);
  });
  it('the rock\'s card box passes the pointer on, its card takes it', () => {
    const css = read('public/style.css');
    assert.match(css, /\.quest-dialogue\[data-look="familiar"\] \{ pointer-events: none; \}\n\.quest-dialogue\[data-look="familiar"\] \.quest-dialogue-card \{ pointer-events: auto; \}/);
  });
});

let chromium = null;
if (process.env.GRODDLE_TEST_PURE !== '1') {
  try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }
}

describe('in Chrome: lot, room, hall street, hut, room, machine room, room, lot, by clicks', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  beforeAll(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'hall-doors-real-click test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  afterAll(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('the founder clicks from the lot into the hall room and round all three of its doors', { timeout: 150_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/play/?autostart=1&fresh=1&questoffer=off&halldemo=built`);
    await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.some((t) => t.classId === 'group_hall_lot_marker'), null, { timeout: 60_000 });
    await tab.waitForTimeout(1200);
    const street = () => tab.evaluate(() => window.groddleQA.snapshot().street?.tsid || window.groddleQA.snapshot().street);
    // A row's text less its key number (1, 2 ...).
    const menu = () => tab.evaluate(() => [...document.querySelectorAll('#verb-menu button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.replace(/^\s*\d+\s*/, '').trim()));
    // Stand by a thing (QA), then a real click on its art, `up` px above its foot.
    const clickOn = async (re, up = 60, dx = -150) => {
      const t = await tab.evaluate(([src, off]) => {
        const s = window.groddleQA.snapshot();
        const hit = s.interactables.find((x) => new RegExp(src).test(`${x.classId}:${x.label || ''}`));
        if (hit) window.groddleQA.placeAvatar(hit.x + off, s.player.y - 10);
        return hit ? `${hit.classId}:${hit.label}` : s.interactables.map((x) => `${x.classId}:${x.label || ''}`).join(', ');
      }, [re.source, dx]);
      assert.match(t, re, `nothing matches here: ${t}`);
      await tab.waitForTimeout(900);
      const at = await tab.evaluate((src) => window.groddleQA.snapshot().interactables.find((x) => new RegExp(src).test(`${x.classId}:${x.label || ''}`))?.page, re.source);
      await tab.mouse.move(at.x, at.y - up);
      await tab.waitForTimeout(200);
      await tab.mouse.click(at.x, at.y - up);
      await tab.waitForTimeout(600);
    };
    const clickRow = async (re) => {
      const box = await tab.evaluate((src) => {
        const b = [...document.querySelectorAll('#verb-menu button')].find((x) => x.getClientRects().length && new RegExp(src, 'i').test(x.textContent));
        const r = b?.getBoundingClientRect();
        return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
      }, re.source);
      assert.ok(box, `no ${re} in the menu (${await menu()})`);
      await tab.mouse.click(box.x, box.y);
    };
    const leaves = async (from) => {
      await tab.waitForFunction((f) => { const s = window.groddleQA.snapshot(); return (s.street?.tsid || s.street) !== f; }, from, { timeout: 20_000 });
      await tab.waitForTimeout(1500);
    };

    const playerX = () => tab.evaluate(() => Math.round(window.groddleQA.snapshot().player.x));
    const inRoom = async () => {
      await tab.waitForFunction(() => document.querySelector('canvas').dataset.hallSocial === 'room:692', null, { timeout: 20_000 });
      await tab.waitForTimeout(1500);
    };

    // 1. The lot's building: its menu's Enter, straight into the Hall Room by its left door.
    const lot = await street();
    await clickOn(/^group_hall_lot_marker:/);
    assert.ok((await menu()).some((v) => /enter/i.test(v)), `the building's menu: ${await menu()}`);
    await clickRow(/enter/);
    await inRoom();
    const room = await street();
    assert.match(String(room), /^HALLCLUB_692/, 'in the hall room');
    const lotDoor = await tab.evaluate(() => window.groddleQA.snapshot().interactables.find((x) => x.classId === 'group_hall_lot_door')?.x);
    assert.ok(Math.abs((await playerX()) - lotDoor) <= 100, `by the left door (${await playerX()} vs ${lotDoor})`);

    // 2. The right door: Out to the hall street, in front of the hall building.
    await clickOn(/^group_hall_room_exit:/, 90);
    assert.deepEqual(await menu(), ['Out to the hall street']);
    await clickRow(/hall street/);
    await leaves(room);
    const hall = await street();
    assert.match(String(hall), /^GA51318ODPB2UF7$/, 'on the hall street');
    const front = await tab.evaluate(() => {
      const s = window.groddleQA.snapshot();
      const d = s.interactables.find((x) => x.classId === 'street_door');
      return { dx: Math.abs(s.player.x - d.x) };
    });
    assert.ok(front.dx < 120, `out in front of the building (${front.dx} px from its door)`);

    // 3. The hall building's door, with the rock's card up (as on a real arrival): one click goes
    //    through, back into the Hall Room by its right door.
    await tab.evaluate(() => {
      const qd = document.getElementById('quest-dialogue');
      qd.hidden = false;
      qd.dataset.look = 'familiar';
    });
    await clickOn(/^street_door:Hall Room/);
    await inRoom();
    await tab.evaluate(() => { document.getElementById('quest-dialogue').hidden = true; });
    const right = await tab.evaluate(() => window.groddleQA.snapshot().interactables.find((x) => x.classId === 'group_hall_room_exit')?.x);
    assert.ok(Math.abs((await playerX()) - right) <= 100, `by the right door (${await playerX()} vs ${right})`);

    // 4. The middle door: its menu's To the Machine Room.
    await clickOn(/^group_hall_machine_door:/, 70);
    const rows = await menu();
    assert.equal(rows.length, 1, `the machine door's menu: ${rows}`);
    assert.match(rows[0], /To the Machine Room/);
    await clickRow(/machine room/);
    await leaves(room);
    assert.equal(await tab.evaluate(() => document.querySelector('canvas').dataset.groupHallRoom), '692', 'in the machine room');
    const machine = await street();

    // 5. The arch: one click, back into the Hall Room by its middle door.
    await clickOn(/^street_door:/);
    await inRoom();
    assert.notEqual(await street(), machine);
    const mid = await tab.evaluate(() => window.groddleQA.snapshot().interactables.find((x) => x.classId === 'group_hall_machine_door')?.x);
    assert.ok(Math.abs((await playerX()) - mid) <= 100, `by the middle door (${await playerX()} vs ${mid})`);

    // 6. The left door: Leave, back out to the lot, in front of the lot building.
    await clickOn(/^group_hall_lot_door:/, 90, 150);
    assert.deepEqual(await menu(), ['Leave']);
    await clickRow(/leave/);
    await tab.waitForFunction((l) => { const s = window.groddleQA.snapshot(); return (s.street?.tsid || s.street) === l; }, lot, { timeout: 20_000 });
    await tab.waitForFunction(() => window.groddleQA.snapshot().interactables.some((x) => x.classId === 'group_hall_lot_marker'), null, { timeout: 30_000 });
    await tab.waitForTimeout(1500);
    const atLot = await tab.evaluate(() => {
      const s = window.groddleQA.snapshot();
      const m = s.interactables.find((x) => x.classId === 'group_hall_lot_marker');
      return { dx: Math.abs(s.player.x - m.x) };
    });
    assert.ok(atLot.dx < 400, `back at the lot (${atLot.dx} px from its building)`);
    await ctx.close();
    assert.deepEqual(errors, []);
  });
});

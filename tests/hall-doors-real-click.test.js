/**
 * hallux #10 (the halls UX walk, 2026-12-08): a player's own clicks take them from a finished hall's
 * lot into its room: the building's door (Enter), the hall street's hut door (one click goes through).
 * Since I415 (Austin 2026-12-11) that door opens on the Hall Room itself ("Enter the Hall"); the room's
 * own door ("To the Machine Room") leads to the Community Machine Room, whose arch (one Exit, one
 * click) comes back to the Hall Room, and the room's Leave goes out to the hall street.
 *
 * The walk found the doors "did nothing": the rock's quest card (the familiar look, no shade), up on
 * arrival, ate every click on the street (game.js worldPress, isScreenFxBlocking's quest card). Glitch's
 * dialogs were windows, not modal (view/ui/Dialog.as), so a click round the rock's card now acts;
 * other quest cards still keep the street still.
 *
 * - pure: the click guard and the card's CSS;
 * - the real game, in Chrome at 1280x800 on the solo hall demo (js/hall-demo.js, ?halldemo=built):
 *   mouse clicks only from the lot to the hall room and round the machine room back to the street, the
 *   rock's card up for the hut door's click.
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

describe('in Chrome: lot, hall street, hut, room, machine room, room, street, by clicks', { skip: !chromium && 'no playwright' }, () => {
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

  it('the founder clicks from the lot into the hall room', { timeout: 120_000 }, async () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`${base}/play/?autostart=1&fresh=1&questoffer=off&halldemo=built`);
    await tab.waitForFunction(() => window.groddleQA?.snapshot?.()?.interactables?.some((t) => t.classId === 'group_hall_lot_marker'), null, { timeout: 60_000 });
    await tab.waitForTimeout(1200);
    const street = () => tab.evaluate(() => window.groddleQA.snapshot().street?.tsid || window.groddleQA.snapshot().street);
    const menu = () => tab.evaluate(() => [...document.querySelectorAll('#verb-menu button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()));
    // Stand by a thing (QA), then a real click on its art, `up` px above its foot.
    const clickOn = async (re, up = 60) => {
      const t = await tab.evaluate((src) => {
        const s = window.groddleQA.snapshot();
        const hit = s.interactables.find((x) => new RegExp(src).test(`${x.classId}:${x.label || ''}`));
        if (hit) window.groddleQA.placeAvatar(hit.x - 150, s.player.y - 10);
        return hit ? `${hit.classId}:${hit.label}` : s.interactables.map((x) => `${x.classId}:${x.label || ''}`).join(', ');
      }, re.source);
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

    // 1. The lot's building: its menu's Enter.
    const lot = await street();
    await clickOn(/^group_hall_lot_marker:/);
    assert.ok((await menu()).some((v) => /enter/i.test(v)), `the building's menu: ${await menu()}`);
    await clickRow(/enter/);
    await leaves(lot);
    const hall = await street();

    // 2. The hut door, with the rock's card up (as on a real arrival): one click goes through, into the Hall Room.
    await tab.evaluate(() => {
      const qd = document.getElementById('quest-dialogue');
      qd.hidden = false;
      qd.dataset.look = 'familiar';
    });
    await clickOn(/^street_door:Hall Room/);
    await tab.waitForFunction(() => document.querySelector('canvas').dataset.hallSocial === 'room:692', null, { timeout: 20_000 });
    await tab.waitForTimeout(1500);
    await tab.evaluate(() => { document.getElementById('quest-dialogue').hidden = true; });
    const room = await street();
    assert.match(String(room), /^HALLCLUB_692/, 'in the hall room');

    // 3. The room's machine room door: its menu's To the Machine Room.
    await clickOn(/^group_hall_machine_door:/, 70);
    const rows = await menu();
    assert.equal(rows.length, 1, `the machine door's menu: ${rows}`);
    assert.match(rows[0], /To the Machine Room/);
    await clickRow(/machine room/);
    await leaves(room);
    assert.equal(await tab.evaluate(() => document.querySelector('canvas').dataset.groupHallRoom), '692', 'in the machine room');
    const machine = await street();

    // 4. The arch: one click, back into the Hall Room.
    await clickOn(/^street_door:/);
    await tab.waitForFunction(() => document.querySelector('canvas').dataset.hallSocial === 'room:692', null, { timeout: 20_000 });
    assert.notEqual(await street(), machine);
    await tab.waitForTimeout(1500);

    // 5. Leave: out to the hall street, in front of the building.
    await clickOn(/^group_hall_room_exit:/, 90);
    await clickRow(/leave/);
    await tab.waitForFunction((h) => { const s = window.groddleQA.snapshot(); return (s.street?.tsid || s.street) === h; }, hall, { timeout: 20_000 });
    await tab.waitForFunction(() => window.groddleQA.snapshot().interactables.some((x) => x.classId === 'street_door'), null, { timeout: 20_000 });
    const by = await tab.evaluate(() => {
      const s = window.groddleQA.snapshot();
      const d = s.interactables.find((x) => x.classId === 'street_door');
      return { dx: Math.abs(s.player.x - d.x) };
    });
    assert.ok(by.dx < 120, `out in front of the building (${by.dx} px from its door)`);
    await ctx.close();
    assert.deepEqual(errors, []);
  });
});

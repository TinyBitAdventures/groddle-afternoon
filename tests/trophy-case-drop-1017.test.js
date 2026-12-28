/**
 * #1017 (and #919 before it): a trophy aimed onto a trophy case, where its trophies stand on top of
 * the plank, slipped to the table or floor below with no word; the #919 hint fired only inside the
 * case's 34 px art and told players to Open the case, which Decoration Mode does not offer.
 * Austin 2026-12-05: a trophy dropped on a case (carried in Decoration Mode, or dragged from the pack)
 * goes in the case's next open slot; arranging stays in the case's Open, as Glitch; a full case says
 * so plainly; anything else lands as before, told only trophies go in. Ours: Glitch's case took
 * trophies through its Open only (bag_trophycase_base verbs.open; inventions trophy-case-drop-fill).
 *
 * Unit part: the catch (js/old-house-storage.js trophyCaseAtDrop, caseDropBox, caseDropRise) and the
 * plan (caseDropPlan) for every case style. Browser part (1536x776, Modern then Classic, solo, holds the
 * browser lock): an Ok Trophy Case in the house (homedemo=decorate); a trophy from the Decorate tray, a
 * trophy set out in the room and one in the pack's count (trophies take no pack slot, so the tray is
 * where it is dragged from), each let go just over the plank, fill slots 0, 1, 2 (the case lit while held); a full case refuses with the words; a Wall Decoration over it lands
 * on the wall with the line.
 * Run: node --test tests/trophy-case-drop-1017.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { createHomeDecorState, furnitureSize, placeFurniture } from '../public/js/home-decor.js?v=39e596e7';
import { CASE_DROP_RISE, CASE_DROP_TEXT, OLD_STORAGE_TEXT, OLD_TROPHY_CASES, caseDropBox, caseDropPlan, caseDropRise, trophyCaseAtDrop, trophyCaseUnderDrop } from '../public/js/old-house-storage.js?v=650cadb0';
import { MADE_CASE } from '../public/js/trophy-case-styles.js?v=e411193a';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

const bounds = (item) => {
  const { w, h } = furnitureSize(item.classTsid, item.upgradeId);
  return { x: item.x - w / 2, y: item.y - h, w, h };
};
function room(cls = 'bag_trophycase_ok') {
  const decor = createHomeDecorState({});
  decor.storage[cls] = 1;
  const r = placeFurniture(decor, {}, cls, { x: 700, y: 300 });
  assert.ok(r.ok, `${cls} placed`);
  return { decor, cs: r.item };
}

describe('#1017: the catch over a trophy case', () => {
  it('the Ok case is a 283 x 34 plank: a trophy let go just over it is on it, up to its height', () => {
    const { cs } = room();
    assert.deepEqual([furnitureSize('bag_trophycase_ok').w, furnitureSize('bag_trophycase_ok').h], [283, 34]);
    const top = bounds(cs).y;
    const h = furnitureSize('trophy_gem').h;
    for (const lift of [4, 12, 30, 49]) assert.equal(trophyCaseUnderDrop('trophy_gem', { x: cs.x, y: top - lift }, h, [cs], bounds), cs, `feet ${lift} px over the plank`);
    assert.equal(trophyCaseUnderDrop('trophy_gem', { x: cs.x, y: top + 20 }, h, [cs], bounds), cs, 'on the plank');
    assert.equal(trophyCaseUnderDrop('trophy_gem', { x: cs.x, y: top - 140 }, h, [cs], bounds), null, 'well over it');
    assert.equal(trophyCaseUnderDrop('trophy_gem', { x: cs.x + 200, y: top - 10 }, h, [cs], bounds), null, 'beside it');
    // A tall trophy (the Emblem Trophy, 61 px) counts up to its own height.
    assert.equal(caseDropRise('trophy_emblems', 61), 61);
    assert.equal(caseDropRise('trophy_cubimal', 39), CASE_DROP_RISE, 'at least the 50 px a case shows them at');
    assert.equal(caseDropRise('furniture_walldeco', 120), CASE_DROP_RISE, 'anything else: the shown height');
    assert.deepEqual(caseDropBox({ x: 10, y: 100, w: 283, h: 34 }), { x: 10, y: 50, w: 283, h: 84 });
  });

  it('every case style catches, the made case too; a case carried over itself does not', () => {
    for (const cls of [...Object.keys(OLD_TROPHY_CASES), MADE_CASE]) {
      const { cs } = room(cls);
      const top = bounds(cs).y;
      assert.equal(trophyCaseUnderDrop('trophy_fruit', { x: cs.x - 100, y: top - 8 }, 50, [cs], bounds)?.id, cs.id, cls);
      assert.equal(trophyCaseAtDrop({ x: cs.x, y: top - 8 }, 34, [cs], bounds, { exclude: cs.id }), null, `${cls} moved over itself`);
    }
  });

  it('the plan: a trophy takes the next open slot; full says so; anything else is told why', () => {
    const { cs } = room();
    assert.deepEqual(caseDropPlan(cs, 'trophy_gem'), { ok: true, slot: 0 });
    cs.trophies = ['trophy_gem', null, 'trophy_fruit'];
    assert.deepEqual(caseDropPlan(cs, 'trophy_gas'), { ok: true, slot: 1 });
    cs.trophies = ['trophy_gem', 'trophy_gas', 'trophy_fruit', 'trophy_spice', 'trophy_bubble'];
    assert.deepEqual(caseDropPlan(cs, 'trophy_cubimal', { decorating: true }), { ok: false, reason: 'full', msg: 'This trophy case is full. Click it and pick Arrange trophies to take one down.' });
    assert.equal(caseDropPlan(cs, 'trophy_cubimal').msg, 'This trophy case is full. Open it to take one down.');
    assert.deepEqual(caseDropPlan(cs, 'furniture_walldeco'), { ok: false, reason: 'not_trophy', msg: OLD_STORAGE_TEXT.onlyTrophies });
    assert.equal(OLD_STORAGE_TEXT.onlyTrophies, 'Only trophies go in a trophy case.');
    assert.equal(CASE_DROP_TEXT.put('Gem Trophy', 'Ok Trophy Case'), 'You put the Gem Trophy on show in your Ok Trophy Case.');
  });
});

describe('#1017 in the browser: drop a trophy on the case', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
  });
  after(async () => {
    await h.server?.stop?.();
  });

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: tray, room and pack trophies fill the next slots; full and non-trophy say why`, { timeout: 120_000 }, async () => {
      let hard = null;
      // One browser lock hold per interface, each under a minute.
      const { openBrowser } = await import('../tools/qa/browser.mjs');
      const chrome = await openBrowser({ label: `trophy-case-drop-1017 ${ui}`, waitMs: 30 * 60_000 });
      const ctx = await chrome.browser.newContext({ viewport: { width: 1536, height: 776 }, deviceScaleFactor: 1 });
      try {
        const run = (async () => {
          const page = await ctx.newPage();
          const errors = [];
          page.on('pageerror', (e) => errors.push(e.message));
          const base = `http://127.0.0.1:${h.server.address().port}`;
          await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&homedemo=decorate&awardautoclose=1&ui=${ui}`);
          await page.waitForFunction(() => globalThis.groddleHomePieces?.mode() === 'decorate', null, { timeout: 40_000 });
          await page.waitForTimeout(1200);
          const data = (k) => page.evaluate((key) => document.querySelector('canvas')?.dataset?.[key] || '', k);
          const notices = () => page.evaluate(() => document.querySelector('.notify-notices')?.textContent || '');
          const P = (fn, ...a) => page.evaluate(([f, args]) => globalThis.groddleHomePieces[f](...args), [fn, a]);
          const caseId = await P('place', 'bag_trophycase_ok', 640);
          assert.ok(caseId != null, 'a case on the wall');
          await page.waitForTimeout(1200);
          // Feet just over the plank, a little left of its middle: where its trophies stand.
          const over = async () => {
            const b = await page.evaluate((id) => {
              const p = globalThis.groddleHomePieces.point(id);
              return p;
            }, caseId);
            return { x: b.x - 40, y: b.y - 17 - 6 };
          };
          const drag = async (from, to, check) => {
            await page.mouse.move(from.x, from.y);
            await page.mouse.down();
            await page.mouse.move(from.x + 12, from.y - 12, { steps: 3 });
            await page.mouse.move(to.x, to.y, { steps: 12 });
            await page.waitForTimeout(250);
            if (check) await check();
            await page.mouse.up();
            await page.waitForTimeout(500);
          };

          // 1. A trophy from the Decorate tray.
          await P('store', 'trophy_gem', 1);
          await page.waitForSelector('[data-furniture="trophy_gem"]', { timeout: 10_000 });
          const tile = await page.locator('[data-furniture="trophy_gem"]').first().boundingBox();
          let lit = '';
          await drag({ x: tile.x + tile.width / 2, y: tile.y + tile.height / 2 }, await over(), async () => {
            lit = await data('homeCaseTarget');
            await page.screenshot({ path: join(root, 'test-results', `trophy-case-drop-1017-${ui}.png`) }).catch(() => {});
          });
          assert.equal(lit, `${caseId}:ok:0`, 'the case is lit while the trophy is held over it');
          assert.equal(await data('homeCaseDrop'), `${caseId}:0:trophy_gem`);
          assert.deepEqual(await P('caseSlots', caseId), ['trophy_gem', null, null, null, null]);
          assert.equal(await P('stored', 'trophy_gem'), 0, 'out of furniture storage');
          assert.match(await data('hstCases'), new RegExp(`${caseId}:trophy_gem/-/-/-/-`), 'drawn on the case');

          // 2. A trophy set out in the room, picked up and let go on the case.
          const fruitId = await P('place', 'trophy_fruit', 300);
          await page.waitForTimeout(900);
          const fruitAt = await P('point', fruitId);
          await drag(fruitAt, await over());
          assert.deepEqual(await P('caseSlots', caseId), ['trophy_gem', 'trophy_fruit', null, null, null]);
          assert.equal((await P('list')).some((r) => r.id === fruitId), false, 'no longer set out in the room');

          // 3. A trophy in the pack's count (trophies take no pack slot: the tray shows it), none in storage.
          assert.equal(await P('pack', 'trophy_bubble', 1), 1);
          await P('store', 'trophy_bubble', 0);
          await page.waitForSelector('[data-furniture="trophy_bubble"]', { timeout: 10_000 });
          const bubble = await page.locator('[data-furniture="trophy_bubble"]').first().boundingBox();
          await drag({ x: bubble.x + bubble.width / 2, y: bubble.y + bubble.height / 2 }, await over());
          assert.deepEqual(await P('caseSlots', caseId), ['trophy_gem', 'trophy_fruit', 'trophy_bubble', null, null], 'from the pack');
          assert.equal(await page.evaluate(() => globalThis.groddleHomePieces.packed?.('trophy_bubble') ?? null), 0, 'out of the pack');

          // 4. A full case says so; the trophy stays in storage.
          await P('caseSlots', caseId, ['trophy_gem', 'trophy_fruit', 'trophy_bubble', 'trophy_spice', 'trophy_cubimal']);
          await page.waitForTimeout(900);
          await P('store', 'trophy_gas', 1);
          await page.waitForSelector('[data-furniture="trophy_gas"]', { timeout: 10_000 });
          const gas = await page.locator('[data-furniture="trophy_gas"]').first().boundingBox();
          await drag({ x: gas.x + gas.width / 2, y: gas.y + gas.height / 2 }, await over(), async () => {
            lit = await data('homeCaseTarget');
          });
          assert.equal(lit, `${caseId}:full`, 'lit red while held over the full case');
          assert.equal(await data('homeCaseDrop'), `refused:${caseId}:full`);
          assert.match(await notices(), /This trophy case is full\. Click it and pick Arrange trophies to take one down\./);
          assert.equal(await P('stored', 'trophy_gas'), 1, 'still in storage');

          // 5. A Wall Decoration over the case lands as before, with the line.
          const before = (await P('list')).length;
          await P('store', 'furniture_walldeco', 1);
          await page.waitForSelector('[data-furniture="furniture_walldeco"]', { timeout: 10_000 });
          const deco = await page.locator('[data-furniture="furniture_walldeco"]').first().boundingBox();
          await drag({ x: deco.x + deco.width / 2, y: deco.y + deco.height / 2 }, await over());
          assert.equal((await P('list')).length, before + 1, 'placed');
          assert.match(await notices(), /Only trophies go in a trophy case\./);
          assert.deepEqual(errors, []);
        })();
        await Promise.race([run, new Promise((_, no) => { hard = setTimeout(() => no(new Error('browser part over 55 s')), 55_000); })]);
      } finally {
        clearTimeout(hard);
        await ctx.close().catch(() => {});
        await chrome.close();
      }
    });
  }
});

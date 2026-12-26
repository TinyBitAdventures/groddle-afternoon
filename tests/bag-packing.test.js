/**
 * Bag packing (Austin 2026-11-29, a Live Help request; our invention, inventions bag-packing-setting):
 * a Settings choice, Pack tightly (the default: Austin 2026-11-29 made it the default for everyone,
 * players who never touched the setting too) or Fixed slots (Glitch's, report #786). Packed tightly,
 * the empty spaces of the pack's row and of every bag move to the end, and a stack (or a bag, in the
 * row) dropped on a slot holding something else goes in there and shifts the rest along.
 *
 * One copy of the rules (js/pack-slots.js layoutPack and moveStack, opts.packing), one setting
 * (js/bag-packing.js) shown in Modern's Menu Settings and in Preferences on `,` (both skins).
 * The choice is the player's: the bags save slice keeps it (solo in the browser's save, online in
 * the save the site keeps as it is). Slot order lives only in that arrangement on the client (the
 * ledger and the realtime server count classes, never slots), so packing tightly is a client
 * re-arrangement of the client's own record and never changes what is held.
 *
 * The browser check plays it at 1669x953 in Modern and Classic through the real controls.
 * Run: node --test tests/bag-packing.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { layoutPack, moveStack, takeBag } from '../public/js/pack-slots.js?v=6fbee0de';
import * as packing from '../public/js/bag-packing.js?v=96fcfb56';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=e624aa75';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const TIGHT = { packing: 'tight' };

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

const text = (s) => (s.kind === 'bag' ? `@${s.key}` : s.kind === 'empty' ? '' : `${s.cls}:${s.count}`);
const row = (layout) => layout.pack.slots.map(text);
const inBag = (layout, key) => layout.bags[key].slots.map(text);

/** A row with gaps: two bags, a gap, apples, a gap, plums; the first bag has a gap between cherries and a hoe. */
function gappy() {
  const inv = { bag_bigger: 1, bag_toolbox_red: 1, apple: 3, plum: 2, cherry: 4, lemon: 1, hoe: 1 };
  const prefs = {
    bags: [{ key: 'b1', cls: 'bag_bigger' }, { key: 'b2', cls: 'bag_toolbox_red' }],
    place: { pack: ['@b1', '', 'apple', '', 'plum', '@b2'], b1: ['cherry', '', 'lemon'], b2: ['', 'hoe'] },
    n: { pack: [0, 0, 3, 0, 2, 0], b1: [4, 0, 1], b2: [0, 1] },
  };
  return { inv, prefs };
}

describe('the setting (js/bag-packing.js)', () => {
  it('two choices, Pack tightly by default, in plain words', () => {
    assert.equal(packing.BAG_PACKING_DEFAULT, 'tight');
    assert.deepEqual(packing.BAG_PACKING_CHOICES.map((c) => [c.value, c.label]), [['tight', 'Pack tightly'], ['fixed', 'Fixed slots']]);
    assert.equal(packing.BAG_PACKING_LABEL, 'Bag packing');
    for (const c of packing.BAG_PACKING_CHOICES) assert.ok(c.hint && !/—/.test(c.hint) && !/glitch/i.test(c.hint), 'a hint, no em dash, no brand');
    assert.equal(packing.parseBagPacking('fixed'), 'fixed');
    // Nothing chosen (a save from before the setting) is Pack tightly.
    for (const v of [undefined, null, '', 'loose', 7, {}]) assert.equal(packing.parseBagPacking(v), 'tight');
  });

  it('set tells its listeners once per change; load takes a saved choice without saving it again', () => {
    const s = packing.createBagPacking();
    const heard = [];
    s.onChange((v, why) => heard.push(`${v}:${why}`));
    assert.equal(s.get(), 'tight');
    s.set('fixed');
    s.set('fixed');
    s.load('tight');
    s.load(undefined);
    assert.deepEqual(heard, ['fixed:set', 'tight:load']);
    assert.equal(s.get(), 'tight');
  });
});

describe('Pack tightly in the rules (pack-slots.js layoutPack)', () => {
  it('Fixed slots keeps the gaps where they are (report #786)', () => {
    const { inv, prefs } = gappy();
    const out = layoutPack(inv, prefs);
    assert.deepEqual(row(out), ['@b1', '', 'apple:3', '', 'plum:2', '@b2']);
    assert.deepEqual(inBag(out, 'b1'), ['cherry:4', '', 'lemon:1']);
  });

  it('packed tightly, the row and every bag close up, in the same order, holding the same', () => {
    const { inv, prefs } = gappy();
    const fixed = layoutPack(inv, prefs);
    const out = layoutPack(inv, prefs, TIGHT);
    assert.deepEqual(row(out), ['@b1', 'apple:3', 'plum:2', '@b2']);
    assert.deepEqual(inBag(out, 'b1'), ['cherry:4', 'lemon:1']);
    assert.deepEqual(inBag(out, 'b2'), ['hoe:1']);
    assert.deepEqual(out.prefs.place.pack, ['@b1', 'apple', 'plum', '@b2'], 'the arrangement saved closed up');
    assert.deepEqual(out.slotted, fixed.slotted, 'the same things held');
    assert.deepEqual(out.rock, fixed.rock);
    assert.equal(out.used, fixed.used);
  });

  it('a bag that leaves the middle of the row: the rest move along, the empty slot goes to the end', () => {
    const { inv, prefs } = gappy();
    const start = layoutPack(inv, prefs, TIGHT);
    const res = takeBag(inv, start.prefs, 'b1', TIGHT);
    assert.ok(res.ok);
    const left = { ...inv, bag_bigger: 0, cherry: 0, lemon: 0 };
    const out = layoutPack(left, res.prefs, TIGHT);
    assert.deepEqual(row(out), ['apple:3', 'plum:2', '@b2']);
  });

  it('a stack used up inside a bag: the stacks after it move up', () => {
    const { inv, prefs } = gappy();
    const start = layoutPack(inv, prefs, TIGHT);
    const out = layoutPack({ ...inv, cherry: 0 }, start.prefs, TIGHT);
    assert.deepEqual(inBag(out, 'b1'), ['lemon:1']);
  });

  it('something new goes on the end of the row (the first empty slot is the end)', () => {
    const { inv, prefs } = gappy();
    const start = layoutPack(inv, prefs, TIGHT);
    const out = layoutPack({ ...inv, orange: 2 }, start.prefs, { ...TIGHT, order: ['orange'] });
    assert.deepEqual(row(out), ['@b1', 'apple:3', 'plum:2', '@b2', 'orange:2']);
  });
});

describe('Pack tightly in a drag (pack-slots.js moveStack)', () => {
  it('a stack dropped on another in the same row goes in there and shifts the rest along', () => {
    const { inv, prefs } = gappy();
    const start = layoutPack(inv, prefs, TIGHT);
    // plum (slot 2) dropped on the first bag (slot 0)
    const res = moveStack(inv, start.prefs, { container: 'pack', index: 2 }, { container: 'pack', index: 0 }, TIGHT);
    assert.ok(res.ok, res.reason);
    assert.deepEqual(row(layoutPack(inv, res.prefs, TIGHT)), ['plum:2', '@b1', 'apple:3', '@b2']);
  });

  it('dragged later in the row it lands where it was dropped', () => {
    const { inv, prefs } = gappy();
    const start = layoutPack(inv, prefs, TIGHT);
    const res = moveStack(inv, start.prefs, { container: 'pack', index: 0 }, { container: 'pack', index: 2 }, TIGHT);
    assert.ok(res.ok, res.reason);
    assert.deepEqual(row(layoutPack(inv, res.prefs, TIGHT)), ['apple:3', 'plum:2', '@b1', '@b2']);
  });

  it('a bag goes in between stacks in the row too', () => {
    const { inv, prefs } = gappy();
    const start = layoutPack(inv, prefs, TIGHT);
    const res = moveStack(inv, start.prefs, { container: 'pack', index: 3 }, { container: 'pack', index: 1 }, TIGHT);
    assert.ok(res.ok, res.reason);
    assert.deepEqual(row(layoutPack(inv, res.prefs, TIGHT)), ['@b1', '@b2', 'apple:3', 'plum:2']);
  });

  it('dropped on an empty slot it goes on the end, and its old place closes up', () => {
    const { inv, prefs } = gappy();
    const start = layoutPack(inv, prefs, TIGHT);
    const res = moveStack(inv, start.prefs, { container: 'pack', index: 1 }, { container: 'pack', index: 12 }, TIGHT);
    assert.ok(res.ok, res.reason);
    assert.deepEqual(row(layoutPack(inv, res.prefs, TIGHT)), ['@b1', 'plum:2', '@b2', 'apple:3']);
  });

  it('from the row into the middle of a bag with room: it goes in there, the bag\'s stacks shift along', () => {
    const { inv, prefs } = gappy();
    const start = layoutPack(inv, prefs, TIGHT);
    const res = moveStack(inv, start.prefs, { container: 'pack', index: 1 }, { container: 'b1', index: 1 }, TIGHT);
    assert.ok(res.ok, res.reason);
    const out = layoutPack(inv, res.prefs, TIGHT);
    assert.deepEqual(inBag(out, 'b1'), ['cherry:4', 'apple:3', 'lemon:1']);
    assert.deepEqual(row(out), ['@b1', 'plum:2', '@b2']);
  });

  it('into a full bag on a stack it swaps, as Fixed slots does (there is no room to shift into)', () => {
    const inv = { bag_generic: 1, apple: 1 };
    const fill = ['plum', 'cherry', 'lemon', 'orange', 'grain', 'meat', 'bun', 'flour', 'spinach', 'pinch_of_salt'];
    for (const c of fill) inv[c] = 1;
    const prefs = { bags: [{ key: 'b1', cls: 'bag_generic' }], place: { pack: ['@b1', 'apple'], b1: fill }, n: { pack: [0, 1], b1: fill.map(() => 1) } };
    const res = moveStack(inv, prefs, { container: 'pack', index: 1 }, { container: 'b1', index: 3 }, TIGHT);
    assert.ok(res.ok, res.reason);
    const out = layoutPack(inv, res.prefs, TIGHT);
    assert.equal(out.bags.b1.slots[3].cls, 'apple');
    assert.deepEqual(row(out), ['@b1', 'orange:1']);
  });

  it('a stack on its own class with room still joins it', () => {
    const inv = { apple: 5 };
    const prefs = { bags: [], place: { pack: ['apple', 'apple'] }, n: { pack: [2, 3] } };
    const res = moveStack(inv, prefs, { container: 'pack', index: 1 }, { container: 'pack', index: 0 }, TIGHT);
    assert.ok(res.ok);
    assert.equal(res.merged, 3);
    assert.deepEqual(row(layoutPack(inv, res.prefs, TIGHT)), ['apple:5']);
  });

  it('Fixed slots still swaps on a slot holding something else (pack-slot-swap)', () => {
    const { inv, prefs } = gappy();
    const res = moveStack(inv, prefs, { container: 'pack', index: 4 }, { container: 'pack', index: 0 });
    assert.ok(res.swapped);
    assert.deepEqual(row(layoutPack(inv, res.prefs)), ['plum:2', '', 'apple:3', '', '@b1', '@b2']);
  });
});

describe('the bags feature keeps the choice in the player\'s save', () => {
  const engine = (inv) => {
    const data = {};
    const e = { mode: 'solo', started: true, inv, data, saves: 0, setData: (k, v) => { data[k] = v; }, param: () => null, pushActivity: () => {}, toast: () => {}, updateHud: () => {}, refreshPack: () => {}, playSound: () => {} };
    e.save = () => { e.saves += 1; };
    e.query = (hook, ...args) => (typeof bagsFeature[hook] === 'function' ? bagsFeature[hook](...args) : null);
    return e;
  };
  beforeEach(() => {
    bagsFeature.restore(undefined);
  });
  after(() => {
    bagsFeature.restore(undefined);
  });

  it('a save from before the setting packs tightly; Fixed slots is saved, keeps the gaps, and round-trips', () => {
    const { inv, prefs } = gappy();
    const e = engine(inv);
    bagsFeature.init(e);
    bagsFeature.restore({ v: 1, prefs, migrated: true }, e);
    assert.equal(packing.bagPackingMode(), 'tight', 'a player who never chose packs tightly');
    assert.deepEqual(row(bagsFeature.packLayout(e)), ['@b1', 'apple:3', 'plum:2', '@b2']);
    assert.equal(bagsFeature.save().packing, undefined, 'Pack tightly, the default, is not written');
    const saves = e.saves;
    packing.setBagPacking('fixed');
    assert.ok(e.saves > saves, 'the change is saved');
    const saved = JSON.parse(JSON.stringify(bagsFeature.save()));
    assert.equal(saved.packing, 'fixed');
    // Fixed slots from here: a stack that leaves leaves its gap.
    e.inv.apple = 0;
    assert.deepEqual(row(bagsFeature.packLayout(e)), ['@b1', '', 'plum:2', '@b2']);
    bagsFeature.restore(undefined, e);
    assert.equal(packing.bagPackingMode(), 'tight', 'a fresh save packs tightly');
    bagsFeature.restore(saved, e);
    assert.equal(packing.bagPackingMode(), 'fixed', 'the saved choice comes back with the save');
    packing.setBagPacking('tight');
    assert.deepEqual(row(bagsFeature.packLayout(e)), ['@b1', 'plum:2', '@b2'], 'back to Pack tightly, the gap closes');
  });
});

describe('both interfaces show the one setting', () => {
  it('Modern: the Menu\'s Settings group (topbar.js); both skins: Preferences on `,` (classic-prefs.js)', () => {
    const topbar = read('public/js/ui/topbar.js');
    const prefs = read('public/js/classic/classic-prefs.js');
    for (const src of [topbar, prefs]) {
      assert.match(src, /bag-packing\.js/);
      assert.match(src, /BAG_PACKING_CHOICES/);
      assert.match(src, /bagPackingControl|data-bag-packing-control/);
    }
    assert.match(read('public/game.js'), /bagPacking:\s*bagPacking/);
  });
});

describe('Bag packing in Chrome at 1669x953', { skip: !chromium && 'no playwright' }, () => {
  let server = null;
  let chrome = null;
  let base = '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: join(root, 'public') });
    base = `http://127.0.0.1:${server.address().port}`;
    chrome = await openBrowser({ label: 'bag packing test', waitMs: 30 * 60_000 });
  }, { timeout: 31 * 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  const drawn = (page) => page.evaluate(() => [...document.querySelectorAll('#pack-items > .pack-slot')]
    .map((e) => (e.classList.contains('pack-empty') ? '_' : e.dataset.packBag ? `@${e.dataset.packBag}` : e.dataset.tsid)));
  const shots = join(root, 'shots', 'prefk');

  for (const ui of ['modern', 'classic']) {
    it(`${ui}: packed tightly by default a drop onto a stack shifts the rest along; Fixed slots keeps a gap; the choice stays after a reload`, { timeout: 180_000 }, async () => {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1669, height: 953 } });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const ready = async () => {
        await page.waitForFunction(() => window.groddlePack?.grant && document.querySelectorAll('#pack-items .pack-slot').length >= 16, null, { timeout: 60_000 });
        await page.waitForTimeout(1200);
        await page.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/^(Got it|OK|Close)$/.test(b.textContent.trim()) && b.offsetParent) b.click(); });
      };
      // The page is drawn a little before the key opens anything, so it is pressed until the window is up.
      const openPrefs = async () => {
        const win = page.locator('#prefs-window');
        for (let i = 0; i < 10 && !(await win.isVisible()); i += 1) {
          await page.keyboard.press(',');
          await win.waitFor({ timeout: 2000 }).catch(() => {});
        }
      };
      const choose = async (value) => {
        // A new item's discovery card (#item-info, its OK! button) can come up late under load and take the click.
        await page.evaluate(() => document.querySelector('#item-info:not([hidden]) [data-item-info-close]')?.click());
        if (ui === 'modern') {
          // MENU822: Modern's Bag packing is in the Settings window (the Menu's Settings row), Controls.
          await page.locator('#more-btn').click();
          await page.locator('#settings-btn').click();
          await page.locator('[data-settings-tab="controls"]').click();
          await page.locator(`[data-bag-packing-control="settings"] button[data-value="${value}"]`).click();
          await page.keyboard.press('Escape');
        } else {
          await page.mouse.click(5, 5);
          await openPrefs();
          await page.locator(`[data-bag-packing-control="prefs"] input[value="${value}"]`).check();
          await page.locator('#prefs-window .prefs-done').click();
        }
      };
      const checked = async () => {
        let value = '';
        if (ui === 'modern') {
          await page.locator('#more-btn').click();
          await page.locator('#settings-btn').click();
          await page.locator('[data-settings-tab="controls"]').click();
          value = await page.locator('[data-bag-packing-control="settings"] button[aria-pressed="true"]').getAttribute('data-value');
          await page.screenshot({ path: join(shots, `bag-packing-${ui}-settings-${value}.png`) }).catch(() => {});
          await page.keyboard.press('Escape');
        } else {
          await page.mouse.click(5, 5);
          await openPrefs();
          value = await page.locator('[data-bag-packing-control="prefs"] input:checked').getAttribute('value');
          await page.screenshot({ path: join(shots, `bag-packing-${ui}-prefs-${value}.png`) }).catch(() => {});
          await page.locator('#prefs-window .prefs-done').click();
        }
        return value;
      };
      const cell = (i) => page.locator(`#pack-items .pack-slot[data-pack-index="${i}"]`);
      try {
        await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&ui=${ui}`);
        await ready();
        assert.equal(await checked(), 'tight', 'a new game packs tightly');
        const have = await page.evaluate(() => window.groddlePack.counts?.() || {});
        const extra = ['bun', 'flour', 'sammich', 'egg_plain', 'bean_plain', 'milk_butterfly', 'plum', 'lemon'].filter((c) => !(have[c] > 0)).slice(0, 3);
        for (const c of extra) await page.evaluate((cls) => window.groddlePack.grant(cls, 2), c);
        await page.waitForTimeout(400);
        const start = await drawn(page);
        const used = start.filter((e) => e !== '_').length;
        assert.ok(used >= 6 && used < 15, `a row with room and stacks in it (${start.join(',')})`);
        assert.ok(start.slice(used).every((e) => e === '_'), 'the empty slots at the end');
        // Pack tightly: the last stack dropped on the row's first stack (a drop on a bag puts it in the
        // bag) goes in there and everything after shifts along one.
        const at = start.findIndex((e) => e !== '_' && !e.startsWith('@'));
        assert.ok(at >= 0 && at < used - 1, `a stack before the last (${start.join(',')})`);
        await cell(used - 1).dragTo(cell(at));
        await page.waitForFunction(([i, t]) => document.querySelector(`#pack-items .pack-slot[data-pack-index="${i}"]`)?.dataset.tsid === t, [at, start[used - 1]], { timeout: 10_000 });
        const shifted = await drawn(page);
        assert.deepEqual(shifted.slice(0, used), [...start.slice(0, at), start[used - 1], ...start.slice(at, used - 1)], 'the rest moved along one');
        await page.screenshot({ path: join(shots, `bag-packing-${ui}-insert.png`) }).catch(() => {});
        // A stack dragged onto the last slot goes on the end, its place closing up.
        await cell(at).dragTo(cell(15));
        await page.waitForFunction(([i, t]) => document.querySelector(`#pack-items .pack-slot[data-pack-index="${i}"]`)?.dataset.tsid === t, [used - 1, shifted[at]], { timeout: 10_000 });
        const ended = await drawn(page);
        assert.deepEqual(ended.slice(0, used), [...shifted.slice(0, at), ...shifted.slice(at + 1, used), shifted[at]]);
        // Fixed slots (Glitch's): the same drag leaves a gap where the stack was.
        await choose('fixed');
        await cell(at).dragTo(cell(15));
        await page.waitForFunction((i) => document.querySelector(`#pack-items .pack-slot[data-pack-index="${i}"]`)?.classList.contains('pack-empty'), at, { timeout: 10_000 });
        const gap = await drawn(page);
        assert.equal(gap[15], ended[at]);
        await page.screenshot({ path: join(shots, `bag-packing-${ui}-fixed-gap.png`) }).catch(() => {});
        // Pack tightly again: the gaps go to the end at once, nothing else changes order.
        await choose('tight');
        await page.waitForFunction((n) => [...document.querySelectorAll('#pack-items > .pack-slot')].slice(0, n).every((e) => !e.classList.contains('pack-empty')), used, { timeout: 10_000 });
        const tight = await drawn(page);
        assert.deepEqual(tight.slice(0, used), gap.filter((e) => e !== '_'), 'closed up, in the same order');
        assert.ok(tight.slice(used).every((e) => e === '_'));
        await page.screenshot({ path: join(shots, `bag-packing-${ui}-tight.png`) }).catch(() => {});
        // Fixed slots is in the save: a reload keeps the choice and the row.
        await choose('fixed');
        await page.waitForTimeout(500);
        await page.goto(`${base}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&ui=${ui}`);
        await ready();
        assert.deepEqual((await drawn(page)).slice(0, used), tight.slice(0, used), 'the row as it was left');
        assert.equal(await checked(), 'fixed', 'the choice came back with the save');
        assert.deepEqual(errors, []);
      } finally {
        await ctx.close();
      }
    });
  }
});

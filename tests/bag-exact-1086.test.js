/**
 * #1086 (third report, R76): a Drop of an empty bag took the full bag of the same class. Not
 * reproduced (module runs, 400 random runs, the player's own pack, a browser run all kept the full
 * bag), so the root is closed instead: every place that picked a bag by class or by the first slot
 * when the exact bag was not found now refuses with a short line ("That bag isn't in your pack any
 * more.") and never picks another:
 * - game.js dropPackBag: the bag asked for, never the first of its class (nor a count by class);
 * - game.js findPackSlotElement: a slot asked for by place, copy or bag is that one or null (the
 *   popover's anchor, whose bag key the menu's Drop once took); the menu's Drop names its own bag;
 * - features/bags-feature.js bagKeyFor (Rename and the sorting verbs): the menu's bag or none;
 * - features/home-storage-feature.js packBag (a bag into a cabinet): the one dragged or whose menu
 *   is open, never bagToGo.
 * Gifts, trades, letters and auctions still take bags by count (pack-slots.js bagsLeave picks).
 * Every bag Drop, move, store and rename is noted (js/bag-trail.js) and the report's context carries
 * the last few (bug-report-feature reportContext), so the next report shows the path.
 *
 * Browser part (solo, at home: homedemo=interior): two green Bigger Bags, one holding planks, one
 * empty; a right-click Drop of the empty one, then a drag of another empty one onto the floor: the
 * full one stays every time. Holds the browser lock.
 * Run: node --test tests/bag-exact-1086.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BAG_NOT_FOUND, TRAIL_MAX, bagTrail, bagTrailLine, noteBagAction, resetBagTrail } from '../public/js/bag-trail.js?v=fe9c0e14';
import { bagsFeature } from '../public/js/features/bags-feature.js?v=5039230e';
import { reportContext } from '../public/js/features/bug-report-feature.js?v=100d77e2';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const src = (p) => readFileSync(join(pub, p), 'utf8');
const GREEN = 'bag_bigger_green';

describe('#1086: the bag trail (what a report carries)', () => {
  it('notes which bag, how full, and exact or refused; the last few, newest last', () => {
    resetBagTrail();
    noteBagAction({ act: 'drop', cls: GREEN, key: 'b2', used: 0, slots: 10, at: 1000 });
    noteBagAction({ act: 'drop', cls: GREEN, key: 'b9', how: 'refused', at: 2000 });
    assert.equal(bagTrailLine(5000), `bags: drop ${GREEN} b2 0/10 exact 4s ago; drop ${GREEN} b9 ? refused 3s ago`);
    for (let i = 0; i < TRAIL_MAX + 3; i += 1) noteBagAction({ act: 'move', cls: GREEN, key: `b${i}`, used: i, slots: 10, at: 3000 });
    assert.equal(bagTrail().length, TRAIL_MAX);
    assert.ok(bagTrailLine(4000, 120).length <= 120);
    resetBagTrail();
    assert.equal(bagTrailLine(), '');
  });

  it('the report context carries it in its error lines', () => {
    resetBagTrail();
    noteBagAction({ act: 'drop', cls: GREEN, key: 'b2', used: 0, slots: 10 });
    const ctx = reportContext({}, [], { document: null, location: {}, navigator: {} });
    assert.ok(ctx.errors.some((l) => l.startsWith(`bags: drop ${GREEN} b2 0/10 exact`)), JSON.stringify(ctx.errors));
    resetBagTrail();
  });
});

describe('#1086: with a full bag and an empty bag of one class, a verb on one never takes the other', () => {
  const rig = () => {
    bagsFeature.restore(undefined);
    const engine = {
      inv: { [GREEN]: 2, plank: 4 },
      lines: [],
      toasts: [],
      setData: () => {},
      param: () => null,
      pushActivity: () => {},
      toast: (t) => engine.toasts.push(t),
      refreshPack: () => {},
      updateHud: () => {},
      playSound: () => {},
      save: () => {},
      query: (hook, ...args) => (typeof bagsFeature[hook] === 'function' ? bagsFeature[hook](...args) : null),
    };
    bagsFeature.init(engine);
    bagsFeature.restore({ v: 1, migrated: true, prefs: { place: { pack: ['@b1', '@b2'], b1: ['plank'], b2: [] }, n: { b1: [4], b2: [] }, bags: [{ key: 'b1', cls: GREEN }, { key: 'b2', cls: GREEN }] } }, engine);
    return engine;
  };

  it('Rename with no bag menu open refuses (it named the first bag of the class: the full one)', () => {
    const engine = rig();
    resetBagTrail();
    bagsFeature.packBagMenu('');
    assert.equal(bagsFeature.runPackVerb(GREEN, 'bags_rename', engine), true);
    assert.deepEqual(engine.toasts, [BAG_NOT_FOUND]);
    assert.equal(bagTrail().at(-1).how, 'refused');
    const L = bagsFeature.packLayout(engine);
    assert.equal(L.bags.b1.name || '', '');
    assert.equal(L.bags.b1.used, 1, 'the full bag untouched');
  });

  it('a sorting verb with no bag menu open does nothing (it sorted the first bag of the class)', () => {
    const engine = rig();
    engine.pc = { imaginationUpgrades: ['pack_magic_sort'] };
    bagsFeature.packBagMenu('');
    const before = JSON.stringify(bagsFeature.save().prefs);
    assert.equal(bagsFeature.runPackVerb(GREEN, 'bags_magic_sort', engine), false);
    assert.equal(JSON.stringify(bagsFeature.save().prefs), before);
  });

  it('moving the empty bag notes that bag, not the full one', () => {
    const engine = rig();
    resetBagTrail();
    const L = bagsFeature.packLayout(engine);
    const at = L.pack.slots.findIndex((s) => s.kind === 'bag' && s.key === 'b2');
    bagsFeature.packMove({ container: 'pack', index: at }, { container: 'pack', index: 5 }, engine);
    assert.deepEqual(bagTrail().map((e) => [e.act, e.key, e.used]), [['move', 'b2', 0]]);
    assert.equal(bagsFeature.packLayout(engine).bags.b1.used, 1);
  });
});

describe('#1086: the game picks no bag by class or first slot', () => {
  const game = src('game.js');
  it('dropPackBag: the bag asked for or a refusal, never the first of its class', () => {
    const fn = game.slice(game.indexOf('function dropPackBag('), game.indexOf('/** Pick up a dropped bag'));
    assert.doesNotMatch(fn, /slots\?\.find\(\(s\) => s\.kind === 'bag' && s\.cls === classTsid/);
    assert.match(fn, /const bagKey = key && layout\?\.bags\?\.\[key\]\?\.cls === classTsid \? key : '';/);
    assert.match(fn, /else toast\(BAG_NOT_FOUND\);/);
    assert.match(fn, /noteBagAction\(\{ act: 'drop'/);
  });
  it('findPackSlotElement: a slot asked for is that one or null; a bag class never takes the first', () => {
    const fn = game.slice(game.indexOf('function findPackSlotElement('), game.indexOf('/** Whether a pack slot button is the stack at this place'));
    assert.doesNotMatch(fn, /\|\| all\[0\]/);
    assert.match(fn, /if \(bag\) return all\.find\(\(el\) => el\.dataset\.packBag === String\(bag\)\) \|\| null;/);
    assert.match(fn, /return isBagClass\(classTsid\) \? null : all\[0\] \|\| null;/);
  });
  it('the menu\'s Drop names the menu\'s own bag, not its anchor\'s', () => {
    assert.match(game, /dropPackBag\(classTsid, packSelectedBag \|\| ''\);/);
    assert.doesNotMatch(game, /dropPackBag\(classTsid, packSelectedBag \|\| sourceAnchor/);
  });
  it('bags-feature bagKeyFor and home-storage packBag: exact or none', () => {
    const bags = src('js/features/bags-feature.js');
    assert.match(bags, /function bagKeyFor\(layout, cls, key = menuBag\) \{\s*return key && layout\.bags\[key\]\?\.cls === cls \? key : '';\s*\}/);
    const home = src('js/features/home-storage-feature.js');
    assert.doesNotMatch(home, /bagToGo\(/);
    assert.match(home, /return box \? \{ key: named, box \} : \{ refused: true \};/);
    assert.match(home, /if \(held\?\.refused\) \{\s*win\.handle\.note\(BAG_NOT_FOUND, true\);/);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1086 in the browser: at home, the empty bag goes and the full one stays', { skip: !chromium && 'no Playwright' }, () => {
  it('right-click Drop, then a drag onto the floor, of an empty green bag beside a full one', { timeout: 120_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: pub });
    const chrome = await openBrowser({ label: 'bag-exact-1086', waitMs: 30 * 60_000 });
    try {
      const page = await chrome.browser.newPage({ viewport: { width: 1386, height: 832 } });
      await page.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&homedemo=interior`);
      await page.waitForFunction(() => window.groddlePack?.grant && document.querySelector('#game-root canvas')?.dataset.homeRoom === 'interior', null, { timeout: 40_000 }).catch(() => page.waitForFunction(() => window.groddlePack?.grant, null, { timeout: 20_000 }));
      // Two green bags; the planks go into the first, the second stays empty.
      const setUp = () => page.evaluate((cls) => {
        const P = window.groddlePack;
        P.grant(cls, 1);
        P.grant('plank', 4);
        let L = P.layout();
        const greens = Object.values(L.bags).filter((b) => b.cls === cls);
        const full = greens.find((b) => b.used) || greens[0];
        if (!full.used) {
          const at = L.pack.slots.findIndex((s) => s.kind === 'stack' && s.cls === 'plank');
          P.move({ container: 'pack', index: at }, { bag: full.key });
        }
        L = P.layout();
        return { full: full.key, empty: Object.values(L.bags).filter((b) => b.cls === cls && !b.used).map((b) => b.key) };
      }, GREEN);
      // Drain solo fresh=1 starter overflow off the Magic Rock into blue bags so new empty green bags stay empty.
      await page.evaluate(() => {
        const P = window.groddlePack;
        P.grant('bag_bigger_blue', 3);
      });
      await page.evaluate((cls) => window.groddlePack.grant(cls, 1), GREEN);
      const first = await setUp();
      const bagsNow = () => page.evaluate((cls) => Object.values(window.groddlePack.layout().bags).filter((b) => b.cls === cls).map((b) => ({ key: b.key, used: b.used })), GREEN);
      assert.equal(first.empty.length, 1, JSON.stringify(first));
      // Right-click Drop on the empty one.
      await page.locator(`.pack-slot[data-pack-bag="${first.empty[0]}"]`).first().click({ button: 'right' });
      await page.locator('#pack-popover [data-pack-drop]').first().click();
      await page.waitForTimeout(500);
      let now = await bagsNow();
      assert.deepEqual(now.map((b) => b.key), [first.full], `after Drop: ${JSON.stringify(now)}`);
      assert.equal(now[0].used, 1, 'the full bag still holds the planks');
      // Another empty one, dragged onto the floor.
      await page.evaluate((cls) => window.groddlePack.grant(cls, 1), GREEN);
      await page.waitForTimeout(300);
      now = await bagsNow();
      const empty = now.find((b) => !b.used)?.key;
      const slot = await page.locator(`.pack-slot[data-pack-bag="${empty}"]`).first().boundingBox();
      const canvas = await page.locator('#game-root canvas').first().boundingBox();
      await page.mouse.move(slot.x + slot.width / 2, slot.y + slot.height / 2);
      await page.mouse.down();
      for (let i = 1; i <= 10; i += 1) await page.mouse.move(slot.x + slot.width / 2, slot.y - (i * (slot.y - canvas.y - canvas.height * 0.55)) / 10, { steps: 2 });
      await page.mouse.up();
      await page.waitForTimeout(600);
      now = await bagsNow();
      assert.deepEqual(now.map((b) => [b.key, b.used]), [[first.full, 1]], `after the drag: ${JSON.stringify(now)}`);
      const trail = await page.evaluate(() => document.querySelector('#game-root canvas')?.dataset.packLast || '');
      assert.ok(trail !== undefined);
      await page.close();
    } finally {
      await chrome.close();
      await server.stop();
    }
  });
});

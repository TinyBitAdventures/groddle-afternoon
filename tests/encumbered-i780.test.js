/**
 * I780 (Austin 2026-12-24): Encumbered, a Testers' Lab switch. While the magic rock holds what a full pack could
 * not take, you walk and jump at half, and the rock's menu drops it.
 * Run: node --test tests/encumbered-i780.test.js   (SHOT_I780=<file.png> keeps a picture)
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { after, before, describe, it, test } from 'node:test';
import {
  DROP_AT_ONCE, ENCUMBERED_TEXT, dropPlan, encumberedEnabled, encumberedPhysics, rockRows, setEncumberedChoice, weighsDown,
} from '../public/js/encumbered.js?v=4b071d19';
import { encumberedFeature } from '../public/js/features/encumbered-feature.js?v=2c0fd284';
import { bagsFeature, rockDropped } from '../public/js/features/bags-feature.js?v=2a9f8df8';
import { addItem } from '../public/js/inventory.js?v=f2b875a0';
import { DROP_QUEUE_MAX } from '../public/js/drops-mp.js?v=6b564f1a';
import { ROCK_PLACE, layoutHeld, layoutPack } from '../public/js/pack-slots.js?v=38502498';

const FILL = ['apple', 'cherry', 'grain', 'meat', 'orange', 'lemon', 'spinach', 'plain_bubble', 'general_vapour', 'all_spice', 'seed_spinach', 'seed_onion', 'seed_carrot', 'fuel_cell', 'pinch_of_salt', 'plum'];
/** A pack with every slot taken, then more: { class: n } on top. */
const fullPack = (more) => {
  const inv = Object.fromEntries(FILL.map((c) => [c, 1]));
  const first = layoutPack(inv, null);
  assert.equal(first.used, 16);
  for (const [c, n] of Object.entries(more)) inv[c] = (inv[c] || 0) + n;
  return layoutPack(inv, first.prefs);
};

describe('the rules', () => {
  it('counts only what can be put down here', () => {
    const layout = fullPack({ plank: 5, greeter_twig: 1 });
    const block = (c) => (c === 'greeter_twig' ? 'locked' : '');
    const rows = rockRows(layout, { block });
    assert.deepEqual(rows.map((r) => [r.cls, r.n, r.free, r.why]).sort(), [['greeter_twig', 1, 0, 'locked'], ['plank', 5, 5, '']]);
    assert.equal(weighsDown(rows), true);
    assert.equal(weighsDown(rockRows(fullPack({ greeter_twig: 1 }), { block })), false, 'nothing it could do about it');
    assert.equal(weighsDown(rockRows(fullPack({}), { block })), false);
  });

  it('halves as Pooped does, and never on top of it', () => {
    assert.deepEqual({ ...encumberedPhysics(true, false) }, { speed: 0.5, jump: 0.5 });
    assert.equal(encumberedPhysics(true, true), null);
    assert.equal(encumberedPhysics(false, false), null);
  });

  it('a bag with a name or a sort waits for a slot; a plain one goes by its key', () => {
    const layout = { rock: { bag_generic: 2 }, rockBags: [{ key: 'b1', cls: 'bag_generic', name: 'Lunch' }, { key: 'b2', cls: 'bag_generic' }], prefs: { bags: [] } };
    const [r] = rockRows(layout);
    assert.deepEqual([r.n, r.free, r.bags], [2, 1, ['b2']]);
    assert.deepEqual(dropPlan([r], { bag_generic: 1 }, () => 1), [{ cls: 'bag_generic', n: 1, bag: 'b2' }]);
    assert.equal(rockRows({ ...layout, rock: { bag_generic: 1 }, rockBags: [layout.rockBags[0]] })[0].why, ENCUMBERED_TEXT.bagKept);
  });

  it('puts down a stack at a time, only what was asked for, never more than the queue takes', () => {
    const rows = [{ cls: 'plank', n: 90, free: 90, bags: [], why: '' }, { cls: 'apple', n: 4, free: 4, bags: [], why: '' }];
    assert.deepEqual(dropPlan(rows, { plank: 90 }, () => 40), [{ cls: 'plank', n: 40 }, { cls: 'plank', n: 40 }, { cls: 'plank', n: 10 }]);
    assert.equal(dropPlan([{ ...rows[0], free: 900 }], { plank: 900 }, () => 10).length, DROP_AT_ONCE);
    assert.ok(DROP_AT_ONCE < DROP_QUEUE_MAX);
  });

  it('is off for everyone who did not turn it on, and for anyone who is not a tester', () => {
    const engine = { mode: 'multiplayer', param: () => '1' };
    globalThis.GRODDLE_MP_BOOT = { testerLab: true };
    assert.equal(encumberedEnabled(engine), false);
    encumberedFeature.restore({ on: true });
    assert.equal(encumberedEnabled(engine), true);
    assert.deepEqual(encumberedFeature.save(), { on: true });
    globalThis.GRODDLE_MP_BOOT = { testerLab: false };
    assert.equal(encumberedEnabled(engine), false);
    encumberedFeature.restore(undefined);
    assert.equal(encumberedFeature.save(), undefined);
    assert.equal(encumberedFeature.packRockMenu({}, {}, engine), null);
    assert.equal(encumberedFeature.physics(), null);
    assert.equal(encumberedFeature.buffStripRows(), null);
    delete globalThis.GRODDLE_MP_BOOT;
  });

  it('plain words: no dashes, no original name', () => {
    const said = Object.values(ENCUMBERED_TEXT).map((t) => (typeof t === 'function' ? t('5 Planks') : t)).join(' ');
    assert.doesNotMatch(said, /[–—]|glitch/i);
  });
});

describe('a drop from the rock leaves the slots alone', () => {
  it('in the pack as drawn while the server weighs it', () => {
    const layout = fullPack({ apple: 600, plank: 5 });
    const inSlots = layout.slotted.apple;
    const n = layout.rock.apple;
    assert.ok(n > 0 && inSlots > 0);
    const view = layoutHeld(layout, { apple: n }, [{ cls: 'apple', container: ROCK_PLACE, index: 0, n }]);
    assert.equal(view.rock.apple, undefined);
    assert.equal(view.rock.plank, 5);
    assert.ok(view.rockStacks > 0);
    assert.equal(view.pack.slots.find((s) => s.cls === 'apple').count, inSlots);
    assert.equal(layoutHeld(layout, { apple: 1 }, []).rock, layout.rock, 'an ordinary drop reads as before');
    assert.equal(layout.rock.apple, n, 'the layout itself is never changed');
  });

  it('counts its takes down', () => {
    const takes = [{ cls: 'plank', container: ROCK_PLACE, index: 0, n: 5 }, { cls: 'plank', container: 'pack', index: 1, n: 2 }];
    assert.deepEqual(rockDropped(takes, { plank: 9 }, { plank: 6 }), { plank: 3 });
    assert.deepEqual(takes.map((t) => t.n), [2, 2]);
  });
});

/** Online: the real shared drops and pack, a server that answers when told to. */
describe('online, each stack goes through the server', () => {
  let drops;
  let engine;
  const sent = [];
  const handlers = {};
  const said = [];
  const place = {};
  let now = 0;
  // The drop rate (js/drops-mp.js bucketTake) reads the clock.
  const realNow = Date.now;
  let clock = realNow();
  const settle = async () => { for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 2)); };
  const tick = async () => { now += 1000; drops.onTick(16, now, engine); encumberedFeature.onTick(16, now, engine); await settle(); };
  const answer = async (status, why = '') => {
    const [, p] = sent.shift();
    const op = `drop-${String((answer.n = (answer.n || 0) + 1)).padStart(16, '0')}`;
    for (const fn of handlers['msg:ground_dropped'] || []) fn({ op, ref: p.ref, status, why, text: status === 'settled' ? '' : "This street can't hold any more dropped things.", stack: null, item: p.item, into: 'drop-2210b1722c9a6136' });
    await settle();
    return p.item;
  };
  /** The menu's own pick, without a page. */
  const pick = (id) => encumberedFeature._drop(engine, id, encumberedFeature._rows(engine));

  before(async () => {
    Date.now = () => clock;
    globalThis.document = { baseURI: 'https://groddle.localhost/' };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123', testerLab: true };
    const table = { items: { plank: {}, apple: {}, plum: {} }, untradeable: {} };
    globalThis.fetch = async (url) => {
      const body = String(url).includes('trade-items.json') ? table : { drops: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    const client = { state: 'online', street: 'HOUSE_7', on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; }, send(k, p) { sent.push([k, p]); return true; } };
    ({ dropsMpFeature: drops } = await import('../public/js/features/drops-mp-feature.js?fresh=i780'));
    const inv = {};
    for (const c of FILL) addItem(inv, c, 1);
    const applied = new Set();
    engine = {
      mode: 'multiplayer', started: true, streetTsid: 'RH_HOME_INT', dropTsid: 'RH_HOME_INT', inv, pc: {}, player: { x: 900, y: 620 }, street: {}, data: {},
      query(hook, ...args) {
        if (hook === 'realtimeClient') return client;
        if (hook === 'homeDropOrigin') return { owner: 7, room: 'interior', floor: 0, houseX: 750, own: true };
        if (hook === 'ledgerReceipt') { if (applied.has(args[0])) return false; applied.add(args[0]); return true; }
        if (hook === 'packHeld') return drops.packHeld(engine);
        if (Object.hasOwn(place, hook)) return place[hook];
        return typeof bagsFeature[hook] === 'function' ? bagsFeature[hook](...args) : null;
      },
      setData(k, v) { this.data[k] = v; }, param: () => null, updateHud() {}, dropWorldStack: () => ({ ok: true }), redrawDroppedStacks() {},
      toast(t) { said.push(t); }, pushActivity() {}, playSound() {}, floatText() {}, refreshPack() { bagsFeature.packLayout(engine); }, save() {},
      packDropBlocked: () => '',
      transientInstance: () => place.instance === true,
      dropFromRock: (cls, n, { bag = '' } = {}) => drops.sharedDrop({ classTsid: cls, count: n, x: 900, y: 620, ...(bag ? { bag } : {}) }, engine),
    };
    bagsFeature.restore({ v: 1, migrated: true, starter: 'none', rock: {}, open: '', prefs: layoutPack(inv, null).prefs }, engine);
    drops.init(engine);
    drops.onTick(16, 0, engine);
    await settle();
    bagsFeature.packLayout(engine);
    setEncumberedChoice(true);
  });
  after(() => {
    Date.now = realNow;
    encumberedFeature.restore(undefined);
    delete globalThis.document;
    delete globalThis.GRODDLE_MP_BOOT;
    delete globalThis.fetch;
  });

  it('slows you, rests where moving is the game, and drops from the rock without losing or doubling anything', async () => {
    addItem(engine.inv, 'plank', 5);
    addItem(engine.inv, 'apple', 3);
    await tick();
    const apples = bagsFeature.packLayout(engine);
    assert.deepEqual(apples.rock, { plank: 5 }, 'the apples joined their stack');
    assert.deepEqual({ ...encumberedFeature.physics() }, { speed: 0.5, jump: 0.5 });
    assert.equal(engine.data.encumbered, 'on');
    for (const [k, v] of [['instance', true], ['followActive', true], ['isDead', true], ['communityMapStreet', true]]) {
      place[k] = v;
      await tick();
      assert.equal(encumberedFeature.physics(), null, k);
      assert.equal(engine.data.encumbered, 'resting', k);
      delete place[k];
    }
    await tick();
    assert.ok(encumberedFeature.physics());

    pick('all');
    await settle();
    assert.deepEqual(sent.map(([k, p]) => [k, p.item.c, p.item.n]), [['ground_drop', 'plank', 5]]);
    assert.equal(engine.inv.plank, 5, 'the pack keeps them until the server answers');
    // Refused: they stay with the rock, and it is not asked again.
    await answer('refused', 'full');
    await tick();
    await tick();
    assert.equal(sent.length, 0);
    assert.deepEqual(bagsFeature.packLayout(engine).rock, { plank: 5 });
    assert.ok(encumberedFeature.physics(), 'still carrying them');
    said.length = 0;
    pick('plank');
    await settle();
    await answer('settled');
    await tick();
    assert.equal(engine.inv.plank || 0, 0);
    assert.deepEqual(bagsFeature.packLayout(engine).rock, {});
    assert.equal(encumberedFeature.physics(), null, 'it ends with the rock empty');
    assert.ok(said.includes(ENCUMBERED_TEXT.end) && !said.some((t) => /gave back/.test(t)), said.join(' | '));
    assert.equal(engine.inv.apple, 4);
  });

  it('a thing in a slot and with the rock too: only the rock\'s goes, a few stacks at a time', async () => {
    addItem(engine.inv, 'apple', 4000);
    await tick();
    const { rock, slotted } = bagsFeature.packLayout(engine);
    const inSlots = slotted.apple;
    assert.ok(rock.apple > 0 && rock.apple + inSlots === 4004);
    said.length = 0;
    pick('apple');
    addItem(engine.inv, 'plum', 9000);
    let went = 0;
    for (let i = 0; i < 400 && (engine.inv.apple > inSlots || sent.length); i += 1) {
      clock += 5000;
      await tick();
      while (sent.length) {
        assert.ok(drops.packHeld(engine).apple > 0);
        went += (await answer('settled')).n;
        clock += 5000;
        await tick();
      }
    }
    assert.equal(went, rock.apple);
    const left = bagsFeature.packLayout(engine);
    assert.deepEqual([left.slotted.apple, left.rock.apple], [inSlots, undefined]);
    assert.ok(left.rock.plum > 0, 'what came after the press stays');
    assert.ok(!said.some((t) => /gave back/.test(t)), said.join(' | '));
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

test('in Chrome: the buff, half speed, the menu and the drop', { skip: !chromium && 'no Playwright', timeout: 31 * 60_000 }, async () => {
  const { openBrowser } = await import('../tools/qa/browser.mjs');
  const { startServer } = await import('../tools/qa/serve.mjs');
  const server = await startServer({ root: join(import.meta.dirname, '..', 'public') });
  const chrome = await openBrowser({ label: 'encumbered-i780', waitMs: 30 * 60_000 });
  const at = (q) => `http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&hstip=0&bagdemo=full${q}`;
  const ready = (page) => page.waitForFunction(() => window.groddlePack?.grant && document.querySelector('canvas[data-bag-demo="ready"]'), null, { timeout: 60_000 });
  const chips = (page) => page.$$eval('#buff-strip .buff-chip', (els) => els.map((e) => e.getAttribute('aria-label')));
  try {
    const page = await (await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // Off: the rock only says what it holds, and nothing slows.
    await page.goto(at(''));
    await ready(page);
    const grant = (c, n) => page.evaluate(([cls, k]) => window.groddlePack.grant(cls, k), [c, n]);
    const moves = () => page.evaluate(() => window.groddleEncumbered.moves());
    // This character's own walk and jump here (a new one's jump is lower than a full-grown one's).
    const base = await moves();
    await grant('plank', 5);
    await page.locator('#pack-bar .pack-rock').click();
    await page.waitForTimeout(700);
    assert.equal(await page.locator('#rock-menu').count(), 0);
    assert.deepEqual([(await moves()).speed, (await moves()).jump, await chips(page)], [base.speed, base.jump, []]);

    await page.goto(at('&encumbered=1'));
    await ready(page);
    /** The top speed a held arrow walks at, once it no longer climbs. */
    const walked = async (key) => {
      await page.keyboard.down(key);
      const top = await page.evaluate(async () => {
        let best = 0;
        for (let still = 0, i = 0; still < 6 && i < 60; i += 1) {
          await new Promise((r) => setTimeout(r, 100));
          const v = Math.abs(window.groddleEncumbered.moves().vx);
          if (v > best + 0.001) { best = v; still = 0; } else still += best > 0 ? 1 : 0;
        }
        return best;
      });
      await page.keyboard.up(key);
      await page.waitForTimeout(300);
      return top;
    };
    const free = await walked('ArrowLeft');
    // The rock holding only what can't be dropped slows nobody.
    await grant('element_red', 3);
    await page.waitForFunction(() => window.groddleEncumbered.rows().length === 1);
    await page.waitForTimeout(600);
    assert.deepEqual([(await moves()).speed, (await moves()).jump], [base.speed, base.jump]);
    await grant('plank', 65);
    await grant('cheese', 3);
    await page.waitForFunction(() => window.groddleEncumbered.moves().speed === 0.5, null, { timeout: 5000 });
    assert.equal((await moves()).jump, base.jump / 2);
    const slow = await walked('ArrowRight');
    assert.ok(slow / free > 0.45 && slow / free < 0.55, `walked at ${(slow / free).toFixed(2)} of the usual`);
    await page.waitForFunction(() => document.querySelectorAll('#buff-strip .buff-chip').length === 1);
    assert.match((await chips(page))[0], /^Encumbered, half speed until you lighten your rock$/);
    assert.match(await page.locator('#buff-strip .buff-chip img').getAttribute('src'), /magic_rock/);
    await page.locator('#buff-strip .buff-chip').click();
    await page.locator('#buffs-body .buff-card', { hasText: 'Encumbered' }).waitFor();
    assert.equal(await page.locator('#buffs-body .buff-card button').count(), 0, 'no End effect');
    await page.keyboard.press('Escape');

    const rock = page.locator('#pack-bar .pack-rock');
    await rock.click();
    const menu = page.locator('#rock-menu');
    await menu.waitFor();
    const rows = await menu.locator('.vm-row').evaluateAll((els) => els.map((e) => [e.dataset.ctxRow, e.getAttribute('aria-disabled') === 'true']));
    assert.deepEqual(rows.map((r) => r[0]).sort(), ['all', 'cheese', 'element_red', 'plank']);
    assert.deepEqual(rows.filter((r) => r[1]).map((r) => r[0]), ['element_red']);
    const seenNow = () => page.evaluate(() => {
      const m = document.getElementById('rock-menu').getBoundingClientRect();
      const c = document.querySelector('#pack-bar .pack-rock').getBoundingClientRect();
      return { above: m.bottom <= c.top, inside: m.left >= 0 && m.right <= innerWidth && m.top >= 0 };
    });
    assert.deepEqual(await seenNow(), { above: true, inside: true });
    if (process.env.SHOT_I780) { await page.waitForTimeout(7000); if (!await menu.isVisible()) await rock.click(); await page.screenshot({ path: process.env.SHOT_I780 }); }
    await rock.click();
    assert.equal(await menu.isVisible(), false, 'the rock closes its own menu');
    await page.waitForTimeout(700);

    const lying = () => page.evaluate(() => window.groddleEncumbered.lying());
    const before = await lying();
    await rock.click();
    await menu.locator('[data-ctx-row="cheese"]').click();
    await page.waitForFunction(() => !window.groddlePack.counts().cheese);
    assert.equal((await moves()).speed, 0.5, 'the planks still weigh');
    await page.waitForTimeout(700);
    await rock.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !window.groddlePack.counts().plank && window.groddleEncumbered.moves().speed === 1, null, { timeout: 5000 });
    const lies = await lying();
    assert.equal((lies.cheese || 0) - (before.cheese || 0), 3);
    assert.equal((lies.plank || 0) - (before.plank || 0), 65, 'every plank is on the ground');
    assert.equal(await page.evaluate(() => window.groddlePack.counts().element_red), 3, 'what can not go down stays');
    await page.waitForFunction(() => document.querySelectorAll('#buff-strip .buff-chip').length === 0);

    // Pooped already halves: nothing more on top.
    await page.goto(at('&encumbered=1&helldemo=pooped'));
    await ready(page);
    await grant('plank', 5);
    await page.waitForFunction(() => document.querySelector('canvas[data-hell-pooped="pooped"][data-encumbered="on"]'), null, { timeout: 20_000 });
    assert.deepEqual([(await moves()).speed, (await moves()).jump], [base.speed / 2, base.jump / 2]);

    // A phone: the menu fits over the pack.
    await page.setViewportSize({ width: 393, height: 700 });
    await page.waitForTimeout(500);
    await rock.scrollIntoViewIfNeeded();
    await rock.click();
    await menu.waitFor();
    assert.deepEqual(await seenNow(), { above: true, inside: true });
    if (process.env.SHOT_I780) await page.screenshot({ path: process.env.SHOT_I780.replace(/\.png$/, '-phone.png') });
    assert.deepEqual(errors, []);
  } finally {
    await chrome.close();
    await server.stop();
  }
});

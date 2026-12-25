/**
 * I345 (#945): the Finder. One search over the pack, its bags and everything kept at home: one row an item,
 * its total, each place that holds some. js/item-finder.js (rules), js/ui/finder-window.js (the window),
 * js/features/item-finder-feature.js (the game side). Modern only: Classic keeps the pack row's search.
 * It only looks: nothing it does moves, adds or takes an item.
 *
 * Browser part: solo QA at home, then out on a street: search, the keys, a cabinet here opens with its stack
 * lit, Look inside from afar needs Eyeballery and is read only, the trips reach the house's ground and second
 * floors and the Tower and open the piece; a phone; Classic.
 * Run: node --test tests/item-finder.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINDER_LOOK_SKILL, FINDER_TEXT, finderCanLook, finderGoLabel, finderItems, finderPlaces, finderRank, finderSlotNow, finderSub, finderWhere, finderZones } from '../public/js/item-finder.js?v=1f1e64d4';
import { slashCommandsFeature } from '../public/js/features/slash-commands-feature.js?v=0ea07cf0';
import { SLASH_TEXT } from '../public/js/slash-commands.js?v=1c51f55a';
import { EYEBALLERY_SKILL } from '../public/js/features/camera-mode-feature.js?v=8b236701';

const pub = join(dirname(fileURLToPath(import.meta.url)), '../public');
const src = (p) => readFileSync(join(pub, p), 'utf8');

const PLACES = [
  { key: 'tw', zone: 'tower', floor: 2, floorLabel: 'Workshop', label: 'Cabinet', kind: 'cabinet', used: 1, capacity: 32 },
  { key: 'fr', zone: 'house', floor: 1, floorLabel: 'second floor', label: 'Refrigerator', alias: 'Refrigerator Fridge', kind: 'cabinet', used: 2, capacity: 64 },
  { key: 'hc', zone: 'house', floor: 0, floorLabel: 'ground floor', label: 'Cabinet', kind: 'cabinet', used: 1, capacity: 32 },
  { key: 'pack', zone: 'you', floor: 0, label: 'Your pack', kind: 'pack' },
  { key: 'store', zone: 'house', floor: 0, order: 999, label: 'Furniture storage', kind: 'store' },
];
const STACKS = [
  { cls: 'cherry', label: 'Cherry', count: 160, place: 'fr', slot: 3 },
  { cls: 'cherry', label: 'Cherry', count: 40, place: 'fr', slot: 4 },
  { cls: 'cherry', label: 'Cherry', count: 5, place: 'pack', slot: 2 },
  { cls: 'cherry', label: 'Cherry', count: 7, place: 'tw', slot: 0, inBag: 'Bigger Bag' },
  { cls: 'cherry', label: 'Cherry', count: 1, place: 'tw', slot: 1 },
  { cls: 'pie', label: 'Black Cherry Pie', count: 2, place: 'hc', slot: 0 },
  { cls: 'x', label: 'Archery Target', count: 1, place: 'hc', slot: 1 },
  { cls: 'plank', label: 'Plank', count: 9, place: 'hc', slot: 2 },
  { cls: 'cherry', label: 'Cherry', count: 99, place: 'gone', slot: 0 },
];

describe('the Finder\'s rules', () => {
  it('a name starting with the words comes first, then a later word, then anywhere in it', () => {
    assert.deepEqual(['Cherry', 'Black Cherry Pie', 'Archery', 'Plank'].map((n) => finderRank(n, ' CHER ')), [0, 1, 2, -1]);
    assert.deepEqual(finderItems(STACKS, PLACES, 'cher').map((r) => r.label), ['Cherry', 'Black Cherry Pie', 'Archery Target']);
    assert.deepEqual(finderItems(STACKS, PLACES, 'c'), [], 'one letter answers nothing, as Glitch\'s search');
  });

  it('one row an item: the total, and its places nearest first with their stacks together', () => {
    const [row] = finderItems(STACKS, PLACES, 'cherry');
    assert.equal(row.total, 213);
    assert.deepEqual(row.hits.map((h) => [h.place.key, h.count, h.slot, h.inBag]), [['pack', 5, 2, ''], ['fr', 200, 3, ''], ['tw', 7, 0, 'Bigger Bag'], ['tw', 1, 1, '']]);
    assert.equal(finderSub(row), '4 places');
    assert.equal(finderSub(finderItems(STACKS, PLACES, 'plank')[0]), 'Cabinet · House, ground floor');
  });

  it('the room you stand in comes before the rest of home', () => {
    const here = PLACES.map((p) => (p.key === 'tw' ? { ...p, here: true } : p));
    assert.deepEqual([...new Set(finderItems(STACKS, here, 'cherry')[0].hits.map((h) => h.place.key))], ['pack', 'tw', 'fr']);
  });

  it('a filter counts only that place', () => {
    const [row] = finderItems(STACKS, PLACES, 'cherry', { zone: 'house' });
    assert.equal(row.total, 200);
    assert.deepEqual(finderZones(PLACES).map((z) => z.id), ['you', 'house', 'tower'], 'only places you have');
  });

  it('storage answers to its own name and to where it is; with no words, all of it', () => {
    assert.deepEqual(finderPlaces(PLACES, 'fridge').map((p) => p.key), ['fr']);
    assert.deepEqual(finderPlaces(PLACES, 'tower').map((p) => p.key), ['tw']);
    assert.deepEqual(finderPlaces(PLACES, '').map((p) => p.key), ['hc', 'fr', 'tw']);
  });

  it('says where things are and where a button goes', () => {
    assert.equal(finderWhere(PLACES[0]), 'Tower, Workshop');
    assert.equal(finderWhere(PLACES[3]), 'On you');
    assert.equal(finderGoLabel(PLACES[1]), 'Go to your house');
    assert.equal(finderGoLabel(PLACES[1], { inHouse: true }), 'Go to the second floor');
    for (const s of JSON.stringify(Object.values(FINDER_TEXT))) assert.notEqual(s, '—');
  });

  it('the stack lit is the one there now', () => {
    const cherry = { classTsid: 'cherry', count: 1 };
    assert.equal(finderSlotNow([null, cherry, cherry], 'cherry', 2), 2);
    assert.equal(finderSlotNow([null, cherry], 'cherry', 0), 1, 'it moved');
    assert.equal(finderSlotNow([null, { classTsid: 'bag', contents: [cherry] }], 'cherry', 1), 1, 'in a stored bag');
    assert.equal(finderSlotNow([null], 'cherry', 0), -1);
  });

  it('Look inside from afar is Eyeballery\'s, "through walls"', () => {
    assert.equal(FINDER_LOOK_SKILL, EYEBALLERY_SKILL);
    assert.equal(finderCanLook(['eyeballery_1']), true);
    assert.equal(finderCanLook([]), false);
    assert.match(src('js/skill-tree.js'), /Eyeballery: \{[\s\S]{0,300}look inside your cabinets at home from anywhere/);
  });
});

describe('the Finder only looks', () => {
  it('its files change no pack, no room and send nothing', () => {
    for (const f of ['js/item-finder.js', 'js/ui/finder-window.js', 'js/features/item-finder-feature.js']) {
      assert.doesNotMatch(src(f), /addItem|removeItem|cabinetPut|cabinetTake|\.send\(|fetch\(|engine\.save|\.inv\b/, f);
    }
    const storage = src('js/features/home-storage-feature.js');
    const look = storage.slice(storage.indexOf('function finderPieces('), storage.indexOf('/** #870: the list a bag in a cabinet slot shows'));
    assert.doesNotMatch(look, /row\.contents =|row\.display =|addItem|removeItem|changed\(|\bput:|\btake:/);
    assert.match(look, /readOnly: true/);
  });
  it('no trip starts while you are dead or at work on something', () => {
    const none = { started: true, query: () => null };
    assert.equal(slashCommandsFeature.homeTripRefusal(none), '');
    assert.equal(slashCommandsFeature.homeTripRefusal({ ...none, acting: () => true }), SLASH_TEXT.busy);
    const feature = src('js/features/item-finder-feature.js');
    const trip = feature.slice(feature.indexOf('async function setOff('));
    assert.ok(trip.indexOf("query?.('homeTripRefusal'") < trip.indexOf("query?.('homeFinderGo'"));
  });
  it('Classic and Decoration Mode keep the pack row\'s own search', () => {
    assert.match(src('js/features/item-finder-feature.js'), /if \(!(?:win|dialog) \|\| isClassic\(\) \|\| docked\(\)/);
    assert.match(src('js/ui/pack-row.js'), /if \(!searching && onOpenSearch\(\) === true\)/);
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('the Finder in the game', { skip: !chromium && 'no Playwright' }, () => {
  let server;
  let chrome;
  const errors = [];
  const HOMES = /from '\.\/(homes-feature\.js\?v=[0-9a-f]+)'/.exec(src('js/features/index.js'))?.[1];

  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: pub });
    chrome = await openBrowser({ label: 'item-finder', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  async function load(query = 'homedemo=interior&homefloordemo=built', context = { viewport: { width: 1280, height: 800 } }) {
    const ctx = await chrome.browser.newContext(context);
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&${query}`);
    await page.waitForFunction(() => window.groddleItemFinder && window.groddlePack?.grant && document.querySelector('#game-root canvas')?.dataset.homeRoom === 'interior', null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    // A cabinet and a display box on the ground floor, a cabinet upstairs, two chairs in furniture storage.
    await page.evaluate(async (file) => {
      const { homesFeature } = await import(`/js/features/${file}`);
      const st = homesFeature._state();
      const slots = (list) => [...list, ...Array(32 - list.length).fill(null)];
      const y = 579;
      st.houseDecor.placed.push({ id: 901, classTsid: 'bag_furniture_cabinet', x: 480, y, upgradeId: '', contents: slots([{ classTsid: 'plank', count: 40 }, null, { classTsid: 'cherry', count: 148 }]) });
      st.houseDecor.placed.push({ id: 902, classTsid: 'bag_furniture_sdb', x: 700, y, upgradeId: '', display: { classTsid: 'cherry', count: 30 } });
      st.floors.upper[0]?.placed.push({ id: 903, classTsid: 'bag_furniture_cabinet', x: 480, y, upgradeId: '', contents: slots([null, { classTsid: 'hooch', count: 6 }]) });
      st.houseDecor.storage.furniture_armchair = 2;
      window.homesQA = homesFeature;
      await window.groddleItemFinder.redrawRoom();
    }, HOMES);
    await page.waitForFunction(() => !document.querySelector('#screen-transition')?.classList.contains('is-visible'));
    await page.waitForTimeout(800);
    return { ctx, page };
  }
  const data = (page, key) => page.evaluate((k) => document.querySelector('#game-root canvas').dataset[k] || '', key);
  const hits = (page) => page.$$eval('[data-finder-hit]', (n) => n.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  const held = (page) => page.evaluate(() => JSON.stringify([window.groddlePack.layout(), window.homesQA._state().houseDecor, window.homesQA._state().floors.upper]));
  const search = async (page, words) => {
    await page.keyboard.press('Shift+F');
    await page.locator('[data-finder-input]').fill(words);
  };

  it('at home: the total, the places, and a cabinet here opening with its stack lit', { timeout: 180_000 }, async () => {
    const { ctx, page } = await load();
    try {
      await page.keyboard.press('Shift+F');
      assert.equal(await page.evaluate(() => document.activeElement.hasAttribute('data-finder-input')), true);
      assert.equal(await page.locator('#pack-search').isHidden(), true, 'the pack row stays as it is');
      await page.keyboard.type('cher');
      const rows = await hits(page);
      assert.match(rows.join('|'), /On you \d+\|/);
      const at = rows.findIndex((r) => /^Cabinet House, ground floor · in this room 148$/.test(r));
      assert.ok(at > 0, rows.join('|'));
      assert.ok(rows.some((r) => /Storage Display Box .* 30$/.test(r)), rows.join('|'));
      for (let i = 0; i < at; i += 1) await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('.hst-slot.is-lit')?.dataset.cls === 'cherry');
      assert.match(await data(page, 'hstCabinet'), /^901:/);
      await page.locator('[data-hst-done]').click();

      // Esc closes it, and the words are still there, picked, the next time.
      await page.keyboard.press('Shift+F');
      assert.equal(await page.locator('[data-finder-input]').inputValue(), 'cher');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('[data-finder-shade]').isHidden(), true);

      // Something on you opens its stack's menu, as the pack search's pick did.
      await page.evaluate(() => window.groddlePack.grant('plank', 3));
      await search(page, 'plank');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('#pack-popover') && !document.querySelector('#pack-popover').hidden);
    } finally { await ctx.close(); }
  });

  it('from a street: Look inside waits for Eyeballery and only reads; the trip opens the cabinet', { timeout: 240_000 }, async () => {
    const { ctx, page } = await load();
    try {
      await page.evaluate(() => window.groddleItemFinder.enter('LIF102FDNU11314'));
      await page.waitForFunction(() => document.querySelector('#game-root canvas').dataset.homeRoom !== 'interior', null, { timeout: 40_000 });
      await page.waitForTimeout(3000);
      const before = await held(page);
      await search(page, 'hooch');
      await page.keyboard.press('Enter');
      const way = page.locator('[data-finder-way]');
      await way.waitFor();
      assert.match(await way.innerText(), /Hooch x6[\s\S]*Cabinet · House, second floor[\s\S]*Eyeballery/);
      assert.equal(await page.locator('[data-finder-look]').count(), 0);
      await page.keyboard.press('Escape');

      await page.evaluate(() => window.groddleItemFinder.learn());
      await search(page, 'hooch');
      await page.keyboard.press('Enter');
      await page.locator('[data-finder-look]').click();
      await page.waitForFunction(() => document.querySelector('.hst-slot.is-lit')?.dataset.cls === 'hooch');
      await page.locator('.hst-slot.is-lit').click();
      await page.locator('.hst-slot.is-lit').click({ button: 'right' });
      assert.equal(await page.locator('[data-hst-take]').count(), 0, 'nothing to take out');
      assert.equal(await page.locator('.hst-slot[draggable="true"]').count(), 0);
      await page.locator('[data-hst-done]').click();
      assert.equal(await held(page), before, 'a look moved nothing');

      await search(page, 'hooch');
      await page.keyboard.press('Enter');
      await page.locator('[data-finder-go]').click();
      await page.waitForFunction(() => /^903:/.test(document.querySelector('#game-root canvas').dataset.hstCabinet || ''), null, { timeout: 60_000 });
      assert.equal(await page.evaluate(() => window.homesQA._state().floors.at), 1, 'on the second floor');
      assert.equal(await page.locator('.hst-slot.is-lit').getAttribute('data-cls'), 'hooch');
    } finally { await ctx.close(); }
  });

  it('a Tower floor: the search names it and the trip lands on it', { timeout: 240_000 }, async () => {
    const { ctx, page } = await load('homedemo=home&towerdemo=inside&towerfloors=3');
    try {
      await page.waitForTimeout(3000);
      await page.evaluate(() => {
        const st = window.homesQA._state();
        for (let i = 0; i < 3; i += 1) st.towerDecor[i] ||= { ...structuredClone(st.houseDecor), placed: [] };
        st.towerDecor[2].placed.push({ id: 904, classTsid: 'bag_furniture_cabinet', x: 480, y: 579, upgradeId: '', contents: [{ classTsid: 'beer', count: 4 }, ...Array(31).fill(null)] });
      });
      await page.evaluate(() => window.groddleItemFinder.enter('LIF102FDNU11314'));
      await page.waitForFunction(() => document.querySelector('#game-root canvas').dataset.homeRoom !== 'interior', null, { timeout: 40_000 });
      await page.waitForTimeout(3000);
      await search(page, 'beer');
      const row = page.locator('[data-finder-row="0"]');
      assert.match(await row.innerText(), /Cabinet · Tower, /);
      await page.keyboard.press('Enter');
      await page.locator('[data-finder-go]').click();
      await page.waitForFunction(() => /^904:/.test(document.querySelector('#game-root canvas').dataset.hstCabinet || ''), null, { timeout: 60_000 });
    } finally { await ctx.close(); }
  });

  it('on a phone: the magnifier opens it, it fits, and a tap shows the place', { timeout: 180_000 }, async () => {
    const { ctx, page } = await load(undefined, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    try {
      await page.locator('#pack-search-btn').tap();
      await page.locator('[data-finder-input]').fill('cher');
      const box = await page.locator('[data-finder]').boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
      assert.ok(await page.locator('[data-finder-input]').evaluate((e) => parseFloat(getComputedStyle(e).fontSize)) >= 16, 'iOS does not zoom');
      await page.locator('[data-finder-hit]', { hasText: 'ground floor' }).first().tap();
      await page.waitForFunction(() => document.querySelector('.hst-slot.is-lit')?.dataset.cls === 'cherry');
    } finally { await ctx.close(); }
  });

  it('Classic keeps its search in the pack row', { timeout: 180_000 }, async () => {
    const { ctx, page } = await load('ui=classic&homedemo=interior');
    try {
      await page.keyboard.press('Shift+F');
      await page.waitForFunction(() => document.activeElement?.id === 'pack-search-input');
      assert.equal(await page.locator('[data-finder]').count(), 0);
    } finally { await ctx.close(); }
  });

  it('no page errors', () => { assert.deepEqual(errors, []); });
});

/**
 * #1529 (Austin 2026-12-18, pick A: "Find searches furniture pieces and loose placed items too ... Reads only
 * the save"; his note: "Maybe turned off by default with an option to expand?"): under Find's storage results,
 * the furniture standing in your rooms and the things set down on shelves, tables and floors fold into one row,
 * "In your home (3)", closed until opened (a click, Enter, Right), the choice kept on this device. When storage
 * has nothing called that but home does, the folded row still shows with its count. It only looks.
 *
 * js/item-finder.js finderHomeItems (rules), js/features/item-finder-feature.js finderData `home` (the save's
 * rooms and own stacks), js/ui/finder-window.js (the folded group).
 * Run: node --test tests/finder-home-items-1529.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FINDER_TEXT, finderHomeItems } from '../public/js/item-finder.js?v=1f1e64d4';
import { finderData, finderPointAt, homeRoomKey } from '../public/js/features/item-finder-feature.js?v=2cef4f14';
import { FINDER_HOME_KEY, loadFinderHomeOpen, saveFinderHomeOpen } from '../public/js/ui/finder-window.js?v=b58ad36d';

const pub = join(dirname(fileURLToPath(import.meta.url)), '../public');
const src = (p) => readFileSync(join(pub, p), 'utf8');

const THINGS = [
  { cls: 'furniture_chair', label: 'Chair', icon: 'c.webp', count: 1, kind: 'piece', zone: 'house', floor: 1, floorLabel: 'second floor' },
  { cls: 'furniture_chair', label: 'Chair', icon: 'c.webp', count: 1, kind: 'piece', zone: 'house', floor: 0, floorLabel: 'ground floor', here: true },
  { cls: 'furniture_chair', label: 'Chair', icon: 'c.webp', count: 1, kind: 'piece', zone: 'house', floor: 0, floorLabel: 'ground floor', here: true },
  { cls: 'furniture_armchair', label: 'Armchair', icon: 'a.webp', count: 1, kind: 'piece', zone: 'tower', floor: 2, floorLabel: 'Workshop' },
  { cls: 'furniture_fancychair', label: 'Fancy Throne', alias: 'Chair', icon: 'f.webp', count: 1, kind: 'piece', zone: 'apartment', floor: 0 },
  { cls: 'cherry', label: 'Cherry', icon: 'ch.webp', count: 12, kind: 'stack', zone: 'house', floor: 0, floorLabel: 'ground floor', here: true },
  { cls: 'cherry', label: 'Cherry', icon: 'ch.webp', count: 3, kind: 'stack', zone: 'house', floor: 0, floorLabel: 'ground floor', here: true },
  { cls: 'cherry', label: 'Cherry', icon: 'ch.webp', count: 0, kind: 'stack', zone: 'tower', floor: 0 },
];

describe('#1529 the rules: what in your home answers a search', () => {
  it('one row a thing a room, best match first, then by name, then nearest', () => {
    const rows = finderHomeItems(THINGS, 'chair');
    assert.deepEqual(rows.map((r) => [r.label, r.place.zone, r.place.floor, r.count]), [
      ['Chair', 'house', 0, 2],
      ['Chair', 'house', 1, 1],
      ['Fancy Throne', 'apartment', 0, 1],
      ['Armchair', 'tower', 2, 1],
    ]);
    assert.equal(rows[0].place.here, true);
    assert.equal(rows[0].kind, 'piece');
  });
  it('things set down on shelves and floors count up a room, an empty row is nothing', () => {
    assert.deepEqual(finderHomeItems(THINGS, 'cher').map((r) => [r.label, r.place.zone, r.count, r.kind]), [['Cherry', 'house', 15, 'stack']]);
  });
  it('a zone chip narrows it, one letter answers nothing, a name that is not there answers nothing', () => {
    assert.deepEqual(finderHomeItems(THINGS, 'chair', { zone: 'tower' }).map((r) => r.label), ['Armchair']);
    assert.deepEqual(finderHomeItems(THINGS, 'c'), []);
    assert.deepEqual(finderHomeItems(THINGS, 'banjo'), []);
    assert.deepEqual(finderHomeItems(undefined, 'chair'), []);
  });
  it('the words', () => {
    assert.equal(FINDER_TEXT.home(3), 'In your home (3)');
    assert.equal(FINDER_TEXT.home(1200), 'In your home (1,200)');
    assert.equal(FINDER_TEXT.nothingStored('chair'), 'Nothing called “chair” in storage.');
    for (const w of [FINDER_TEXT.home(3), FINDER_TEXT.nothingStored('x')]) assert.doesNotMatch(w, /[–—]/);
  });
});

describe('#1529 call 17: a home row picked is a storage result\'s pick', () => {
  it('each row carries the pieces or stacks it stands for, and where the first is', () => {
    const things = [
      { cls: 'furniture_chair', label: 'Chair', count: 1, kind: 'piece', zone: 'house', floor: 0, id: 911, x: 300, here: true },
      { cls: 'furniture_chair', label: 'Chair', count: 1, kind: 'piece', zone: 'house', floor: 0, id: 912, x: 380, here: true },
      { cls: 'cherry', label: 'Cherry', count: 4, kind: 'stack', zone: 'tower', floor: 1, id: 7, x: 220 },
    ];
    const [chairs] = finderHomeItems(things, 'chair');
    assert.deepEqual(chairs.ids, [911, 912]);
    assert.equal(chairs.place.x, 300);
    assert.deepEqual(finderHomeItems(things, 'cher')[0].ids, [7]);
    assert.deepEqual(finderHomeItems([{ ...things[0], id: undefined }], 'chair')[0].ids, []);
  });
  it('the line that points says which way, as a display box\'s does', () => {
    assert.equal(FINDER_TEXT.pointAt('Chair', 20), 'Chair: right here.');
    assert.equal(FINDER_TEXT.pointAt('Chair', -300), 'Chair: to your left.');
    assert.equal(FINDER_TEXT.pointAt('Chair', 300), 'Chair: to your right.');
    assert.equal(FINDER_TEXT.pointAt('Chair', NaN), 'Chair: in this room.');
    assert.doesNotMatch(FINDER_TEXT.pointAt('x', 1), /[–—]/);
  });
  it('in the room you stand in: every one glows, the nearest is pointed at, nothing moves', () => {
    const entityLayer = { x: 0, children: [] };
    const holder = { label: 'home-furniture', x: 100, parent: entityLayer, children: [] };
    const view = (id, x) => ({ furnitureId: id, x, parent: holder, art: { id } });
    holder.children.push(view(911, 300), view(912, 900), view(5, 310));
    entityLayer.children.push(holder, { label: 'other', children: [view(911, 0)] });
    const band = { x: 50, parent: entityLayer };
    const glowed = [];
    const said = [];
    const data = {};
    const engine = {
      entityLayer,
      player: { x: 500 },
      interactables: [{ worldItemId: 7, sprite: { x: 600, parent: band } }, { worldItemId: 8, sprite: { x: 0, parent: band } }],
      glowSprite: (s) => glowed.push(s),
      toast: (t) => said.push(t),
      setData: (k, v) => { data[k] = v; },
    };
    finderPointAt(engine, { kind: 'piece', label: 'Chair', ids: [911, 912] });
    assert.deepEqual(glowed.map((g) => g.id), [911, 912]);
    assert.deepEqual(said, ['Chair: to your left.']);
    assert.equal(data.finderPoint, 'piece:2:-100');
    finderPointAt(engine, { kind: 'stack', label: 'Cherry', ids: [7] });
    assert.equal(said.at(-1), 'Cherry: to your right.');
    assert.equal(data.finderPoint, 'stack:1:150');
    finderPointAt(engine, { kind: 'stack', label: 'Plank', ids: [99] });
    assert.equal(said.at(-1), 'Plank: in this room.');
    assert.equal(data.finderPoint, 'stack:0:');
  });
});

describe('#1529 the game side reads the save: rooms and their own stacks', () => {
  const rooms = [
    { zone: 'house', floor: 0, label: 'ground floor', here: true, decor: { placed: [
      { id: 1, classTsid: 'furniture_chair', x: 100, y: 579 },
      { id: 2, classTsid: 'bag_furniture_cabinet', x: 300, y: 579, contents: [] },
    ] } },
    { zone: 'house', floor: 1, label: 'second floor', here: false, decor: { placed: [{ id: 3, classTsid: 'furniture_chair', x: 100, y: 579 }] } },
    { zone: 'tower', floor: 2, label: 'Workshop', here: false, decor: { placed: [] } },
    { zone: 'apartment', floor: 0, label: '', here: false, decor: { placed: [] } },
  ];
  const engine = (dropped) => ({
    droppedItems: dropped,
    packFinderEntries: () => ({ stacks: [], bags: [], rock: [] }),
    query(hook, arg) {
      if (hook === 'homeFinderRooms') return { rooms, storage: { furniture_chair: 2 } };
      if (hook === 'storageFinderPieces') return arg.filter((r) => r.classTsid.startsWith('bag_')).map((r) => ({ uid: r.id, x: r.x, kind: 'cabinet', label: 'Cabinet', icon: '', used: 0, capacity: 32, stacks: [] }));
      if (hook === 'storageFinderFurniture') return Object.keys(arg).map((cls) => ({ cls, label: { furniture_chair: 'Chair', cherry: 'Cherry', plank: 'Plank' }[cls] || cls, count: 1, icon: `${cls}.webp` }));
      return null;
    },
  });
  const dropped = { version: 1, nextId: 9, streets: {
    RH_HOME_INT: [{ id: 5, classTsid: 'cherry', count: 12, x: 400, y: 560, on: 1 }],
    RH_HOME_FLOOR_1: [{ id: 6, classTsid: 'plank', count: 4, x: 200, y: 560 }],
    RH_HOME_TOWER_2: [{ id: 7, classTsid: 'cherry', count: 2, x: 200, y: 560 }, { id: 8, classTsid: 'cherry', count: 0, x: 0, y: 0 }],
    RH_HOME_EXT: [{ id: 9, classTsid: 'cherry', count: 50, x: 200, y: 560 }],
  } };

  it('each room keeps its own stacks under its place key', () => {
    assert.deepEqual([{ zone: 'house', floor: 0 }, { zone: 'house', floor: 2 }, { zone: 'tower', floor: 3 }, { zone: 'apartment' }, { zone: 'treehouse' }, { zone: 'you' }].map(homeRoomKey),
      ['RH_HOME_INT', 'RH_HOME_FLOOR_2', 'RH_HOME_TOWER_3', 'RH_HOME_APT', 'RH_HOME_TREE', '']);
    const homes = src('js/features/homes-feature.js');
    assert.match(homes, /const TOWER_DROP_PREFIX = 'RH_HOME_TOWER_';/);
    assert.match(homes, /const HOUSE_FLOOR_DROP_PREFIX = 'RH_HOME_FLOOR_';/);
  });

  it('furniture in every room and what is set down there, never the storage pieces or the home street', () => {
    const before = JSON.stringify([rooms, dropped]);
    const data = finderData(engine(dropped));
    assert.equal(JSON.stringify([rooms, dropped]), before, 'reading moved nothing');
    const brief = data.home.map((t) => `${t.kind} ${t.label} x${t.count} @${t.zone}:${t.floor}${t.here ? ' here' : ''}`);
    assert.deepEqual(brief, [
      'piece Chair x1 @house:0 here',
      'stack Cherry x12 @house:0 here',
      'piece Chair x1 @house:1',
      'stack Plank x4 @house:1',
      'stack Cherry x2 @tower:2',
    ]);
    assert.equal(data.home[0].icon, 'furniture_chair.webp');
    assert.equal(data.home[0].floorLabel, 'ground floor');
    // The cabinet is a place of its own (the storage results), not a home thing too.
    assert.ok(data.places.some((p) => p.key === 'house:0:2'));
    assert.deepEqual(finderHomeItems(data.home, 'chair').map((r) => `${r.label} ${r.count} ${r.place.zone}:${r.place.floor}`), ['Chair 1 house:0', 'Chair 1 house:1']);
  });

  it('no home, no save of stacks: nothing to show, nothing thrown', () => {
    assert.deepEqual(finderData({ packFinderEntries: () => ({ stacks: [], bags: [], rock: [] }), query: () => null }).home, []);
    assert.equal(finderData(engine(null)).home.filter((t) => t.kind === 'stack').length, 0);
  });

  it('#1823 upgraded placed and stored furniture keeps its purchased upgrade art and name in Finder and Group Hall', () => {
    const upRooms = [
      { zone: 'house', floor: 0, label: 'ground floor', here: true, decor: { placed: [
        { id: 10, classTsid: 'furniture_tabledeco', upgradeId: '356', x: 300, y: 540 },
      ] } },
    ];
    const upEngine = {
      droppedItems: null,
      packFinderEntries: () => ({ stacks: [], bags: [], rock: [] }),
      query(hook, arg) {
        if (hook === 'homeFinderRooms') {
          return {
            rooms: upRooms,
            storage: { furniture_tabledeco: 2 },
            styles: { furniture_tabledeco: [{ upgradeId: '356' }] },
          };
        }
        if (hook === 'storageFinderPieces') return [];
        if (hook === 'storageFinderFurniture') {
          return Object.entries(arg).map(([cls, count]) => ({
            cls,
            label: cls === 'furniture_tabledeco' ? 'Tabletop Decoration' : cls,
            count,
            icon: `${cls}.webp`,
          }));
        }
        return null;
      },
    };
    const data = finderData(upEngine);
    const placedBowl = data.home.find((t) => t.id === 10);
    assert.equal(placedBowl.label, 'Firebog Fishbowl');
    assert.equal(placedBowl.alias, 'Tabletop Decoration');
    assert.match(placedBowl.icon, /furniture_tabledeco\/356@3x\.webp$/);
    const storedRows = data.stacks.filter((s) => s.place === 'store');
    assert.equal(storedRows.length, 2, 'splits stored upgraded fishbowl from plain tabletop decoration');
    const storedBowl = storedRows.find((s) => s.upgradeId === '356');
    const storedPlain = storedRows.find((s) => !s.upgradeId);
    assert.equal(storedBowl.label, 'Firebog Fishbowl');
    assert.equal(storedBowl.alias, 'Tabletop Decoration');
    assert.equal(storedBowl.count, 1);
    assert.match(storedBowl.icon, /furniture_tabledeco\/356@3x\.webp$/);
    assert.equal(storedPlain.label, 'Tabletop Decoration');
    assert.equal(storedPlain.count, 1);
    const hallSrc = src('js/features/group-hall-social-feature.js');
    assert.match(hallSrc, /pieceArt\(row\.classTsid, row\.upgradeId\)\?\.path \|\| iconOf\(row\.classTsid\)/);
  });
});

describe('#1529 the folded group: closed unless opened, kept on this device', () => {
  const store = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
  };
  it('closed by default; open and closed are kept; storage that throws or is missing keeps it closed', () => {
    const s = store();
    assert.equal(loadFinderHomeOpen(s), false);
    saveFinderHomeOpen(true, s);
    assert.equal(s.m.get(FINDER_HOME_KEY), 'on');
    assert.equal(loadFinderHomeOpen(s), true);
    saveFinderHomeOpen(false, s);
    assert.equal(loadFinderHomeOpen(s), false);
    const bad = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
    assert.equal(loadFinderHomeOpen(bad), false);
    assert.doesNotThrow(() => saveFinderHomeOpen(true, bad));
    assert.equal(loadFinderHomeOpen(null), false);
  });
  it('its words go in as text, and picking a thing in it is a storage result\'s pick (call 17)', () => {
    const win = src('js/ui/finder-window.js');
    const row = win.slice(win.indexOf('function homeRow('), win.indexOf('function setHomeOpen('));
    assert.doesNotMatch(row.replace('row.innerHTML = CHEVRON;', ''), /innerHTML/);
    assert.match(win, /onPick\(\{ thing: r\.home, place: r\.home\.place \}, \{ keys \}\)/);
  });
  it('the Finder still only looks: no pack, room or save changed, nothing sent', () => {
    for (const f of ['js/item-finder.js', 'js/ui/finder-window.js', 'js/features/item-finder-feature.js']) {
      assert.doesNotMatch(src(f), /addItem|removeItem|cabinetPut|cabinetTake|\.send\(|fetch\(|engine\.save|\.inv\b|droppedItemsChanged|pruneOwnGround|\.splice\(/, f);
    }
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('#1529 In your home, in the game', { skip: !chromium && 'no Playwright' }, () => {
  let server;
  let chrome;
  const errors = [];
  const HOMES = /from '\.\/(homes-feature\.js\?v=[0-9a-f]+)'/.exec(src('js/features/index.js'))?.[1];
  const SHOTS = process.env.FINDER_1529_SHOTS || '';

  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    server = await startServer({ root: pub });
    chrome = await openBrowser({ label: 'finder-home-1529', waitMs: 30 * 60_000 });
  });
  after(async () => {
    await chrome?.close();
    await server?.stop?.();
  });

  async function load() {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('groddle-play-device', 'qa-game'); } catch { /* no storage */ } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(20_000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&questoffer=off&hstip=0&fresh=1&resetgame=1&homedemo=interior&homefloordemo=built`);
    await page.waitForFunction(() => window.groddleItemFinder && window.groddlePack?.grant && document.querySelector('#game-root canvas')?.dataset.homeRoom === 'interior', null, { timeout: 60_000 });
    await page.waitForTimeout(1500);
    // Two chairs and a cabinet here, a chair upstairs, an armchair in furniture storage, cherries in the cabinet.
    await page.evaluate(async (file) => {
      const { homesFeature } = await import(`/js/features/${file}`);
      const st = homesFeature._state();
      const y = 579;
      st.houseDecor.placed.push({ id: 911, classTsid: 'furniture_chair', x: 300, y, upgradeId: '' });
      st.houseDecor.placed.push({ id: 912, classTsid: 'furniture_chair', x: 380, y, upgradeId: '' });
      st.houseDecor.placed.push({ id: 913, classTsid: 'bag_furniture_cabinet', x: 560, y, upgradeId: '', contents: [{ classTsid: 'cherry', count: 30 }, ...Array(31).fill(null)] });
      st.floors.upper[0]?.placed.push({ id: 914, classTsid: 'furniture_chair', x: 480, y, upgradeId: '' });
      st.houseDecor.storage.furniture_armchair = 1;
      window.homesQA = homesFeature;
      await window.groddleItemFinder.redrawRoom();
    }, HOMES);
    await page.waitForFunction(() => !document.querySelector('#screen-transition')?.classList.contains('is-visible'));
    await page.waitForTimeout(800);
    return { ctx, page };
  }
  const data = (page, key) => page.evaluate((k) => document.querySelector('#game-root canvas').dataset[k] || '', key);
  const held = (page) => page.evaluate(() => JSON.stringify([window.groddlePack.layout(), window.homesQA._state().houseDecor, window.homesQA._state().floors.upper]));
  const homeRows = (page) => page.$$eval('[data-finder-thing]', (n) => n.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));

  it('closed with its count under storage; a click opens it and it stays open; Enter and Left close it; a row picked points or offers the trip; it moves nothing', { timeout: 240_000 }, async () => {
    const { ctx, page } = await load();
    try {
      const before = await held(page);
      await page.keyboard.press('Shift+F');
      await page.locator('[data-finder-input]').fill('chair');
      const fold = page.locator('[data-finder-fold]');
      await fold.waitFor();
      assert.equal(await fold.innerText(), 'In your home (2)');
      assert.equal(await fold.getAttribute('aria-expanded'), 'false');
      assert.equal(await page.locator('[data-finder-thing]').count(), 0, 'closed by default');
      assert.match(await page.locator('[data-finder-row="0"]').innerText(), /Armchair[\s\S]*Furniture storage/, 'storage first');
      assert.equal(await data(page, 'finderHome'), 'closed:2');
      if (SHOTS) await page.locator('[data-finder]').screenshot({ path: `${SHOTS}/finder-home-1529-closed.png` });

      await fold.click();
      assert.equal(await fold.getAttribute('aria-expanded'), 'true');
      const chairsHere = await page.evaluate(() => window.homesQA._state().houseDecor.placed.filter((r) => r.classTsid === 'furniture_chair').length);
      assert.ok(chairsHere >= 2);
      assert.deepEqual(await homeRows(page), [`Chair House, ground floor · in this room ${chairsHere}`, 'Chair House, second floor 1']);
      assert.equal(await page.evaluate((k) => localStorage.getItem(k), FINDER_HOME_KEY), 'on');
      assert.equal(await page.locator('[data-finder-shade]').isHidden(), false, 'opening it keeps the window');
      if (SHOTS) await page.locator('[data-finder]').screenshot({ path: `${SHOTS}/finder-home-1529-open.png` });

      // Call 17: a thing in the room you stand in is pointed at, as a display box is: every one glows, a line says which way.
      await page.locator('[data-finder-thing]').first().click();
      assert.equal(await page.locator('[data-finder-shade]').isHidden(), true, 'the window closes');
      assert.match(await data(page, 'finderPoint'), new RegExp(`^piece:${chairsHere}:-?\\d+$`), 'each chair here found and lit');
      assert.equal(await page.evaluate(() => document.querySelector('.hst-slot')), null, 'no cabinet opened');

      // One in another room: the trip card a storage result there gets, by the keys too.
      await page.keyboard.press('Shift+F');
      await page.locator('[data-finder-input]').fill('chair');
      const upstairs = Number(await page.locator('[data-finder-thing]').nth(1).getAttribute('data-finder-row'));
      for (let i = 0; i < upstairs; i += 1) await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      const way = page.locator('[data-finder-way]');
      await way.waitFor();
      assert.match(await way.innerText(), /Chair x1[\s\S]*House, second floor/);
      assert.equal(await page.locator('[data-finder-go]').innerText(), 'Go to the second floor');
      assert.equal(await page.locator('[data-finder-look]').count(), 0, 'nothing to look inside');
      assert.equal(await data(page, 'finderPicked'), 'furniture_chair@home:house:1');
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/finder-home-1529-trip.png` });
      await page.locator('[data-finder-shut]').click();
      assert.equal(await held(page), before, 'picking moved nothing');

      // Kept open the next time; the keys close and open it from its row.
      await page.keyboard.press('Shift+F');
      await page.locator('[data-finder-input]').fill('chair');
      assert.equal(await page.locator('[data-finder-thing]').count(), 2, 'kept open');
      const foldAt = Number(await fold.getAttribute('data-finder-row'));
      for (let i = 0; i < foldAt; i += 1) await page.keyboard.press('ArrowDown');
      assert.equal(await data(page, 'finderActive'), `${foldAt}:0`);
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.locator('[data-finder-thing]').count(), 0, 'Left closes it');
      assert.equal(await page.evaluate((k) => localStorage.getItem(k), FINDER_HOME_KEY), 'off');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('[data-finder-thing]').count(), 2, 'Enter opens it');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator('[data-finder-thing]').count(), 0, 'and closes it');

      // Nothing in storage by that name, but at home: the line says so and the group still shows, closed.
      await page.locator('[data-finder-input]').fill('chai');
      await page.evaluate(() => { delete window.homesQA._state().houseDecor.storage.furniture_armchair; });
      await page.keyboard.press('Escape');
      await page.keyboard.press('Shift+F');
      await page.locator('[data-finder-input]').fill('chair');
      assert.equal(await data(page, 'finderRows'), '0');
      assert.match(await page.locator('.finder-none').innerText(), /^Nothing called “chair” in storage\.$/);
      assert.equal(await fold.innerText(), 'In your home (2)');
      assert.equal(await data(page, 'finderActive'), '0:0', 'the folded row is the lit one');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('[data-finder-thing]').count(), 2, 'Right opens it');
      await page.keyboard.press('Escape');

      await page.evaluate(() => { window.homesQA._state().houseDecor.storage.furniture_armchair = 1; });
      assert.equal(await held(page), before, 'the search moved nothing');

      // Go: the trip upstairs, and there the chair is pointed at.
      await page.keyboard.press('Shift+F');
      await page.locator('[data-finder-input]').fill('chair');
      await page.locator('[data-finder-thing]').nth(1).click();
      await page.locator('[data-finder-go]').click();
      await page.waitForFunction(() => document.querySelector('#game-root canvas').dataset.finderTrip === 'went:home:house:1|piece|furniture_chair|chair', null, { timeout: 30_000 });
      await page.waitForFunction(() => /^piece:1:/.test(document.querySelector('#game-root canvas').dataset.finderPoint || '') , null, { timeout: 15_000 });
      assert.equal(await held(page), before, 'the trip moved nothing');
    } finally { await ctx.close(); }
  });

  it('no page errors', () => { assert.deepEqual(errors, []); });
});

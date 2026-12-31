/**
 * Inside a model home of your own (own-a-model-home, ours; js/model-home-scene.js, features/homes-feature.js). The rules in
 * node; then the real page in Chrome (&homemodel=both, an address no player has): in, up and down every stair, a piece on
 * every floor, a garden on the roof, a Piggy in the pen, a reload in the bedroom, the other home untouched.
 *
 * Run: GRODDLE_BROWSER_LOCK=<lock> node --test tests/model-home-inside.test.js   (GRODDLE_SHOTS=<dir> keeps pictures)
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, 'public', rel), 'utf8');
const keyed = (from, name) => {
  const m = new RegExp(`${name.replace(/[.]/g, '\\.')}\\?v=[0-9a-f]+`).exec(read(`js/${from}`));
  assert.ok(m, `${from} imports ${name}`);
  return m[0];
};
const fetchBefore = globalThis.fetch;
let online = true;
globalThis.fetch = async (url) => {
  if (!online) throw new Error('no connection');
  const body = read(String(url).split('?')[0].replace(/^.*?assets\//, 'assets/'));
  return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
};
after(() => { globalThis.fetch = fetchBefore; });

const S = await import(`../public/js/${keyed('features/homes-feature.js', 'model-home-scene.js')}`);
const { homesFeature } = await import(`../public/js/features/${keyed('features/index.js', 'homes-feature.js')}`);
const { homeNightScope } = await import(`../public/js/${keyed('features/homes-feature.js', 'home-night.js')}`);
const AT = { street: 'GQRAM1100BLOCK1', lot: 1116, room: 1, label: '1116 Alakol Estates' };
const engineOf = (more = {}) => ({ setData() {}, save() {}, toast() {}, param: () => null, query: () => null, streetSlot: () => ({}), homeContext: () => ({ owned: true }), droppedItems: { streets: {} }, inv: {}, ...more });

describe('where you are in one', () => {
  it('the address decides the layout, whatever the saved row says; a home with no number or no layout is none', () => {
    assert.deepEqual(S.normalizeModelAt({ ...AT, layout: 'alakol-medium' }), { street: AT.street, lot: 1116, room: 1, layout: 'alakol-large', label: AT.label, hall: 'Alakol Estates, 1100 block' });
    assert.equal(S.normalizeModelAt({ ...AT, room: 0 }), null, 'its rooms are numbered from 1');
    assert.equal(S.normalizeModelAt({ ...AT, room: 100 }), null);
    assert.equal(S.normalizeModelAt({ ...AT, street: 'GNOWHERE' }), null);
    assert.equal(S.normalizeModelAt({ ...AT, x: '5', y: 6 }).x, undefined, 'a spot is two numbers');
    assert.equal(S.normalizeModelAt({ ...AT, x: 3600.4, y: 407 }).x, 3600);
  });

  it('its file is asked for once; one that can\'t be had is no error, and is asked for again', async () => {
    online = false;
    const warn = console.warn;
    console.warn = () => {};
    assert.equal(await S.loadModelHome('alakol-medium', { fetchImpl: globalThis.fetch }), null);
    console.warn = warn;
    online = true;
    let asked = 0;
    const count = (u) => { asked += 1; return globalThis.fetch(u); };
    const [a, b] = await Promise.all([S.loadModelHome('alakol-medium', { fetchImpl: count }), S.loadModelHome('alakol-medium', { fetchImpl: count })]);
    assert.ok(a && a === b);
    assert.equal(asked, 1);
    assert.equal(await S.loadModelHome('../streets/index'), null);
    assert.equal(S.isModelHomeFile({ home: { layout: 'alakol-large' } }, 'alakol-large'), false);
  });

  for (const layout of ['alakol-large', 'alakol-medium']) {
    it(`${layout}: each stair says which way and where, and sets you on a floor; the front door sets you inside`, async () => {
      const file = await S.loadModelHome(layout);
      const { home } = file;
      const lines = file.platforms.map((p) => ({ ...p, x1: p.x1 - file.bounds.l, x2: p.x2 - file.bounds.l, y1: p.y1 - file.bounds.t, y2: p.y2 - file.bounds.t }));
      for (const s of home.stairs) {
        const w = S.stairWords(home, s);
        assert.equal(w.up, s.toY < s.y);
        assert.match(w.tip, w.up ? /^Up to the [A-Z]/ : /^Down to the [A-Za-z]/);
        assert.ok(Math.abs(S.modelStand(file, lines, s.toX, s.toY).y - s.toY) <= 2, `${s.id} ends on a floor`);
      }
      assert.ok(home.stairs.some((s) => S.stairWords(home, s).tip === 'Down to the yard'));
      const inside = S.modelArrival(home);
      assert.ok(inside.x < home.entry.x && Math.abs(S.modelStand(file, lines, inside.x, inside.y).y - inside.y) <= 2);
      // A fall, or a spot with no height, is the lowest floor there; a spot over a floor is that floor.
      const deep = S.modelStand(file, lines, home.stairs[0].x);
      assert.equal(deep.y, Math.max(...lines.filter((p) => p.pc_perm !== 1 && p.x1 <= deep.x && p.x2 >= deep.x).map((p) => p.y1 + ((p.y2 - p.y1) * (deep.x - p.x1)) / (p.x2 - p.x1))));
    });

    it(`${layout}: snow falls in the yard and never in a room; its rooms are lit at night as its show home's are`, async () => {
      const file = await S.loadModelHome(layout);
      const { home } = file;
      const open = S.modelHomeSnowRects(home);
      for (const r of home.rooms.filter((x) => !x.outdoors && x.ceiling)) assert.equal(S.underOpenAir(open, (r.l + r.r) / 2, r.floor - 40), false, r.id);
      for (const g of home.gardens) assert.equal(S.underOpenAir(open, g.x, g.y - 20), true, `${g.id} is out of doors`);
      const scope = homeNightScope({ tsid: 'RH_HOME_MODEL_1', homePlace: 'street' }, { inside: S.modelNightInside(home) });
      assert.equal(scope.airy, true);
      assert.equal(scope.polys.length, home.night.rooms.length);
      assert.equal(homeNightScope({ tsid: 'RH_HOME_EXT', homePlace: 'street' }, {}), null, 'a home street stays as it was');
      assert.deepEqual(S.modelShotFrame(home), { x: 0, y: 0, w: home.size[0], h: home.size[1] });
      const walls = S.modelHomeBarriers(file);
      assert.equal(walls.length, file.barriers.length);
      assert.ok(walls.every((w) => w.x >= 0 && w.x <= home.width && w.y >= 0));
    });
  }
});

describe('kept in the save', () => {
  /** What its owner set out: all but the closet the house came with (js/estate-closet.js). */
  const own = (placed) => placed.filter((p) => p.classTsid !== 'bag_cabinet_estate');
  const chair = (id, x, y) => ({ id, classTsid: 'furniture_chair', slot: 'floor', x, y, upgradeId: '', plat: 'chair' });
  const slice = () => ({ modelRooms: { 1: { layout: 'alakol-large', placed: [chair(4, 3700, 400)], nextId: 5 }, 2: { layout: 'alakol-medium', placed: [chair(9, 2500, 460)], nextId: 10 } } });

  it('each home by its number with its layout and garden, loaded and saved again the same; two share nothing', () => {
    homesFeature.restore(slice(), engineOf());
    const saved = homesFeature.save();
    assert.deepEqual(Object.entries(saved.modelRooms).map(([n, r]) => [n, r.layout, own(r.placed).map((p) => p.id), r.yard.homeRoom]), [['1', 'alakol-large', [4], 1], ['2', 'alakol-medium', [9], 2]]);
    assert.equal(saved.modelRooms[1].storage, undefined, 'the Furniture tab is the house\'s');
    homesFeature.restore(JSON.parse(JSON.stringify(saved)), engineOf());
    const again = homesFeature.save();
    assert.deepEqual(JSON.parse(JSON.stringify(again.modelRooms)), JSON.parse(JSON.stringify(saved.modelRooms)));
    const [a, b] = [1, 2].map((n) => homesFeature._state().roomParts('model', n));
    assert.notEqual(a.cult, b.cult);
    a.decor.placed.length = 0;
    assert.equal(own(b.decor.placed).length, 1);
    assert.equal(a.decor.storage, b.decor.storage, 'the Furniture tab is one for every home');
  });

  it('a row this game can\'t read is kept as it came, never dropped or read as another home', () => {
    const odd = { layout: 'alakol-castle-2', placed: [chair(1, 5, 5)], new: { field: 1 } };
    homesFeature.restore({ modelRooms: { 3: odd, 1: slice().modelRooms[1] } }, engineOf());
    assert.deepEqual(homesFeature.save().modelRooms[3], odd);
    assert.equal(homesFeature._state().roomParts('model', 3), null);
  });

  it('a save from before them says nothing of them', () => {
    homesFeature.restore({ apartment: { placed: [] } }, engineOf());
    const out = homesFeature.save();
    assert.ok(!('modelRooms' in out) && !('modelAt' in out));
    assert.equal(homesFeature.homeSceneReady('interior', engineOf()), null, 'and no home waits for a file');
  });

  it('the last one given up is saved as none left, never left out (the site puts a missing name\'s rooms back, twice the furniture)', () => {
    const e = engineOf({ query: (h, spec) => (h === 'movingBoxPack' ? [{ items: spec.stacks }] : null) });
    homesFeature.restore({ modelRooms: { 1: slice().modelRooms[1] } }, e);
    assert.equal(homesFeature.homeModelGiveBack(e, { room: 1 }).ok, true);
    const saved = JSON.parse(JSON.stringify(homesFeature.save()));
    assert.deepEqual(saved.modelRooms, {});
    homesFeature.restore(saved, e);
    assert.deepEqual(homesFeature.save().modelRooms, {}, 'and after a reload');
    assert.equal(homesFeature._state().houseDecor.storage.furniture_chair, 1, 'one chair');
  });

  it('bought again within the day, its furniture goes back where it was, from the Furniture tab', async () => {
    const e = engineOf({ query: (h, spec) => (h === 'movingBoxPack' ? [{ items: spec.stacks }] : null) });
    await S.loadModelHome('alakol-large');
    homesFeature.restore(slice(), e);
    const spot = { street: AT.street, lot: AT.lot };
    const was = own(homesFeature._state().roomParts('model', 1).decor.placed).map(({ x, y, classTsid }) => ({ x, y, classTsid }));
    assert.equal(homesFeature.homeModelGiveBack(e, { room: 1, keep: { ...spot, settings: { showName: false } } }).ok, true);
    assert.equal(homesFeature._state().houseDecor.storage.furniture_chair, 1);
    assert.equal(homesFeature.homeBuybackRestore(e, { kind: 'model', ...spot, lot: 1138, room: 1 }), null, 'another home is not that one');
    homesFeature.restore(slice(), e);
    homesFeature.homeModelGiveBack(e, { room: 1, keep: { ...spot, settings: { showName: false } } });
    assert.deepEqual(homesFeature.homeBuybackRestore(e, { kind: 'model', ...spot, room: 1 }).settings, { showName: false });
    for (let i = 0; i < 100 && !own(homesFeature._state().roomParts('model', 1)?.decor.placed || []).length; i += 1) await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual(own(homesFeature._state().roomParts('model', 1).decor.placed).map(({ x, y, classTsid }) => ({ x, y, classTsid })), was);
    assert.ok(!homesFeature._state().houseDecor.storage.furniture_chair, 'taken from the tab, none made');
  });
});

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome', { skip: !chromium && 'no Playwright' }, () => {
  const h = { errors: [] };
  const shots = process.env.GRODDLE_SHOTS || '';
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
    h.chrome = await openBrowser({ label: 'model-home-inside', waitMs: 30 * 60_000 });
    h.ctx = await h.chrome.browser.newContext({ viewport: { width: 1352, height: 802 } });
    h.page = await h.ctx.newPage();
    h.page.on('pageerror', (e) => h.errors.push(e.message));
  });
  after(async () => {
    await h.ctx?.close().catch(() => {});
    await h.chrome?.close();
    await h.server?.stop();
  });

  it('walk it, furnish every floor, plant the roof, keep a Piggy, reload in the bedroom, and the other home is as it was', { timeout: 150_000 }, async () => {
    const { page } = h;
    const base = `http://127.0.0.1:${h.server.address().port}/play/?autostart=1&questoffer=off&hstip=0&awardautoclose=1&timedemo=day`;
    const ready = async ({ cards = true } = {}) => {
      await page.waitForFunction(() => document.querySelector('canvas')?.dataset.homePlace === 'model' && globalThis.groddleQA && globalThis.groddleHomeArrange, null, { timeout: 60_000 });
      // A new character's cards take the keys while they stand; a reload's may wait for a click, and only where you stand is asked.
      if (cards) await page.waitForFunction(() => ![...document.querySelectorAll('.award-screen')].some((e) => e.getClientRects().length), null, { timeout: 30_000 });
      await page.waitForTimeout(800);
    };
    const spot = () => page.evaluate(() => { const p = globalThis.groddleQA.snapshot().player; return { x: Math.round(p.x), y: Math.round(p.y) }; });
    const at = (x, y) => page.evaluate(([a, b]) => globalThis.groddleQA.placeAvatar(a, b), [x, y]);
    const data = (k) => page.evaluate((n) => document.querySelector('canvas').dataset[n], k);
    const shot = (name) => (shots ? page.screenshot({ path: join(shots, `${name}.png`) }) : null);
    await page.goto(`${base}&fresh=1&resetgame=1&homedemo=interior&homemodel=both&nudgery=3`, { timeout: 60_000 });
    await ready();
    assert.deepEqual(await spot(), { x: 4375, y: 912 }, 'just inside the front door');
    assert.match(await data('homeModel'), /^1:alakol-large:/);

    // Every stair, by Enter, as a street's.
    const { stairs } = JSON.parse(read('assets/home-interiors/alakol-large.json')).home;
    for (const s of stairs) {
      await at(s.x, s.y);
      await page.waitForTimeout(800); // a second press at once is the same press (action-timing WAY_AGAIN_MS)
      await page.keyboard.press('Enter');
      await page.waitForFunction((id) => document.querySelector('canvas').dataset.homeModelStairs?.startsWith(id), `${s.id}>`, { timeout: 8000 });
      const p = await spot();
      assert.ok(Math.abs(p.x - s.toX) <= 3 && Math.abs(p.y - s.toY) <= 6, `${s.id}: ${JSON.stringify(p)}`);
    }

    // A piece on every floor, Pack, Furniture and (the home has a roof to plant, W438) Roof beds the tabs.
    await page.click('#homes-decorate-btn');
    await page.waitForTimeout(600);
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.hb-tray [role=tab], .hb-tray .hb-tab')].map((b) => b.textContent.trim())), ['Pack', 'Furniture', 'Roof beds']);
    const put = (...a) => page.evaluate((p) => { const r = globalThis.groddleHomeArrange('place', ...p); return r?.id ? { x: r.x, y: r.y } : null; }, a);
    for (const [cls, x, y, floor] of [['furniture_sofa', 2700, 912, 912], ['furniture_bookshelf', 3650, 912, 912], ['furniture_bed', 3700, 407, 407], ['furniture_chair', 2600, 446, 446], ['furniture_chair', 2120, 912, 912]]) {
      const r = await put(cls, x, y);
      if (cls === 'furniture_bookshelf' && !r) continue; // not every save's catalog has one
      assert.ok(r && Math.abs(r.y - floor) <= 65, `${cls} on the floor at ${floor}: ${JSON.stringify(r)}`);
    }
    await shot('inside-decorate');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);

    // The roof's bed and the yard under it are two spots; a Piggy set free indoors is in the pen.
    const { roof, other } = await page.evaluate(async () => {
      const { feature, engine, saved } = globalThis.groddleModelHome;
      engine.pc.imagination = 9000;
      engine.inv.hogtied_piggy = 1;
      const before = JSON.stringify(saved()[2]);
      const planted = feature.cultivateAt('proto_crop_garden_small', 2898, engine);
      await new Promise((r) => setTimeout(r, 900));
      engine.runPackVerb('hogtied_piggy', 'release');
      return { roof: planted, other: before };
    });
    assert.equal(roof.ok, true, JSON.stringify(roof));
    await page.waitForTimeout(600);
    const pig = await page.evaluate(() => globalThis.groddleModelHome.engine.interactables.filter((t) => t.classId === 'npc_piggy').map((t) => [t.sprite.x, t.sprite.y]));
    assert.ok(pig.length === 1 && pig[0][0] >= 30 && pig[0][0] <= 665 && Math.abs(pig[0][1] - 1288) <= 2, JSON.stringify(pig));

    await at(3700, 407);
    await page.waitForTimeout(400);
    await page.evaluate(() => globalThis.groddleModelHome.engine.save());
    await page.waitForTimeout(1200);
    await page.goto(`${base}&homemodel=both`, { timeout: 60_000 });
    await ready({ cards: false });
    const back = await spot();
    assert.ok(Math.abs(back.x - 3700) <= 4 && Math.abs(back.y - 407) <= 3, `in the bedroom again: ${JSON.stringify(back)}`);
    assert.ok(Number(await data('homeModelPieces')) >= 4);
    await shot('inside-reload');
    const kept = await page.evaluate(() => globalThis.groddleModelHome.saved());
    assert.equal(JSON.stringify(kept[2]), other, 'the other home is byte for byte as it was');
    assert.equal(kept[1].yard.items.length, 2);
    assert.deepEqual(h.errors, []);
  });
});

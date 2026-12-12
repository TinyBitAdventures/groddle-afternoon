/**
 * An occasion banner on a held treehouse (Austin 2026-12-07, a player's birthday: "a banner over it that says Happy
 * Birthday Flask"). An administrator holds the lot and sets the words on the site (src/LotBanners.php, the option
 * groddle_lot_banners); the block answer carries them as the lot's `banner` (src/Quarter.php), and the game paints
 * them on the treehouse's plank in place of the owner's name and uses them as the door's hint. Never written in the
 * client; a hidden owner stays hidden. js/treehouse-name-plank.js plankBanner, features/treehouse-feature.js.
 *
 * Run: node --test tests/treehouse-banner.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

/** A Text that measures itself: Nunito 700 is about 0.62 em a letter (a W about 0.95), lines 1.3 em. */
class MeasuredText extends Display {
  constructor(o = {}) {
    super();
    this.text = String(o.text ?? '');
    const size = Number(o.style?.fontSize) || 14;
    const lines = this.text.split('\n');
    const em = (s) => [...s].reduce((n, c) => n + (c === 'W' || c === 'M' ? 0.95 : c === ' ' ? 0.28 : 0.62), 0);
    this.width = Math.max(...lines.map(em)) * size;
    this.height = lines.length * size * 1.3;
    const self = this;
    this.scale = { x: 1, y: 1, set(a, b = a) { this.x = a; this.y = b; self.width *= a; self.height *= b; } };
  }
}
class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeTexSprite, Text: MeasuredText, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null };
const root = join(import.meta.dirname, '..');
const fetchBefore = globalThis.fetch;
globalThis.fetch = async (url) => {
  const path = String(url).split('?')[0].replace(/^.*?assets\//, 'assets/');
  try {
    const body = readFileSync(join(root, 'public', path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404, json: async () => null, text: async () => '' };
  }
};
after(() => {
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
  globalThis.fetch = fetchBefore;
});

const { TREEHOUSE_BLOCKS } = await import('../public/js/treehouse.js?v=524d63b9');
const { treehouseFeature, resetTreehouseForTests, _treehouseOnline } = await import('../public/js/features/treehouse-feature.js?v=35881a3b');
const { LISTING_DAY_MS, LISTING_EPOCH_MS } = await import('../public/js/treehouse-listing.js?v=8b7aec65');

const BLOCK = TREEHOUSE_BLOCKS[0].tsid;
const QUARTER = JSON.parse(readFileSync(join(root, 'public/assets/streets', `${BLOCK}.json`), 'utf8'));
const settle = () => new Promise((r) => setTimeout(r, 0));
const NOW = LISTING_EPOCH_MS + 38750 * LISTING_DAY_MS + 1000;
const realNow = Date.now;

function streetEngine(mode = 'solo') {
  const targets = new Set();
  const log = { toasts: [], data: {}, queries: [] };
  return {
    log, targets, mode, started: true, PIXI: testPixi, entityLayer: new Display(), street: QUARTER,
    player: { x: 0, y: 0 }, pc: { currants: 5000 },
    param: () => null,
    setData: (k, v) => { log.data[k] = v; },
    save() {}, toast: (t) => log.toasts.push(t), pushActivity() {}, playSound() {},
    busy: () => false, acting: () => false,
    homeContext: () => ({ inHome: false, owned: true }),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: () => null,
  };
}
const doorOf = (engine, lot) => [...engine.targets].find((t) => t.classId === 'treehouse_door' && t.state.lot === lot);
const planks = (engine) => engine.entityLayer.children.filter((c) => c.treehousePlank === true && !c.destroyed);
const nameVerb = (engine, lot) => treehouseFeature.verbsFor(doorOf(engine, lot), engine).find((v) => v.id === 'treehouse_name');

async function soloBlock(held, pc = {}) {
  const solo = streetEngine();
  Object.assign(solo.pc, pc);
  treehouseFeature.init(solo);
  treehouseFeature.restore({ v: 2, held }, solo);
  treehouseFeature.onStreetEnter(QUARTER, solo);
  await settle();
  return solo;
}

/** An online page: a fake realtime client (its handlers, emotes sent) and the site's block answer (a function: read each time). */
async function onlineBlock(answer, me) {
  const mp = streetEngine('multiplayer');
  const handlers = {};
  const emotes = [];
  const client = { me: { id: me }, on: (k, fn) => { handlers[k] = fn; return () => {}; }, owed: () => () => {}, send: () => true, emote: (e) => { emotes.push(e); } };
  mp.query = (hook) => (hook === 'realtimeClient' ? client : hook === 'ledgerReceipt' ? true : null);
  treehouseFeature.init(mp);
  treehouseFeature.restore(undefined, mp);
  const looks = [];
  const o = _treehouseOnline(mp);
  o.account = { quarter: async () => answer(), quarterLook: async (change) => { looks.push(change); return { status: 'saved' }; } };
  treehouseFeature.onStreetEnter(QUARTER, mp);
  for (let i = 0; i < 4; i++) await settle();
  return { mp, handlers, emotes, looks, overlay: async (e) => { handlers.overlay?.({ e, id: 99 }); for (let i = 0; i < 4; i++) await settle(); } };
}

const { TREEHOUSE_PLANK, plankBanner } = await import('../public/js/treehouse-name-plank.js?v=0a10fd7d');

const WORDS = 'Happy Birthday, flask!';
const block = (banner, extra = {}) => ({
  street: BLOCK,
  lots: [
    { lot: 1115, owner: { id: 9, name: 'Wandering Brambleby' }, showName: true },
    { lot: 1135, owner: { id: 1, name: null, hidden: true }, showName: false, ...(banner === undefined ? {} : { banner }), ...extra },
  ],
});
const everyText = (engine) => JSON.stringify([...engine.targets].map((t) => [t.label, t.subtitle, t.state])) + JSON.stringify(engine.log.data)
  + planks(engine).map((p) => p.children.map((c) => c.text || '').join('|')).join('|');

beforeEach(() => resetTreehouseForTests());

describe('an occasion banner from the block answer', () => {
  it('no banner in the answer: lot 1135 (a hidden owner) has no plank and the plain hint, as before', async () => {
    const { mp } = await onlineBlock(() => block(undefined), 30);
    assert.equal(mp.log.data.treehousePlanks, '1115:Wandering Brambleby');
    assert.equal(doorOf(mp, 1135).label, '1135 Doon Way Treehouses', 'the plain hint');
    assert.equal(planks(mp).length, 1);
  });

  it('the answer\'s banner is painted on 1135\'s plank and is its door\'s hint; the other lots keep theirs', async () => {
    const { mp } = await onlineBlock(() => block(WORDS), 30);
    assert.equal(mp.log.data.treehousePlanks, `1115:Wandering Brambleby|1135:${WORDS}`);
    const plank = planks(mp).find((p) => p.words === WORDS);
    assert.ok(plank, 'a plank with the banner');
    assert.equal(plank.lines, 2, 'two lines on the board');
    assert.ok(plank.boardW <= TREEHOUSE_PLANK.wMax);
    assert.equal(doorOf(mp, 1135).label, WORDS);
    assert.equal(doorOf(mp, 1135).subtitle, '', 'no "Owned by"');
    assert.equal(doorOf(mp, 1115).label, "Wandering Brambleby's treehouse");
  });

  it('the words come only from the answer: another banner, another plank; taken away, gone', async () => {
    let words = 'Happy Holidays, Groddle!';
    const { mp, handlers } = await onlineBlock(() => block(words), 30);
    assert.match(mp.log.data.treehousePlanks, /1135:Happy Holidays, Groddle!/);
    words = undefined;
    handlers['msg:quarter_lots']?.({ street: BLOCK });
    for (let i = 0; i < 6; i++) await settle();
    assert.equal(mp.log.data.treehousePlanks, '1115:Wandering Brambleby');
    const src = readFileSync(join(root, 'public/js/features/treehouse-feature.js'), 'utf8') + readFileSync(join(root, 'public/js/treehouse-name-plank.js'), 'utf8');
    assert.doesNotMatch(src, /flask|Happy Birthday/i, 'never written in the client');
  });

  it('a hidden owner stays hidden: the banner takes the plank and the hint, and no name is anywhere', async () => {
    const { mp } = await onlineBlock(() => block(WORDS), 30);
    const door = doorOf(mp, 1135);
    assert.deepEqual(door.state.owner, { id: 1, name: '', hidden: true });
    assert.equal(door.label, WORDS);
    assert.equal(door.subtitle, '');
    const text = everyText(mp);
    for (const t of ['Owned by', "'s treehouse\",\"\",{\"owned\":false,\"other\":true,\"sale\":false,\"lot\":1135"]) assert.ok(!text.includes(t), t);
  });

  it('the owner (the administrator) sees the banner on their own treehouse too', async () => {
    const { mp } = await onlineBlock(() => block(WORDS), 1);
    assert.match(mp.log.data.treehousePlanks, new RegExp(`1135:${WORDS}`));
  });

  it('plankBanner: plain words only, folded and cut to 40; markup stays text (PIXI.Text draws no HTML)', () => {
    assert.equal(plankBanner(undefined), '');
    assert.equal(plankBanner(7), '');
    assert.equal(plankBanner('  Happy\n\tBirthday,\u0000 flask!  '), 'Happy Birthday, flask!');
    assert.equal(plankBanner('<b>"Hi"</b> & \'yo\''), '<b>"Hi"</b> & \'yo\'');
    assert.equal([...plankBanner('x'.repeat(60))].length, TREEHOUSE_PLANK.bannerMax);
    assert.equal(TREEHOUSE_PLANK.bannerMax, 40, 'the site\'s LotBanners::MAX');
  });
});

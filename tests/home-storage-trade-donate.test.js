/**
 * Furniture in home storage offered beside the pack: in the trade window (js/features/trade-feature.js) and to a
 * shrine (js/shrines.js). A piece offered has left storage; every way a trade ends moves it exactly once.
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { storedGoods, takeStored } from '../public/js/home-decor.js?v=2dc34e8d';
import { normalizeSlice, splitFromHome, TRADE_TEXT } from '../public/js/trade.js?v=eccf9fc7';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';
import { ensureFurnitureItems } from '../public/js/features/homes-feature.js?v=525d29bd';
import * as S from '../public/js/shrines.js?v=6efd0c3e';

const table = JSON.parse(readFileSync(join(import.meta.dirname, '../public/assets/content/trade-items.json'), 'utf8'));
const DOOR = 'furniture_door';
const BENCH = 'furniture_bench';

describe('what storage offers', () => {
  it('counts plain pieces apart from styled ones, and takes only plain ones', () => {
    const state = { storage: { [BENCH]: 3, [DOOR]: 1 }, styles: { [BENCH]: [{ upgradeId: '629' }] } };
    assert.deepEqual(storedGoods(state), { [BENCH]: { plain: 2, styled: 1 }, [DOOR]: { plain: 1, styled: 0 } });
    assert.equal(takeStored(state, BENCH, 3), false);
    assert.equal(state.storage[BENCH], 3);
    assert.equal(takeStored(state, BENCH, 2), true);
    assert.deepEqual(state.styles[BENCH], [{ upgradeId: '629' }]);
    assert.equal(takeStored(state, BENCH, 1), false, 'the styled one stays');
    assert.equal(takeStored(state, DOOR, 1), true);
    assert.equal(DOOR in state.storage, false);
    for (const n of [0, -1, NaN]) assert.equal(takeStored(state, BENCH, n), false);
  });

  it('never the pieces that come with the home, nor anything that is not furniture', () => {
    assert.deepEqual(storedGoods({ storage: { furniture_light_switch: 1, furniture_house_radio: 1, glitchmas_tree: 2, apple: 4 } }), {});
    assert.deepEqual(storedGoods(null), {});
  });

  it('splits an offer: picked from storage first, then the pack, then storage', () => {
    assert.deepEqual(splitFromHome(2, { pack: 1, home: 2 }), { pack: 1, home: 1 });
    assert.deepEqual(splitFromHome(2, { pack: 5, home: 2, picked: 1 }), { pack: 1, home: 1 });
    assert.equal(splitFromHome(4, { pack: 1, home: 2 }), null);
  });

  it('a saved hold keeps how many came from home, never more than it holds', () => {
    const hold = { trade: 'k-1', with: { id: 2, name: 'Bo' }, items: { [DOOR]: 1 }, currants: 0 };
    assert.deepEqual(normalizeSlice({ hold: { ...hold, home: { [DOOR]: 9, [BENCH]: 1 } } }).hold.home, { [DOOR]: 1 });
    assert.equal('home' in normalizeSlice({ hold }).hold, false);
  });
});

describe('giving stored furniture to a shrine', () => {
  const had = ITEM_CATALOG[DOOR];
  before(() => { ITEM_CATALOG[DOOR] = { label: 'Door', baseCost: 100, stackMax: 1 }; });
  after(() => { if (had) ITEM_CATALOG[DOOR] = had; else delete ITEM_CATALOG[DOOR]; });
  const pc = () => ({ mood: 50, xp: 0, imagination: 0 });
  const homeOf = (state) => ({ goods: storedGoods(state), take: (c, n) => takeStored(state, c, n) });

  it('lists it beside the pack; the pack\'s own goes first', () => {
    const state = S.createShrineState();
    const decor = { storage: { [DOOR]: 2 }, styles: {} };
    const inv = { [DOOR]: 1 };
    const stock = S.shrineStock(inv, storedGoods(decor));
    assert.equal(S.listShrineDonationOptions(state, 'alph', stock).find((r) => r.classTsid === DOOR).have, 3);
    assert.deepEqual(S.listShrineDonationOptions(state, 'alph', S.shrineStock({ sammich: 1 }, storedGoods(decor)), { pack: { sammich: 1 } }).map((r) => r.classTsid), ['sammich', DOOR], 'what the pack holds is listed first');
    assert.deepEqual(inv, { [DOOR]: 1 }, 'the pack itself is not touched by looking');
    const r = S.donateToShrine(state, 'alph', inv, pc(), DOOR, 2, { rng: () => 0.5, home: homeOf(decor) });
    assert.equal(r.ok, true);
    assert.deepEqual([inv[DOOR], decor.storage[DOOR]], [0, 1]);
  });

  it('gives nothing when storage changed under the window', () => {
    const state = S.createShrineState();
    const inv = { [DOOR]: 1 };
    const p = pc();
    const home = { goods: { [DOOR]: { plain: 1, styled: 0 } }, take: () => false };
    assert.equal(S.donateToShrine(state, 'alph', inv, p, DOOR, 2, { home }).ok, false);
    assert.deepEqual([inv[DOOR], p.xp, state.donations], [1, 0, 0]);
  });

  it('a shrine takes furniture, but not a cabinet (npc_shrine_*.js donate_to: no bags)', () => {
    ensureFurnitureItems();
    const state = S.createShrineState();
    const stock = S.shrineStock({}, { [DOOR]: { plain: 1, styled: 0 }, bag_furniture_sdb: { plain: 1, styled: 0 }, bag_furniture_refrigerator: { plain: 1, styled: 0 } });
    assert.deepEqual(S.listShrineDonationOptions(state, 'alph', stock).map((r) => r.classTsid), [DOOR]);
  });

  it('no home, no change; a styled piece is not in the list', () => {
    const inv = { apple: 1 };
    assert.equal(S.shrineStock(inv, null), inv);
    assert.deepEqual(S.shrineStock({}, { [BENCH]: { plain: 0, styled: 2 } }), {});
  });
});

class FakeEl {
  constructor(tag) { Object.assign(this, { tag, children: [], dataset: {}, style: {}, hidden: false, attrs: {}, listeners: {}, _text: '' }); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith('data-')) this.dataset[k.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  append(...kids) { this.children.push(...kids); }
  appendChild(kid) { this.children.push(kid); return kid; }
  prepend(...kids) { this.children.unshift(...kids); }
  replaceChildren(...kids) { this.children = kids; }
  addEventListener(k, fn) { (this.listeners[k] ||= []).push(fn); }
  click() { for (const fn of this.listeners.click || []) fn({ preventDefault() {}, stopPropagation() {} }); }
  set textContent(t) { this._text = String(t); this.children = []; }
  get textContent() { return this._text + this.children.map((c) => c.textContent ?? c.text ?? '').join(''); }
  all(out = []) { out.push(this); for (const c of this.children) c.all?.(out); return out; }
  contains(n) { return this.all().includes(n); }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  remove() {}
  focus() {}
}
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe('trading stored furniture', () => {
  const kept = {};
  let tradeFeature; let body; let client; let engine; let decor; let saves; let id = 0; let pages = 0;
  const none = { v: 0, items: [], currants: 0, accepted: false };

  before(() => {
    for (const k of ['document', 'fetch', 'groddleTrade']) kept[k] = globalThis[k];
  });
  after(() => {
    for (const [k, v] of Object.entries(kept)) { if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
  });

  /** A page: the same save (pack, storage, trade slice) can be loaded into a new one. */
  async function page({ inv = {}, storage = {}, styles = {}, slice, owned = true, hooks = true } = {}) {
    body = new FakeEl('body');
    globalThis.document = { createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body };
    globalThis.fetch = async () => ({ ok: true, json: async () => table });
    decor = { storage, styles };
    const sent = [];
    const handlers = {};
    client = {
      state: 'online', me: { id: 1, name: 'Ada' },
      on(k, fn) { (handlers[k] ||= []).push(fn); return () => {}; },
      emit(k, v) { for (const fn of handlers[k] || []) fn(v); },
      msg(m) { this.emit(`msg:${m.t}`, m); },
      send(t, m = {}) { sent.push({ t, ...m }); return true; },
      take(kind) { const out = sent.filter((m) => m.t === kind); sent.length = 0; return out; },
    };
    const home = {
      homeStoredFurniture: () => (owned ? storedGoods(decor) : null),
      homeTakeFurniture: (c, n) => owned && takeStored(decor, c, n),
      homeStoreFurniture: (counts) => {
        if (!owned) return 0;
        let n = 0;
        for (const [c, k] of Object.entries(counts)) { decor.storage[c] = (decor.storage[c] || 0) + k; n += k; }
        return n;
      },
    };
    saves = [];
    engine = {
      mode: 'multiplayer', started: true, inv, pc: { currants: 100 }, toolState: { condition: {} }, data: {},
      query: (hook, ...a) => (hook === 'realtimeClient' ? client : hooks && home[hook] ? home[hook](...a) : null),
      targetVerbs: () => [], setData(k, v) { this.data[k] = v; },
      save: () => saves.push(JSON.parse(JSON.stringify({ inv: engine.inv, storage: decor.storage, styles: decor.styles, slice: tradeFeature.save() }))),
      toast() {}, prompt() {}, pushActivity() {}, achievement() {}, updateHud() {}, playSound() {},
    };
    // A page is its own module: the trade window lives as long as it does.
    ({ tradeFeature } = await import(`../public/js/features/trade-feature.js?page=${(pages += 1)}`));
    tradeFeature.init(engine);
    tradeFeature.restore(slice, engine);
    tradeFeature.onTick(16, 0, engine);
    await wait(5);
    return globalThis.groddleTrade;
  }
  const chips = () => body.all().filter((n) => n.dataset?.tradeStorageItem);
  const begin = async (s) => {
    const trade = `h${(id += 1)}-1`;
    client.msg({ t: 'trade_open', trade, with: { id: 2, name: 'Bo' }, by: 1 });
    client.msg({ t: 'trade_state', trade, mine: none, theirs: none });
    await wait(5);
    return trade;
  };
  /** Doors anywhere this player has them: the pack, storage and the hold. */
  const doors = (s) => (engine.inv[DOOR] || 0) + (decor.storage[DOOR] || 0) + (s.hold?.items?.[DOOR] || 0);

  it('a click offers it: out of storage and into the hold, saved before the offer is sent', async () => {
    const s = await page({ storage: { [DOOR]: 1 } });
    await begin(s);
    assert.equal(chips().length, 1);
    chips()[0].click();
    await wait(300);
    assert.deepEqual(client.take('trade_offer')[0].items, [{ c: DOOR, n: 1 }]);
    assert.deepEqual([s.hold.items, s.hold.home], [{ [DOOR]: 1 }, { [DOOR]: 1 }]);
    assert.equal(DOOR in decor.storage, false, 'it can not be placed, donated or offered again');
    assert.equal(chips().length, 0);
    assert.deepEqual([saves[0].storage, saves[0].slice.hold.home], [{}, { [DOOR]: 1 }]);
    // Cancelled: back in storage, once.
    const trade = s.hold.trade;
    client.msg({ t: 'trade_cancel', trade, by: { id: 2, name: 'Bo' } });
    client.msg({ t: 'trade_cancel', trade, by: { id: 2, name: 'Bo' } });
    assert.deepEqual([decor.storage[DOOR], engine.inv[DOOR] || 0, s.hold], [1, 0, null]);
  });

  it('a click on the storage chip takes storage\'s own, with the same piece in the pack too', async () => {
    const s = await page({ inv: { [DOOR]: 1 }, storage: { [DOOR]: 1 } });
    await begin(s);
    chips()[0].click();
    await wait(300);
    assert.deepEqual([engine.inv[DOOR], decor.storage[DOOR] || 0, s.hold.home], [1, 0, { [DOOR]: 1 }]);
    // Taken out of the offer again: home only when the server answers it.
    s.editDraft({ items: [], currants: 0 });
    await wait(300);
    assert.equal(doors(s), 2);
    const v = client.take('trade_offer').at(-1).v;
    client.msg({ t: 'trade_state', trade: s.hold.trade, mine: { ...none, v }, theirs: none });
    assert.deepEqual([engine.inv[DOOR], decor.storage[DOOR]], [1, 1]);
    s.cancel();
    client.msg({ t: 'trade_cancel', trade: `h${id}-1` });
    assert.equal(doors(s), 2);
  });

  it('a refused offer goes back to storage', async () => {
    const s = await page({ storage: { [DOOR]: 1 } });
    const trade = await begin(s);
    chips()[0].click();
    await wait(300);
    const [o] = client.take('trade_offer');
    client.msg({ t: 'trade_state', trade, rejected: o.v, mine: none, theirs: none });
    assert.deepEqual([decor.storage[DOOR], doors(s)], [1, 1]);
    client.msg({ t: 'trade_cancel', trade });
    assert.deepEqual([decor.storage[DOOR], doors(s)], [1, 1]);
  });

  /** Offers the Door, then returns the save written before the offer went out. */
  async function offerThenReload() {
    const s = await page({ storage: { [DOOR]: 1 } });
    const trade = await begin(s);
    chips()[0].click();
    await wait(300);
    return { trade, save: saves[0] };
  }

  it('reloaded in the middle: a void puts it back in storage once', async () => {
    const { trade, save } = await offerThenReload();
    const s = await page(save);
    assert.equal(DOOR in decor.storage, false);
    client.emit('hello', { id: 1, name: 'Ada' });
    assert.deepEqual(client.take('trade_check'), [{ t: 'trade_check', trade }]);
    client.msg({ t: 'trade_void', trade });
    client.msg({ t: 'trade_void', trade });
    assert.deepEqual([decor.storage[DOOR], doors(s)], [1, 1]);
  });

  it('reloaded in the middle: a done takes it once, and a second done moves nothing', async () => {
    const { trade, save } = await offerThenReload();
    const s = await page(save);
    client.emit('hello', { id: 1, name: 'Ada' });
    const done = { t: 'trade_done', trade, with: { id: 2, name: 'Bo' }, gave: { items: [{ c: DOOR, n: 1 }], currants: 0 }, got: { items: [{ c: 'cherry', n: 2 }], currants: 0 } };
    client.msg(done);
    client.msg(done);
    assert.deepEqual([doors(s), engine.inv.cherry, s.hold], [0, 2, null]);
    client.msg({ t: 'trade_void', trade });
    assert.equal(doors(s), 0);
  });

  it('a done over a save from before the offer still takes it from storage', async () => {
    const s = await page({ storage: { [DOOR]: 1 } });
    client.msg({ t: 'trade_done', trade: 'h-old-1', with: { id: 2, name: 'Bo' }, gave: { items: [{ c: DOOR, n: 1 }], currants: 0 }, got: { items: [], currants: 0 } });
    assert.equal(doors(s), 0);
  });

  it('an older game\'s save of the hold (no home count) gives it back to the pack once', async () => {
    const { trade, save } = await offerThenReload();
    delete save.slice.hold.home;
    const s = await page(save);
    client.msg({ t: 'trade_void', trade });
    assert.deepEqual([engine.inv[DOOR], doors(s)], [1, 1]);
  });

  it('a home given up meanwhile: it comes back to the pack', async () => {
    const { trade, save } = await offerThenReload();
    const s = await page({ ...save, owned: false });
    client.msg({ t: 'trade_void', trade });
    assert.deepEqual([engine.inv[DOOR], doors(s)], [1, 1]);
  });

  it('a styled piece and an untradeable one stay home, with the reason', async () => {
    const s = await page({ storage: { [BENCH]: 1, furniture_chassis: 1 }, styles: { [BENCH]: [{ upgradeId: '629' }] } });
    await begin(s);
    for (const chip of chips()) { assert.equal(chip.attrs['aria-disabled'], 'true'); chip.click(); }
    assert.ok(s.lines().includes(TRADE_TEXT.styled));
    s.editDraft({ items: [{ c: BENCH, n: 1 }], currants: 0 });
    await wait(300);
    assert.equal(client.take('trade_offer').length, 0);
    assert.equal(decor.storage[BENCH], 1);
  });

  it('without a home (or a game that lacks the hooks) nothing is offered', async () => {
    for (const over of [{ owned: false }, { hooks: false }]) {
      const s = await page({ storage: { [DOOR]: 1 }, ...over });
      await begin(s);
      assert.equal(chips().length, 0);
      s.addFromPack(DOOR);
      assert.equal(s.lines().at(-1), TRADE_TEXT.notEnough);
    }
  });
});

describe('the site\'s ledger', { skip: skipWithoutSite || !HAS_PHP }, () => {
  const php = (args) => JSON.parse(String(execFileSync(PHP, ['-r', `
    foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    use Groddle\\Minn\\{Economy, LedgerMath};
    $in = json_decode(stream_get_contents(STDIN), true);
    $e = Economy::shared();
    $after = isset($in['gave']) ? LedgerMath::applyTrade($in['save'], $in['trade'], $in['gave'], $in['got']) : $in['save'];
    if (isset($in['twice'])) $after = LedgerMath::applyTrade($after, $in['trade'], $in['gave'], $in['got']);
    echo json_encode(['held' => LedgerMath::holdings($after, $e)['items'], 'state' => json_decode($after['playerState'])]);`], { input: JSON.stringify(args) })));
  const save = ({ inv = {}, storage = {}, hold = null }) => ({
    playerState: JSON.stringify({ version: 7, inventory: inv, player: { currants: 0, energy: 50, mood: 50, xp: 0 }, systems: { quests: {}, features: { trade: { hold, applied: [] }, homes: { decor: { storage, placed: [] } } } }, world: {}, savedAt: 1 }),
    droppedItems: '{"version":1,"nextId":3,"streets":{}}',
    location: '{"street":"GA5"}',
  });
  const goods = (items) => ({ items, currants: 0 });
  const hold = { trade: 't-1', with: { id: 2, name: 'Bo' }, items: { [DOOR]: 1 }, currants: 0, home: { [DOOR]: 1 } };

  it('counts a Door the same in storage, in the hold and in the pack', () => {
    for (const where of [{ storage: { [DOOR]: 1 } }, { hold }, { inv: { [DOOR]: 1 } }]) assert.equal(php({ save: save(where) }).held[DOOR], 1);
  });

  it('a settled trade leaves the giver once, from the hold or from an older save\'s storage, and reaches the other pack', () => {
    for (const where of [{ hold }, { storage: { [DOOR]: 1 } }]) {
      const r = php({ save: save(where), trade: 't-1', gave: goods({ [DOOR]: 1 }), got: goods({}), twice: 1 });
      assert.equal(r.held[DOOR] || 0, 0, JSON.stringify(where));
    }
    const got = php({ save: save({}), trade: 't-1', gave: goods({}), got: goods({ [DOOR]: 1 }), twice: 1 });
    assert.equal(got.state.inventory[DOOR], 1);
  });

  it('the pack goes first, and what is stored beside it stays', () => {
    const r = php({ save: save({ inv: { [DOOR]: 1 }, storage: { [DOOR]: 2 } }), trade: 't-1', gave: goods({ [DOOR]: 1 }), got: goods({}) });
    assert.deepEqual([r.state.inventory[DOOR], r.state.systems.features.homes.decor.storage[DOOR]], [0, 2]);
  });
});

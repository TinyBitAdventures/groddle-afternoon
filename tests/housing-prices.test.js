/**
 * Housing prices (Austin 2026-11-30, research/plans/housing-prices-2026-11-30.md: "Go with your
 * recommendations"): Quarter lots and apartments cost currants as Glitch's houses did, and selling
 * one back pays 80% of what was paid.
 * - The price source: each quarter's closest pol type in GameServerJS inc_data_pols_prod.js
 *   (js/quarter.js QUARTER_POL, APARTMENT_POL), written into every block's and floor's street JSON
 *   as `quarter.price` (tools/build-rebuilt-rooms.mjs, tools/build-tower-floors.mjs), the one place
 *   the game and the site read it.
 * - pols_canBuy no_money / pols_buyHouse "Not enough currants!" and pols_sellHouse factor 0.8.
 * - Solo: the save's purse pays and is paid; a short purse greys the verb with the familiar's line.
 * - Online: the server's answer carries the currants and the op; the purse follows once (ledgerReceipt).
 * - The site (src/Quarter.php) on a throwaway database (tests/fixtures/quarter/quarter-prices.php):
 *   a short claim refused and nothing written, the charge in the same transaction as the row, the
 *   same op twice, the refund, a lot held from when lots were free.
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/housing-prices.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import {
  APARTMENT_POL,
  QUARTERS,
  QUARTER_BLOCKS,
  QUARTER_POL,
  SNOW_HOME_POL,
  QUARTER_TEXT,
  APARTMENT_TEXT,
  SELL_BACK,
  judgeClaim,
  lotPrice,
  normalizeQuarterSlice,
  quarterTextFor,
  refusalText,
  sellBack,
} from '../public/js/quarter.js?v=73dca239';
import { quarterFeature, _quarterAnswered, _quarterState, _resetQuarter } from '../public/js/features/quarter-feature.js?v=de587712';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { Display, fakePixi } from './fake-scene.js';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const gsjs = join(root, '..', 'glitch-GameServerJS');
const street = (tsid) => JSON.parse(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
const BLOCK = 'GQRMM1100BLOCK1';
// Floor 2 (Austin 2026-12-12: floor 1 is kept for a coffee shop and sells nothing; SOON is that floor).
const FLOOR = 'GNV6ECKIS2V26JU'; // Sabudana Drama Towers, floor 2
const SOON = 'GNV6EBBIS2V2JB8'; // Sabudana Drama Towers, floor 1, Coming soon

/** inc_data_pols_prod.js pol_types by uid (the file read, not copied). */
function polTypes() {
  const src = readFileSync(join(gsjs, 'inc_data_pols_prod.js'), 'utf8');
  // eslint-disable-next-line no-new-func
  const { pol_types: types } = new Function(`${src}; return { pol_types, quarter_templates };`)();
  return Object.fromEntries(Object.values(types).map((t) => [t.uid, t]));
}

describe('the price source: each quarter at its closest Glitch pol type (inc_data_pols_prod.js)', { skip: !existsSync(gsjs) && 'no glitch-GameServerJS' }, () => {
  const pols = existsSync(gsjs) ? polTypes() : {};

  it('cites a pol type the file has, at its cost and label', () => {
    for (const pol of [QUARTER_POL, APARTMENT_POL]) {
      const t = pols[pol.uid];
      assert.ok(t, pol.uid);
      assert.equal(Number(t.cost), pol.price, pol.uid);
      assert.equal(t.label, pol.label, pol.uid);
    }
    assert.equal(QUARTER_POL.price, 4000);
    assert.equal(APARTMENT_POL.price, 1500);
  });

  it('a Groddle quarter lot: every pol type named for a quarter in Groddle (GF Quarter, GH) is 4,000', () => {
    const groddle = Object.values(pols).filter((t) => /^GF Quarter |^GH \d/.test(t.label));
    assert.equal(groddle.length, 13);
    assert.deepEqual([...new Set(groddle.map((t) => Number(t.cost)))], [QUARTER_POL.price]);
  });

  it('an apartment: Apartment 1 is the very door the floors draw (door_asset_apartment_pol)', () => {
    assert.equal(pols[APARTMENT_POL.uid].asset_name, 'door_asset_apartment_pol');
    const floor = street(FLOOR);
    assert.ok(floor.quarter.lots.every((l) => l.sprite === pols[APARTMENT_POL.uid].asset_name));
  });

  it('every block and floor carries its price and its pol type in its street JSON, and nothing else names one', () => {
    for (const q of QUARTERS) {
      if (q.kind === 'model') {
        for (const b of q.blocks) {
          const s = street(b.tsid);
          const want = b.pol?.price ?? b.price ?? (q.id === 'SF' ? SNOW_HOME_POL.price : undefined); // Snowfall Quarter: one price (Austin 2027-01-01)
          assert.equal(s.quarter.price, want, b.tsid);
          for (const spot of s.quarter.lots) assert.equal(lotPrice(s, spot.lot), want, `${b.tsid} ${spot.lot}`);
        }
        continue;
      }
      const want = q.style === 'apartment' ? APARTMENT_POL : QUARTER_POL;
      assert.equal(q.pol, want, q.id);
      for (const b of q.blocks) {
        const s = street(b.tsid);
        assert.equal(s.quarter.price, Number(pols[s.quarter.pol].cost), b.tsid);
        assert.equal(s.quarter.pol, want.uid, b.tsid);
        for (const spot of s.quarter.lots) assert.equal(lotPrice(s, spot.lot), want.price, `${b.tsid} ${spot.lot}`);
      }
    }
    assert.equal(QUARTER_BLOCKS.length, 31); // + Snowfall Quarter's 1100 and 1200 blocks (2027-01-01), + Gregarious Towers' floor 4 (2026-12-31), + Isalan Interval 1500 and Egret Taun Towers' three floors (2026-12-30), + Alakol Estates' 1200 and 2200 blocks (2026-12-29)
  });

  it('a lot\'s own price wins over the block\'s; a street with none is free', () => {
    const s = { quarter: { price: 4000, lots: [{ lot: 1105, price: 3500 }, { lot: 1115 }] } };
    assert.equal(lotPrice(s, 1105), 3500);
    assert.equal(lotPrice(s, 1115), 4000);
    assert.equal(lotPrice({ quarter: { lots: [{ lot: 1105 }] } }, 1105), 0);
    assert.equal(lotPrice(null, 1105), 0);
  });
});

describe('Glitch\'s buying and selling (GameServerJS)', { skip: !existsSync(gsjs) && 'no glitch-GameServerJS' }, () => {
  const pols = existsSync(gsjs) ? readFileSync(join(gsjs, 'locations/inc_pols.js'), 'utf8') : '';
  const houses = existsSync(gsjs) ? readFileSync(join(gsjs, 'players/inc_houses.js'), 'utf8') : '';

  it('selling back pays Math.floor(cost * 0.8) (pols_sellHouse)', () => {
    assert.match(pols, /factor = factor \? factor : 0\.8;/);
    assert.match(pols, /stats_add_currants\(Math\.floor\(this\.cost \* factor\)/);
    assert.equal(SELL_BACK, 0.8);
    for (const cost of [0, 1, 4, 1500, 3500, 3900, 4000, 4200, 15000, 50000]) assert.equal(sellBack(cost), Math.floor(cost * 0.8), cost);
    assert.equal(sellBack(4000), 3200);
    assert.equal(sellBack(1500), 1200);
  });

  it('the words: no_money, "Not enough currants!", has_other with sell and buy', () => {
    assert.match(pols, /pc\.sendActivity\('Not enough currants!'\)/);
    assert.equal(QUARTER_TEXT.notEnough, 'Not enough currants!');
    assert.ok(houses.includes('"This location is for sale for "+details.cost+" currants (more than you have right now!)"'));
    assert.equal(QUARTER_TEXT.noMoney(4000), 'This location is for sale for 4,000 currants (more than you have right now!)');
    assert.ok(houses.includes(QUARTER_TEXT.hasOther.replace('a Quarter lot', 'a location')), 'has_other word for word (inc_houses.js:344), the kind named (one of each)');
    assert.ok(houses.includes(APARTMENT_TEXT.hasOther.replace('an apartment', 'a location')));
    assert.ok(houses.includes("'Purchase location for '+details.cost+' currants'"));
    assert.equal(QUARTER_TEXT.claimTip(4000), 'Purchase location for 4,000 currants');
    assert.ok(houses.includes(`'${QUARTER_TEXT.buyNo}'`), 'Just walk away');
  });
});

describe('the claim rules with a purse (judgeClaim, refusalText)', () => {
  const lots = new Map();
  it('refuses a purse short of the price, after the lot and has_other (pols_canBuy order)', () => {
    assert.equal(judgeClaim({ lots, me: 7, lot: 1105, currants: 3999, price: 4000 }), 'currants');
    assert.equal(judgeClaim({ lots, me: 7, lot: 1105, currants: 4000, price: 4000 }), null);
    assert.equal(judgeClaim({ lots, me: 7, lot: 1105, mine: 1115, currants: 0, price: 4000 }), 'have');
    assert.equal(judgeClaim({ lots, me: 7, lot: 1105, currants: 0, price: 4000, hasHome: false }), 'currants');
    assert.equal(judgeClaim({ lots, me: 7, lot: 1105 }), null, 'no price: as before');
  });
  it('words a short purse with the price where known, else the purchase\'s own line', () => {
    assert.equal(refusalText('currants', BLOCK, { price: 4000 }), QUARTER_TEXT.noMoney(4000));
    assert.equal(refusalText('currants', BLOCK), 'Not enough currants!');
    assert.equal(quarterTextFor(FLOOR).buyAsk(1500), 'Buy this apartment for 1,500 currants?');
    assert.equal(quarterTextFor(BLOCK).buyAsk(4000), 'Buy this lot for 4,000 currants?');
    assert.equal(APARTMENT_TEXT.claimVerb, 'Buy this apartment');
    for (const t of [QUARTER_TEXT.sellTip(4000), QUARTER_TEXT.sellTip(0), QUARTER_TEXT.sellAsk('1105 X', 4000), QUARTER_TEXT.sellAsk('1105 X', 0), QUARTER_TEXT.claimed('1105 X', 4000), QUARTER_TEXT.released('1105 X', 3200)]) {
      assert.ok(!t.includes('—'), t);
      assert.ok(!/\bwe\b/i.test(t), t);
    }
    assert.equal(QUARTER_TEXT.sellTip(4000), 'Sell it back for 3,200 currants, 80% of the 4,000 you paid.');
  });
  it('a slice from before prices holds its lot free (paid 0)', () => {
    const none = { street: '', lot: 0, paid: 0 };
    assert.deepEqual(normalizeQuarterSlice({ lot: 1175 }), { lot: { street: BLOCK, lot: 1175, paid: 0 }, apartment: none });
    assert.deepEqual(normalizeQuarterSlice({ street: BLOCK, lot: 1175, paid: 4000 }), { lot: { street: BLOCK, lot: 1175, paid: 4000 }, apartment: none });
    // One of each (Austin 2026-11-30): the apartment under `apartment`; an old save's apartment at the top goes there.
    assert.deepEqual(normalizeQuarterSlice({ street: BLOCK, lot: 1175, apartment: { street: FLOOR, lot: 210, paid: 1500 } }), { lot: { street: BLOCK, lot: 1175, paid: 0 }, apartment: { street: FLOOR, lot: 210, paid: 1500 } });
    assert.deepEqual(normalizeQuarterSlice({ street: FLOOR, lot: 220 }), { lot: none, apartment: { street: FLOOR, lot: 220, paid: 0 } });
  });
});

/* ------------------------------------------------------------------ */
/* The feature, solo and online                                        */
/* ------------------------------------------------------------------ */

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.destroyed = false; } }
const testPixi = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } } }, {
  get: (t, k) => (k in t ? t[k] : fakePixi[k]),
});

function fakeEngine({ mode = 'solo', currants = 0, client = null, at = BLOCK, dialogue = false } = {}) {
  const targets = new Set();
  const applied = [];
  const log = { toasts: [], asks: [], data: {} };
  const engine = {
    log,
    targets,
    applied,
    mode,
    started: true,
    PIXI: testPixi,
    entityLayer: new Display(),
    streetTsid: at,
    street: street(at),
    pc: { name: 'Ur', currants },
    setData: (k, v) => { log.data[k] = v; },
    param: () => null,
    save() { log.saved = (log.saved || 0) + 1; },
    toast: (t) => log.toasts.push(t),
    pushActivity() {},
    updateHud() {},
    homeContext: () => ({ owned: true, style: 'meadow', house: { chassis: 'frog', config: {}, facingRight: false } }),
    homeTravel: () => Promise.resolve(true),
    register(t) { targets.add(t); return t; },
    unregister(t) { targets.delete(t); },
    query: (hook, ...args) => {
      if (hook === 'realtimeClient') return client;
      // trade-feature ledgerReceipt: true the first time an op is applied, false after.
      if (hook === 'ledgerReceipt') { if (applied.includes(args[0])) return false; applied.push(args[0]); return true; }
      return null;
    },
  };
  if (dialogue) engine.scriptedDialogue = (opts) => log.asks.push(opts);
  return engine;
}
const lotTarget = (engine, lot) => [...engine.targets].find((t) => t.quarterLot === lot);

let savedPixi;
before(() => { savedPixi = globalThis.PIXI; globalThis.PIXI = testPixi; });
after(() => { globalThis.PIXI = savedPixi; });
beforeEach(() => _resetQuarter());

describe('solo: the save\'s purse pays and is paid (features/quarter-feature.js)', () => {
  it('a purse one currant short: the verb is greyed with the familiar\'s line and nothing changes', () => {
    const engine = fakeEngine({ currants: 3999 });
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    const t = lotTarget(engine, 1105);
    const [verb] = quarterFeature.verbsFor(t, engine);
    assert.equal(verb.label, 'Buy this lot');
    assert.equal(verb.tooltip, 'Purchase location for 4,000 currants');
    assert.equal(verb.enabled, false);
    assert.equal(verb.reason, 'This location is for sale for 4,000 currants (more than you have right now!)');
    quarterFeature.runVerb(t, 'quarter_claim', engine);
    assert.equal(engine.pc.currants, 3999);
    assert.equal(quarterFeature.save(), undefined);
    assert.equal(engine.log.toasts.at(-1), QUARTER_TEXT.noMoney(4000));
  });

  it('asks "Buy this lot for 4,000 currants?" first; only yes buys', () => {
    const engine = fakeEngine({ currants: 5000, dialogue: true });
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    quarterFeature.runVerb(lotTarget(engine, 1135), 'quarter_claim', engine);
    const ask = engine.log.asks.at(-1);
    assert.equal(ask.beats[0].text, 'Buy this lot for 4,000 currants?');
    assert.equal(ask.kicker, '1135 Marylpole Mount Quarter');
    assert.equal(ask.title, 'This location is for sale!');
    assert.equal(ask.cancelLabel, 'Just walk away');
    assert.equal(ask.cancelable, true);
    assert.equal(engine.pc.currants, 5000, 'nothing before yes');
    assert.equal(quarterFeature.save(), undefined);
    ask.onComplete();
    assert.equal(engine.pc.currants, 1000);
    assert.deepEqual(quarterFeature.save(), { street: BLOCK, lot: 1135, paid: 4000 });
    assert.equal(engine.log.toasts.at(-1), '1135 Marylpole Mount Quarter is yours! You paid 4,000 currants. Its front leads to your home street.');
    // Selling it back: the verb and the question name what comes back.
    const sell = quarterFeature.verbsFor(lotTarget(engine, 1135), engine).find((v) => v.id === 'quarter_release');
    assert.equal(sell.label, 'Sell this lot');
    assert.equal(sell.tooltip, 'Sell it back for 3,200 currants, 80% of the 4,000 you paid.');
    quarterFeature.runVerb(lotTarget(engine, 1135), 'quarter_release', engine);
    const ask2 = engine.log.asks.at(-1);
    // #1123: then what goes with the lot (js/home-sale.js), its Sell red and apart from Keep it.
    assert.ok(ask2.beats[0].text.startsWith('Sell 1135 Marylpole Mount Quarter back for 3,200 currants?<br><br>• '));
    assert.deepEqual([ask2.danger, ask2.primaryLabel, ask2.cancelLabel], [true, 'Sell for 3,200 currants', 'Keep it']);
    assert.equal(engine.pc.currants, 1000);
    ask2.onComplete();
    assert.equal(engine.pc.currants, 4200);
    assert.equal(quarterFeature.save(), undefined);
    assert.equal(engine.log.toasts.at(-1), 'You sold 1135 Marylpole Mount Quarter for 3,200 currants. It is for sale again.');
  });

  it('an apartment costs Apartment 1\'s 1,500', () => {
    const engine = fakeEngine({ currants: 1500, at: FLOOR });
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    const [verb] = quarterFeature.verbsFor(lotTarget(engine, 210), engine);
    assert.equal(verb.label, 'Buy this apartment');
    assert.equal(verb.enabled, true);
    quarterFeature.runVerb(lotTarget(engine, 210), 'quarter_claim', engine);
    assert.equal(engine.pc.currants, 0);
    assert.equal(_quarterState().slice.apartment.paid, 1500);
    assert.equal(quarterFeature.verbsFor(lotTarget(engine, 210), engine).find((v) => v.id === 'quarter_release').label, 'Sell this apartment');
  });

  it('a lot held from when lots were free stays free: giving it up brings nothing back', () => {
    const engine = fakeEngine({ currants: 10 });
    quarterFeature.restore({ street: BLOCK, lot: 1175 }, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    const give = quarterFeature.verbsFor(lotTarget(engine, 1175), engine).find((v) => v.id === 'quarter_release');
    assert.equal(give.label, 'Give up this lot');
    assert.equal(give.tooltip, 'You got it free, so giving it up brings nothing back.');
    quarterFeature.runVerb(lotTarget(engine, 1175), 'quarter_release', engine);
    assert.equal(engine.pc.currants, 10);
    assert.equal(engine.log.toasts.at(-1), 'You gave up 1175 Marylpole Mount Quarter. It is for sale again.');
  });
});

describe('one of each: a Quarter lot and an apartment (Austin 2026-11-30)', () => {
  it('solo: hold one of each; a second of the same kind refused; selling one keeps the other', () => {
    const engine = fakeEngine({ currants: 10000 });
    quarterFeature.restore(undefined, engine);
    quarterFeature.onStreetEnter(engine.street, engine);
    quarterFeature.runVerb(lotTarget(engine, 1105), 'quarter_claim', engine);
    const second = quarterFeature.verbsFor(lotTarget(engine, 1115), engine)[0];
    assert.equal(second.enabled, false);
    assert.equal(second.reason, "This location is for sale. You already own a Quarter lot, which you'll need to sell before you can buy a new one. Or keep it and own another: finish the quest A Second Key.");
    // To the floor: an apartment as well.
    quarterFeature.onStreetClear(engine);
    engine.street = street(FLOOR);
    engine.streetTsid = FLOOR;
    quarterFeature.onStreetEnter(engine.street, engine);
    const [buy] = quarterFeature.verbsFor(lotTarget(engine, 210), engine);
    assert.equal(buy.enabled, true, 'a lot held is no bar to an apartment');
    quarterFeature.runVerb(lotTarget(engine, 210), 'quarter_claim', engine);
    assert.equal(engine.pc.currants, 10000 - 4000 - 1500);
    const other = quarterFeature.verbsFor(lotTarget(engine, 220), engine)[0];
    assert.equal(other.enabled, false);
    assert.equal(other.reason, APARTMENT_TEXT.hasOther + ' Or keep it and own another: finish the quest A Second Key.');
    assert.deepEqual(quarterFeature.save(), { street: BLOCK, lot: 1105, paid: 4000, apartment: { street: FLOOR, lot: 210, paid: 1500 } });
    // Selling the apartment keeps the lot.
    quarterFeature.runVerb(lotTarget(engine, 210), 'quarter_release', engine);
    assert.equal(engine.pc.currants, 4500 + 1200);
    assert.deepEqual(quarterFeature.save(), { street: BLOCK, lot: 1105, paid: 4000 });
    // Back on the block: the lot is still yours, and selling it leaves nothing.
    quarterFeature.runVerb(lotTarget(engine, 220), 'quarter_claim', engine);
    quarterFeature.onStreetClear(engine);
    engine.street = street(BLOCK);
    engine.streetTsid = BLOCK;
    quarterFeature.onStreetEnter(engine.street, engine);
    assert.match(lotTarget(engine, 1105).subtitle, /^Owned by Ur/);
    quarterFeature.runVerb(lotTarget(engine, 1105), 'quarter_release', engine);
    assert.deepEqual(quarterFeature.save(), { apartment: { street: FLOOR, lot: 220, paid: 1500 } }, 'selling the lot keeps the apartment');
  });

  it('online: the site\'s two holdings; each block judges its own kind', async () => {
    const handlers = {};
    const client = { me: { id: 9 }, sent: [], on(kind, fn) { (handlers[kind] ||= []).push(fn); return () => {}; }, send(kind, p = {}) { this.sent.push({ t: kind, ...p }); return true; } };
    const engine = fakeEngine({ mode: 'multiplayer', client, currants: 10000, at: FLOOR });
    const saved = { document: globalThis.document, fetch: globalThis.fetch };
    globalThis.document = { baseURI: 'https://example.test/play/online/' };
    globalThis.fetch = async () => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => ({ street: FLOOR, lots: [], mine: null, held: { lot: { street: BLOCK, lot: 1105, paid: 4000 }, apartment: null } }) });
    try {
      quarterFeature.restore(undefined, engine);
      quarterFeature.onStreetEnter(engine.street, engine);
      await new Promise((r) => setTimeout(r, 20));
      // homeHouse null: this answer names none (a site that does says whether the owner's house style is the lot's house).
      assert.deepEqual(_quarterState().held, { lot: { street: BLOCK, lot: 1105, paid: 4000, homeHouse: null }, apartment: { street: '', lot: 0, paid: 0 } });
      const [buy] = quarterFeature.verbsFor(lotTarget(engine, 210), engine);
      assert.equal(buy.enabled, true, 'a Quarter lot held: an apartment may be bought');
      quarterFeature.runVerb(lotTarget(engine, 210), 'quarter_claim', engine);
      assert.deepEqual(client.sent.at(-1), { t: 'quarter_claim', lot: 210 });
    } finally {
      globalThis.document = saved.document;
      globalThis.fetch = saved.fetch;
    }
  });
});

describe('online: the site\'s ledger pays; the purse follows once per op', () => {
  function fakeClient() {
    const handlers = {};
    return {
      sent: [],
      me: { id: 9 },
      on(kind, fn) { (handlers[kind] ||= []).push(fn); return () => {}; },
      send(kind, payload = {}) { this.sent.push({ t: kind, ...payload }); return true; },
      emit(kind, msg) { for (const fn of handlers[kind] || []) fn(msg); },
    };
  }

  it('a settled claim takes the price once, a sale puts 80% back once, a refusal moves nothing', () => {
    const client = fakeClient();
    const engine = fakeEngine({ mode: 'multiplayer', client, currants: 5000 });
    globalThis.document = { baseURI: 'https://example.test/play/online/' };
    try {
      quarterFeature.restore(undefined, engine);
      _quarterAnswered(engine.street.tsid); // the site has answered who owns the block (#1031 ownersPending)
      quarterFeature.onStreetEnter(engine.street, engine);
      quarterFeature.runVerb(lotTarget(engine, 1155), 'quarter_claim', engine);
      assert.deepEqual(client.sent, [{ t: 'quarter_claim', lot: 1155 }], 'the server is sent the lot, never a price');
      client.emit('msg:quarter_claimed', { t: 'quarter_claimed', op: 'quarter-0000000000000001', lot: 1155, status: 'refused', why: 'currants', text: 'Not enough currants!' });
      assert.equal(engine.pc.currants, 5000);
      assert.equal(engine.log.toasts.at(-1), 'Not enough currants!');
      const settled = { t: 'quarter_claimed', op: 'quarter-0000000000000002', lot: 1155, status: 'settled', currants: 4000 };
      client.emit('msg:quarter_claimed', settled);
      assert.equal(engine.pc.currants, 1000);
      assert.deepEqual(engine.applied, ['quarter-0000000000000002']);
      assert.match(engine.log.toasts.at(-1), /You paid 4,000 currants/);
      // The same answer again (a resent frame): applied once.
      client.emit('msg:quarter_claimed', settled);
      assert.equal(engine.pc.currants, 1000);
      assert.equal(_quarterState().held.lot.paid, 4000);
      _quarterState().lots.set(1155, { owner: { id: 9, name: 'Ur' }, house: null, style: 'meadow' }); // as the site's next answer says
      quarterFeature.runVerb({ quarterLot: 1155 }, 'quarter_release', engine);
      assert.deepEqual(client.sent.at(-1), { t: 'quarter_release', kind: 'lot' }, 'the give-up names its kind (one of each)');
      client.emit('msg:quarter_released', { t: 'quarter_released', op: 'quarter-0000000000000003', lot: 1155, status: 'settled', currants: 3200 });
      assert.equal(engine.pc.currants, 4200);
      assert.equal(engine.log.toasts.at(-1), 'You sold 1155 Marylpole Mount Quarter for 3,200 currants. It is for sale again.');
    } finally {
      delete globalThis.document;
    }
  });
});

/* ------------------------------------------------------------------ */
/* The site                                                            */
/* ------------------------------------------------------------------ */

describe('the site\'s rules (src/Quarter.php, php -r)', { skip: !HAS_SITE ? 'no site checkout' : !HAS_PHP ? 'no php' : false }, () => {
  const php = (body) => JSON.parse(execFileSync(PHP, ['-r', `foreach (["Neighbours", "Quarter"] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\Quarter; ${body}`]).toString());

  it('reads the price from the game\'s street JSON as the game does, and sells back at 80%', () => {
    for (const [tsid, lot] of [[BLOCK, 1105], [FLOOR, 210], ['GQRME1100BLOCK1', 1195]]) {
      const json = JSON.stringify(readFileSync(join(root, `public/assets/streets/${tsid}.json`), 'utf8'));
      assert.equal(php(`echo json_encode(Quarter::priceOf(json_decode(${json}, true), ${lot}));`), lotPrice(street(tsid), lot), tsid);
    }
    assert.equal(php('echo json_encode(Quarter::priceOf(["quarter" => ["price" => 4000, "lots" => [["lot" => 1105, "price" => 3500]]]], 1105));'), 3500);
    assert.equal(php('echo json_encode(Quarter::priceOf(["quarter" => ["price" => "4000"]], 1105));'), null, 'only a whole number; none is no sale, never 0 (own-a-model-home E1)');
    for (const paid of [0, 1, 1500, 3999, 4000, 50000]) assert.equal(php(`echo json_encode(Quarter::sellBack(${paid}));`), sellBack(paid), paid);
  });

  it('judges a short purse as the game does, in its words', () => {
    assert.equal(php('echo json_encode(Quarter::judgeClaim([1105], 1105, 0, 7, 0, true, false, 3999, 4000));'), 'currants');
    assert.equal(php('echo json_encode(Quarter::judgeClaim([1105], 1105, 0, 7, 0, true, false, 4000, 4000));'), null);
    assert.equal(php('echo json_encode(Quarter::judgeClaim([1105], 1105, 0, 7, 1115, true, false, 0, 4000));'), 'have');
    assert.equal(php('echo json_encode(Quarter::text("currants"));'), QUARTER_TEXT.notEnough);
    assert.equal(php('echo json_encode(Quarter::text("have"));'), QUARTER_TEXT.hasOther);
    assert.equal(php('echo json_encode(Quarter::text("have", "apartment"));'), APARTMENT_TEXT.hasOther);
  });

  it('Austin 2026-12-12: a block kept for something new (quarter.soon) refuses every claim closed, in the game\'s words', () => {
    const soonJson = JSON.stringify(readFileSync(join(root, `public/assets/streets/${SOON}.json`), 'utf8'));
    const floorJson = JSON.stringify(readFileSync(join(root, `public/assets/streets/${FLOOR}.json`), 'utf8'));
    assert.equal(php(`echo json_encode([Quarter::soonOf(json_decode(${soonJson}, true)), Quarter::soonOf(json_decode(${floorJson}, true))]);`).join(), 'true,false');
    assert.equal(php('echo json_encode(Quarter::judgeClaim([110], 110, 0, 7, 0, true, false, 10000, 1500, true));'), 'closed');
    assert.equal(php('echo json_encode(Quarter::judgeClaim([110], 120, 0, 7, 0, true, false, 10000, 1500, true));'), 'lot', 'a door not on the floor is still not one');
    assert.equal(php('echo json_encode(Quarter::judgeClaim([110], 110, 0, 7, 0, true, false, 10000, 1500));'), null);
    assert.equal(php('echo json_encode(Quarter::text("closed", "apartment"));'), refusalText('closed', SOON));
    assert.equal(php('echo json_encode(Quarter::text("closed", "apartment"));'), 'This floor is not for sale. Something new is coming soon.');
  });

  it('keeps what was paid on the row and every op, additively (minn.json)', () => {
    const tables = JSON.parse(readFileSync(join(SITE_DIR, 'minn.json'), 'utf8')).tables;
    assert.ok(tables.groddle_quarter_lots.includes('paid int(11) NOT NULL DEFAULT 0'));
    assert.ok(tables.groddle_quarter_ops.includes('PRIMARY KEY  (op)'));
  });
});

// —— The site's routes on a throwaway database ——
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site charges and refunds through the ledger (Quarter.php, a throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/quarter/quarter-prices.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a purse one currant short: refused "currants" in Glitch\'s words, and nothing written', () => {
    assert.deepEqual(r.adaShort, { http: 409, status: 'refused', why: 'currants', text: 'Not enough currants!' });
    assert.deepEqual(r.adaAfter, { row: null, purse: 3999, ops: 0, trades: 0 });
  });

  it('a buy: the street JSON\'s 4,000 out of the ledger (not the request\'s 1), recorded on the row and as a settled trade', () => {
    assert.deepEqual(r.boBuy, { http: 200, status: 'settled', lot: 1115, currants: 4000, room: 0 });
    assert.deepEqual(r.boHeld.row, { street: BLOCK, lot: 1115, paid: 4000 });
    assert.equal(r.boHeld.purse, 6000);
    assert.equal(r.boHeld.trade.status, 'settled');
    assert.equal(r.boHeld.trade.b_id, 0);
    assert.deepEqual(JSON.parse(r.boHeld.trade.a_gave), { items: [], currants: 4000 });
    assert.deepEqual(r.boMine, { street: BLOCK, lot: 1115, paid: 4000, homeHouse: false }, 'the block route tells the owner what it cost');
  });

  it('the same op twice answers the same and charges once; the lot asked for again under a new op charges nothing', () => {
    assert.deepEqual(r.boBuyAgain, r.boBuy);
    assert.equal(r.boHeld.trades, 1);
    assert.deepEqual(r.boOwnAgain, { http: 200, status: 'settled', lot: 1115, currants: 0, room: 0 });
    assert.equal(r.boPurseAfterOwn, 6000);
  });

  it('selling it back pays 80% of what was paid, once per op', () => {
    assert.deepEqual(r.boSell, { http: 200, status: 'settled', street: BLOCK, lot: 1115, currants: 3200, room: 0 });
    // The room it freed (R99) is said once: by the time the op is asked again another home may have it.
    const { room, ...again } = r.boSell;
    assert.equal(room, 0);
    assert.deepEqual(r.boSellAgain, again);
    assert.equal(r.boSold.row, null);
    assert.equal(r.boSold.purse, 9200);
    assert.deepEqual(JSON.parse(r.boSold.trade.b_gave), { items: [], currants: 3200 });
    assert.equal(r.boSellNone.why, 'none');
  });

  it('Austin 2026-12-12: floor 1 is kept for something new: a claim there is refused closed in its words, nothing written', () => {
    assert.deepEqual(r.adaSoon, { http: 409, status: 'refused', why: 'closed', text: 'This floor is not for sale. Something new is coming soon.' });
    assert.deepEqual(r.adaSoonAfter, { row: null, purse: 3999, ops: 0, trades: 0, floor: 0 });
  });

  it('an apartment costs 1,500', () => {
    assert.deepEqual(r.boApartment, { http: 200, status: 'settled', lot: 210, currants: 1500, room: 0 });
    assert.equal(r.boApartmentPurse, 7700);
  });

  it('a lot held from when lots were free sells for nothing, and writes no trade', () => {
    assert.deepEqual(r.cySell, { http: 200, status: 'settled', street: BLOCK, lot: 1195, currants: 0, room: 0 });
    assert.deepEqual(r.cySold, { row: null, purse: 500, trades: 0 });
  });

  it('the row, the charge and the op are one transaction: a failing last write leaves none of them', () => {
    assert.ok(r.diFails.threw, JSON.stringify(r.diFails));
    assert.deepEqual(r.diAfter, { row: null, purse: 9000, trade: null });
  });
});

describe('the site keeps one of each, and moves live\'s table to it (Quarter::migrate, a throwaway database)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/quarter/quarter-kinds.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('the migration: live\'s eight rows (four lots, four apartments) kept as they were, each given its kind; the one-per-player key swapped for one per kind', () => {
    assert.deepEqual(r.declared.indexes, ['PRIMARY', 'user_id', 'user_kind'], 'minn.json only adds: the old key is still there until migrate()');
    assert.deepEqual(r.migrated.indexes, ['PRIMARY', 'user_kind']);
    assert.deepEqual(r.migrated.kinds, [[951, 'lot', 0], [952, 'lot', 0], [953, 'lot', 0], [954, 'lot', 0], [955, 'apartment', 0], [956, 'apartment', 0], [957, 'apartment', 0], [958, 'apartment', 0]]);
    assert.equal(r.migrated.rowsKept, true, 'every row, look and lot name as before');
    assert.equal(r.migrated.option, '1');
    assert.deepEqual(r.again, { indexes: ['PRIMARY', 'user_kind'], count: 8, rowsKept: true }, 'run again: nothing changes');
  });

  it('a street it can\'t read (the deploy\'s game swap) leaves the keys and the done flag for the next request', () => {
    const src = readFileSync(join(SITE_DIR, 'src/Quarter.php'), 'utf8');
    const m = src.slice(src.indexOf('public function migrate('), src.indexOf('private function table('));
    assert.match(m, /if \(\$block === null\) \{\s*\$unread = true;\s*continue;\s*\}/);
    assert.ok(m.indexOf('if ($unread) {') < m.indexOf('ADD UNIQUE KEY user_kind'), 'returns before touching the keys');
    assert.ok(m.indexOf('if ($unread) {') < m.indexOf('setOption(self::MIGRATED'), 'and before the done flag');
  });

  it('hold one of each: a lot from before and an apartment bought; a second of either kind refused, naming it', () => {
    assert.deepEqual(r.lotThenApartment, { http: 200, status: 'settled', lot: 210, currants: 1500, room: 0 });
    assert.equal(r.secondApartment.why, 'have');
    assert.equal(r.secondApartment.text, "This location is for sale. You already own an apartment, which you'll need to sell before you can buy a new one.");
    assert.equal(r.secondLot.text, "This location is for sale. You already own a Quarter lot, which you'll need to sell before you can buy a new one.");
    assert.deepEqual(r.holds951, ['apartment:GDOBRNDMU2V2Q34:210', 'lot:GQRMM1100BLOCK1:1105']);
    assert.deepEqual(r.apartmentThenLot, { http: 200, status: 'settled', lot: 1295, currants: 4000, room: 0 });
    assert.equal(r.purse955, 16000);
  });

  it('the block route: `mine` the block\'s kind, `held` every kind (a treehouse too, 2026-12-06); the home street\'s arm the Quarter lot only, never an apartment (#854)', () => {
    // A Quarter lot's `mine` names whether the owner's house style is the lot's house (Austin 2026-12-05); an apartment's not.
    assert.deepEqual(r.blockMine.lotBlock, { street: 'GQRMM1100BLOCK1', lot: 1105, paid: 0, homeHouse: false });
    assert.deepEqual(r.blockMine.aptFloor, { street: 'GDOBRNDMU2V2Q34', lot: 210, paid: 1500 });
    assert.deepEqual(Object.keys(r.blockMine.held), ['lot', 'apartment', 'treehouse']);
    assert.deepEqual(r.homeStreetArm, { street: 'GQRMM1100BLOCK1', lot: 1105 });
    assert.deepEqual(r.armOnlyLot, { street: 'GQRMM1100BLOCK1', lot: 1135 });
    // Austin 2026-12-01 (#854): "the apartment should never be listed on a quarter lot sign".
    assert.equal(r.armOnlyApartment, null, 'an apartment alone: no arm');
    // The one-of-each checks still see the apartment (block's `held`, not Quarter::held).
    assert.equal(r.blockOnlyApartment.mine, null, 'no lot on a lot block');
    assert.deepEqual(r.blockOnlyApartment.held, { lot: null, apartment: { street: 'GDOBRNDMU2V2Q34', lot: 240, paid: 0 }, treehouse: null });
  });

  it('giving up one keeps the other: by the street the server names, by kind; two held and neither named is refused', () => {
    assert.equal(r.unnamed.why, 'which');
    assert.deepEqual(r.releaseApartment, { http: 200, status: 'settled', street: 'GDOBRNDMU2V2Q34', lot: 210, currants: 1200, room: 0 });
    assert.deepEqual(r.holds951After, ['lot:GQRMM1100BLOCK1:1105']);
    assert.equal(r.purse951, 20000 - 1500 + 1200);
    assert.deepEqual(r.releaseLotByKind, { http: 200, status: 'settled', street: 'GQRMM1200BLOCK1', lot: 1295, currants: 3200, room: 0 });
    assert.deepEqual(r.holds955After, ['apartment:GDOBRLULU2V24DS:110']);
    assert.deepEqual(r.releaseOnly, { http: 200, status: 'settled', street: 'GQRMM1100BLOCK1', lot: 1135, currants: 0, room: 0 }, 'one home held: that one');
    assert.deepEqual(r.look951, { look: 'plain', lot_name: 'The Burrow' }, 'the lot\'s row (its old look column, as live keeps it) untouched by selling the apartment');
  });
});

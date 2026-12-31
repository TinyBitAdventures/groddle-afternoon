/**
 * I1328: the game's half of two players swapping homes (js/home-swap.js, features/home-swap-feature.js): off until a
 * tester turns it on, the verb on another player's door, what the window says before a yes, and the fee once.
 * The site's half: tests/home-swap-i1328.test.js.
 *
 * Run: node --test tests/home-swap-window-i1328.test.js
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, it } from 'node:test';
import {
  cleanSwaps, demoSwapSite, HOME_SWAP_TEXT as T, homeSwapEnabled, newSwapOp, sameHome, setHomeSwapChoice, swapLeft, swapPick, swapThings,
} from '../public/js/home-swap.js?v=8f5e02b3';
import { homeSwapFeature as feature } from '../public/js/features/home-swap-feature.js?v=4cb21f10';
import { page } from './social-fake-dom.js';

const savedDoc = globalThis.document;
const dom = page();
globalThis.document = dom.doc || dom;
after(() => { if (savedDoc === undefined) delete globalThis.document; else globalThis.document = savedDoc; });

const settle = async () => { for (let i = 0; i < 12; i += 1) await new Promise((r) => { setImmediate(r); }); };
const APT = { street: 'GDOBRNDMU2V2Q34', lot: 240, kind: 'apartment', room: 0 };
const TREE = { street: 'GTRDW1100BLOCK1', lot: 1125, kind: 'treehouse', room: 0 };
const THEIRS = { street: 'GDOBRNDMU2V2Q34', lot: 270, kind: 'apartment', room: 0 };
const keep = { mode: 'keep', fee: 2000, terms: 'k' };
const box = { mode: 'box', fee: 1000, terms: 'b' };
const BO = { id: 8, name: 'Bo' };

describe('the rules', () => {
  it('opens on the first choice that can be made, and stays on what was picked', () => {
    const look = { mine: [{ home: TREE, modes: [{ ...box, why: 'slots', text: 'No slot.' }] }, { home: APT, modes: [keep, box] }] };
    assert.deepEqual([swapPick(look).pair.home, swapPick(look).mode.mode], [APT, 'keep']);
    assert.equal(swapPick(look, { home: APT, mode: 'box' }).mode.mode, 'box');
    assert.equal(swapPick(look, { home: TREE, mode: 'keep' }).mode.why, 'slots', 'picked on purpose: it says why not');
    assert.deepEqual(swapPick({ mine: [] }), { pair: null, mode: null });
    assert.deepEqual(swapPick({ mine: [{ home: APT, modes: [], why: 'closed' }] }).mode, null);
  });

  it('small things', () => {
    assert.ok(sameHome({ street: 'LABC', lot: 1 }, { street: 'GABC', lot: 1 }) && !sameHome(APT, THEIRS) && !sameHome(null, APT));
    assert.match(newSwapOp(), /^hsw-[0-9a-f]{16}$/);
    assert.deepEqual([swapLeft(72 * 3600, 0), swapLeft(5 * 3600, 0), swapLeft(600, 0)], ['3 days', '5 hours', 'less than two hours']);
    assert.equal(swapThings('box', { address: true }), T.boxAddress);
    assert.deepEqual(cleanSwaps({ offers: [{ id: 1 }, { id: 2, with: BO, gives: APT, gets: THEIRS }], answered: 'x', pretend: { id: 0 } }), { offers: [{ id: 2, with: BO, gives: APT, gets: THEIRS }], answered: [], pretend: null });
  });

  it('says it plainly: no long dashes, no I or we', () => {
    const all = Object.values(T).map((v) => (typeof v === 'function' ? v('Bo', 'keep', 3) : v)).join('\n');
    assert.doesNotMatch(all, /[\u2013\u2014]|\bI\b|\bwe\b|\bGlitch\b/);
  });
});

describe('the game', () => {
  let engine;
  let sent;
  let site;
  let toasts;
  let receipts;
  let homes;
  const body = () => document.getElementById('home-swap');
  const press = (key) => { const b = body().querySelector(`[data-key="${key}"]`); assert.ok(b, key); assert.ok(!b.disabled, `${key} is off`); b.click(); return settle(); };
  let now = 0;
  const tick = async () => { feature.onTick(16, now += 5000, engine); await settle(); };

  beforeEach(async () => {
    sent = [];
    toasts = [];
    receipts = new Set();
    homes = [];
    site = { list: { offers: [], answered: [] } };
    engine = {
      mode: 'multiplayer', started: true, street: { tsid: 'LDOBRNDMU2V2Q34' }, pc: { currants: 5000 }, swapSaveStore: { settled: true },
      toast: (m) => toasts.push(m), setData() {}, save() {}, updateHud() {}, homeTravel: async (w) => { homes.push(`go ${w}`); },
      query(name, ...a) {
        if (name === 'homeSwapCall') {
          const [{ path, opts }] = a;
          sent.push([path, opts?.body || null]);
          return Promise.resolve().then(() => (site.answer?.(path, opts?.body) ?? structuredClone(site.list)));
        }
        if (name === 'homeOfAnother') return a[0] === 270 ? { street: THEIRS.street, lot: 270 } : null;
        if (name === 'placesTheirs') return a[0].map((r) => ({ ...r, label: `${r.lot} Test Street`, sprite: 'x' }));
        if (name === 'ledgerReceipt') { if (receipts.has(a[0])) return false; receipts.add(a[0]); return true; }
        if (name === 'homesSwapped' || name === 'homeMoved' || name === 'homeNameMoved') homes.push(name);
        if (name === 'apartmentHere') return engine.inside || null;
        if (name === 'homeApartmentGiveBack') return engine.pack || { ok: true };
        return undefined;
      },
    };
    globalThis.GRODDLE_MP_BOOT = { testerLab: true };
    feature.restore({ on: true });
  });
  after(() => { delete globalThis.GRODDLE_MP_BOOT; setHomeSwapChoice(false); });

  it('off until it is turned on, kept in the save the site reads, and only for a tester online', () => {
    feature.restore(undefined);
    assert.deepEqual([feature.save(), homeSwapEnabled(engine), feature.homeSwapCard(engine)], [undefined, false, null]);
    assert.deepEqual(feature.extraVerbs({ quarterLot: 270 }, engine), []);
    feature.homeSwapFlag(true, engine);
    assert.deepEqual(feature.save(), { on: true });
    assert.equal(homeSwapEnabled({ mode: 'solo', param: () => '' }), false);
  });

  it('the verb is on another player\'s front door only', () => {
    if (!homeSwapEnabled(engine)) return assert.fail('a tester with it on');
    assert.deepEqual(feature.extraVerbs({ quarterLot: 270 }, engine).map((v) => v.label), [T.verb]);
    assert.deepEqual(feature.extraVerbs({ quarterLot: 240 }, engine), []);
    assert.equal(feature.extraVerbs({ classId: 'treehouse_door', state: { other: true, lot: 1115 } }, engine).length, 1);
    assert.deepEqual(feature.extraVerbs({ classId: 'treehouse_door', state: { owned: true, lot: 1115 } }, engine), []);
    assert.equal(feature.runVerbOverride({ quarterLot: 270 }, 'quarter_visit', engine), false);
  });

  it('an offer: both homes, what happens and the fee are shown first; what was shown is what is sent, under one number', async () => {
    let fail = true;
    site.answer = (path, b) => {
      if (path === '/look') return { with: BO, home: THEIRS, mine: [{ home: APT, modes: [keep, box] }, { home: TREE, modes: [box] }], purse: 5000, hours: 72 };
      if (path === '' && b && fail) { fail = false; throw Object.assign(new Error('Try again.'), { status: 0 }); }
      if (path === '' && b) return { offers: [{ id: 3, out: true, with: BO, mode: b.mode, fee: 1000, gives: APT, gets: THEIRS, terms: 'b', ends: Date.now() / 1000 + 9999 }], answered: [] };
      return undefined;
    };
    assert.equal(feature.runVerbOverride({ quarterLot: 270 }, 'home_swap_offer', engine), true);
    await settle();
    const words = body().textContent;
    for (const w of ['You give', '240 Test Street', 'You get', '270 Test Street', T.keepBody, 'The movers ask 2,000 currants from each of you.', 'You have 5,000 currants.']) assert.ok(words.includes(w), w);
    const pick = body().querySelector('[data-key="mode:box"]');
    pick.checked = true;
    pick.dispatch('change');
    assert.ok(body().textContent.includes(T.boxBody) && body().textContent.includes('1,000 currants from each'));
    engine.pack = { ok: false, msg: 'Full.' };
    await press('ask');
    assert.equal(sent.filter(([p, b]) => p === '' && b).length, 0, 'what can not be packed is not offered');
    engine.pack = null;
    await press('ask');
    await press('ask');
    const offers = sent.filter(([p, b]) => p === '' && b).map(([, b]) => b);
    assert.deepEqual(offers[0], { op: offers[0].op, street: APT.street, lot: 240, toStreet: THEIRS.street, toLot: 270, mode: 'box', terms: 'b' });
    assert.equal(offers[1].op, offers[0].op, 'asked again after a lost answer, it is the same offer');
    assert.ok(body().textContent.includes('You asked Bo'));
  });

  it('a yes takes two presses, the fee leaves the purse once, and the site hears it was seen after the save', async () => {
    const offer = { id: 21, out: false, with: BO, mode: 'keep', fee: 2000, gives: APT, gets: THEIRS, terms: 'k', ends: Date.now() / 1000 + 9999 };
    site.list = { offers: [offer], answered: [] };
    engine.inside = { street: APT.street, lot: 240 };
    const done = { offers: [], answered: [{ id: 21, out: false, with: BO, mode: 'keep', fee: 2000, what: 'settled', gave: APT, got: THEIRS, op: 'quarter-1' }] };
    site.answer = (path, b) => (path === '/21' && b.do === 'accept' ? done : undefined);
    feature.homeSwapFlag(true, engine);
    await tick();
    assert.ok(toasts.includes(T.gotOffer('Bo')) || body() && !body().hidden);
    assert.equal(feature.homeSwapCard(engine).count, 1);
    feature.homeSwapOpen(engine);
    await settle();
    await press('yes:21');
    assert.equal(sent.some(([p]) => p === '/21'), false);
    await press('yes:21');
    assert.deepEqual(sent.find(([p]) => p === '/21')[1], { do: 'accept', terms: 'k' });
    assert.equal(engine.pc.currants, 3000);
    assert.deepEqual(homes, ['homeNameMoved', 'go teleport', 'homeMoved', 'homeMoved', 'homesSwapped']);
    assert.ok(toasts.some((t) => t.startsWith('You live at 270 Test Street now.')));
    // The same news again (another read before the site heard): nothing twice.
    site.list = done;
    site.answer = null;
    feature.homeSwapOpen(engine);
    await settle();
    assert.equal(engine.pc.currants, 3000);
    assert.equal(feature.save().told, 21, 'not told again after a reload');
  });

  it('what the site no longer agrees with is looked at again, and its words are shown', async () => {
    site.list = { offers: [{ id: 30, out: false, with: BO, mode: 'box', fee: 1000, gives: APT, gets: THEIRS, terms: 'b', ends: Date.now() / 1000 + 9999 }], answered: [] };
    site.answer = (path, b) => { if (path === '/30' && b.do === 'accept') throw Object.assign(new Error('Something has changed.'), { status: 409, code: 'groddle_swap_changed' }); };
    feature.homeSwapOpen(engine);
    await settle();
    await press('yes:30');
    const reads = sent.length;
    await press('yes:30');
    assert.ok(body().textContent.includes('Something has changed.'));
    assert.ok(sent.length > reads + 1);
    assert.equal(engine.pc.currants, 5000);
  });

  it('the pretend player\'s part is there only when the site tells of one', async () => {
    feature.homeSwapOpen(engine);
    await settle();
    assert.equal(body().textContent.includes('Local test'), false);
    site.list = { offers: [{ id: 40, out: true, with: { id: 9, name: 'Pretend' }, mode: 'box', fee: 1000, gives: APT, gets: THEIRS, terms: 'b', ends: Date.now() / 1000 + 9999 }], answered: [], pretend: { id: 9, name: 'Pretend', homes: [THEIRS] } };
    feature.homeSwapOpen(engine);
    await settle();
    await press('pyes:40');
    assert.deepEqual(sent.find(([p]) => p === '/pretend')[1], { do: 'accept', id: 40 });
  });

  it('?homeswap=demo plays without a site, solo only', async () => {
    const solo = { ...engine, mode: 'solo', param: (k) => (k === 'homeswap' ? 'demo' : '') };
    assert.equal(homeSwapEnabled(solo), true);
    const demo = demoSwapSite();
    assert.equal((await demo('', {})).offers.length, 1);
    assert.equal((await demo('/1', { body: { do: 'decline' } })).offers.length, 0);
  });
});

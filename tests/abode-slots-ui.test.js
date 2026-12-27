/**
 * I502 (W13, Austin 2026-12-20): the Home window's extra abodes and its slot cards (js/ui/abode-slots.js), on Neon's
 * multi-abode backend (features/quarter-feature.js getAbodeHoldings, getAbodeSlots, unlockAbodeSlot).
 * Checked in Chrome (homedemo=owned&homeapt=1&abodedemo=1, 1400x900 and 402x812): two apartment rows with Teleport
 * and Sell, the fold with 1+1+1 and both deeds; Sell on 303 Froughtful Villa took the player to its door, asked
 * "Sell ... back for 3,200 currants?" with the keep lines, and sold only that one.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ABODE_TEXT, abodeDeedModel, abodeId, abodeRows, abodeSlotsHtml, multiKinds } from '../public/js/ui/abode-slots.js?v=2e0a62f7';
import { ABODE_DEED_TIERS } from '../public/js/abode-deed-quests.js?v=868c8370';
import { abodeSlotSummary } from '../public/js/quarter.js?v=29649af1';
import { homeSaleLines, homeSaleText } from '../public/js/home-sale.js?v=5ec1fd95';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const apt = (street, lot, label, paid = 0) => ({ kind: 'apartment', street, lot, label, paid });

describe('abodeRows', () => {
  it('lists nothing while each kind is held once (the window keeps its own rows)', () => {
    assert.deepEqual(abodeRows([apt('GDOBRNDMU2V2Q34', 240, '240 Gregarious Towers'), { kind: 'lot', street: 'GQ1', lot: 1105, label: '1105 X Quarter' }]), []);
  });
  it('lists every abode of a kind held twice, numbered, with what each paid', () => {
    const rows = abodeRows([apt('GQF0100000001', 303, '303 Froughtful Villa Apartments', 4000), apt('GDOBRNDMU2V2Q34', 240, '240 Gregarious Towers')]);
    assert.deepEqual(rows.map((r) => [r.label, r.sub, r.paid]), [
      ['240 Gregarious Towers', 'Apartment 1 of 2', 0],
      ['303 Froughtful Villa Apartments', 'Apartment 2 of 2', 4000],
    ]);
    assert.equal(rows[1].id, abodeId({ kind: 'apartment', street: 'GQF0100000001', lot: 303 }));
    assert.deepEqual([...multiKinds(rows)], ['apartment']);
  });
  it('marks the one you stand in (either tsid prefix), a treehouse by street and label', () => {
    const rows = abodeRows([apt('GQF0100000001', 303, 'a'), apt('GDOBRNDMU2V2Q34', 240, 'b')], { kind: 'apartment', street: 'LDOBRNDMU2V2Q34', lot: 240 });
    assert.deepEqual(rows.map((r) => r.here), [false, true]);
    const trees = abodeRows([{ kind: 'treehouse', street: 'GT1', lot: 1, label: '1 Doon' }, { kind: 'treehouse', street: 'GT1', lot: 2, label: '2 Doon' }], { kind: 'treehouse', street: 'GT1', label: '2 Doon' });
    assert.deepEqual(trees.map((r) => r.here), [false, true]);
  });
});

describe('abodeDeedModel', () => {
  const model = (held, bonus, have) => abodeDeedModel(abodeSlotSummary(held, bonus), ABODE_DEED_TIERS, have);
  it('base 1+1+1, both deeds locked with what each still needs', () => {
    const m = model(['apartment'], 0, { level: 12, currants: 100 });
    assert.deepEqual(m.base, { lot: 1, apartment: 1, treehouse: 1 });
    assert.equal(m.totalCapacity, 3);
    assert.deepEqual(m.cards.map((c) => [c.state, c.needs]), [
      ['locked', ['Finish the quest A Second Key', 'Reach level 25']],
      ['locked', ['Unlock the first deed', 'Finish the quest Master of Many Doors', 'Reach level 35']],
    ]);
    assert.equal(m.open, false);
  });
  it('ready once the quest and level are there; short of currants says how many', () => {
    assert.equal(model([], 0, { completed: ['real_estate_deed_1'], level: 25, currants: 25000 }).cards[0].state, 'ready');
    assert.equal(model([], 0, { completed: ['real_estate_deed_1'], level: 25, currants: 25000 }).open, true);
    const short = model([], 0, { completed: ['real_estate_deed_1'], level: 30, currants: 20000 }).cards[0];
    assert.deepEqual([short.state, short.needs], ['short', ['5,000 more currants']]);
  });
  it('unlocked deeds and the extra slots used', () => {
    const m = model(['apartment', 'apartment', 'lot'], 3, { completed: ['real_estate_deed_1', 'real_estate_deed_2'], level: 40, currants: 0 });
    assert.deepEqual(m.cards.map((c) => c.state), ['unlocked', 'unlocked']);
    assert.deepEqual([m.totalHeld, m.totalCapacity, m.bonusUsed, m.bonusRemaining], [3, 6, 1, 2]);
  });
});

describe('abodeSlotsHtml', () => {
  it('draws the kinds, the deeds and their actions, escaped', () => {
    const m = abodeDeedModel(abodeSlotSummary(['apartment', 'apartment'], 1), [...ABODE_DEED_TIERS, { tier: 3, title: '<b>x</b>', slots: 1, price: 1, quest: 'q', minLevel: 1, requiresTier: 0 }], { completed: ['q'], level: 50, currants: 10 });
    const html = abodeSlotsHtml(m);
    assert.match(html, /data-abode-kind="apartment"><span>Apartment<\/span><b>2\/1 <small>\+1<\/small><\/b>/);
    assert.match(html, /data-abode-state="unlocked"[\s\S]*abode-deed-badge">Unlocked</);
    assert.match(html, /data-abode-deed="3"/);
    assert.match(html, /&lt;b&gt;x&lt;\/b&gt;/);
    assert.doesNotMatch(html, /<b>x<\/b>/);
    assert.match(html, /data-abode-bonus>Extra slots: 1 used, 0 free</);
  });
  it('shows 3 abode types (House, Apartment, Treehouse): starter house + estate counts as 2 houses using 1 extra slot (Austin 2026-12-27)', () => {
    const html = abodeSlotsHtml(abodeDeedModel(abodeSlotSummary(['model', 'apartment', 'treehouse'], 3), ABODE_DEED_TIERS));
    assert.match(html, /data-abode-held>4 of 6</);
    assert.deepEqual(
      [...html.matchAll(/data-abode-kind="(\w+)"><span>([^<]*)<\/span><b>([\s\S]*?)<\/b>/g)].map((m) => m.slice(1)),
      [['lot', 'House', '2/1 <small>+1</small>'], ['apartment', 'Apartment', '1/1'], ['treehouse', 'Treehouse', '1/1']]
    );
    assert.match(html, /Extra slots: 1 used, 2 free/);
    // Adding a Quarter lot for the starter house still counts as 2 houses (not 3).
    const withLot = abodeSlotsHtml(abodeDeedModel(abodeSlotSummary(['lot', 'model', 'apartment', 'treehouse'], 3), ABODE_DEED_TIERS));
    assert.match(withLot, /data-abode-held>4 of 6</);
    assert.match(withLot, /Extra slots: 1 used, 2 free/);
  });
  it('W143: a deed just bought leaves the fold as the player had it, on its Unlocked card', () => {
    const have = { completed: ['real_estate_deed_1'], level: 26, currants: 94192 };
    const before = abodeDeedModel(abodeSlotSummary(['lot', 'apartment', 'treehouse'], 0), ABODE_DEED_TIERS, have);
    const after = abodeDeedModel(abodeSlotSummary(['lot', 'apartment', 'treehouse'], 1), ABODE_DEED_TIERS, { ...have, currants: 69192 });
    assert.match(abodeSlotsHtml(before), /data-abode-slots open>/);
    assert.match(abodeSlotsHtml(after), /data-abode-slots>/, 'nothing to buy: shut when the window opens');
    assert.match(abodeSlotsHtml(after, { open: undefined }), /data-abode-slots>/);
    const html = abodeSlotsHtml(after, { open: true });
    assert.match(html, /data-abode-slots open>[\s\S]*data-abode-held>3 of 4<[\s\S]*data-abode-tier="1" data-abode-state="unlocked"/);
    assert.doesNotMatch(html, /data-abode-deed="1"/);
    assert.match(abodeSlotsHtml(before, { open: false }), /data-abode-slots>/, 'one the player shut stays shut');
  });
  it('has no em or en dashes in its words', () => {
    assert.doesNotMatch(JSON.stringify(Object.values(ABODE_TEXT).map((v) => (typeof v === 'function' ? v('A', 1, 2) : v))), /[–—]/);
  });
});

describe('the sale question with another of the kind (R99: each has a room of its own)', () => {
  it('says what goes with the one sold, one of several or not', () => {
    assert.match(homeSaleLines('apartment')[0], /Furniture tab/);
    assert.doesNotMatch(homeSaleText({ kind: 'treehouse', label: '2 Doon', back: 800 }), /Nothing is packed away/);
    assert.doesNotMatch(read('public/js/features/quarter-feature.js') + read('public/js/features/treehouse-feature.js'), /homeSaleDialog\(\{[^\n]*keep/);
  });
});

describe('the Home window wiring', () => {
  const game = read('public/game.js');
  const quarter = read('public/js/features/quarter-feature.js');
  it('swaps a kind held twice for its abode rows, and counts them as places', () => {
    assert.match(game, /if \(\(apartment \|\| inApartment\) && !multiAbodes\.has\('apartment'\)\)/);
    assert.match(game, /if \(\(treehouse \|\| inTreehouse\) && !multiAbodes\.has\('treehouse'\)\)/);
    assert.match(game, /\+ abodes\.length \+ \(Array\.isArray\(halls\) \? halls\.length : 0\)/);
  });
  it('W143: drawn again while open, the window keeps the fold and the scroll', () => {
    assert.match(game, /const foldOpen = isHomePanelOpen\(\) \? body\.querySelector\('\[data-abode-slots\]'\)\?\.open : undefined;/);
    assert.match(game, /abodeSlotsHtml\(slotCards, \{ open: foldOpen \}\)/);
    assert.match(game, /if \(bodyTop\) body\.scrollTop = bodyTop;/);
  });
  it('Teleport, Sell and Buy deed go through quarter-feature', () => {
    assert.match(game, /else if \(action === 'abode'\) features\.query\('abodePlaceGo', button\.dataset\.homeAbode, engine\);/);
    assert.match(game, /features\.query\('abodePlaceSell', button\.dataset\.abodeSell, engine\);/);
    assert.match(game, /features\.query\('abodeDeedBuy', Number\(button\.dataset\.abodeDeed\), engine\);/);
    assert.match(quarter, /abodePlaceSell\(id, engine\) \{\n    return abodePlaceSell\(engine, id\);/);
  });
  it('Sell asks at the door (the door\'s checks), after Teleport home\'s refusals', () => {
    assert.match(quarter, /if \(!onIt && !\(await abodeTrip\(engine, row\)\)\) return false;/);
    assert.match(quarter, /const blocked = engine\.homeTripBlock\?\.\(\);\n  if \(blocked\) \{/);
    assert.match(quarter, /return askSell\(engine, row\.lot\);/);
  });
  it('a treehouse sale is only ever the one named', () => {
    assert.match(read('public/js/features/treehouse-feature.js'), /if \(!treeHoldings\.some\(here\) && !here\(slice\.held\)\) return tell\(engine, TREEHOUSE_TEXT\.none\);/);
  });
  it('the Modern window\'s button rule leaves Sell its own look', () => {
    assert.match(read('public/style.css'), /:not\(\.home-door-opt\):not\(\.home-place-sell\) \{/);
  });
});

/**
 * Group halls stage 3 in the game (lane hallident): js/hall-extras.js's rules (the switch, the crest,
 * the hopper's split), the hall demo's stage 3 states and its stand-in for the site
 * (js/hall-extras-demo.js), and the feature's hooks. The site's own rules, races and refusals:
 * tests/hall-extras-site.test.js.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import {
  CREST_COLOURS, CREST_SHAPES, CREST_SHAPE_ART, CREST_SYMBOLS, FUEL, crestSvg, crestSymbolUrl, hallExtrasFromPage, hallExtrasOn, hopperCanMake, hopperClasses, hopperRecipes, mayWithdraw,
  normalizeCrest, parseAmount, cleanWhy, setHallExtras, splitByWeight,
} from '../public/js/hall-extras.js?v=47680988';
import { HALL_DEMO_EXTRAS, hallDemo, setHallDemo } from '../public/js/hall-demo.js?v=8678d8d0';
import { hallExtrasDemoSite, resetHallExtrasDemo } from '../public/js/hall-extras-demo.js?v=c7d6a904';
import { FEATURES } from '../public/js/features/index.js?v=5002fc23';
import { HALL_FURNITURE_KIT } from '../public/js/group-hall-furniture.js?v=9b6fe28a';
import { RECIPE_CATALOG } from '../public/js/making.js?v=c66d683f';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sinceText } from '../public/js/features/hall-extras-feature.js?v=5008a972';
import { normalizeBox } from '../public/js/group-hall-social.js?v=7be0c50e';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const RECIPES = {
  board: { id: '1', name: 'Board', tool: 'woodworker', toolWear: 1, taskLimit: 40, inputs: [{ classTsid: 'plank', qty: 4 }], outputs: [{ classTsid: 'board', qty: 1 }] },
  simple_slaw: { id: '2', name: 'Simple Slaw', tool: 'knife_and_board', inputs: [{ classTsid: 'cabbage', qty: 1 }], outputs: [{ classTsid: 'simple_slaw', qty: 1 }] },
};
const CATALOG = { plank: { baseCost: 4 }, fuel_cell: { baseCost: 100 }, board: { baseCost: 20 } };

describe('hallident: the switch', () => {
  it('is off unless the server says so, or a hall demo asks for stage 3', () => {
    assert.equal(hallExtrasOn(), false);
    assert.equal(hallExtrasFromPage({ location: { search: '' } }), false);
    assert.equal(hallExtrasFromPage({ location: { search: '?halldemo=built' } }), false);
    assert.equal(hallExtrasFromPage({ location: { search: '?hallextras=1' } }), false, 'not without a hall demo');
    for (const s of ['bank', 'pool', 'crest']) assert.equal(hallExtrasFromPage({ location: { search: `?halldemo=${s}` } }), true, s);
    assert.equal(hallExtrasFromPage({ location: { search: '?halldemo=mansion&hallextras=1' } }), true);
    assert.equal(hallExtrasFromPage({ GRODDLE_MODE: 'multiplayer', location: { search: '?halldemo=bank' } }), false, 'never from the page online');
    assert.equal(setHallExtras(true), true);
    assert.equal(setHallExtras('yes'), false);
  });

  it('is registered behind the hall work gate', () => {
    assert.ok(FEATURES.some((f) => f.id === 'hall-extras'));
  });

  it('the demo states start where they show: the vault, the hopper, the sign', () => {
    assert.deepEqual(HALL_DEMO_EXTRAS, { bank: 'room', pool: 'machine', crest: 'lot' });
    for (const [s, start] of Object.entries(HALL_DEMO_EXTRAS)) {
      const d = setHallDemo(`?halldemo=${s}`);
      assert.equal(d.stage, 'built');
      assert.equal(d.start, start);
      assert.equal(d.extras, s);
    }
    assert.equal(setHallDemo('?halldemo=pool&hallstart=room').start, 'room');
    assert.equal(setHallDemo('?halldemo=garden&hallextras=1').extras, 'on');
    assert.equal(setHallDemo('?halldemo=garden').extras, '');
    setHallDemo(null);
  });

  it("a shop box's takings go to its stocker unless the stocker chose the bank", () => {
    assert.equal(normalizeBox({ uid: 1 }).pays, 'stocker');
    assert.equal(normalizeBox({ uid: 1, pays: 'bank' }).pays, 'bank');
    assert.equal(normalizeBox({ uid: 1, pays: 'elsewhere' }).pays, 'stocker');
  });
});

describe('hallident: the crest', () => {
  it('keeps only the palette, shapes and symbols, and never one colour for both', () => {
    assert.deepEqual([...CREST_SHAPES], ['heater', 'round', 'banner']);
    assert.equal(CREST_SYMBOLS.length, 12);
    assert.equal(CREST_COLOURS.length, 12);
    assert.deepEqual(normalizeCrest({ shape: 'round', symbol: 'fish', field: 'red', charge: 'cream' }), { shape: 'round', symbol: 'fish', field: 'red', charge: 'cream' });
    assert.deepEqual(normalizeCrest({ shape: 'banner', symbol: '', field: 'red', charge: 'cream' })?.symbol, '');
    assert.equal(normalizeCrest({ shape: 'round', symbol: 'fish', field: 'red', charge: 'red' }), null);
    assert.equal(normalizeCrest({ shape: 'star', symbol: 'fish', field: 'red', charge: 'cream' }), null);
    assert.equal(normalizeCrest({ shape: 'round', symbol: 'cthulhu', field: 'red', charge: 'cream' }), null);
    assert.equal(normalizeCrest({ shape: 'round', symbol: 'fish', field: '#ff0000', charge: 'cream' }), null);
  });

  it('reads a crest kept before the art: the kite as the shield, a Giant symbol as none', () => {
    assert.deepEqual(normalizeCrest({ shape: 'kite', symbol: 'lem', field: 'red', charge: 'cream' }), { shape: 'heater', symbol: '', field: 'red', charge: 'cream' });
  });

  it("draws as an SVG of job 14's art: the face and rim tinted in its colours, the symbol on top", () => {
    const svg = crestSvg({ shape: 'heater', symbol: 'teapot', field: 'blue', charge: 'gold' }, { title: 'Zebra <Club>' });
    assert.doesNotMatch(svg, /data-crest-placeholder/);
    assert.match(svg, /crest_heater_face@3x\.webp/);
    assert.match(svg, /crest_heater_rim@3x\.webp/);
    assert.match(svg, /crest_symbol_teapot@3x\.webp/);
    assert.match(svg, /flood-color="#3c6fb4"/);
    assert.match(svg, /flood-color="#e0b341"/);
    assert.doesNotMatch(svg, /<Club>/);
    assert.equal(crestSvg(null), '');
  });

  it('every shield and symbol file is built', () => {
    for (const s of CREST_SHAPES) for (const part of ['face', 'rim']) assert.ok(existsSync(join(root, 'public', CREST_SHAPE_ART[s][part])), `${s} ${part}`);
    for (const s of CREST_SYMBOLS) assert.ok(existsSync(join(root, 'public', crestSymbolUrl(s))), s);
  });
});

describe('hallident: the bank and the hopper rules', () => {
  it('only the founder and officers withdraw; amounts are whole; reasons one line', () => {
    assert.equal(mayWithdraw('admin'), true);
    assert.equal(mayWithdraw('officer'), true);
    assert.equal(mayWithdraw('member'), false);
    assert.equal(parseAmount('1,500'), 1500);
    for (const bad of ['0', '-3', '2.5', 'lots', '', '1000001']) assert.equal(parseAmount(bad), 0, bad);
    assert.equal(cleanWhy('  Seeds\nfor   the\tgarden '), 'Seeds for the garden');
    assert.equal(cleanWhy('x'.repeat(200)).length, 80);
  });

  it("splits a batch by what each member's things were worth, whole items, largest remainder", () => {
    assert.deepEqual(splitByWeight(4, { a: 80, b: 48, c: 10 }, ['a', 'b', 'c']), { a: 2, b: 2, c: 0 });
    assert.deepEqual(splitByWeight(3, { a: 1, b: 1, c: 1 }, ['c', 'b', 'a']), { a: 1, b: 1, c: 1 });
    assert.deepEqual(splitByWeight(1, { a: 1, b: 1 }, ['b', 'a']), { a: 0, b: 1 }, 'a tie goes to who was first in');
    assert.deepEqual(splitByWeight(0, { a: 1 }), {});
    const s = splitByWeight(7, { a: 3, b: 5, c: 2 });
    assert.equal(Object.values(s).reduce((x, y) => x + y, 0), 7);
  });

  it("never takes the hall's own furniture (the room's starter set, no_trade): only the machines' inputs and Fuel Cells", () => {
    const all = JSON.parse(readFileSync(new URL('../public/assets/content/recipes.json', import.meta.url), 'utf8'));
    const takes = hopperClasses(hopperRecipes(all.recipes || all || RECIPE_CATALOG));
    for (const c of Object.keys(HALL_FURNITURE_KIT)) assert.ok(!takes.includes(c), c);
    assert.ok(takes.includes('plank') && takes.includes('fuel_cell'));
  });

  it("takes the four machines' inputs and Fuel Cells, and knows what it can make", () => {
    const recipes = hopperRecipes(RECIPES);
    assert.deepEqual(recipes.map((r) => r.key), ['board']);
    assert.deepEqual(hopperClasses(recipes).sort(), ['fuel_cell', 'plank']);
    assert.equal(hopperCanMake(recipes[0], [{ class: 'plank', n: 32 }, { class: FUEL, n: 46 }]), 8);
    assert.equal(hopperCanMake(recipes[0], [{ class: 'plank', n: 32 }, { class: FUEL, n: 3 }]), 3);
    assert.equal(hopperCanMake(recipes[0], [{ class: 'plank', n: 32 }]), 0, 'no fuel, no batch');
  });
});

describe('hallident: the demo stand-in', () => {
  let site;
  beforeEach(() => {
    setHallDemo('?halldemo=bank');
    resetHallExtrasDemo();
    site = hallExtrasDemoSite({ catalog: CATALOG, recipes: RECIPES });
  });

  it('deposits only what your purse holds and logs it', async () => {
    const v = await site.extras(1);
    assert.equal(v.bank.balance, 2450);
    assert.equal((await site.deposit(1, { op: 'hbk-1', n: 500 }, 100)).why, 'short');
    const ok = await site.deposit(1, { op: 'hbk-2', n: 100 }, 100);
    assert.equal(ok.currants, -100);
    const after = await site.extras(1);
    assert.equal(after.bank.balance, 2550);
    assert.equal(after.bank.log[0].kind, 'deposit');
  });

  it('withdraws for leads only, with a reason, never past the balance', async () => {
    assert.equal((await site.withdraw(1, { op: 'hbk-1', n: 10, why: '' })).why, 'why');
    assert.equal((await site.withdraw(1, { op: 'hbk-1', n: 99999, why: 'All of it' })).why, 'balance');
    const ok = await site.withdraw(1, { op: 'hbk-1', n: 450, why: 'Paint' });
    assert.equal(ok.currants, 450);
    assert.equal((await site.extras(1)).bank.balance, 2000);
    setHallDemo('?halldemo=bank&hallrole=member');
    resetHallExtrasDemo();
    assert.equal((await site.withdraw(1, { op: 'hbk-2', n: 10, why: 'Paint' })).why, 'lead');
    assert.equal((await site.extras(1)).bank.mayWithdraw, false);
  });

  it('runs a batch from the hopper and shares it by what went in', async () => {
    const out = await site.run(1, { op: 'hpl-1', machine: 'woodworker', recipe: 'board', qty: 5 });
    assert.equal(out.status, 'settled');
    assert.deepEqual(out.made, { board: 5 });
    assert.equal(out.shares.reduce((a, s) => a + (s.items.board || 0), 0), 5);
    // FIFO: Tinker's 12 planks and your 8 make the 20; Ollo's fuel the rest (the site's shape: pct and items).
    assert.deepEqual(out.shares.map((s) => [s.id, s.items.board || 0]), [[3, 3], [1, 2], [4, 0]]);
    assert.ok(out.shares.every((s) => typeof s.pct === 'number' && s.name));
    const v = await site.extras(1);
    assert.deepEqual(v.pool.hopper.find((h) => h.class === 'plank'), { class: 'plank', n: 6, mine: 0 });
    assert.equal((await site.run(1, { op: 'hpl-2', machine: 'woodworker', recipe: 'board', qty: 5 })).why, 'need');
  });

  it('gives back only your own unused things', async () => {
    assert.equal((await site.take(1, { op: 'hpl-1', class: 'plank', n: 9 })).why, 'yours');
    assert.deepEqual((await site.take(1, { op: 'hpl-2', class: 'plank', n: 8 })).got, { plank: 8 });
    assert.equal((await site.take(1, { op: 'hpl-3', class: 'fuel_cell', n: 1 })).why, 'yours', "Ollo's fuel is Ollo's");
  });

  it('the crest: leads set it, it must be a crest', async () => {
    assert.deepEqual((await site.crest(1, { shape: 'banner', symbol: 'heart', field: 'teal', charge: 'cream' })).crest, { shape: 'banner', symbol: 'heart', field: 'teal', charge: 'cream' });
    assert.deepEqual((await site.crests([1, 7])).crests, { 1: { shape: 'banner', symbol: 'heart', field: 'teal', charge: 'cream' } });
    setHallDemo('?halldemo=crest&hallrole=member');
    resetHallExtrasDemo();
    await assert.rejects(site.crest(1, { shape: 'banner', symbol: 'heart', field: 'teal', charge: 'cream' }));
    assert.equal(hallDemo().extras, 'crest');
    setHallDemo(null);
  });
});

describe('the ID card says since when you are a member', () => {
  it('reads the site\'s ISO join time (SaveShape::time), and ms', () => {
    assert.equal(sinceText('2026-12-08T10:00:00Z'), 'December 8, 2026');
    assert.equal(sinceText(Date.UTC(2026, 11, 8, 10)), 'December 8, 2026');
    assert.equal(sinceText(null), '');
    assert.equal(sinceText('not a time'), '');
  });
});

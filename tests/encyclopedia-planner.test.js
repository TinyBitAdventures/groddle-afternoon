/**
 * Players in Global (12-08, 12-09): where to buy things, every recipe by what it makes, and
 * "What do I need?". Built from the game data by tools/catalog/build.mjs (Sold by, planner.json,
 * each craftable item's plan for one) and tools/encyclopedia/build.mjs (recipes/all/,
 * recipes/planner/, the search, the learning quests' links); planned by
 * public/encyclopedia/planner-core.js.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { VENDOR_PROFILES } from '../public/js/vendor.js?v=0e29202e';
import { plan, planHtml, queryFor, readQuery } from '../public/encyclopedia/planner-core.js?v=5dc16046';

const pub = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
const json = (rel) => JSON.parse(read(rel));
const data = json('encyclopedia/items/planner.json');
const recipes = json('assets/content/recipes.json');
const search = json('encyclopedia/search.json');
const items = new Set(json('encyclopedia/items/data.json').items.filter((i) => i.status === 'source').map((i) => i.id));
const pageOf = (id) => (items.has(id) ? id : search.folded[`items:${id}`]?.match(/items\/([^/]+)\//)?.[1] || null);
const raw = (res) => Object.fromEntries(res.raw.map((r) => [r.id, r.n]));
const runs = (res) => Object.fromEntries(Object.entries(res.made).map(([id, m]) => [id, m.runs]));

describe('encyclopedia: Sold by', () => {
  it('lists each vendor that sells an item on its page, with the price and where the store stands', () => {
    let checked = 0;
    for (const v of Object.values(VENDOR_PROFILES)) {
      for (const o of v.offers) {
        const id = pageOf(o.classTsid);
        if (!id || !o.buyPrice) continue;
        const html = read(`encyclopedia/items/${id}/index.html`);
        const sold = /<h4 class="cat-sub-h">Sold by<\/h4>\s*<ul class="ency-vendors ency-vendors-where">([\s\S]*?)<\/ul>\n/.exec(html)?.[1] || '';
        const card = sold.split('<li>').find((li) => li.includes(`encyclopedia/stores/${v.key}/"`));
        assert.ok(card, `${id}: no ${v.label} under Sold by`);
        assert.ok(card.includes(`<span>${o.buyPrice.toLocaleString('en-US')} currants</span>`), `${id}: ${v.label} without its price ${o.buyPrice}`);
        assert.match(card, /On [\d,]+ streets?\. Nearest to where new players start: <a href=/, `${id}: ${v.label} without its streets`);
        checked += 1;
      }
    }
    assert.ok(checked > 300, `only ${checked} offers checked`);
  });

  it('names a store’s nearest streets on its page', () => {
    const html = read('encyclopedia/stores/groceries/index.html');
    assert.match(html, /<p class="ency-near">Nearest to where new players start: <a href="[^"]*streets\/[^"]+\/">/);
  });

  it('does not sell Meat: no store in catalog_stores.js has it (the Meat Collector and Meat Gumbo are other things)', () => {
    assert.ok(!Object.values(VENDOR_PROFILES).some((v) => v.offers.some((o) => o.classTsid === 'meat')));
    assert.ok(!read('encyclopedia/items/meat/index.html').includes('>Sold by<'));
    assert.match(read('encyclopedia/items/meat/index.html'), /Nibbled from a Piggy/);
  });
});

describe('encyclopedia: every recipe A to Z', () => {
  const az = read('encyclopedia/recipes/all/index.html');
  it('lists all of recipes.json once each, by what it makes, with filters', () => {
    const keys = Object.keys(recipes);
    assert.equal(keys.length, 332); // +1: bog_sac_powder (I554), +1: the Pocket-Size Potion (I1292)
    for (const k of keys) assert.equal(az.split(`<li class="rz-row" id="${k}"`).length - 1, 1, k);
    const names = [...az.matchAll(/<p class="rz-name">(?:<a [^>]*>)?([^<]+)/g)].map((m) => m[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&'));
    assert.deepEqual(names, names.slice().sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    for (const f of ['name="q"', 'name="kind"', 'name="tool"', 'name="skill"']) assert.ok(az.includes(f), f);
    const lem = /<li class="rz-row" id="lemburger"[\s\S]*?<\/li>/.exec(az)[0];
    for (const w of ['data-tool="mike_tyson_grill"', 'data-kind="food"', 'Famous Pugilist Grill', 'needs Grilling II', '10 energy', '1 second each', 'recipes/planner/?make=lemburger']) assert.ok(lem.includes(w), w);
  });

  it('puts every recipe in the search, so "lemburger recipe" finds it', async () => {
    const { addRows, createIndex, search: find } = await import('../public/encyclopedia/search-core.js?v=ec214beb');
    // The recipe rows load after search.json, in a file of their own (search-facts.mjs LAZY_ROWS).
    const rows = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'encyclopedia', search.rows.recipe), 'utf8'));
    assert.deepEqual(rows.map((e) => e.id).sort(), Object.keys(recipes).sort());
    const index = addRows(createIndex(search.entries, search.sections), rows);
    const { hits } = find(index, 'lemburger recipe');
    assert.equal(`${hits[0].e.s}:${hits[0].e.id}`, 'recipe:lemburger');
    assert.equal(hits[0].e.h, 'encyclopedia/items/lemburger/#recipe-lemburger');
  });
});

describe('encyclopedia: What do I need?', () => {
  it('plans 5 Lemburgers down to what you buy or gather (worked by hand from recipes.json)', () => {
    // Lemburger = Meat + Bun + Cheese + Creamy Catsup. Bun = Flour + Pinch of Salt; Flour = 5 Grain.
    // Creamy Catsup = Honey + Red + King of Condiments; Red = 2 Tomato + Onion + Butterfly Milk;
    // King of Condiments = 3 Pinch of Salt + 2 Black Pepper; Salt and Pepper are milled from 1 Allspice each.
    // Salt: 5 (buns) + 15 (kings) = 20; Pepper 10; Allspice 30; Grain 25.
    const res = plan(data, [{ id: 'lemburger', n: 5 }]);
    assert.deepEqual(raw(res), { meat: 5, cheese: 5, grain: 25, honey: 5, tomato: 10, onion: 5, milk_butterfly: 5, all_spice: 30 });
    assert.deepEqual(runs(res), { lemburger: 5, bun: 5, flour: 5, pinch_of_salt: 20, creamy_catsup: 5, red: 5, kings_of_condiments: 5, black_pepper: 10 });
    assert.deepEqual(res.tools.sort(), ['frying_pan', 'knife_and_board', 'mike_tyson_grill', 'saucepan', 'spice_mill']);
    // Energy: each make's, as the item pages give it, times the makes.
    const e = Object.values(res.made).reduce((n, m) => n + m.runs * data.recipes[m.key].e, 0);
    assert.equal(res.energy, e);
    // Cheapest vendors: Honey 4 (Emporium), Tomato 5 (Gardening Tools), Onion 4: 20 + 50 + 20.
    assert.equal(res.cost.known, 90);
  });

  it('plans a deep recipe: 2 Meat Tetrazzini, five steps down', () => {
    // Tetrazzini = 2 Meat + Plain Noodles + Tangy Sauce + Mushroom.
    // Noodles = Flour + Rice. Tangy = Secret Sauce + Sweet 'n' Sour. Secret = Egg + Black Pepper + Roux;
    // Roux = Butterfly Butter + Flour. Sweet 'n' Sour = Honey + Lemon + Red; Lemon = 4 Cherries (changed).
    const res = plan(data, [{ id: 'meat_tetrazzini', n: 2 }]);
    assert.deepEqual(raw(res), { meat: 4, mushroom: 2, rice: 2, grain: 20, egg_plain: 2, all_spice: 2, butterfly_butter: 2, honey: 2, cherry: 8, tomato: 4, onion: 2, milk_butterfly: 2 });
    assert.equal(runs(res).flour, 4);
    const depth = (n) => (n.kids ? 1 + Math.max(...n.kids.map(depth)) : 0);
    assert.ok(depth(res.tree[0]) >= 4);
  });

  it('rounds a recipe that makes more than one up to whole makes, and says what is left over', () => {
    const key = data.items.element_red.r[0];
    const per = data.recipes[key].o.find(([o]) => o === 'element_red')[1];
    assert.ok(per > 1);
    const res = plan(data, [{ id: 'element_red', n: per * 4 + 1 }]);
    assert.equal(res.made.element_red.runs, 5);
    assert.equal(res.made.element_red.left, per - 1);
  });

  it('changes the shopping list when you buy a step instead of making it', () => {
    const made = plan(data, [{ id: 'lemburger', n: 5 }]);
    const bought = plan(data, [{ id: 'lemburger', n: 5 }], { bun: 'buy' });
    assert.equal(raw(bought).bun, 5);
    assert.equal(raw(bought).grain, undefined);
    assert.equal(raw(bought).all_spice, 25);
    assert.equal(bought.cost.known, made.cost.known + 5 * 10);
    assert.ok(!bought.tools.includes('frying_pan'));
    const html = planHtml(data, bought, { toggles: true });
    assert.match(html, /data-item="bun" data-choice="make"/);
    assert.ok(!html.includes('data-item="flour"'));
    // The address keeps the choice: ?make=lemburger&n=5&buy=bun.
    assert.deepEqual(readQuery(queryFor([{ id: 'lemburger', n: 5 }], { bun: 'buy' }), data), { targets: [{ id: 'lemburger', n: 5 }], choices: { bun: 'buy' } });
  });

  it('shows the plan for one on each craftable item page, and the planner page and quests link it', () => {
    const lem = read('encyclopedia/items/lemburger/index.html');
    assert.match(lem, /<div class="pl-box" id="plan" data-planner="lemburger"/);
    assert.match(lem, /<script type="module" src="[^"]*encyclopedia\/planner\.js\?v=/);
    assert.ok(lem.includes('Sold by <a href="../../../encyclopedia/stores/emporium/">'), 'Honey on the shopping list, with its store');
    for (const id of Object.keys(data.items).filter((i) => data.items[i].r && items.has(i))) {
      assert.ok(read(`encyclopedia/items/${id}/index.html`).includes(`data-planner="${id}"`), id);
    }
    const page = read('encyclopedia/recipes/planner/index.html');
    assert.match(page, /data-planner-page/);
    assert.ok(page.includes('<option value="lemburger">Lemburger</option>'));
    assert.ok(read('encyclopedia/quests/grilling_make_level2_recipes/index.html').includes('recipes/planner/?make=lemburger&amp;n=3'));
    assert.ok(page.includes('?make=mexicali_eggs:7,'));
    assert.ok(existsSync(join(pub, 'encyclopedia/planner.css')));
  });
});

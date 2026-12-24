/**
 * I559 (Tower build cost calculator) + I607 (Foods ordered by energy):
 *  - /encyclopedia/how/tower-costs/ has an interactive floor-range calculator
 *    backed 100% by js/home-tower.js TOWER_JOBS, linked from the Encyclopedia
 *    home and Tower pages;
 *  - /encyclopedia/foods/ lists every food and energy drink from
 *    assets/content/making-items.json ordered by energy descending, with mood,
 *    stack size, energy-tier jump links, energy-tank filter, tool/kind filters
 *    and sorting, linked from the Encyclopedia home and cooking/recipe pages;
 *  - zero em-dashes or en-dashes, theme tokens only in new CSS, valid markup,
 *    and `node tools/encyclopedia/build.mjs --check` passes.
 *
 * Run: node --test tests/encyclopedia-tower-food-i559-i607.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOWER_CONFIG, TOWER_IMG_COST, TOWER_JOBS, TOWER_MIN_LEVEL, projectRequirements } from '../public/js/home-tower.js?v=18a7e37b';
import { sumTowerRange } from '../public/encyclopedia/tower-calc.js?v=70127b46';
import { ENERGY_TIERS, FOODS_PATH } from '../tools/encyclopedia/foods.mjs';

const spike = join(import.meta.dirname, '..');
const pub = join(spike, 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
const readSpike = (rel) => readFileSync(join(spike, rel), 'utf8');

const towerHtml = read('encyclopedia/how/tower-costs/index.html');
const foodsHtml = read('encyclopedia/foods/index.html');
const homeHtml = read('encyclopedia/index.html');
const search = JSON.parse(read('encyclopedia/search.json'));
const makingItems = JSON.parse(read('assets/content/making-items.json')).items;

describe('I559: Tower build cost calculator', () => {
  it('writes the calculator markup, script, styles and authoritative JSON from TOWER_JOBS', () => {
    assert.ok(existsSync(join(pub, 'encyclopedia/how/tower-costs/index.html')));
    assert.ok(existsSync(join(pub, 'encyclopedia/tower-calc.js')));
    assert.ok(existsSync(join(pub, 'encyclopedia/costs.css')));

    assert.match(towerHtml, /id="calculator" data-tower-calc/);
    assert.match(towerHtml, /<select name="from">/);
    assert.match(towerHtml, /<select name="to">/);
    assert.match(towerHtml, /data-preset-from="0" data-preset-to="9"/);
    assert.match(towerHtml, /<script type="module" src="\.\.\/\.\.\/\.\.\/encyclopedia\/tower-calc\.js\?v=[0-9a-f]{8}"><\/script>/);

    const m = /<script type="application\/json" id="tower-calc-data">([\s\S]*?)<\/script>/.exec(towerHtml);
    assert.ok(m, 'embedded #tower-calc-data JSON');
    const data = JSON.parse(m[1]);
    assert.equal(data.startFloors, TOWER_CONFIG.START_FLOORS);
    assert.equal(data.maxFloors, TOWER_CONFIG.MAX_FLOORS);
    assert.equal(data.planImg, TOWER_IMG_COST);
    assert.equal(data.minLevel, TOWER_MIN_LEVEL);
    assert.deepEqual(data.steps.map((s) => s.id), Object.keys(TOWER_JOBS));

    // Verify every single project matches projectRequirements() from home-tower.js.
    for (const step of data.steps) {
      const wantItems = {};
      const wantWork = {};
      let wantEnergy = 0;
      for (const r of projectRequirements(step.id)) {
        if (r.type === 'item') wantItems[r.classId] = (wantItems[r.classId] || 0) + r.need;
        else if (r.type === 'work') {
          wantWork[r.classId] = (wantWork[r.classId] || 0) + r.need;
          wantEnergy += r.need * (r.energy || 0);
        }
      }
      assert.deepEqual(step.items, wantItems, `${step.id} items`);
      assert.deepEqual(step.work, wantWork, `${step.id} work`);
      assert.equal(step.energy, wantEnergy, `${step.id} energy`);
    }
  });

  it('computes exact cumulative totals for full Tower, base Tower, partial floor ranges and single floors', () => {
    const data = JSON.parse(/<script type="application\/json" id="tower-calc-data">([\s\S]*?)<\/script>/.exec(towerHtml)[1]);

    // Whole Tower (floors 1 to 9)
    const whole = sumTowerRange(data, 0, 9);
    assert.equal(whole.includesPlan, true);
    assert.equal(whole.steps.length, 8);
    assert.deepEqual(whole.items, {
      grade_aa_earth_block: 720,
      general_building_permit: 8,
      snail: 368,
      girder: 144,
      wall_segment: 72,
      beam: 70,
      metal_post: 140,
      string: 1484,
    });
    assert.deepEqual(whole.work, { shovel: 20, construction_tool: 300, tinkertool: 280 });
    assert.equal(whole.energy, 12500);

    // Just the Tower (floors 1 to 2)
    const base = sumTowerRange(data, 0, 2);
    assert.equal(base.includesPlan, true);
    assert.deepEqual(base.steps.map((s) => s.id), ['job_cult_tower']);
    assert.equal(base.energy, 1300);

    // Partial range: currently on Floor 3, building up to Floor 6 (Floors 4, 5, 6)
    const mid = sumTowerRange(data, 3, 6);
    assert.equal(mid.includesPlan, false);
    assert.deepEqual(mid.steps.map((s) => s.id), ['job_tower_floor_4', 'job_tower_floor_5', 'job_tower_floor_6']);
    assert.deepEqual(mid.items, {
      wall_segment: 24,
      grade_aa_earth_block: 240,
      girder: 48,
      snail: 72,
      beam: 24,
      metal_post: 48,
      string: 477,
      general_building_permit: 3,
    });
    assert.deepEqual(mid.work, { construction_tool: 105, tinkertool: 105 });
    assert.equal(mid.energy, 4200);

    // Invalid range (from >= to) clamps to the next valid floor above `from`
    const clamped = sumTowerRange(data, 5, 4);
    assert.equal(clamped.from, 5);
    assert.equal(clamped.to, 6);
    assert.deepEqual(clamped.steps.map((s) => s.id), ['job_tower_floor_6']);
  });

  it('is linked from the Encyclopedia home and Tower pages', () => {
    assert.ok(homeHtml.includes('href="how/tower-costs/"'), 'home How do I strip');
    assert.ok(homeHtml.includes('href="how/tower-costs/#calculator"'), 'home more-ways calculator link');
    for (const id of Object.keys(TOWER_JOBS)) {
      assert.ok(read(`encyclopedia/feats/${id}/index.html`).includes('encyclopedia/how/tower-costs/'), id);
    }
    assert.ok(read('encyclopedia/quests/build_a_tower/index.html').includes('encyclopedia/how/tower-costs/'));
    assert.ok(read('encyclopedia/items/furniture_tower_chassis/index.html').includes('encyclopedia/how/tower-costs/'));
    assert.ok(read('encyclopedia/items/tower_expander/index.html').includes('encyclopedia/how/tower-costs/'));
  });
});

describe('I607: Foods ordered by energy', () => {
  const expected = Object.entries(makingItems)
    .filter(([, m]) => (m.use?.kind === 'food' || m.use?.kind === 'drink') && (Number(m.use?.energy) || 0) > 0)
    .map(([id, m]) => ({
      id,
      energy: Number(m.use.energy),
      mood: Number(m.use.mood) || 0,
      stackMax: Math.max(1, Number(m.stackMax) || 1),
      kind: m.use.kind,
      foodBonus: Array.isArray(m.tags) && m.tags.includes('foodbonus'),
    }));

  it('writes /encyclopedia/foods/ with its script, stylesheet and every energy food/drink ordered high to low', () => {
    assert.ok(existsSync(join(pub, 'encyclopedia/foods/index.html')));
    assert.ok(existsSync(join(pub, 'encyclopedia/foods.js')));
    assert.ok(existsSync(join(pub, 'encyclopedia/foods.css')));

    assert.match(foodsHtml, /<h1>Foods by energy<\/h1>/);
    assert.match(foodsHtml, /<link rel="stylesheet" href="\.\.\/\.\.\/encyclopedia\/foods\.css\?v=[0-9a-f]{8}" \/>/);
    assert.match(foodsHtml, /<script type="module" src="\.\.\/\.\.\/encyclopedia\/foods\.js\?v=[0-9a-f]{8}"><\/script>/);

    // Every food and energy drink appears once, in strictly non-increasing energy order.
    const trMatches = [...foodsHtml.matchAll(/<tr(?: id="([^"]+)")? class="foods-row" data-energy="(\d+)" data-mood="(-?\d+)" data-stack-energy="(\d+)"[\s\S]*?href="\.\.\/\.\.\/encyclopedia\/items\/([a-z0-9_]+)\/"[\s\S]*?<\/tr>/g)];
    assert.equal(trMatches.length, expected.length, `expected ${expected.length} rows, got ${trMatches.length}`);

    const seen = new Map();
    let prevEnergy = Infinity;
    for (const m of trMatches) {
      const energy = Number(m[2]);
      const mood = Number(m[3]);
      const stackEnergy = Number(m[4]);
      const id = m[5];
      assert.ok(energy <= prevEnergy, `${id} (${energy}) came after ${prevEnergy}`);
      prevEnergy = energy;
      assert.ok(!seen.has(id), `duplicate row for ${id}`);
      seen.set(id, { energy, mood, stackEnergy, html: m[0] });
    }

    for (const item of expected) {
      const row = seen.get(item.id);
      assert.ok(row, `missing ${item.id}`);
      assert.equal(row.energy, item.energy, `${item.id} energy`);
      assert.equal(row.mood, item.mood, `${item.id} mood`);
      assert.equal(row.stackEnergy, item.energy * item.stackMax, `${item.id} stackEnergy`);
      if (item.foodBonus) assert.ok(row.html.includes('data-bonus="yes"'), `${item.id} foodbonus`);
    }

    // Spot-check highest food and mood-bearing drinks.
    assert.equal(trMatches[0][5], 'potians_feast');
    assert.equal(Number(trMatches[0][2]), 1000);
    assert.equal(seen.get('earthshaker').energy, 30);
    assert.equal(seen.get('earthshaker').mood, 10);
    assert.equal(seen.get('bubble_tea').energy, 10);
    assert.equal(seen.get('bubble_tea').mood, 30);
    assert.equal(seen.get('lemon_juice').mood, -5);
  });

  it('has interactive filters, energy-tank input, sort controls and working tier jump links', () => {
    for (const control of ['name="q"', 'name="max"', 'name="kind"', 'name="tool"', 'name="sort"']) {
      assert.ok(foodsHtml.includes(control), `missing filter control ${control}`);
    }
    for (const tier of ENERGY_TIERS) {
      assert.ok(foodsHtml.includes(`href="#${tier.id}"`), `missing jump link #${tier.id}`);
      assert.ok(foodsHtml.includes(`id="${tier.id}"`), `missing target row id="${tier.id}"`);
    }
  });

  it('is linked from the Encyclopedia home, Recipes/Cooking sections and search.json', () => {
    assert.match(homeHtml, /<a class="ency-card" href="foods\/">[\s\S]*?Foods by energy <span class="count">\d+<\/span>/);
    assert.ok(homeHtml.includes('href="foods/">Foods by energy</a>'));
    assert.ok(read('encyclopedia/recipes/index.html').includes('href="../foods/">Foods by energy</a>'));
    assert.ok(read('encyclopedia/recipes/all/index.html').includes('href="../../foods/">Foods by energy</a>'));
    assert.ok(read('encyclopedia/recipes/frying_pan/index.html').includes('encyclopedia/foods/">Foods by energy</a>'));
    assert.ok(read('encyclopedia/recipes/mike_tyson_grill/index.html').includes('encyclopedia/foods/">Foods by energy</a>'));

    const entry = search.entries.find((e) => e.s === 'foods');
    assert.ok(entry, 'foods search entry');
    assert.equal(entry.h, FOODS_PATH);
    assert.ok(search.sections.some((s) => s.key === 'foods'));
  });
});

describe('I559 + I607: hygiene, theme tokens and build --check', () => {
  it('has zero em-dashes or en-dashes and uses theme tokens only in new CSS', () => {
    const sourceFiles = [
      'tools/encyclopedia/foods.mjs',
      'tools/encyclopedia/cost-guides.mjs',
      'public/encyclopedia/tower-calc.js',
      'public/encyclopedia/foods.js',
      'public/encyclopedia/foods.css',
      'public/encyclopedia/costs.css',
    ];
    for (const f of sourceFiles) {
      const text = readSpike(f);
      assert.doesNotMatch(text, /[—–]/, `${f} contains em/en dash`);
    }
    assert.doesNotMatch(towerHtml.split('<main')[1], /[—–]/, 'tower-costs main');
    assert.doesNotMatch(foodsHtml.split('<main')[1], /[—–]/, 'foods main');

    const foodsCss = read('encyclopedia/foods.css');
    assert.doesNotMatch(foodsCss, /#[0-9a-f]{3,8}\b|rgba?\(|hsl/i, 'foods.css uses theme tokens only');
    const calcCss = read('encyclopedia/costs.css').split('I559')[1] || '';
    assert.doesNotMatch(calcCss, /#[0-9a-f]{3,8}\b|rgba?\(|hsl/i, 'costs.css I559 section uses theme tokens only');
  });

  it('passes node tools/encyclopedia/build.mjs --check', () => {
    const run = spawnSync(process.execPath, [join(spike, 'tools/encyclopedia/build.mjs'), '--check'], { encoding: 'utf8', timeout: 120_000 });
    assert.equal(run.status, 0, run.stderr || run.stdout);
  });
});

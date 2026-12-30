// #894 (a player's Make window ideas, Austin approved 2026-12-02; both are the remake's own):
//   I329 Find: beside an ingredient you are short of that a vendor sells, a Find button sets the
//        route to the nearest vendor that sells it, of any kind (Potatoes: the Produce Vendor, the
//        Gardening Tools Vendor or Uncle Friendly's Emporium), through the vendor finder.
//   I330 the count goes past what you can make now (up to the recipe's batch limit), Make greys out
//        while it is too high, and each ingredient row names the amount for that count.
// Glitch hid the count picker while you were short (MakingDetailsUI.as setTitle 165-181) and its
// Make window had no Find.
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VENDOR_FINDER_TEXT, kindsSelling, vendorKinds } from '../public/js/vendor-finder.js?v=c68672d5';
import { vendorFinderFeature } from '../public/js/features/vendor-finder-feature.js?v=288b4d0c';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=4d09978b';
import { applyStreetIndex } from '../public/js/street-loader.js?v=d2ec8002';
import { MAKE_COUNT_FALLBACK, clampMakeCount, haveLine, ingredientNeed, makeCountCap, makeCountFits, makeTooManyLine } from '../public/js/make-ingredients.js?v=bcbf4899';
import { DEFAULT_TASK_LIMIT } from '../public/js/making.js?v=221328fd';

const PUB = new URL('../public/', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, PUB), 'utf8');
const ecology = JSON.parse(read('assets/content/street-ecology.json'));
const index = JSON.parse(read('assets/streets/index.json'));
applyStreetIndex(index);
const game = read('game.js');

const G = (t) => String(t).replace(/^L/, 'G');

describe('#894 I329: which vendors sell an ingredient (js/vendor-finder.js kindsSelling)', () => {
  const kinds = vendorKinds(ecology, index);
  it('Potatoes: the Produce Vendor, the Gardening Tools Vendor and Uncle Friendly\'s Emporium (catalog_stores.js)', () => {
    assert.deepEqual(kindsSelling(kinds, 'potato'), ['produce', 'gardening_tools', 'emporium']);
  });
  it('nothing for an unknown class', () => {
    assert.deepEqual(kindsSelling(kinds, 'no_such_thing'), []);
    assert.deepEqual(kindsSelling(kinds, ''), []);
  });
  it('a kind that stands nowhere is left out', () => {
    assert.deepEqual(kindsSelling(kinds.filter((k) => k.key !== 'produce'), 'potato'), ['gardening_tools', 'emporium']);
  });
});

describe('#894 I329: Find routes to the nearest of several kinds (features/vendor-finder-feature.js)', () => {
  afterEach(() => vendorFinderFeature._reset());
  const kinds = vendorKinds(ecology, index);
  const byKey = Object.fromEntries(kinds.map((k) => [k.key, k]));
  function engine(over = {}) {
    const toasts = [];
    const data = {};
    const asked = [];
    return {
      toasts, data, asked,
      streetTsid: 'GLI2V0UN7RD1T2J',
      toast: (t) => toasts.push(t),
      pushActivity() {},
      setData: (k, v) => { data[k] = v; },
      query: (name, action, opts) => {
        asked.push([name, action, opts]);
        // The Map's route: the nearest of the streets given (here, the Emporium's).
        if (action === 'set') return { ok: true, route: { destination: byKey.emporium.streets[0] } };
        return null;
      },
      ...over,
    };
  }

  it('the feature names the sellers that stand somewhere', () => {
    setStreetEcologyCatalog(ecology);
    assert.deepEqual(vendorFinderFeature.vendorFinderSellers('potato'), ['produce', 'gardening_tools', 'emporium']);
  });

  it('one route to the nearest street with any of them, said by the kind standing there', () => {
    setStreetEcologyCatalog(ecology);
    const e = engine();
    const res = vendorFinderFeature.vendorFinderFind(['produce', 'gardening_tools', 'emporium'], e);
    const set = e.asked.filter(([, a]) => a === 'set');
    assert.equal(set.length, 1, 'one route, not three');
    const want = [...new Set([...byKey.produce.streets, ...byKey.gardening_tools.streets, ...byKey.emporium.streets])].sort();
    const { goalAt, ...asked } = set[0][2]; // I355: the route goes on to the vendor (route-goal-i355.test.js)
    assert.deepEqual(asked, { to: want, source: 'player' });
    assert.equal(res.key, 'emporium');
    // lane polish1202: a street named after the vendor isn't said twice.
    assert.match(res.line, /Uncle Friendly's Emporium (is in .+\. It )?is set as your destination\./);
    assert.doesNotMatch(res.line, /Emporium is in Uncle Friendly's Emporium/);
    assert.equal(e.toasts[0], res.line);
    assert.match(e.data.vendorFinder, /^produce\+gardening_tools\+emporium@G/);
  });

  it('one of them on this street: says so and sets nothing', () => {
    setStreetEcologyCatalog(ecology);
    const e = engine({ streetTsid: G(byKey.gardening_tools.streets[0]) });
    const res = vendorFinderFeature.vendorFinderFind(['produce', 'gardening_tools'], e);
    assert.equal(res.here, true);
    assert.equal(res.key, 'gardening_tools');
    assert.deepEqual(e.asked.map(([, a]) => a), ['here'], 'I355: only the way to it on this street');
  });

  it('no road to any of them: the Map\'s refusal, else the plain line', () => {
    setStreetEcologyCatalog(ecology);
    const res = vendorFinderFeature.vendorFinderFind(['produce', 'emporium'], engine({ query: () => null }));
    assert.equal(res.ok, false);
    assert.equal(res.line, VENDOR_FINDER_TEXT.noneOf());
    assert.ok(!/—/.test(res.line), 'no em dash');
  });

  it('a single key still works as the top bar asks it', () => {
    setStreetEcologyCatalog(ecology);
    const res = vendorFinderFeature.vendorFinderFind('emporium', engine());
    assert.equal(res.ok, true);
    assert.equal(res.key, 'emporium');
  });
});

describe('#894 I330: the count goes past what you can make now (js/make-ingredients.js)', () => {
  it('the top is the batch limit, with nothing to make yet', () => {
    assert.equal(makeCountCap(11, 0), 11);
    assert.equal(makeCountCap(11, 4), 11);
    assert.equal(makeCountCap(DEFAULT_TASK_LIMIT, 0), 99);
  });
  it('a verb batch (no limit) goes to 99, or to what you can make when more', () => {
    assert.equal(MAKE_COUNT_FALLBACK, DEFAULT_TASK_LIMIT);
    assert.equal(makeCountCap(Infinity, 3), 99);
    assert.equal(makeCountCap(Infinity, 250), 250);
  });
  it('a count is kept within 1 and the top', () => {
    assert.equal(clampMakeCount(5, 11), 5);
    assert.equal(clampMakeCount(40, 11), 11);
    assert.equal(clampMakeCount(0, 11), 1);
    assert.equal(clampMakeCount('x', 11), 1);
  });
  it('Make takes a count only when it fits what you can make now', () => {
    assert.equal(makeCountFits(1, 0), false, 'short of everything: grey');
    assert.equal(makeCountFits(3, 2), false, 'too many: grey');
    assert.equal(makeCountFits(2, 2), true, 'back down: Make again');
    assert.equal(makeTooManyLine(2), 'You can make up to 2 now.');
  });
  it('each ingredient row names the amount for the count, and is short against it', () => {
    assert.equal(ingredientNeed(2, 5), 10);
    assert.equal(ingredientNeed(1, 1), 1);
    assert.deepEqual(haveLine(4, ingredientNeed(2, 1)), { text: 'You have 4', short: false });
    assert.deepEqual(haveLine(4, ingredientNeed(2, 3)), { text: 'You only have 4!', short: true });
  });
});

describe('#894: the Make window (game.js)', () => {
  const detail = game.slice(game.indexOf('const calcMaxMake = () => {'), game.indexOf("list.hidden = false;\n  list.innerHTML = '';"));
  it('the count row goes to the batch limit, not to what you can make', () => {
    assert.match(detail, /const taskLimit = recipeTaskLimit\(recipe, pc\.imaginationUpgrades\);\n\s*const countCap = makeCountCap\(taskLimit, maxMake\);/);
    assert.match(detail, /makeQty = clampMakeCount\(makeQty, countCap\);/);
    assert.match(detail, /max="\$\{countCap\}"/);
    assert.match(detail, /makeQty = clampMakeCount\(n, liveCap\);/);
    assert.doesNotMatch(detail, /Math\.min\(maxMake \|\| 1, n\)/, 'the old clamp to what you can make');
  });
  it('Make greys out while the count is too high, and Make refuses it', () => {
    assert.match(detail, /data-make-go \$\{go0\.fits \? '' : go0\.why \? `aria-disabled="true" data-why-off="\$\{escapeHtml\(go0\.why\)\}" title="\$\{escapeHtml\(go0\.why\)\}"` : 'disabled'\}/);
    assert.match(detail, /go\.disabled = !st\.fits && !st\.why;\n\s*markOff\(go, st\.fits \? '' : st\.why\);/);
    assert.match(detail, /if \(!makeCountFits\(makeQty, calcMaxMake\(\)\.max\)\) return;\n\s*runMakeCraft\(key, makeQty\);/);
  });
  it('the ingredient rows follow the count', () => {
    assert.match(detail, /makeIngredientRowHtml\(recipe, i, recipeOpts, makeQty\)/);
    assert.match(game, /function makeIngredientRowHtml\(recipe, input, recipeOpts, count = 1\) \{[\s\S]{0,200}const need = ingredientNeed\(input\.qty, count\);/);
    // MakingComponentUI.as 60-62: the plural name when the amount is not 1 ("30 Potatoes").
    assert.match(game, /const lab = need !== 1 && one === itemName\(input\.classTsid\) \? itemName\(input\.classTsid, need\) : one;/);
  });
  it('a short ingredient a vendor sells has Find, which asks the vendor finder for all its sellers', () => {
    assert.match(game, /const sellers = hv\.short \? features\.query\('vendorFinderSellers', input\.classTsid, engine\) \|\| \[\] : \[\];/);
    assert.match(game, /data-make-ingredient-find=/);
    assert.match(game, /features\.query\('vendorFinderFind', kinds, engine, /);
  });
  it('Classic styles Find as its other row buttons', () => {
    assert.match(read('css/classic.css'), /\[data-make-ingredient-make\], \[data-make-ingredient-find\]/);
  });
});

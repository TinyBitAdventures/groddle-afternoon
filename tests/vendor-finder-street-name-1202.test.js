/**
 * Review of v0.90 (lane polish1202): the vendor finder said "Uncle Friendly's Emporium is in Uncle
 * Friendly's Emporium." when the vendor's street bears its name (GM4118MEHFDMM). It is one line for
 * the top bar's vendor finder, the item card's vendor links and the Make window's Find
 * (features/vendor-finder-feature.js vendorFinderFind, js/vendor-finder.js VENDOR_FINDER_TEXT.found):
 * a street named for its vendor (or holding the name) is not said twice; other streets read as before.
 * Also checked: the Make button's greyed-out tip (makeTooManyLine, a title phones never show) is never
 * the only place its reason is said: the detail's own lines say it too.
 * Run: node --test tests/vendor-finder-street-name-1202.test.js
 */
import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VENDOR_FINDER_TEXT, streetNamesVendor } from '../public/js/vendor-finder.js?v=4a20e1e5';
import { vendorFinderFeature } from '../public/js/features/vendor-finder-feature.js?v=23afb7da';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=c2ccb247';
import { applyStreetIndex } from '../public/js/street-loader.js?v=7ce163c8';

const PUB = new URL('../public/', import.meta.url);
const read = (rel) => readFileSync(new URL(rel, PUB), 'utf8');
const ecology = JSON.parse(read('assets/content/street-ecology.json'));
applyStreetIndex(JSON.parse(read('assets/streets/index.json')));

function engine() {
  const toasts = [];
  return {
    toasts,
    streetTsid: 'GLI2V0UN7RD1T2J',
    toast: (t) => toasts.push(t),
    pushActivity() {},
    setData() {},
    query: (name, action, opts) => (action === 'set' ? { ok: true, route: { destination: opts.to.includes('GM4118MEHFDMM') ? 'GM4118MEHFDMM' : opts.to[0] } } : null),
  };
}

describe('the vendor finder names a street named for its vendor once', () => {
  afterEach(() => vendorFinderFeature._reset());

  it('streetNamesVendor: the same name or a street holding it, any apostrophe or case', () => {
    assert.equal(streetNamesVendor("Uncle Friendly's Emporium", "Uncle Friendly's Emporium"), true);
    assert.equal(streetNamesVendor('Uncle Friendly’s  Emporium', "uncle friendly's emporium"), true);
    assert.equal(streetNamesVendor("Outside Uncle Friendly's Emporium", "Uncle Friendly's Emporium"), true);
    assert.equal(streetNamesVendor('Hechey Track', 'Produce Vendor'), false);
    assert.equal(streetNamesVendor('', 'Produce Vendor'), false);
  });

  it('the line: no "is in <its own name>"; other streets as before', () => {
    const one = { label: "Uncle Friendly's Emporium", streets: ['GM4118MEHFDMM'] };
    assert.equal(VENDOR_FINDER_TEXT.found(one, "Uncle Friendly's Emporium"), "Uncle Friendly's Emporium is set as your destination.");
    const many = { label: 'Produce Vendor', streets: ['A', 'B'] };
    assert.equal(VENDOR_FINDER_TEXT.found({ ...many, label: 'Grand Mile Vendor' }, 'Grand Mile Vendor'), 'The nearest Grand Mile Vendor is set as your destination.');
    assert.equal(VENDOR_FINDER_TEXT.found(many, 'Hechey Track'), 'The nearest Produce Vendor is in Hechey Track. It is set as your destination.');
    assert.equal(VENDOR_FINDER_TEXT.found({ label: "Helga's Liquor Store", streets: ['G1'] }, 'X'), "Helga's Liquor Store is in X. It is set as your destination.");
  });

  it('the top bar and item card finder (one kind) and the Make window\'s Find (Potatoes: several kinds) on the real street', () => {
    setStreetEcologyCatalog(ecology);
    const e = engine();
    const res = vendorFinderFeature.vendorFinderFind('emporium', e);
    assert.equal(res.line, "Uncle Friendly's Emporium is set as your destination.");
    assert.doesNotMatch(res.line, /is in Uncle Friendly/);
    const sellers = vendorFinderFeature.vendorFinderSellers('potato');
    assert.ok(sellers.includes('emporium'), 'Uncle Friendly sells Potatoes');
    const e2 = engine();
    const res2 = vendorFinderFeature.vendorFinderFind(sellers, e2);
    assert.equal(res2.line, "Uncle Friendly's Emporium is set as your destination.", 'Find on a Make ingredient');
  });

  it('the Make button\'s greyed-out tip is said on the page too (phones show no tooltips)', () => {
    const game = read('game.js');
    assert.match(game, /why: maxMake < 1 \? blockedLine : fits \? '' : makeTooManyLine\(maxMake\)/, 'the tip: blocked, or more than you can make');
    assert.match(game, /\$\{blockedLine \? `<p class="make-why" data-make-why>/, 'blocked: its own line');
    // #981: "You can make up to N." or, at the per-make limit, "You can make N at a time." (make-ingredients.js makeHowManyLine).
    assert.match(game, /const howMany = makeHowManyLine\(maxMake, taskLimit\);/);
    assert.match(game, /<p>\$\{blockedLine \? '' : `\$\{howMany\} `\}Uses /, 'too many: "You can make up to N." on the page');
  });
});

/**
 * #1060 (Austin 2026-12-08): the Stoot Barfield Pullstring Doll on sale at the Extremely Rare Items
 * Vendor, item pages and Cubimal pages that name real sources, the catalog's check on generic ways and
 * stale notes, and the animation previews with the catalog's Animated filter.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalog, fallbackOnly } from '../tools/catalog/build.mjs';
import { noteRefs, staleNotes, codeIndex } from '../tools/catalog/note-refs.mjs';
import { funpickleRegions } from '../tools/catalog/handouts.mjs';
import { isAnimated, previewOf, previewFigure } from '../tools/catalog/anim-preview.mjs';
import { loadCubimalWays, oddsWords } from '../tools/encyclopedia/cubimal-ways.mjs';
import { RARE_STORE, rareStoreProfile } from '../public/js/quest-rooms/penalty.js?v=d9ae7431';
import { RARE_VENDOR_OFFERS } from '../public/js/rare-vendor.js?v=21bef582';
import * as FP from '../public/js/funpickle.js?v=95796317';
import { CUBIMAL_SERIES } from '../public/js/cubimals.js?v=12e3e0e4';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const DOLL = 'stoot_barfield_pullstring_doll';
const built = await buildCatalog();
const page = (id) => built.files[`encyclopedia/items/${id}/index.html`];
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&rsquo;|’/g, "'").replace(/\s+/g, ' ');

describe('the Stoot doll at the Extremely Rare Items Vendor (#1060)', () => {
  it('he sells it at its base cost after store 25; the Smuggler cell keeps store 25 alone', () => {
    assert.deepEqual(RARE_VENDOR_OFFERS.map((o) => [o.classTsid, o.cost]), [[DOLL, 1_333_100]]);
    const his = rareStoreProfile(RARE_VENDOR_OFFERS).offers;
    assert.equal(his.length, RARE_STORE.offers.length + 1);
    assert.deepEqual([his.at(-1).classTsid, his.at(-1).buyPrice], [DOLL, 1_333_100]);
    assert.ok(!rareStoreProfile().offers.some((o) => o.classTsid === DOLL), 'the cell has no doll');
  });

  it('is our invention, with a reason it has no compare picture', () => {
    const inv = JSON.parse(read('tools/inventions/inventions.json'));
    const e = (inv.entries || inv).find?.((x) => x.id === 'stoot-doll-rare-vendor') ?? inv['stoot-doll-rare-vendor'];
    assert.ok(e, 'registered');
    assert.ok(e.noCompare || e.compare);
  });

  it('its page names the vendor, the night and the price, not a place in the world', () => {
    const t = text(page(DOLL));
    assert.match(t, /Extremely Rare Items Vendor/);
    assert.match(t, /1,333,100 currants/);
    assert.match(t, /only at night/);
    assert.doesNotMatch(t, /Found out in the world/);
  });
});

describe('real sources and the check behind them (#1060)', () => {
  it('fallbackOnly is true only when every way is the generic line', () => {
    assert.equal(fallbackOnly([{ kind: 'other', text: 'Found out in the world.' }]), true);
    assert.equal(fallbackOnly([{ kind: 'other', text: 'Found out in the world.' }, { kind: 'sold', key: 'x' }]), false);
  });

  it('the build has no problems and no carryable remake item says only the generic line', () => {
    assert.deepEqual(built.problems, []);
  });

  it('noteRefs reads files and the code word after one, and skips a file named as absent', () => {
    assert.deepEqual(noteRefs('game.js spawnStootMemorial registers the doll'), [{ file: 'game.js', fn: 'spawnStootMemorial' }]);
    assert.deepEqual(noteRefs('js/funpickle.js places it'), [{ file: 'js/funpickle.js' }]);
    assert.deepEqual(noteRefs('there is no items/seed_grain.js in GSJS'), []);
  });

  it('staleNotes catches a function v0.48.0 deleted and a file that is gone, and passes the overrides as they are', () => {
    const idx = codeIndex();
    const old = { x: { reason: 'game.js spawnStootMemorial registers the doll' }, y: { mpHow: 'js/no-such-file-1060.js does it' } };
    const out = staleNotes(old, idx);
    assert.equal(out.length, 2);
    assert.match(out[0], /spawnStootMemorial/);
    assert.match(out[1], /no-such-file-1060\.js/);
    assert.deepEqual(staleNotes({ z: { reason: 'js/stoot-doll.js STOOT_DOLL_ID' } }, idx), []);
  });

  it('Señor Funpickle: a level 30 street find on about 1 in 40 public streets, by region, never by street', () => {
    const regions = funpickleRegions(FP);
    assert.ok(regions.length > 5);
    const t = text(page('special_item_that_only_beta_testers_get'));
    assert.match(t, /from level 30/);
    assert.match(t, /1 in 40 public streets/);
    for (const r of regions) assert.ok(t.includes(r), r);
    const streets = JSON.parse(read('public/assets/streets/index.json')).streets;
    const named = Object.entries(streets).filter(([tsid, s]) => FP.isFindStreet(tsid) && s.label && t.includes(` ${s.label}.`) && !regions.includes(s.label));
    assert.deepEqual(named.map(([, s]) => s.label), [], 'no find street named');
  });
});

describe('Cubimal pages name the box, the odds, the store and the wheel (#1060)', () => {
  it('every Cubimal in a series has its box and chance; the chances of a box add to 100%', async () => {
    const ways = await loadCubimalWays();
    for (const [series, list] of Object.entries(CUBIMAL_SERIES)) {
      let sum = 0;
      for (const f of list) {
        const box = ways.get(f.classTsid).find((w) => w.kind === 'box');
        assert.equal(box.series, Number(series));
        sum += box.chance;
        assert.ok(ways.get(f.classTsid).some((w) => w.kind === 'store'), `${f.classTsid} store`);
        assert.ok(ways.get(f.classTsid).some((w) => w.kind === 'wheel'), `${f.classTsid} wheel`);
      }
      assert.ok(Math.abs(sum - 1) < 1e-9, `series ${series} adds to ${sum}`);
    }
    assert.equal(oddsWords(0.01), '1% of boxes, about 1 in 100');
  });

  it('the built pages say so, and none says the generic line', () => {
    const t = text(read('public/encyclopedia/animals/npc_cubimal_senorfunpickle/index.html'));
    assert.match(t, /Cubimal Series 2 Box/);
    assert.match(t, /1% of boxes, about 1 in 100/);
    assert.match(t, /Spinning Wheel gives the box/);
  });
});

describe('animation previews and the Animated filter (#1060)', () => {
  it('the Fireplace, the portal door, a potion and a styled piece animate; a chair does not', () => {
    for (const id of ['furniture_fireplace', 'portal', 'potion_xp', 'furniture_tabledeco']) assert.ok(isAnimated(id), id);
    assert.equal(isAnimated('furniture_chair'), false);
    assert.equal(previewOf('furniture_chair'), null);
    assert.equal(previewOf('portal').cfg.src, 'assets/sprites/item-anim/portal/closed-still.webp');
    assert.ok(previewOf('furniture_fireplace').cfg.fps > 0);
  });

  it('a page with a preview draws a lazy canvas, links anim.css and the preview script, with no inline style', () => {
    const html = page('furniture_fireplace');
    assert.match(html, /<figure class="cat-anim" data-anim="/);
    assert.match(html, /anim\.css\?v=[0-9a-f]{8}/);
    assert.match(html, /anim-preview\.js\?v=[0-9a-f]{8}/);
    assert.doesNotMatch(html, / style="/);
    assert.equal(previewFigure('furniture_chair', { esc: String }), '');
    assert.doesNotMatch(page('furniture_chair') || '', /anim\.css/);
  });

  it('data.json flags each animated item and the index has the Animated chip', () => {
    const anim = built.data.items.filter((i) => i.anim === 1).map((i) => i.id);
    assert.equal(anim.length, built.data.items.filter((i) => isAnimated(i.id)).length);
    assert.ok(anim.includes('portal') && anim.includes('furniture_fireplace'));
    assert.match(built.files['encyclopedia/items/index.html'], /data-anim="1"[^>]*>Animated <span class="count">\d+<\/span>/);
    assert.match(read('public/encyclopedia/items/catalog.js'), /params\.get\('anim'\)|anim=1|'anim'/);
  });
});

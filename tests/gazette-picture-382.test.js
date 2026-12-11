/**
 * Idea I382 (Austin 2026-12-10): "Show what today's Groddle Gazette looks like". Players looked for the paper not
 * knowing what it looks like. Now:
 *  - the loading card's tip on the treehouse streets (while you hold no copy) shows the paper's picture before
 *    the words (features/gazette-feature.js loadingCardTip -> { text, icon }; js/screen-fx.js cardTip and the
 *    card's [data-st-tip-ic]); a tip without a picture stays plain;
 *  - the Groddle Gazette has its own Encyclopedia page, New in the remake (tools/inventions/inventions.json
 *    treehouse-gazette `items`, tools/encyclopedia/new-items.mjs, tools/catalog/build.mjs newItemPage), with
 *    Tiny Speck's note_hint picture it wears, where to find it, what it is for and Recycle;
 *  - the "How do I get a treehouse?" guide links it, and the Encyclopedia search finds it by "gazette" and
 *    "newspaper".
 *
 * Run: node --test tests/gazette-picture-382.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Display, fakePixi } from './fake-scene.js';

globalThis.PIXI ??= fakePixi;
globalThis.Image ??= class { set src(_) {} };

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const read = (rel) => (existsSync(join(pub, rel)) ? readFileSync(join(pub, rel), 'utf8') : '');

const { GAZETTE_ART, GAZETTE_CLASS, GAZETTE_HUBS, GAZETTE_ITEM, GAZETTE_TEXT, gazetteDay, gazetteSpot } = await import('../public/js/gazette.js?v=7d072f8b');
const { gazetteFeature, resetGazetteForTests } = await import('../public/js/features/gazette-feature.js?v=b39b4615');
const { LISTING_SEEDS } = await import('../public/js/treehouse-listing.js?v=6d4bd933');
const { TREEHOUSE_BLOCKS, TREEHOUSE_QUARTERS } = await import('../public/js/treehouse.js?v=9fee0896');
const { addItem } = await import('../public/js/inventory.js?v=a765eb41');
const { bindToolInventory, createToolConditionState, setCopyTag } = await import('../public/js/tools.js?v=d2374e05');
const fx = await import('../public/js/screen-fx.js?v=de521774');
const { createIndex, addFacts, search } = await import('../public/encyclopedia/search-core.js?v=b6639d60');

function engine() {
  const inv = {};
  return {
    mode: 'solo', started: true, inv, toolState: bindToolInventory(createToolConditionState(), inv), entityLayer: new Display(),
    setData() {}, save() {}, toast() {}, pushActivity() {}, refreshPack() {}, register: (t) => t, unregister() {}, query: () => null,
  };
}

/** Just enough of the loading card for its tip line: the <p>, its picture and its words. */
function fakeCard() {
  const ic = { hidden: true, src: '', removeAttribute(a) { if (a === 'src') this.src = ''; } };
  const text = { textContent: '' };
  const tip = { hidden: true, textContent: '', querySelector: (sel) => (sel === '[data-st-tip-ic]' ? ic : sel === '[data-st-tip-text]' ? text : null) };
  const el = Object.assign(new EventTarget(), {
    dataset: {}, style: {}, hidden: true, setAttribute() {}, classList: { add() {}, remove() {} },
    querySelector: (sel) => (sel === '[data-st-tip]' ? tip : null),
  });
  return { el, tip, ic, text };
}

async function withFakeDom(fn) {
  const saved = { document: globalThis.document, raf: globalThis.requestAnimationFrame, window: globalThis.window };
  globalThis.document = { documentElement: Object.assign(new EventTarget(), { dataset: {} }) };
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
  globalThis.window = new EventTarget();
  try {
    return await fn();
  } finally {
    Object.assign(globalThis, saved);
  }
}

const showCard = async (tip) => withFakeDom(async () => {
  const card = fakeCard();
  await fx.runStreetTransition(card.el, { toLabel: 'Doon Way', holdMs: 0, ...fx.cardTip(tip), onMid: async () => {} });
  return card;
});

describe('#I382 the loading card shows the Gazette\'s picture', () => {
  it('the tip on a treehouse street without a copy carries the paper\'s icon; not with a copy, nor elsewhere', () => {
    resetGazetteForTests();
    const e = engine();
    gazetteFeature.init(e);
    const hub = gazetteSpot(gazetteDay(), LISTING_SEEDS.solo).hubName;
    for (const tsid of [TREEHOUSE_QUARTERS[0].parent, ...TREEHOUSE_QUARTERS.map((q) => q.parent), TREEHOUSE_BLOCKS[0].tsid]) {
      const tip = gazetteFeature.loadingCardTip(tsid, e);
      assert.deepEqual(tip, { text: GAZETTE_TEXT.cardTip(hub), icon: GAZETTE_ART.hires }, tsid);
    }
    assert.equal(gazetteFeature.loadingCardTip('GA5101HF7F429V5', e), null, 'another street has no tip');
    addItem(e.inv, GAZETTE_CLASS, 1);
    setCopyTag(e.toolState, GAZETTE_CLASS, 0, String(gazetteDay()));
    assert.equal(gazetteFeature.loadingCardTip(TREEHOUSE_BLOCKS[0].tsid, e), null, 'with a copy, no tip');
    assert.ok(existsSync(join(pub, GAZETTE_ART.hires)), 'the 3x art is there');
  });

  it('the card draws the picture before the words, and a plain tip without one', async () => {
    assert.deepEqual(fx.cardTip(null), { tipText: '', tipIcon: '' });
    assert.deepEqual(fx.cardTip('Just words.'), { tipText: 'Just words.', tipIcon: '' });
    assert.deepEqual(fx.cardTip({ text: 'Words.', icon: 'a.webp' }), { tipText: 'Words.', tipIcon: 'a.webp' });
    assert.deepEqual(fx.cardTip({ text: '', icon: 'a.webp' }), { tipText: '', tipIcon: '' }, 'no words, no picture');

    const words = GAZETTE_TEXT.cardTip('Groddle Meadow');
    const shown = await showCard({ text: words, icon: GAZETTE_ART.hires });
    assert.equal(shown.tip.hidden, false);
    assert.equal(shown.text.textContent, words);
    assert.equal(shown.ic.hidden, false);
    assert.equal(shown.ic.src, GAZETTE_ART.hires);
    assert.equal(shown.el.dataset.stTip, words, 'dataset.stTip stays the words');
    assert.equal(shown.el.dataset.stTipIcon, GAZETTE_ART.hires);

    const plain = await showCard('Just words.');
    assert.equal(plain.text.textContent, 'Just words.');
    assert.equal(plain.ic.hidden, true);
    assert.equal(plain.el.dataset.stTipIcon, '');

    const none = await showCard(null);
    assert.equal(none.tip.hidden, true);
    assert.equal(none.ic.hidden, true);
    assert.equal(none.el.dataset.stTip, '');
  });

  it('the card has a place for the picture, sized in style.css', () => {
    const src = readFileSync(join(pub, 'js/screen-fx.js'), 'utf8');
    assert.match(src, /<p class="st-tip" data-st-tip hidden><img class="st-tip-ic" data-st-tip-ic alt="" hidden \/><span data-st-tip-text><\/span><\/p>/);
    const css = readFileSync(join(pub, 'style.css'), 'utf8');
    assert.match(css, /\.st-tip-ic \{[^}]*width: calc\(52px \* var\(--st-k\)\)/, 'about the tip line\'s height, so it sits with the small italic text');
    assert.match(readFileSync(join(pub, 'game.js'), 'utf8'), /\.\.\.cardTip\(features\.query\('loadingCardTip', tsid, engine\)\)/);
  });
});

describe('#I382 the Groddle Gazette in the Encyclopedia', () => {
  const page = read(`encyclopedia/items/${GAZETTE_CLASS}/index.html`);
  const words = page.replace(/<[^>]+>/g, ' ').replace(/&#39;|&rsquo;/g, '’').replace(/\s+/g, ' ');

  it('has its own item page, New in the remake, with the paper\'s picture', () => {
    assert.ok(page, 'encyclopedia/items/groddle_gazette/ is built');
    assert.ok(page.includes(`<h1>${GAZETTE_ITEM.label}</h1>`));
    assert.match(page, /<span class="pill st-new_remake"[^>]*>New in the remake<\/span>/);
    assert.match(page, /<img [^>]*class="cat-hero-icon"[^>]*>/);
    assert.match(page.match(/<img [^>]*class="cat-hero-icon"[^>]*>/)[0], /assets\/sprites\/icons\/note_hint(@3x)?\.webp/, 'the hero is note_hint\'s art');
    assert.ok(page.includes('Tiny Speck’s game never had it.'), 'marked plainly as the remake\'s');
    assert.ok(!/—/.test(words), 'no em-dashes');
  });

  it('says what it is, where to find it, what it is for, and Recycle', () => {
    assert.ok(page.includes(`<div class="cat-desc"><p>${GAZETTE_ITEM.desc}</p></div>`), 'the description, the game\'s own');
    for (const hub of Object.values(GAZETTE_HUBS)) assert.ok(words.includes(hub), `names ${hub}`);
    assert.match(words, /loading card names the region/);
    assert.match(words, /What it is for/);
    assert.match(words, /Buying a treehouse/);
    assert.match(words, /Recycle a copy/);
    assert.ok(page.includes('href="../../../encyclopedia/items/note_hint/"'), 'drawn from note_hint');
    assert.ok(page.includes('href="../../../encyclopedia/how/get-a-treehouse/"'), 'links the treehouse guide back');
  });

  it('the get-a-treehouse guide links it and shows its picture among its pages', () => {
    const guide = read('encyclopedia/how/get-a-treehouse/index.html');
    const href = 'href="../../../encyclopedia/items/groddle_gazette/"';
    assert.ok(guide.includes(`<a ${href}>Groddle Gazette</a>`), 'the words link the page');
    assert.match(guide, new RegExp(`<a class="ency-tile" ${href}><span class="ency-tile-pic"><img [^>]*note_hint`), 'its tile, with the picture');
  });

  it('the Encyclopedia search finds it by "gazette" and "newspaper"', () => {
    const json = JSON.parse(read('encyclopedia/search.json'));
    const index = createIndex(json.entries, json.sections);
    for (const [section, file] of Object.entries(json.facts || {})) addFacts(index, section, JSON.parse(read(`encyclopedia/${file}`)));
    for (const q of ['gazette', 'newspaper', 'groddle gazette']) {
      const hits = search(index, q).hits.slice(0, 5).map((r) => `${r.e.s}:${r.e.id}`);
      assert.ok(hits.includes(`items:${GAZETTE_CLASS}`), `"${q}" finds it: ${hits.join(', ')}`);
    }
    const row = json.entries.find((e) => e.s === 'items' && e.id === GAZETTE_CLASS);
    assert.match(row.ic, /note_hint/, 'with its picture');
  });
});

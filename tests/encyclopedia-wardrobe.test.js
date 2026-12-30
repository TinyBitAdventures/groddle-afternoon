/**
 * Wardrobe and Vanity (Austin 2026-12-19: "yes, let's expand the Encyclopedia"): every article the
 * character builder offers (public/assets/avatar/catalog.json) has its own page under
 * /encyclopedia/wardrobe/, with its builder label, a picture of every colourway worn on a plain
 * Glitch (tools/wardrobe-pictures, the game's own renderer), its Glitch ids, where its name comes
 * from, Tiny Speck's blog date where a post named it, and how to wear it; the list groups them by
 * slot, the Wardrobe's then the Vanity's, and the search finds each by its name and the builder's
 * own search words (avatar-tiles.js SEARCH_ALIASES).
 * Run: node --test tests/encyclopedia-wardrobe.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { imageSize } from '../tools/image-size.mjs';
import { ARTICLE_LABELS } from '../tools/avatar-compositor/labels.mjs';
import { SEARCH_ALIASES } from '../public/js/avatar-tiles.js?v=3206641c';
import { CELL, COLS, catalogArticles, cellCount, checkSheets, sheetPath, sheetSize } from '../tools/wardrobe-pictures/build.mjs';
import { SLOT_ORDER, SLOT_WORDS, blogLabels, blogMentions, wardrobeArticles, wardrobeId } from '../tools/encyclopedia/wardrobe.mjs';
import { addFacts, addRows, createIndex, search } from '../public/encyclopedia/search-core.js?v=ec214beb';

const pub = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
const catalog = JSON.parse(read('assets/avatar/catalog.json'));
const articles = catalogArticles(catalog);
const data = JSON.parse(read('encyclopedia/search.json'));
const rows = JSON.parse(read(`encyclopedia/${data.rows.wardrobe}`));
const pageOf = (type, name) => read(`encyclopedia/wardrobe/${wardrobeId(type, name)}/index.html`);
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').replace(/ ([.,:])/g, '$1');

describe('Wardrobe and Vanity: pages', () => {
  it('has one page for every article the builder offers, wardrobe and vanity, and no other', () => {
    assert.ok(articles.length >= 640, `${articles.length} articles`);
    for (const t of SLOT_ORDER) assert.ok(catalog.types[t].length > 0, t);
    const ids = new Set(articles.map(([t, a]) => wardrobeId(t, a.name)));
    assert.equal(ids.size, articles.length, 'one address per article');
    for (const [t, a] of articles) assert.ok(existsSync(join(pub, 'encyclopedia/wardrobe', wardrobeId(t, a.name), 'index.html')), `${t}/${a.name}`);
    assert.equal(rows.length, articles.length);
    assert.deepEqual(new Set(rows.map((r) => r.id)), ids);
  });

  it("names each article with the builder's label, its slot added only when two share one", () => {
    const count = new Map();
    for (const [, a] of articles) count.set(a.label.toLowerCase(), (count.get(a.label.toLowerCase()) || 0) + 1);
    const byId = new Map(rows.map((r) => [r.id, r]));
    for (const [t, a] of articles) {
      const want = count.get(a.label.toLowerCase()) > 1 ? `${a.label} (${SLOT_WORDS[t].one.toLowerCase()})` : a.label;
      assert.equal(byId.get(wardrobeId(t, a.name)).n, want, `${t}/${a.name}`);
    }
    assert.equal(new Set(rows.map((r) => r.n.toLowerCase())).size, rows.length, 'no two pages share a name');
    assert.match(pageOf('dress', 'rook_dress'), /<h1>Rookist dress<\/h1>/);
  });

  it('says where each name comes from: Tiny Speck’s blog, the class name, or ours (labels.mjs)', () => {
    const blog = blogLabels();
    assert.ok(blog.has('dress/rook_dress') && blog.size >= 30, `${blog.size} blog names`);
    for (const x of wardrobeArticles()) {
      const row = ARTICLE_LABELS.get(`${x.type}/${x.name}`);
      const want = x.type === 'glasses' || x.name === 'crabpod_headphones' ? 'made' : !row ? 'class' : row.origin === 'ours' ? 'ours' : blog.has(`${x.type}/${x.name}`) ? 'blog' : 'class';
      assert.equal(x.origin, want, `${x.type}/${x.name}`);
    }
    assert.match(text(pageOf('dress', 'rook_dress')), /Tiny Speck’s own name for it, from its blog/);
    assert.match(text(pageOf('nose', 'nose_20101109E')), /Ours: Tiny Speck’s files give it only a code, so the remake wrote a short plain name/);
    assert.match(text(pageOf('shoes', 'converse')), /From Tiny Speck’s game data: the name it gave the article, in plain words\./);
    // No class id or art file on a page (tests/player-copy-dev-refs.test.js): the search finds it by them instead.
    for (const [t, n] of [['dress', 'rook_dress'], ['coat', 'alph_lem_mab'], ['nose', 'nose_20101109E']]) assert.doesNotMatch(text(pageOf(t, n)), new RegExp(`\\b${n}\\b|\\.swf\\b`), `${t}/${n}`);
  });

  it("dates an article by Tiny Speck's earliest blog post that links one of its colourways", () => {
    const posts = blogMentions();
    assert.ok(posts.size >= 70, `${posts.size} ids linked from the blog`);
    assert.equal(posts.get('dress.706').date, '2011-07-21');
    const rook = text(pageOf('dress', 'rook_dress'));
    // The post linked the navy one, Glitch's third colourway: the dress itself was older.
    assert.match(rook, /Colourway 3 \(id 706\) added to Glitch’s Wardrobe on July 21, 2011: Tiny Speck’s blog, New Wardrobe Additions & Hats with Hair\./);
    assert.match(text(pageOf('coat', 'tuxedo_and_bowtie')), /Added to Glitch’s Wardrobe on April 20, 2011: Tiny Speck’s blog, New Clothes and Other Wearables\./);
    assert.match(rook, /Glitch ids 622, 664, 706/);
    // Every colourway a post links says so under its picture.
    for (const x of wardrobeArticles()) {
      for (const c of x.colourways.filter((y) => y.blog)) assert.ok(pageOf(x.type, x.name).includes(`<span class="wd-cw-blog">In Tiny Speck’s blog <a href="${c.blog.url}">`), `${x.type}/${x.name} ${c.id}`);
    }
  });

  it("lists a wardrobe article's Glitch ids as its colourways' and a face part's every id of its class", () => {
    for (const x of wardrobeArticles()) {
      const a = catalog.types[x.type].find((y) => y.name === x.name);
      if (x.type in { eyes: 1, nose: 1, mouth: 1, ears: 1, hair: 1 }) { if (a.gsjsId) assert.ok(x.ids.includes(a.gsjsId), `${x.type}/${x.name}`); } else assert.deepEqual(x.ids, (a.variants || []).map((v) => v.id).filter(Boolean), `${x.type}/${x.name}`);
    }
    assert.match(text(pageOf('nose', 'nose_0001')), /Glitch ids 5, 57/);
  });

  it('tells how to wear it in Groddle, from the builder’s own tabs, and that it is free', () => {
    const rook = text(pageOf('dress', 'rook_dress'));
    assert.match(rook, /Wear it: Wardrobe in the game/);
    assert.match(rook, /Open the Top tab and pick Dress, and find Rookist dress among the pictures/);
    assert.match(rook, /Pick one of its 3 colourways under the pictures\./);
    assert.match(rook, /Every article and every colourway in the Wardrobe is free in Groddle/);
    assert.match(text(pageOf('hair', 'mohawk')), /Open the Hair tab, and find Mohawk among the pictures/);
    assert.match(text(pageOf('nose', 'nose_20101109E')), /Open the Face tab and pick Nose/);
  });
});

describe('Wardrobe and Vanity: pictures', () => {
  it('has a sheet for every article, one cell per colourway, current with the catalog (--check)', () => {
    assert.deepEqual(checkSheets(catalog), []);
    let bytes = 0;
    for (const [t, a] of articles) {
      const abs = join(pub, sheetPath(t, a.name));
      const size = imageSize(abs);
      assert.deepEqual({ w: size.w, h: size.h }, sheetSize(cellCount(a)), `${t}/${a.name}`);
      assert.ok(size.w <= COLS * CELL && size.h <= 4096, `${t}/${a.name} fits a texture`);
      bytes += statSync(abs).size;
    }
    // The budget (Austin's brief): the whole section's pictures under about 15 MB.
    assert.ok(bytes < 15 * 1048576, `${(bytes / 1048576).toFixed(1)} MB`);
  });

  it('draws every colourway on its page from its own cell, never bigger than the file', () => {
    for (const [t, a] of articles) {
      const html = pageOf(t, a.name);
      const n = cellCount(a);
      const figures = [...html.matchAll(/<li class="wd-cw" id="colourway-(\d+)">/g)].map((m) => Number(m[1]));
      assert.deepEqual(figures, Array.from({ length: n }, (_, i) => i + 1), `${t}/${a.name}`);
      assert.ok(html.includes(sheetPath(t, a.name)), `${t}/${a.name} draws its sheet`);
      for (const [, w] of html.matchAll(/<span class="wd-cw-ic ency-crop" style="width:(\d+)px;/g)) assert.ok(Number(w) <= CELL / 2, `${t}/${a.name}: ${w} css px`);
    }
  });
});

describe('Wardrobe and Vanity: the list and the search', () => {
  it('groups the list by slot, the Wardrobe then the Vanity, every article once', () => {
    const html = read('encyclopedia/wardrobe/index.html');
    const groups = [...html.matchAll(/data-group="([^"]+)"><h3>/g)].map((m) => m[1]);
    assert.deepEqual(groups, SLOT_ORDER.map((t) => SLOT_WORDS[t].group));
    assert.ok(html.indexOf('id="wardrobe"') < html.indexOf('id="vanity"'));
    for (const [t, a] of articles) assert.equal(html.split(`/encyclopedia/wardrobe/${wardrobeId(t, a.name)}/"`).length - 1, 1, `${t}/${a.name}`);
    assert.ok(read('encyclopedia/index.html').includes('href="wardrobe/"'), 'the home links it');
  });

  it('finds an article by its name, its class name and the builder’s own search words', () => {
    const index = createIndex(data.entries, data.sections);
    for (const path of Object.values(data.rows)) addRows(index, JSON.parse(read(`encyclopedia/${path}`)));
    addFacts(index, 'wardrobe', JSON.parse(read(`encyclopedia/${data.facts.wardrobe}`)));
    const top = (q) => { const h = search(index, q, { section: 'wardrobe' }).hits[0]; return h && `${h.e.s}:${h.e.id}`; };
    assert.equal(top('rookist dress'), 'wardrobe:dress-rook-dress');
    assert.equal(top('rook_dress'), 'wardrobe:dress-rook-dress');
    assert.equal(top('tangerine wellies'), 'wardrobe:shoes-rain-boots');
    for (const [name, words] of Object.entries(SEARCH_ALIASES)) {
      const art = articles.find(([, a]) => a.name === name);
      if (!art) continue;
      const hits = search(index, words[0], { section: 'wardrobe' }).hits.map((h) => h.e.id);
      assert.ok(hits.includes(wardrobeId(art[0], name)), `${words[0]} finds ${name}`);
    }
    // Each row opens its page, with its first colourway as its picture.
    for (const r of rows) {
      assert.equal(r.h, `encyclopedia/wardrobe/${r.id}/`);
      assert.match(r.ic, /^assets\/encyclopedia\/wardrobe\/[a-z]+\/[^/]+\.webp$/);
      assert.ok(Number.isInteger(r.cr) && data.crops[r.cr], r.id);
    }
  });
});

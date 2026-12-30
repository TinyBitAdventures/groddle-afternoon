/**
 * Wardrobe and Vanity (tools/encyclopedia/sections.mjs; Austin 2026-12-19: "yes, let's expand the
 * Encyclopedia"): one page per article of the character builder, every hat, coat, top, dress,
 * pair of trousers, skirt and pair of shoes, and the Vanity's hair styles, eyes, noses, mouths and
 * ears, each with a picture of every colourway worn on a plain Glitch, its Glitch ids, where its
 * name comes from, and how to wear it in Groddle. Glitch kept clothing out of its item encyclopedia
 * (players browsed it in the Wardrobe), so this section is the remake's own (tools/inventions,
 * entry encyclopedia-wardrobe).
 *
 * Sources, all read only; nothing here is typed by hand but our words:
 *  - public/assets/avatar/catalog.json (tools/avatar-compositor/build.mjs): the articles the builder
 *    offers, their labels, colourways (each a GSJS id), reimagined masters and their colour source.
 *  - tools/avatar-compositor/labels.mjs: where a label comes from (S: Tiny Speck's words, O: ours);
 *    the rows under its blog comment (BLOG_MARK) are Tiny Speck's blog names.
 *  - tools/avatar-compositor/catalog.json: the manifest (a reimagined or SWF-only article's own file).
 *  - public/js/avatar-tiles.js SEARCH_ALIASES: the other words the builder's search finds an article by.
 *  - glitch-GameServerJS inc_data_clothing.js and inc_data_faces.js: every article id, its class and
 *    its art file (asset).
 *  - research/wayback/raw/blog/<date>-<slug>.html: Tiny Speck's blog posts that link wardrobe
 *    articles (wardrobe/#!<slot>.<id>): the earliest one naming an id dates it.
 *  - public/game.js VECTOR_BUILDER_TABS and VECTOR_TAB_TYPES: the builder's tabs, for "Wear it".
 *  - tools/wardrobe-pictures: the pictures (one sheet per article, a cell per colourway).
 *
 * Left out, and said nowhere: Tiny Speck's test articles and work copies the catalog does not offer
 * (register G18, G359), which have no catalog row, so no page.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { ARTICLE_LABELS } from '../avatar-compositor/labels.mjs';
import { NOT_OFFERED } from '../../public/js/avatar-looks.js?v=00000000';
import { SEARCH_ALIASES } from '../../public/js/avatar-tiles.js?v=a080f543';
import { VANITY_TYPES, WARDROBE_TYPES, cellCount, cellCrop, sheetPath } from '../wardrobe-pictures/build.mjs';
import { andList, cropVars, esc, fmt, sep } from './parts.mjs';

const ROOT = join(import.meta.dirname, '..', '..');
const BLOG = join(ROOT, '..', 'research', 'wayback', 'raw', 'blog');
// tools/catalog/build.mjs GSJS, named here so this module loads on its own (that one loads the encyclopedia's data).
const GSJS = join(ROOT, '..', 'glitch-GameServerJS');
/** The comment in labels.mjs above the rows that are Tiny Speck's blog names. */
export const BLOG_MARK = 'Tiny Speck\'s own names from its blog';

/** Each slot: its group on the index (plural) and its one-word name on a page. */
export const SLOT_WORDS = Object.freeze({
  hat: { group: 'Hats', one: 'Hat' },
  glasses: { group: 'Glasses', one: 'Glasses' },
  bracelet: { group: 'Bracelets', one: 'Bracelet' },
  coat: { group: 'Coats', one: 'Coat' },
  shirt: { group: 'Tops', one: 'Top' },
  dress: { group: 'Dresses', one: 'Dress' },
  pants: { group: 'Trousers', one: 'Trousers' },
  skirt: { group: 'Skirts', one: 'Skirt' },
  shoes: { group: 'Shoes', one: 'Shoes' },
  hair: { group: 'Hair styles', one: 'Hair style' },
  eyes: { group: 'Eyes', one: 'Eyes' },
  nose: { group: 'Noses', one: 'Nose' },
  mouth: { group: 'Mouths', one: 'Mouth' },
  ears: { group: 'Ears', one: 'Ears' },
});
export const SLOT_ORDER = Object.freeze([...WARDROBE_TYPES, ...VANITY_TYPES]);
/** The index's two parts: the game's Wardrobe and Vanity buttons (game.js player card). */
export const partOf = (type) => (VANITY_TYPES.includes(type) ? 'Vanity' : 'Wardrobe');

/** A page's address: the slot and the article's catalog name, lower case, dashes for underscores. */
export const wardrobeId = (type, name) => `${type}-${name.replace(/^glasses_/, '')}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** `var x = <object literal>;` from game.js, evaluated alone. */
function gameLiteral(name) {
  const text = readFileSync(join(ROOT, 'public', 'game.js'), 'utf8');
  const m = new RegExp(`^const ${name} = ([\\[{][\\s\\S]*?\\n?[\\]}]);`, 'm').exec(text);
  if (!m) throw new Error(`game.js: no ${name}`);
  return vm.runInNewContext(`(${m[1]})`, Object.create(null));
}

/** The builder's tab and part title for each type: { tab, title, shared } (shared: the tab holds other parts). */
export function builderPlaces() {
  const tabs = new Map(gameLiteral('VECTOR_BUILDER_TABS'));
  const out = {};
  for (const [tab, parts] of Object.entries(gameLiteral('VECTOR_TAB_TYPES'))) {
    for (const [type, title] of parts) out[type] = { tab: tabs.get(tab), title, shared: parts.length > 1 };
  }
  for (const t of SLOT_ORDER) if (!out[t]) throw new Error(`game.js VECTOR_TAB_TYPES has no tab for ${t}`);
  return out;
}

/** GSJS data_clothing and data_faces (their ids overlap): { clothing, faces }, each id -> { cls, slot, asset }. */
export function gsjsArticles() {
  const ctx = Object.create(null);
  ctx.data_clothing = {};
  vm.runInNewContext(`${readFileSync(join(GSJS, 'inc_data_clothing.js'), 'utf8')}\nfor (var k in this) if (/^set_data_clothing_/.test(k)) this[k]();`, ctx);
  vm.runInNewContext(`${readFileSync(join(GSJS, 'inc_data_faces.js'), 'utf8')}\nthis.faces = data_faces;`, ctx);
  const rows = (o, dir) => new Map(Object.entries(o).map(([id, r]) => [Number(id), { cls: r.article_class_name, slot: r.slot, asset: `${dir}/${String(r.asset).replace(/\\\//g, '/')}` }]));
  return { clothing: rows(ctx.data_clothing, 'wardrobe'), faces: rows(ctx.faces, 'vanity') };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** 2011-07-21 -> July 21, 2011. */
export const longDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };

const decode = (s) => s.replace(/&#8217;|&rsquo;/g, '’').replace(/&#8220;|&ldquo;/g, '“').replace(/&#8221;|&rdquo;/g, '”').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();

/**
 * Tiny Speck's blog posts that link wardrobe articles: `${slot}.${id}` -> the earliest post
 * { date, title, url } (a post's own file, research/wayback/raw/blog/<date>-<slug>.html).
 */
export function blogMentions() {
  const out = new Map();
  if (!existsSync(BLOG)) return out;
  for (const f of readdirSync(BLOG).filter((x) => /^\d{4}-\d{2}-\d{2}-.+\.html$/.test(x)).sort()) {
    const html = readFileSync(join(BLOG, f), 'utf8');
    const ids = [...html.matchAll(/wardrobe\/#(?:!|%21)([a-z]+)\.(\d+)/g)].map((m) => `${m[1]}.${m[2]}`);
    if (!ids.length) continue;
    const date = f.slice(0, 10);
    const slug = f.slice(11, -5);
    const title = decode(/<h1[^>]*>(?:<a[^>]*>)?([^<]+)/.exec(html)?.[1] || slug.replace(/-/g, ' '));
    const url = `https://web.archive.org/web/${date.slice(0, 4)}/http://www.glitch.com/blog/${date.replace(/-/g, '/')}/${slug}/`;
    for (const id of ids) if (!out.has(id)) out.set(id, { date, title, url });
  }
  return out;
}

/** The labels.mjs rows that are Tiny Speck's blog names ('type/name'). */
export function blogLabels() {
  const text = readFileSync(join(ROOT, 'tools', 'avatar-compositor', 'labels.mjs'), 'utf8');
  const at = text.indexOf(BLOG_MARK);
  if (at < 0) throw new Error(`labels.mjs: no "${BLOG_MARK}" comment`);
  const end = text.indexOf('];', at);
  return new Set([...text.slice(at, end).matchAll(/\['([a-z]+\/[^']+)'/g)].map((m) => m[1]));
}

/**
 * Every catalog article as the section's data, in slot order: { type, name, id, label, name source,
 * ids, colourways, blog, ... }. The page name gets its slot when two articles share a label.
 */
export function wardrobeArticles() {
  const catalog = JSON.parse(readFileSync(join(ROOT, 'public', 'assets', 'avatar', 'catalog.json'), 'utf8'));
  const manifest = JSON.parse(readFileSync(join(ROOT, 'tools', 'avatar-compositor', 'catalog.json'), 'utf8'));
  const own = new Map(Object.entries(manifest.articles).flatMap(([t, l]) => l.filter((e) => typeof e === 'object').map((e) => [`${t}/${e.name}`, e])));
  const gsjs = gsjsArticles();
  const facesByClass = new Map();
  for (const [id, r] of gsjs.faces) (facesByClass.get(`${r.slot}/${r.cls}`) || facesByClass.set(`${r.slot}/${r.cls}`, []).get(`${r.slot}/${r.cls}`)).push(id);
  const blog = blogMentions();
  const blogNamed = blogLabels();
  const labelCount = new Map();
  for (const t of SLOT_ORDER) for (const a of catalog.types[t] || []) labelCount.set(a.label.toLowerCase(), (labelCount.get(a.label.toLowerCase()) || 0) + 1);
  const out = [];
  for (const type of SLOT_ORDER) {
    for (const a of catalog.types[type] || []) {
      const key = `${type}/${a.name}`;
      const m = own.get(key) || {};
      const vanity = VANITY_TYPES.includes(type);
      const colourways = (a.variants || []).map((v, i) => ({ i, id: v.id || null, from: v.from || null, blog: v.id ? blog.get(`${type}.${v.id}`) || null : null }));
      const firstId = colourways.find((c) => c.id)?.id;
      const g = vanity ? (a.gsjsId ? gsjs.faces.get(a.gsjsId) : null) : firstId ? gsjs.clothing.get(firstId) : null;
      if (g && g.slot !== type && !(type === 'coat' && g.slot === 'shirt')) throw new Error(`wardrobe: ${key} is GSJS ${g.slot}/${g.cls}`);
      // The article's Glitch ids: its colourways' (data_clothing has one id per colourway), or a face part's every id of its class.
      const ids = vanity ? (g ? (facesByClass.get(`${type}/${g.cls}`) || []).sort((x, y) => x - y) : []) : colourways.map((c) => c.id).filter(Boolean);
      const named = ARTICLE_LABELS.get(key);
      const origin = a.ours ? 'made' : !named ? 'class' : named.origin === 'ours' ? 'ours' : blogNamed.has(key) ? 'blog' : 'class';
      // The posts that link its colourways, earliest first, each with the colourways it links.
      const posts = [];
      for (const c of colourways.filter((y) => y.blog)) {
        const at = posts.find((q) => q.url === c.blog.url);
        if (at) at.cws.push(c); else posts.push({ ...c.blog, cws: [c] });
      }
      posts.sort((x, y) => x.date.localeCompare(y.date));
      out.push({
        type, name: a.name, id: wardrobeId(type, a.name), label: a.label,
        pageName: labelCount.get(a.label.toLowerCase()) > 1 ? `${a.label} (${SLOT_WORDS[type].one.toLowerCase()})` : a.label,
        origin, cls: g?.cls || null, asset: g ? g.asset : `${vanity ? 'vanity' : 'wardrobe'}/${m.asset || `${type}/${a.name}.swf`}`,
        ids, colourways, cells: cellCount(a), blog: posts[0] || null, posts,
        reimagined: Boolean(a.reimagined), designed: Boolean(a.designedColours), borrowed: a.borrowedColours ? { key: a.borrowedColours, label: a.borrowedLabel } : null,
        swfOnly: Boolean(a.swfOnly), ownFirst: Boolean(a.firstAsDrawn), made: Boolean(a.ours), offered: !NOT_OFFERED[type]?.includes(a.name), aliases: [...(SEARCH_ALIASES[a.name] || [])],
      });
    }
  }
  const seen = new Set();
  for (const x of out) { if (seen.has(x.id)) throw new Error(`wardrobe: two articles at ${x.id}`); seen.add(x.id); }
  return out;
}

/* -- The section ----------------------------------------------------------- */

function add({ add: addEntry, picture }) {
  for (const x of wardrobeArticles()) {
    const pic = picture(sheetPath(x.type, x.name));
    const icon = pic ? { ...pic, crop: cellCrop(0) } : null;
    const nameWords = x.origin === 'blog' ? 'Tiny Speck’s blog name' : x.made && x.type === 'hat' ? 'the name of Glitch’s item' : x.made || x.origin === 'ours' ? 'a name of ours' : 'a name from Tiny Speck’s files';
    addEntry('wardrobe', x.id, {
      name: x.pageName, status: x.reimagined || x.made ? 'reimagined' : 'source', register: '', group: SLOT_WORDS[x.type].group, icon,
      desc: `${x.label}: ${x.made ? `made for Groddle, in the ${partOf(x.type)}` : x.ownFirst ? `Tiny Speck’s drawing, which Glitch never let anyone wear, in the ${partOf(x.type)}` : `${SLOT_WORDS[x.type].one.toLowerCase()} in Glitch’s ${partOf(x.type)}`}, ${x.cells > 1 ? `${x.cells} colourways` : 'one look'}, ${nameWords}.`,
      // The builder's own search words for it (avatar-tiles.js SEARCH_ALIASES) and its class name find it too.
      searchWords: [partOf(x.type), SLOT_WORDS[x.type].one, x.cls || x.name, ...x.aliases].join(' '),
      wd: x,
    });
  }
}

/**
 * Where its name comes from, in a sentence. Plain words only: like the item pages, a page shows no
 * class id or art file name (tests/player-copy-dev-refs.test.js); the search still finds it by them.
 */
function nameSource(x) {
  if (x.made) return x.type === 'hat' ? 'From Glitch: the name of the item a crab lends you.' : 'Ours, as the glasses are.';
  if (x.origin === 'blog') return `Tiny Speck’s own name for it, from its blog${x.blog ? ` (“${esc(x.blog.title)}”)` : ''}.`;
  if (x.origin === 'ours') return 'Ours: Tiny Speck’s files give it only a code, so the remake wrote a short plain name from its picture.';
  return x.cls ? 'From Tiny Speck’s game data: the name it gave the article, in plain words.' : 'From Tiny Speck’s art: the name of its art file, in plain words.';
}

/** Where its colours come from. */
function colourSource(x, P) {
  if (x.made && x.type === 'hat') return 'Ours: in Glitch a crab lent you its headphones for a tune and nobody could wear them. This pair was drawn for Groddle in the colours of that item.';
  if (x.made) return 'Ours: Glitch had no glasses, so these were drawn for Groddle in Tiny Speck’s style.';
  if (x.ownFirst) return 'Tiny Speck drew it in pink, but Glitch had no place to wear a bracelet, so nobody could. Its other colours come from Glitch’s own clothes, and putting them on it is our choice.';
  if (x.reimagined && x.designed) return 'Tiny Speck’s game never listed it: its art is a grey master in Tiny Speck’s avatar files, coloured for the remake with colourways of our own.';
  if (x.reimagined && x.borrowed) {
    const [t, n] = x.borrowed.key.split('/');
    const link = `<a href="${P.href(`wardrobe:${wardrobeId(t, n)}`)}">${esc(x.borrowed.label)}</a>`;
    return `Tiny Speck’s game never listed it: its art is a grey master in Tiny Speck’s avatar files, coloured for the remake with the colourways of the ${link}${t === x.type ? '' : ` (${esc(SLOT_WORDS[t].one.toLowerCase())})`}. Which colours go on it is our choice.`;
  }
  if (x.swfOnly) return 'Tiny Speck’s game data never listed it: it is drawn from Tiny Speck’s avatar files in its own colours.';
  if (VANITY_TYPES.includes(x.type)) return x.type === 'hair' ? 'It takes your hair colour (the Hair tab’s colours).' : 'It takes your skin colour.';
  return '';
}

/**
 * A blog post that links the article: the whole article added that day when the post links its first
 * colourway (the lowest id, Glitch's first), else the colourways it links.
 */
function added(post, _, all) {
  const first = post.cws.some((c) => c.i === 0);
  const what = first ? 'Added' : `${post.cws.length > 1 ? 'Colourways' : 'Colourway'} ${andList(post.cws.map((c) => `${fmt(c.i + 1)} (id ${c.id})`))} added`;
  return `${what} to Glitch’s Wardrobe on ${esc(longDate(post.date))}: Tiny Speck’s blog, <a href="${esc(post.url)}">${esc(post.title)}</a>.`;
}

/** I1261: what a page says of an article the builder no longer offers (js/avatar-looks.js NOT_OFFERED). */
const NOT_OFFERED_WORDS = 'This one is Glitch’s own, but Groddle no longer offers it to new wearers: it is not in the lists, the search or Random. If you already wear it, or keep it in a saved look, you still have it.';

/** "Wear it": the builder's way to it, from game.js's own tabs. */
function wearIt(x, places) {
  if (!x.offered) return `<p>${NOT_OFFERED_WORDS}</p>`;
  const p = places[x.type];
  const button = partOf(x.type);
  const find = `find ${esc(x.label)} among the pictures (the search box above them finds it by name${x.aliases.length ? `, or as ${andList(x.aliases.slice(0, 3).map((a) => `“${esc(a)}”`)).replace(/ and /, ' or ')}` : ''})`;
  const steps = [
    `Press <b>L</b> for your look, or <b>${button}</b> on your player card.`,
    `Open the <b>${esc(p.tab)}</b> tab${p.shared ? ` and pick <b>${esc(p.title)}</b>` : ''}, and ${find}.`,
    ...(x.cells > 1 ? [`Pick one of its ${fmt(x.cells)} colourways under the pictures.`] : []),
    'Press <b>Save look</b>.',
  ];
  return `<ol class="cat-list wd-steps">${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
        <p>Every article and every colourway in the ${esc(button)} is free in Groddle, and you can change your look whenever you like.</p>`;
}

let PLACES = null;

function page(e, P, { kit }) {
  const { band, entryHead } = kit;
  const x = e.wd;
  PLACES ||= builderPlaces();
  const pic = (i, size, cls, alt) => (e.icon ? P.img({ ...e.icon, crop: cellCrop(i) }, cls, size, alt) : P.img(null, cls, size));
  const hero = pic(0, 144, 'cat-hero-icon', '');
  const cw = x.colourways.length ? x.colourways : [{ i: 0, id: null, from: null, blog: null }];
  const figure = (c) => {
    const lines = [
      x.colourways.length > 1 ? `Colourway ${fmt(c.i + 1)}` : '',
      c.id ? `Glitch id ${c.id}` : c.from ? `colours of id ${c.from}` : '',
    ].filter(Boolean);
    const blog = c.blog ? `<span class="wd-cw-blog">In Tiny Speck’s blog <a href="${esc(c.blog.url)}">${esc(longDate(c.blog.date))}</a></span>` : '';
    // Each line its own span, read as one line with commas (parts.mjs sep).
    const parts = [...lines.map((l) => `<span>${esc(l)}`), ...(blog ? [blog.replace(/<\/span>$/, '')] : [])];
    const alt = `${x.label}${x.colourways.length > 1 ? `, colourway ${c.i + 1}` : ''}, worn on a plain Glitch`;
    return `<li class="wd-cw" id="colourway-${c.i + 1}"><figure>${pic(c.i, 120, 'wd-cw-ic', alt)}<figcaption>${parts.map((x, i) => `${x}${i < parts.length - 1 ? sep() : ''}</span>`).join(' ')}</figcaption></figure></li>`;
  };
  const pictures = `<ul class="wd-cws">${cw.map(figure).join('')}</ul>`;
  const facts = [
    ['Slot', `${esc(SLOT_WORDS[x.type].one)}, in the ${partOf(x.type)}`],
    ['Name', nameSource(x)],
    ...(x.posts.length ? [['Added', x.posts.map(added).join(' ')]] : []),
    ...(x.ids.length ? [[x.ids.length === 1 ? 'Glitch id' : 'Glitch ids', esc(x.ids.join(', '))]] : []),
    ...(colourSource(x, P) ? [[x.made ? 'Made' : 'Colours', colourSource(x, P)]] : []),
    ...(x.aliases.length ? [['Also found as', esc(x.aliases.join(', '))]] : []),
  ];
  const sub = `${esc(SLOT_WORDS[x.type].one)} · ${partOf(x.type)}`;
  const lead = x.colourways.length > 1
    ? `All ${fmt(x.colourways.length)} colourways, each worn on a plain Glitch (Tiny Speck’s new-player look), drawn by the game’s own avatar renderer.`
    : 'Worn on a plain Glitch (Tiny Speck’s new-player look), drawn by the game’s own avatar renderer.';
  return `${entryHead(e, P, { subline: sub, hero })}
  <main>
${band('cw-h', x.colourways.length > 1 ? 'Colourways' : 'Worn', pictures, { lead })}
${band('orig-h', x.made ? 'Made for Groddle' : 'In Tiny Speck’s game', `<dl class="cat-facts wd-facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`, { alt: true })}
${band('wear-h', x.offered ? `Wear it: ${partOf(x.type)} in the game` : 'No longer offered', wearIt(x, PLACES))}
  </main>`;
}

/** The section's own list: the Wardrobe's slots, then the Vanity's, each a group of cards. */
function index(sec, list, { P, p, entrySearch }) {
  const groups = SLOT_ORDER.map((t) => [t, list.filter((e) => e.wd.type === t)]).filter(([, l]) => l.length);
  const pictures = list.reduce((n, e) => n + e.wd.cells, 0);
  const card = (e) => P.tile(e.key, { pic: e.icon, size: 96, cls: 'wd-tile', sub: e.wd.cells > 1 ? `${fmt(e.wd.cells)} colourways` : e.status === 'reimagined' ? 'Reimagined' : '' })
    .replace('<li>', `<li data-name="${esc(`${e.name} ${e.wd.cls || e.wd.name} ${e.wd.aliases.join(' ')}`.toLowerCase())}">`);
  const part = (name) => groups.filter(([t]) => partOf(t) === name).map(([t, l]) => `<section class="ency-group" id="${t}" aria-label="${esc(SLOT_WORDS[t].group)}" data-group="${esc(SLOT_WORDS[t].group)}"><h3>${esc(SLOT_WORDS[t].group)} <span class="count">${fmt(l.length)}</span></h3>${P.tiles(l.map(card), 'ency-grid wd-grid')}</section>`).join('\n      ');
  const count = (name) => groups.filter(([t]) => partOf(t) === name).reduce((n, [, l]) => n + l.length, 0);
  const inCount = list.filter((e) => e.status === 'source' || e.status === 'reimagined').length;
  const body = `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <div class="ency-entry-top">
      <p class="kicker"><a href="../">Groddle Encyclopedia</a> · ${esc(sec.label)}</p>
      ${entrySearch('../')}
      </div>
      <h1>${esc(sec.label)}</h1>
      <p class="lead">${esc(sec.blurb)} Glitch kept its clothes out of its encyclopedia (you browsed them in the Wardrobe), so this section is the remake’s own.</p>
      <p class="cat-score"><strong>${fmt(inCount)}</strong> of ${fmt(list.length)} articles are in the remake, all free to wear, in ${fmt(pictures)} pictures.${list.filter((e) => !e.wd.offered).map((e) => ` The <a href="${esc(e.wd.id)}/">${esc(e.wd.label)}</a> is no longer offered to new wearers.`).join('')}</p>
      <p class="cat-score ency-more">${groups.map(([t, l]) => `<a href="#${t}">${esc(SLOT_WORDS[t].group)}</a> ${fmt(l.length)}`).join(' · ')}</p>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <div class="cat-tools">
        <label class="history-search cat-search" for="q">
          <span class="visually-hidden">Filter the wardrobe</span>
          <input id="q" type="search" placeholder="Filter by name, e.g. rookist, wellies, mohawk" autocomplete="off" spellcheck="false" data-filter />
        </label>
        <div class="cat-selects">
          <label><span>Slot</span>
            <select id="grp" data-group>
              <option value="">All slots</option>
${groups.map(([t, l]) => `              <option value="${esc(SLOT_WORDS[t].group)}"${l[0]?.icon ? ` data-icon="${p}${esc(l[0].icon.src)}" data-crop="${esc(cropVars(l[0].icon))}"` : ''}>${esc(SLOT_WORDS[t].group)} (${fmt(l.length)})</option>`).join('\n')}
            </select>
          </label>
        </div>
      </div>
      <p class="cat-count" id="count" aria-live="polite">${fmt(list.length)} articles</p>
      <h2 class="wd-part" id="wardrobe">Wardrobe <span class="count">${fmt(count('Wardrobe'))}</span></h2>
      ${part('Wardrobe')}
      <h2 class="wd-part" id="vanity">Vanity <span class="count">${fmt(count('Vanity'))}</span></h2>
      ${part('Vanity')}
    </div>
  </main>
`;
  return { title: `${sec.label} · Groddle Encyclopedia`, description: `${sec.blurb} ${list.length} articles of the Groddle Afternoon remake in ${pictures} pictures.`, body };
}

export const SECTION = {
  key: 'wardrobe', label: 'Wardrobe and Vanity', one: 'article', noun: 'articles', groupWord: 'Slot', sample: 'wardrobe:dress-rook-dress', css: 'encyclopedia/sections.css',
  blurb: 'Every hat, coat, top, dress, pair of trousers, skirt and pair of shoes, and every hair style, eyes, nose, mouth and ears, with a picture of each colourway and how to wear it.',
  cardCount: (list) => list.length,
  add, page, index,
};

/**
 * Idea I431 (report #1184): "it's difficult to know which furniture to make to find that cute little thing
 * you saw some days ago". One page, /encyclopedia/furniture/, with every piece of furniture and all its
 * styles as pictures, grouped by piece: how to get the piece (its recipe, the store that sells it) and how
 * to reach each style (Upgrade or Change style in Decorate, and what the style picker asks for it), each
 * card linking the piece's item page at that style (#style-<id>, tools/catalog/styles.mjs).
 *
 * The page uses the section lists' filters (encyclopedia.js filterList): the search box, the piece
 * (select[data-group]) and In Groddle or Not in Groddle (select[data-here]).
 *
 * Sources, all game records, nothing typed here:
 *  - js/furniture-upgrades.js (FURNITURE_UPGRADES: Tiny Speck's catalog_furniture.js through
 *    tools/furniture-upgrades/build.mjs, and the trophy cases' styles, js/trophy-case-styles.js) through
 *    tools/catalog/styles.mjs stylesOf: the list the style picker shows, hidden rows dropped, in its order,
 *    priced by styleCurrants (credits at CURRANTS_PER_CREDIT).
 *  - rollBonusUpgrade's rules (the same module): the Bonus Furniture Upgrade cards and the 1 in 20 chance.
 *  - the encyclopedia's own index (data.mjs): each piece's name, picture and status, its recipes
 *    (assets/content/recipes.json) and the stores that sell it (the Stores section's stock).
 *  - tools/catalog/costs.mjs: each recipe's skills, as the item pages give them.
 *  - glitch-GameServerJS items/<class>.js parent_classes: a piece made as a variant of another
 *    (the Red Throne Armchair is an Armchair) is shown with that piece.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BONUS_CARDS, BONUS_UPGRADE_CHANCE, BONUS_UPGRADE_MAX_CREDITS, FURNITURE_UPGRADES, UPGRADE_TEXT, styleCurrants,
} from '../../public/js/furniture-upgrades.js?v=d92f6a27';
import { MADE_CASE, TROPHY_CASE_CLASSES, TROPHY_CASE_STYLES } from '../../public/js/trophy-case-styles.js?v=e411193a';
import { OLD_CABINET_CLASSES } from '../../public/js/cabinet-styles.js?v=48f7c71c';
import { furnitureDef } from '../../public/js/home-decor.js?v=c29cbabd';
import { styleLabBadge, stylePrice, stylesOf } from '../catalog/styles.mjs';
import { loadCosts } from '../catalog/costs.mjs';
import { andList, esc, fmt, inRemake, orList, statusLabel } from './parts.mjs';

const ROOT = join(import.meta.dirname, '..', '..');
const GSJS_ITEMS = join(ROOT, '..', 'glitch-GameServerJS', 'items');

export const FURNITURE_PATH = 'encyclopedia/furniture/';
export const FURNITURE_TEXT = {
  title: 'Furniture styles',
  label: 'Furniture',
  blurb: 'Every piece of furniture and all its styles in pictures: how to make or buy the piece, and what each style costs.',
  search: 'furniture styles upgrade change style decorate home chair sofa table lamp rug shelf cabinet',
};

/** A furniture class by its id: Tiny Speck's furniture_* and bag_furniture_* items. House bodies (chassis) change with the house's style, not here. */
const isFurnitureId = (id) => /^(bag_)?furniture_/.test(id) && !/_chassis$/.test(id);
/** The trophy cases and 2011 old-house cabinets a home comes with are not repeated as standalone gallery groups. */
const CLAIM_CASES = new Set([...TROPHY_CASE_CLASSES.filter((c) => c !== MADE_CASE), ...OLD_CABINET_CLASSES]);

/** The card the Bonus Furniture Upgrade roll needs for a recipe's skill (rollBonusUpgrade): null when it never rolls. */
function bonusCards(skill) {
  if (skill === 'furnituremaking_1') return BONUS_CARDS;
  if (skill === 'furnituremaking_2') return [BONUS_CARDS[1]];
  if (skill === 'engineering_1') return [BONUS_CARDS[2]];
  return null;
}

/** The class a GSJS variant is made from (parent_classes' second entry), when that is a piece of its own. */
function parentOf(id) {
  const file = join(GSJS_ITEMS, `${id}.js`);
  if (!existsSync(file)) return null;
  const list = /^var parent_classes\s*=\s*\[([^\]]*)\]/m.exec(readFileSync(file, 'utf8'))?.[1].match(/[a-z0-9_]+/g) || [];
  return list[1] && list[1] !== 'furniture_base' ? list[1] : null;
}

/**
 * Every piece: [{ id, name, status, here, icon, recipes, sold, styles, variants, bonus }], A to Z by name.
 * info(key): the encyclopedia's entry or item (build.mjs info). newItems: the items made for Groddle
 * (new-items.mjs), whose register row says how to get one.
 */
export async function furniturePieces(d, info, newItems = []) {
  const newHow = new Map(newItems.map((n) => [n.id, n.how || '']));
  const costs = await loadCosts(ROOT);
  const candidates = new Set([
    ...Object.keys(FURNITURE_UPGRADES).filter((c) => !CLAIM_CASES.has(c)),
    ...[...d.items.keys(), ...newHow.keys()].filter(isFurnitureId),
  ]);
  const ids = [...candidates].filter((id) => info(`item:${id}`) && !d.folds?.has(id));
  const stores = [...d.entries.values()].filter((e) => e.section === 'stores');
  const variants = new Map();
  const pieces = [];
  for (const id of ids) {
    const parent = stylesOf(id).length ? null : parentOf(id);
    if (parent && ids.includes(parent)) { (variants.get(parent) || variants.set(parent, []).get(parent)).push(id); continue; }
    const it = info(`item:${id}`);
    const recipes = Object.entries(d.recipes).filter(([, r]) => r.outputs?.[0]?.classTsid === id)
      .map(([key, r]) => ({ key, r, skills: costs.recipeCosts(r).skills }));
    const sold = stores.flatMap((e) => e.shop.offers.filter((o) => o.classTsid === id && o.buyPrice > 0).map((o) => ({ key: e.key, name: e.name, price: o.buyPrice })));
    // The roll: a Construction Tool recipe of a piece the house can place, with styles of 25 credits or less.
    const made = recipes.find((x) => x.r.tool === 'construction_tool' && bonusCards(x.r.skill));
    const bonus = made && furnitureDef(id) ? bonusCards(made.r.skill) : null;
    pieces.push({ id, name: it.name, status: it.status, here: inRemake(it.status), icon: it.icon || null, recipes, sold, styles: stylesOf(id), bonus, how: newHow.get(id) || '', art: furnitureDef(id)?.art?.path ? furnitureDef(id).art : null });
  }
  for (const p of pieces) p.variants = (variants.get(p.id) || []).map((id) => ({ id, name: info(`item:${id}`).name, status: info(`item:${id}`).status, icon: info(`item:${id}`).icon || null }));
  return pieces.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
}

/** Whether a style can come out of the Construction Tool already on (rollBonusUpgrade: 0 < credits <= 25). */
const canRoll = (piece, s) => Boolean(piece.bonus) && s.credits > 0 && s.credits <= BONUS_UPGRADE_MAX_CREDITS;

/** How many cards the page draws: each piece, each of its styles and each variant. */
export const cardCount = (pieces) => pieces.reduce((n, x) => n + 1 + x.styles.length + x.variants.length, 0);

/** The search entry: the page, found by its own words (each piece's own page is found by its name). */
export function furnitureSearch(icon) {
  return { s: 'furniture', id: 'all', n: FURNITURE_TEXT.title, g: FURNITURE_TEXT.search, st: 'source', ic: icon?.src || '', h: FURNITURE_PATH };
}

/** A plain piece's art (home-decor furnitureDef, its 1x file) as its @3x sibling where there is one, so it draws sharp as the styles' own art does. */
function sharpArt(art) {
  const sharp = art.path.replace(/\.(webp|png)$/, '@3x.$1');
  return sharp !== art.path && existsSync(join(ROOT, 'public', sharp)) ? { ...art, path: sharp } : art;
}

/** A style's picture: its @3x file drawn at no more than its 1x size, fitted to the card's box (styles.mjs). */
function styleImg(p, art, box = 96) {
  const scale = Math.min(1, box / Math.max(art.w, art.h));
  return `<img class="ency-ic" src="${p}${esc(art.path)}" alt="" width="${Math.max(1, Math.round(art.w * scale))}" height="${Math.max(1, Math.round(art.h * scale))}" loading="lazy" decoding="async" />`;
}

/**
 * Where a style's card leads: the piece's item page at the style (tools/catalog/styles.mjs), or for the made
 * Trophy Case the old case it dresses as, whose own page it is (its item page links them so, catalog newItemPage).
 */
function styleHref(x, s, P, page) {
  const look = x.id === MADE_CASE ? TROPHY_CASE_STYLES.find((t) => t.id === s.id)?.cls : null;
  return look ? P.href(`item:${look}`) : `${page}#style-${esc(s.id)}`;
}

/** One card: a link to the item page (at the style), its picture, name and how you get it. */
function card({ href, pic, name, sub, here, search, extra = '' }) {
  return `<li data-name="${esc(search.toLowerCase())}" data-here="${here ? 'yes' : 'no'}"><a class="ency-tile cat-style${here ? '' : ' ency-tile-out'}" href="${href}"><span class="ency-tile-pic">${pic}</span> <span class="ency-tile-name">${esc(name)}</span> <span class="ency-tile-sub">${sub}</span>${extra}</a></li>`;
}

/** How the piece itself is had: its recipes, the stores that sell it, else its status. */
function pieceHow(x, P, info, d) {
  const link = (key, label) => (info(key) ? `<a href="${P.href(key)}">${esc(label)}</a>` : esc(label));
  const lines = [];
  for (const { key, r, skills } of x.recipes) {
    const tool = info(`item:${r.tool}`)?.name || r.tool;
    const toolLink = info(`recipes:${r.tool}`) ? `<a href="${P.href(`recipes:${r.tool}`)}">${esc(tool)}</a>` : link(`item:${r.tool}`, tool);
    const ins = andList((r.inputs || []).map((i) => `${fmt(i.qty)} ${esc(i.qty === 1 ? info(`item:${i.classTsid}`)?.name || i.classTsid : info(`item:${i.classTsid}`)?.plural || info(`item:${i.classTsid}`)?.name || i.classTsid)}`));
    const need = skills.map((s) => link(`skills:${s}`, info(`skills:${s}`)?.name || s));
    // The recipe's row on the item page: by its key, or on a page of an item made for Groddle by its id (tools/catalog/build.mjs newItemPage).
    const anchor = d.items.has(x.id) ? key : r.id;
    lines.push(`<a href="${P.href(`item:${x.id}`)}#recipe-${esc(anchor)}">Made</a> with a ${toolLink} from ${ins}${need.length ? `, with ${andList(need)}` : ''}.`);
  }
  for (const s of x.sold) lines.push(`Sold by the ${link(s.key, s.name)} for ${fmt(s.price)} currants.`);
  if (!lines.length && x.how && x.here) lines.push(esc(x.how));
  if (!lines.length) lines.push(x.here ? `How to get it is on <a href="${P.href(`item:${x.id}`)}">its page</a>.` : `${esc(statusLabel(x.status))}: not in Groddle.`);
  return lines;
}

/** How its styles are reached: the picker, its prices, Testers' Lab unlocks, and the Bonus Furniture Upgrade roll. */
function stylesHow(x, P, info) {
  if (!x.styles.length) return [];
  const regular = x.styles.filter((s) => !s.labTier);
  const lab = x.styles.filter((s) => s.labTier);
  const free = regular.filter((s) => !s.currants).length;
  const paid = regular.filter((s) => s.currants).map((s) => s.currants);
  const price = [
    free ? `${fmt(free)} ${free === 1 ? 'is' : 'are'} free` : '',
    paid.length ? `${fmt(paid.length)} cost ${Math.min(...paid) === Math.max(...paid) ? fmt(paid[0]) : `${fmt(Math.min(...paid))} to ${fmt(Math.max(...paid))}`} currants` : '',
    lab.length ? `${fmt(lab.length)} ${lab.length === 1 ? 'is' : 'are'} unlocked free in The Testers' Lab` : '',
  ].filter(Boolean);
  // verbs.upgrade on a plain piece, verbs.change_style once it has a style (furniture-upgrades.js upgradeVerb); a trophy case starts in a style.
  const pick = x.id === MADE_CASE
    ? `in Decorate, ${UPGRADE_TEXT.verbChange} on a placed case picks its style.`
    : `in Decorate, ${UPGRADE_TEXT.verbUpgrade} on a placed piece picks its style, and ${UPGRADE_TEXT.verbChange} picks another later.`;
  const lines = [`Styles: ${esc(pick)} ${andList(price)}.${paid.length ? ' A style you buy stays yours on that piece.' : ''}`];
  const rolls = x.styles.filter((s) => canRoll(x, s)).length;
  if (rolls) {
    const cards = x.bonus.map((c) => (info(`imagination:${c}`) ? `<a href="${P.href(`imagination:${c}`)}">${esc(info(`imagination:${c}`).name)}</a>` : esc(c)));
    lines.push(`With ${x.bonus.length > 1 ? 'any of ' : ''}${x.bonus.length > 1 ? orList(cards) : cards[0]}, a piece you make with the Construction Tool comes out in one of the ${fmt(rolls)} styles marked “can come free”, 1 time in ${fmt(Math.round(1 / BONUS_UPGRADE_CHANCE))}.`);
  }
  return lines;
}

/** The page's body (p: the path to the site root). */
export function furniturePage(pieces, { P, p, d, info, entrySearch }) {
  const total = cardCount(pieces);
  const hereCount = pieces.reduce((n, x) => n + (x.here ? 1 + x.styles.length : 0) + x.variants.filter((v) => inRemake(v.status)).length, 0);
  const styleCount = pieces.reduce((n, x) => n + x.styles.length, 0);
  const labCount = pieces.reduce((n, x) => n + x.styles.filter((s) => s.labTier).length, 0);
  const groups = pieces.map((x) => {
    const page = P.href(`item:${x.id}`);
    const cards = [
      // The plain piece as a room draws it (furnitureDef's art), at the styles' scale; else its icon.
      card({ href: page, pic: x.art ? styleImg(p, sharpArt(x.art)) : x.icon ? P.img(x.icon, 'ency-ic', 96) : '<span class="ency-ic cat-ph" aria-hidden="true"></span>', name: x.name, sub: x.here ? (x.styles.length ? 'the plain piece' : 'no styles') : `<span class="cat-st st-${esc(x.status)}">${esc(statusLabel(x.status))}</span>`, here: x.here, search: `${x.name} plain` }),
      ...x.styles.map((s) => {
        const labBadge = styleLabBadge(s);
        return card({
          href: styleHref(x, s, P, page), pic: styleImg(p, s.art), name: s.name, here: x.here,
          sub: esc(s.currants ? stylePrice(s) : 'Free'),
          extra: labBadge
            ? ` <span class="ency-tile-sub furn-lab-badge">${esc(labBadge)}</span>`
            : (canRoll(x, s) ? ' <span class="ency-tile-sub furn-roll">can come free</span>' : ''),
          search: labBadge ? `${s.name} ${x.name} testers lab tier ${s.labTier}` : `${s.name} ${x.name}`,
        });
      }),
      ...x.variants.map((v) => card({ href: P.href(`item:${v.id}`), pic: v.icon ? P.img(v.icon, 'ency-ic', 96) : '<span class="ency-ic cat-ph" aria-hidden="true"></span>', name: v.name, sub: `<span class="cat-st st-${esc(v.status)}">${esc(statusLabel(v.status))}</span>`, here: inRemake(v.status), search: `${v.name} ${x.name}` })),
    ];
    const how = [...pieceHow(x, P, info, d), ...stylesHow(x, P, info)];
    return `<section class="ency-group furn-piece" id="${esc(x.id)}" aria-labelledby="${esc(x.id)}-h" data-group="${esc(x.name)}">
        <h2 id="${esc(x.id)}-h"><a href="${page}">${esc(x.name)}</a> <span class="count">${fmt(cards.length)}</span></h2>
        <div class="furn-how">${how.map((l) => `<p>${l}</p>`).join('')}</div>
        <ul class="ency-tiles ency-grid cat-styles furn-gallery">
          ${cards.join('\n          ')}
        </ul>
      </section>`;
  });
  const options = pieces.map((x) => `              <option value="${esc(x.name)}"${x.icon ? ` data-icon="${p}${esc(x.icon.src)}"` : ''}>${esc(x.name)} (${fmt(1 + x.styles.length + x.variants.length)})</option>`);
  return `
  <header class="masthead note-head cat-head">
    <div class="wrap">
      <div class="ency-entry-top">
      <p class="kicker"><a href="../">Groddle Encyclopedia</a> · ${esc(FURNITURE_TEXT.label)}</p>
      ${entrySearch('../')}
      </div>
      <h1>${esc(FURNITURE_TEXT.title)}</h1>
      <p class="lead">All ${fmt(pieces.length)} pieces of furniture and their ${fmt(styleCount)} styles, grouped by piece. Saw something you liked in someone’s home? Find it here, see which piece it is a style of, how to make or buy that piece, and what the style costs.</p>
      <p class="cat-score"><strong>${fmt(hereCount)}</strong> of ${fmt(total)} are in Groddle. A style is chosen on a placed piece in Decorate; ${fmt(labCount)} bonus styles are unlocked in The Testers' Lab and marked with their tier badge.</p>
    </div>
  </header>

  <main class="band cat-main">
    <div class="wrap">
      <div class="cat-tools">
        <label class="history-search cat-search" for="q">
          <span class="visually-hidden">Filter furniture styles</span>
          <input id="q" type="search" placeholder="Filter by name, e.g. throne, beanbag, rug" autocomplete="off" spellcheck="false" data-filter />
        </label>
        <div class="cat-selects">
          <label><span>Piece</span>
            <select id="grp" data-group>
              <option value="">All pieces</option>
${options.join('\n')}
            </select>
          </label>
          <label><span>Status</span>
            <select id="here" data-here>
              <option value="">All (${fmt(total)})</option>
              <option value="yes" data-dot="source">In Groddle (${fmt(hereCount)})</option>
              <option value="no" data-dot="missing">Not in Groddle (${fmt(total - hereCount)})</option>
            </select>
          </label>
        </div>
      </div>
      <p class="cat-count" id="count" aria-live="polite">${fmt(total)} pieces and styles</p>
      ${groups.join('\n      ')}
    </div>
  </main>
`;
}

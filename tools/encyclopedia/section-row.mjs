/**
 * The Encyclopedia's sections, on every page of it but its front page (I1633, Austin 2027-01-01): a picture and a
 * name for each of the main ones, the one you are in lit, and the search box at the end. Austin on the plain menu row
 * of the mockup: the sections "get lost in a menu format", so each is a small tile of its own.
 *
 * shell() of tools/encyclopedia/build.mjs and tools/catalog/build.mjs leave ROW_MARK where it goes; withRow() fills it in
 * once the page's path is known.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { PUB, picture } from './data.mjs';
import { entrySearch, esc } from './parts.mjs';

export const ROW_MARK = '<!-- sections -->';

/** [folder, name, picture under public/]. Ten tiles with All: one line, or two lines of five on a phone. */
export const ROW = Object.freeze([
  ['items', 'Items', 'assets/sprites/icons/apple.webp'],
  ['quests', 'Quests', 'assets/ui/quest-book.webp'],
  ['skills', 'Skills', 'assets/imagination/cards/art_brain.svg'],
  ['animals', 'Animals', 'assets/sprites/encyclopedia/npc_piggy.webp'],
  ['people', 'People', 'assets/sprites/icons/street_spirit.webp'],
  ['places', 'Places', 'assets/maps/art/region-thumbs/groddlemeadow.webp'],
  ['recipes', 'Recipes', 'assets/sprites/icons/frying_pan.webp'],
  ['furniture', 'Furniture', 'assets/sprites/icons/furniture_armchair.webp'],
  ['giants', 'Giants', 'assets/sprites/giant-icons/icon_alph.webp'],
]);

/** Sections with no tile of their own, under the one they belong to. */
const UNDER = Object.freeze({ streets: 'places', map: 'places', subway: 'places', foods: 'items', wardrobe: 'items' });

const ALL = '<i class="ency-row-all"></i>'; // Nine squares, drawn by the stylesheet.

/** One small file for every screen (the 3x, where there is one): this is on every page, so it is kept short. */
function pic(src) {
  // A drawing has no size of its own to read: the skill art is square.
  const art = src.endsWith('.svg') && existsSync(join(PUB, src)) ? { src, w: 32, h: 32 } : picture(src);
  if (!art) throw new Error(`the section row's picture is missing: ${src}`);
  const k = Math.min(1, 32 / art.h, 44 / art.w);
  return (p) => `<img src="${p}${esc(art.hi || art.src)}" alt="" width="${Math.round(art.w * k)}" height="${Math.round(art.h * k)}" />`;
}
/** Made at the first row, not on loading: data.mjs, which loads this by way of the catalog, may not be ready yet. */
let pics = null;

/** The row for a page of `section` (its folder under encyclopedia/), `p` the path from the page to the site root. */
export function sectionRow(p, section) {
  pics ||= new Map(ROW.map(([dir, , src]) => [dir, pic(src)]));
  const on = UNDER[section] || section;
  const li = (href, name, img, here) => `<li><a href="${href}"${here ? ` aria-current="${here}"` : ''}>${img}<span>${name}</span></a></li>`;
  const tiles = ROW.map(([dir, name]) => li(`${p}encyclopedia/${dir}/`, name, pics.get(dir)(p), dir === on ? 'true' : ''));
  return `<nav class="ency-row" aria-label="Encyclopedia sections">
  <div class="wrap">
    <ul>${tiles.join('')}${li(`${p}encyclopedia/`, 'All', ALL, '')}</ul>
    ${entrySearch(p.replace('../', ''))}
  </div>
</nav>`;
}

/** The page with its row, by its path under public/; the front page has its own search and tiles, so no row. */
export function withRow(path, html) {
  if (!html.includes(ROW_MARK)) return html;
  const dirs = path.replace(/^encyclopedia\//, '').split('/').slice(0, -1);
  return html.replace(ROW_MARK, () => (dirs.length ? sectionRow('../'.repeat(dirs.length + 1), dirs[0]) : ''));
}

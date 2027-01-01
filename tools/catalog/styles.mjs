/**
 * Report #669 & #1366: the styles a furniture item's page lists, each with its picture, name and price.
 * The rows come from js/furniture-upgrades.js listUpgrades({ classTsid }, '', { labTier: 4 }),
 * showing every regular style in picker order followed by all Testers' Lab styles (Tiers 1 to 4)
 * tagged with their Testers' Lab tier badge.
 * Prices are styleCurrants: a style's credits_cost at CURRANTS_PER_CREDIT (G358, lane FURNSELL).
 */
import { listUpgrades, styleCurrants } from '../../public/js/furniture-upgrades.js?v=9c2c28ab';
import { FURNITURE_ANIM as SWF_ANIM } from '../../public/js/furniture-anim-data.js?v=bdb23c9e';
import { FURNITURE_ANIM_MADE } from '../../public/js/furniture-anim-made.js?v=f0681c48';
import { MADE_CASE, TROPHY_CASE_CLASSES } from '../../public/js/trophy-case-styles.js?v=e411193a';
import { OLD_CABINET_CLASSES } from '../../public/js/cabinet-styles.js?v=48f7c71c';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Every style that moves: Tiny Speck's loops, and ours for a style they left still. */
const FURNITURE_ANIM = { ...FURNITURE_ANIM_MADE, ...SWF_ANIM };

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public');

/** I431: the Encyclopedia's furniture styles page (tools/encyclopedia/furniture.mjs), every piece's styles side by side. */
export const FURNITURE_PAGE = 'encyclopedia/furniture/';

/** A class's group on that page: its own, or the made Trophy Case's / Cabinet's for pieces a home comes with. */
export const galleryAnchor = (classTsid) => (TROPHY_CASE_CLASSES.includes(classTsid) ? MADE_CASE : OLD_CABINET_CLASSES.includes(classTsid) ? 'bag_furniture_cabinet' : classTsid);

/**
 * The styles of a class, without its plain piece: [{ id, name, credits, currants, art: { path, w, h }, labTier? }].
 * Regular styles come first in picker order (free, then credits, then id), followed by Testers' Lab styles
 * (Tiers 1 to 4) sorted by tier then id. [] for a class with no styles.
 */
export function stylesOf(classTsid) {
  return listUpgrades({ classTsid }, '', { labTier: 4 })
    .filter((row) => row.id !== '0' && row.art)
    .map((row) => ({
      id: row.id,
      name: row.label,
      credits: row.credits,
      currants: styleCurrants(row.credits),
      art: sharpStyleArt(row.art),
      ...(row.labTier ? { labTier: row.labTier } : {}),
    }))
    .sort((a, b) => Number(Boolean(a.labTier)) - Number(Boolean(b.labTier))
      || (a.labTier || 0) - (b.labTier || 0)
      || a.credits - b.credits
      || Number(a.id) - Number(b.id));
}

/**
 * A style's art as its @3x file. The catalog's and the Bookcase's rows already name it; the Snap Frame's
 * sizes (js/snap-frame.js SNAP_FRAME_UPGRADES) name the 1x file the room draws, which the game sharpens
 * through js/sprite-hires.js, so the pages take the @3x sibling beside it (tests/page-art-sharp.test.js:
 * the Small Snap Frame's 102 px file was drawn at 96 css px).
 */
function sharpStyleArt(art) {
  if (!art?.path || /@\d+x\.(webp|png)$/.test(art.path)) return art;
  const sharp = art.path.replace(/\.(webp|png)$/, '@3x.$1');
  return sharp !== art.path && existsSync(join(PUBLIC, sharp)) ? { ...art, path: sharp } : art;
}

/** I394: whether any of a class's styles is an animated one (its page loads encyclopedia/items/anim-preview.js). */
export function hasAnimatedStyle(classTsid) {
  return stylesOf(classTsid).some((s) => FURNITURE_ANIM[`${classTsid}/${s.id}`]);
}

/** #1060: whether any of a class's styles is a lamp drawn lit in a room (js/lamp-lit.js, art.lit). */
export function hasLitStyle(classTsid) {
  return stylesOf(classTsid).some((s) => s.art.lit?.path);
}

/** "Free" or "25,000 currants". */
export function stylePrice(style) {
  return style.currants ? `${Number(style.currants).toLocaleString('en-US')} currants` : 'Free';
}

/** #1366: Testers' Lab tier badge text for a Lab-unlocked style, or '' for a regular style. */
export function styleLabBadge(style) {
  return style?.labTier ? `Testers' Lab · Tier ${style.labTier}` : '';
}

/**
 * The page's Styles section: one card per style (its anchor `style-<id>`), the picture drawn from
 * the style's own @3x file at no more than its 1x size. `p` is the path from the page to the site root.
 * I394: an animated style's card names its loop (data-furn-anim), which the page's anim-preview.js plays (#1060).
 */
export function stylesSection(classTsid, { p = '', esc }) {
  const styles = stylesOf(classTsid);
  if (!styles.length) return '';
  const regular = styles.filter((s) => !s.labTier);
  const labCount = styles.length - regular.length;
  const labNote = labCount ? ` Includes ${labCount} ${labCount === 1 ? 'style' : 'styles'} unlocked free in The Testers' Lab.` : '';
  const lead = regular.some((s) => s.currants)
    ? `Every style Upgrade and Change Style offer in Decorate, at the price the style picker asks. A style bought once stays yours on that piece.${labNote}`
    : `Every style Upgrade and Change Style offer in Decorate, all free.${labNote}`;
  const card = (s) => {
    const box = 96;
    const scale = Math.min(1, box / Math.max(s.art.w, s.art.h));
    const w = Math.max(1, Math.round(s.art.w * scale));
    const h = Math.max(1, Math.round(s.art.h * scale));
    // I394: a style Glitch played as a loop plays it on its card (js/furniture-anim-img.js), with a Moves badge
    // that stays under reduced motion (#1060).
    const moves = Boolean(FURNITURE_ANIM[`${classTsid}/${s.id}`]);
    const anim = moves ? ` data-furn-anim="${esc(`${classTsid}/${s.id}`)}"` : '';
    // #1060: a lamp's card shows it lit, as a room draws it (js/lamp-lit.js), once it is in view.
    const lit = !moves && s.art.lit?.path ? litAttrs(s.art.lit, box, esc) : '';
    const badge = moves ? '<span class="cat-play-badge">Moves</span>' : lit ? '<span class="cat-play-badge cat-lit-badge">Lit</span>' : '';
    const labBadge = styleLabBadge(s);
    const labHtml = labBadge ? ` <span class="ency-tile-sub furn-lab-badge">${esc(labBadge)}</span>` : '';
    return `<li id="style-${esc(s.id)}"><span class="ency-tile cat-style${moves ? ' cat-style-moves' : ''}${labBadge ? ' cat-style-lab' : ''}"><span class="ency-tile-pic"><img class="ency-ic" src="${p}${esc(s.art.path)}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async"${anim}${lit} />${badge}</span> <span class="ency-tile-name">${esc(s.name)}</span> <span class="ency-tile-sub">${esc(stylePrice(s))}</span>${labHtml}</span></li>`;
  };
  return `<h3 id="styles">Styles</h3>
          <p>${esc(lead)}</p>
          <p><a href="${p}${FURNITURE_PAGE}#${esc(galleryAnchor(classTsid))}">Every piece’s styles side by side</a>.</p>
          <ul class="ency-tiles cat-styles">${styles.map(card).join('')}</ul>`;
}

/** The lit picture's data attributes: its path and its size fitted to the card's box. */
function litAttrs(lit, box, esc) {
  const scale = Math.min(1, box / Math.max(lit.w, lit.h));
  return ` data-lit="${esc(lit.path)}" data-lit-size="${Math.max(1, Math.round(lit.w * scale))}x${Math.max(1, Math.round(lit.h * scale))}"`;
}

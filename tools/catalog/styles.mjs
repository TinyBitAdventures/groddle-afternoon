/**
 * Report #669: the styles a furniture item's page lists, each with its picture, name and price.
 * The rows come from js/furniture-upgrades.js listUpgrades, the list the style picker itself shows
 * (hidden catalog rows dropped, sorted by price then id), so the page and the picker never differ.
 * Prices are styleCurrants: a style's credits_cost at CURRANTS_PER_CREDIT (G358, lane FURNSELL).
 */
import { listUpgrades, styleCurrants } from '../../public/js/furniture-upgrades.js?v=60575d2a';

/**
 * The styles of a class, without its plain piece: [{ id, name, credits, currants, art: { path, w, h } }].
 * [] for a class with no styles.
 */
export function stylesOf(classTsid) {
  return listUpgrades({ classTsid }, '')
    .filter((row) => row.id !== '0' && row.art)
    .map((row) => ({ id: row.id, name: row.label, credits: row.credits, currants: styleCurrants(row.credits), art: row.art }));
}

/** "Free" or "25,000 currants". */
export function stylePrice(style) {
  return style.currants ? `${Number(style.currants).toLocaleString('en-US')} currants` : 'Free';
}

/**
 * The page's Styles section: one card per style (its anchor `style-<id>`), the picture drawn from
 * the style's own @3x file at no more than its 1x size. `p` is the path from the page to the site root.
 */
export function stylesSection(classTsid, { p = '', esc }) {
  const styles = stylesOf(classTsid);
  if (!styles.length) return '';
  const lead = styles.some((s) => s.currants)
    ? 'Every style Upgrade and Change Style offer in Decorate, at the price the style picker asks. A style bought once stays yours.'
    : 'Every style Upgrade and Change Style offer in Decorate, all free.';
  const card = (s) => {
    const box = 96;
    const scale = Math.min(1, box / Math.max(s.art.w, s.art.h));
    const w = Math.max(1, Math.round(s.art.w * scale));
    const h = Math.max(1, Math.round(s.art.h * scale));
    return `<li id="style-${esc(s.id)}"><span class="ency-tile cat-style"><span class="ency-tile-pic"><img class="ency-ic" src="${p}${esc(s.art.path)}" alt="" width="${w}" height="${h}" loading="lazy" decoding="async" /></span> <span class="ency-tile-name">${esc(s.name)}</span> <span class="ency-tile-sub">${esc(stylePrice(s))}</span></span></li>`;
  };
  return `<h3 id="styles">Styles</h3>
          <p>${esc(lead)}</p>
          <ul class="ency-tiles cat-styles">${styles.map(card).join('')}</ul>`;
}

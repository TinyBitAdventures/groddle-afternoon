/**
 * Big pictures drawn from the sharpest real art the game has (lane disc1202b, Austin 2026-12-02, a 2x
 * screenshot of the first-time item discovery card: "This icon is blurry."). The Get Info card drew the
 * Bugsbury Creme Egg's 72 x 57 @3x icon across 176 x 139 device px (88 css px on a 2x screen), 2.4
 * device px for each of its own: the art was sized by the card, not by what the file holds (root R59b).
 *
 * The sharpest file for a picture, best first:
 *  - its page-art render (assets/page-art/<folder>/<id>@<k>x.webp, k up to 9: Tiny Speck's vector SWF
 *    rendered at k times the 1x, made for the Encyclopedia by tools/page-art/render.py and listed for
 *    the game in js/page-art-list.js),
 *  - its @3x icon (js/icon-hires.js),
 *  - the file itself.
 * Then it is drawn no bigger than ART_SLACK device px for each of its own pixels (artFit), so art with
 * no sharp file stays crisp at a smaller size inside the same box instead of blurring at the full size.
 */
import { PAGE_ART } from './page-art-list.js?v=b32587c0';
import { hiresIconUrl } from './icon-hires.js?v=06107dec';

/** Device px a picture may spend on one of its own pixels (tools/qa/ui-sharp.mjs SHARP_SLACK). */
export const ART_SLACK = 1.25;

const ASSET = /^(.*?)assets\/([a-z0-9_/-]+)\/([a-z0-9_]+)(?:@3x)?\.webp(\?.*)?$/;

/** Two items shown by a copy of their picture kept with its scene: the same picture's own place, which has the sharp files. */
const COPIES = Object.freeze({
  'sprites/spinning-wheel/stoot-doll': 'sprites/icons/stoot_barfield_pullstring_doll',
  'sprites/quest-rooms/penalty/npc_cubimal_factorydefect_chick': 'sprites/cubimals/npc_cubimal_factorydefect_chick_1',
});
const COPY_URL = /^(.*?assets\/)(.+)\.webp(\?.*)?$/;

/** k of the page art for a folder's picture, or 0. */
function pageArtK(folder, id) {
  const byK = PAGE_ART[folder];
  if (!byK) return 0;
  for (const [k, ids] of Object.entries(byK)) if (` ${ids} `.includes(` ${id} `)) return Number(k);
  return 0;
}

/** The page-art render of a picture under assets/ (its 1x or @3x url), or null. */
export function pageArtUrl(url) {
  const m = ASSET.exec(String(url || ''));
  if (!m || m[2].startsWith('page-art')) return null;
  const k = pageArtK(m[2], m[3]);
  return k ? `${m[1]}assets/page-art/${m[2]}/${m[3]}@${k}x.webp` : null;
}

/** The sharpest file the game has for a picture: its page art, else its @3x icon, else the url as given. */
export function sharpestArtUrl(url) {
  if (!url) return url;
  const m = COPY_URL.exec(String(url));
  if (m && Object.hasOwn(COPIES, m[2])) return sharpestArtUrl(`${m[1]}${COPIES[m[2]]}.webp`);
  return pageArtUrl(url) || hiresIconUrl(url) || url;
}

/**
 * The css size to draw a picture of w x h file px in a box of boxW x boxH css px, keeping its shape:
 * as large as the box allows, but never more than ART_SLACK device px a file px on a `dpr` screen.
 * `capped` says the file, not the box, set the size. Vector art (svg) is never capped.
 */
export function artFit({ w = 0, h = 0, boxW = 0, boxH = 0, dpr = 1, url = '' } = {}) {
  if (!(w > 0 && h > 0 && boxW > 0 && boxH > 0)) return null;
  const box = Math.min(boxW / w, boxH / h);
  const vector = /\.svg(\?|#|$)|^data:image\/svg/i.test(String(url));
  const most = vector ? Infinity : ART_SLACK / Math.max(1, Number(dpr) || 1);
  const scale = Math.min(box, most);
  return { w: +(w * scale).toFixed(2), h: +(h * scale).toFixed(2), capped: scale < box };
}

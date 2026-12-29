/**
 * HELP BY TOUCH (I909, Austin 2026-12-29): joining someone at a rock took Act, the rock in a list, then Help mine, and by then
 * their swing was often over. While someone works a rock, Dirt Pile or Ice Nubbin you stand by, the on-screen controls have a
 * round Help button beside Act, with how many are at it. One tap runs the thing's own verb (its energy, your tool, its rules), so
 * it is there only when that verb would work. It takes Water all's place (js/ui/water-all-button.js); of the two, the one whose
 * thing is nearer your feet shows. A new idea, not Glitch's, which had no touch controls: Help mine was a row in the rock's menu.
 *
 * QA: canvas data crewHelpButton ('mine:2' while it shows, else empty).
 */

/** How far from your feet a thing may be (world px): about where a swing at it starts. */
export const CREW_HELP_REACH_X = 170;
export const CREW_HELP_REACH_Y = 90;
/** Between one swing and the next nobody is on the rock for a moment: the button waits that out (ms), so a thumb on its way still lands on it. */
export const CREW_HELP_KEEP_MS = 1200;

/** The verbs that can be helped: the words on the button, its picture, and what you help at. */
export const CREW_HELP_VERBS = Object.freeze({
  mine: Object.freeze({ words: 'Help mine', icon: 'pick', doing: 'mining' }),
  dig: Object.freeze({ words: 'Help dig', icon: 'shovel', doing: 'digging' }),
  scrape: Object.freeze({ words: 'Help scrape', face: 'Scrape', icon: 'scraper', doing: 'scraping' }),
});

/** PURE: the nearest of `things` ({ x, y, others, … }) with someone at it that the feet (`x`, `y`) stand by; null when none is. */
export function crewAtHand(things, { x, y } = {}) {
  let best = null;
  let bestD = Infinity;
  for (const t of things || []) {
    const d = Math.abs(t.x - x);
    if (!(t.others > 0) || !(d <= CREW_HELP_REACH_X) || !(Math.abs(t.y - y) <= CREW_HELP_REACH_Y) || d >= bestD) continue;
    best = t;
    bestD = d;
  }
  return best;
}

/**
 * PURE: what the button offers now. `found` is this look's answer (or null), `last` { offer, at } the one before it: an offer
 * whose crew just stopped stays CREW_HELP_KEEP_MS while `still(offer)` says its verb would run.
 */
export function crewHelpOffer(found, last, now, still = () => false) {
  if (found) return { offer: found, at: now };
  if (last?.offer && now - last.at < CREW_HELP_KEEP_MS && still(last.offer)) return last;
  return null;
}

/** Mounts the button into `controls` (#touch-controls). show(verb, others) with others 0 hides it. */
export function mountCrewHelpButton(doc, { controls, iconUrl = (id) => id, onPress = () => {}, setData = () => {} } = {}) {
  if (!doc || !controls) return null;
  const el = doc.createElement('button');
  el.type = 'button';
  el.className = 'touch-help';
  el.hidden = true;
  const img = doc.createElement('img');
  img.alt = '';
  img.draggable = false;
  const words = doc.createElement('span');
  const badge = doc.createElement('b');
  el.append(img, words, badge);
  el.addEventListener('click', (e) => {
    e.preventDefault();
    onPress();
  });
  controls.append(el);
  let shown = '';
  return {
    el,
    show(verb, others) {
      const v = CREW_HELP_VERBS[verb];
      const n = v ? Math.max(0, Math.floor(Number(others) || 0)) : 0;
      const key = n ? `${verb}:${n}` : '';
      if (key === shown) return;
      shown = key;
      el.hidden = !n;
      if (n) {
        const src = iconUrl(v.icon);
        if (img.getAttribute('src') !== src) img.setAttribute('src', src);
        words.textContent = v.face || v.words;
        badge.textContent = String(n);
        el.setAttribute('aria-label', `${v.words}: ${n} ${n === 1 ? 'player is' : 'players are'} ${v.doing}`);
      }
      setData('crewHelpButton', key);
    },
    destroy: () => el.remove(),
  };
}

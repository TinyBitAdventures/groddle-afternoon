/**
 * The favor bar's preview in the shrine window (I1135): the stretch past your favor shows where the
 * chosen gift would land, green, and gold when it fills the emblem (view/ui/FavorProgressBar.as
 * setDonationChange 100-131, ShrineDonateDialog.as 303-363).
 */

const num = (v) => Math.max(0, Number(v) || 0);
const percent = (part, whole) => (whole > 0 ? Math.min(100, Math.round((part / whole) * 1000) / 10) : 0);

/**
 * PURE. `favor` banked and `cost` the emblem's target; `gain` is what the gift really gives, past neither
 * the day's limit nor the target (js/shrines.js quoteShrineDonation favor). Returns the two widths in
 * percent, whether the stretch shows, and whether the gift fills the bar.
 */
export function favorPreview({ favor = 0, cost = 0, gain = 0 } = {}) {
  const have = num(favor);
  const target = num(cost);
  const more = target > 0 ? Math.min(num(gain), Math.max(0, target - have)) : 0;
  return {
    fill: percent(have, target),
    next: percent(have + more, target),
    show: more > 0,
    full: more > 0 && have + more >= target,
  };
}

/** Draws it on the track, under the fill (`fill`: the bar's own element). Returns what it drew. */
export function drawFavorPreview(fill, numbers) {
  if (!fill) return null;
  const p = favorPreview(numbers);
  let band = fill.parentElement?.querySelector('.shrine-favor-next');
  if (!band) {
    band = fill.ownerDocument.createElement('i');
    band.className = 'shrine-favor-next';
    fill.before(band);
  }
  fill.style.width = `${p.fill}%`;
  band.hidden = !p.show;
  band.style.width = `${p.next}%`;
  band.classList.toggle('is-full', p.full);
  return p;
}

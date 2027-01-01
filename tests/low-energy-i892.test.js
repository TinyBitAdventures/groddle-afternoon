/** I892 and I397 (Austin 2026-12-28): low energy is said by the pack, and very low glows at the edges of the screen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { DROP_SHARE, LOW_STAYS_MS, lowEnergyState, pillSpot } from '../public/js/ui/low-energy.js?v=a4fa7592';

const read = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
const show = (now, over = {}) => lowEnergyState({ now, max: 1000, ...over });

describe('low energy by the pack', () => {
  it('says so under 20%, turns red under 10%, and is gone once you have eaten', () => {
    assert.deepEqual([show(200).show, show(199).show, show(100).show, show(99).show], ['', 'low', 'low', 'critical']);
    assert.equal(show(0, { max: 0 }).show, '', 'no numbers yet');
  });

  it('put away, it comes back when energy drops further, or after it has been up again', () => {
    const away = 150;
    assert.deepEqual(show(150, { away }), { show: '', away, said: false });
    assert.equal(show(away - 1000 * DROP_SHARE, { away }).show, 'low');
    assert.deepEqual(show(400, { away }), { show: '', away: null, said: false });
  });

  it('#2127: the first word goes by itself and stays gone until energy is very low or has been up again; windows cover it', () => {
    assert.equal(show(150, { said: true }).show, '');
    assert.deepEqual(show(99, { said: true }), { show: 'critical', away: null, said: true });
    assert.equal(show(400, { said: true }).said, false);
    assert.ok(LOW_STAYS_MS >= 8000 && LOW_STAYS_MS <= 20000);
    const css = read('style.css');
    assert.match(css, /\.low-energy-pill \{\s+position: absolute; z-index: calc\(var\(--z-panel\) - 1\);/);
    assert.doesNotMatch(css, /touch-phone \.low-energy-pill[^{]*low-energy-away/, 'a phone can put it away too');
  });

  it('says nothing where nothing can be eaten, and keeps what was put away', () => {
    assert.deepEqual(show(50, { busy: true, away: 60 }), { show: '', away: 60, said: false });
    assert.match(read('game.js'), /function lowEnergyBusy\(\) \{[\s\S]{0,420}nx-hide-energy[\s\S]{0,120}metabolicGate\('energy', 'gain', engine\)\.ok/);
  });

  it('W532: it stands still beside the pack whichever bag opens; only with no room there does a bag over it lift it straight up', () => {
    const box = { left: 0, top: 0, right: 1280, bottom: 760 };
    const row = { left: 219, top: 696, right: 1061, bottom: 752 };
    const tray = (left) => ({ left, top: 546, right: left + 384, bottom: 688 });
    const at = (over) => pillSpot({ box, row, width: 197, ...over });
    const rest = at({});
    assert.ok(rest.left > row.right && rest.left + 197 <= 1280);
    for (const left of [218, 428, 677]) assert.deepEqual(at({ tray: tray(left) }), rest);
    const narrow = { ...box, right: 1150 };
    const over = at({ box: narrow });
    assert.ok(over.left + 197 < row.right && 760 - over.bottom < row.top);
    assert.deepEqual(at({ box: narrow, tray: tray(218) }), over, 'a bag that does not reach it leaves it');
    assert.deepEqual(at({ box: narrow, tray: tray(677) }), { left: over.left, bottom: 760 - 546 + 8 });
    assert.deepEqual(at({ blocks: [{ left: 1000, top: 60, right: 1270, bottom: 750 }] }), over, 'a drawer beside the pack');
    assert.deepEqual(at({ mid: 640, tray: tray(218) }), { left: 542, bottom: 760 - 546 + 8 }, 'a phone: in the middle, over the bag');
  });

  it('the glow takes no click, stays under the HUD, and holds still with less motion', () => {
    const css = read('style.css');
    assert.match(css, /\.low-energy-edges \{\s+position: absolute; inset: 0; z-index: calc\(var\(--z-hud\) - 1\); pointer-events: none;/);
    assert.match(css, /prefers-reduced-motion: reduce\) \{ \.low-energy-edges \{ animation: none;/);
    assert.match(css, /:root\[data-low-energy\]\[data-ui="modern"\] \.top-bar \.hud-lowpill \{ display: none; \}/, 'said once');
  });
});

/** I892 and I397 (Austin 2026-12-28): low energy is said by the pack, and very low glows at the edges of the screen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { DROP_SHARE, LOW_STAYS_MS, lowEnergyState } from '../public/js/ui/low-energy.js?v=80c518f5';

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

  it('the glow takes no click, stays under the HUD, and holds still with less motion', () => {
    const css = read('style.css');
    assert.match(css, /\.low-energy-edges \{\s+position: absolute; inset: 0; z-index: calc\(var\(--z-hud\) - 1\); pointer-events: none;/);
    assert.match(css, /prefers-reduced-motion: reduce\) \{ \.low-energy-edges \{ animation: none;/);
    assert.match(css, /:root\[data-low-energy\]\[data-ui="modern"\] \.top-bar \.hud-lowpill \{ display: none; \}/, 'said once');
  });
});

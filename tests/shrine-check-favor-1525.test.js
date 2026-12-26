/**
 * #1525: Shrine "Donate" vs "Check favor" + exact remaining favor needed for the next emblem.
 * - #shrine-favor-label always shows how much more favor is needed (or "Ready to claim an emblem!").
 * - Opening via Check favor starts in favor-check mode (OG Glitch favor summary, favor bar,
 *   unfolded Learn Faster?, and a "Donate items" button to switch into the donation picker).
 * - Opening via Donate opens directly on the donation picker with the remaining-favor label visible.
 * Run: node --test tests/shrine-check-favor-1525.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GIANTS,
  createShrineState,
  shrineCheckFavorSummary,
  shrineFavorLabelText,
  shrineFavorNeeded,
  shrinePanelMode,
} from '../public/js/shrines.js?v=5a8fcc29';

const pub = join(dirname(fileURLToPath(import.meta.url)), '../public');
const game = readFileSync(join(pub, 'game.js'), 'utf8');
const css = readFileSync(join(pub, 'style.css'), 'utf8');

describe('#1525 shrine remaining favor display and Check favor vs Donate modes', () => {
  it('computes remaining favor and formats the favor label with no em-dashes or en-dashes', () => {
    const state = createShrineState();
    assert.equal(shrineFavorNeeded(state, 'alph'), 1000);
    assert.equal(shrineFavorLabelText(state, 'alph'), 'Favor 0 / 1,000 · 1,000 more for an emblem');

    state.favor.alph = 420;
    assert.equal(shrineFavorNeeded(state, 'alph'), 580);
    assert.equal(shrineFavorLabelText(state, 'alph'), 'Favor 420 / 1,000 · 580 more for an emblem');

    state.favor.alph = 1000;
    assert.equal(shrineFavorNeeded(state, 'alph'), 0);
    assert.equal(shrineFavorLabelText(state, 'alph'), 'Favor 1,000 / 1,000 · Ready to claim an emblem!');

    // Subsequent emblems cost 100 more each.
    state.emblems.alph = 2;
    state.favor.alph = 500;
    assert.equal(shrineFavorNeeded(state, 'alph'), 700);
    assert.equal(shrineFavorLabelText(state, 'alph'), 'Favor 500 / 1,200 · 700 more for an emblem');

    // Legacy saves above cap still read as ready.
    state.favor.alph = 1500;
    assert.equal(shrineFavorNeeded(state, 'alph'), 0);
    assert.equal(shrineFavorLabelText(state, 'alph'), 'Favor 1,500 / 1,200 · Ready to claim an emblem!');

    for (const id of Object.keys(GIANTS)) {
      const label = shrineFavorLabelText(state, id);
      const summary = shrineCheckFavorSummary(state, id);
      assert.doesNotMatch(label, /[—–]/, `${id} label has no em/en dash`);
      assert.doesNotMatch(summary, /[—–]/, `${id} summary has no em/en dash`);
    }
  });

  it('formats the OG Glitch Check favor summary for remaining points, singular 1 point, and ready', () => {
    const state = createShrineState({ favor: { mab: 420 } });
    assert.equal(
      shrineCheckFavorSummary(state, 'mab'),
      "Gain 580 more favor points with Mab and you'll earn a valuable Emblem of Mab."
    );

    state.favor.mab = 999;
    assert.equal(
      shrineCheckFavorSummary(state, 'mab'),
      "Gain 1 more favor point with Mab and you'll earn a valuable Emblem of Mab."
    );

    state.favor.mab = 1000;
    assert.equal(
      shrineCheckFavorSummary(state, 'mab'),
      'You have enough favor with Mab to claim an Emblem of Mab!'
    );
  });

  it('chooses check_favor mode only for Check favor (not Donate or dragged item)', () => {
    assert.equal(shrinePanelMode({ via: 'check_favor' }), 'check_favor');
    assert.equal(shrinePanelMode({ via: 'donate_to' }), 'donate');
    assert.equal(shrinePanelMode({ item: 'apple' }), 'donate');
    assert.equal(shrinePanelMode({ via: 'check_favor', item: 'apple' }), 'donate');
    assert.equal(shrinePanelMode({}), 'donate');
    assert.equal(shrinePanelMode(), 'donate');
  });

  it('wires Check favor mode, Donate items toggle, remaining favor label, and hidden donation picker in game.js, HTML, and CSS', () => {
    const open = game.slice(game.indexOf('function openShrinePanel('), game.indexOf('function renderShrinePanel('));
    const render = game.slice(game.indexOf('function renderShrinePanel('), game.indexOf('function performShrineDonation('));
    assert.match(open, /shrineMode = shrinePanelMode\(\{ via, item \}\);/);
    assert.match(render, /const checkMode = shrineMode === 'check_favor';/);
    assert.match(render, /panel\.dataset\.mode = shrineMode;/);
    assert.match(render, /if \(favorLabel\) favorLabel\.textContent = shrineFavorLabelText\(shrineState, giantId, \{ held \}\);/);
    assert.match(render, /favorSummary\.textContent = checkMode \? shrineCheckFavorSummary\(shrineState, giantId, \{ held \}\) : '';/);
    assert.match(render, /switchDonate\.onclick = \(\) => \{\s*shrineMode = 'donate';\s*shrineLearnOpen = false;\s*renderShrinePanel\(\);\s*\};/);
    assert.match(render, /if \(donateHeading\) donateHeading\.hidden = checkMode;/);
    assert.match(render, /if \(list\) list\.hidden = checkMode;/);
    assert.match(render, /if \(tip\) tip\.hidden = checkMode;/);
    // Claim button stays rendered before the checkMode early return so ready emblems can be claimed from Check favor.
    assert.ok(render.indexOf('claim.hidden = !ready || held;') < render.indexOf('if (checkMode) {'), 'claim renders in both modes');

    for (const page of ['play/index.html', 'play/online/index.html']) {
      const html = readFileSync(join(pub, page), 'utf8');
      assert.match(html, /id="shrine-favor-summary" class="shrine-favor-summary" hidden/, page);
      assert.match(html, /id="shrine-check-actions" class="shrine-check-actions" hidden/, page);
      assert.match(html, /id="shrine-switch-donate" class="btn-glitch-primary">Donate items<\/button>/, page);
      assert.match(html, /id="shrine-donate-heading" class="shrine-section-title">Choose something to donate<\/h3>/, page);
    }

    assert.match(css, /\.shrine-grid\[hidden\] \{ display: none !important; \}/);
    assert.match(css, /\.shrine-check-actions\[hidden\] \{ display: none !important; \}/);
    assert.match(css, /\.shrine-favor-summary\[hidden\] \{ display: none !important; \}/);
  });
});

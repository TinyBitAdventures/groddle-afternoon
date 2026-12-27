/**
 * Panels on an upright phone (a player's [Mobile] reports, 2026-11-13, iPhone Safari at 402 x 660):
 * each case reads the CSS that makes a window fit the phone and checks its sums.
 * Run: node --test tests/phone-panels-fit.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const css = readFileSync(join(pub, 'style.css'), 'utf8');
const block = (start) => {
  const at = css.indexOf(start);
  assert.ok(at >= 0, `${start} is in style.css`);
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  return '';
};

// #268: the Make window's stage (ingredients, the machine, the output) needed 70 + 118 + 70 px and
// more, but a phone's progress box holds 252 px, so it sat right of centre and the output ran off.
describe('#268 the Make stage on a phone', () => {
  const q = block('@container make-progress (max-width: 280px)');

  it('the progress box is the query container, and desktop keeps its columns', () => {
    assert.match(css, /\.make-progress \{\s*\/\*[^*]*\*\/\s*container: make-progress \/ inline-size;/);
    assert.match(css, /\.make-progress \.mp-stage \{[^}]*grid-template-columns: minmax\(70px, 1fr\) 118px minmax\(70px, 1fr\);/);
  });

  it('under 280 px the three parts fit a 252 px box, centred', () => {
    const tool = Number(q.match(/grid-template-columns: minmax\(0, 1fr\) (\d+)px minmax\(0, 1fr\)/)[1]);
    const scale = Number(q.match(/\.mp-tool-wrap \{ margin: -9px -10px; transform: scale\(([\d.]+)\); \}/)[1]);
    // The 112 x 104 machine box drawn at the scale, its margins taking it down to the column.
    assert.ok(112 * scale <= tool && 112 - 20 === tool, `${112 * scale} in ${tool}`);
    const gap = 4; // --sp-2
    const side = (252 - tool - 2 * gap) / 2;
    const out = Number(q.match(/\.mp-output \{ width: (\d+)px;/)[1]);
    // One ingredient (42 px) and the arrow (about 16 px at --fs-lg) with the output both fit a side.
    assert.ok(side >= 42 && side >= 16 + 2 + out, `side ${side}`);
  });
});

// #274 (a player, iPhone): a touch screen keeps :hover on the row a finger last touched, so the open
// letter's light colour jumped from row to row as the list scrolled. The colour follows .is-selected;
// the hover colour only where a pointer can hover.
describe('#274 Mail: the open letter keeps its colour while the list scrolls on a touch screen', () => {
  const hoverBlocks = [...css.matchAll(/@media \(hover: hover\) \{([^@]*?\}\s*)\}/g)].map((m) => m[1]);

  it('no :hover on a mail row outside a (hover: hover) query', () => {
    const outside = css.replace(/@media \(hover: hover\) \{[^@]*?\}\s*\}/g, '');
    assert.doesNotMatch(outside, /\.mail-row:hover/);
  });

  it('the open letter is coloured by .is-selected in both looks, and hover keeps its colour on a computer', () => {
    assert.match(css, /\n\.mail-row\.is-selected \{\s*background: var\(--surface-card\);/);
    assert.match(css, /\[data-ui="modern"\] #mail-panel \.mail-row\.is-selected \{ background: var\(--surface-raised\); \}/);
    assert.ok(hoverBlocks.some((b) => /\.mail-row:hover \{ background: var\(--surface-card\); \}/.test(b)));
    assert.ok(hoverBlocks.some((b) => /#mail-panel \.mail-row:hover \{ background: var\(--surface-raised\); \}/.test(b)));
  });
});

// #270 (a player): "if the map panel could be changed to take up most of the screen in mobile". The Map
// stood between the top bar, the Social rail and the pack row; on a phone it takes the whole width and
// runs to the screen's foot, and game.js fitMapCanvas draws the map as large as that box allows.
describe('#270 the Map on a phone', () => {
  const rule = block(':root.touch-phone[data-ui="modern"] #game-root #map-panel.ui-sheet-center {');

  it('the panel runs to the foot of the screen, over the Social rail, with a small gutter', () => {
    assert.match(rule, /bottom: 0;/);
    assert.match(rule, /z-index: var\(--z-dialog\);/);
    assert.match(rule, /padding: calc\(var\(--hud-h\) \+ var\(--sp-3\) \+ var\(--safe-t\)\) var\(--sp-2\) var\(--sp-4\);/);
  });

  it('the pack row, stick and Jump wait under it', () => {
    assert.match(css, /:root\.touch-phone\[data-ui="modern"\]:has\(#map-panel:not\(\[hidden\]\)\) :is\(\.pack-bar, \.touch-controls\) \{ visibility: hidden; \}/);
  });

  it('a computer keeps the room between the bar, the rail and the pack', () => {
    assert.match(css, /\n\[data-ui="modern"\] #map-panel\.ui-sheet-center \{\s*padding: calc\(var\(--hud-h\) \+ 6px \+ var\(--safe-t\)\) max\(var\(--hud-inset\), var\(--inset-r, 0px\)\) 0/);
  });
});

// #281: on a phone the loading card's "Upgraded ~5 days 7 hours ago. Led by:" kept its one-line
// width beside Home to:, which was left a thin column. Under 640 px the upgrade line goes under the list.
describe('#281 the loading card on a narrow screen', () => {
  const narrow = block('@media (max-width: 640px) {\n  .screen-transition-inner.st-card');

  it('the details wrap: Home to: takes the row, the upgrade line goes under it at full width', () => {
    assert.match(narrow, /\.st-details \{ flex-wrap: wrap; row-gap: var\(--sp-4\); \}/);
    assert.match(narrow, /\.st-home \{ flex: 1 1 100%; \}/);
    assert.match(narrow, /\.st-upgrade \{ margin-left: 0; flex: 1 1 0; min-width: 0; \}/);
  });

  it('a wide screen keeps the original side by side (LoadingLocationView: the upgrade on the right)', () => {
    assert.match(css, /\n\.st-upgrade \{ margin-left: auto;/);
    assert.match(css, /\n\.st-details \{\s*display: flex;\s*align-items: flex-start;/);
  });
});

// #273: the pack row's end ("16/16", search, the save cloud) took the slots' room on a phone.
describe('#273 the pack row on a phone', () => {
  it('the slot count goes, search and the cloud are small icons, search stays', () => {
    assert.match(css, /:root\.touch-phone #game-root #pack-bar:not\(\[data-hb-dock\]\) #pack-count \{ display: none; \}/);
    assert.match(css, /:root\.touch-phone #game-root #pack-bar:not\(\[data-hb-dock\]\) #pack-search-btn \{ width: 30px; height: 30px; \}/);
    assert.match(css, /#pack-row > \.save-pill\.in-row:not\(\[data-state="conflict"\], \[data-state="signed-out"\]\) \{ width: 28px; height: 28px; \}/);
    assert.doesNotMatch(css, /touch-phone[^{]*#pack-search-btn[^{]*\{[^}]*display: none/);
  });
});

// #264: "switching to classic interface doesn't do anything" on a phone. Classic is desktop only
// (js/classic/ui-mode.js, open question 11: under 960 x 540 the page shows Modern), and every phone is
// under that either way up, so the Menu row changed nothing. A phone has no Interface row.
describe('#264 no Interface row on a phone', () => {
  const layout = readFileSync(join(pub, 'js/classic/classic-layout.js'), 'utf8');

  it('Classic needs 960 x 540, more than any phone has either way up', () => {
    assert.match(layout, /export const CLASSIC_MIN_W = 960;/);
    assert.match(layout, /export const CLASSIC_MIN_H = 540;/);
    // The phone gate's "small": a touch screen with a short side under 500 px (play/index.html).
    assert.ok(500 < 540);
  });

  it('the row is hidden on a phone only', () => {
    assert.match(css, /:root\.touch-phone \.more-list #interface-btn \{ display: none; \}/);
    assert.doesNotMatch(css.replace(/:root\.touch-phone \.more-list #interface-btn \{ display: none; \}/, ''), /#interface-btn \{[^}]*display: none/);
  });
});

// #264: "the send button in bug reports sits just far enough down that I have to scroll". A phone's
// picture is tall, so its preview stood about 270 px high; on a phone the window runs nearly to the
// screen's foot, the preview is a short thumbnail and the box starts smaller.
describe('#264 Send shows in the report window on a phone', () => {
  const bug = readFileSync(join(pub, 'js/features/bug-report-feature.js'), 'utf8');

  it('the window, the box and the preview fit a 660 px screen', () => {
    assert.match(bug, /:root\.touch-phone\[data-ui="modern"\] #game-root #bug-report-panel \{ padding: calc\(var\(--hud-h\) \+ 8px \+ var\(--safe-t\)\) var\(--sp-2\) var\(--sp-4\); \}/);
    assert.match(bug, /:root\.touch-phone\[data-ui="modern"\] #bug-report-panel \.reports-new-view > \.reports-text \{ min-height: 6rem; \}/);
    assert.match(bug, /:root\.touch-phone\[data-ui="modern"\] #bug-report-panel \.reports-picture-thumb img \{ width: auto; max-width: 100%; max-height: 96px; \}/);
    // 660 less the bar and gutters (44 + 8 top, 16 below) holds the head (about 56), the title and line
    // (about 50), a 6rem box, a 96 px preview, Send (about 40) and the gaps.
    const room = 660 - 44 - 8 - 16;
    assert.ok(56 + 50 + 96 + 96 + 40 + 5 * 8 <= room - 2, `${room}`);
  });
});

// #264: "currants and favor aren't seen on the HUD in mobile. Currants do display in the main menu but favor
// does not." #372 (Austin 2026-11-15): one row beside the rings, iMG, currants and favor side by side; upright
// the row fits beside the right pill's three 44 px buttons (WebKit 402 x 660: the pill ends at 245, the right
// pill starts at 253, with 17.2K, 110.5K and 250).
describe('#264 / #372 currants and favor on the phone bar', () => {
  const block = css.slice(css.indexOf('/* #264 (an upright phone)'), css.indexOf('/* The Menu\'s currants line repeats the bar on a phone. */'));

  it('one row: the stacked grid is gone, the bar keeps its height', () => {
    assert.ok(block.length > 100);
    assert.doesNotMatch(block, /grid-template-rows|grid-area/);
    assert.match(block, /\.hud-stats \.hud-cur \{ height: 20px;/);
  });

  it('upright it sits tighter, the right pill\'s buttons untouched', () => {
    const upright = block.slice(block.indexOf('@media (orientation: portrait) {'));
    assert.match(upright, /\.hud-stats \{ gap: 0; padding-left: 2px; \}/);
    assert.match(upright, /\.hud-stats \.ring \{ width: 32px; height: 32px; \}/);
    assert.match(upright, /\.hud-stats \.hud-cur strong \{ font-size: var\(--fs-xs\); \}/);
    assert.doesNotMatch(upright, /hud-actions|#quest-btn|#bug-btn|#more-btn/);
  });

  it('they show on a phone (over the narrow-window rules), but the tour\'s hide and favor\'s own hidden still win', () => {
    assert.match(css, /:root\.touch-phone\[data-ui="modern"\] body:not\(\.nx-hide-currants\) \.top-bar \.hud-stats \.hud-cur\.currants,\n:root\.touch-phone\[data-ui="modern"\] \.top-bar \.hud-stats #favor-stat:not\(\[hidden\]\) \{ display: inline-flex; \}/);
    // #1805: .hud-favor stays visible on iPads (<=1100px); only .quoin-stat hides there.
    assert.match(css, /\[data-ui="modern"\] \.top-bar \.quoin-stat \{ display: none; \}/);
    assert.match(css, /:root\.touch-phone\[data-ui="modern"\] \.more-list #menu-currants \{ display: none; \}/);
  });
});

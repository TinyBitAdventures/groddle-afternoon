/**
 * W151 (Austin 2026-12-25, explainer call 413): the seven worst problems the Guide's writers found. The pictures were
 * looked at in Chrome at 1200 x 700, 1366 x 768 and on a phone; these hold the rules behind them.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { putSlash } from '../public/js/ui/chat-input.js?v=7f450e87';

const root = join(import.meta.dirname, '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const css = read('public/style.css');

describe('W151: the Guide\'s seven window problems', () => {
  it('1. Customize your house ends above the pack, and only its parts scroll', () => {
    const src = read('public/js/ui/house-picker.js');
    assert.match(src, /:root:not\(\.touch-phone\) \.house-picker\{padding-bottom:calc\(var\(--pack-live-height,112px\) \+ var\(--sp-3\)\)\}/);
    assert.match(src, /:root:not\(\.touch-phone\) \.house-picker \.hp-card\{overflow:hidden\}/);
    assert.match(src, /:root:not\(\.touch-phone\) \.house-picker \.hp-body\{[^}]*min-height:0;overflow:auto/);
    assert.ok(src.indexOf('data-hp-body') < src.indexOf('data-hp-actions'), 'Cancel and Save changes are outside the part that scrolls');
  });

  it('2. the button that finishes a window stays at its bottom edge', () => {
    const at = css.indexOf('/* W151: the button that finishes');
    const block = css.slice(at, css.indexOf('position: sticky;', at) + 40);
    for (const sel of ['#make-panel .make-detail .qty-row.count-pop', '#make-panel .make-result .mr-actions', '#mail-panel .mail-compose-form .mail-message-actions', '.auc-sell .sw-inl.is-end', '#skills-panel .skill-row-body > .skill-action.btn-glitch-primary']) {
      assert.ok(block.includes(sel), sel);
    }
    assert.match(block, /position: sticky;/);
  });

  it('2. what a group search found comes first, right under the search box', () => {
    const src = read('public/js/features/groups-feature.js');
    const found = src.indexOf("{ 'data-groups-found': '' }");
    assert.ok(found > src.indexOf("{ 'data-groups-invites': '' }"), 'an invitation waiting for an answer stays on top (#1406)');
    assert.ok(found < src.indexOf("{ 'data-groups-channels': '' }"));
  });

  it('3. the Map opening clears the notices raised before it; later ones stand under its rows', () => {
    assert.match(read('public/game.js'), /const modal = Boolean\(openGlitchModal\(\) \|\| document\.getElementById\('map-panel'\)\?\.hidden === false\);/);
    const view = read('public/js/notify-view.js');
    assert.match(view, /'\.homes-modes'[,\]]/, 'and under a home\'s own buttons');
    assert.match(view, /top: mapCard\.top, bottom: mapPicture\.top/);
  });

  it('4. the ? list spreads out in a short window, and shrinks if it still does not fit', () => {
    assert.match(css, /@media \(max-height: 1180px\) and \(min-width: 900px\) \{\s+\.hotkeys-shade/);
    assert.match(read('public/js/client-hotkeys.js'), /shade\.hidden = false;\s+fit\(\);/);
  });

  it('5. / in a box that holds only a slash keeps the one', () => {
    const box = { value: '/', setSelectionRange() {} };
    putSlash(box);
    assert.equal(box.value, '/');
    box.value = '/who';
    putSlash(box);
    assert.equal(box.value, '/who/', 'anything else is typed on as before');
    assert.match(read('public/js/ui/command-list.js'), /e\.key === '\/' && !isOpen\(\)[^\n]*field\.value\.trim\(\) === '\/'/, 'and while the box has the keyboard');
  });

  it('6. the street name opens the Map on a phone, whose bar has no Map button', () => {
    const src = read('public/js/ui/topbar.js');
    assert.match(src, /const inMenu = doc\.documentElement\?\.classList\?\.contains\('touch-phone'\)/);
    assert.match(src, /if \(!btn\.getClientRects\(\)\.length && !classic\(\) && !inMenu\) return false;/);
    assert.ok(src.indexOf("contains('nx-hide-map')) return false;") < src.indexOf('const inMenu'), 'never where the tutorial hides the Map');
  });

  it('7. a menu is placed by its full size, not by its size while it grows open', () => {
    assert.match(read('public/js/ui/context-menu.js'), /height: Math\.max\(rect\.height, el\.offsetHeight \|\| 0\)/);
  });
});

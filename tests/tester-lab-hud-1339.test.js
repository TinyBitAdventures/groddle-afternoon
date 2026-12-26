/**
 * #1339 & #1341: Testers' Lab HUD (.tlab-hud) overlapped notices and sat above side panels
 * (blocking closing Vine Radio), and sibling HUDs (.party-hud, .bday-hud) shared the same
 * over-notice z-index and missing blocker/sheet-shift wiring.
 *
 * Run: node --test tests/tester-lab-hud-1339.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { placeBelow } from '../public/js/notify.js?v=75337d31';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const tlab = read('public/js/features/tester-lab-feature.js');
const party = read('public/js/features/party-spaces-feature.js');
const bday = read('public/js/features/birthday-party-feature.js');
const notifyView = read('public/js/notify-view.js');
const styleCss = read('public/style.css');

function cssRule(src, selectorPrefix) {
  const at = src.indexOf(selectorPrefix);
  assert.ok(at >= 0, `expected rule ${selectorPrefix}`);
  return src.slice(at, src.indexOf('}', at) + 1);
}

describe('#1339 & #1341: Testers\' Lab, Party, and Birthday HUD stacking, centering, and notice clearance', () => {
  it('.tlab-hud is centered like .hall-bar, sits at var(--z-hud), and hides in camera mode', () => {
    const rule = cssRule(tlab, '.tlab-hud {');
    assert.match(rule, /z-index:\s*var\(--z-hud\);/);
    assert.doesNotMatch(rule, /--z-notice/);
    assert.match(rule, /left:\s*50%;/);
    assert.match(rule, /transform:\s*translateX\(-50%\);/);
    assert.match(rule, /top:\s*calc\(var\(--safe-t,\s*0px\)\s*\+\s*58px\);/);
    assert.match(tlab, /:root\.camera-mode-on\s+\.tlab-hud\s*\{\s*display:\s*none;\s*\}/);
  });

  it('.party-hud and .bday-hud also sit at var(--z-hud), below panels and notices', () => {
    const partyRule = cssRule(party, '.party-hud {');
    const bdayRule = cssRule(bday, '.bday-hud {');
    assert.match(partyRule, /z-index:\s*var\(--z-hud\);/);
    assert.doesNotMatch(partyRule, /--z-notice/);
    assert.match(bdayRule, /z-index:\s*var\(--z-hud\);/);
    assert.doesNotMatch(bdayRule, /--z-notice/);
  });

  it('notify-view treats #tester-lab-hud, .party-hud, and .bday-hud as notice blockers', () => {
    for (const sel of ['#tester-lab-hud', '.party-hud', '.bday-hud']) {
      assert.ok(notifyView.includes(`'${sel}'`), `notify-view blocker list includes ${sel}`);
    }
    // Geometry check: a notice starting at top=54 drops below a centered HUD bar (top=58..92).
    const tlabBox = { left: 420, right: 860, top: 58, bottom: 92 };
    const noticeBox = { left: 460, right: 820, top: 54, bottom: 90 };
    const placed = placeBelow(noticeBox, [tlabBox]);
    assert.equal(placed.wait, false);
    assert.ok(noticeBox.top + placed.dy >= tlabBox.bottom, 'notice pushed cleanly below HUD');
  });

  it('modern side-sheet open shifts #tester-lab-hud, .party-hud, and .bday-hud right of the sheet', () => {
    const line = styleCss.split('\n').find((l) => l.includes('[data-ui="modern"] #game-root[data-sheet] :is('));
    assert.ok(line, 'centered HUD sheet-shift rule present in style.css');
    for (const sel of ['#tester-lab-hud', '.party-hud', '.bday-hud']) {
      assert.ok(line.includes(sel), `sheet-shift rule includes ${sel}`);
    }
  });
});

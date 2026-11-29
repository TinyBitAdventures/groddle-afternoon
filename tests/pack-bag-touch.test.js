/**
 * Bags on touch (chat 2026-11-29, an iPad: "I picked up someone's spice box and I can't drop it"). A bag's
 * menu (Rename, Drop) was reachable on touch only through its open tray's 28 px "..." button: a tap opens
 * the tray, right-click is a mouse's, a long press lifts the bag to drag. Glitch put the bag's menu one
 * click away on the slot's opener strip (glitch-client PackSlot.as 84, 185-189); here a click or tap on
 * the strip under the bag (Modern draws it as the fill bar) opens the same menu, in both skins, on a hit
 * area as tall as Glitch's 18 px strip. A bag dragged onto the street drops at your feet
 * (LocationInputHandler.as 686-690), and one holding something locked to you says so as it is dragged
 * and stays (takeable.js 104-135). A long press still lifts the bag to drag (tests/pack-bag-menu.test.js).
 * Browser QA: WebKit iPad Pro 11 and desktop Chrome, Modern and Classic (lane nov29r, scratch bag.mjs).
 * Run: node --test tests/pack-bag-touch.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const game = read('public/game.js');
const css = read('public/style.css');
const classic = read('public/css/classic.css');
const world = read('public/js/features/world-drop-feature.js');

/** The body of the first CSS rule whose selector is exactly `sel`. */
function rule(text, sel) {
  const at = text.indexOf(`${sel} {`);
  assert.ok(at >= 0, sel);
  return text.slice(at, text.indexOf('}', at));
}

function fnSource(name) {
  const at = game.indexOf(`\nfunction ${name}(`);
  assert.ok(at >= 0, name);
  return game.slice(at, game.indexOf('\n}\n', at) + 2);
}

describe('a bag on touch', () => {
  it('the opener strip takes a tap, on an 18 px band, and the bar looks as before', () => {
    const opener = rule(css, '.pack-bag-opener');
    assert.doesNotMatch(opener, /pointer-events:\s*none/);
    assert.match(opener, /height:\s*18px/);
    assert.match(opener, /bottom:\s*0/);
    // The bar is drawn inside the band, where and as it was (8 px in, 6 px up, 4 px tall, the fill).
    const bar = rule(css, '.pack-bag-opener::before');
    for (const w of [/left:\s*8px; right:\s*8px; bottom:\s*6px;/, /height:\s*4px/, /var\(--pack-fill, 0\)/]) assert.match(bar, w);
    assert.match(css, /\.pack-bag-opener\.is-full::before \{ background: var\(--accent\); \}/);
    // Classic's strip is the 18 px band itself (PackSlot.as 119-170): no Modern bar on it, and it takes a tap too.
    assert.match(classic, /:root\[data-ui="classic"\] #game-root \.pack-bag-opener::before \{ content: none; \}/);
    assert.doesNotMatch(rule(classic, ':root[data-ui="classic"] #game-root .pack-bag-opener'), /pointer-events:\s*none/);
  });

  it('a click or tap on the strip opens the bag\'s menu, and again closes it; on the bag it still opens the tray', () => {
    const row = fnSource('renderPackRow');
    assert.match(row, /if \(s\.bag && event\.target\?\.closest\?\.\('\[data-pack-opener\]'\)\) \{[\s\S]*?if \(isPackPopoverOpen\(\) && packSelectedBag === s\.bag\.key\) closePackPopover\(\);\s*else openPackBagOptions\(s, slot, \{ keys: event\.detail === 0 \}\);[\s\S]*?return;/);
    // The strip's branch comes before the running verb is cancelled (opening a menu never cancels it, R9).
    assert.ok(row.indexOf("closest?.('[data-pack-opener]')) {") < row.indexOf('if (currentAction) cancelCurrentAction'));
    assert.match(row, /if \(s\.bag && !event\.target\?\.closest\?\.\('\[data-pack-opener\]'\)\) \{[\s\S]*?features\.query\('packToggleBag', s\.bag\.key, engine\)/);
  });

  it('a bag dragged onto the street drops at your feet, and one holding something locked to you is refused as it hovers', () => {
    // The street target takes any pack stack, a bag too, and asks Drop's conditions with the stack (its bag key).
    assert.match(world, /feet = st\.from === 'pack' && st\.cls && typeof engine\.dropDraggedAtFeet === 'function'/);
    assert.match(world, /engine\.packDropBlocked\?\.\(feet\.cls, feet\)/);
    assert.match(fnSource('packBagDropBlockReason'), /packDropBlockReason\(s\.cls, \{ inBag: true \}\)/);
    assert.match(game, /packDropBlocked\(classTsid, stack = null\) \{\s*return packDropBlockReason\(classTsid\) \|\| \(stack\?\.bag \? packBagDropBlockReason\(classTsid, stack\.bag\) : ''\);/);
    // Drop from the menu keeps the same rule, in the same words.
    assert.match(fnSource('dropPackBag'), /const locked = packBagDropBlockReason\(classTsid, bagKey\);/);
    assert.match(game, /PACK_BAG_LOCKED = "This contains items locked to you and can't be dropped\."/);
    assert.match(game, /if \(stack\.bag\) \{\s*dropPackBag\(cls, stack\.bag\);/);
  });
});

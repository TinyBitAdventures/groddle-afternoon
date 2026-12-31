/**
 * Phase 2 (lane PACK): the modern pack is the HUD mock's one-row pack (js/ui/pack-row.js, game.js
 * renderPackBar). One centred floating row: the bags with fill bars, a divider, the stacks (items, then
 * tools), one ghost slot "+N" for the free slots (since #786 the 16 slots in slot order, each empty one
 * where it is), a pager only when it overflows, the slot count and
 * search (the client's Inventory Search: Shift+F and backquote, TSMainView.as 654-655). The open bag is
 * a tray over the row by its bag, with the same click, Shift-click and drags as the row.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveTokens } from './css-tokens.js';
import {
  PACK_HELP,
  PACK_SEARCH_LABEL,
  packBandRange,
  packCountText,
  packRowClearance,
  packTipPlacement,
  packSearchEntries,
  packSearchMatch,
  packSlotTip,
  trayColumns,
  trayRoomWidth,
} from '../public/js/ui/pack-row.js?v=7ce7477c';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

describe('pack row: the pure parts', () => {
  it('a tray is 4 to 8 columns wide', () => {
    assert.deepEqual([0, 1, 4, 6, 8, 9, 16].map(trayColumns), [4, 4, 4, 6, 8, 8, 8]);
    // #635: no more columns than fit the room (360 px phone: the tray's 344 px takes 7 of 44 px with 2 px gaps).
    assert.equal(trayColumns(16, { roomW: 344 }), 7);
    assert.equal(trayColumns(16, { roomW: 900 }), 8);
    assert.equal(trayColumns(6, { roomW: 200 }), 4);
    assert.equal(trayColumns(16, { roomW: 20 }), 1);
  });

  it('a tray\'s columns fit the free width: the drawer\'s --inset-r and a sheet\'s --inset-l are not room (#804)', () => {
    const band = { getBoundingClientRect: () => ({ width: 1024 }) };
    const was = globalThis.getComputedStyle;
    const insets = { '--inset-l': '0px', '--inset-r': '0px' };
    globalThis.getComputedStyle = () => ({ getPropertyValue: (n) => insets[n] || '' });
    try {
      // Nothing open: the band less 8 px each side, as before.
      assert.equal(trayRoomWidth(band), 1008);
      insets['--inset-r'] = '316px';
      assert.equal(trayRoomWidth(band), 700);
      insets['--inset-l'] = '376px';
      insets['--inset-r'] = '0px';
      assert.equal(trayRoomWidth(band), 640);
      // A 700 px window with the Social drawer open: 376 px free takes 7 columns, not the 8 that slid under it.
      const narrow = { getBoundingClientRect: () => ({ width: 700 }) };
      insets['--inset-l'] = '0px';
      insets['--inset-r'] = '316px';
      assert.equal(trayColumns(16, { roomW: trayRoomWidth(narrow), slot: 44, gap: 2 }), 7);
    } finally { globalThis.getComputedStyle = was; }
    // The 4 to 8 cap stays (one row of 16 is Austin's call): a wide band still gives 8.
    assert.equal(trayColumns(16, { roomW: 1356, slot: 44, gap: 2 }), 8);
    assert.match(read('public/js/ui/pack-row.js'), /roomW: trayRoomWidth\(band\)/);
  });

  it('search matches a part of the name, any case, and nothing for an empty query', () => {
    assert.equal(packSearchMatch('Bubble Tuning Gun', 'tun'), true);
    assert.equal(packSearchMatch('Bubble Tuning Gun', '  BUBBLE  tun '), true);
    assert.equal(packSearchMatch('Cherry', ''), false);
    assert.equal(packSearchMatch('Cherry', '   '), false);
    const found = packSearchEntries([{ label: 'Cherry' }, { label: 'Plain Bubble', inBag: { label: 'Bigger Bag' } }, { label: 'Pick' }], 'b');
    assert.deepEqual(found.map((e) => e.label), ['Plain Bubble']);
    assert.deepEqual(packSearchEntries([{ label: 'x', cls: 'apple' }], 'apple', (e) => e.cls).length, 1);
  });

  it('what floats over the row stays clear of the drawer\'s --inset-r and a sheet\'s --inset-l, moved row or not', () => {
    const band = { getBoundingClientRect: () => ({ width: 1024 }) };
    const was = globalThis.getComputedStyle;
    const insets = { '--inset-l': '0px', '--inset-r': '316px' };
    // The row's own padding (--pack-clear-*) is 8px: the floating things still keep to the insets.
    globalThis.getComputedStyle = () => ({ paddingLeft: '8px', paddingRight: '8px', getPropertyValue: (n) => insets[n] || '' });
    try {
      assert.deepEqual(packBandRange(band, 300), { min: 8, max: 408 });
      assert.deepEqual(packBandRange(band, 900), { min: 8, max: 8 });
      insets['--inset-l'] = '376px';
      insets['--inset-r'] = '0px';
      assert.deepEqual(packBandRange(band, 300), { min: 376, max: 716 });
    } finally { globalThis.getComputedStyle = was; }
    const view = read('public/js/ui/pack-row.js');
    assert.match(view, /left = Math\.max\(range\.min, Math\.min\(left, range\.max\)\);/);
    assert.match(read('public/game.js'), /const range = packBandRange\(bar, popWidth\);\s+let left = clamp\(anchorCenter - popWidth \/ 2, range\.min, range\.max\);/);
  });

  it('the row stays centred unless a sheet or the drawer reaches below its top', () => {
    // Make ends at y 490 over a row at 1170: nothing moves.
    assert.deepEqual(packRowClearance({ rowTop: 1170, left: { inset: 376, bottom: 490 }, right: { inset: 60, bottom: 160 } }), { left: 0, right: 0 });
    // A short window: the sheet's bottom reaches past the row's top, so the row clears it.
    assert.deepEqual(packRowClearance({ rowTop: 540, left: { inset: 376, bottom: 552 }, right: null }), { left: 376, right: 0 });
    // A drawer down to the floor clears on the right; one that ends at the row's top does not.
    assert.deepEqual(packRowClearance({ rowTop: 728, left: null, right: { inset: 316, bottom: 792 } }), { left: 0, right: 316 });
    assert.deepEqual(packRowClearance({ rowTop: 728, right: { inset: 316, bottom: 728 } }), { left: 0, right: 0 });
    // Nothing open, or an inset of 0 (Classic pins --inset-l): nothing moves.
    assert.deepEqual(packRowClearance({ rowTop: 728, left: { inset: 0, bottom: 900 } }), { left: 0, right: 0 });
    const game = read('public/game.js');
    assert.match(game, /mountPackClearance\(\{\s+root: document\.getElementById\('game-root'\),\s+band: document\.getElementById\('pack-bar'\),\s+row: document\.getElementById\('pack-row'\),/);
  });

  it('with a tray open, the open bag shows no tip and tips near the tray go above it', () => {
    const tray = { left: 100, right: 484, top: -112 };
    assert.deepEqual(packTipPlacement({ anchor: { left: 120, width: 40, top: 6 }, tipWidth: 200, min: 8, max: 900, tray, openBag: true }), { hide: true });
    // A tray stack: above the tray, not over its head.
    assert.deepEqual(packTipPlacement({ anchor: { left: 140, width: 44, top: -70 }, tipWidth: 160, min: 8, max: 900, tray, inTray: true }), { left: 82, floor: -112 });
    // A row stack under the tray: above the tray too.
    assert.equal(packTipPlacement({ anchor: { left: 300, width: 44, top: 6 }, tipWidth: 160, min: 8, max: 900, tray }).floor, -112);
    // A row stack clear of the tray: over its own slot.
    assert.equal(packTipPlacement({ anchor: { left: 700, width: 44, top: 6 }, tipWidth: 160, min: 8, max: 900, tray }).floor, 6);
    // No tray: over its own slot.
    assert.deepEqual(packTipPlacement({ anchor: { left: 300, width: 44, top: 6 }, tipWidth: 160, min: 8, max: 900 }), { left: 242, floor: 6 });
  });

  it('the count says the pack slots and what the bags still hold', () => {
    assert.deepEqual(packCountText({ used: 10, capacity: 16, bags: 4, bagFree: 16 }), { text: '10/16', label: '10 of 16 pack slots used, your bags hold 16 more' });
    assert.deepEqual(packCountText({ used: 3, capacity: 16 }), { text: '3/16', label: '3 of 16 pack slots used' });
  });

  it('the tooltip carries the old hint: click for actions, Shift-click to quick use', () => {
    assert.deepEqual(packSlotTip({ label: 'Cherry', count: 20, quickVerb: 'Eat' }), { title: 'Cherry x20', sub: 'Click for actions · Shift-click to eat' });
    assert.deepEqual(packSlotTip({ label: 'Pick', count: 1, tool: true, quickVerb: 'Eat' }), { title: 'Pick', sub: 'Click for actions' });
    assert.deepEqual(packSlotTip({ label: 'Potato', count: 7, quickVerb: 'Eat', inBag: 'Bigger Bag' }), { title: 'Potato x7', sub: 'In Bigger Bag · Click for actions · Shift-click to eat' });
    assert.deepEqual(packSlotTip({ bag: { label: 'Bigger Bag', used: 8, capacity: 16, open: false } }), { title: 'Bigger Bag', sub: '8 of 16 slots · Click to open' });
    for (const s of [PACK_HELP, PACK_SEARCH_LABEL]) assert.doesNotMatch(s, /—/);
  });
});

describe('pack row: the page', () => {
  const html = read('public/play/index.html');
  const online = read('public/play/online/index.html');
  const bar = html.slice(html.indexOf('<div class="pack-bar" id="pack-bar">'), html.indexOf('<!-- Full-screen street load'));

  it('one row in the mock\'s order: bags, divider, stacks, pager, count, search', () => {
    const order = ['id="pack-row"', 'id="pack-bags"', 'class="pack-vsep"', 'id="pack-items"', 'id="pack-pager"', 'id="pack-count"', 'id="pack-search"', 'id="pack-search-btn"'];
    let at = -1;
    for (const id of order) {
      const next = bar.indexOf(id);
      assert.ok(next > at, `${id} after the one before`);
      at = next;
    }
    assert.doesNotMatch(bar, /pack-tools|pack-rows|pack-row-shell/, 'no second row');
    assert.match(bar, /<input id="pack-search-input" type="text" placeholder="Search pack and bags" aria-label="Search pack and bags"/);
    assert.match(bar, /aria-keyshortcuts="Shift\+F `"/);
    // The old hint stays for screen readers and the save pill's place (online-boot mountSavePill).
    assert.match(bar, /<p class="pack-hint visually-hidden" id="pack-hint">Click for actions<br\/>Shift-click to quick use<\/p>/);
    assert.match(bar, /id="pack-popover"/);
    assert.match(bar, /id="pack-tip" role="tooltip" hidden/);
    // The online page is the same pack.
    assert.ok(online.includes(bar.slice(0, 400)));
  });

  it('the row floats over the world: the band lets clicks through, the row and tray take them', () => {
    const css = resolveTokens(read('public/style.css'));
    const block = css.slice(css.indexOf('/* —— PACK —— */'), css.indexOf('.pack-popover {'));
    assert.match(block, /\n\.pack-bar \{[^}]*justify-content: center;[^}]*pointer-events: none;/);
    assert.match(block, /\n\.pack-row \{[^}]*height: 56px;[^}]*max-width: 100%;[^}]*pointer-events: auto;/);
    assert.match(block, /\n\.pack-bag-row \{[^}]*position: absolute;[^}]*bottom: calc\(100% \+ 8px\);[^}]*pointer-events: auto;/);
    assert.match(block, /\.pack-slots \.pack-slot\.is-single \.count \{ display: none; \}/);
    assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{[^@]*\.pack-bag-row \{ animation: none; \}/);
    // The row stays centred; a sheet or the drawer that reaches past its top narrows the band (mountPackClearance).
    assert.match(block, /padding: 0 max\(var\(--pack-inset\), var\(--pack-clear-r, 0px\)\) var\(--pack-inset\) max\(var\(--pack-inset\), var\(--pack-clear-l, 0px\)\);/);
    // A short ease when it does step aside, none under reduced motion.
    assert.match(block, /\n\.pack-bar \{[^}]*transition: padding [^;]+;/);
    assert.match(block, /@media \(prefers-reduced-motion: reduce\) \{ \.pack-bar \{ transition: none; \} \}/);
  });
});

describe('pack row: game.js wiring', () => {
  const game = read('public/game.js');
  const bar = game.slice(game.indexOf('function renderPackBar() {'), game.indexOf('/** G255: the quest log markup'));

  it('updateHud draws the pack through renderPackBar: the 16 slots in slot order, each empty one where it is (#786)', () => {
    assert.match(game, /\n  renderPackBar\(\);\n(?:  \/\/[^\n]*\n)*  if \(packSelected && !focusedCountField\(document\.getElementById\('pack-popover'\)\)\) renderPackPopover\(packSelected\);/);
    assert.match(bar, /if \(i < capacity\) slotRow\.push\(\{ empty: true, container: 'pack', index: i \}\);/);
    assert.match(bar, /renderPackRow\(itemsBox, slotRow, \{/);
    assert.doesNotMatch(bar, /ghost: true/, 'no "+N" ghost for the pack row');
    // Searching, the bags stand apart beside the matches.
    assert.match(bar, /renderPackRow\(bagsBox, query \? bagRow : \[\], \{ emptyCount: 0, container: 'pack' \}\);/);
    // An empty slot is a drop target for its own slot.
    assert.match(game, /empty\.dataset\.packIndex = String\(s\.index\);/);
  });

  it('search finds stacks inside every bag, marked with the bag', () => {
    assert.match(bar, /for \(const box of Object\.values\(packLayout\.bags\)\) \{[\s\S]*?inBag: \{ cls: box\.cls, label: box\.label \}/);
    assert.match(bar, /if \(!hits\.length\) packRow\.markNoMatches\(itemsBox, query\);/);
    assert.match(read('public/js/ui/pack-row.js'), /none\.textContent = `Nothing called "\$\{q\}"`;/);
    assert.match(game, /onQuery: \(\) => renderPackBar\(\),/);
  });

  it('Shift+F and backquote open the search without typing themselves, not while the pack is hidden', () => {
    const fn = game.slice(game.indexOf('function clientShortcutKey(e) {'), game.indexOf("if (action === 'player-menu')"));
    assert.match(fn, /action === 'pack-search'[\s\S]*nx-hide-pack[\s\S]*e\.preventDefault\(\);[\s\S]*packRow\.openSearch\(\);/);
    const view = read('public/js/ui/pack-row.js');
    assert.match(view, /if \(e\.key === 'Escape'\) \{\s+e\.preventDefault\(\);\s+e\.stopPropagation\(\);\s+closeSearch\(\);/);
  });

  it('the tray closes with Escape or its close, never on a click elsewhere (#287); a stack\'s card sits over the tray', () => {
    assert.match(game, /if \((?:focusInPack && )?closePackTray\(\{ focusBag: Boolean\(document\.activeElement\?\.closest\?\.\('#pack-bar'\)\) \}\)\) return;/);
    // #287: the client kept a bag open until it was clicked again (PackDisplayManager.as toggleContainer).
    assert.doesNotMatch(game, /features\.query\('packOpenBag'\) && !e\.target\?\.closest\?\.\([^)]*\)\) closePackTray\(\);/);
    const down = game.slice(game.indexOf("document.addEventListener('pointerdown', (e) => {\n    // #287"), game.indexOf('closePackPopover();\n  });', game.indexOf('// #287: a click outside the pack')));
    assert.ok(down.length > 0 && !/closePackTray/.test(down), 'the page pointerdown leaves the tray open');
    assert.match(game, /const tray = anchor\.closest\?\.\('#pack-bag'\);\s+const trayRect = tray\?\.getBoundingClientRect\(\);\s+const hang = \(trayRect \|\| barRect\)\.top - 9;/);
    // The bag's Options (the client's opener strip) are in the tray's head.
    assert.match(game, /optionsLabel: PACK_COPY\.options,/);
    assert.match(read('public/js/ui/pack-row.js'), /button\('pack-bag-options', 'options', `\$\{bag\.optionsLabel\} for \$\{bag\.label\}`/);
  });
});

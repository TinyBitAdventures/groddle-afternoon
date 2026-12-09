/**
 * The Classic Menu's parts (Austin 2026-12-09): js/ui/topbar.js installMenu builds the groups (.menu-group, its
 * .menu-group-label) and the currants line (.menu-currants), and installZoom, installNightTint, installStreetMap,
 * installZoomKeys, installBagPacking (and touch-controls.js's float stick) add the Settings controls. style.css
 * styled them only under [data-ui="modern"], so in Classic "Me" and "Currants200" ran together, the Zoom ends read
 * "OriginalWideOriginal" and the switches drew as raw checkboxes. classic.css styles each of them now, as the 2012
 * client's dropdowns (glitch-client TSDropdown.as, Checkbox.as), on the Classic tokens.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveTokens } from './css-tokens.js';

const root = join(import.meta.dirname, '..');
const css = resolveTokens(readFileSync(join(root, 'public/css/classic.css'), 'utf8'));
const M = ':root[data-ui="classic"] .top-bar #more-list';

/** Every declaration of the rules whose selector list holds `sel` exactly, last one winning. */
function decls(sel) {
  const out = {};
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sels = m[1].replace(/\/\*[\s\S]*?\*\//g, '').split(',').map((s) => s.trim().replace(/\s+/g, ' '));
    if (!sels.includes(sel)) continue;
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':');
      if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
  }
  return out;
}

describe('the Classic Menu: groups, currants and Settings', () => {
  it('a group is a column, and a line of the dropdown colour parts it from the group above (TSDropdown.as 38, 180-189)', () => {
    assert.equal(decls(`${M} .menu-group`).display, 'flex');
    assert.equal(decls(`${M} .menu-group`)['flex-direction'], 'column');
    assert.match(decls(`${M} .menu-group:not([hidden]) ~ .menu-group:not([hidden])`)['border-top'] || '', /^1px solid #cfdbdf$/);
  });

  it('a group label is a small heading in the Classic title face, apart from the rows', () => {
    const d = decls(`${M} .menu-group-label`);
    assert.match(d.font || '', /^800 0\.75rem\/[\d.]+ Nunito/);
    assert.equal(d.color, '#676767');
    assert.ok(d.padding, 'the label lines up with the rows');
  });

  it('Currants is one row: the Classic icon, the label, the number at the right', () => {
    const d = decls(`${M} .menu-currants`);
    assert.equal(d.display, 'flex');
    assert.equal(d['align-items'], 'center');
    assert.ok(d.gap, 'a gap between the icon, the label and the number');
    const img = decls(`${M} .menu-currants img`);
    assert.match(img.content || '', /assets\/classic\/currants_icon\.webp/);
    assert.match(img.width || '', /var\(--cu\)/);
    assert.equal(img.height, img.width);
    assert.equal(decls(`${M} .menu-currants strong`)['margin-left'], 'auto');
  });

  it('Zoom: its name and value on one line, the slider under them, Wide and Original at its two ends, the keys note under that', () => {
    assert.equal(decls(`${M} .menu-zoom`).display, 'grid');
    assert.equal(decls(`${M} .menu-zoom input`)['grid-column'], '1 / -1');
    assert.equal(decls(`${M} .menu-zoom input`)['accent-color'], '#205c76');
    const ends = decls(`${M} .menu-zoom .hud-zoom-ends`);
    assert.equal(ends.display, 'flex');
    assert.equal(ends['justify-content'], 'space-between');
    const keys = decls(`${M} .menu-zoom .hud-zoom-keys`);
    assert.equal(keys.margin, '0');
    assert.equal(keys.color, '#4b5357');
    assert.match(keys.font || '', /^400 0\.75rem\//);
  });

  it('the switches (Zoom keys, Night tint, Street map, Float stick, Bag packing) are rows with the client\'s checkbox and a readable note', () => {
    for (const c of ['menu-zoom-keys', 'menu-night-tint', 'menu-street-map', 'menu-float-stick', 'menu-bag-packing-choice']) {
      const row = decls(`${M} .${c}`);
      assert.ok(row.padding, `${c} has the rows' padding`);
      assert.equal(row.color, '#3d4447', `${c} words in the title colour`);
      const note = decls(`${M} .${c} small`);
      assert.equal(note.color, '#4b5357', `${c} note in the text colour`);
      assert.match(note.font || '', /^400 0\.75rem\//, `${c} note at the Classic body size`);
    }
    const box = decls(`${M} .hud-toggle input[type="checkbox"]`);
    assert.equal(box.appearance, 'none');
    assert.match(box.background || '', /assets\/classic\/cb_unchecked\.webp/);
    assert.match(decls(`${M} .hud-toggle input[type="checkbox"]:checked`)['background-image'] || '', /assets\/classic\/cb_checked\.webp/);
    assert.equal(decls(`${M} .hud-toggle input[type="radio"]`)['accent-color'], '#205c76');
    assert.match(decls(`${M} input:focus-visible`)['box-shadow'] || '', /#53e5ff/);
    const legend = decls(`${M} .menu-bag-packing legend`);
    assert.match(legend.font || '', /^700 /);
    assert.equal(decls(`${M} .menu-bag-packing`).border, '0');
  });

  it('every rule of the block is Classic only (Modern never sees one)', () => {
    const raw = readFileSync(join(root, 'public/css/classic.css'), 'utf8');
    const block = raw.slice(raw.indexOf('/* === classicmenu (lane) === */'), raw.indexOf('/* === end classicmenu === */'));
    assert.ok(block.length > 200, 'the block is there');
    for (const m of block.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*\}/g)) {
      for (const s of m[1].split(/,(?![^()]*\))/)) assert.match(s.trim(), /^:root\[data-ui="classic"\] /, s.trim());
    }
  });
});

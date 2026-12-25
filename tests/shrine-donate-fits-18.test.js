/**
 * Report #18 (a6aa51573): at 1440x810 the shrine's Donate panel needed a scroll to reach its Donate
 * buttons and the official value line ("More valuable offerings earn more favor."). The card is now a
 * column whose item grid gives up rows first (it scrolls on its own, one row at least), and the card may
 * use the space between the top bar and the pack instead of 78% of the window, so at 1440x700 the Donate
 * buttons and the value line show without scrolling (checked in Chrome at 1440x700 and 1440x740).
 * Reads the rules and the markup; fails if the fix's rules are taken out.
 * Run: node --test tests/shrine-donate-fits-18.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PUBLIC = join(import.meta.dirname, '..', 'public');
const css = readFileSync(join(PUBLIC, 'style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of every top-level rule (not inside @media) whose selector is exactly `selector`. */
function decls(selector) {
  const out = [];
  let depth = 0;
  let text = '';
  let sel = '';
  for (const ch of css) {
    if (ch === '{') {
      if (depth === 0) sel = text.replace(/\s+/g, ' ').trim();
      depth += 1;
      text = '';
    } else if (ch === '}') {
      if (depth === 1 && sel === selector) {
        for (const d of text.split(';')) {
          const i = d.indexOf(':');
          if (i > 0) out.push([d.slice(0, i).trim(), d.slice(i + 1).trim()]);
        }
      }
      depth -= 1;
      text = '';
    } else {
      text += ch;
    }
  }
  return out;
}
/** The value that wins for `prop` among the top-level rules for `selector` (the last one). */
const value = (selector, prop) => decls(selector).filter(([p]) => p === prop).at(-1)?.[1];

describe('#18 the shrine\'s Donate panel fits the window', () => {
  it('the card is a column in which only the item grid gives up height', () => {
    assert.equal(value('.shrine-card', 'display'), 'flex');
    assert.equal(value('.shrine-card', 'flex-direction'), 'column');
    assert.equal(value('.shrine-card > *', 'flex'), 'none', 'the rest keep their height');
    assert.equal(value('.shrine-card > .shrine-grid', 'flex'), '0 1 auto', 'the grid shrinks');
    assert.equal(value('.shrine-card > .shrine-grid', 'min-height'), '108px', 'one row of tiles at least');
    assert.equal(value('.shrine-tile', 'min-height'), '91px', 'a tile fits the one row');
    assert.equal(value('.shrine-grid', 'overflow'), 'auto', 'the grid scrolls on its own');
  });

  it('the card may use the space between the top bar and the pack, not 78% of the window', () => {
    assert.equal(value('.shrine-card', 'max-height'), 'min(640px, calc(100% - 12px))');
  });

  it('Learn Faster? sits beside its button on one band', () => {
    assert.equal(value('.shrine-learn', 'display'), 'grid');
    assert.equal(value('.shrine-learn', 'grid-template-columns'), 'minmax(0, 1fr) auto');
    assert.equal(value('.shrine-learn > [data-shrine-learn-spend]', 'grid-column'), '2');
  });

  it('the Donate buttons and the value line come after the grid, outside what shrinks (both pages)', () => {
    for (const page of ['play/index.html', 'play/online/index.html']) {
      const html = readFileSync(join(PUBLIC, page), 'utf8');
      const card = html.slice(html.indexOf('class="glitch-modal-card shrine-card"'));
      const at = (id) => card.indexOf(`id="${id}"`);
      assert.ok(at('shrine-list') > 0 && at('shrine-list') < at('shrine-detail') && at('shrine-detail') < at('shrine-tip'), page);
      assert.match(card, /<p id="shrine-tip" class="shrine-tip">More valuable offerings earn more favor\.<\/p>/, page);
      // Card children only: the grid, the detail and the tip are the card's own children.
      assert.match(card, /<div id="shrine-list" class="shrine-grid" role="list"><\/div>\s*<div id="shrine-detail" class="shrine-detail" hidden><\/div>\s*<p id="shrine-tip"/, page);
    }
  });

  it('#1852: on a phone the whole window is the one list to scroll, its title and Donate in sight', () => {
    const phone = ':root.touch-phone .shrine-card';
    assert.equal(value(`${phone} > .shrine-grid`, 'max-height'), 'none');
    assert.equal(value(`${phone} > .shrine-grid`, 'overflow'), 'visible', 'no box scrolling inside the window');
    assert.equal(value(`${phone} > .shrine-grid`, 'flex'), 'none');
    assert.equal(value(`${phone} > .glitch-modal-head`, 'position'), 'sticky');
    assert.equal(value(':root.touch-phone .shrine-detail', 'position'), 'sticky');
    assert.equal(value(':root.touch-phone .shrine-detail', 'bottom'), '0');
    // A short or sideways phone opens at the offerings.
    const game = readFileSync(join(PUBLIC, 'game.js'), 'utf8');
    assert.match(game, /panel\.hidden = false;\n  renderShrinePanel\(\);\n  showShrineList\(panel\);/);
  });
});

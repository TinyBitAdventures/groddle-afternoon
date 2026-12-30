/** The cards on /creations/ that lead to the makers (Austin 2026-12-30; site src/MapsPages.php makerCards). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

describe('Make clothes and Make a map as picture cards', { skip: skipWithoutSite }, () => {
  const php = skipWithoutSite ? '' : readFileSync(sitePath('src/MapsPages.php'), 'utf8');
  const block = php.slice(php.indexOf('const MAKER_CARDS'), php.indexOf('];\n', php.indexOf('const MAKER_CARDS')) + 2);

  it('leads to both makers, each with a picture that is there and light', () => {
    assert.match(block, /'\/clothing-maker\/', 'Make clothes'/);
    assert.match(block, /self::PATH, 'Make a map'/);
    const pictures = block.match(/[a-z-]+\.webp/g);
    assert.equal(pictures.length, 2);
    for (const p of pictures) {
      const file = sitePath(`maps/${p}`);
      assert.ok(existsSync(file), p);
      assert.ok(statSync(file).size < 60_000, `${p} is light`);
    }
  });

  it('says it plainly', () => assert.doesNotMatch(block, /[—–]|Glitch/));

  it('keeps the two links on a card apart: one card, one main link, the small one over it', () => {
    const css = readFileSync(sitePath('maps/maps.css'), 'utf8');
    assert.match(css, /\.maps-maker-name a::before \{[^}]*inset: 0/);
    assert.match(css, /\.maps-maker-more a \{[^}]*z-index: 1/);
  });
});

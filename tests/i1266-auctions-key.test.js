/**
 * I1266 (Austin 2026-12-30): the letter O opens Auctions, and closes it.
 * Run: node --test tests/i1266-auctions-key.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hotkeySections } from '../public/js/client-hotkeys.js?v=3392a3bc';
import { windowForKey } from '../public/js/window-gate.js?v=15666123';
import { auctionsFeature } from '../public/js/features/auctions-feature.js?v=be5e99b5';

const read = (p) => readFileSync(join(import.meta.dirname, '..', p), 'utf8');

describe('I1266: O opens and closes Auctions', () => {
  it('stands in the list of keys only where auctions are', () => {
    const rows = (o) => JSON.stringify(hotkeySections(o));
    assert.match(rows({ auctions: true }), /\["Auctions",\[\["O"\]\]\]/);
    assert.doesNotMatch(rows({}), /Auctions/);
  });

  it('is no other key in the list', () => {
    const keys = hotkeySections({ keyring: true, hub: true, reports: true, auctions: true })
      .flatMap((s) => s.rows || s.keys || []).filter((r) => JSON.stringify(r).includes('"O"'));
    assert.equal(keys.length, 1);
  });

  it('is the Auctions window for a held-back window, plain O only', () => {
    assert.equal(windowForKey({ key: 'o' }), 'auctions');
    assert.notEqual(windowForKey({ key: 'o', ctrlKey: true }), 'auctions');
  });

  it('does nothing in solo', () => {
    assert.equal(auctionsFeature.auctionsKey({ mode: 'solo' }), null);
  });

  it('the Menu row and the Guide say O, and the window leaves its fields alone', () => {
    assert.match(read('public/js/ui/topbar.js'), /'auctions-btn': \{ group: 'social', rank: 2, key: 'O' \}/);
    assert.match(read('tools/guide/topics/controls.mjs'), /Auctions/);
    assert.match(read('public/js/features/auctions-feature.js'), /isPlainKey\(e, 'o'\) \|\| sw\.menuOpen \|\| e\.target\?\.closest\?\.\('input, textarea, select/);
  });
});

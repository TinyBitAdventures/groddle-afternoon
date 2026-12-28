/**
 * Encyclopedia review (2026-12-10, content #7 / data issue 2): the house floors guide said "No vendor
 * sells one" of the Door, but the Furniture Store (the button at the bottom of Decorate) sells it.
 * The guide's check only looked at store pages, and the Furniture Store has none.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FURNITURE_STORE } from '../public/js/homes-catalog.js?v=b0793a8f';

const pub = join(import.meta.dirname, '..', 'public');
const read = (rel) => readFileSync(join(pub, rel), 'utf8');
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('encyclopedia: the house floors guide and the Door', () => {
  const price = FURNITURE_STORE.offers.find((o) => o.classTsid === 'furniture_door')?.cost;

  it('the Furniture Store sells a Door, and Decorate has its button', () => {
    assert.ok(price > 0);
    assert.match(read('js/features/homes-feature.js'), /footActions:\s*\[\s*\{ label: 'Furniture Store'/);
  });

  it('the guide says where to buy one and for how much, never that no vendor sells it', () => {
    const page = text(read('encyclopedia/how/house-floors/index.html'));
    assert.ok(!/No vendor sells/i.test(page));
    assert.ok(page.includes(`Buy one for ${price.toLocaleString('en-US')} currants at the Furniture Store`), 'no Furniture Store line');
    assert.ok(!/No vendor sells/i.test(read('encyclopedia/facts/how.json')));
  });
});

/**
 * #1082: the Encyclopedia said the Hyperspacetime Portal Door was never finished and can't be got,
 * while every Door Drink pours one (js/door-drink.js PORTAL_CLASS; GSJS potion_chris.js onPour 531-536
 * -> groups/portal.js create_portal 8-16). Its page now says how a door appears.
 * Run: node --test tests/portal-encyclopedia-1082.test.js
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PORTAL_CLASS } from '../public/js/door-drink.js?v=3e487ea2';

const ROOT = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

it('the door a Door Drink pours is not listed as unfinished in Glitch', () => {
  const row = JSON.parse(read('tools/catalog/why-not.json')).items[PORTAL_CLASS];
  assert.notEqual(row?.reason, 'unfinished', `why-not.json ${PORTAL_CLASS}: ${row?.evidence}`);
});

it('the inventory override says it is in the remake', () => {
  const row = JSON.parse(read('tools/inventory/overrides.json'))[`item:${PORTAL_CLASS}`];
  assert.equal(row?.status, 'source');
});

it('the built page says how a door appears, not that there is no way to get it', () => {
  const html = read(`public/encyclopedia/items/${PORTAL_CLASS}/index.html`);
  assert.doesNotMatch(html, /never finished this one|no way to get it here/);
  assert.match(html, /pours a Door Drink/);
  assert.match(html, /All doors share one chain/);
});

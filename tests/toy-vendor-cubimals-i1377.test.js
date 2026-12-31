/**
 * I1377 (Austin 2026-12-31): the Toy Vendor's two Cubimal boxes side by side, the Cubimal Case right after.
 * Run: node --test tests/toy-vendor-cubimals-i1377.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { STORE_CATALOG } from '../public/js/store-catalog.js?v=45414817';

it('Series 1, Series 2, then the Case, each once at its price', () => {
  const rows = STORE_CATALOG.find((s) => s.key === 'toys').offers;
  const at = rows.findIndex((o) => o.classTsid === 'cubimal_package');
  assert.deepEqual(rows.slice(at, at + 3).map((o) => [o.classTsid, o.cost]), [['cubimal_package', 5500], ['cubimal_package_2', 5500], ['bag_cubimal_case', 550]]);
  assert.equal(rows.filter((o) => o.classTsid === 'cubimal_package_2').length, 1);
  assert.equal(rows.length, 25);
  // The window shows four to a row, without the tongs (this remake sells none here): both boxes end the first.
  assert.deepEqual(rows.slice(at - 2, at).map((o) => o.classTsid), ['dice', 'dice_12sided']);
  assert.equal(rows[at + 3].classTsid, 'fortune_cookie');
});

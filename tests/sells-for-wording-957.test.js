// #957: the encyclopedia's sell line read "330 currants (375 at the Tool Vendor)", which a
// player took to mean the Tool Vendor stocks the item. The line now says vendors pay it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'node:test';

const root = new URL('../public/', import.meta.url);
const page = readFileSync(new URL('encyclopedia/items/bag_furniture_sdb/index.html', root), 'utf8');
const stock = readFileSync(new URL('js/store-catalog.js', root), 'utf8');

it('the Tool Vendor does not stock a Storage Display Box', () => {
  const tools = stock.slice(stock.indexOf('"storeId": 11'), stock.indexOf('"storeId": 12'));
  assert.ok(!/sdb/.test(tools));
});

it('the sell line says vendors pay it, naming the Tool Vendor as the one paying more', () => {
  const m = /<dt>([^<]*)<\/dt><dd>([^<]*currants[^<]*Tool Vendor[^<]*)<\/dd>/.exec(page);
  assert.ok(m, 'a vendor line naming the Tool Vendor');
  assert.equal(m[1], 'Vendors pay');
  assert.ok(!/\(\d[\d,]* at the Tool Vendor\)/.test(m[2]), `ambiguous: ${m[2]}`);
  assert.match(m[2], /^[\d,]+ currants \(the Tool Vendor pays [\d,]+\)$/);
});

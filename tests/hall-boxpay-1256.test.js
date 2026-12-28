/**
 * #1256 boxpay (Austin 2026-12-13): taking the last thing out of your hall shop box pays you the takings
 * waiting in it and frees the box, as Collect does (the site's HallSocial take; its ledger side is in
 * tests/hall-social-site.test.js). Here: the hall demo's stand-in site does the same, and the game adds
 * what the take paid to the purse and says so.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { hallDemoSite, setHallDemo } from '../public/js/hall-demo.js?v=ec5b72c6';

afterEach(() => setHallDemo(null));

describe('#1256 boxpay: emptying your box pays its takings and frees it', () => {
  it('the demo site: a take that leaves some pays nothing; the last one pays the 75 waiting and frees the box', async () => {
    setHallDemo('?halldemo=built');
    const site = hallDemoSite();
    const some = await site.take(1, 2, { op: 'hb-0000000000000001', n: 5 });
    assert.equal(some.currants, undefined);
    assert.equal(some.box.income, 75, 'still waiting');
    const last = await site.take(1, 2, { op: 'hb-0000000000000002', n: 99 });
    assert.deepEqual([last.n, last.currants], [7, 75]);
    assert.deepEqual([last.box.class, last.box.stock, last.box.stocker], ['', 0, null], 'free again');
    const { boxes } = await site.hall(1);
    assert.equal(boxes.find((b) => b.uid === 2).stocker, null);
  });

  it('the game puts what the take paid in the purse, with the Collect line', () => {
    const src = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    const take = src.slice(src.indexOf("if (verb === 'hall_take')"), src.indexOf("if (verb === 'hall_collect')"));
    assert.match(take, /const paid = Math\.max\(0, Math\.floor\(Number\(a\?\.currants\) \|\| 0\)\);/);
    assert.match(take, /applyReceipt\(engine, op, \{\}, \{ \[b\.cls\]: Number\(a\?\.n\) \|\| n \}, paid(?:, gotTags)?\);/);
    assert.match(take, /if \(paid\) say\(engine, HALL_TEXT\.collected\(paid\)\);/);
  });
});

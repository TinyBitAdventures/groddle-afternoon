/**
 * "soldout" (Austin 2026-12-13: pay): when a buyer takes the last thing from a hall shop box, its takings
 * go straight to the stocker (online or not) and the box frees itself, through Collect's ledger path (the
 * site's HallSocial buy and soldOut, run on a throwaway database in tests/hall-social-site.test.js: paid
 * once, also with a Collect between sales or after). Here: the hall demo's stand-in does the same, and
 * the buyer's answer is as before.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { hallDemoClient, hallDemoSite, setHallDemo } from '../public/js/hall-demo.js?v=9b2a68c0';

afterEach(() => setHallDemo(null));

const buy = (c, body) => new Promise((resolve) => {
  c.on('msg:hall_sdb_bought', resolve);
  c.send('hall_sdb_buy', body);
});

describe('soldout: the last one bought pays the stocker and frees the box', () => {
  it('the demo: buying all the planks answers as before and leaves the box free, its takings paid', async () => {
    setHallDemo('?halldemo=built');
    const c = hallDemoClient();
    const got = await buy(c, { op: 'hsdb-2', uid: 2, count: 12 });
    assert.deepEqual([got.status, got.class, got.n, got.total, got.stock], ['settled', 'plank', 12, 300, 0]);
    const box = (await hallDemoSite().hall(1)).boxes.find((b) => b.uid === 2);
    assert.deepEqual([box.class, box.stock, box.stocker], ['', 0, null]);
  });

  it('the demo: a sale that leaves some keeps the box and its takings waiting', async () => {
    setHallDemo('?halldemo=built');
    const c = hallDemoClient();
    await buy(c, { op: 'hsdb-3', uid: 2, count: 2 });
    const box = (await hallDemoSite().hall(1)).boxes.find((b) => b.uid === 2);
    assert.deepEqual([box.stock, box.income, box.mine], [10, 125, true]);
  });
});

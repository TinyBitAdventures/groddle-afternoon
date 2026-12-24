/**
 * I447 (ours): a hall shop box can give its things away. The game's side (js/hall-free-box.js and the box's verbs
 * and words in js/group-hall-social.js) and the site's (HallSocial::give and price: one move per op, a number a
 * day per player, the last one to one taker, an older game's purchase never a take), on a throwaway database.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/hall-free-box-i447.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import { HALL_TEXT, normalizeBox, shopBoxIdle, shopBoxLine, shopBoxVerbs } from '../public/js/group-hall-social.js?v=ff0849c6';
import { FREE_MAX, FREE_TEXT, freeOf, parseFreeLimit } from '../public/js/hall-free-box.js?v=4a1b0447';
import { runGuests, skip } from './fixtures/hall-guests/run.mjs';

const row = (more = {}) => ({ uid: 1, class: 'plank', stock: 12, price: 0, selling: false, stocker: { id: 2, name: 'Zz Bea' }, mine: false, free: 2, today: 2, ...more });
const ids = (b, o) => shopBoxVerbs(b, o).map((v) => v.id);

describe('I447: the game offers what a free box gives', () => {
  it('anyone but its stocker takes; nobody is offered a purchase', () => {
    assert.deepEqual(ids(row()), ['hall_free']);
    assert.deepEqual([shopBoxVerbs(row())[0].label, shopBoxVerbs(row())[0].enabled], ['Take', true]);
    assert.deepEqual(ids(row({ mine: true })), ['hall_price', 'hall_take']);
    assert.deepEqual(ids(row(), { member: true, lead: true }), ['hall_free', 'hall_release']);
  });

  it('a player who has had theirs today sees why, and so does one who is offline', () => {
    const [v] = shopBoxVerbs(row({ today: 0 }));
    assert.deepEqual([v.enabled, v.reason, v.showReason], [false, FREE_TEXT.doneTip, true]);
    assert.equal(shopBoxVerbs(row(), { online: false })[0].reason, HALL_TEXT.offline);
  });

  it('a price, or a site that says nothing of giving, leaves the box as it was', () => {
    assert.deepEqual(freeOf({ cls: 'plank', stock: 3, price: 4, free: 2, today: 2 }), {});
    assert.deepEqual(freeOf({ cls: '', stock: 0, price: 0, free: 2 }), {});
    assert.equal('free' in normalizeBox(row({ free: undefined })), false);
    assert.deepEqual(ids(row({ free: undefined, price: 4 })), ['hall_buy']);
    assert.match(shopBoxLine(row({ free: undefined })), /not priced yet/);
  });

  it('a free box is not called unpriced, and reads the same normalized twice', () => {
    assert.equal(shopBoxLine(row()), 'stocked by Zz Bea');
    assert.equal(shopBoxIdle(row()), HALL_TEXT.shopEmpty);
    assert.deepEqual(normalizeBox(normalizeBox(row())), normalizeBox(row()));
  });

  it('a day\'s number is 1 to the site\'s most', () => {
    assert.deepEqual(['1', ' 5 ', '0', '6', '', '1.5', '-1', '12'].map(parseFreeLimit), [1, 5, null, null, null, null, null, null]);
    assert.equal(FREE_MAX, 5);
  });
});

describe('I447: the site gives (throwaway database)', { skip }, () => {
  let r;
  before(() => { r = runGuests('free'); });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('only the box\'s stocker gives it away, 1 to 5 a day, never with a price', () => {
    assert.deepEqual(r.bad, [400, 400, 400, 400, 403, 403]);
    assert.equal(r.give.status, 200);
    assert.deepEqual([r.gives, r.seenByDi.free, r.seenByDi.today, r.seenByDi.price, r.seenByDi.selling], [5, 2, 2, 0, false]);
    assert.equal(r.unpriced.body.why, 'gone', 'an unpriced box gives nothing');
  });

  it('an older game\'s purchase at a price of 0 stays refused, and a take never names a price', () => {
    assert.deepEqual([r.oldGame.status, r.oldGame.body.why], [409, 'gone']);
    assert.equal(r.freeWithPrice.status, 400);
  });

  it('a take moves one, once: a retry answers the same, and the op is nobody else\'s and no purchase', () => {
    assert.deepEqual([r.take.body.n, r.take.body.today, r.take.body.stock, r.take.body.total], [1, 1, 11, 0]);
    assert.match(r.take.body.note, /^Zz Di took 1 Plank from the hall's shop, given away free\.$/);
    assert.deepEqual([r.again.body.again, r.again.body.stock, r.again.body.note], [true, 11, undefined]);
    assert.deepEqual([r.againAsBuy.body.status, r.othersOp.body.status], ['refused', 'refused']);
    assert.equal(r.trade.length, 1);
  });

  it('the day\'s number holds on every device, for each character, and starts again tomorrow', () => {
    assert.equal(r.more.body.n, 1, 'asked for 50, had one left');
    assert.equal(r.done.body.why, 'today');
    assert.deepEqual(r.di, [2, 100], 'two planks and no currants gone');
    assert.equal(r.seenAfter.today, 0);
    assert.equal(r.alt.body.n, 1);
    assert.equal(r.tomorrow.status, 'settled');
    assert.equal(r.restocked.body.n, 3, 'five a day now, two taken: a restock gives no second share');
  });

  it('a price, or 0 alone, ends the giving', () => {
    assert.deepEqual([r.pricedRow.price, r.pricedRow.free_limit], [4, 0]);
    assert.equal(r.takePriced.body.why, 'gone');
    assert.equal(r.sold.body.total, 4);
    assert.equal(r.afterStop[0].free_limit, 0);
    assert.equal('free' in r.afterStop[1], false);
  });

  it('eight takers of the last one: one has it, and the box\'s old takings reach its stocker once', () => {
    assert.deepEqual(r.last, [...Array(7).fill('refused:gone'), 'settled:1']);
    assert.deepEqual(r.lastGot, [1, 9]);
    assert.deepEqual([r.lastRow.stock, r.lastRow.free_limit, r.lastRow.stocked_by], [0, 0, 0]);
  });

  it('one request sent eight times takes once; eight requests take the day\'s number', () => {
    assert.equal(r.same.filter((x) => x === 'settled:2').length, 1);
    assert.equal(r.same.filter((x) => x === 'settled:2:again').length, 7);
    assert.deepEqual(r.sameGot, [2, 3]);
    assert.deepEqual(r.burst, [...Array(6).fill('refused:today'), 'settled:1', 'settled:1']);
    assert.deepEqual(r.burstGot, [2, 1]);
  });

  it('the group hears it; a released box gives nothing away', () => {
    assert.ok(r.notes.includes("Zz Bea is giving away the hall's Planks, 2 a day for each player."));
    assert.ok(r.notes.includes("Zz Bea stopped giving away the hall's Planks."));
    assert.deepEqual([r.release, r.releasedRow.free_limit, r.releasedRow.stock], [200, 0, 0]);
  });
});

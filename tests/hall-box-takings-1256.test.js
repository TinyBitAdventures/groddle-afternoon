/**
 * #1256: a hall shop box whose stocker took every item back out (or sold out) but left takings
 * uncollected is still theirs (site HallSocial::boxOwner: stock > 0 OR income > 0), so the site sends it
 * as {class: '', stock: 0, stocker: {...}, mine: false}. It was drawn as a plain empty box and any other
 * member got only the disabled "Nothing for sale yet": no word of whose it is. A stocked box with no
 * price read the same way.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { HALL_TEXT, shopBoxIdle, shopBoxLine, shopBoxVerbs } from '../public/js/group-hall-social.js?v=74b105fb';

// As HallSocial::boxes sends it to a member who is not the stocker (income only goes to the stocker).
const box = { uid: 1, class: '', stock: 0, price: 5, selling: false, stocker: { id: 500, name: 'Stocker' }, mine: false };

describe('#1256 an emptied box with takings waiting, to another member', () => {
  it('its line says whose it is, not "Nothing for sale here yet."', () => {
    assert.notEqual(shopBoxLine(box), HALL_TEXT.shopEmpty);
    assert.equal(shopBoxLine(box), "Stocker's box: takings waiting to be collected");
  });
  it('a decorator (officer) gets a locked Stock that says why, not an empty verb list', () => {
    const verbs = shopBoxVerbs(box, { decorate: true, member: true });
    const stock = verbs.find((v) => v.id === 'hall_stock');
    assert.ok(stock, `verbs: ${JSON.stringify(verbs)}`);
    assert.equal(stock.enabled, false);
    assert.match(stock.reason, /Stocker/);
  });
  it('a plain member sees the same locked Stock; a visitor gets the idle reason naming the stocker', () => {
    assert.equal(shopBoxVerbs(box, { member: true })[0].reason, "This box stays Stocker's until they collect its takings.");
    assert.deepEqual(shopBoxVerbs(box), []);
    assert.match(shopBoxIdle(box), /Stocker's box: takings waiting/);
  });
});

describe('#1256 the same box, to its stocker', () => {
  it('its line tells them takings wait (else they read it as empty and free), with Collect', () => {
    const mine = { ...box, mine: true, income: 5 };
    assert.ok(shopBoxVerbs(mine, { decorate: true, member: true }).some((v) => v.id === 'hall_collect'));
    assert.notEqual(shopBoxLine(mine), HALL_TEXT.shopEmpty);
    assert.equal(shopBoxLine(mine), '5 currants waiting');
    assert.equal(shopBoxLine({ ...mine, income: 1 }), '1 currant waiting');
  });
});

describe('#1256 a stocked box with no price', () => {
  const unpriced = { uid: 2, class: 'plum', stock: 3, price: 0, stocker: { id: 9, name: 'Bo' }, mine: false };
  it('tells other members it is not priced yet', () => {
    assert.equal(shopBoxLine(unpriced), 'stocked by Bo, not priced yet');
    assert.equal(shopBoxIdle(unpriced), "Bo hasn't set a price yet, so it isn't for sale.");
    assert.equal(shopBoxLine({ ...unpriced, price: 4 }), 'stocked by Bo');
  });
  it('the words are plain (no em or en dashes)', () => {
    for (const s of [shopBoxLine(box), HALL_TEXT.shopTakingsLocked('Bo'), shopBoxLine(unpriced), shopBoxIdle(unpriced), shopBoxLine({ ...box, mine: true, income: 3 })]) assert.doesNotMatch(s, /—|–/);
  });
  it('the feature shows the idle reason on its "Nothing for sale yet" and the takings line under an emptied box', () => {
    const src = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    assert.match(src, /const idle = shopBoxIdle\(b\);/);
    assert.match(src, /reason: idle, tooltip: idle/);
    assert.match(src, /: b\.cls \? `\$\{(?:labelOf\(b\.cls\)|itemTitle)\} × \$\{b\.stock\}[^\n]*: whose;/);
  });
});

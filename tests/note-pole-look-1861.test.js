/**
 * Report #1861: a Note Pole taken up came back plain. In Glitch its size, pole and sign were the item's own
 * (items/note_pole.js instanceProps 20-38, stackmax 1) and so was the way it faced (dir, flip 90-122): the pack,
 * a cabinet, a trade's escrow, a letter and an auction all held the item itself. Here the look is the copy's
 * own words (js/tools.js row.tags, js/copy-tags.js `pole`), as a Cubimal's name is, so every place that keeps a
 * copy's words keeps it. The home side is in tests/note-pole-owner-1861.test.js.
 *
 * Run: node --test tests/note-pole-look-1861.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';
import { addItem, countItem, ensureItem, removeItem } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, copyTags, createToolConditionState, isWearTool, leavingCopyTag, plainCopies, plainCopiesLast, receiveToolCopy, setCopyTag, toolCopies } from '../public/js/tools.js?v=4c56dd02';
import { COPY_TAG_RULES, poleLookText } from '../public/js/copy-tags.js?v=4883dc8f';
import { copyPicks, copyWire, takeCopies } from '../public/js/copy-picks.js?v=0c5b722f';
import { arrivedCopies, leavingStack, ownCopiesBack } from '../public/js/box-copies.js?v=f72dfb44';
import { NOTE_POLE_ITEM, POLE_DEFAULT, poleConfig, poleLook } from '../public/js/home-street-mp.js?v=80b8026c';
import { cabinetPut, cabinetTake, normalizeContents } from '../public/js/home-storage.js?v=2365e9e0';
import { normalizeItem } from '../public/js/drops-mp.js?v=00aec2c5';
import { normalizeGift } from '../public/js/gifts.js?v=b0463387';
import { normalizeListing } from '../public/js/auctions.js?v=10a14f4f';
import { shopStockMax } from '../public/js/group-hall-social.js?v=71673fcb';
import { vendorSellUnitPrice } from '../public/js/vendor.js?v=0e29202e';

const C = 'note_pole';
const A = { size: 'Short', pole: '4', sign: '7', flip: true };
const B = { size: 'Medium', pole: '2', sign: '1' };
ensureItem(C, { ...NOTE_POLE_ITEM });

/** A pack of poles, one for each look (null: plain). */
function pack(...looks) {
  const inv = {};
  const toolState = createToolConditionState();
  bindToolInventory(toolState, inv);
  const engine = { inv, toolState, query: () => null };
  if (looks.length) addItem(inv, C, looks.length);
  looks.forEach((l, i) => setCopyTag(toolState, C, i, l));
  return engine;
}
const looks = (engine) => copyTags(engine.toolState, C);

describe('the look as a copy keeps it', () => {
  it("the lists are note_pole.js's own, and a new pole's look is no words", () => {
    const src = readFileSync(new URL('../../glitch-GameServerJS/items/note_pole.js', import.meta.url), 'utf8');
    const choices = src.slice(src.indexOf('instancePropsChoices'));
    const list = (k) => JSON.parse(choices.match(new RegExp(`${k} : (\\[.*?\\])`))[1]);
    assert.deepEqual([list('size'), list('pole'), list('sign')], [[...COPY_TAG_RULES.pole.sizes], [...COPY_TAG_RULES.pole.poles], [...COPY_TAG_RULES.pole.signs]]);
    assert.equal(poleLook({}), null);
    assert.equal(poleLook(POLE_DEFAULT), null);
    assert.deepEqual(poleLook({ size: 'Short', pole: 4, sign: 7, flip: true }), A);
    for (const l of [A, B]) assert.deepEqual(poleConfig(l), l, 'set down as it was');
    assert.equal(poleLookText(B), 'Medium · Pole 2');
    assert.equal(poleLookText(null), '');
  });

  it('it is not a tool: it never wears, and a vendor pays what it did', () => {
    assert.equal(isWearTool(C), false);
    assert.ok(vendorSellUnitPrice(C, {}) > 0);
  });
});

describe('it goes where the pole goes, and poles with different looks never become one', () => {
  it('each is its own choice in a picker, and the one chosen leaves with its look', () => {
    const e = pack(A, null, B, null);
    const picks = copyPicks(e.toolState, C);
    assert.deepEqual(picks.map((p) => [p.count, p.note]), [[1, 'Short · Pole 4 · Sign 7 · Flipped'], [2, 'Plain'], [1, 'Medium · Pole 2']]);
    assert.deepEqual(copyWire(C, picks[0]).t, A);
    takeCopies(e.toolState, C, picks[0]);
    assert.deepEqual(leavingCopyTag(e.toolState, C), A);
    removeItem(e.inv, C, 1);
    assert.deepEqual(looks(e), [null, B, null]);
    assert.equal(copyPicks(pack(null, null).toolState, C), null, 'plain poles stay one choice');
  });

  it('a trade, a gift, a letter and an auction hand it on, checked', () => {
    const bad = { size: 'Huge', pole: '99', c: 'pile_of_currants', n: 500 };
    assert.deepEqual(normalizeItem({ c: C, n: 1, t: A }).t, A);
    assert.equal(normalizeItem({ c: C, n: 1, t: bad }).t, undefined);
    assert.deepEqual(normalizeGift({ op: 'gift-0000000000000001', from: { id: 7, name: 'Ada' }, item: { c: C, n: 1, t: B } }, 'got').item.t, B);
    assert.deepEqual(normalizeListing({ id: '0123456789abcdef', c: C, n: 1, cost: 5, t: A }).t, A);
    const e = pack(null);
    addItem(e.inv, C, 1);
    receiveToolCopy(e.toolState, C, null, 1, A);
    assert.deepEqual(looks(e), [null, A]);
    addItem(e.inv, C, 1);
    receiveToolCopy(e.toolState, C, null, 1, bad);
    assert.deepEqual(looks(e), [null, A, null], 'made up words are a plain pole');
  });

  it('a cabinet: one to a slot, each with its look, through a reload and back', () => {
    const slots = normalizeContents('bag_furniture_cabinet', []);
    cabinetPut(slots, C, 3, { max: 1, points: [0, 0, 0], tags: [A, null, B] });
    const kept = normalizeContents('bag_furniture_cabinet', JSON.parse(JSON.stringify(slots)));
    assert.deepEqual(kept.filter(Boolean).map((s) => [s.count, s.tags?.[0] ?? null]), [[1, A], [1, null], [1, B]]);
    assert.deepEqual(cabinetTake(kept, C, 1, { slot: 2 }).tags, [B]);
  });

  it('a Storage Display Box, and on to whoever buys it', () => {
    const e = pack(A, B);
    const box = leavingStack(e, C, 2);
    removeItem(e.inv, C, 2);
    assert.deepEqual(box.tags, [A, B]);
    addItem(e.inv, C, 1);
    ownCopiesBack(e, C, [0], [B]);
    assert.deepEqual(looks(e), [B]);
    const buyer = pack(null);
    addItem(buyer.inv, C, 1);
    arrivedCopies(buyer, C, [0], [A]);
    assert.deepEqual(looks(buyer), [null, A]);
  });
});

describe('a store that keeps a count alone (group cabinet, hall shop box) takes plain poles only', () => {
  it('so no look is lost: the plain ones count, and they are the ones that leave', () => {
    const e = pack(null, A, null, B);
    assert.equal(plainCopies(e.toolState, C), 2);
    assert.equal(shopStockMax(C, e.inv, e.toolState), 2);
    assert.equal(plainCopiesLast(e.toolState, C, 1), 1);
    removeItem(e.inv, C, 1);
    assert.equal(toolCopies(e.toolState, C).length, countItem(e.inv, C));
    assert.deepEqual(looks(e), [null, A, B]);
    assert.equal(shopStockMax(C, pack(A).inv, pack(A).toolState), 0);
    assert.equal(shopStockMax('npc_cubimal_chick', { npc_cubimal_chick: 1 }, pack().toolState), 0, 'the others stay out as before');
  });

  it('the site still holds them, as it did before poles had looks', { skip: skipWithoutSite || phpSkip() }, () => {
    const code = `foreach (['WordFilter', 'Economy', 'CopyTags'] as $c) require ${JSON.stringify(sitePath('src'))} . "/$c.php";
      $e = \\Groddle\\Minn\\Economy::shared();
      echo json_encode([array_map(fn ($c) => \\Groddle\\Minn\\CopyTags::countable($e, $c), ['note_pole', 'apple', 'note', 'npc_cubimal_chick', 'still']),
        \\Groddle\\Minn\\CopyTags::json($e, 'note_pole', 1, ['size' => 'Short', 'x' => '<b>']), \\Groddle\\Minn\\CopyTags::json($e, 'note_pole', 2, ['size' => 'Short'])]);`;
    assert.deepEqual(JSON.parse(execFileSync(PHP, ['-r', code], { encoding: 'utf8' })), [[true, true, false, false, false], '{"size":"Short","pole":"1","sign":"1"}', null]);
    const hall = readFileSync(`${SITE_DIR}/src/HallSocial.php`, 'utf8');
    assert.equal(hall.match(/!CopyTags::countable\(\$economy, \$class\)/g).length, 3, 'stocking, its unused tools (I915) and the free box');
  });
});

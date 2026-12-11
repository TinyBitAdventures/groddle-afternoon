/**
 * Report #1092: a player kept all 25 series Musicblocks in bags in a cabinet and asked whether
 * Musicblock GNG would turn up. The gift (desk FUNPICKLE, ours: Glitch had no such rule; its only GNG
 * was the beta testers' Funpickle award) counted the pack alone, so it never came, and the
 * encyclopedia said GNG "turns up on a street", from the street drop removed on 2026-11-17 (G938).
 * Austin 2026-12-08: count cabinets and house storage too, anywhere the player keeps things.
 * On main: the cabinet cases are not due (homeHeldCounts does not exist), and the page says "street".
 * Run: node --test tests/gng-gift-1092.test.js
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUSICBLOCK_CATALOG, MUSICBLOCK_ENDGAME_GIFT, endgameGiftDue } from '../public/js/musicblocks.js?v=4f108ab2';
import { musicblocksFeature, sendEndgameGift } from '../public/js/features/musicblocks-feature.js?v=f5156ce4';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const storage = await import('../public/js/home-storage.js?v=e7989f76');
const series = Object.values(MUSICBLOCK_CATALOG).filter((d) => d.collection).map((d) => d.classTsid);

/** A house whose cabinet holds the 25 in two bags (#108: a bag in a slot keeps what it holds). */
function houseWithBags(blocks = series) {
  const half = Math.ceil(blocks.length / 2);
  const bag = (list) => ({ classTsid: 'bag_bigger_gray', count: 1, contents: list.map((c) => ({ classTsid: c, count: 1 })) });
  return { storage: {}, placed: [{ id: 'cab1', classTsid: 'bag_furniture_cabinet', contents: [bag(blocks.slice(0, half)), bag(blocks.slice(half)), null] }] };
}

function engine(inv, decors) {
  const lines = [];
  return {
    inv,
    lines,
    pushActivity: (t) => lines.push(t),
    toast: () => {},
    query: (hook) => (hook === 'homeItemsHeld' ? storage.homeHeldCounts?.(decors) ?? null : null),
  };
}

describe('#1092 the Musicblock GNG gift counts what the player keeps, not just the pack', () => {
  beforeEach(() => musicblocksFeature._reset());

  it('25 series blocks in the pack (bags carried in it included): due, as before', () => {
    assert.equal(series.length, 25);
    assert.equal(endgameGiftDue(Object.fromEntries(series.map((id) => [id, 1]))), true);
  });

  it('the house counts a cabinet\'s slots, the bags in them, furniture storage and display boxes', () => {
    assert.equal(typeof storage.homeHeldCounts, 'function', 'no homeHeldCounts');
    const decor = houseWithBags(series.slice(0, 20));
    decor.storage = { [series[20]]: 1 };
    decor.placed.push({ id: 'sdb1', classTsid: 'bag_furniture_sdb', display: { classTsid: series[21], count: 2 } });
    const upper = { placed: [{ id: 'cab2', classTsid: 'bag_furniture_smallcabinet', contents: [{ classTsid: series[22], count: 1 }] }] };
    const held = storage.homeHeldCounts([decor, upper]);
    for (const id of series.slice(0, 20)) assert.equal(held[id], 1, id);
    assert.equal(held[series[20]], 1);
    assert.equal(held[series[21]], 2);
    assert.equal(held[series[22]], 1);
    assert.equal(held.bag_bigger_gray, 2);
  });

  it('the report: all 25 in bags in a cabinet, none in the pack: GNG comes to the pack with the thank-you', () => {
    const e = engine({}, [houseWithBags()]);
    assert.equal(sendEndgameGift(e), true, 'not sent');
    assert.equal(e.inv[MUSICBLOCK_ENDGAME_GIFT], 1);
    assert.match(e.lines[0], /As a thank-you/);
  });

  it('split between the pack and the house: due; one short anywhere: not due', () => {
    const inPack = Object.fromEntries(series.slice(0, 10).map((id) => [id, 1]));
    assert.equal(sendEndgameGift(engine({ ...inPack }, [houseWithBags(series.slice(10))])), true);
    musicblocksFeature._reset();
    assert.equal(sendEndgameGift(engine({ ...inPack }, [houseWithBags(series.slice(11))])), false);
  });

  it('GNG already kept in a cabinet: no second one', () => {
    const decor = houseWithBags();
    decor.placed[0].contents[2] = { classTsid: MUSICBLOCK_ENDGAME_GIFT, count: 1 };
    const e = engine({}, [decor]);
    assert.equal(sendEndgameGift(e), false);
    assert.equal(e.inv[MUSICBLOCK_ENDGAME_GIFT], undefined);
  });

  it('the encyclopedia says GNG comes to the pack with a thank-you, not on a street', () => {
    const facts = JSON.parse(readFileSync(join(root, 'public/encyclopedia/items/facts.json'), 'utf8'));
    assert.doesNotMatch(facts.musicblock_goodnight_groddle, /on a street/i);
    assert.match(facts.musicblock_goodnight_groddle, /pack/);
    assert.match(facts.musicblock_goodnight_groddle, /thank-you/);
    assert.match(facts.musicblock_goodnight_groddle, /cabinet/);
  });
});

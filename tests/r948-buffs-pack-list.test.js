/**
 * #948: the Buffs window's "From your pack" listed only Spinach, the herbs and the Essences
 * (BUFF_ITEM_CATALOG), never the drinks and foods that start a buff (Flaming Humbaba, Earthshaker,
 * Face Smelter...), which lived in a second list, buff-triggers.js CONSUME_BUFFS. Austin (12-03): list
 * them all, from one shared list. buffs.js PACK_BUFF_ITEMS is made from the tables that apply the buffs,
 * and this test checks it against GameServerJS: an eat, drink, munch or imbibe verb that applies a buff
 * fails here unless it is listed or named below with the reason it is not (yet).
 * Run: node --test tests/r948-buffs-pack-list.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUFF_ITEM_CATALOG, PACK_BUFF_ITEMS, listBuffItemsInPack } from '../public/js/buffs.js?v=2ed49bc7';
import { CONSUME_BUFFS, GANDLEVERY_MUNCH } from '../public/js/buff-triggers.js?v=9fd877c4';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=a1501c2e';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../public');
const GSJS = join(here, '../../glitch-GameServerJS/items');

/**
 * Buff foods and drinks in GameServerJS the window does not list: each starts its buff through
 * another system of the remake, outside the shared tables. Listing them is a call for Austin (12-03 lane craft1203).
 */
const NOT_LISTED = Object.freeze({
  beer: 'buff_buzzed: item-verbs-feature',
  older_spice: 'buff_remembering: item-verbs.js',
  crabato_juice: 'crab_state_of_mind: crabs-feature',
  birch_candy: 'sugar_rush: seasons-feature (Zilloween candy)',
  carobish_treats: 'sugar_rush: seasons-feature (Zilloween candy)',
  corn_syrup_squares: 'sugar_rush: seasons-feature (Zilloween candy)',
  pumpkin_pie: 'full_of_pie: seasons-feature',
  pepitas: 'smug_healthy_glow: seasons-feature',
  egghunt_egg_1: 'chocolate_high: seasons-feature (egg hunt)',
  egghunt_egg_2: 'chocolate_high: seasons-feature (egg hunt)',
  egghunt_egg_3: 'chocolate_high: seasons-feature (egg hunt)',
  egghunt_egg_4: 'chocolate_high: seasons-feature (egg hunt)',
  egghunt_egg_5: 'chocolate_high: seasons-feature (egg hunt)',
  essence_of_rookswort: 'rook_armor: buff-triggers-feature rook attack path',
  essence_of_rubeweed: 'rube_lure: buff-triggers-feature Rube path',
});

before(async () => {
  await loadContentCatalogsFromDir(join(root, 'assets/content'));
});

describe('#948 Buffs window, From your pack', () => {
  it('lists the drinks from the report (Flaming Humbaba, Earthshaker, Face Smelter)', () => {
    const inv = { flaming_humbaba: 2, earthshaker: 1, face_smelter: 3, purple_flower: 41 };
    const listed = listBuffItemsInPack(inv).map((r) => r.classTsid);
    for (const cls of ['flaming_humbaba', 'earthshaker', 'face_smelter', 'purple_flower']) assert.ok(listed.includes(cls), `${cls} missing; listed: ${listed.join(', ')}`);
    const humbaba = listBuffItemsInPack(inv).find((r) => r.classTsid === 'flaming_humbaba');
    assert.equal(humbaba.verb, 'Drink');
    assert.equal(humbaba.effectHint, 'Refine any ore without using energy', "the buff's own words (catalog_buffs.js desc)");
    assert.equal(humbaba.refusedWhileActive, false, 'a drink restarts its buff (inc_buffs.js 136)');
  });

  it('one list holds every buff item the game applies: the 11 pack items, the 22 drinks and foods, Gandlevery', () => {
    const listed = new Set(PACK_BUFF_ITEMS.map((r) => r.classTsid));
    for (const cls of Object.keys(BUFF_ITEM_CATALOG)) assert.ok(listed.has(cls), cls);
    for (const row of CONSUME_BUFFS) assert.ok(listed.has(row.event.split(':')[0]), row.event);
    assert.ok(listed.has(GANDLEVERY_MUNCH.classTsid));
    assert.equal(listed.size, 34);
    const inv = Object.fromEntries([...listed].map((c) => [c, 1]));
    const shown = listBuffItemsInPack(inv);
    assert.equal(shown.length, 34, 'each has its buff in the catalog');
    for (const row of shown) assert.ok(row.effectHint, `${row.classTsid}: a line under its name`);
    for (const row of shown) assert.ok(existsSync(join(root, `assets/sprites/icons/${row.classTsid}.webp`)), `${row.classTsid}: its picture`);
  });

  it('every GameServerJS eat, drink, munch or imbibe that applies a buff is listed or named in NOT_LISTED', { skip: existsSync(GSJS) ? false : 'needs ../glitch-GameServerJS beside the game' }, () => {
    const listed = new Set(PACK_BUFF_ITEMS.map((r) => r.classTsid));
    const missing = [];
    for (const f of readdirSync(GSJS).filter((n) => n.endsWith('.js'))) {
      const src = readFileSync(join(GSJS, f), 'utf8');
      if (!src.includes('buffs_apply')) continue;
      if (!/^verbs\.(eat|drink|munch|imbibe)\b/m.test(src)) continue;
      const cls = f.slice(0, -3);
      if (cls === 'furniture_rug') continue; // munch on a rug is a furniture verb, not a pack item
      if (!listed.has(cls) && !NOT_LISTED[cls]) missing.push(cls);
    }
    assert.deepEqual(missing, [], `buff foods and drinks missing from buffs.js PACK_BUFF_ITEMS: ${missing.join(', ')}`);
    for (const cls of Object.keys(NOT_LISTED)) assert.ok(!listed.has(cls), `${cls} is listed now: take it out of NOT_LISTED`);
  });

  it('the window reads the shared list and uses Gandlevery through its pack verb', () => {
    const src = readFileSync(join(root, 'game.js'), 'utf8');
    assert.match(src, /const packItems = listBuffItemsInPack\(inv\);/);
    assert.match(src, /if \(item\.use === 'verb'\) runPackCardVerb\(item\.classTsid, item\.verbId, ''\);/);
  });
});

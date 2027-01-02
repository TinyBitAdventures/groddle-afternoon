/**
 * #948: the Buffs window's "From your pack" listed only Spinach, the herbs and the Essences
 * (BUFF_ITEM_CATALOG), never the drinks and foods that start a buff (Flaming Humbaba, Earthshaker,
 * Face Smelter...), which lived in a second list, buff-triggers.js CONSUME_BUFFS. Austin (12-03): list
 * them all, from one shared list. buffs.js PACK_BUFF_ITEMS is made from the tables that apply the buffs,
 * and this test checks it against GameServerJS (every eat, drink, munch, imbibe or item verb that applies a
 * buff must be listed) and against the remake (each system named still applies the buff for its item).
 * Run: node --test tests/r948-buffs-pack-list.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUFF_ITEM_CATALOG, PACK_BUFF_ITEMS, listBuffItemsInPack, packBuffLines, packMenuBuff } from '../public/js/buffs.js?v=d3197e7b';
import { CONSUME_BUFFS, GANDLEVERY_MUNCH, SYSTEM_BUFF_ITEMS } from '../public/js/buff-triggers.js?v=161df41b';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=d68f2301';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../public');
const GSJS = join(here, '../../glitch-GameServerJS/items');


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

  it('one list holds every buff item the game applies: 49 in all', () => {
    const listed = new Set(PACK_BUFF_ITEMS.map((r) => r.classTsid));
    for (const cls of Object.keys(BUFF_ITEM_CATALOG)) assert.ok(listed.has(cls), cls);
    for (const row of CONSUME_BUFFS) assert.ok(listed.has(row.event.split(':')[0]), row.event);
    for (const row of SYSTEM_BUFF_ITEMS) assert.ok(listed.has(row.classTsid), row.classTsid);
    assert.ok(listed.has(GANDLEVERY_MUNCH.classTsid));
    for (const cls of ['beer', 'older_spice', 'crabato_juice', 'birch_candy', 'corn_syrup_squares', 'carobish_treats', 'pumpkin_pie', 'pepitas', 'egghunt_egg_1', 'egghunt_egg_5', 'essence_of_rookswort', 'essence_of_rubeweed']) assert.ok(listed.has(cls), cls);
    assert.equal(listed.size, 49);
    const inv = Object.fromEntries([...listed].map((c) => [c, 1]));
    const shown = listBuffItemsInPack(inv);
    assert.equal(shown.length, 49, 'each has its buff in the catalog');
    for (const row of shown) assert.ok(row.effectHint, `${row.classTsid}: a line under its name`);
    for (const row of shown) assert.ok(existsSync(join(root, `assets/sprites/icons/${row.classTsid}.webp`)), `${row.classTsid}: its picture`);
    for (const row of shown) if (row.use === 'verb') assert.ok(row.verbId, `${row.classTsid}: its pack verb`);
  });

  it('seasonal items show only while the pack holds one', () => {
    assert.deepEqual(listBuffItemsInPack({}).map((r) => r.classTsid), []);
    assert.deepEqual(listBuffItemsInPack({ egghunt_egg_3: 1 }).map((r) => [r.classTsid, r.verb]), [['egghunt_egg_3', 'Eat']]);
  });

  it('each system the list names still applies that buff for that item (so the list cannot drift)', () => {
    const read = (f) => readFileSync(join(root, f), 'utf8');
    for (const row of SYSTEM_BUFF_ITEMS) {
      const src = read(row.by);
      if (row.mirrored) assert.match(read('js/features/buff-triggers-feature.js'), new RegExp(`mirror\\(engine, '${row.buff}'`), `buff-triggers-feature shows ${row.buff}`);
      else assert.ok(src.includes(`'${row.buff}'`), `${row.by} applies ${row.buff}`);
      assert.ok(src.includes(row.classTsid), `${row.by} knows ${row.classTsid}`);
      if (row.verbId) assert.ok(src.includes(`'${row.verbId}'`), `${row.by} runs ${row.verbId}`);
    }
    const seasons = read('js/features/seasons-feature.js');
    for (const buff of ['sugar_rush', 'smug_healthy_glow', 'full_of_pie', 'chocolate_high']) assert.match(seasons, new RegExp(`applyBuff\\?\\.\\('${buff}'`), `seasons-feature applies ${buff}`);
    assert.match(read('js/features/crabs-feature.js'), /engine\.applyBuff\(CRAB_STATE_OF_MIND\)/);
    assert.match(read('js/features/item-verbs-feature.js'), /if \(out\.buff\) engine\.applyBuff\(out\.buff\);/);
  });

  it('I1671: the pack menu names every buff Glitch\'s own tooltip did ("Grants ...")', { skip: existsSync(GSJS) ? false : 'needs ../glitch-GameServerJS beside the game' }, () => {
    let seen = 0;
    for (const f of readdirSync(GSJS).filter((n) => n.endsWith('.js'))) {
      const words = /Grants ('[^"]+)/.exec(readFileSync(join(GSJS, f), 'utf8'))?.[1];
      if (!words) continue;
      const cls = f.slice(0, -3);
      const buff = packMenuBuff(cls);
      assert.ok(buff, `${cls}: no buff on its pack menu`);
      const names = words.replace(/[.']+$/, '').split("' and '").map((n) => n.replace(/^'/, ''));
      assert.deepEqual([buff.name, buff.then?.name].filter(Boolean).map((n) => n.replace(/'$/, '')), names, cls);
      seen += 1;
    }
    assert.ok(seen >= 27, `${seen} tooltips read`);
    assert.deepEqual(packBuffLines(packMenuBuff('flaming_humbaba')), ['<b>Flaming Grinder</b> for 30s', 'Refine any ore without using energy']);
    assert.deepEqual(packBuffLines(packMenuBuff('hooch')), ['<b>Smashed</b> for 4 min', 'Lose energy, gain mood every minute', 'Then <b>Hungover</b> for 5 min']);
    assert.equal(packMenuBuff('spinach'), null, 'eating Spinach starts nothing: Activate does');
    assert.equal(packMenuBuff('older_spice'), null, 'its buff is its Gaze at\'s');
    assert.deepEqual(packBuffLines(null), []);
  });

  it('every GameServerJS eat, drink, munch or imbibe that applies a buff is listed', { skip: existsSync(GSJS) ? false : 'needs ../glitch-GameServerJS beside the game' }, () => {
    const listed = new Set(PACK_BUFF_ITEMS.map((r) => r.classTsid));
    const missing = [];
    for (const f of readdirSync(GSJS).filter((n) => n.endsWith('.js'))) {
      const src = readFileSync(join(GSJS, f), 'utf8');
      if (!src.includes('buffs_apply')) continue;
      if (!/^verbs\.(eat|drink|munch|imbibe|gaze_at)\b/m.test(src)) continue;
      const cls = f.slice(0, -3);
      if (cls === 'furniture_rug') continue; // munch on a rug is a furniture verb, not a pack item
      if (!listed.has(cls)) missing.push(cls);
    }
    assert.deepEqual(missing, [], `buff foods and drinks missing from buffs.js PACK_BUFF_ITEMS: ${missing.join(', ')}`);
  });

  it('the window reads the shared list and uses Gandlevery through its pack verb', () => {
    const src = readFileSync(join(root, 'game.js'), 'utf8');
    assert.match(src, /const packItems = listBuffItemsInPack\(inv\);/);
    assert.match(src, /if \(item\.use === 'verb'\) runPackCardVerb\(item\.classTsid, item\.verbId, ''\);/);
  });
});

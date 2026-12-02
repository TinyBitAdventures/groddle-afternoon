/**
 * Austin 2026-12-02: removing a worn-out cultivated item gives back Glitch's materials. Each proto's
 * onRemoved (items/proto_<x>.js 132-136) ran pc.runDropTable('cult_remove_<x>') when the owner
 * removed it (include/cultivation.js removeResource 84-89), e.g. cult_remove_garden_large
 * (catalog_drop_tables.js 779-787): 16 Lumps of Earth, 5 Blocks of Peat, 3 Boards. Ours gave
 * nothing (home-cultivation.js, "with no refund"). A live item gives nothing, as in Glitch (only
 * the proto carries the table). The 16 types, the herb gardens sharing the crop gardens' tables.
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CULT_REMOVE_TABLES, removeDropTable } from '../public/js/home-cultivation.js?v=bd58d8d7';
import { CULTIVATION_CLASSES } from '../public/js/homes-catalog.js?v=ecb4b58a';
import { DROP_TABLES, rollDropTable } from '../public/js/drop-tables.js?v=1ed0b596';

const root = join(import.meta.dirname, '..');
const gsjs = join(root, '..', 'glitch-GameServerJS', 'items');

it('every cultivation type has its proto\'s remove table (16)', () => {
  const protos = Object.keys(CULTIVATION_CLASSES).filter((c) => c !== 'proto_furniture_tower_chassis');
  assert.equal(protos.length, 16);
  assert.deepEqual(Object.keys(CULT_REMOVE_TABLES).sort(), protos.sort());
  for (const table of Object.values(CULT_REMOVE_TABLES)) assert.ok(DROP_TABLES[table], table);
});

it('the tables are each proto\'s own onRemoved (GSJS)', { skip: !existsSync(gsjs) && 'no glitch-GameServerJS' }, () => {
  for (const [proto, table] of Object.entries(CULT_REMOVE_TABLES)) {
    const src = readFileSync(join(gsjs, `${proto}.js`), 'utf8');
    assert.ok(src.includes(`function onRemoved(pc){ // defined by ${proto}`), proto);
    assert.ok(src.includes(`pc.runDropTable('${table}', this);`), `${proto} runs ${table}`);
  }
  const drops = readFileSync(join(gsjs, 'catalog_drop_tables.js'), 'utf8').split('\n');
  assert.match(drops[778], /cult_remove_garden_large : \{/);
  assert.match(drops[782], /class_id : "earth", count : 16/);
  assert.match(drops[783], /class_id : "peat", count : 5/);
  assert.match(drops[784], /class_id : "board", count : 3/);
});

it('a worn-out item pays its table; a live one nothing', () => {
  assert.equal(removeDropTable({ protoClass: 'proto_crop_garden_large', depleted: true }), 'cult_remove_garden_large');
  assert.equal(removeDropTable({ protoClass: 'proto_herb_garden_small', depleted: true }), 'cult_remove_garden_small');
  assert.equal(removeDropTable({ protoClass: 'proto_peat', depleted: true }), 'cult_remove_peat_bog');
  assert.equal(removeDropTable({ protoClass: 'proto_crop_garden_large', endClass: 'garden_new' }), null);
  assert.equal(removeDropTable(null), null);
  const got = rollDropTable(removeDropTable({ protoClass: 'proto_crop_garden_large', depleted: true }), () => 0.5);
  assert.deepEqual(got.items.map((i) => [i.classTsid, i.qty]), [['earth', 16], ['peat', 5], ['board', 3]]);
});

it('Remove pays it into the pack through the drops path (homes-feature uncultivate)', () => {
  const src = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
  const body = src.slice(src.indexOf('function uncultivate(engine, id)'), src.indexOf('// Protos: depletion and restoration'));
  assert.match(body, /const table = removeDropTable\(gone\);/);
  assert.match(body, /payDrop\(engine, rollDropTable\(table\)/);
});

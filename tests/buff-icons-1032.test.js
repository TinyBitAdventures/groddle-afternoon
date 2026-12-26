// #1032: every buff's tray chip has an icon file ("A too-guilty mind" drew a blank: its item_class
// tree_poison had no icon). The chip's URL rule is game.js buffIconUrl; a missing file falls back.
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyBuff, createBuffState } from '../public/js/buffs.js?v=452de8c8';
import { getBuffCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=a2436346';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const GAME = readFileSync(join(PUBLIC, 'game.js'), 'utf8');

// game.js buffIconUrl, the strip's <img src> (checked against the source below).
const iconUrl = (row) => {
  if (row?.iconUrl) return row.iconUrl;
  const item = row?.sourceItem || row?.def?.itemClass;
  if (item) return `assets/sprites/icons/${item}.webp`;
  const id = row?.classTsid || row?.def?.classTsid || row?.id;
  return (row?.def?.isDebuff || id === 'buff_hungover') ? 'assets/ui/buff-debuff.svg' : 'assets/ui/buff-none.svg';
};

before(async () => {
  await loadContentCatalogsFromDir(join(PUBLIC, 'assets/content'));
});

describe('#1032 buff chip icons', () => {
  it('the test follows game.js buffIconUrl', () => {
    const at = GAME.indexOf('function buffIconUrl(row) {');
    const body = GAME.slice(at, GAME.indexOf('\n}\n', at));
    assert.match(body, /if \(row\?\.iconUrl\) return row\.iconUrl;/);
    assert.match(body, /const item = row\?\.sourceItem \|\| row\?\.def\?\.itemClass;/);
    assert.match(body, /if \(item\) return `assets\/sprites\/icons\/\$\{item\}\.webp`;/);
    assert.match(body, /buff_hungover/);
    assert.match(body, /assets\/ui\/buff-none\.svg/);
    assert.doesNotMatch(body, /apple\.webp/);
  });

  it('#1435: Hungover shows the debuff icon and no icon-less buff falls back to apple.webp', () => {
    const res = applyBuff(createBuffState(), 'buff_hungover', { energy: 84, mood: 50 }, Date.now());
    assert.ok(res.ok);
    assert.equal(iconUrl(res.buff), 'assets/ui/buff-debuff.svg');
    assert.notEqual(iconUrl(res.buff), 'assets/sprites/icons/apple.webp');
    assert.ok(existsSync(join(PUBLIC, 'assets/ui/buff-debuff.svg')));
    assert.ok(existsSync(join(PUBLIC, 'assets/ui/buff-none.svg')));
    for (const [id, def] of Object.entries(getBuffCatalog())) {
      if (def.itemClass) continue;
      const applied = applyBuff(createBuffState(), id, { energy: 100, mood: 100 }, Date.now());
      if (!applied.ok) continue;
      assert.notEqual(iconUrl(applied.buff), 'assets/sprites/icons/apple.webp', `${id} must not fall back to apple.webp`);
    }
  });

  it('A too-guilty mind (the third tree poisoning, tree-death-feature) shows the Tree Poison icon', () => {
    const res = applyBuff(createBuffState(), 'a_too_guilty_mind', { energy: 84, mood: 50 }, Date.now(), { args: {} });
    assert.ok(res.ok);
    assert.equal(iconUrl(res.buff), 'assets/sprites/icons/tree_poison.webp');
    assert.ok(existsSync(join(PUBLIC, 'assets/sprites/icons/tree_poison.webp')));
    assert.ok(existsSync(join(PUBLIC, 'assets/sprites/icons/tree_poison@3x.webp')));
  });

  it('every buff in the catalog resolves to an icon file that exists', () => {
    const missing = [];
    let n = 0;
    for (const id of Object.keys(getBuffCatalog())) {
      const res = applyBuff(createBuffState(), id, { energy: 100, mood: 100 }, Date.now());
      if (!res.ok) continue;
      n += 1;
      const url = iconUrl(res.buff);
      if (!existsSync(join(PUBLIC, url))) missing.push(`${id}:${url}`);
    }
    assert.ok(n > 100, `${n} buffs checked`);
    assert.deepEqual(missing, []);
  });

  it('a chip whose icon fails to load falls back to the default, never blank', () => {
    const at = GAME.indexOf('function renderBuffStrip(');
    const body = GAME.slice(at, GAME.indexOf('\n}\n', at));
    assert.match(body, /chipImg\.onerror = \(\) => \{/);
    assert.match(body, /chipImg\.src = buffIconUrl\(/);
  });
});

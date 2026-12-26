/**
 * What a Group Hall takes (groddle-afternoon-site src/HallFurniture.php, data/hall-furniture.json from
 * tools/build-hall-furniture.mjs): furniture the game has and the player holds, in styles Change Style offers
 * there. What a hall already holds, however odd, still moves. A throwaway database, never the site's tables.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { HAS_SITE, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const db = mysql();
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const skip = (!HAS_SITE && skipWithoutSite) || (!HAS_PHP && phpSkip()) || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!db && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const { hallFurniture, hallFurnitureJson, OUT } = await import('../tools/build-hall-furniture.mjs');
const up = await import('../public/js/furniture-upgrades.js?v=d92f6a27');

describe('the list is the game\'s own', { skip: !HAS_SITE && skipWithoutSite }, () => {
  it('data/hall-furniture.json is up to date', async () => {
    assert.equal(readFileSync(OUT, 'utf8'), await hallFurnitureJson(), 'node tools/build-hall-furniture.mjs');
  });

  it('every style a hall\'s Change Style can put on a piece is on it, and no hidden or Testers\' Lab one', async () => {
    const { kinds, styles } = await hallFurniture();
    let hidden = 0;
    for (const cls of kinds) {
      for (const [id, row] of Object.entries(up.FURNITURE_UPGRADES[cls]?.upgrades || {})) {
        const piece = { classTsid: cls };
        const picked = up.applyUpgrade(piece, id, { currants: 1e9 }).ok;
        assert.equal((styles[cls] || []).includes(id), picked, `${cls} ${id}`);
        assert.equal(picked, row.visible === true, `${cls} ${id}`);
        if (!picked) hidden += 1;
      }
    }
    assert.ok(hidden > 20);
    for (const c of ['trophy_gem', 'hall_furniture_banner', 'library_furniture_globe', 'furniture_house_radio', 'furniture_light_switch', 'glitchmas_tree', 'bag_trophycase_made', 'bag_cabinet_barrel', 'furniture_snap_frame']) assert.ok(kinds.includes(c), c);
    assert.ok(!kinds.includes('apple'));
  });
});

describe('what a change may add to a hall (a throwaway database)', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/hall-furniture/hall-furniture.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000, encoding: 'utf8' }));
    assert.equal(r.error, undefined, r.error);
  });
  const settled = (x, what) => assert.equal(x.status, 'settled', `${what}: ${JSON.stringify(x)}`);

  it('a style that is offered is kept, on a chair and on the cabinet', () => {
    settled(r.real, 'chair');
    settled(r.cabinetReal, 'cabinet');
  });

  it('one that does not exist, is hidden, is the Lab\'s or another piece\'s is refused, however it is sent', () => {
    for (const [k, x] of [...Object.entries(r.bad), ['fromPackStyled', r.fromPackStyled]]) assert.deepEqual(x, { status: 'refused', why: 'style', text: "That style can't be used in a hall." }, k);
  });

  it('a hall that already holds one: it shows, moves, is put away, crosses to the Library and can be changed; it does not multiply', () => {
    assert.equal(r.odd.view, '5');
    for (const k of ['move', 'put', 'cross', 'changed']) settled(r.odd[k], k);
    assert.equal(r.odd.second.why, 'style');
  });

  it('furniture the game does not have, or is no furniture, is refused; one already standing there moves', () => {
    assert.equal(r.kinds.madeUp.why, 'kind');
    assert.equal(r.kinds.item.why, 'kind');
    settled(r.kinds.already, 'already there');
  });

  it('a piece the ledger does not carry must be in the player\'s save, and is given once', () => {
    for (const k of ['notOwned', 'notOwnedStored', 'twice', 'inDisplay']) assert.deepEqual([r.kinds[k].status, r.kinds[k].why, r.kinds[k].text], ['refused', 'short', "You don't have that."], k);
    for (const k of ['owned', 'others', 'atHome', 'frame', 'ledger', 'kit']) settled(r.kinds[k], k);
  });

  it('everything on the list passes', () => {
    assert.deepEqual(r.listRefused, []);
    assert.ok(r.refuseLog > 0, 'each refusal is in the ledger\'s log');
  });
});

describe('the game places a piece it just got (features/group-hall-social-feature.js decorEdit)', () => {
  const src = readFileSync(join(root, 'public/js/features/group-hall-social-feature.js'), 'utf8');
  const edit = src.slice(src.indexOf('async function decorEdit('), src.indexOf('async function decorChanged('));
  const from = edit.indexOf('const { group } = room;');
  const step = edit.slice(from, edit.indexOf('applyReceipt(engine, op', from));
  // The step that asks the site, run as it stands in the game with a stand-in site and save.
  const ask = async (answers, saves = true) => {
    const seen = [];
    const siteApi = () => ({ decor: async (group, body) => {
      seen.push(`${group}:${body.op}:${body.rev}`);
      const a = answers.shift();
      if (a.why) throw Object.assign(new Error(a.why), { status: 409, data: a });
      return a;
    } });
    const engine = { save: () => seen.push('save') };
    const run = new Function('room', 'op', 'send', 'lib', 'take', 'engine', 'siteApi', 'saveStore', 'savedThrough', `return (async () => { ${step} return a; })();`);
    try {
      return { seen, a: await run({ group: 7, rev: 3 }, 'hd-1', {}, false, '', engine, siteApi, {}, async () => saves) };
    } catch (e) { return { seen, why: e.message }; }
  };

  it('told it does not have it, the game saves and asks once more with the same change', async () => {
    assert.ok(from > 0, 'the hook is in');
    assert.deepEqual(await ask([{ why: 'short' }, { rev: 4 }]), { seen: ['7:hd-1:3', 'save', '7:hd-1:3'], a: { rev: 4 } });
    assert.deepEqual(await ask([{ why: 'short' }, { why: 'short' }]), { seen: ['7:hd-1:3', 'save', '7:hd-1:3'], why: 'short' });
  });

  it('asks once when it is let through, refused for anything else, or the save does not land', async () => {
    assert.deepEqual((await ask([{ rev: 4 }])).seen, ['7:hd-1:3']);
    assert.deepEqual(await ask([{ why: 'style' }]), { seen: ['7:hd-1:3'], why: 'style' });
    assert.deepEqual(await ask([{ why: 'short' }], false), { seen: ['7:hd-1:3', 'save'], why: 'short' });
  });
});

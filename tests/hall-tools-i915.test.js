/**
 * I915 (players' report #2015): an unused tool can be stocked in a Group Hall's shop boxes, sold or given away.
 * A box keeps a count alone, so only tools with all their wear go in: the site reads the wear from the stocker's
 * save (what has not reached it yet counted in) and refuses the rest, and every way out gives a tool as good as new.
 * The game offers only unused copies, never one in a bag you are keeping.
 *
 * Run: node --test tests/hall-tools-i915.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { HALL_TEXT, shopBoxVerbs, shopRefuses, shopStockMax, shopToolCopies } from '../public/js/group-hall-social.js?v=71673fcb';
import { bindToolInventory, createToolConditionState, pickToolCopies, syncToolCopies, toolCopies } from '../public/js/tools.js?v=4c56dd02';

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
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo') || phpSkip('mysqli') || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found') || (!reachable && 'no MariaDB (set GRODDLE_TEST_MYSQL)');

const ONLY_UNUSED = "Only unused tools can go in a hall's shop boxes.";
const DI = 933;
const ED = 934;
const ADA = 930;

describe('I915 site: only an unused tool goes in, and it comes out as it went', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/hall-tools/hall-tools.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000, env: { ...process.env, HALL_TOOLS_PHP_ARGS: phpArgs.join(' ') } }).toString());
    assert.equal(r.error, undefined, r.error);
  });

  it('a worn, broken or specially marked tool is refused in plain words, and nothing moves', () => {
    for (const k of ['worn', 'jar', 'bear', 'still', 'kindness', 'tooMany']) {
      assert.equal(r.refused[k].status, 'refused', k);
      assert.equal(r.refused[k].text, ONLY_UNUSED, k);
    }
    assert.equal(r.refused.emptiedBottle.text, "Only full, unused potions can go in a hall's shop boxes.");
    assert.equal(r.refused.doorDrink.status, 'refused');
    assert.equal(r.refused.doorDrink.text, "Only full, unused potions can go in a hall's shop boxes.");
    assert.equal(r.cabinetOnlyTool.status, 'refused', 'cabinet-only tool cannot launder into a full shop-box tool');
    assert.equal(r.cabinetOnlyTool.text, ONLY_UNUSED);
    assert.equal(r.ledgerUsePartial.status, 'refused', 'unflushed LedgerUse partial charge blocks shop-box refill');
    assert.equal(r.ledgerUsePartial.text, "Only full, unused potions can go in a hall's shop boxes.");
    assert.equal(r.afterRefusals.class_axe, 4);
    assert.equal(r.afterRefusals.pick, 1);
  });

  it('a worn one in the pack is not stocked as new because another is in a cabinet at home', () => {
    assert.deepEqual([r.oneAtHome.status, r.oneAtHome.text, r.oneAtHome.held], ['refused', ONLY_UNUSED, 2]);
  });

  it('unused ones go in once, and the save that takes it in keeps the worn and broken ones', () => {
    assert.equal(r.neverSaved.status, 'settled');
    assert.deepEqual([r.stock.status, r.stock.n, r.stock.stock], ['settled', 2, 2]);
    assert.deepEqual(JSON.parse(r.stockGoods.a_gave).items, [{ c: 'class_axe', n: 2, r: 300 }]);
    assert.equal(r.stockAgain.again, true);
    assert.equal(r.onlyWornLeft.text, ONLY_UNUSED, 'a move the save has not taken in yet is counted');
    assert.equal(r.balm.status, 'settled');
    assert.deepEqual(r.adaLoaded, { n: 2, copies: [40, 0] });
    assert.deepEqual([r.priced.stock, r.priced.selling], [2, true]);
  });

  it('taken back it is as good as new', () => {
    assert.equal(r.take.status, 'settled');
    assert.deepEqual(r.adaTookBack, { n: 3, copies: [40, 0, 300] });
  });

  it('two buyers at once: the last one goes to one of them, with all its wear, beside the worn one they had', () => {
    const settled = [DI, ED].filter((id) => r.race[id].status === 'settled');
    assert.equal(settled.length, 1, JSON.stringify(r.race));
    const lost = r.race[settled[0] === DI ? ED : DI];
    assert.equal(lost.why, 'gone');
    const count = (id) => r.raceItems[id]?.items?.class_axe || 0;
    assert.equal(count(DI) + count(ED), settled[0] === DI ? 2 : r.raceItems[DI] ? 2 : 1, 'the one Di had and the one sold');
    assert.equal(r.raceItems[settled[0]].currants, 4700);
    assert.equal(r.raceItems[ADA].currants, 300, 'the stocker is paid once');
    assert.deepEqual(settled[0] === DI ? r.diLoaded.copies : r.edLoaded.copies, settled[0] === DI ? [12, 300] : [300]);
    if (settled[0] === ED) assert.deepEqual(r.diLoaded.copies, [12]);
    assert.equal(r.emptied.stock, 0);
  });

  it('the free box gives one away', () => {
    assert.deepEqual([r.free.status, r.free.class, r.free.free], ['settled', 'hoe', true]);
  });
});

describe('I915 game: which copies go, and what a buyer is told', () => {
  const pack = () => {
    const inv = { class_axe: 4, firefly_jar: 1 };
    const state = createToolConditionState({ condition: { class_axe: { copies: [300, 40, 300, 0], remaining: 300 } } });
    bindToolInventory(state, inv);
    return { inv, state };
  };

  it('only the unused copies, and never one kept', () => {
    const { inv, state } = pack();
    assert.equal(shopStockMax('potion_chris', { potion_chris: 1 }, state), 0);
    assert.notEqual(shopRefuses('potion_chris'), '');
    assert.deepEqual(shopToolCopies('class_axe', state), [0, 2]);
    assert.deepEqual(shopToolCopies('class_axe', state, (_c, { copy }) => (copy === 0 ? 'kept' : '')), [2]);
    assert.deepEqual(shopToolCopies('firefly_jar', state), []);
    pickToolCopies(state, 'class_axe', shopToolCopies('class_axe', state, (_c, { copy }) => (copy === 0 ? 'kept' : '')));
    inv.class_axe -= 1;
    syncToolCopies(state, 'class_axe');
    assert.deepEqual(toolCopies(state, 'class_axe').map((c) => c.remaining), [300, 40, 0]);
  });

  it('Buy and Take say it was never used; other things say only the price', () => {
    const tip = (box, id) => shopBoxVerbs(box).find((v) => v.id === id).tooltip;
    assert.equal(tip({ uid: 1, class: 'class_axe', stock: 1, price: 300, stocker: { id: 5, name: 'Tinker Pot' } }, 'hall_buy'), '300 currants each. Never used, so it has all its wear left.');
    assert.equal(tip({ uid: 1, class: 'class_axe', stock: 1, price: 0, free: 1, today: 1, stocker: { id: 5, name: 'Tinker Pot' } }, 'hall_free'), 'Free. You can take 1 today. Never used, so it has all its wear left.');
    assert.equal(tip({ uid: 1, class: 'cherry', stock: 1, price: 4 }, 'hall_buy'), '4 currants each');
    assert.equal(HALL_TEXT.shopUsedTool, ONLY_UNUSED);
  });

  it('the game saves before it stocks a tool, so the site reads the wear as it is', () => {
    const f = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    assert.match(f, /if \(TOOL_CONDITION_CATALOG\[cls\] && !hallDemo\(\)\) await savedThrough\(saveStore\);[\s\S]{0,200}?siteApi\(\)\.stock\(/);
  });
});

/**
 * R70: a letter takes a no_trade class only when the remake hands it out. Glitch mailed every pack
 * item but a full bag, no_mail and soulbound ones (#217), but its server held every pack; the
 * ledger carries no count of a no_trade class, so only a save says it holds one. The classes
 * nothing in the remake gives (admin and test classes, retired recipes, never-finished items:
 * tools/build-mail.mjs MAIL_UNOBTAINABLE) are refused as unobtainable; the ones it does give
 * (trophies, the Crabpod Headphones, its own keepsakes) still go, as #217 has them.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/mail-unobtainable.test.js
 * (the inventory check needs research/coverage/inventory.sqlite beside the repo and python3)
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MAIL_RETIRED, MAIL_UNOBTAINABLE, mailTable } from '../tools/build-mail.mjs';
import { HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const INVENTORY = join(root, '..', 'research', 'coverage', 'inventory.sqlite');
const skipSite = !HAS_SITE ? 'no groddle-afternoon-site checkout' : !HAS_PHP ? 'no php' : false;
const hasPython = spawnSync('python3', ['-c', 'import sqlite3'], { encoding: 'utf8' }).status === 0;
const skipInventory = !existsSync(INVENTORY) ? 'no research/coverage/inventory.sqlite' : !hasPython ? 'no python3' : false;

const GIVEN = ['crabphones', 'trophy_egghunt', 'trophy_street_creator_earth', 'contraband', 'pots_cornucopia', 'midnight_sparkly', 'npc_crafty_bot'];
const NEVER = ['admin_widget', 'artifact_bee_key', 'mental_hope', 'million_craant_trophy', 'invoking_mine', 'token_of_appreciation'];
// Retired in Glitch's last inventory and named in the remake's code, refused too (Austin 2026-12-07).
const RETIRED = ['bag_moving_box', 'mental_feeling', 'note_manor_mystery', 'potion_xp', 'tree_poison'];

describe('R70: a letter takes only the no_trade classes the remake hands out', () => {
  const t = mailTable();

  it('refuses the classes nothing in the remake gives, and lets the given ones through', () => {
    for (const c of [...NEVER, ...RETIRED]) {
      assert.equal(t.refused[c], 'unobtainable', c);
      assert.ok(!t.unpriced.includes(c), c);
      assert.equal(t.base[c], undefined, `${c} has no postage: it never goes`);
    }
    for (const c of GIVEN) {
      assert.ok(t.unpriced.includes(c), c);
      assert.equal(t.refused[c], undefined, c);
    }
    // #1920 / #2173: the five Confetti Poppers (46 -> 41) and Bubbly (41 -> 40) left it when the ledger took them on.
    assert.equal(t.unpriced.length, 40);
  });

  it('names only no_trade pack classes the ledger does not carry', () => {
    const trade = JSON.parse(readFileSync(join(root, 'public/assets/content/trade-items.json'), 'utf8'));
    for (const c of [...MAIL_UNOBTAINABLE, ...MAIL_RETIRED]) {
      assert.equal(trade.untradeable[c], 'no_trade', c);
      assert.equal(trade.items[c], undefined, c);
    }
  });

  it('the site refuses them at the counter, as any class a letter may not hold', { skip: skipSite }, () => {
    const code = `foreach (['Economy', 'LedgerMath', 'WordFilter', 'CopyTags', 'LedgerGift', 'LedgerMail', 'Ledger'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      use Groddle\\Minn\\LedgerMail;
      $out = [];
      foreach (json_decode($argv[1], true) as $c) { $r = LedgerMail::sendRefusal('', ['c' => $c, 'n' => 1], 0); $out[$c] = $r === null ? null : $r[0]; }
      echo json_encode($out);`;
    const out = JSON.parse(execFileSync(PHP, ['-r', code, JSON.stringify([...NEVER, ...RETIRED, ...GIVEN])]).toString());
    for (const c of [...NEVER, ...RETIRED]) assert.equal(out[c], 'type', c);
    for (const c of GIVEN) assert.equal(out[c], null, c);
  });

  it('is in step with the inventory: every refused class is retired there', { skip: skipInventory }, () => {
    const py = `import json, sqlite3, sys
db = sqlite3.connect(sys.argv[1])
print(json.dumps({c: (db.execute("select status from entities where id = ? and kind in ('item', 'npc')", (c,)).fetchone() or [None])[0] for c in json.loads(sys.argv[2])}))`;
    const status = JSON.parse(execFileSync('python3', ['-I', '-c', py, INVENTORY, JSON.stringify([...MAIL_UNOBTAINABLE, ...MAIL_RETIRED])], { encoding: 'utf8' }));
    for (const c of [...MAIL_UNOBTAINABLE, ...MAIL_RETIRED]) assert.ok(['excluded', 'unbuilt_original', 'lost'].includes(status[c]), `${c}: ${status[c]}`);
  });

  it('nothing in the game names a refused class outside the item tables', () => {
    const tables = /\/(item-bands-data|pack-slots-data|page-art-list|sprite-feet-data|store-catalog|untradeable-data|world-art-list|stack-depth-data|sprite-hires|packed-sheets-data|item-plurals-data|item-names-data|item-floats-data|verb-sort-data|shrine-no-donate-data|data-versions|bag-names|buff-triggers|mailbox)\.js$|\/(sound-keys|recipes-skipped|craftybot-specs|buffs|trade-items)\.json$|\/items?[-.][^/]*\.json$|icon/;
    const files = execFileSync('git', ['ls-files', 'public/js', 'public/assets/content'], { cwd: root, encoding: 'utf8' })
      .split('\n').filter((f) => /\.(js|json)$/.test(f) && !tables.test('/' + f));
    const words = MAIL_UNOBTAINABLE.filter((c) => c !== 'padding'); // also a CSS word
    const named = new Set();
    // I699: the Big Toolbox quest names the Classic Axe only to say it never counts (big-toolbox.js NOT_COUNTED).
    // The Testers' Lab's news card has the ear trumpet's icon beside it: a picture, no item (3505405).
    const leftOut = new Set(['classic_axe (public/js/big-toolbox.js)', 'artifact_ear_trumpet (public/js/features/tester-lab-feature.js)']);
    // I428: every item's picture a Book's cover may show, by class id alone: read for a picture and never as an item to give.
    const pictures = 'public/js/book-pictures-data.js';
    assert.deepEqual(files.filter((f) => !/\.json$/.test(f) && readFileSync(join(root, f), 'utf8').includes("from './book-pictures-data.js") || readFileSync(join(root, f), 'utf8').includes("from '../book-pictures-data.js")), ['public/js/copy-tags.js', 'public/js/ui/book-front.js'], 'read for the Book it is on and its front, nowhere else');
    const re = new RegExp(`\\b(${words.join('|')})\\b`, 'g');
    // An icon's file (assets/sprites/icons/<class>.webp) is art, not the class: the group shrine's rows use invoking_shrine's picture.
    for (const f of files.filter((f) => f !== pictures)) for (const m of readFileSync(join(root, f), 'utf8').replace(/sprites\/icons\/[a-z0-9_]+\.webp/g, '').matchAll(re)) named.add(`${m[1]} (${f})`);
    assert.deepEqual([...named].filter((n) => !leftOut.has(n)), []);
    assert.deepEqual(readFileSync(join(root, 'public/js/features/tester-lab-feature.js'), 'utf8').match(/^.*artifact_ear_trumpet.*$/gm).filter((l) => !l.includes("src: itemIcon('artifact_ear_trumpet')")), [], 'the ear trumpet is its icon there and nothing more');
  });
});

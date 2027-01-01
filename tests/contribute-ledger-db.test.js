/**
 * The Contribute ledger kept in the site's database (Austin 2026-12-03: "New one-time gift came in. Maybe we should
 * move management of the ledger income/expenses into the database so that we can update it without a deployment").
 *
 * groddle-afternoon-site src/ContributeLedger.php holds the costs (with their price histories) and the gifts in four
 * tables; src/Contribute.php draws the page from them once the console's one-time import has run, and from
 * data.json (tools/contribute/build-data.mjs, from ledger.json) before it. src/AdminContribute.php is the console's
 * Contribute tab (console/contribute.js): import, gifts added, edited and deleted, a cost added, a new price from a
 * day (appended: past months stay as charged), a cost ended. Every change purges /contribute/ from Kinsta's page
 * cache (src/PageCache.php), which keeps a page whatever its Cache-Control says.
 *
 * The arithmetic is held to the builder's ledgerTotals here on the same data, read back from a throwaway database
 * (tests/fixtures/contribute-ledger/contribute-ledger.php) just after the import and after the console's writes.
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/contribute-ledger-db.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { ledgerTotals } from '../tools/contribute/build-data.mjs';
import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const site = (rel) => (HAS_SITE ? readFileSync(join(SITE_DIR, rel), 'utf8') : '');
const data = JSON.parse(readFileSync(join(GAME_DIR, 'public/contribute/data.json'), 'utf8'));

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
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

/** The days the totals are worked out on: the ledger's edges, and around today (the console's writes start next month). */
function days() {
  const now = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  const at = (months, day) => iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + months, day)));
  return [...new Set(['2026-10-31', '2026-11-01', '2026-11-30', '2026-12-01', '2026-12-03', iso(now), at(1, 0), at(1, 1), at(1, 2), at(2, 1), at(13, 1), '2027-11-01', '2028-02-29'])];
}

describe('the ledger tables, routes and console tab are declared (minn.json, Extension.php, AdminConsolePage.php)', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('four new tables, additive: the ledger\'s start, the costs, their price histories and the gifts (a source label, never a name)', () => {
    const tables = JSON.parse(site('minn.json')).tables;
    assert.deepEqual(tables.groddle_contribute_ledger, ['id tinyint(3) unsigned NOT NULL', 'start_on date NOT NULL', 'imported_at datetime NOT NULL', 'imported_by bigint(20) unsigned NOT NULL DEFAULT 0', 'PRIMARY KEY  (id)']);
    assert.ok(tables.groddle_contribute_costs.includes('UNIQUE KEY slug (slug)'));
    assert.ok(tables.groddle_contribute_costs.includes('ends_on date DEFAULT NULL'));
    assert.ok(tables.groddle_contribute_prices.includes('UNIQUE KEY cost_from (cost_id,from_on)'), 'one price a cost a day');
    assert.deepEqual(tables.groddle_contribute_gifts.filter((c) => !/KEY/.test(c)).map((c) => c.split(' ')[0]), ['id', 'given_on', 'source', 'cents', 'created_at', 'updated_at'], 'no column for who');
  });

  it('every route is administrators only (manage_options) and registered', () => {
    const src = site('src/AdminContribute.php');
    const routes = [...src.matchAll(/#\[Route\(Method::(\w+), self::BASE( \. '[^']+')?, policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/g)].map((m) => `${m[1]} ${m[2] ? m[2].slice(4, -1) : ''}`);
    assert.deepEqual(routes, ['Get ', 'Post /import', 'Post /gifts', 'Put /gifts/{id:\\d+}', 'Delete /gifts/{id:\\d+}', 'Post /costs', 'Post /costs/{id:\\d+}/price', 'Post /costs/{id:\\d+}/end', 'Put /monthly']);
    assert.equal((src.match(/#\[Route\(/g) || []).length, routes.length, 'no route without the capability');
    assert.match(src, /private const ADMIN = 'manage_options';/);
    assert.match(src, /private const BASE = '\/groddle\/v1\/admin\/contribute';/);
    assert.match(site('src/Extension.php'), /new AdminContribute\(\$minn\)/);
  });

  it('the console has a Contribute tab with its own address, script and styles', async () => {
    const page = site('src/AdminConsolePage.php');
    assert.match(page, /<button type="button" role="tab" id="console-tab-contribute" aria-controls="console-contribute" aria-selected="false" tabindex="-1" data-console-tab="contribute">Contribute<\/button>/);
    assert.match(page, /id="console-contribute" role="tabpanel" aria-labelledby="console-tab-contribute" data-console-tabpanel="contribute" hidden><\/div>/);
    assert.match(page, /contribute\.js\?v=" \. self::CONTRIBUTE_ASSET_KEY/);
    assert.match(page, /contribute\.css\?v=" \. self::CONTRIBUTE_ASSET_KEY/);
    const mod = await import(pathToFileURL(join(SITE_DIR, 'console/console.js')).href);
    assert.equal(mod.consolePath({ tab: 'contribute' }), '/console/contribute/');
    assert.deepEqual(mod.consoleRoute('/console/contribute/'), { tab: 'contribute', id: 0, q: '' });
    assert.equal(mod.logWords({ kind: 'contribute', player: { id: 0 }, detail: { op: 'gift_add', date: '2026-12-03', source: 'GitHub Sponsors (one time)', cents: 2000 }, delivery: 'stored' }), 'added a gift of $20 from GitHub Sponsors (one time) on 2026-12-03 to the Contribute ledger');
    assert.equal(mod.contributeLogWords({ op: 'cost_price', name: 'AI tokens', from: '2027-01-01', cents: 12550 }), 'set AI tokens to $125.50 from 2027-01-01 in the Contribute ledger');
    assert.match(site('console/contribute.css'), /\.console-tabs \[data-console-tab="contribute"\] \{ --tab-hue: var\(--cx-hue-\d\); --tab-glyph:/);
  });
});

describe('the console\'s Contribute tab script (console/contribute.js)', { skip: !HAS_SITE && 'no site repo' }, () => {
  let mod;
  before(async () => { mod = await import(pathToFileURL(join(SITE_DIR, 'console/contribute.js')).href); });

  it('reads dollars as typed into cents, and refuses what is not an amount', () => {
    assert.deepEqual(['20', '$5.50', '1,200', '0.5', ' 7 ', '0'].map(mod.dollarsToCents), [2000, 550, 120000, 50, 700, 0]);
    for (const bad of ['', 'five', '1.005', '-3', '1.2.3', '$']) assert.equal(mod.dollarsToCents(bad), null, bad);
    assert.deepEqual([2000, 550, 120000, -12500].map(mod.money), ['$20', '$5.50', '$1,200', '−$125']);
    assert.deepEqual([2000, 550].map(mod.centsToDollars), ['20', '5.50']);
  });

  it('a gift form sends the day, the source and cents, and says what is missing; it warns not to type names', () => {
    assert.deepEqual(mod.giftBody({ date: '2026-12-03', source: ' GitHub Sponsors (one time) ', amount: '20' }), { body: { date: '2026-12-03', source: 'GitHub Sponsors (one time)', cents: 2000 } });
    assert.match(mod.giftBody({ date: '', source: 'x', amount: '5' }).error, /day/);
    assert.match(mod.giftBody({ date: '2026-12-03', source: ' ', amount: '5' }).error, /where it came from/);
    assert.match(mod.giftBody({ date: '2026-12-03', source: 'x', amount: '0' }).error, /amount/);
    assert.match(mod.NO_NAMES, /never who: don't type a supporter's name/);
    assert.match(site('console/contribute.js'), /'data-ctb-no-names': '' \}, NO_NAMES/);
  });

  it('a cost in words: its price now, when it starts or ends, its history', () => {
    const c = { now: 10000, every: 'month', prices: [{ from: '2026-11-01', cents: 5000 }, { from: '2026-12-01', cents: 10000 }], ends: null };
    assert.equal(mod.costWords(c, '2026-12-03'), '$100 a month');
    assert.equal(mod.costWords({ ...c, ends: '2027-01-01' }, '2026-12-03'), '$100 a month, ends 1 Jan 2027');
    assert.equal(mod.costWords({ ...c, ends: '2027-01-01' }, '2027-01-01'), '$100 a month, ended 1 Jan 2027');
    assert.equal(mod.costWords({ ...c, prices: [{ from: '2027-01-01', cents: 600 }], now: 600 }, '2026-12-03'), '$6 a month, starts 1 Jan 2027');
    assert.equal(mod.historyWords(c.prices), '$50 from 1 Nov 2026, $100 from 1 Dec 2026');
    assert.deepEqual(['2026-12-03', '2026-11-30', '2027-01-15'].map(mod.nextFirst), ['2027-01-01', '2026-12-01', '2027-02-01']);
  });
});

describe('the ledger on a throwaway database (ContributeLedger, AdminContribute, Contribute)', { skip: skipDb }, () => {
  let r;
  const DAYS = days();
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/contribute-ledger/contribute-ledger.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public/contribute/data.json'), JSON.stringify(DAYS), db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });
  const ledgerOf = (book) => ({ ...data, ...book });

  it('before the import the page draws data.json, the tab shows it to read, and nothing can be written', () => {
    assert.equal(r.before.load, null);
    assert.equal(r.before.merged, true, 'data.json as it is');
    assert.equal(r.before.state.imported, false);
    assert.deepEqual(r.before.state.seed, { costs: data.costs.length, gifts: data.in.length });
    assert.deepEqual(r.before.state.costs.map((c) => [c.id, c.slug, c.prices]), data.costs.map((c) => [0, c.id, c.amounts]));
    assert.equal(r.before.gift.status, 409);
    assert.equal(r.before.gift.code, 'groddle_contribute_import');
  });

  it('the import seeds the tables from data.json once; a second press writes nothing', () => {
    assert.equal(r.import.status, 200);
    assert.equal(r.import.body.importedNow, true);
    assert.equal(r.import.body.imported, true);
    assert.equal(r.import.body.text, `Imported ${data.costs.length} costs and ${data.in.length} payments. The page reads the database now.`);
    assert.equal(r.importAgain.body.importedNow, false);
    assert.equal(r.importAgain.body.text, 'The ledger is already in the database: nothing was imported.');
    assert.deepEqual(r.afterImport, { start: data.start, costs: data.costs, in: data.in }, 'read back as data.json carries it');
    assert.deepEqual(r.rows, { costs: data.costs.length, prices: data.costs.reduce((n, c) => n + c.amounts.length, 0), gifts: data.in.length });
  });

  it('works out the same totals from the database as the builder does from data.json, on every day tried', () => {
    assert.deepEqual(r.totalsImported, DAYS.map((day) => ledgerTotals(data, day)));
    assert.deepEqual(r.totalsAfter, DAYS.map((day) => ledgerTotals(ledgerOf(r.after), day)), 'and after the console\'s writes');
  });

  it('gifts: added (one plain line), edited, deleted; dated from the start to today; a source, never a handle; an amount', () => {
    const msg = (k) => r.giftRefused[k].message;
    for (const k of Object.keys(r.giftRefused)) assert.equal(r.giftRefused[k].status, 400, k);
    assert.equal(msg('before start'), "A payment is dated from 2026-11-01 (the ledger's start) to today.");
    assert.equal(msg('future'), msg('before start'));
    assert.equal(msg('a handle'), 'Where it came from, never who: no names, handles or addresses.');
    assert.equal(msg('nothing'), 'An amount above $0.');
    assert.equal(msg('dollars as text'), 'An amount above $0.');
    assert.equal(r.giftAdded.status, 200);
    assert.equal(r.giftAdded.cache, 'none', 'no page cache on a test site');
    assert.deepEqual({ ...r.giftAdded.first, id: 0 }, { id: 0, date: r.today, source: 'GitHub Sponsors (one time)', cents: 1500 });
    assert.equal(r.giftAdded.text, `Added $15 from GitHub Sponsors (one time) on ${r.today}.`);
    assert.equal(r.giftAdded.totals.in, ledgerTotals(data, r.today).in + 1500);
    assert.equal(r.giftEdited.cents, 2000);
    assert.deepEqual(r.giftDeleted, { status: 200, gifts: data.in.length + 1 });
    assert.equal(r.giftMissing.status, 404);
    const mine = r.after.in.filter((g) => g.date === r.today && g.cents === 2000);
    assert.equal(mine.length, 1);
  });

  it('costs: a new price from this month or later after the last change (appended), an end, a new cost; past months never rewritten', () => {
    for (const [k, v] of Object.entries({ ...r.priceRefused, ...r.endRefused, ...r.costRefused })) assert.equal(v.status, 400, k);
    assert.match(r.priceRefused['past month'].message, /past months stay as they were charged/);
    assert.equal(r.priceRefused['not after the last'].message, `A new price starts after the last change (${r.dates.next}).`);
    assert.equal(r.endAgain.message, 'This cost has already ended.');
    assert.equal(r.priceEnded.message, 'This cost has ended.');
    assert.equal(r.costMissing.status, 404);
    const cost = (id) => r.after.costs.find((c) => c.id === id);
    assert.deepEqual(cost('hosting').amounts, [{ from: '2026-11-01', cents: 2000 }, { from: r.dates.next, cents: 2500 }], 'the history grows, the first price stays');
    assert.equal(cost('server').ends, r.dates.next);
    assert.deepEqual(cost('backups-b2'), { id: 'backups-b2', name: 'Backups (B2)', every: 'month', amounts: [{ from: r.dates.next, cents: 600 }] });
    assert.equal(r.costAdded.text, `Added Backups (B2): $6 every month from ${r.dates.next}.`);
    // What has been charged up to today is what it was before the writes.
    const was = ledgerTotals(data, r.today);
    const now = ledgerTotals(ledgerOf(r.after), r.today);
    assert.deepEqual(now.costs.filter((c) => c.id !== 'backups-b2'), was.costs);
    // Next month: hosting at $25, the server not charged, backups charged for the first time.
    const later = ledgerTotals(ledgerOf(r.after), r.dates.next).costs;
    assert.deepEqual(later.find((c) => c.id === 'hosting').charges.at(-1), { date: r.dates.next, cents: 2500 });
    assert.equal(later.find((c) => c.id === 'server').times, was.costs.find((c) => c.id === 'server').times);
    assert.deepEqual(later.find((c) => c.id === 'backups-b2').charges, [{ date: r.dates.next, cents: 600 }]);
  });

  it('the page drawn from the database shows the new gift, and the ended and later costs in words', () => {
    assert.ok(r.page.includes(`<td class="ct-date"><time datetime="${r.today}">`), 'the gift row');
    assert.match(r.page, /<td>GitHub Sponsors \(one time\)<\/td><td class="ct-num">\$20<\/td>/);
    assert.match(r.page, /Every month, on the 1st, until /, 'the server runs until its end');
    assert.match(r.page, /Every month, on the 1st, from /, 'backups start next month');
    assert.match(r.pageLater, /Every month, on the 1st; ended /);
    assert.match(r.pageLater, /<p class="tile-label">What it costs<\/p><div class="tile-num">\$131<\/div>/);
  });

  it('each change is one line in the activity log (kind contribute, player 0, the administrator)', () => {
    assert.deepEqual(r.log.map((l) => l.op), ['import', 'gift_add', 'gift_edit', 'gift_add', 'gift_delete', 'cost_price', 'cost_end', 'cost_add']);
    assert.ok(r.log.every((l) => l.kind === 'contribute' && l.player === 0 && l.admin === 1));
  });

  it('purges /contribute/ from Kinsta\'s page cache as Kinsta\'s own plugin does; nothing where there is none', () => {
    assert.deepEqual(r.cache, { here: 'none', kinsta: 'purged', 'kinsta down': 'failed' });
    assert.deepEqual(r.cacheSent, {
      method: 'POST', url: 'https://localhost/kinsta-clear-cache/v2/immediate', body: 'single%7Ccontribute=groddleafternoon.com%2Fcontribute%2F', verify: false,
      headers: ['Content-Type: application/x-www-form-urlencoded'],
    });
  });
});

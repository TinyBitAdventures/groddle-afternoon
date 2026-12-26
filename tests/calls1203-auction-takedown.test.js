/**
 * calls1203 (Austin 2026-12-02, card takedown): players can report a note listed at the Auction House
 * (notes2, site LedgerAuction::report), and the report reaches the console, but nothing there could
 * remove the listing: it took a database edit. Now a reported listing's thread in Reports shows the
 * listing and Take down (site src/AdminAuctions.php, POST groddle/v1/admin/auction_takedown,
 * administrators only, the console's REST nonce as every other write). It ends the listing as a cancel
 * does: the note goes back to its seller by mail, words and writer kept, collected the normal way; the
 * row keeps who took it down and when; the report tickets are closed; one admin action is logged. The
 * seller's letter says the listing was taken down after a report and the item is returned (never who).
 *
 * The site's half runs on a throwaway database (tests/fixtures/calls1203/auction-takedown.php).
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/calls1203-auction-takedown.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { deliveryMail } from '../public/js/auctions.js?v=25c2ab78';

const root = join(import.meta.dirname, '..');
const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');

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
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skip = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('calls1203: Take down a reported Auction House listing from the console', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/calls1203/auction-takedown.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_c1203_[0-9a-f]{8}$/);
    assert.equal(r.droppedDb, true);
  });

  it("the report's thread shows the listing as it is; no other ticket gets one", () => {
    assert.deepEqual([r.report.http, r.report2.http], [201, 201]);
    assert.deepEqual(r.threadBefore, { id: 'd000000000000001', status: 'active', title: 'Rude', body: 'Mean words', author: { id: 7, name: 'Ada' }, remake: false, seller: { id: 9, name: 'Bo' }, cost: 25, removed: null });
    assert.equal(r.threadOther, null);
  });

  it('Take down ends the listing as a cancel does, keeps who and when, closes its reports and logs it', () => {
    assert.equal(r.takedown.http, 200);
    assert.equal(r.takedown.status, 'taken_down');
    assert.deepEqual(r.takedown.closed, [1, 2]);
    assert.equal(r.takedown.text, 'The listing is down. The note goes back to Bo by mail, as a cancelled auction does. Its 2 reports are closed.');
    assert.deepEqual(r.row, { status: 'cancelled', deliver_to: 9, removed_by: 1, stamped: 1, ended: 1, later: 1 });
    assert.deepEqual(r.tickets.map((t) => [t.status, t.closed_by]), [['closed', 'admin'], ['closed', 'admin']]);
    assert.equal(r.actions.length, 1);
    assert.deepEqual([r.actions[0].admin_user_id, r.actions[0].player_user_id, r.actions[0].kind], [1, 9, 'auction_down']);
    assert.deepEqual(JSON.parse(r.actions[0].detail), { auction: 'd000000000000001', title: 'Rude', by: 'Ada', seller: 'Bo', cost: 25, tickets: [1, 2] });
    assert.equal(r.threadAfter.status, 'removed');
    assert.deepEqual(r.threadAfter.removed.by, { id: 1, name: 'Admin' });
    assert.ok(r.threadAfter.removed.at > 0);
  });

  it('only once, only on a listing still up, and nobody can report it any more', () => {
    assert.deepEqual(r.again, { http: 409, code: 'groddle_admin_auction_ended' });
    assert.deepEqual(r.sold, { http: 409, code: 'groddle_admin_auction_ended' });
    assert.deepEqual(r.gone, { http: 404, code: 'groddle_admin_auction_gone' });
    assert.deepEqual(r.bad, { http: 400, code: 'groddle_admin_no_auction' });
    assert.deepEqual(r.reportAfter, { http: 404, code: 'groddle_auction_no_note' });
    assert.deepEqual(r.texts, ['The listing is down. The note goes back to Bo by mail, as a cancelled auction does. Its 2 reports are closed.', 'That listing has already sold.']);
  });

  it('the seller gets the note back the normal way, its words and writer intact', () => {
    assert.deepEqual(r.sellerEnded[0], ['d000000000000001', 'cancelled']);
    assert.equal(r.sellerDelivery.kind, 'cancelled');
    assert.equal(r.sellerDelivery.why, 'reported', 'the delivery says why');
    assert.equal(r.ownCancel.kind, 'cancelled');
    assert.equal(r.ownCancel.why, undefined, 'a listing the seller cancelled says nothing more');
    assert.deepEqual(r.sellerDelivery.item, { c: 'note', n: 1, t: { title: 'Rude', body: 'Mean words', author: { id: 7, name: 'Ada' } } });
    assert.equal(r.early.why, 'early', 'after the delivery time, as any cancelled listing');
    assert.equal(r.collect.status, 'collected');
    assert.deepEqual(r.collect.receipt.got.items, [r.sellerDelivery.item], 'the receipt carries the words too');
  });

  it('administrators only (manage_options), like the console\'s other writes', () => {
    assert.deepEqual(r.policy, ['Cap', 'manage_options']);
  });
});

describe("calls1203: the seller's letter says the listing was taken down after a report", () => {
  it('a delivery marked reported comes with its own subject and words; no reporter named', () => {
    const d = { id: 'd000000000000001', kind: 'cancelled', why: 'reported', item: { c: 'note', n: 1 }, at: 1000 };
    const row = deliveryMail(d);
    assert.equal(row.subject, 'Your auction was taken down');
    assert.equal(row.text, 'Your auction was taken down after a report, and the item is returned to you here, courtesy of the Auction Fulfillment and Logistics Corporation.');
    assert.equal(row.auction, 'cancelled', 'the frog brings it as a cancelled auction');
    assert.deepEqual(row.attachment, { classTsid: 'note', count: 1 });
    assert.doesNotMatch(row.text, /\u2014|\bwe\b/i);
    const own = deliveryMail({ ...d, why: undefined });
    assert.equal(own.subject, 'Your cancelled auction', 'a cancel of the seller\'s own reads as before');
  });
});

describe('calls1203: the console shows the listing and Take down', { skip: skipWithoutSite }, () => {
  it('a listing still up offers Take down; one taken down says who and when', async () => {
    const mod = await import(pathToFileURL(sitePath('console/console.js')).href);
    assert.equal(mod.auctionTakeDownable({ status: 'active' }), true);
    for (const s of ['removed', 'sold', 'cancelled', 'expired']) assert.equal(mod.auctionTakeDownable({ status: s }), false, s);
    assert.match(mod.auctionReportStatus({ status: 'removed', removed: { by: { name: 'Austin' }, at: 0 }, seller: { name: 'Bo' } }), /^Taken down by Austin\. The note went back to Bo by mail\.$/);
    const src = readFileSync(sitePath('console/console.js'), 'utf8');
    assert.match(src, /api\.call\('admin\/auction_takedown', \{ method: 'POST', body: \{ id: a\.id \} \}\)/);
    assert.match(src, /case 'auction_down':/);
    assert.match(readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8'), /data-console-auction-report hidden/);
    assert.doesNotMatch(src.slice(src.indexOf('auctionTakeDownNote')).slice(0, 400), /—/, 'no em dash');
  });
});

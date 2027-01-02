/**
 * I845: a seller's few words on a shop box that sells (a Storage Display Box, a Group Hall's shop box), as an
 * auction's slip (I718). The site keeps, cleans and clears them: tests/fixtures/box-slip-i845/slip.php runs its
 * real routes on a throwaway database. The game's half (js/box-slip.js, js/home-storage.js) is checked after.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { BOX_SLIP_MAX, BOX_SLIP_TEXT, boxSlip, reportBoxSlip } from '../public/js/box-slip.js?v=e864e461';
import { sdbCheckEmpty, setSdbPrice } from '../public/js/home-storage.js?v=f7a77faa';
import { normalizeBox } from '../public/js/group-hall-social.js?v=1ee5b5b8';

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
const CLEAN = 'Picked from my <b>own</b> tree this morning';

describe('I845: the site keeps a shop box\'s slip', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/box-slip-i845/slip.php'), engine, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.droppedDb, true);
  });

  it('is one plain filtered line of 140 characters; owner and visitor read the same words, beside the item and not in it', () => {
    assert.equal(r.set.slip, 140, 'the game offers the slip only when the site says how long');
    assert.equal(r.set.boxes[0].slip, CLEAN);
    assert.deepEqual(r.shown, { uid: 4, class: 'cherry', price: 5, stock: 3, slip: CLEAN });
    assert.match(r.filtered, /^What the [^a-z]{4}$/);
    assert.equal(r.long, 140);
    assert.deepEqual(r.odd, [200, null]);
    assert.deepEqual(r.tower, [200, 'From the third floor']);
  });

  it("only the box's owner sets it, an older game's price leaves it, and a save's own words reach nobody", () => {
    assert.deepEqual(r.older, { answer: 200, slip: CLEAN });
    assert.deepEqual(r.notTheirs, [404, 'Sweet ones']);
    assert.equal(r.saveWords, false);
  });

  it('goes with the last one sold; the second buyer finds nothing, and a buy asked again leaves the next slip alone', () => {
    assert.deepEqual(r.buyTwo, [1, 'Sweet ones']);
    assert.deepEqual(r.buyLast, ['settled', null]);
    assert.equal(r.buyLate, 'gone');
    // I1217: a box just sold out is still named, for its faint picture, and its slip is gone.
    assert.deepEqual(r.soldOut, { shown: { uid: 4, class: 'cherry', price: 6, stock: 0, soldOut: true }, mine: null });
    assert.deepEqual(r.refilled, [200, null], 'filled again, it says nothing');
    assert.deepEqual(r.buyAgain, [true, 'A new batch']);
  });

  it('goes when the box is stopped, or holds another item', () => {
    assert.deepEqual(r.stopped, [null, 200, null]);
    assert.equal(r.otherItem.shown, null);
    assert.equal(r.otherItem.slip, null);
    assert.equal(r.otherItem.then.slip, undefined);
  });

  it('a report has the words the player saw, even off the box since, and never words nobody wrote', () => {
    assert.equal(r.report.status, 'reported');
    assert.equal(r.reportAgain.status, 'already');
    assert.equal(r.reportOwn.code, 'groddle_slip_own');
    assert.equal(r.reportSeen.status, 'reported');
    assert.equal(r.reportFalse.code, 'groddle_slip_gone');
    assert.equal(r.reportNone.code, 'groddle_slip_gone');
    assert.equal(r.reportBlocked.http, 403);
    assert.match(r.tickets[0], /^Reporting a seller's slip on a shop box\n[\s\S]*Ola \(#7\)[\s\S]*\nMean words\n[\s\S]*Why: rude/);
    assert.match(r.tickets[1], /\nMean words\n[\s\S]*The slip was off the box/);
  });

  it('an administrator takes off the very words shown; the sale goes on and its reports close', () => {
    assert.deepEqual(r.thread, { place: 'home:7:4', seller: { id: 7, name: 'Ola' }, item: 'Plums', slip: 'Mean words' });
    assert.equal(r.removeOther.http, 409);
    assert.deepEqual(r.remove.closed, [1, 2]);
    assert.deepEqual(r.removed, { slip: null, selling: true, price: 6, status: 'closed', action: 'slip_off' });
  });

  it("a Group Hall's shop box has one too: its stocker's, while it sells", () => {
    assert.deepEqual(r.hallEmpty, [200, null], 'an empty box keeps none');
    assert.equal(r.hallSet[1].slip, CLEAN);
    assert.deepEqual(r.hallTheirs, [403, CLEAN]);
    assert.deepEqual(r.hallOlder, [200, CLEAN]);
    assert.equal(r.hallMax, 140);
    assert.equal(r.hallReport.status, 'reported');
    assert.equal(r.hallReportOwn.code, 'groddle_slip_own');
    assert.match(r.hallTicket, /Bo \(#9\), on a Group Hall's shop/);
    assert.deepEqual(r.hallBuy, [1, true, 0, null, 'gone']);
    assert.deepEqual(r.hallGiven, [200, null], 'given away, not sold');
    assert.equal(r.hallTaken, null);
    assert.equal(r.hallLeft, null);
  });
});

describe('I845: the game', () => {
  const box = () => ({ classTsid: 'bag_furniture_sdb', display: { classTsid: 'cherry', count: 3 } });

  it("offline the box's own row keeps it while it sells", () => {
    const b = box();
    setSdbPrice(b, 5, { slip: '  From\nmy tree ' });
    assert.equal(b.slip, 'From my tree');
    setSdbPrice(b, 6);
    assert.equal(b.slip, 'From my tree', 'a new price alone leaves it');
    setSdbPrice(b, 6, { slip: '' });
    assert.equal('slip' in b, false);
    setSdbPrice(b, 6, { slip: 'x'.repeat(300) });
    assert.equal(b.slip.length, BOX_SLIP_MAX);
    setSdbPrice(b, 0, { slip: 'Still here' });
    assert.equal('slip' in b, false, 'stopped');
    setSdbPrice(b, 6, { slip: 'Again' });
    b.display.count = 0;
    sdbCheckEmpty(b);
    assert.equal('slip' in b, false, 'emptied');
  });

  it('a hall box reads its slip only while it sells', () => {
    assert.equal(normalizeBox({ uid: 1, class: 'apple', stock: 2, price: 3, slip: 'Crisp' }).slip, 'Crisp');
    assert.equal(normalizeBox({ uid: 1, class: 'apple', stock: 2, price: 0, slip: 'Crisp' }).slip, undefined);
    assert.equal(normalizeBox({ uid: 1, class: 'apple', stock: 2, price: 3 }).slip, undefined);
  });

  it("the words are marked as the seller's own; Report sends what was read", async () => {
    assert.equal(BOX_SLIP_TEXT.from, 'Slip from the seller:');
    assert.equal(boxSlip(42), '');
    let card;
    const sent = [];
    reportBoxSlip((o) => { card = o; }, { slip: 'Mean words', send: async (b) => { sent.push(b); return { status: 'reported' }; } });
    assert.equal((await card.onSend('rude')).text, BOX_SLIP_TEXT.reported);
    assert.deepEqual(sent, [{ why: 'rude', saw: 'Mean words' }]);
    reportBoxSlip((o) => { card = o; }, { slip: 'x', send: async () => { throw new Error('That slip is no longer there.'); } });
    assert.deepEqual(await card.onSend(''), { ok: false, text: 'That slip is no longer there.' });
  });

  it('player words are only ever text', () => {
    const src = readFileSync(join(root, 'public/js/box-slip.js'), 'utf8');
    assert.doesNotMatch(src, /innerHTML/);
  });
});

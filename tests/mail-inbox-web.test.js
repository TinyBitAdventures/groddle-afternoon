/**
 * The Mailbox on the website (lane mail1206, Austin 2026-12-05: "There are other in-game communications
 * channels, like the mailbox, which aren't currently wired into the /chat/ page ... It should [show]
 * in-game attachments with ability to receive them. It should operate like an inbox with ability to
 * read, open and close messages."). The site (groddle-afternoon-site, skipped without it):
 * src/MailPages.php (/chat/mail/ and /chat/mail/<id>/, Receive and Delete forms), src/MailItems.php
 * (names and pack icons), src/LedgerMail.php (read_at and deleted_at: POST mail/read and mail/delete,
 * GET mail's read and deleted, collectFor shared by the game's collect and the web's Receive,
 * unreadCount for the rail), src/CommunityPages.php (the rail's Mailbox entry), community/chat-pure.js
 * (a letter's address moves in place) and community/community.js (the rail's count follows the page).
 * The routes run on a throwaway MariaDB database (tests/fixtures/mail-inbox/mail-inbox.php) with
 * made-up players only. The game's side (the read and deleted marks both ways) is
 * tests/mail-read-sync.test.js.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HAS_SITE, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const src = (p) => readFileSync(sitePath(p), 'utf8');

describe('the Mailbox in the Community app (source)', { skip: skipWithoutSite }, async () => {
  const pure = HAS_SITE ? await import(pathToFileURL(sitePath('community/chat-pure.js')).href) : {};

  it('moves to a letter in place, like a topic: /chat/mail/<16 hex>/', () => {
    const o = 'https://groddle.test';
    assert.deepEqual(pure.chatRoute(`${o}/chat/mail/00000000000000a1/`, o), { path: '/chat/mail/00000000000000a1/', hash: '', view: 'letter', board: 'mail', letter: '00000000000000a1' });
    assert.equal(pure.chatRoute(`${o}/chat/mail/1234567890123456/`, o).view, 'letter', 'an id of digits is a letter, never a topic');
    assert.equal(pure.chatRoute(`${o}/chat/mail/`, o).view, 'board', 'the list is drawn by the server like a board');
    assert.equal(pure.chatRoute(`${o}/chat/mail/?box=sent`, o).path, '/chat/mail/?box=sent');
    assert.equal(pure.chatRoute(`${o}/chat/mail/xyz/`, o), null);
  });

  it('puts the Mailbox in the rail beside the chats, for players, with its unread count', () => {
    const pages = src('src/CommunityPages.php');
    const chats = pages.indexOf('id="cx-sec-chats"');
    const mail = pages.indexOf('MailPages::railSection(');
    const boards = pages.indexOf('id="cx-sec-boards"');
    assert.ok(chats > 0 && mail > chats && boards > mail, 'after Chats, before the boards');
    assert.match(pages, /if \(\$signed && \(\$viewer\['player'\] \?\? false\)\) \{\s*\/\/[^\n]*\n\s*\$rail \.= MailPages::railSection\(\(new LedgerMail\(\$this->minn\)\)->unreadCount\(\(int\) \$viewer\['id'\]\), \$active === MailPages::ACTIVE\);/);
    assert.match(pages, /if \(\$board === SupportPages::SLUG \|\| \$board === MailPages::SLUG\) \{\s*throw new RouteMiss\(\);/);
    const ext = src('src/Extension.php');
    assert.ok(ext.indexOf('new MailPages($minn)') > 0 && ext.indexOf('new MailPages($minn)') < ext.indexOf('new CommunityPages($minn)'), 'before the boards, so a letter is never a board');
    assert.match(pages, /public const ASSET_KEY = 'community-30';/, 'community.js and community.css changed (the Mailbox after the groups page, community-29)');
  });

  it('keeps the rail count with the page, sends Receive once, and says why Delete is off', () => {
    const js = src('community/community.js');
    assert.match(js, /const mailbox = document\.querySelector\('\.cmail\[data-mail-unread\]'\);/);
    assert.match(js, /const badge = document\.querySelector\('\[data-cx-mail-unread\]'\);/);
    assert.match(js, /const onReceive = \(\) => \{ const b = receive\.querySelector\('button'\); if \(b\) b\.disabled = true; \};/);
    assert.match(js, /line\.textContent = off\.dataset\.whyOff \|\| '';/);
  });

  it('looks like an inbox in both themes: tokens only, two views at 900 px, 44 px targets on touch', () => {
    const css = src('community/community.css');
    const block = css.slice(css.indexOf('/* Mailbox (/chat/mail/'));
    assert.ok(block.length > 1000);
    assert.doesNotMatch(block.replace(/rgba\(0, 0, 0, 0\.5\)/g, ''), /#[0-9a-f]{3,8}\b/i, 'colours from the page\'s tokens');
    assert.match(block, /@media \(max-width: 900px\) \{[\s\S]*?\.cmail\[data-mail-view="list"\] \.cmail-reader \{ display: none; \}[\s\S]*?\.cmail\[data-mail-view="letter"\] \.cmail-listcol, \.cmail\[data-mail-view="letter"\] > \.cx-head \{ display: none; \}/);
    assert.match(block, /@media \(pointer: coarse\) \{[\s\S]*?\.cx \.cmail-folder, \.cx \.cmail-back, \.cx \.cmail-close, \.cx \.cmail-primary, \.cx \.cmail-delete \{ min-height: 44px; \}/);
  });

  it('reads and writes letters only through LedgerMail, never an IM, and writes no letters', () => {
    const page = src('src/MailPages.php');
    assert.doesNotMatch(page, /im_lines|ChatHistory/);
    assert.doesNotMatch(page, /->send\(|->post\(|INSERT INTO/, 'no composing from the web (a call for Austin)');
    for (const call of ['boxFor(', 'markRead(', 'collectFor(', 'deleteFor(']) assert.ok(page.includes(call), call);
    const copy = page.slice(page.indexOf('public const COPY = ['), page.indexOf('];', page.indexOf('public const COPY = [')));
    assert.ok(copy.length > 200);
    assert.doesNotMatch(copy, /[—–]/, 'no dashes in the words (the page titles keep the site\'s "Mailbox – Community")');
    const mail = src('src/LedgerMail.php');
    assert.match(mail, /#\[Route\(Method::Post, '\/groddle\/v1\/mail\/read', policy: new Policy\(Access::SignedIn\)\)\]/);
    assert.match(mail, /#\[Route\(Method::Post, '\/groddle\/v1\/mail\/delete', policy: new Policy\(Access::SignedIn\)\)\]/);
    // Glitch's own rules, cited: mail_read with its www callback, delete only with nothing left in it.
    assert.match(mail, /inc_mail\.js mail_read 588-605/);
    assert.match(mail, /MailReadUI\.as:540-541 "You still have attachments!"/);
    assert.match(mail, /public const TEXT_ATTACHED = 'You still have attachments!';/);
  });

  it('declares read_at and deleted_at on the letters, additive, with the version moved on', () => {
    const m = JSON.parse(src('minn.json'));
    const cols = m.tables.groddle_player_mail;
    assert.ok(cols.includes('read_at datetime NULL DEFAULT NULL'));
    assert.ok(cols.includes('deleted_at datetime NULL DEFAULT NULL'));
    for (const c of ['returned_at datetime NULL DEFAULT NULL', 'collected_at datetime NULL DEFAULT NULL', 'replied_at datetime NULL DEFAULT NULL']) assert.ok(cols.includes(c), `${c} kept`);
    assert.notEqual(m.version, '0.5.87');
  });
});

// —— The routes on a throwaway database ——
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const staticRoot = join(homedir(), 'Cove/Sites/groddle.localhost/game');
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
const skipDb = skipWithoutSite
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');
// The item icons come from a built game (Cove's copy); without one the icon checks are skipped.
const hasIcons = existsSync(join(staticRoot, 'assets/sprites/icons/cherry@3x.webp'));

describe('the Mailbox and its read and deleted marks on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'fixtures/mail-inbox/mail-inbox.php'), engineDir, SITE_DIR, db.host, db.user, db.pass, hasIcons ? staticRoot : ''], { timeout: 120000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_mail_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('shows a signed-out reader the sign-in links and nobody\'s mail', () => {
    assert.equal(r.signedOut.status, 200, r.signedOut.error);
    assert.equal(r.signedOut.links, true);
    assert.deepEqual(r.signedOut.shown, []);
  });

  it('puts the Mailbox beside the chats with the unread count, the same the list shows', () => {
    assert.equal(r.rail.status, 200, r.rail.error);
    assert.deepEqual(r.rail.sections, ['channels', 'chats', 'mail', 'boards', 'support', 'buddies']);
    assert.equal(r.rail.link, true);
    assert.equal(r.rail.badge, '5', 'a letter that came back counts at once (returns swept first)');
    assert.equal(r.list.badge, '5');
    assert.equal(r.list.dataUnread, 5);
  });

  it('lists what has arrived, newest first, unread bold; not a letter on its way, not a plain letter from someone blocked', () => {
    const id = r.ids;
    assert.equal(r.list.status, 200, r.list.error);
    assert.deepEqual(r.list.shown, [id.returned, id.parcel, id.system, id.digits, id.plain]);
    assert.deepEqual(r.list.unreadRows, r.list.shown);
    assert.ok(!r.list.shown.includes(id.early) && !r.list.shown.includes(id.blocked));
    assert.equal(r.list.view, 'list');
    assert.equal(r.list.pick, true, 'the reading pane waits for a letter');
    assert.equal(r.list.currantChip, true);
    if (hasIcons) assert.equal(r.list.cherryChip, true, 'the item\'s pack icon and its count');
    assert.equal(r.list.systemRow, true, 'a letter from nobody: Groddle Afternoon and its subject (G570)');
    assert.equal(r.list.returnedRow, true, 'from the Post, "Your letter came back"');
    assert.equal(r.list.noForms, true);
  });

  it('gives the game a read mark on each letter in the box, never on a Sent copy of a letter to someone else', () => {
    assert.equal(r.get.status, 200, r.get.error);
    assert.ok(r.get.letters.every((l) => l.read === false));
    assert.deepEqual(r.get.sent.find((l) => l.id === r.ids.beas), { id: r.ids.beas, box: 'sent', hasRead: false }, 'Glitch had no read receipts');
    assert.deepEqual(r.get.deleted, []);
    assert.deepEqual(r.returnedRow, { deliver_to: 910, status: 'returned', read_at: null, deleted_at: null, collected_at: null }, 'a letter back from the Post starts unread for its sender');
  });

  it('opens a letter: read here and for the game, the count follows, Back and Close, no Receive with nothing in it', () => {
    const o = r.openPlain;
    assert.equal(o.status, 200, o.error);
    assert.equal(o.view, 'letter');
    assert.equal(o.title, 'Delivered message', 'the game\'s reader title (mailTitle)');
    assert.equal(o.from, true);
    assert.equal(o.words, true, 'its words with their line breaks');
    assert.equal(o.replyHint, true);
    assert.equal(o.delete, true);
    assert.equal(o.noReceive, true);
    assert.equal(o.close, 2, 'Close in the bar and at the foot');
    assert.equal(o.back, true);
    assert.equal(o.current, true);
    assert.equal(o.railCurrent, true);
    assert.equal(o.dataUnread, 4);
    assert.equal(o.badge, '4');
    assert.ok(o.row.read_at);
    assert.deepEqual(r.afterOpen, [r.ids.plain], 'GET says read');
    assert.equal(r.allDigits.status, 200, 'an id of digits is a letter, never a board topic');
    assert.ok(r.allDigits.row.read_at);
  });

  it('takes the game\'s read marks for letters in the box that have arrived, and nothing else', () => {
    assert.equal(r.gameRead.status, 200);
    assert.deepEqual(r.gameRead.read, [r.ids.system]);
    assert.equal(r.gameRead.unread, 2);
    assert.equal(r.gameRead.early, null, 'not here yet');
    assert.equal(r.gameRead.beas, null, 'someone else\'s letter stays unread for them');
    assert.deepEqual(r.badIds, { notList: 400, badId: 400, empty: 400, tooMany: 400, deleteNotList: 400 });
  });

  it('keeps another player\'s letters theirs: missing, never collected or deleted for someone else', () => {
    assert.equal(r.notMine.open, 404);
    assert.equal(r.notMine.beaOpensHerSent, 200, 'the sender sees her own Sent copy');
    assert.equal(r.notMine.receive, 404);
    assert.equal(r.notMine.delete, 404);
    assert.equal(r.notMine.row.collected_at, null);
    assert.equal(r.notMine.row.deleted_at, null);
    assert.deepEqual(r.beaSees, [{ id: r.ids.beas, box: 'in', read: false }]);
  });

  it('shows a parcel with Receive and the magic rock\'s promise, and refuses Delete while it holds things', () => {
    const p = r.parcel;
    assert.equal(p.status, 200, p.error);
    assert.equal(p.receiveForm, true);
    if (hasIcons) assert.equal(p.thing, true);
    assert.equal(p.coin, true);
    assert.equal(p.waiting, true);
    assert.equal(p.room, true);
    assert.equal(p.deleteOff, true);
    assert.equal(p.noDeleteForm, true);
    assert.equal(r.deleteHeld.status, 409);
    assert.deepEqual(r.deleteHeld.said, ['You still have attachments!']);
    assert.equal(r.deleteHeld.row.deleted_at, null);
    assert.deepEqual(r.gameDeleteHeld.deleted, []);
    assert.deepEqual(r.gameDeleteHeld.refused, [{ id: r.ids.parcel, why: 'attached', text: 'You still have attachments!' }]);
    assert.equal(r.noNonce.status, 403);
    assert.equal(r.noNonce.row.collected_at, null);
  });

  it('receives once, in the game\'s words, whoever asks first: the web, the game, the web again', () => {
    const x = r.received;
    assert.equal(x.status, 303, x.error);
    assert.equal(x.location, `/chat/mail/${r.ids.parcel}/?said=received`);
    assert.deepEqual(x.said, ['Received 3 Cherries and 25 currants. It reaches your pack in the game within a few minutes, or when you next play.']);
    assert.equal(x.collected, true);
    assert.equal(x.deleteNow, true, 'Delete once nothing is left in it');
    assert.deepEqual(x.gained, { currants: 25, cherry: 3 });
    assert.equal(x.trades, 1);
    assert.deepEqual(r.gameAgain, { status: 'done', op: `mail-${r.ids.parcel}-c`, got: { items: [{ c: 'cherry', n: 3 }], currants: 25 }, trades: 1, ledger: true });
    assert.equal(r.webAgain.location, `/chat/mail/${r.ids.parcel}/?said=done`);
    assert.deepEqual(r.webAgain.said, ['There is nothing left to receive.']);
    assert.equal(r.webAgain.ledger, true);
    assert.deepEqual(r.neverTwice, { status: 'collected', trades: 1, ledger: true }, 'the move is recorded once under its op');
    assert.equal(r.receiptListed, true, 'the game applies the receipt once from GET (the trade slice\'s applied list)');
  });

  it('says a letter on its way is on its way, and does not show it', () => {
    assert.equal(r.early.status, 303);
    assert.equal(r.early.location, '/chat/mail/?said=early');
    assert.equal(r.early.open, 404);
    assert.deepEqual(r.early.said, ['That letter is still on its way.']);
  });

  it('shows a letter that came back from the Post with its words, and gives its things back', () => {
    assert.equal(r.returned.status, 200);
    assert.equal(r.returned.from, true);
    assert.equal(r.returned.why, true);
    assert.equal(r.returned.quote, true);
    assert.equal(r.returned.noReplyHint, true);
    assert.equal(r.returned.receive, `/chat/mail/${r.ids.returned}/?said=received`);
  });

  it('deletes here or in the game once nothing is left in it; the game hears of it from GET', () => {
    const d = r.deleted;
    assert.deepEqual(d.web, { status: 303, location: '/chat/mail/?said=deleted' });
    assert.deepEqual(d.game.deleted, [r.ids.plain]);
    assert.deepEqual(d.game.refused, []);
    assert.ok(d.rows.parcel.deleted_at && d.rows.plain.deleted_at);
    assert.equal(d.rows.beas.deleted_at, null, 'only the receiver deletes');
    assert.deepEqual(d.getLetters, [r.ids.digits, r.ids.system, r.ids.returned]);
    assert.deepEqual([...d.getDeleted].sort(), [r.ids.plain, r.ids.parcel].sort());
    assert.deepEqual(d.list, [r.ids.returned, r.ids.system, r.ids.digits]);
    assert.deepEqual(d.said, ['Letter deleted.']);
    assert.equal(d.openDeleted, 404);
  });

  it('keeps a Sent folder of your letters, with nothing to receive or delete and no read mark', () => {
    assert.equal(r.sent.status, 200);
    assert.deepEqual(r.sent.shown, [r.ids.beas, r.ids.returned]);
    assert.equal(r.sent.to, true);
    assert.equal(r.sent.current, true);
    assert.deepEqual(r.sentOpen, { status: 200, to: true, noForms: true, readBea: true });
  });

  it('ends on an empty Inbox in the game\'s words, the count at nought', () => {
    assert.deepEqual(r.empty, { shown: [], words: true, badge: '0', count: 0 });
  });
});

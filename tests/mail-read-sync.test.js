/**
 * Read and deleted, the same in the game, on the website's Mailbox and on the phone (lane mail1206,
 * Austin 2026-12-05). The site keeps each letter's read and deleted marks (groddle-afternoon-site
 * src/LedgerMail.php read_at and deleted_at; its routes are tests/mail-inbox-web.test.js). The game takes
 * them on each sync (js/mail-marks.js siteMarks, applySiteMarks) and sends its own back (marksToSend:
 * POST mail/read and mail/delete, js/minn-account.js markMailRead and deleteMail), as Glitch told its
 * website each time a letter was read (inc_mail.js mail_read 588-605). The phone's inbox honours them
 * too (js/phone/companion-data.js mergePlayerMail).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { page } from './social-fake-dom.js';
import { letterRow, sentRow } from '../public/js/player-mail.js?v=6d9c2237';
import { applySiteMarks, marksToSend, PLAYER_MAIL_MARK_MAX, siteMarks } from '../public/js/mail-marks.js?v=7f1b68bd';
import { mergePlayerMail } from '../public/js/phone/companion-data.js?v=adea6ad2';
import { createInventory } from '../public/js/inventory.js?v=a765eb41';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const A = '00000000000000a1';
const B = '00000000000000b2';
const C = '00000000000000c3';
const D = '00000000000000d4';
const now = Date.now();
const letter = (id, more = {}) => ({ id, box: 'in', from: { id: 7, name: 'Ada' }, text: `Letter ${id}`, at: now - 60_000, sent: now - 60_000, ...more });

describe('the site\'s marks and the save\'s rows (pure)', () => {
  it('reads the site\'s answer: letters in the box, those read, and those deleted; ids checked', () => {
    const m = siteMarks({
      letters: [letter(A, { read: true }), letter(B), letter(C, { box: 'returned', read: true }), { id: 'nothex', box: 'in', read: true }, letter(D, { box: 'sent', read: true })],
      deleted: [D, 'x', 5],
    });
    assert.deepEqual([...m.listed], [A, B, C]);
    assert.deepEqual([...m.read], [A, C]);
    assert.deepEqual([...m.deleted], [D]);
    assert.deepEqual([...siteMarks(null).listed], []);
  });

  it('takes a letter read on the website as read when it first arrives in the save', () => {
    assert.equal(letterRow(letter(A, { read: true })).read, true);
    assert.equal(letterRow(letter(A)).read, undefined, 'unread stays the mailbox\'s default');
  });

  it('marks rows read or deleted from the site, never a letter you sent, and counts what changed', () => {
    const rows = [letterRow(letter(A)), letterRow(letter(B)), letterRow(letter(C, { item: { c: 'cherry', n: 3 }, collected: true })), sentRow({ id: D, to: { id: 9, name: 'Bo' }, text: 'Mine', sent: now })];
    const marks = { listed: new Set([A, B, C]), read: new Set([A, D]), deleted: new Set([C, D]) };
    assert.equal(applySiteMarks(rows, marks), 2);
    assert.deepEqual(rows.map((r) => [r.playerMail, Boolean(r.read), Boolean(r.deleted)]), [[A, true, false], [B, false, false], [C, true, true], [D, true, false]]);
    assert.equal(applySiteMarks(rows, marks), 0, 'once');
  });

  it('sends what only the save knows: read here, deleted here with nothing left; never refused ids or ones the site does not list', () => {
    const rows = [
      { ...letterRow(letter(A)), read: true },
      letterRow(letter(B)),
      { ...letterRow(letter(C)), deleted: true, read: true },
      { ...letterRow(letter(D, { item: { c: 'cherry', n: 3 } })), deleted: true },
      { ...letterRow(letter('00000000000000e5')), read: true },
      { ...sentRow({ id: '00000000000000f6', to: { id: 9 }, text: 'x', sent: now }) },
    ];
    const marks = { listed: new Set([A, B, C, D, '00000000000000f6']), read: new Set(), deleted: new Set() };
    assert.deepEqual(marksToSend(rows, marks), { read: [A], delete: [C] }, 'a parcel with things waiting is not deleted at the site; e5 is not the site\'s');
    assert.deepEqual(marksToSend(rows, { ...marks, read: new Set([A]) }), { read: [], delete: [C] }, 'already read there');
    assert.deepEqual(marksToSend(rows, marks, new Set([A, C])), { read: [], delete: [] });
    const many = Array.from({ length: PLAYER_MAIL_MARK_MAX + 20 }, (_, i) => ({ ...letterRow(letter(i.toString(16).padStart(16, '0'))), read: true }));
    assert.equal(marksToSend(many, { listed: new Set(many.map((r) => r.playerMail)), read: new Set(), deleted: new Set() }).read.length, PLAYER_MAIL_MARK_MAX);
  });
});

describe('the phone\'s inbox follows the marks', () => {
  it('drops a letter deleted elsewhere, and shows read what was read elsewhere', () => {
    const rows = [
      { id: `pm-${A}`, playerMail: A, unread: true, at: now - 5000 },
      { id: `pm-${B}`, playerMail: B, unread: true, at: now - 4000 },
      { id: 'm-1', playerMail: null, unread: true, at: now - 3000 },
    ];
    const out = mergePlayerMail(rows, { letters: [letter(A, { read: true }), letter(C, { read: true }), letter(D)], deleted: [B] }, now, new Set());
    const by = Object.fromEntries(out.map((r) => [r.id, r.unread]));
    assert.deepEqual(by, { [`pm-${A}`]: false, 'm-1': true, [`pm-${C}`]: false, [`pm-${D}`]: true });
    assert.equal(rows[0].unread, true, 'the save\'s rows are copied, never changed');
  });
});

describe('the game\'s mailbox and the site, both ways (the feature on a fake site)', () => {
  let saved = {};
  const calls = [];
  let answer = { letters: [], sent: [], receipts: [], deleted: [] };
  before(() => {
    saved = { document: globalThis.document, fetch: globalThis.fetch, boot: globalThis.GRODDLE_MP_BOOT, mail: globalThis.groddlePlayerMail };
    globalThis.document = page().doc;
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url, init = {}) => {
      const path = String(url).replace(/^.*\/wp-json\/groddle\/v1\//, '');
      const body = init.body ? JSON.parse(init.body) : null;
      calls.push({ path, method: init.method || 'GET', body });
      let out = { gifts: [], letters: [], sent: [], receipts: [] };
      if (path.startsWith('mail') && (init.method || 'GET') === 'GET') out = answer;
      if (path === 'mail/read') out = { status: 'read', read: body.ids.filter((id) => id !== B), unread: 0 };
      if (path === 'mail/delete') out = { status: 'deleted', deleted: body.ids, refused: [], unread: 0 };
      return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
    };
  });
  after(() => {
    globalThis.document = saved.document;
    globalThis.fetch = saved.fetch;
    globalThis.GRODDLE_MP_BOOT = saved.boot;
    globalThis.groddlePlayerMail = saved.mail;
  });

  it('takes the website\'s read and delete into the mailbox, then sends the game\'s own back once', async () => {
    const rows = [];
    let redraws = 0;
    const engine = {
      mode: 'multiplayer', started: true, inv: createInventory(), pc: { currants: 0 },
      mailMessages: () => rows,
      deliverMail: (row) => { rows.push({ ...row, read: row.read === true }); return row; },
      recordSentMail: (row) => { rows.push(row); return row; },
      mailMarksChanged: () => { redraws += 1; },
      query: () => true, save() {}, setData() {}, toast() {}, pushActivity() {}, playSound() {}, updateHud() {}, refreshPack() {},
    };
    const { playerMailFeature } = await import('../public/js/features/player-mail-feature.js?fresh=mail1206sync');
    playerMailFeature.init(engine);
    // First look: three letters; one already read on the website.
    answer = { letters: [letter(A), letter(B), letter(C, { read: true })], sent: [], receipts: [], deleted: [], now };
    playerMailFeature.onTick(16, 0, engine);
    const session = globalThis.groddlePlayerMail;
    await session.sync();
    assert.deepEqual(rows.map((r) => [r.playerMail, r.read]), [[A, false], [B, false], [C, true]]);
    // The player opens A and B in the game: the next look at the marks sends them, A taken, B not (asked no more).
    rows[0].read = true;
    rows[1].read = true;
    calls.length = 0;
    session.tick(Date.now() + 4000);
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(calls.filter((c) => c.path === 'mail/read').map((c) => c.body.ids), [[A, B]]);
    session.tick(Date.now() + 8000);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(calls.filter((c) => c.path === 'mail/read').length, 1, 'A is read at the site now, B was refused: nothing to send again');
    // On the website the player deletes C (read, nothing in it): the next sync takes it out of the game's mailbox.
    answer = { letters: [letter(A, { read: true }), letter(B)], sent: [], receipts: [], deleted: [C], now };
    calls.length = 0;
    await session.sync();
    assert.equal(rows[2].deleted, true);
    assert.equal(redraws, 1, 'the badge and an open mailbox redraw');
    assert.equal(calls.filter((c) => c.path.startsWith('mail/')).length, 0, 'nothing new to send');
    // The player deletes A in the game: the site hears of it.
    rows[0].deleted = true;
    session.tick(Date.now() + 12_000);
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(calls.filter((c) => c.path === 'mail/delete').map((c) => c.body.ids), [[A]]);
  });

  it('wires the redraw, the account calls and the return to the tab', () => {
    const game = read('public/game.js');
    assert.match(game, /mailMarksChanged\(\) \{\s*updateHomeChrome\(\);\s*if \(isMailboxOpen\(\) && !mailboxComposeReplyTo\) renderMailboxPanel\(\);\s*savePlayerState\(\);/);
    const account = read('public/js/minn-account.js');
    assert.match(account, /async markMailRead\(ids\) \{\s*return buddyCall\('Marking your mail read', 'mail\/read', \{ method: 'POST', body: \{ ids \} \}\);/);
    assert.match(account, /async deleteMail\(ids\) \{\s*return buddyCall\('Deleting your mail', 'mail\/delete', \{ method: 'POST', body: \{ ids \} \}\);/);
    const feature = read('public/js/features/player-mail-feature.js');
    assert.match(feature, /document\.addEventListener\('visibilitychange', \(\) => \{\s*if \(document\.visibilityState === 'visible' && Date\.now\(\) - syncedAt > SYNC_ON_SHOW_MS\) sync\(\);/);
    assert.match(feature, /marks = siteMarks\(d\);\s*if \(applySiteMarks\(engine\.mailMessages\?\.\(\) \|\| \[\], marks\)\) engine\.mailMarksChanged\?\.\(\);\s*sendMarks\(\);/);
  });
});

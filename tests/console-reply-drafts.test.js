/**
 * The reply that goes out with a release, seen and changed on its report in the console first (Austin 2026-12-27; W190):
 * groddle-afternoon-site src/TicketDrafts.php, the draft routes of src/AdminTickets.php and the reply box of
 * console/console.js. The routes run on a throwaway MariaDB database (tests/fixtures/console-reports/reply-drafts.php).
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

describe('the words on the reply box and the list', { skip: skipWithoutSite }, async () => {
  const mod = HAS_SITE ? await import(pathToFileURL(sitePath('console/console.js')).href) : {};
  const d = { message: 'Hi', email: true, hold: false, closes: [7, 9], release: 'v0.128.0', rev: 1, wroteSince: false };
  it('says when it goes out, and what it closes', () => {
    assert.deepEqual(mod.draftWordsFor(null), { title: 'Reply', note: '', send: '' });
    assert.deepEqual(mod.draftWordsFor(d, { id: 7 }), { title: 'Goes out with v0.128.0', note: 'Sending it closes this report and #9.', send: 'Send now' });
    assert.equal(mod.draftWordsFor({ ...d, release: '', closes: [9] }, { id: 7 }).title, 'Goes out with the next release');
    assert.equal(mod.draftWordsFor({ ...d, closes: [9] }, { id: 7 }).note, 'Sending it closes #9.');
    assert.equal(mod.draftWordsFor({ ...d, closes: [] }, { id: 7 }).note, '');
    assert.deepEqual([mod.draftWordsFor({ ...d, hold: true, closes: [] }).title, mod.draftWordsFor({ ...d, hold: true, closes: [] }).note], ['Draft, held back', 'The release leaves it out.']);
    assert.match(mod.draftWordsFor({ ...d, wroteSince: true }, { id: 7 }).note, /^They have written since/);
    assert.equal(mod.draftWordsFor({ ...d, email: false }).send, 'Send now, no email');
  });
  it('marks the rows', () => {
    assert.equal(mod.draftChip({}), null);
    assert.equal(mod.draftChip({ draft: { hold: false } }).kind, 'ready');
    assert.equal(mod.draftChip({ draft: { hold: true } }).kind, 'hold');
    assert.equal(mod.draftChip({ draft: { hold: true, wroteSince: true } }).kind, 'since');
    assert.deepEqual(mod.draftChip({ coveredBy: 12 }), { text: 'Answered by #12', kind: 'covered' });
  });
  it('every draft route is the administrators\' alone', () => {
    const php = readFileSync(sitePath('src/AdminTickets.php'), 'utf8');
    const routes = [...php.matchAll(/#\[Route\((.*draft.*)\)\]/g)].map((m) => m[1]);
    assert.equal(routes.length, 4);
    for (const x of routes) assert.match(x, /policy: new Policy\(Access::Cap, self::ADMIN\)/);
  });
  it('nothing a player can ask for reads a draft', () => {
    for (const f of ['src/Tickets.php', 'src/TicketPictures.php', 'src/Notifications.php']) assert.doesNotMatch(readFileSync(sitePath(f), 'utf8'), /TicketDrafts|groddle_ticket_drafts/, f);
  });
});

const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) { const [host, user, ...pass] = env.split(/\s+/); return { host, user, pass: pass.join(' ') }; }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  return def('DB_HOST') && def('DB_USER') ? { host: def('DB_HOST'), user: def('DB_USER'), pass: def('DB_PASSWORD') || '' } : null;
}
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = skipWithoutSite || phpSkip('mysqli') || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)') || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the routes on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => { r = JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'fixtures/console-reports/reply-drafts.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 120000 }).toString()); });
  it('ran on its own database and dropped it', () => { assert.equal(r.error, undefined, r.error); assert.equal(r.dropped, true); });
  it('an agent writes one; the thread, the list, the count and the covered report show it', () => {
    assert.equal(r.make.status, 200);
    assert.deepEqual([r.make.body.draft.message, r.make.body.draft.rev, r.make.body.draft.editedAt, r.make.body.draft.email, r.make.body.draft.hold], ['Hi Ada, fixed.\n\nAustin', 1, null, true, false]);
    assert.deepEqual(r.make.body.draft.closes, [r.ids.a, r.ids.b]);
    assert.equal(r.thread.draft.message, 'Hi Ada, fixed.\n\nAustin');
    assert.equal(r.covered.coveredBy, r.ids.a);
    assert.equal(r.covered.draft, null);
    assert.deepEqual(r.list.ids, [r.ids.a]);
    assert.equal(r.list.counts.drafts, 1);
    assert.equal(r.list.first.draft.line, 'Hi Ada, fixed. Austin');
    assert.deepEqual(r.allCovered, { [r.ids.b]: r.ids.a });
  });
  it('refuses what it should', () => {
    for (const [k, code] of Object.entries({ empty: 'groddle_ticket_empty', foreign: 'groddle_draft_closes', nonsense: 'groddle_draft_closes', release: 'groddle_draft_release' })) assert.equal(r.refused[k].code, code, k);
  });
  it('an administrator\'s words are never written over by an agent that has not read them', () => {
    assert.equal(r.edit.body.draft.message, 'Hi Ada! Fixed.');
    assert.notEqual(r.edit.body.draft.editedAt, null);
    assert.deepEqual(r.edit.body.draft.closes, [r.ids.a, r.ids.b], 'left out: stays');
    assert.deepEqual([r.agentOver.status, r.agentOver.code, r.agentOver.now], [409, 'groddle_draft_edited', 'Hi Ada! Fixed.']);
    assert.equal(r.agentCloses.status, 200, 'what it closes may still change');
    assert.equal(r.agentCloses.body.draft.message, 'Hi Ada! Fixed.');
    assert.equal(r.agentRead.status, 200, 'with the rev it read');
    assert.notEqual(r.agentRead.body.draft.editedAt, null, 'and it stays marked');
    assert.deepEqual([r.stale.status, r.stale.code], [409, 'groddle_draft_moved']);
  });
  it('the release leaves out one held back, and one the player has written after', () => {
    assert.deepEqual([r.held.status, r.held.code], [409, 'groddle_draft_held']);
    assert.deepEqual([r.since.status, r.since.code], [409, 'groddle_draft_since']);
    assert.equal(r.sinceThread.wroteSince, true);
  });
  it('sends once, as it stands, and closes what it answers but not what was written in since', () => {
    assert.equal(r.send.status, 200);
    assert.equal(r.send.body.delivery, 'note');
    assert.equal(r.send.body.messages.at(-1).body, 'Hi Ada, all of it is fixed.');
    assert.equal(r.send.body.ticket.status, 'closed');
    assert.equal(r.send.body.draft, null);
    assert.deepEqual(r.send.body.left, [r.ids.c]);
    assert.deepEqual(r.statuses, { a: 'closed', b: 'closed', c: 'open' });
    assert.deepEqual([r.again.status, r.again.code], [404, 'groddle_draft_gone']);
    assert.equal(r.adminMessages, 1);
  });
  it('a reply sent the usual way takes the draft with it; discarding sends nothing; a late save makes nothing', () => {
    assert.equal(r.plain.draft, null);
    assert.equal(r.dropped2.text, 'Draft discarded. Nothing was sent.');
    assert.deepEqual([r.late.status, r.late.code], [409, 'groddle_draft_gone']);
    assert.equal(r.left, 0);
  });
});

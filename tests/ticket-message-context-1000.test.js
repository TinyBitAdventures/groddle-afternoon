/**
 * #1000 follow-up (2026-12-06): the report's device and graphics line went with the report only, so a reply
 * written after a graphics card reset, or from another device, read as the first message's device in the
 * console. Now each player message keeps what the game knew when it was written (groddle-afternoon-site
 * TicketStore MESSAGES.context, schema 0.5.88): the game sends its context with every reply (js/reports.js
 * reply, js/ui/reports-sheet.js), the website's reply says it came from the website, and the console's
 * admin/tickets/{id} carries each message's "context" and shows its line under the words. Old messages stay
 * readable: the first reads the report's own context, later ones none. The player's thread is unchanged.
 * Run: node --test tests/ticket-message-context-1000.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { createReportsApi } from '../public/js/reports.js?v=4d1bce20';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const site = (p) => readFileSync(sitePath(p), 'utf8');

describe('the game sends its context with each reply', () => {
  it('reports.js reply: the context in the body when given, none for an older caller', async () => {
    const sent = [];
    const fetch = async (url, init) => {
      sent.push(JSON.parse(init.body || '{}'));
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ ticket: {}, messages: [] }) };
    };
    const api = createReportsApi({ baseUri: 'https://groddle.test/play/', fetch });
    await api.reply(3, 'It came back', null, { gpu: 'webgpu · restores 1', screen: '1440x900' });
    await api.reply(3, 'No context');
    await api.reply(3, 'Not an object', null, 'gpu');
    assert.deepEqual(sent[0], { message: 'It came back', context: { gpu: 'webgpu · restores 1', screen: '1440x900' } });
    assert.deepEqual(sent[1], { message: 'No context' });
    assert.deepEqual(sent[2], { message: 'Not an object' });
  });

  it('the Reports sheet sends context() with the reply, and again when it resends without the pictures', () => {
    const sheet = read('public/js/ui/reports-sheet.js');
    assert.match(sheet, /try \{ ctx = context\(\); \} catch \{ ctx = null; \}/);
    // 2026-12-07 (picsfree): the progress line while a long list goes in several requests rides along.
    assert.match(sheet, /api\.reply\(ticket\.id, message\.slice\(0, REPORT_MAX\), pic, ctx, \{ onPictures: /);
    assert.match(sheet, /api\.reply\(ticket\.id, message\.slice\(0, REPORT_MAX\), null, ctx\)/);
  });
});

describe('the site keeps it per message', { skip: skipWithoutSite }, () => {
  it('schema: a nullable column on the messages, added (old rows NULL), the schema version moved on', () => {
    const m = JSON.parse(site('minn.json'));
    assert.ok(m.tables.groddle_ticket_messages.includes('context text NULL DEFAULT NULL'));
    assert.ok(m.tables.groddle_tickets.includes('context text NOT NULL'), 'the report\'s own stays');
    const [a, b, c] = m.version.split('.').map(Number);
    assert.ok(a > 0 || b > 5 || (b === 5 && c >= 88), m.version);
  });

  it('the website\'s reply says so; the console shows each message\'s own line', async () => {
    assert.match(site('src/SupportPages.php'), /\$context = \['from' => 'website'\] \+ BugReports::context\(\['page' => self::BASE \. \$id \. '\/', 'agent' =>[^\n]*\n[^\n]*replyFor\([^\n]*, \$files, \$context\);/);
    assert.match(site('console/console.js'), /replyFiles\(m\),\n\s*messageContext\(m\),/);
    const mod = await import(pathToFileURL(sitePath('console/console.js')).href);
    assert.equal(mod.messageDeviceLine({ gpu: 'webgpu · restores 1', screen: '1440x900', build: 'b2', agent: 'Test/1' }), 'webgpu · restores 1 · 1440x900 · b2');
    assert.equal(mod.messageDeviceLine({ from: 'website', agent: 'Firefox/150' }), 'Website · Firefox/150');
    assert.equal(mod.messageDeviceLine({ agent: 'Test/1' }), 'Test/1', 'an older game\'s report with no graphics line');
    assert.equal(mod.messageDeviceLine(null), '');
    assert.deepEqual(mod.contextRows({ gpu: 'webgl · restores 0', screen: '800x600' }), [['Screen', '800x600'], ['Graphics', 'webgl · restores 0']]);
  });
});

// —— The rules on a throwaway database ——
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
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

describe('each message\'s context on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'fixtures/ticket-message-context/ticket-message-context.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });
  const gpu = (m) => m.context?.gpu ?? null;

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.match(r.db, /^test_groddle_msgctx_[0-9a-f]{8}$/);
    assert.equal(r.dropped, true);
  });

  it('the report\'s first message and each reply keep their own line; none came, none is kept', () => {
    assert.equal(r.reply.status, 200);
    const [first, reply, older, odd, admin] = r.stored;
    assert.match(first, /restores 0/);
    assert.doesNotMatch(first, /unknown/, 'only the known keys');
    assert.match(reply, /restores 1/);
    assert.deepEqual([older, odd, admin], [null, null, null]);
  });

  it('the console reads each message\'s own; the thread\'s context stays the report\'s', () => {
    assert.equal(r.admin.status, 200);
    assert.equal(r.admin.context.gpu, 'webgpu · max texture 8192 · restores 0 · probe ok');
    assert.deepEqual(r.admin.messages.map(gpu), ['webgpu · max texture 8192 · restores 0 · probe ok', 'webgpu · max texture 8192 · restores 1 · probe ok', null, null, null]);
    assert.equal(r.admin.messages[1].context.build, 'b2');
    assert.deepEqual(r.admin.messages[1].context.errors, ['one']);
    assert.ok(r.admin.messages.every((m) => m.hasKey), 'every message says, null when none');
  });

  it('old reports stay readable: the first message reads the report\'s, later ones none', () => {
    assert.equal(r.adminOld.status, 200);
    assert.deepEqual(r.adminOld.messages.map((m) => m.context), [{ gpu: 'webgl · restores 0', screen: '800x600' }, null]);
  });

  it('the player\'s own thread is as before: no context on the messages', () => {
    assert.ok(r.player.messages.length === 5 && r.player.messages.every((m) => !m.hasKey));
  });
});

/**
 * W515 (Austin 2027-01-01): "I click on this top notification I would expect it to highlight the proper
 * conversation. It currently doesn't. I have to go digging into history to find it." A mention, a reply
 * to your line and an IM each open /chat/ at the very message, lit for a moment, however far back it is.
 *
 * Opt-in on the local site (two throwaway players, deleted again): GRODDLE_LIVE=1 node --test tests/chat-notice-line-w515.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const src = (f) => readFileSync(sitePath(f), 'utf8');
const O = 'https://groddle.localhost';

describe('a notification knows its line', { skip: skipWithoutSite }, () => {
  it('an address names a line, a thread, or a reply in a thread', async () => {
    const { lineHash } = await import(pathToFileURL(sitePath('community/chat-pure.js')).href);
    assert.deepEqual(lineHash('#l12'), { line: 12 });
    assert.deepEqual(lineHash('#t12'), { thread: 12 });
    assert.deepEqual(lineHash('#t12-15'), { thread: 12, reply: 15 });
    for (const bad of ['#l12-15', '#t12-', '#t0', '#t1-0', '#x1', '', null]) assert.deepEqual(lineHash(bad), {});
  });

  it('a mention, a thread reply and an IM all carry it', () => {
    const php = src('src/Notifications.php');
    assert.match(php, /#t\{\$x\['lid'\]\}-\{\$x\['reply'\]\}/);
    assert.equal(php.match(/self::lineHash\(/g).length, 2);
    assert.equal(php.match(/self::lineAt\(/g).length, 2);
  });
});

// —— On the real site ——

const LIVE = process.env.GRODDLE_LIVE === '1';
const ROOT = process.env.GRODDLE_ROOT || join(homedir(), 'Cove/Sites/groddle.localhost/public');
const SITE = (process.env.GRODDLE_URL || O).replace(/\/$/, '');
const wp = (...args) => execFileSync('wp', args, { cwd: ROOT, encoding: 'utf8' }).trim();
const sql = (q) => wp('db', 'query', '--skip-column-names', q);

describe('the bell on groddle.localhost goes to the message', { skip: !LIVE && 'set GRODDLE_LIVE=1 to drive groddle.localhost' }, () => {
  let dir = '';
  const made = [];
  let A; let B;
  const BASE_LID = 9_200_000_000_000 + (process.pid % 100000) * 1000;
  const CALL = BASE_LID + 5;
  const MINE = BASE_LID + 700;

  function curl(who, method, path, body) {
    const { jar, nonce } = who;
    const args = ['-sk', '-b', jar, '-c', jar, '-X', method, '-o', join(dir, 'body'), '-w', '%{http_code}'];
    if (body !== undefined) {
      writeFileSync(join(dir, 'req.json'), JSON.stringify(body));
      args.push('-H', 'Content-Type: application/json', '--data-binary', `@${join(dir, 'req.json')}`);
    }
    if (nonce) args.push('-H', `X-WP-Nonce: ${nonce}`);
    args.push(`${SITE}${path}`);
    const status = Number(execFileSync('curl', args, { encoding: 'utf8' }));
    const text = readFileSync(join(dir, 'body'), 'utf8');
    let json = null;
    try { json = JSON.parse(text); } catch { /* a page */ }
    return { status, json, text };
  }

  function player(tag) {
    const jar = join(dir, `${tag}.jar`);
    writeFileSync(jar, '');
    const email = `zz-noticeline-${tag}-${process.pid}@groddle.localhost`;
    const pass = `zz-noticeline-${tag}-${process.pid}-pw`;
    const name = `Zz Bell ${tag.toUpperCase()} ${process.pid % 10000}`;
    const p = { id: 0, email, pass, name, jar, nonce: '' };
    let r = curl(p, 'POST', '/wp-json/groddle/v1/players', { email, password: pass, name });
    if (r.status === 202) throw new Error('sign-ups are held for email here; this test needs the local site\'s direct sign-up');
    assert.equal(r.status, 201, r.text);
    made.push(r.json.player.id);
    p.id = r.json.player.id;
    p.nonce = curl(p, 'GET', '/wp-admin/admin-ajax.php?action=rest-nonce').text.trim();
    return p;
  }

  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'groddle-noticeline-'));
    A = player('a');
    B = player('b');
    // A busy day: B calls A 700 lines ago, answers A's own line in its thread, and sends an IM.
    const now = Date.now() - 3 * 60 * 60 * 1000;
    const row = (n, who, text, parent = 0) => `(${BASE_LID + n}, 'global', ${who.id}, '${who.name}', '${text}', ${now + n * 1000}, 0, 0, ${parent})`;
    const rows = [];
    for (let i = 0; i < 720; i += 1) rows.push(BASE_LID + i === CALL ? row(i, B, `@${A.name} how about a party`) : BASE_LID + i === MINE ? row(i, A, 'My own line') : row(i, B, `Line ${i} of a busy day`));
    for (let i = 0; i < 30; i += 1) rows.push(row(730 + i, B, `Reply ${i} to it`, MINE));
    sql(`INSERT INTO wp_groddle_chat_lines (lid, room, author_id, name, text, at_ms, web, changed_ms, parent_lid) VALUES ${rows.join(', ')}`);
    const [lo, hi] = [Math.min(A.id, B.id), Math.max(A.id, B.id)];
    sql(`INSERT INTO wp_groddle_im_lines (a_id, b_id, line_id, from_id, text, at_ms, parent_id) VALUES (${lo}, ${hi}, 7, ${B.id}, 'Hello from B', ${Date.now() - 1000}, 0)`);
  });

  after(() => {
    const cols = sql("SELECT CONCAT(table_name, ' ', column_name) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name LIKE 'wp\\_groddle\\_%' AND column_name REGEXP '(user_id|author_id|^a_id|^b_id|from_id|to_id|owner_id|holder_id|visitor_id|dropper_id|taker_id|buyer_id|seller_id|buddy_id|ignored_id)$'").split('\n').filter(Boolean);
    const ids = made.filter((id) => id > 1 && id !== 54);
    if (ids.length) {
      sql(cols.map((l) => { const [t, c] = l.split(' '); return `DELETE FROM ${t} WHERE ${c} IN (${ids.join(',')});`; }).join(' '));
      for (const id of ids) wp('user', 'delete', String(id), '--yes');
      let left = 0;
      for (const l of cols) { const [t, c] = l.split(' '); left += Number(sql(`SELECT COUNT(*) FROM ${t} WHERE ${c} IN (${ids.join(',')})`)); }
      left += Number(sql(`SELECT COUNT(*) FROM wp_users WHERE ID IN (${ids.join(',')})`));
      assert.equal(left, 0, 'every row of the throwaways is gone');
    }
    sql("DELETE FROM wp_groddle_signups WHERE email LIKE 'zz-noticeline-%'");
    rmSync(dir, { recursive: true, force: true });
  });

  it('each opens at its message, lit and in sight', { timeout: 240000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { browser, close } = await openBrowser({ label: 'notice line test' });
    try {
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1400, height: 900 } });
      const r = await ctx.request.post(`${SITE}/wp-json/groddle/v1/session`, { data: { email: A.email, password: A.pass, remember: true } });
      assert.equal(r.status(), 200);
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const lit = (sel) => page.waitForFunction((q) => {
        const li = document.querySelector(q);
        if (!li || li.dataset.cxHit === undefined) return false;
        const b = li.getBoundingClientRect();
        const log = li.closest('.cx-log').getBoundingClientRect();
        return b.top >= log.top && b.top <= log.bottom - 8; // the mouse may rest on a line above, which wraps it a little taller
      }, sel, { timeout: 15000 });
      const press = async (key) => {
        await page.click('[data-notif-open]');
        await page.click(`[data-notif-key="${key}"] .notif-row`);
      };
      await page.goto(`${SITE}/chat/`);
      await page.waitForFunction(() => window.groddleNotif?.items().length >= 3 && document.querySelector('[data-cx-conv="chan:global"] .cchan-line'));
      const call = `[data-cx-conv="chan:global"] [data-line="${CALL}"]`;
      await press(`at:global:${CALL}`);
      await lit(call);
      assert.equal(await page.evaluate(() => location.hash), `#l${CALL}`);
      if (process.env.GRODDLE_SHOTS) await page.screenshot({ path: join(process.env.GRODDLE_SHOTS, 'notice-call.png') });
      // Scrolled away, the same row goes there again.
      await page.evaluate((q) => { const log = document.querySelector(q).closest('.cx-log'); log.scrollTop = log.scrollHeight; delete document.querySelector(q).dataset.cxHit; }, call);
      await press(`at:global:${CALL}`);
      await lit(call);
      // The reply to your line: your line in the channel, and the newest reply in its thread.
      await press(`th:global:${MINE}`);
      await lit(`[data-cx-thread-lines] [data-line="${BASE_LID + 759}"]`);
      await lit(`[data-cx-conv="chan:global"] [data-line="${MINE}"]`);
      if (process.env.GRODDLE_SHOTS) await page.screenshot({ path: join(process.env.GRODDLE_SHOTS, 'notice-thread.png') });
      await press(`im:${B.id}`);
      await lit(`[data-cx-conv="im:${B.id}"] [data-line="7"]`);
      // From another page, and a line that is gone.
      await page.goto(`${SITE}/chat/?c=global#l${CALL}`);
      await page.reload();
      await lit(call);
      sql(`UPDATE wp_groddle_chat_lines SET deleted_ms = ${Date.now()} WHERE lid = ${CALL}`);
      await page.reload();
      await page.waitForFunction(() => /That line was deleted/.test(document.querySelector('[data-chan-said]')?.textContent || ''), null, { timeout: 15000 });
      assert.deepEqual(errors, []);
    } finally { await close(); }
  });
});

/**
 * The administrators' console (/console/): the site's page and routes
 * (groddle-afternoon-site src/AdminConsole.php, AdminConsolePage.php,
 * console/console.js), the realtime server's signed calls (groddle-afternoon-server
 * admin.go), and what a connected game does with them (js/admin-console-mp.js,
 * the realtime client's booted and suspended states, the /play/online/ gate).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_DIR, sitePath, serverPath, skipWithoutSite, skipWithoutServer, HAS_SITE } from '../tools/repos.mjs';
import { ADMIN_TEXT, ADMIN_TEXT_MAX, adminGiveGoods, adminMessageText, applyAdminGive, applyAdminRefill, bootedLine, showAdminMessage, showBooted } from '../public/js/admin-console-mp.js?v=8d6c6e44';
import { CLOSE_BANNED, CLOSE_BOOTED, createRealtimeClient } from '../public/js/realtime-client.js?v=53adae5d';
import { statusText } from '../public/js/features/realtime-feature.js?v=cf9b9f1c';
import { GATE_COPY, suspendedNow } from '../public/js/online-boot.js?v=4b3eb208';
import { HAS_PHP, PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const hasPhp = HAS_PHP;
const flush = () => new Promise((r) => setImmediate(r));

function fakeEngine({ applied = [] } = {}) {
  const seen = new Set(applied);
  const calls = { prompts: [], toasts: [], activity: [], data: {}, saves: 0, sounds: [] };
  return {
    calls,
    inv: { cherry: 2 },
    pc: { currants: 10, mood: 20, energy: 30, energyMax: 140 },
    query(name, id) {
      if (name !== 'ledgerReceipt') return null;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    },
    prompt: (o) => calls.prompts.push(o),
    toast: (t) => calls.toasts.push(t),
    pushActivity: (t) => calls.activity.push(t),
    setData: (k, v) => { calls.data[k] = v; },
    playSound: (s) => calls.sounds.push(s),
    refreshPack() {},
    save() { calls.saves += 1; },
  };
}

describe('what the console does to a connected game (js/admin-console-mp.js)', () => {
  it('a message opens "Message from an administrator" with the text as plain text, capped', () => {
    const e = fakeEngine();
    assert.equal(showAdminMessage(e, { text: '  <b>Hello</b> there  ' }), true);
    assert.equal(e.calls.prompts[0].title, 'Message from an administrator');
    assert.equal(e.calls.prompts[0].modal, true);
    assert.equal(e.calls.prompts[0].text, '<b>Hello</b> there', 'kept as text; the dialog sets textContent');
    assert.equal([...adminMessageText({ text: 'é'.repeat(ADMIN_TEXT_MAX + 9) })].length, ADMIN_TEXT_MAX);
    assert.equal(showAdminMessage(e, { text: '   ' }), false);
    assert.equal(showAdminMessage(e, {}), false);
  });

  it('a boot says who and why; a ban adds that the account is suspended', () => {
    assert.equal(bootedLine({ reason: 'Take a break' }), 'An administrator signed you out: Take a break.');
    assert.equal(bootedLine({ reason: 'Spam!!' }), 'An administrator signed you out: Spam.');
    assert.equal(bootedLine({}), 'An administrator signed you out.');
    assert.equal(bootedLine({ reason: 'Spam', banned: true }), 'An administrator signed you out: Spam. This account is suspended.');
    const e = fakeEngine();
    showBooted(e, { reason: 'x', banned: true });
    assert.equal(e.calls.prompts[0].title, 'Account suspended');
  });

  it('a give is applied once through ledgerReceipt: items into the pack, currants onto the purse, the site\'s line', () => {
    const e = fakeEngine();
    const msg = { op: 'admin-give-0123456789abcdef', items: [{ c: 'cherry', n: 3 }, { c: 'meat', n: 1 }], currants: 50, text: 'An administrator gave you 3 Cherries, 1 Meat and 50 currants.' };
    assert.equal(applyAdminGive(e, msg), true);
    assert.equal(e.inv.cherry, 5);
    assert.equal(e.inv.meat, 1);
    assert.equal(e.pc.currants, 60);
    assert.deepEqual(e.calls.activity, [msg.text]);
    assert.equal(e.calls.saves, 1);
    assert.equal(applyAdminGive(e, msg), false, 'a second delivery (a reconnect, or the load already applied it) adds nothing');
    assert.equal(e.inv.cherry, 5);
    assert.equal(e.pc.currants, 60);
  });

  it('refuses what is not an admin give', () => {
    assert.equal(adminGiveGoods({ op: 'trade-1', currants: 5 }), null);
    assert.equal(adminGiveGoods({ op: 'admin-give-0123456789abcdef' }), null);
    assert.equal(adminGiveGoods({ op: 'admin-give-0123456789abcdef', items: [{ c: 'Bad Class', n: 1 }] }), null);
    assert.equal(adminGiveGoods({ op: 'admin-give-0123456789abcdef', items: [{ c: 'cherry', n: 0 }] }), null);
    assert.equal(adminGiveGoods({ op: 'admin-give-0123456789abcdef', currants: 7 }).text, ADMIN_TEXT.gave);
  });

  it('a refill fills mood and energy to the tank', () => {
    const e = fakeEngine();
    applyAdminRefill(e);
    assert.equal(e.pc.mood, 140);
    assert.equal(e.pc.energy, 140);
  });

  it('copy is plain, with no em-dashes', () => {
    assert.doesNotMatch(read('public/js/admin-console-mp.js'), /—/);
    assert.equal(statusText('booted'), 'Signed out by an administrator');
    assert.equal(statusText('suspended'), 'Account suspended');
  });
});

function fakeSockets() {
  const made = [];
  class FakeSocket {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; made.push(this); }
    send(d) { this.sent.push(JSON.parse(d)); }
    close() { this.readyState = 3; }
    open() { this.readyState = 1; this.onopen?.(); }
    receive(m) { this.onmessage?.({ data: JSON.stringify(m) }); }
    drop(code) { this.readyState = 3; this.onclose?.({ code }); }
  }
  return { WebSocket: FakeSocket, made };
}

function client({ ticket } = {}) {
  const sockets = fakeSockets();
  const timers = [];
  let asked = 0;
  const c = createRealtimeClient({
    ticket: ticket || (async () => { asked += 1; return { ticket: `t${asked}`, path: '/ws' }; }),
    baseUri: 'https://groddle.localhost/play/online/',
    WebSocket: sockets.WebSocket,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    random: () => 0.5,
  });
  return { c, sockets, timers, asked: () => asked };
}

describe('the realtime client after a console action', () => {
  for (const [code, state] of [[CLOSE_BOOTED, 'booted'], [CLOSE_BANNED, 'suspended']]) {
    it(`${code} stops at '${state}' and never reconnects by itself`, async () => {
      const t = client();
      const got = [];
      t.c.on('msg:booted', (m) => got.push(m));
      t.c.start();
      await flush();
      const ws = t.sockets.made[0];
      ws.open();
      ws.receive({ t: 'hello', you: { id: 7, name: 'Ada' } });
      ws.receive({ t: 'booted', reason: 'Spam', banned: code === CLOSE_BANNED });
      ws.drop(code);
      assert.equal(t.c.state, state);
      assert.equal(got[0].reason, 'Spam');
      for (const timer of t.timers.splice(0)) timer.fn();
      await flush();
      t.c.start();
      await flush();
      assert.equal(t.sockets.made.length, 1, 'no new socket');
    });
  }

  it("a suspended account's ticket refusal (403 groddle_suspended) stops at 'suspended'", async () => {
    const t = client({ ticket: async () => { throw Object.assign(new Error('no'), { status: 403, code: 'groddle_suspended' }); } });
    t.c.start();
    await flush();
    assert.equal(t.c.state, 'suspended');
    assert.equal(t.sockets.made.length, 0);
  });
});

describe('/play/online/ for a suspended account (js/online-boot.js)', () => {
  it('says so plainly', () => {
    assert.equal(GATE_COPY.suspended.body[0], 'This account is suspended.');
    assert.doesNotMatch(JSON.stringify(GATE_COPY.suspended), /—/);
  });

  it('asks groddle/v1/me with the nonce; anything but suspended true is not suspended', async () => {
    const account = { urls: { api: 'https://groddle.localhost/wp-json/groddle/v1/' }, nonce: 'abcdef0123' };
    const asked = [];
    const answer = (data, ok = true) => async (url, init) => { asked.push({ url, init }); return { ok, json: async () => data }; };
    assert.equal(await suspendedNow(account, { fetch: answer({ signedIn: true, suspended: true }) }), true);
    assert.equal(asked[0].url, 'https://groddle.localhost/wp-json/groddle/v1/me');
    assert.equal(asked[0].init.headers['X-WP-Nonce'], 'abcdef0123');
    assert.equal(await suspendedNow(account, { fetch: answer({ signedIn: true, suspended: false }) }), false);
    assert.equal(await suspendedNow(account, { fetch: answer({ signedIn: true }) }), false);
    assert.equal(await suspendedNow(account, { fetch: answer(null, false) }), false);
    assert.equal(await suspendedNow(account, { fetch: async () => { throw new Error('offline'); } }), false);
  });

  it('the save refusal shows the same gate', () => {
    assert.match(read('public/js/online-boot.js'), /err\?\.code === 'groddle_suspended' \? 'suspended'/);
  });
});

describe('the console page (groddle-afternoon-site console/console.js)', { skip: skipWithoutSite }, async () => {
  const mod = HAS_SITE ? await import(pathToFileURL(sitePath('console/console.js')).href) : {};

  it('reads how long someone has been online', () => {
    assert.equal(mod.onlineFor(42), '42 s');
    assert.equal(mod.onlineFor(12 * 60 + 5), '12 min');
    assert.equal(mod.onlineFor(3 * 3600 + 5 * 60), '3 h 05 min');
    assert.equal(mod.onlineFor(2 * 86400 + 4 * 3600), '2 d 4 h');
  });

  it('offers each player the actions that fit: never banning yourself or an administrator, unban for the banned', () => {
    const ids = (m) => m.filter((i) => i.enabled).map((i) => i.id);
    assert.deepEqual(ids(mod.menuFor({ id: 9 }, { me: 1, online: true })), ['message', 'chatlog', 'teleport', 'give', 'refill', 'boot', 'ban']);
    assert.deepEqual(ids(mod.menuFor({ id: 9 }, { me: 1, online: false })), ['message', 'chatlog', 'teleport', 'give', 'ban']);
    assert.deepEqual(ids(mod.menuFor({ id: 1, admin: true }, { me: 1, online: true })), ['message', 'chatlog', 'give', 'refill', 'interrogation']);
    assert.deepEqual(ids(mod.menuFor({ id: 2, admin: true }, { me: 1, online: true })), ['message', 'chatlog', 'teleport', 'give', 'refill', 'boot', 'interrogation']);
    assert.deepEqual(ids(mod.menuFor({ id: 9, banned: true }, { me: 1 })).slice(-1), ['unban']);
    assert.ok(mod.menuFor({ id: 2, admin: true }, { me: 1 }).find((i) => i.id === 'ban').reason);
  });

  it('a plain click on a player opens the menu at the pointer; links, controls, double clicks and selecting text do not (Austin 2026-10-30)', () => {
    assert.equal(mod.rowClickOpens({ button: 0, detail: 1 }), true);
    assert.equal(mod.rowClickOpens({ button: 1, detail: 1 }), false, 'the middle button');
    assert.equal(mod.rowClickOpens({ button: 0, detail: 2 }), false, 'a double click selects a word');
    assert.equal(mod.rowClickOpens({ button: 0, detail: 1, inControl: true }), false, 'a link or the menu button');
    assert.equal(mod.rowClickOpens({ button: 0, detail: 1, selected: 'Ada' }), false, 'the end of selecting text');
    assert.equal(mod.rowClickOpens({ button: 0, detail: 1, selected: '  ' }), true);
    const src = readFileSync(sitePath('console/console.js'), 'utf8');
    assert.match(src, /tr\.addEventListener\('click', \(e\) => \{[\s\S]*?closest\?\.\('a, button, [\s\S]*?openMenu\(p, tr, \{ x: e\.clientX, y: e\.clientY \}\);/);
    assert.match(readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8'), /<p class="console-hint">Click or right-click a player, or use their menu button, Shift\+F10 or the Menu key\.<\/p>/);
  });

  it('Message everyone: how many will see it, a confirm step, the log line (Austin 2026-10-30)', () => {
    assert.equal(mod.COPY.broadcastCount(0), 'Nobody is online to see it.');
    assert.equal(mod.COPY.broadcastCount(1), '1 player online will see it.');
    assert.equal(mod.COPY.broadcastCount(2), '2 players online will see it.');
    assert.equal(mod.COPY.broadcastConfirm(2), 'Send to 2 players?');
    assert.equal(mod.COPY.broadcastConfirm(1), 'Send to 1 player?');
    const line = (detail) => mod.logWords({ kind: 'broadcast', detail, delivery: 'live', player: { id: 0 } });
    assert.equal(line({ text: 'Restart in 5 minutes', count: 2, live: 2, failed: 0 }), 'messaged everyone online (2): “Restart in 5 minutes”');
    assert.equal(line({ text: 'hi', count: 3, live: 2, failed: 1 }), 'messaged everyone online (3): “hi” (1 did not get it)');
    const src = readFileSync(sitePath('console/console.js'), 'utf8');
    const cast = src.slice(src.indexOf("cast.addEventListener('submit'"), src.indexOf('// == Bans and the log =='));
    assert.ok(cast.indexOf('dialog(COPY.broadcastConfirm(n)') >= 0 && cast.indexOf('dialog(COPY.broadcastConfirm(n)') < cast.indexOf("api.call('admin/broadcast'"), 'the call only from the confirm');
    assert.match(src, /castSend\.disabled = n === 0;/);
    const page = readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8');
    for (const hook of ['data-console-broadcast', 'data-console-broadcast-count', 'data-console-broadcast-send']) assert.ok(page.includes(hook), hook);
    assert.match(page, /<h2 id="console-broadcast-title">Message everyone<\/h2>/);
    assert.match(page, /id="console-broadcast-text" name="text" rows="3" maxlength="500"/);
    for (const w of [mod.COPY.broadcastCount(0), mod.COPY.broadcastCount(2), mod.COPY.broadcastConfirm(2)]) assert.ok(!/[—–]/.test(w), w);
  });

  it('searches streets and items', () => {
    const streets = [{ tsid: 'GA1', label: 'Hechey Track', hub: 'Groddle Meadow' }, { tsid: 'GA2', label: 'Gregarious Grange', hub: 'Groddle Meadow' }, { tsid: 'GA3', label: "Scribe's Weald", hub: 'Ix' }];
    assert.deepEqual(mod.findStreets(streets, 'track').map((s) => s.tsid), ['GA1']);
    assert.deepEqual(mod.findStreets(streets, 'scribes').map((s) => s.tsid), ['GA3']);
    assert.deepEqual(mod.findStreets(streets, 'ga2').map((s) => s.tsid), ['GA2']);
    assert.deepEqual(mod.findStreets(streets, 'g').map((s) => s.tsid), ['GA2', 'GA1']);
    const items = [{ c: 'cherry', name: 'Cherry', plural: 'Cherries' }, { c: 'cherry_pie', name: 'Cherry Pie', plural: 'Cherry Pies' }, { c: 'meat', name: 'Meat', plural: 'Meat' }];
    assert.deepEqual(mod.findItems(items, 'cherry').map((i) => i.c), ['cherry', 'cherry_pie']);
    assert.deepEqual(mod.findItems(items, 'pie').map((i) => i.c), ['cherry_pie']);
  });

  it('words each kind of action in the log', () => {
    const line = (kind, detail, delivery = 'live') => mod.logWords({ kind, detail, delivery, player: { id: 9, name: 'Ada' } });
    assert.equal(line('message', { text: 'hi' }), 'messaged Ada: “hi”');
    assert.equal(line('message', { text: 'hi' }, 'queued'), 'messaged Ada: “hi” (offline: waiting for their next connect)');
    assert.equal(line('teleport', { to: { label: 'Hechey Track' } }), 'moved Ada to Hechey Track');
    assert.equal(line('give', { text: '3 Cherries' }, 'saved'), 'gave Ada 3 Cherries (offline: their next load)');
    assert.equal(line('ban', { reason: 'Spam' }), 'banned Ada: Spam');
    assert.equal(line('boot', {}, 'offline'), 'signed Ada out (they were not online)');
  });

  it('sets what people wrote as text, and its copy has no em-dashes', () => {
    const src = readFileSync(sitePath('console/console.js'), 'utf8');
    assert.doesNotMatch(src, /innerHTML|insertAdjacentHTML|outerHTML/);
    assert.doesNotMatch(src, /—/);
    assert.match(src, /'aria-haspopup': 'menu'/);
    assert.match(src, /e\.shiftKey && e\.key === 'F10'/);
    assert.match(src, /e\.key === 'ContextMenu'/);
    assert.match(src, /contextmenu/);
  });
});

describe('the site routes (groddle-afternoon-site AdminConsole, AdminConsolePage)', { skip: skipWithoutSite || (!hasPhp && 'no php') }, () => {
  function php(code) {
    const out = execFileSync(PHP, ['-r', `foreach (['ServiceCall', 'AdminConsole'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\{AdminConsole, ServiceCall}; echo json_encode(${code}, JSON_UNESCAPED_UNICODE);`]);
    return JSON.parse(String(out));
  }

  it('keeps messages and reasons plain and short', () => {
    assert.equal(php(`AdminConsole::messageText("  Hi\\x07 there\\r\\n\\n\\n\\nSecond  ")`), 'Hi there\n\nSecond');
    assert.equal(php(`mb_strlen(AdminConsole::messageText(str_repeat('é', 600)))`), 500);
    assert.equal(php(`AdminConsole::messageText(['x'])`), '');
    assert.equal(php(`AdminConsole::reasonText("Take a\\nbreak\\t now")`), 'Take a break now');
    assert.equal(php(`mb_strlen(AdminConsole::reasonText(str_repeat('a', 300)))`), 200);
  });

  it('checks a give: tradeable classes only, caps, each once, something to give', () => {
    const goods = (body) => php(`AdminConsole::giveGoods(${body}, fn ($c) => in_array($c, ['cherry', 'meat'], true))`);
    assert.deepEqual(goods(`['items' => [['c' => 'meat', 'n' => 2], ['c' => 'cherry', 'n' => 3]], 'currants' => 50]`), { items: { cherry: 3, meat: 2 }, currants: 50 });
    assert.deepEqual(goods(`['currants' => 5]`), { items: [], currants: 5 });
    assert.match(goods(`['items' => [['c' => 'note', 'n' => 1]]]`), /not something the ledger carries/);
    assert.match(goods(`['items' => [['c' => 'cherry', 'n' => 1000]]]`), /1 to 999/);
    assert.match(goods(`['items' => [['c' => 'cherry', 'n' => 1], ['c' => 'cherry', 'n' => 1]]]`), /once/);
    assert.match(goods(`['currants' => 100001]`), /0 to 100,000/);
    assert.match(goods(`[]`), /Choose something/);
    assert.equal(php(`AdminConsole::listWords(['3 Cherries', '1 Meat', '50 currants'])`), '3 Cherries, 1 Meat and 50 currants');
    assert.equal(php(`AdminConsole::isGive('admin-give-0123456789abcdef')`), true);
    assert.equal(php(`AdminConsole::isGive('starter-bags-7')`), false);
  });

  it('signs a console call as the server checks it (the vector in admin_test.go)', () => {
    const sig = php(`ServiceCall::sign('POST', '/realtime/v1/boot', 1700000000, '0123456789abcdef', json_encode(['player' => 7, 'reason' => 'Spam']), str_repeat('x', 40))`);
    assert.equal(sig, '1700000000.0123456789abcdef.9MY3KNwUctqbzzlpAAxyoTdMJzr9DOkqYm5bW0LQN-Y');
  });

  it('is for administrators only: every route manage_options, the page judged before anything is drawn', () => {
    const src = readFileSync(sitePath('src/AdminConsole.php'), 'utf8');
    const routes = [...src.matchAll(/#\[Route\(Method::(Get|Post), '([^']+)', policy: new Policy\(([^)]*)\)\)\]/g)];
    assert.ok(routes.length >= 12, `routes ${routes.length}`);
    for (const [, , path, policy] of routes) {
      assert.match(path, /^\/groddle\/v1\/admin\//);
      assert.equal(policy, 'Access::Cap, self::ADMIN', path);
    }
    assert.match(src, /private const ADMIN = 'manage_options';/);
    const page = readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8');
    // Signed out goes to sign-in, back to the console address asked for (site 8d6e1eb; tests/console-routes.test.js checks $back).
    assert.match(page, /Response::redirect\('\/minn-admin\/login\?redirect_to=' \. rawurlencode\(\$back\), 302\)/);
    assert.match(page, /can\(\$user->id, 'manage_options'\)\) \{\s*return Response::html\(self::refused\(\), 403\)/);
    assert.ok(page.indexOf("can($user->id, 'manage_options')") < page.indexOf('$this->document()'), 'the gate comes before the page');
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new AdminConsole\(\$minn\)/);
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /routes\(new AdminConsolePage\(\$minn\)\)/);
  });

  it('a broadcast is admin/message to each player online now: one a minute, nobody queued, one log line', () => {
    const src = readFileSync(sitePath('src/AdminConsole.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/broadcast', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    const b = src.slice(src.indexOf('public function broadcast('), src.indexOf('public function boot('));
    assert.match(src, /public const BROADCAST_GAP = 60;/);
    assert.match(b, /WHERE kind = 'broadcast' ORDER BY id DESC LIMIT 1/);
    assert.match(b, /throw new RestError\('groddle_admin_broadcast_slow', [^;]+, 429/);
    assert.ok(b.indexOf('broadcast_slow') < b.indexOf("post('online'"), 'the limit before anything is sent');
    assert.match(b, /\$call->post\('online', \[\]\)/);
    assert.match(b, /\$call->post\('message', \['player' => \$player, 'id' => 'am-' \. bin2hex\(random_bytes\(8\)\), 'text' => \$text\]\)/);
    assert.match(b, /=== 'sent'\) \{\s*\$live\+\+;/);
    assert.match(b, /self::recordAction\(\$db, \$admin->id, 0, 'broadcast', \['text' => \$text, 'count' => \$sent, 'live' => \$live, 'failed' => \$failed\], \$delivery, \$now\);/);
    assert.equal((b.match(/recordAction\(/g) || []).length, 1, 'one line, not one a player');
    assert.match(b, /Response::json\(\['sent' => \$sent, 'live' => \$live, 'failed' => \$failed,/);
    assert.match(b, /self::messageText\(/, 'the same limits as a message');
  });

  it('never bans an administrator or yourself', () => {
    const src = readFileSync(sitePath('src/AdminConsole.php'), 'utf8');
    const ban = src.slice(src.indexOf('public function ban('), src.indexOf('public function unban('));
    assert.match(ban, /\$player\['id'\] === \$admin->id/);
    assert.match(ban, /can\(\$player\['id'\], self::ADMIN\)/);
    assert.ok(ban.indexOf('can($player') < ban.indexOf('INSERT INTO'), 'refused before anything is written');
  });

  it('a suspended account gets no ticket, no save, and /me says so', () => {
    assert.match(readFileSync(sitePath('src/RealtimeTicket.php'), 'utf8'), /AdminConsole::banned\(\$this->minn->db, \$user->id\) !== null\) \{\s*throw new RestError\('groddle_suspended'/);
    const save = readFileSync(sitePath('src/MultiplayerSave.php'), 'utf8');
    assert.equal((save.match(/self::refuseSuspended\(/g) || []).length, 2, 'read and write');
    assert.match(readFileSync(sitePath('src/Player.php'), 'utf8'), /'suspended' => AdminConsole::banned/);
  });

  it('a give is a settled trade from nobody (none is counted applied by age: tests/ledger-owed-waits.test.js)', () => {
    const src = readFileSync(sitePath('src/AdminConsole.php'), 'utf8');
    assert.match(src, /INSERT INTO ' \. \$db->table\(Ledger::TRADES\) \. " \(trade_id, status, a_id, b_id, a_gave, b_gave, b_applied_at, created_at\) VALUES \(\?, 'settled', \?, 0,/);
  });

  it('logs every action in one table, the teleport too', () => {
    const manifest = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8'));
    for (const col of ['admin_user_id', 'player_user_id', 'kind', 'detail', 'delivery']) assert.ok(manifest.tables.groddle_admin_actions.some((l) => l.startsWith(col)), col);
    assert.ok(manifest.tables.groddle_bans.some((l) => l.startsWith('user_id')));
    const src = readFileSync(sitePath('src/AdminConsole.php'), 'utf8');
    for (const kind of ['message', 'boot', 'ban', 'unban', 'give', 'refill']) assert.match(src, new RegExp(`->record\\(\\$admin, \\$player\\['id'\\], '${kind}'`), kind);
    assert.match(readFileSync(sitePath('src/AdminTeleport.php'), 'utf8'), /AdminConsole::recordAction\(\$db, \$admin->id, \$player\['id'\], 'teleport'/);
  });

  it('lists, finds and acts on an account with no character name (an administrator under their display name)', () => {
    const src = readFileSync(sitePath('src/AdminConsole.php'), 'utf8');
    const rows = src.slice(src.indexOf('private function rows('), src.indexOf('private function nameOr('));
    assert.match(rows, /namesOf\(\$ids\)/);
    assert.match(rows, /\$db->table\('users'\) \. ' u LEFT JOIN '/);
    assert.doesNotMatch(rows, /FROM " \. \$db->table\(Characters::TABLE\)/);
    assert.match(src, /namesOf\(\[\$id\]\)\[\$id\] \?\? null/);
    assert.match(src, /WHERE c\.user_id IS NULL AND LOWER\(u\.display_name\) LIKE \?/);
  });

  it('the theme serves the console\'s script and styles, keyed', () => {
    assert.ok(existsSync(sitePath('console/console.js')));
    assert.ok(existsSync(sitePath('console/console.css')));
    assert.match(readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8'), /ASSET_KEY = 'skin-(2[2-9]|[3-9]\d)'/);
    const css = readFileSync(sitePath('console/console.css'), 'utf8');
    for (const token of ['--surface', '--border', '--fg', '--muted', '--track', '--row-line']) assert.match(css, new RegExp(`var\\(${token}\\)`), token);
  });
});

describe('the realtime server (groddle-afternoon-server admin.go)', { skip: skipWithoutServer }, () => {
  it('takes each console call only on the site\'s signed POST, and checks bans at auth', () => {
    const src = readFileSync(serverPath('admin.go'), 'utf8');
    for (const call of ['online', 'message', 'boot', 'ban', 'unban', 'bans', 'give', 'refill']) assert.match(src, new RegExp(`serviceHandlers\\["${call}"\\] = `), call);
    assert.doesNotMatch(src, /r\.Handle\(/, 'no socket kinds');
    // Alternate characters (server 039e2c8): a ban on the character or its login refuses the ticket.
    assert.match(readFileSync(serverPath('main.go'), 'utf8'), /if s\.hub\.Banned\(claims\.Sub\) \|\| s\.hub\.Banned\(claims\.Acct\) \{/);
    assert.match(readFileSync(serverPath('admin_test.go'), 'utf8'), /9MY3KNwUctqbzzlpAAxyoTdMJzr9DOkqYm5bW0LQN-Y/);
  });
});

describe('the chat log (Austin 2026-10-31: chat written down for spam and abuse moderation)', { skip: skipWithoutSite || skipWithoutServer }, async () => {
  const mod = HAS_SITE ? await import(pathToFileURL(sitePath('console/console.js')).href) : {};
  const php = (code) => JSON.parse(String(execFileSync(PHP, ['-r', `foreach (['ServiceCall', 'AdminConsole'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\AdminConsole; echo json_encode(${code}, JSON_UNESCAPED_UNICODE);`])));

  it('a player\'s menu has Chat history for anyone, yourself and the offline too, and it opens the tab filtered to them', () => {
    for (const [p, opts] of [[{ id: 9 }, { me: 1, online: false }], [{ id: 1, admin: true }, { me: 1, online: true }], [{ id: 9, banned: true }, { me: 1 }]]) {
      const item = mod.menuFor(p, opts).find((i) => i.id === 'chatlog');
      assert.equal(item.label, 'Chat history');
      assert.equal(item.enabled, true);
    }
    const src = readFileSync(sitePath('console/console.js'), 'utf8');
    assert.match(src, /\} else if \(kind === 'chatlog'\) \{\s*openChat\(p\);/);
    const open = src.slice(src.indexOf('function openChat('), src.indexOf("chatForm.addEventListener('submit'"));
    assert.match(open, /chatForm\.player\.value = `#\$\{player\.id\}`;/, 'filtered by id, not a name piece');
    assert.match(open, /showTab\('chat'\)/);
    // /console/chat/<id>/ (or the old #chat=<id>) opens it filtered (tests/console-routes.test.js).
    assert.match(src, /else if \(route\.tab === 'chat' && route\.id\) openChat\(\{ id: route\.id \}\);/, '/console/chat/<id>/ opens it filtered');
    assert.match(open, /go\(\{ tab: 'chat', id: player\.id \}, \{ push: false \}\)/);
  });

  it('asks for the viewer\'s own days: From at its local midnight, To up to the next one', () => {
    const p = new URLSearchParams(mod.chatlogParams({ player: ' #7 ', q: ' buy gold ', kind: 'party', from: '2026-10-30', to: '2026-10-31', refused: true, before: '2026-10-31:57' }));
    assert.equal(p.get('player'), '#7');
    assert.equal(p.get('q'), 'buy gold');
    assert.equal(p.get('kind'), 'party');
    assert.equal(Number(p.get('since')), new Date(2026, 9, 30).getTime());
    assert.equal(Number(p.get('until')), new Date(2026, 10, 1).getTime());
    assert.equal(p.get('refused'), '1');
    assert.equal(p.get('before'), '2026-10-31:57');
    assert.equal(mod.chatlogParams({ kind: 'whisper', from: 'yesterday', to: '' }), '', 'anything else is left out');
    assert.equal(mod.chatlogParams({}), '');
    assert.equal(mod.localDayStart('2026-12-31', 1), new Date(2027, 0, 1).getTime());
  });

  it('words refusals, the kinds, the status line, and local times', () => {
    assert.equal(mod.chatWhy({ delivered: true }), '');
    assert.equal(mod.chatWhy({ delivered: false, why: 'slow_down' }), 'Refused: too fast');
    assert.equal(mod.chatWhy({ delivered: false, why: 'silenced', skipped: 4 }), 'Refused: silenced in this channel (4 more refused before it, not written)');
    assert.deepEqual({ ...mod.CHAT_KIND }, { local: 'Street', channel: 'Channel', party: 'Party' });
    assert.equal(mod.chatStatus({ shown: 2, more: true, days: 30 }), '2 lines, newest first, more with Older. Kept 30 days.');
    assert.equal(mod.chatStatus({ shown: 1, dropped: 3, days: 30 }), '1 line, newest first. Kept 30 days. 3 lines were too many to write at once and are not in the log.');
    assert.equal(mod.chatStatus({ shown: 0 }), 'No lines.');
    assert.equal(mod.chatStatus({ server: 'off' }), 'The realtime server keeps no chat log right now.');
    assert.equal(mod.chatStatus({ server: 'down' }), mod.COPY.serverDown);
    const at = '2026-10-31T14:03:05.000Z';
    assert.equal(mod.chatWhen(at), new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    assert.equal(mod.chatWhen('nope'), '');
    for (const w of [mod.chatWhy({ why: 'silenced', skipped: 2 }), mod.chatStatus({ shown: 3, more: true, dropped: 2, days: 30 }), mod.chatStatus({ server: 'off' })]) assert.ok(!/[—–]|Glitch/.test(w), w);
  });

  it('the page: a Chat log tab with the search, the table and Older; what players said set as text', () => {
    const page = readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8');
    assert.match(page, /data-console-tab="chat">Chat log<\/button>/);
    for (const hook of ['data-console-tabpanel="chat"', 'data-console-chat-form', 'data-console-chat-status', 'data-console-chat-empty', 'data-console-chat-more', 'data-console-chat-clear', 'data-console-chat hidden>']) assert.ok(page.includes(hook), hook);
    for (const field of ['name="player"', 'name="q"', 'name="kind"', 'name="from" type="date"', 'name="to" type="date"', 'name="refused" type="checkbox"']) assert.ok(page.includes(field), field);
    const panel = page.slice(page.indexOf('<div class="console-chat"'), page.indexOf('data-console-chat-more'));
    assert.doesNotMatch(panel, /[—–]|Glitch/);
    const src = readFileSync(sitePath('console/console.js'), 'utf8');
    const row = src.slice(src.indexOf('function chatRow('), src.indexOf('async function loadChat('));
    assert.match(row, /el\('span', \{ text: l\.text \}\)/, 'the line as text');
    assert.match(row, /openMenu\(who, e\.currentTarget, null\)/, 'a name opens that player\'s menu');
    assert.match(row, /chatWhen\(l\.at\)/);
    assert.match(src, /api\.call\(`admin\/chatlog\$\{q \? `\?\$\{q\}` : ''\}`\)/);
  });

  it('the route: administrators only, the server\'s signed chatlog call, no table of its own', () => {
    const src = readFileSync(sitePath('src/AdminConsole.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/chatlog', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    const route = src.slice(src.indexOf('public function chatlog('), src.indexOf('public static function chatQuery('));
    assert.match(route, /\(new RealtimeCall\(\$this->minn\)\)->post\('chatlog', self::chatQuery\(\$query\)\)/);
    assert.match(route, /'server' => 'off'/);
    assert.match(route, /'server' => 'down'/);
    assert.doesNotMatch(route, /INSERT|UPDATE|DELETE/);
    const manifest = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8'));
    // The moderation log lives on the realtime server; the site's chat tables are the players' long-term
    // history (src/ChatHistory.php, Austin 2026-11-04), which the console never reads.
    assert.deepEqual(Object.keys(manifest.tables).filter((t) => /chat/.test(t)), ['groddle_chat_held', 'groddle_chat_helpers', 'groddle_chat_lines', 'groddle_chat_places', 'groddle_buddy_chats', 'groddle_buddy_chat_people', 'groddle_chat_pins', 'groddle_chat_polls', 'groddle_chat_poll_picks', 'groddle_chat_line_revisions']);
    assert.doesNotMatch(src, /ChatHistory|groddle_chat_lines|groddle_im_lines/);
  });

  it('passes the filters as the server takes them, and leaves out what does not fit', { skip: !hasPhp && 'no php' }, () => {
    assert.deepEqual(php(`AdminConsole::chatQuery(['player' => '#7', 'q' => "  buy \\t gold ", 'kind' => 'party', 'since' => '1761868800000', 'until' => '1761955200000', 'refused' => '1', 'before' => '2026-10-31:57'])`),
      { limit: 100, player: 7, q: 'buy gold', kind: 'party', since: 1761868800000, until: 1761955200000, undelivered: true, before: '2026-10-31:57' });
    assert.deepEqual(php(`AdminConsole::chatQuery(['player' => 'Ada'])`), { limit: 100, name: 'Ada' });
    assert.deepEqual(php(`AdminConsole::chatQuery(['player' => '12'])`), { limit: 100, player: 12 });
    assert.deepEqual(php(`AdminConsole::chatQuery(['kind' => 'whisper', 'since' => '-5', 'until' => 'soon', 'refused' => 'yes', 'before' => '../etc', 'q' => ['x']])`), { limit: 100 });
    assert.equal(php(`mb_strlen(AdminConsole::chatQuery(['q' => str_repeat('é', 300)])['q'])`), 200);
    assert.equal(php(`AdminConsole::chatWhere('local', 'GA5', ['GA5' => ['label' => 'Hechey Track']], [])`), 'Hechey Track');
    assert.equal(php(`AdminConsole::chatWhere('local', 'GZZ', [], [])`), 'GZZ');
    assert.equal(php(`AdminConsole::chatWhere('channel', 'newbie', [], [])`), 'Live Help (new players)');
    assert.equal(php(`AdminConsole::chatWhere('channel', 'group:12', [], [12 => 'Gardeners'])`), 'Gardeners');
    assert.equal(php(`AdminConsole::chatWhere('channel', 'group:13', [], [])`), 'Group 13');
    assert.equal(php(`AdminConsole::chatWhere('party', 'party-7-x', [], [])`), 'Party');
  });

  it('the server logs every kind, refusals too, and answers only the site\'s signed call (groddle-afternoon-server chatlog.go)', () => {
    const src = readFileSync(serverPath('chatlog.go'), 'utf8');
    assert.match(src, /serviceHandlers\["chatlog"\] = adminChatlog/);
    assert.doesNotMatch(src, /r\.Handle\(/, 'no socket kinds');
    assert.match(src, /chatlogDaysFlag = flag\.Int\("chatlog-days", 0,/);
    assert.match(src, /os\.O_APPEND\|os\.O_CREATE\|os\.O_WRONLY, 0o600/);
    assert.match(readFileSync(serverPath('hub.go'), 'utf8'), /h\.logChatLocked\("local", cl\.street, cl, text, "slow_down", nil\)/);
    const chans = readFileSync(serverPath('channels.go'), 'utf8');
    assert.match(chans, /logChatLocked\("channel", room, cl, text, "silenced", nil\)/);
    // A delivered channel line is logged with its lid (Austin 2026-11-07: a deletion finds it, chatdelete.go).
    assert.match(chans, /logChatLineLocked\("channel", room, id, cl\.Name\(\), text, "", nil, line\.Lid\)/);
    assert.match(readFileSync(serverPath('party.go'), 'utf8'), /logChatLocked\("party", p\.chatlogID\(cl\.ID\(\), m\.h\.Now\(\)\), cl, text, "", to\)/);
    assert.match(readFileSync(serverPath('deploy/groddle-realtime.service'), 'utf8'), /-chatlog-dir \/var\/lib\/groddle-realtime\/chatlog/);
    for (const t of ['TestChatlogCallIsOnlyTheSitesSignedPost', 'TestChatlogAFullQueueDropsLinesAndNeverHoldsUpChat', 'TestChatlogPrunesOldDaysAtStartAndOnANewDay']) assert.match(readFileSync(serverPath('chatlog_test.go'), 'utf8'), new RegExp(`func ${t}\\(`), t);
  });
});

describe('ending a Rook attack from the console (Austin 2026-11-03: three players on Groddle Forest Junction could not fight one)', { skip: skipWithoutSite || skipWithoutServer }, async () => {
  const mod = HAS_SITE ? await import(pathToFileURL(sitePath('console/console.js')).href) : {};
  const php = (code) => JSON.parse(String(execFileSync(PHP, ['-r', `foreach (['ServiceCall', 'AdminConsole'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php"; use Groddle\\Minn\\AdminConsole; echo json_encode(${code}, JSON_UNESCAPED_UNICODE);`])));

  it('words each attack: phase, health, stun, wing beats, who is there; End attack only while it is not leaving', () => {
    const a = { street: { tsid: 'GCRC6VC9MAO1Q7F', label: 'Groddle Forest Junction' }, phase: 'build_up', health: 300, maxHealth: 300, stun: 0, maxStun: 200, wingBeats: 1, players: [{ id: 7, name: 'Ada' }, { id: 8, name: 'Bo' }, { id: 9, name: 'Cy' }] };
    assert.equal(mod.rookWords(a), 'Over the street · health 300 / 300 · 1 wing beat of 3');
    assert.equal(mod.rookWords({ ...a, phase: 'angry', angry: 'angry3', stun: 40, wingBeats: 2 }), 'Angry: about to strike · health 300 / 300 · stun 40 / 200 · 2 wing beats of 3');
    assert.equal(mod.rookWords({ ...a, phase: 'herald', wingBeats: 0 }), 'Coming: the herald is warning the street · health 300 / 300 · 0 wing beats of 3');
    assert.equal(mod.rookPlayers(a), 'Ada, Bo and Cy');
    assert.equal(mod.rookPlayers({ players: [{ id: 7, name: 'Ada' }] }), 'Ada');
    assert.equal(mod.rookPlayers({ players: [] }), 'Nobody');
    for (const phase of ['herald', 'build_up', 'angry', 'stunned']) assert.equal(mod.rookEndable({ ...a, phase }), true, phase);
    for (const phase of ['dead', 'departed']) assert.equal(mod.rookEndable({ ...a, phase }), false, phase);
    assert.equal(mod.COPY.rookEndConfirm('Groddle Forest Junction'), 'End the Rook attack on Groddle Forest Junction?');
    for (const w of [mod.COPY.rookEndNote, ...Object.values(mod.ROOK_PHASE)]) assert.ok(!/[—–]|Glitch/.test(w), w);
  });

  it('logs the end in the activity list in words', () => {
    const line = (detail, delivery) => mod.logWords({ kind: 'rook_end', detail, delivery, player: { id: 0 } });
    const street = { tsid: 'GCRC6VC9MAO1Q7F', label: 'Groddle Forest Junction' };
    assert.equal(line({ street, phase: 'angry', players: 3 }, 'live'), 'ended the Rook attack on Groddle Forest Junction (3 players there)');
    assert.equal(line({ street, phase: 'herald', players: 1 }, 'live'), 'ended the Rook attack on Groddle Forest Junction (1 player there)');
    assert.equal(line({ street }, 'none'), 'tried to end a Rook attack on Groddle Forest Junction, but there was none');
    assert.equal(line({ street }, 'ending'), 'tried to end the Rook attack on Groddle Forest Junction, but it was already leaving');
    assert.equal(line({ street }, 'down'), 'tried to end the Rook attack on Groddle Forest Junction (realtime server down)');
  });

  it('the page: a Rook attacks panel on the Players tab; End attack only from a confirm step; polled with Online now', () => {
    const page = readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8');
    for (const hook of ['data-console-rooks hidden>', 'data-console-rooks-empty', 'data-console-rooks-count', '<h2 id="console-rooks-title">Rook attacks']) assert.ok(page.includes(hook), hook);
    const panel = page.slice(page.indexOf('<section class="console-panel console-rooks"'), page.indexOf('<section class="console-panel console-broadcast"'));
    assert.ok(panel.length > 0 && page.indexOf('console-rooks') < page.indexOf('id="console-reports"'), 'on the Players tab');
    assert.doesNotMatch(panel, /[—–]|Glitch/);
    const src = readFileSync(sitePath('console/console.js'), 'utf8');
    const end = src.slice(src.indexOf('function endRook('), src.indexOf('async function pollOnline('));
    assert.ok(end.indexOf('dialog(COPY.rookEndConfirm(') >= 0 && end.indexOf('dialog(COPY.rookEndConfirm(') < end.indexOf("api.call('admin/rook_end'"), 'the call only from the confirm');
    assert.match(end, /body: \{ street: a\.street\.tsid \}/);
    assert.match(end, /\{ danger: true \}\);/);
    assert.match(src, /renderBroadcast\(\);\s*pollRooks\(\);/, 'polled with Online now');
    const rows = src.slice(src.indexOf('function renderRooks('), src.indexOf('async function pollRooks('));
    assert.match(rows, /rookEndable\(a\)/);
    assert.match(rows, /el\('b', \{ text: a\.street\.label \}\)/, 'the street name as text');
  });

  it('the routes: administrators only, the server\'s signed calls, one log line for every end', { skip: !hasPhp && 'no php' }, () => {
    const src = readFileSync(sitePath('src/AdminConsole.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/rooks', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/rook_end', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    const end = src.slice(src.indexOf('public function rookEnd('), src.indexOf('public static function rookEndText('));
    assert.match(end, /\(new RealtimeCall\(\$this->minn\)\)->post\('rook_end', \['street' => \$tsid\]\)/);
    assert.equal((end.match(/->record\(/g) || []).length, 1, 'one line whatever the server said');
    assert.match(end, /->record\(\$admin, 0, 'rook_end', \$detail, \$delivery\)/);
    assert.ok(end.indexOf('self::STREET') < end.indexOf("post('rook_end'"), 'the street is checked before the call');
    assert.match(readFileSync(sitePath('src/RealtimeCall.php'), 'utf8'), /preg_match\('\/\^\[a-z\]\[a-z_\]\{0,23\}\$\/', \$call\)/, 'rook_end is a call name the client sends');
    const rows = php(`AdminConsole::rookRows([['street' => 'GCRC6VC9MAO1Q7F', 'phase' => 'angry', 'angry' => 'angry2', 'health' => 300, 'maxHealth' => 300, 'stun' => 25, 'maxStun' => 200, 'wingBeats' => 1, 'clock' => 1234, 'orbs' => 1, 'primed' => false, 'scheduled' => true, 'players' => [['id' => 7, 'name' => 'Ada'], ['id' => 0, 'name' => 'x'], 'bad']], ['street' => '../etc'], 'nope', ['street' => 'GZZ', 'phase' => 'boom']], ['GCRC6VC9MAO1Q7F' => ['label' => 'Groddle Forest Junction']])`);
    assert.deepEqual(rows.map((r) => r.street), [{ tsid: 'GCRC6VC9MAO1Q7F', label: 'Groddle Forest Junction' }, { tsid: 'GZZ', label: 'GZZ' }], 'by street name; bad rows left out');
    assert.deepEqual(rows[0], { street: { tsid: 'GCRC6VC9MAO1Q7F', label: 'Groddle Forest Junction' }, phase: 'angry', angry: 'angry2', health: 300, maxHealth: 300, stun: 25, maxStun: 200, wingBeats: 1, clock: 1234, orbs: 1, primed: false, scheduled: true, players: [{ id: 7, name: 'Ada' }] });
    assert.equal(rows[1].phase, 'build_up', 'an unknown phase reads as over the street');
    assert.equal(php(`AdminConsole::rookEndText('Groddle Forest Junction', 'live', 3)`), 'The Rook is flying off Groddle Forest Junction; 3 players there saw it go. Nobody gets iMG for it, and what it rooked stays rooked.');
    assert.equal(php(`AdminConsole::rookEndText('Hechey Track', 'none', 0)`), 'There is no Rook over Hechey Track now.');
    assert.equal(php(`AdminConsole::rookEndText('Hechey Track', 'ending', 0)`), 'The Rook over Hechey Track is already leaving.');
    assert.match(php(`AdminConsole::rookEndText('Hechey Track', 'down', 0)`), /not answering/);
    for (const d of ['live', 'none', 'ending', 'down']) assert.ok(!/[—–]/.test(php(`AdminConsole::rookEndText('X', '${d}', 2)`)), d);
  });

  it('the server: signed calls only, the departure path, nothing paid (groddle-afternoon-server rook_admin.go)', () => {
    const src = readFileSync(serverPath('rook_admin.go'), 'utf8');
    assert.match(src, /serviceHandlers\["rooks"\] = adminRooks/);
    assert.match(src, /serviceHandlers\["rook_end"\] = adminRookEnd/);
    assert.doesNotMatch(src, /r\.Handle\(/, 'no socket kinds');
    const end = src.slice(src.indexOf('func (m *rook) endByAdmin('));
    assert.match(end, /m\.departLocked\(a, /);
    assert.doesNotMatch(end, /m\.defeat\(|m\.you\(|m\.youID\(|primeComplete\(/, 'no rewards, no costs');
    assert.match(readFileSync(serverPath('rook.go'), 'utf8'), /m\.departLocked\(a, map\[string\]any\{"type": "depart", "lost": true\}\)/, 'the third wing beat leaves the same way');
    for (const t of ['TestAdminRookCallsRefuseUnsignedBadAndReplayed', 'TestAdminRookEndOnAStreetWithNoRook', 'TestAdminRooksListsAndRookEndSendsTheRookOffWithNoRewards', 'TestAdminRookEndIsKeptAcrossARestart']) assert.match(readFileSync(serverPath('rook_admin_test.go'), 'utf8'), new RegExp(`func ${t}\\(`), t);
  });
});

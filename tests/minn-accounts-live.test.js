/**
 * The groddle/v1 routes on the real Minn site (multiplayer phase 2). Opt-in,
 * because it makes two throwaway accounts on groddle.localhost and removes
 * them (and their rows) at the end:
 *
 *   GRODDLE_LIVE=1 node --test tests/minn-accounts-live.test.js
 *
 * GRODDLE_URL and GRODDLE_ROOT (the Minn webroot, for WP-CLI) default to the
 * local Cove site. Requests go through curl, which keeps the sign-in cookies.
 * The realtime test also opens /ws (Cove's route to the Go server,
 * groddle-afternoon-server's run.sh) and skips that part when nothing answers
 * there. It drives the site over HTTP only, so it needs neither sibling
 * checkout.
 */
import assert from 'node:assert/strict';
import { describe, it, before, after } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, tmpdir } from 'node:os';

const LIVE = process.env.GRODDLE_LIVE === '1';
const SITE = (process.env.GRODDLE_URL || 'https://groddle.localhost').replace(/\/$/, '');
const ROOT = process.env.GRODDLE_ROOT || join(homedir(), 'Cove/Sites/groddle.localhost/public');

const wp = (...args) => execFileSync('wp', args, { cwd: ROOT, encoding: 'utf8' }).trim();
let dir = '';

/** One request through curl with a cookie jar of the player's own: [status, body, headers]. */
function call(jar, method, path, { nonce, body, form } = {}) {
  const args = ['-sk', '-b', jar, '-c', jar, '-X', method, '-D', '-', '-o', join(dir, 'body'), '-w', '%{http_code}'];
  if (nonce) args.push('-H', `X-WP-Nonce: ${nonce}`);
  if (body !== undefined) {
    const file = join(dir, 'request.json');
    writeFileSync(file, typeof body === 'string' ? body : JSON.stringify(body));
    args.push('-H', 'Content-Type: application/json', '--data-binary', `@${file}`);
  }
  if (form) args.push('--data', form);
  args.push(`${SITE}${path}`);
  const out = execFileSync('curl', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const status = Number(out.slice(-3));
  const headers = out.slice(0, -3);
  const text = execFileSync('cat', [join(dir, 'body')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status, json, text, headers };
}

const MAILPIT = (process.env.MINN_MAILPIT || 'https://mail.cove.localhost/api/v1').replace(/\/$/, '');

/** The sign-up link's token mailed to an address (Cove's Mailpit), waiting a few seconds for it. */
function mailedToken(email) {
  for (let i = 0; i < 30; i++) {
    const found = JSON.parse(execFileSync('curl', ['-sk', `${MAILPIT}/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`], { encoding: 'utf8' }));
    const id = found.messages?.[0]?.ID;
    if (id) {
      const html = JSON.parse(execFileSync('curl', ['-sk', `${MAILPIT}/message/${id}`], { encoding: 'utf8' })).HTML || '';
      const m = /#verify=([0-9a-f]{48})/.exec(html);
      if (m) return m[1];
    }
    execFileSync('sleep', ['0.3']);
  }
  throw new Error(`no sign-up email reached ${email}`);
}

/**
 * A throwaway player made the way the game makes one: email, password and a
 * character name (groddle/v1/players), held until the mailed link is opened
 * (groddle/v1/players/verify), which signs it in.
 */
function player(name) {
  const jar = join(dir, `${name}.jar`);
  const pass = `zz-${name}-${process.pid}-pass`;
  const email = `zz-${name}-${process.pid}@example.com`;
  const shown = `Zz ${name} ${process.pid % 100000}`;
  writeFileSync(jar, '');
  const held = call(jar, 'POST', '/wp-json/groddle/v1/players', { body: { email, password: pass, name: shown } });
  assert.equal(held.status, 202, `${email} signs up and is asked to check the email: ${held.text}`);
  const made = call(jar, 'POST', '/wp-json/groddle/v1/players/verify', { body: { token: mailedToken(email) } });
  assert.equal(made.status, 201, `${email} opens the link: ${made.text}`);
  return {
    id: made.json.player.id,
    email,
    pass,
    shown,
    jar,
    signIn() {
      const r = call(jar, 'POST', '/wp-json/groddle/v1/session', { body: { email, password: pass, remember: true } });
      assert.equal(r.status, 200, `${email} signs in`);
      this.nonce = call(jar, 'GET', '/wp-admin/admin-ajax.php?action=rest-nonce').text.trim();
      assert.match(this.nonce, /^[0-9a-f]{10}$/);
    },
  };
}

const solo = (entries = { playerState: JSON.stringify({ savedAt: 5 }) }) => ({ kind: 'groddle-solo', format: 1, entries });
const multi = (entries = { playerState: JSON.stringify({ savedAt: 5 }), location: '{"tsid":"LIF12PMQ5121D68"}' }) => ({ kind: 'groddle-multiplayer', format: 1, entries });

describe('groddle/v1 on the live site', { skip: !LIVE && 'set GRODDLE_LIVE=1 to drive groddle.localhost' }, () => {
  let a;
  let b;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'groddle-live-'));
    writeFileSync(join(dir, 'anon.jar'), '');
    a = player('mpa');
    b = player('mpb');
  });
  after(() => {
    // Every wp_groddle_* row keyed to the throwaways (the save writes seed ledgers; the takeover check makes trades).
    const cols = wp('db', 'query', '--skip-column-names', "SELECT CONCAT(table_name, ' ', column_name) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name LIKE 'wp\\_groddle\\_%' AND column_name REGEXP '(user_id|^a_id|^b_id|from_id|to_id|owner_id|holder_id|visitor_id|dropper_id|taker_id|buyer_id|seller_id|buddy_id|ignored_id)$'").split('\n').filter(Boolean);
    for (const p of [a, b].filter(Boolean)) {
      if (!(p.id > 1) || p.id === 54) continue;
      wp('db', 'query', cols.map((l) => { const [t, c] = l.split(' '); return `DELETE FROM ${t} WHERE ${c} = ${p.id};`; }).join(' '));
      wp('user', 'delete', String(p.id), '--yes');
    }
    rmSync(dir, { recursive: true, force: true });
  });

  it('the game\'s own sign-up made subscribers named by their character, with a username nobody sees', () => {
    for (const p of [a, b]) {
      const [login, shown, roles] = ['user_login', 'display_name', 'roles'].map((f) => wp('user', 'get', String(p.id), `--field=${f}`));
      assert.match(login, /^player-[0-9a-f]{10}$/);
      assert.equal(shown, p.shown);
      assert.equal(roles, 'subscriber');
    }
    const again = call(join(dir, 'anon.jar'), 'POST', '/wp-json/groddle/v1/players', { body: { email: `zz-other-${process.pid}@example.com`, password: 'zz-pass-1234', name: a.shown.toUpperCase() } });
    assert.equal(again.status, 400);
    assert.ok(again.json.fields.name, 'a name another player has is refused, whatever its letter case');
    const twice = call(join(dir, 'anon.jar'), 'POST', '/wp-json/groddle/v1/players', { body: { email: a.email, password: 'zz-pass-1234', name: `Zz Fresh ${process.pid % 1000}` } });
    assert.equal(twice.json.code, 'email_exists');
    const wrong = call(join(dir, 'anon.jar'), 'POST', '/wp-json/groddle/v1/session', { body: { email: a.email, password: 'not-the-password' } });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.json.code, 'incorrect_credentials');
    wp('db', 'query', "DELETE FROM wp_options WHERE option_name LIKE 'minn_login_throttle_%'");
    const page = call(a.jar, 'GET', '/early-beginnings/');
    assert.equal(page.status, 200);
    assert.doesNotMatch(page.text, /minn-front-bar/, 'a signed-in player sees no Minn bar');
  });

  it('signed out: me says so, and every save route is a 401', () => {
    const anon = join(dir, 'anon.jar');
    assert.deepEqual(call(anon, 'GET', '/wp-json/groddle/v1/me').json, { signedIn: false, player: null });
    for (const path of ['/wp-json/groddle/v1/save', '/wp-json/groddle/v1/backups', '/wp-json/groddle/v1/backups/1']) {
      const r = call(anon, 'GET', path);
      assert.equal(r.status, 401, path);
      assert.equal(r.json.code, 'rest_not_logged_in');
    }
    assert.equal(call(anon, 'PUT', '/wp-json/groddle/v1/save', { body: { version: 0, data: multi() } }).status, 401);
  });

  it('a sign-in cookie without its nonce is nobody; with it, me names the player', () => {
    a.signIn();
    b.signIn();
    assert.equal(call(a.jar, 'GET', '/wp-json/groddle/v1/save').status, 401);
    assert.equal(call(a.jar, 'GET', '/wp-json/groddle/v1/me').json.signedIn, false);
    const me = call(a.jar, 'GET', '/wp-json/groddle/v1/me', { nonce: a.nonce });
    assert.equal(me.json.signedIn, true);
    assert.equal(me.json.player.id, a.id);
    assert.deepEqual(me.json.backups, { slots: 3, maxBytes: 4194304 });
    assert.match(me.headers, /x-wp-nonce: [0-9a-f]{10}/i, 'a fresh nonce comes back');
    const bad = call(a.jar, 'GET', '/wp-json/groddle/v1/save', { nonce: '0000000000' });
    assert.equal(bad.status, 403);
    assert.equal(bad.json.code, 'rest_cookie_invalid_nonce');
  });

  it('G567: a player is no administrator, and a forged delete of a channel line is refused (403)', () => {
    const me = call(a.jar, 'GET', '/wp-json/groddle/v1/me', { nonce: a.nonce });
    assert.notEqual(me.json.admin, true, 'me never says admin for a player');
    for (const key of ['global', 'help', 'trade']) {
      const r = call(a.jar, 'DELETE', `/wp-json/groddle/v1/chat/channels/${key}/lines/1`, { nonce: a.nonce });
      assert.equal(r.status, 403, key);
      assert.equal(r.json.code, 'rest_forbidden', key);
    }
    assert.equal(call(join(dir, 'anon.jar'), 'DELETE', '/wp-json/groddle/v1/chat/channels/global/lines/1').status, 401, 'signed out');
  });

  it('the multiplayer save: empty at first, written over the version it was made from, 409 for a stale copy', () => {
    assert.deepEqual(call(a.jar, 'GET', '/wp-json/groddle/v1/save', { nonce: a.nonce }).json, { version: 0, updatedAt: null, data: null });
    const first = call(a.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: a.nonce, body: { version: 0, data: multi() } });
    assert.equal(first.status, 200);
    assert.equal(first.json.version, 1);
    const stale = call(a.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: a.nonce, body: { version: 0, data: multi({ location: 'stale' }) } });
    assert.equal(stale.status, 409);
    assert.equal(stale.json.code, 'groddle_save_conflict');
    assert.equal(stale.json.data.version, 1);
    assert.equal(call(a.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: a.nonce, body: { version: 1, data: multi({ location: 'two' }) } }).json.version, 2);
    const read = call(a.jar, 'GET', '/wp-json/groddle/v1/save', { nonce: a.nonce }).json;
    assert.equal(read.version, 2);
    assert.match(read.updatedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
    assert.deepEqual(read.data, multi({ location: 'two' }));
    assert.deepEqual(call(b.jar, 'GET', '/wp-json/groddle/v1/save', { nonce: b.nonce }).json, { version: 0, updatedAt: null, data: null }, 'another player sees only their own');
    const empty = call(b.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: b.nonce, body: { version: 0, data: multi({}) } });
    assert.equal(empty.status, 200);
    assert.deepEqual(call(b.jar, 'GET', '/wp-json/groddle/v1/save', { nonce: b.nonce }).json.data.entries, {}, 'an empty save reads back as an object');
  });

  it('the multiplayer save takes only a multiplayer save, of a size the server keeps', () => {
    const asSolo = call(a.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: a.nonce, body: { version: 2, data: solo() } });
    assert.equal(asSolo.status, 400);
    assert.equal(asSolo.json.code, 'groddle_save_kind');
    assert.equal(call(a.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: a.nonce, body: { version: '2', data: multi() } }).json.code, 'groddle_save_version');
    assert.equal(call(a.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: a.nonce, body: { version: 2, data: multi({ hacked: 'x' }) } }).json.code, 'groddle_save_invalid');
    const big = call(a.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: a.nonce, body: { version: 2, data: multi({ playerState: 'x'.repeat(4 * 1024 * 1024) }) } });
    assert.equal(big.status, 413);
    assert.equal(big.json.code, 'groddle_save_too_large');
    assert.equal(call(a.jar, 'GET', '/wp-json/groddle/v1/save', { nonce: a.nonce }).json.version, 2, 'a refused write changed nothing');
  });

  it('solo backups: three slots, a solo save only, read back, listed, deleted', () => {
    assert.deepEqual(call(a.jar, 'GET', '/wp-json/groddle/v1/backups', { nonce: a.nonce }).json, { slots: 3, maxBytes: 4194304, backups: [] });
    const made = call(a.jar, 'PUT', '/wp-json/groddle/v1/backups/2', { nonce: a.nonce, body: { data: solo(), gameDay: 'Weddingday, the 47th of Widdershins' } });
    assert.equal(made.status, 200);
    assert.equal(made.json.slot, 2);
    assert.equal(made.json.gameDay, 'Weddingday, the 47th of Widdershins');
    assert.ok(made.json.size > 0);
    assert.equal(call(a.jar, 'PUT', '/wp-json/groddle/v1/backups/4', { nonce: a.nonce, body: { data: solo() } }).json.code, 'groddle_backup_slot');
    assert.equal(call(a.jar, 'PUT', '/wp-json/groddle/v1/backups/0', { nonce: a.nonce, body: { data: solo() } }).json.code, 'groddle_backup_slot');
    assert.equal(call(a.jar, 'PUT', '/wp-json/groddle/v1/backups/1', { nonce: a.nonce, body: { data: multi() } }).json.code, 'groddle_save_kind', 'a multiplayer save is never a backup');
    assert.equal(call(a.jar, 'PUT', '/wp-json/groddle/v1/backups/1', { nonce: a.nonce, body: { data: solo({ location: 'x' }) } }).json.code, 'groddle_save_invalid', 'a backup needs the player state');
    assert.equal(call(a.jar, 'PUT', '/wp-json/groddle/v1/backups/1', { nonce: a.nonce, body: { data: solo(), gameDay: '<script>' } }).json.code, 'groddle_backup_day');
    const one = call(a.jar, 'GET', '/wp-json/groddle/v1/backups/2', { nonce: a.nonce }).json;
    assert.deepEqual(one.data, solo());
    assert.equal(call(b.jar, 'GET', '/wp-json/groddle/v1/backups/2', { nonce: b.nonce }).status, 404, 'another player cannot read it');
    assert.equal(call(a.jar, 'GET', '/wp-json/groddle/v1/backups', { nonce: a.nonce }).json.backups.length, 1);
    assert.equal(call(a.jar, 'GET', '/wp-json/groddle/v1/save', { nonce: a.nonce }).json.version, 2, 'backing up leaves the multiplayer save alone');
    assert.deepEqual(call(a.jar, 'DELETE', '/wp-json/groddle/v1/backups/2', { nonce: a.nonce }).json, { deleted: true, slot: 2 });
    assert.equal(call(a.jar, 'GET', '/wp-json/groddle/v1/backups/2', { nonce: a.nonce }).json.code, 'groddle_backup_missing');
    assert.equal(call(a.jar, 'DELETE', '/wp-json/groddle/v1/backups/2', { nonce: a.nonce }).status, 404);
  });

  it('ticket 21: the page that loaded last writes; its own lost or overlapping writes never stop it', () => {
    const put = (body) => call(a.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: a.nonce, body });
    const get = (q = '') => call(a.jar, 'GET', `/wp-json/groddle/v1/save${q}`, { nonce: a.nonce }).json;
    const v0 = get('?writer=page1page1page1aa').version;
    assert.equal(put({ version: v0, writer: 'page1page1page1aa', seq: 1, data: multi({ location: 'p1-1' }) }).json.version, v0 + 1);
    // The answer to that write was lost: the page writes again naming the old version, with a newer seq.
    const again = put({ version: v0, writer: 'page1page1page1aa', seq: 2, data: multi({ location: 'p1-2' }) });
    assert.equal(again.status, 200, again.text);
    assert.equal(again.json.version, v0 + 2);
    // An older write of the same page landing late (the keepalive beside it went first) changes nothing.
    const late = put({ version: v0, writer: 'page1page1page1aa', seq: 1, data: multi({ location: 'p1-old' }) });
    assert.equal(late.status, 200);
    assert.equal(late.json.superseded, true);
    assert.equal(get('?peek=1').data.entries.location, 'p1-2');
    // Another window loads the character: the read claims it, without a new version.
    const claimed = get('?writer=page2page2page2bb');
    assert.equal(claimed.version, v0 + 2, 'claiming is not a write');
    const old = put({ version: v0 + 2, writer: 'page1page1page1aa', seq: 3, data: multi({ location: 'p1-3' }) });
    assert.equal(old.status, 409, 'the window it was claimed from stops, even naming the right version');
    assert.equal(old.json.code, 'groddle_save_elsewhere');
    assert.equal(old.json.data.version, v0 + 2);
    assert.match(old.json.data.updatedAt, /Z$/);
    assert.equal(put({ version: v0 + 2, writer: 'page2page2page2bb', seq: 1, data: multi({ location: 'p2-1' }) }).json.version, v0 + 3);
    // A game without a writer (the one live before this fix) keeps the version rule.
    assert.equal(put({ version: v0, data: multi({ location: 'legacy' }) }).status, 409);
    assert.equal(get('?peek=1').version, v0 + 3, 'a peek neither claims nor writes');
  });

  it('ticket 21: keeping this window\'s game takes the save back, with the trades the other window took in', () => {
    const put = (body) => call(a.jar, 'PUT', '/wp-json/groddle/v1/save', { nonce: a.nonce, body });
    const get = (q = '') => call(a.jar, 'GET', `/wp-json/groddle/v1/save${q}`, { nonce: a.nonce }).json;
    const state = (inv) => JSON.stringify({ savedAt: 9, inventory: inv, player: { currants: 0 }, systems: { features: {} } });
    const base = get('?writer=keep1keep1keep1aa');
    const mine = put({ version: base.version, writer: 'keep1keep1keep1aa', seq: 1, data: multi({ playerState: state({ apple: 5, cherry: 4 }), location: 'k1' }) });
    assert.equal(mine.status, 200, mine.text);
    const since = mine.json.updatedAt;
    // The other window loads, takes in a gift of 3 apples and gives away 2 cherries (settled and applied there).
    get('?writer=keep2keep2keep2bb');
    const at = new Date(Date.parse(since) + 2000).toISOString().slice(0, 19).replace('T', ' ');
    const goods = (c, n) => JSON.stringify({ items: [{ c, n }], currants: 0 });
    wp('db', 'query', `INSERT INTO wp_groddle_trades (trade_id, status, a_id, b_id, a_gave, b_gave, a_applied_at, b_applied_at, created_at) VALUES ('zz-t21-in-${a.id}', 'settled', ${b.id}, ${a.id}, '${goods('apple', 3)}', '{"items":[],"currants":0}', '${at}', '${at}', '${at}'), ('zz-t21-out-${a.id}', 'settled', ${a.id}, ${b.id}, '${goods('cherry', 2)}', '{"items":[],"currants":0}', '${at}', '${at}', '${at}')`);
    const other = put({ version: get('?peek=1').version, writer: 'keep2keep2keep2bb', seq: 1, data: multi({ playerState: state({ apple: 8, cherry: 2 }), location: 'k2' }) });
    assert.equal(other.status, 200, other.text);
    // This window never saw either trade; it is refused, then the player keeps this window's game.
    const refused = put({ version: base.version + 1, writer: 'keep1keep1keep1aa', seq: 2, data: multi({ playerState: state({ apple: 5, cherry: 4, plum: 1 }), location: 'k1-2' }) });
    assert.equal(refused.json.code, 'groddle_save_elsewhere');
    const kept = put({ version: base.version + 1, writer: 'keep1keep1keep1aa', seq: 3, takeover: true, since, data: multi({ playerState: state({ apple: 5, cherry: 4, plum: 1 }), location: 'k1-2' }) });
    assert.equal(kept.status, 200, kept.text);
    assert.equal(kept.json.took, true);
    const stored = get('?peek=1');
    assert.equal(stored.data.entries.location, 'k1-2', 'this window\'s game');
    const inv = JSON.parse(stored.data.entries.playerState).inventory;
    assert.equal(Number(inv.apple?.count ?? inv.apple), 8, 'the gift the other window took in is kept once');
    assert.equal(Number(inv.cherry?.count ?? inv.cherry), 2, 'what it gave away does not come back');
    assert.equal(Number(inv.plum?.count ?? inv.plum), 1, 'and this window\'s own find stays');
    assert.equal(put({ version: stored.version, writer: 'keep2keep2keep2bb', seq: 2, data: multi() }).json.code, 'groddle_save_elsewhere', 'the other window stops now');
  });

  it('a realtime ticket: signed-in only, signed for a minute, good for one socket', async () => {
    assert.equal(call(join(dir, 'anon.jar'), 'POST', '/wp-json/groddle/v1/realtime').status, 401);
    const r = call(a.jar, 'POST', '/wp-json/groddle/v1/realtime', { nonce: a.nonce });
    assert.equal(r.status, 200, r.text);
    assert.equal(r.json.expiresIn, 60);
    assert.equal(r.json.path, '/ws');
    const [body, sig] = r.json.ticket.split('.');
    assert.match(sig, /^[\w-]{43}$/, 'an HMAC-SHA256, base64url');
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
    assert.equal(claims.sub, a.id);
    assert.equal(claims.name, a.shown, 'other players see the character name');
    assert.equal(claims.exp - claims.iat, 60);
    assert.match(claims.jti, /^[0-9a-f]{16}$/);

    const health = call(join(dir, 'anon.jar'), 'GET', '/ws');
    if (health.status === 502 || health.status === 404) return; // the realtime server is not running
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    const open = (ticket) => new Promise((resolve, reject) => {
      const ws = new WebSocket(`${SITE.replace(/^http/, 'ws')}/ws`);
      const seen = [];
      ws.onopen = () => ws.send(JSON.stringify({ t: 'auth', ticket }));
      ws.onmessage = (e) => { seen.push(JSON.parse(e.data)); if (seen[0].t === 'hello') resolve({ ws, seen }); };
      ws.onclose = (e) => reject(Object.assign(new Error(`closed ${e.code} ${e.reason}`), { code: e.code }));
      ws.onerror = () => {};
    });
    const until = (peer, t) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no ${t}`)), 3000);
      const look = () => { const m = peer.seen.find((x) => x.t === t); if (m) { clearTimeout(timer); resolve(m); } else setTimeout(look, 20); };
      look();
    });
    const pa = await open(r.json.ticket);
    assert.equal(pa.seen[0].you.id, a.id);
    await assert.rejects(open(r.json.ticket), (e) => e.code === 4003, 'the same ticket twice is refused');
    const pb = await open(call(b.jar, 'POST', '/wp-json/groddle/v1/realtime', { nonce: b.nonce }).json.ticket);
    const street = `LIVETEST${process.pid}`;
    pa.ws.send(JSON.stringify({ t: 'join', street, x: 10, y: 20 }));
    await until(pa, 'street');
    pb.ws.send(JSON.stringify({ t: 'join', street, x: 30, y: 20 }));
    assert.equal((await until(pb, 'street')).players[0].id, a.id);
    assert.equal((await until(pa, 'joined')).player.id, b.id);
    pb.ws.send(JSON.stringify({ t: 'chat', text: 'hello from the live test' }));
    assert.equal((await until(pa, 'said')).text, 'hello from the live test');
    pa.ws.close();
    pb.ws.close();
  });

  it('the REST index lists the groddle/v1 namespace', () => {
    assert.ok(call(join(dir, 'anon.jar'), 'GET', '/wp-json/').json.namespaces.includes('groddle/v1'));
  });
});

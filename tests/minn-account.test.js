/**
 * Multiplayer phase 2, the account side: js/minn-account.js (who is signed
 * in, the REST nonce, the groddle/v1 calls), js/online-boot.js (the sign-in
 * gate and the boot data the multiplayer store reads), the solo backup
 * feature's rules, and the Groddle extension's routes and tables (the site
 * repo, groddle-afternoon-site, found by tools/repos.mjs; those checks skip
 * without it). The PHP save shape is run through php when the engine is
 * on this machine. tests/minn-accounts-live.test.js drives the real routes
 * on groddle.localhost (opt-in).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { homedir } from 'node:os';

import { createMinnAccount, minnUrls } from '../public/js/minn-account.js?v=d29d2312';
import { GATE_COPY, JUJU_BOSS_GATES, SAVE_ALERT_COPY, bootDataFrom, deliverHandoff, gateFor, saveAlertFor } from '../public/js/online-boot.js?v=5c272acb';
import { SAVE_STOPPED } from '../public/js/save-store.js?v=26cb01ad';
import { FORM_COPY, SETTINGS_COPY, resetLinkFrom } from '../public/js/account-forms.js?v=9c510949';
import { restoreNeedsAsking, sizeLabel, slotForNewBackup, accountBackupFeature } from '../public/js/features/account-backup-feature.js?v=de58130e';
import { FEATURES } from '../public/js/features/index.js?v=f3537ae7';
import { multiplayerEntryUrl } from '../public/js/game-mode.js?v=3c344dd8';
import { SAVE_ENTRY_NAMES, createMultiplayerSaveStore } from '../public/js/save-store.js?v=26cb01ad';
import { HAS_SITE, SITE_DIR, serverPath, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const ext = SITE_DIR;
const read = (rel) => readFileSync(join(root, rel), 'utf8');

/** A fetch answering by URL: routes maps a URL suffix to { status, body, nonce } or 'network'. */
function routedFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, ...init });
    const key = Object.keys(routes).find((k) => url.endsWith(k) || url.split('?')[0].endsWith(k));
    const answer = key ? routes[key] : { status: 404, body: '<!doctype html>Not found' };
    if (answer === 'network') throw new TypeError('Failed to fetch');
    const headers = new Map(answer.nonce ? [['x-wp-nonce', answer.nonce]] : []);
    return {
      status: answer.status,
      ok: answer.status >= 200 && answer.status < 300,
      headers: { get: (k) => headers.get(String(k).toLowerCase()) ?? null },
      json: async () => (typeof answer.body === 'string' ? JSON.parse(answer.body) : answer.body),
      text: async () => (typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body)),
    };
  };
  return { fn, calls };
}

const BASE = 'https://groddle.localhost/';
const NONCE_PATH = 'wp-admin/admin-ajax.php?action=rest-nonce';
const BEAT_PATH = 'wp-admin/admin-ajax.php?action=heartbeat';
// What Minn's admin-ajax heartbeat answers (G322): signed out wp_ajax_nopriv_heartbeat, signed in the empty-nonce error.
const BEAT_OUT = { status: 200, body: { 'wp-auth-check': false, server_time: 1793138579 } };
const BEAT_IN = { status: 200, body: { success: false } };

describe('minn-account', () => {
  it('builds the site URLs from the page base (play pages set <base> to the site root)', () => {
    const urls = minnUrls(BASE);
    assert.equal(urls.nonce, `${BASE}${NONCE_PATH}`);
    assert.equal(urls.api, `${BASE}wp-json/groddle/v1/`);
    assert.equal(urls.online, `${BASE}play/online/`);
    assert.equal(urls.login, undefined, 'no link to the site\'s sign-in page: the game has its own forms');
    assert.equal(minnUrls('http://127.0.0.1:8790/sub/').api, 'http://127.0.0.1:8790/sub/wp-json/groddle/v1/');
  });

  it('a static server (no admin-ajax) is no Minn', async () => {
    const f = routedFetch({});
    const session = await createMinnAccount({ baseUri: BASE, fetch: f.fn }).session();
    assert.deepEqual(session, { minn: false, signedIn: false, player: null });
    assert.equal(f.calls.length, 1, 'never asks groddle/v1 when admin-ajax is missing');
  });

  it('a site that cannot be reached says offline', async () => {
    const session = await createMinnAccount({ baseUri: BASE, fetch: routedFetch({ [BEAT_PATH]: 'network' }).fn }).session();
    assert.equal(session.offline, true);
    assert.equal(session.minn, false);
    const nonceGone = await createMinnAccount({ baseUri: BASE, fetch: routedFetch({ [BEAT_PATH]: BEAT_IN, [NONCE_PATH]: 'network' }).fn }).session();
    assert.equal(nonceGone.offline, true);
  });

  it('signed out (G322): the heartbeat, then me without a nonce; rest-nonce and its console 400 are never asked', async () => {
    const f = routedFetch({ [BEAT_PATH]: BEAT_OUT, [NONCE_PATH]: { status: 400, body: '0' }, 'groddle/v1/me': { status: 200, body: { signedIn: false, player: null } } });
    const account = createMinnAccount({ baseUri: BASE, fetch: f.fn, nonce: 'abcdef0123' });
    const session = await account.session();
    assert.deepEqual(session, { minn: true, signedIn: false, player: null, backups: null, account: null });
    assert.deepEqual(f.calls.map((c) => c.url.replace(BASE, '')), [BEAT_PATH, 'wp-json/groddle/v1/me']);
    assert.equal(f.calls[0].method, 'POST');
    assert.equal(f.calls[1].headers, undefined, 'no nonce header');
    assert.equal(f.calls[1].credentials, 'same-origin');
    assert.equal(account.nonce, '', 'a nonce from an ended session is dropped');
  });

  it('signed in between the heartbeat and me: on to rest-nonce, then me with it', async () => {
    const f = routedFetch({
      [BEAT_PATH]: BEAT_OUT,
      [NONCE_PATH]: { status: 200, body: 'abcdef0123' },
      'groddle/v1/me': { status: 200, body: { signedIn: true, player: { id: 3, name: 'Tess' } } },
    });
    const session = await createMinnAccount({ baseUri: BASE, fetch: f.fn }).session();
    assert.equal(session.signedIn, true);
    assert.deepEqual(f.calls.map((c) => c.url.replace(BASE, '')), [BEAT_PATH, 'wp-json/groddle/v1/me', NONCE_PATH, 'wp-json/groddle/v1/me']);
    assert.equal(f.calls[3].headers['X-WP-Nonce'], 'abcdef0123');
  });

  it('signed in: the nonce rides every call and a fresh one from an answer replaces it', async () => {
    const f = routedFetch({
      [BEAT_PATH]: BEAT_IN,
      [NONCE_PATH]: { status: 200, body: 'abcdef0123' },
      'groddle/v1/me': { status: 200, body: { signedIn: true, player: { id: 3, name: 'Tess' }, backups: { slots: 3, maxBytes: 4194304 } }, nonce: '0123abcdef' },
      'groddle/v1/save': { status: 200, body: { version: 2, updatedAt: '2026-10-25T18:00:00Z', data: null } },
    });
    const account = createMinnAccount({ baseUri: BASE, fetch: f.fn });
    const session = await account.session();
    assert.equal(session.signedIn, true);
    assert.equal(session.player.name, 'Tess');
    assert.equal(f.calls[2].headers['X-WP-Nonce'], 'abcdef0123');
    assert.equal(account.nonce, '0123abcdef');
    assert.equal((await account.multiplayerSave()).version, 2);
    assert.equal(f.calls[3].headers['X-WP-Nonce'], '0123abcdef');
    // Ticket 21: the game page's read claims the save for that page; the phone only peeks.
    await account.multiplayerSave({ writer: 'aaaa1111bbbb2222' });
    assert.match(f.calls[4].url, /groddle\/v1\/save\?writer=aaaa1111bbbb2222$/);
    await account.multiplayerSave({ peek: true });
    assert.match(f.calls[5].url, /groddle\/v1\/save\?peek=1$/);
  });

  it('signs up and in by email: the new session\'s nonce is fetched before the answer comes back', async () => {
    let nonceCalls = 0;
    const calls = [];
    const fetch = async (url, init = {}) => {
      calls.push({ url, ...init, body: init.body ? JSON.parse(init.body) : undefined });
      const json = (status, body) => ({ status, ok: status < 300, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
      if (url.endsWith(NONCE_PATH)) return { status: 200, ok: true, headers: { get: () => null }, text: async () => (++nonceCalls ? 'abcdef0123' : '0') };
      if (url.endsWith('groddle/v1/players')) return json(201, { signedIn: true, player: { id: 9, name: 'Tess Tester' } });
      if (url.endsWith('groddle/v1/session') && init.method === 'POST') return json(400, { code: 'incorrect_credentials', message: 'That email and password don\'t match.', fields: {} });
      if (url.endsWith('groddle/v1/session') && init.method === 'DELETE') return json(200, { signedIn: false });
      if (url.endsWith('groddle/v1/password-reset')) return json(200, { sent: true });
      return json(404, {});
    };
    const account = createMinnAccount({ baseUri: BASE, fetch });
    const made = await account.signUp({ email: 'tess@example.com', password: 'zz-pass-1234', name: 'Tess Tester' });
    assert.deepEqual(made, { ok: true, player: { id: 9, name: 'Tess Tester' } });
    assert.deepEqual(calls[0].body, { email: 'tess@example.com', password: 'zz-pass-1234', name: 'Tess Tester', website: '' });
    assert.ok(calls[1].url.endsWith(NONCE_PATH), 'the new session\'s nonce comes next');
    assert.equal(account.nonce, 'abcdef0123');
    const refused = await account.signIn({ email: 'tess@example.com', password: 'nope' });
    assert.equal(refused.ok, false);
    assert.equal(refused.code, 'incorrect_credentials');
    assert.equal(calls.at(-1).headers['X-WP-Nonce'], 'abcdef0123');
    assert.deepEqual(await account.requestPasswordReset('tess@example.com'), { ok: true });
    assert.deepEqual(await account.signOut(), { ok: true });
    assert.equal(account.nonce, '', 'signed out, no nonce is sent again');
    assert.equal(calls.filter((c) => /\/(players|session|password-reset)$/.test(c.url)).every((c) => !('username' in (c.body || {}))), true, 'no username is ever sent');
  });

  it('a reset link opens the gate on a new password: the key and login come from the fragment, then it signs in', async () => {
    assert.deepEqual(resetLinkFrom('#reset=AbC123xyz&login=player-0123abcdef'), { key: 'AbC123xyz', login: 'player-0123abcdef' });
    for (const bad of ['', '#new', '#reset=', '#reset=a b&login=x', '#reset=abc', '#reset=abc&login=x&more=1']) assert.equal(resetLinkFrom(bad), null, bad);
    const calls = [];
    const fetch = async (url, init = {}) => {
      calls.push({ url, body: init.body ? JSON.parse(init.body) : undefined });
      if (url.endsWith(NONCE_PATH)) return { status: 200, ok: true, headers: { get: () => null }, text: async () => 'abcdef0123' };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({ signedIn: true, player: { id: 4, name: 'Rae' } }) };
    };
    const account = createMinnAccount({ baseUri: BASE, fetch });
    const r = await account.confirmPasswordReset({ login: 'player-0123abcdef', key: 'AbC123xyz', password: 'zz-new-pass-1' });
    assert.deepEqual(r, { ok: true, player: { id: 4, name: 'Rae' } });
    assert.ok(calls[0].url.endsWith('groddle/v1/password-reset/confirm'));
    assert.deepEqual(calls[0].body, { login: 'player-0123abcdef', key: 'AbC123xyz', password: 'zz-new-pass-1' });
    assert.equal(account.nonce, 'abcdef0123');
  });

  it('the form copy is plain, with no em-dashes, and never says username', () => {
    const words = JSON.stringify([FORM_COPY, SETTINGS_COPY]);
    assert.doesNotMatch(words, /\u2014/);
    assert.doesNotMatch(words, /user ?name/i);
    assert.doesNotMatch(read('public/js/account-forms.js'), /name: 'username'|name: 'log'|user_login/);
  });

  it('changes the password (signed in again, a fresh nonce) and the email, each with the current password', async () => {
    const calls = [];
    const fetch = async (url, init = {}) => {
      calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined });
      const json = (status, body) => ({ status, ok: status < 300, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
      if (url.endsWith(NONCE_PATH)) return { status: 200, ok: true, headers: { get: () => null }, text: async () => 'fedcba9876' };
      if (url.endsWith('account/password')) return init.body.includes('wrong') ? json(400, { code: 'incorrect_password', message: "That isn't your current password.", fields: { current: "That isn't your current password." } }) : json(200, { signedIn: true, player: { id: 4, name: 'Rae' } });
      if (url.endsWith('account/email')) return json(202, { pending: true, email: 'rae@example.com', current: 'rae-old@example.com' });
      return json(404, {});
    };
    const account = createMinnAccount({ baseUri: BASE, fetch, nonce: '0123456789' });
    const bad = await account.changePassword({ current: 'wrong', password: 'zz-new-pass-1' });
    assert.deepEqual([bad.ok, bad.code, bad.fields.current], [false, 'incorrect_password', "That isn't your current password."]);
    const ok = await account.changePassword({ current: 'zz-old-pass-1', password: 'zz-new-pass-1' });
    assert.equal(ok.ok, true);
    assert.equal(account.nonce, 'fedcba9876', 'the new session\'s nonce');
    assert.equal(calls.find((c) => c.url.endsWith('account/password')).method, 'PUT');
    assert.deepEqual(await account.changeEmail({ current: 'zz-new-pass-1', email: 'rae@example.com' }), { ok: true, pending: true, email: 'rae@example.com', current: 'rae-old@example.com' }, 'nothing changes until the link is opened');
  });

  it('a nonce from a session that ended is refused even on the open routes: asked again with none', async () => {
    const seen = [];
    const fetch = async (url, init = {}) => {
      seen.push(init.headers?.['X-WP-Nonce'] ?? null);
      const json = (status, body) => ({ status, ok: status < 300, headers: { get: () => null }, json: async () => body, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) });
      if (url.endsWith(NONCE_PATH)) return json(400, '0');
      if (init.headers?.['X-WP-Nonce']) return json(403, { code: 'rest_cookie_invalid_nonce' });
      return json(200, { signedIn: true, player: { id: 2, name: 'Bo' } });
    };
    const account = createMinnAccount({ baseUri: BASE, fetch, nonce: '0123456789' });
    const r = await account.signIn({ email: 'bo@example.com', password: 'zz-pass-1234' });
    assert.equal(r.ok, true);
    assert.deepEqual(seen.slice(0, 3), ['0123456789', null, null]);
  });

  it('backup calls: list, read, write (PUT with the save and the game day), delete; errors carry the code', async () => {
    const f = routedFetch({
      'backups': { status: 200, body: { slots: 3, maxBytes: 1, backups: [] } },
      'backups/2': { status: 200, body: { slot: 2 } },
      'backups/9': { status: 400, body: { code: 'groddle_backup_slot', data: { status: 400 } } },
    });
    const account = createMinnAccount({ baseUri: BASE, fetch: f.fn });
    assert.equal((await account.listBackups()).slots, 3);
    await account.writeBackup(2, { kind: 'groddle-solo' }, 'Fabday');
    const put = f.calls.at(-1);
    assert.equal(put.method, 'PUT');
    assert.deepEqual(JSON.parse(put.body), { data: { kind: 'groddle-solo' }, gameDay: 'Fabday' });
    assert.equal(put.headers['Content-Type'], 'application/json');
    await account.deleteBackup(2);
    assert.equal(f.calls.at(-1).method, 'DELETE');
    await assert.rejects(account.readBackup(9), (err) => err.code === 'groddle_backup_slot' && err.status === 400);
  });
});

describe('online-boot', () => {
  it('picks the gate from the session', () => {
    assert.equal(gateFor({ minn: false, offline: true }), 'offline');
    assert.equal(gateFor({ minn: false }), 'no-server');
    assert.equal(gateFor({ minn: true, signedIn: false }), 'signed-out');
    assert.equal(gateFor({ minn: true, signedIn: true }), 'ready');
  });

  it('boot data is what the multiplayer store reads; a fresh character starts empty', () => {
    const account = { urls: minnUrls(BASE), nonce: 'abcdef0123' };
    const session = { player: { id: 3, name: 'Tess' } };
    const fresh = bootDataFrom({ account, session, save: { version: 0, updatedAt: null, data: null } });
    assert.deepEqual(fresh, { saveUrl: `${BASE}wp-json/groddle/v1/save`, nonceUrl: `${BASE}${NONCE_PATH}`, nonce: 'abcdef0123', version: 0, updatedAt: null, serverNow: null, entries: {}, player: session.player, writer: '' });
    assert.equal(bootDataFrom({ account, session, save: { version: 0, data: null }, writer: 'aaaa1111bbbb2222' }).writer, 'aaaa1111bbbb2222', 'the page that claimed the save writes it');
    const store = createMultiplayerSaveStore({ boot: fresh, scope: {}, fetch: async () => { throw new Error('no write expected'); } });
    assert.equal(store.ready, true);
    for (const name of SAVE_ENTRY_NAMES) assert.equal(store.get(name), null, `${name} is empty: the start card shows the tutorial choice`);
    const loaded = bootDataFrom({ account, session, save: { version: 7, updatedAt: 'x', data: { kind: 'groddle-multiplayer', format: 1, entries: { playerState: 'P' } } } });
    assert.equal(loaded.version, 7);
    assert.deepEqual(loaded.entries, { playerState: 'P' });
  });

  it('a reload delivers the page before\'s last write, then reads (ticket 21)', async () => {
    const map = new Map([['groddle-save-handoff', JSON.stringify({ player: 3, body: '{"version":4,"writer":"old0old0old0old0","seq":7,"data":{}}', at: 1 })]]);
    const scope = { sessionStorage: { getItem: (k) => map.get(k) ?? null, removeItem: (k) => map.delete(k), setItem: (k, v) => map.set(k, v) } };
    const sent = [];
    const account = { deliverHandoff: async (body) => { sent.push(JSON.parse(body)); return { status: 200, data: { version: 5 } }; } };
    assert.equal((await deliverHandoff(account, 3, { scope })).status, 200);
    assert.deepEqual(sent, [{ version: 4, writer: 'old0old0old0old0', seq: 7, data: {} }], 'as the old page sent it: its writer and seq');
    assert.equal(await deliverHandoff(account, 3, { scope }), null, 'once');
    map.set('groddle-save-handoff', JSON.stringify({ player: 3, body: '{}' }));
    let aborted = false;
    const hung = {
      deliverHandoff: (_body, opts) => new Promise(() => {
        opts?.signal?.addEventListener?.('abort', () => { aborted = true; });
      }),
    };
    assert.equal(await deliverHandoff(hung, 3, { scope, waitMs: 20 }), null, 'a hung site never holds the game');
    assert.equal(aborted, true, 'timed-out handoff PUT is aborted so it does not linger and race the boot read');
    const f = routedFetch({ 'groddle/v1/save': { status: 200, body: { version: 5, superseded: true } } });
    const ctrl = new AbortController();
    const r = await createMinnAccount({ baseUri: BASE, fetch: f.fn, nonce: 'abcdef0123' }).deliverHandoff('{"version":4,"writer":"old0old0old0old0","seq":7,"data":{}}', { signal: ctrl.signal });
    assert.equal(r.status, 200);
    assert.equal(f.calls[0].method, 'PUT');
    assert.equal(JSON.parse(f.calls[0].body).seq, 7);
  });

  it('asks other tabs to stand down, then reads the save as this page (ticket 21)', () => {
    const src = read('public/js/online-boot.js');
    assert.ok(src.indexOf('await deliverHandoff(account') < src.indexOf('await claimCharacter('), 'the page before\'s last write goes in first');
    const claim = src.indexOf('await claimCharacter(');
    const readAt = src.indexOf('await account.multiplayerSave({ writer })');
    assert.ok(claim > 0 && readAt > claim, 'the other tab saves first, then this one reads');
    assert.ok(src.indexOf('bootDataFrom({ account, session, save, writer })') > readAt);
  });

  it('a stopped save always says so over the game, with a way out for each state (ticket 21)', () => {
    for (const state of SAVE_STOPPED) {
      // G737: a held save is said by the game's own save card (js/save-trouble.js), not a second card here.
      if (state === 'held') continue;
      const said = saveAlertFor(state, {});
      assert.ok(said?.title && said.body && said.buttons.length, state);
    }
    assert.equal(saveAlertFor('held', {}), null, 'held: the game card says it');
    for (const state of ['saved', 'pending', 'saving', 'offline']) assert.equal(saveAlertFor(state, {}), null, state);
    const two = saveAlertFor('elsewhere', { confirmedAt: '2026-11-01T06:52:00Z', otherUpdatedAt: '2026-11-01T06:53:00Z' });
    assert.deepEqual(two.buttons.map(([c]) => c), ['load', 'keep'], 'loading the other save first; keeping this one replaces it');
    assert.equal(two.lines.length, 3, 'when each was saved, and what keeping does');
    assert.deepEqual(saveAlertFor('elsewhere', { by: 'window' }).buttons.map(([c]) => c), ['load'], 'a tab that saved and stood down only offers to play here');
    // Offline, the last write failed: the alert never says this tab saved (messages audit, unconfirmed list).
    assert.match(saveAlertFor('elsewhere', { by: 'window' }).body, /this tab saved your game and stopped/);
    assert.match(saveAlertFor('elsewhere', { by: 'window', unsaved: true }).body, /^You opened your character in another tab, so this tab stopped\. Its last change could not be saved\./);
    assert.match(readFileSync(new URL('../public/js/save-store.js', import.meta.url), 'utf8'), /const unsaved = dirty;[\s\S]{0,240}\.\.\.\(unsaved \? \{ unsaved: true \} : \{\}\)/);
    assert.deepEqual(saveAlertFor('error', { message: 'Too big.' }).lines, ['Too big.']);
    const words = JSON.stringify(SAVE_ALERT_COPY, (k, v) => (typeof v === 'function' ? v('7:24 PM') : v));
    assert.ok(!words.includes('—') && !/glitch/i.test(words), 'plain copy');
  });

  it('refuses a save that is not a multiplayer save', () => {
    const account = { urls: minnUrls(BASE), nonce: '' };
    assert.throws(() => bootDataFrom({ account, session: {}, save: { version: 1, data: { kind: 'groddle-solo', format: 1, entries: {} } } }), /not a multiplayer save/);
  });

  it('never imports the save store (it must load the save before the store does)', () => {
    const src = read('public/js/online-boot.js');
    assert.doesNotMatch(src, /from '[^']*save-store\.js/);
    assert.doesNotMatch(read('public/js/minn-account.js'), /from '[^']*save-store\.js/);
    assert.doesNotMatch(read('public/js/minn-account-core.js'), /from '[^']*save-store\.js/);
    assert.match(src, /window\.GRODDLE_MP_BOOT = bootDataFrom/);
    assert.ok(src.indexOf('window.GRODDLE_MP_BOOT =') < src.indexOf("game.type = 'module'"), 'the save is in place before game.js is added');
  });

  it('the server-trouble cards are Tiny Speck\'s, with the Juju Boss on them', () => {
    assert.equal(GATE_COPY.offline.title, 'Oh no!');
    assert.match(GATE_COPY.offline.body[0], /Perhaps the bad joojoos have run amok\.$/);
    assert.equal(GATE_COPY['load-failed'].title, 'Oh no!');
    assert.deepEqual([...JUJU_BOSS_GATES], ['offline', 'load-failed']);
    const page = read('public/play/online/index.html');
    assert.match(page, /\.online-boss \{[^}]*shaking-fists\.webp/);
    assert.match(page, /prefers-reduced-motion: reduce\) \{ \.online-boss/);
    // 24 cells of 104 x 114, the width its keyframes walk.
    const webp = readFileSync(join(root, 'public/assets/sprites/juju_boss/shaking-fists.webp'));
    assert.equal(webp.toString('latin1', 0, 4), 'RIFF');
    assert.match(page, /background-position: -2496px 0/);
    const src = read('public/js/online-boot.js');
    assert.match(src, /JUJU_BOSS_GATES\.includes\(state\)\) card\.prepend/);
  });

  it('gate copy is plain, with no em-dashes', () => {
    for (const [state, { title, body }] of Object.entries(GATE_COPY)) {
      for (const line of [title, ...body]) assert.doesNotMatch(line, /—/, state);
    }
  });
});

describe('account backup feature', () => {
  it('is registered last in features/index.js and stays out of multiplayer and practice', async () => {
    assert.equal(FEATURES.at(-1), accountBackupFeature);
    assert.equal(accountBackupFeature.id, 'account-backup');
    let asked = false;
    globalThis.document = undefined;
    accountBackupFeature.init({ mode: 'multiplayer', setData() { asked = true; } });
    assert.equal(asked, false);
    const src = read('public/js/features/account-backup-feature.js');
    assert.match(src, /if \(typeof document === 'undefined' \|\| globalThis\.groddlePractice === true\) return;/);
    assert.match(src, /if \(engine\.mode === 'multiplayer'\) \{\n\s*installSignOut\(engine\);\n\s*return;/, 'multiplayer gets only Sign out');
    assert.match(src, /if \(engine\.mode !== 'solo'\) return;/);
    delete globalThis.document;
  });

  it('a new backup takes the first empty slot, else replaces the oldest', () => {
    assert.deepEqual(slotForNewBackup([], 3), { slot: 1, replaces: null });
    assert.deepEqual(slotForNewBackup([{ slot: 1, madeAt: 'b' }, { slot: 3, madeAt: 'a' }], 3), { slot: 2, replaces: null });
    const full = [{ slot: 1, madeAt: '2026-10-25T10:00:00Z' }, { slot: 2, madeAt: '2026-10-24T10:00:00Z' }, { slot: 3, madeAt: '2026-10-25T09:00:00Z' }];
    assert.equal(slotForNewBackup(full, 3).slot, 2);
    assert.equal(slotForNewBackup(full, 3).replaces, full[1]);
  });

  it('asks before a restore only when the local game was saved after the backup', () => {
    const at = (savedAt) => ({ playerState: JSON.stringify({ savedAt }) });
    assert.equal(restoreNeedsAsking(at(2000), at(1000)).ask, true);
    assert.equal(restoreNeedsAsking(at(1000), at(2000)).ask, false);
    assert.equal(restoreNeedsAsking(null, at(2000)).ask, false, 'no local game: nothing to lose');
    assert.equal(restoreNeedsAsking(at(1000), at(1000)).ask, false);
  });

  it('sizes read as KB or MB', () => {
    assert.equal(sizeLabel(300), '1 KB');
    assert.equal(sizeLabel(150_000), '146 KB');
    assert.equal(sizeLabel(2.5 * 1024 * 1024), '2.5 MB');
  });

  it('restores through the solo store only, and freezes the running game first', () => {
    const src = read('public/js/features/account-backup-feature.js');
    assert.match(src, /freezeSoloSaves\(\);\n\s*restoreSoloSave\(backup\.data\);/);
    assert.doesNotMatch(src, /createMultiplayerSaveStore|GRODDLE_MP_BOOT|groddle\/v1\/save/);
  });

  it('a solo game on the Groddle site has a Menu way into multiplayer (the start card only asks on a new game)', () => {
    const src = read('public/js/features/account-backup-feature.js');
    assert.match(src, /if \(!session\.minn\) return;[\s\S]*id: 'multiplayer-btn'[\s\S]*location\.href = multiplayerEntryUrl\(document\.baseURI\)/);
    // /play/ sets <base href="../">: the base URI is the site root.
    assert.equal(multiplayerEntryUrl('https://groddle.localhost/'), 'https://groddle.localhost/play/online/');
  });

  it('folder paths without their slash go on to the slashed page (/play/online), query kept', { skip: skipWithoutSite }, () => {
    const pages = readFileSync(join(ext, 'src', 'StaticPages.php'), 'utf8');
    assert.match(pages, /#\[Route\(Method::Get, '\/\{folder:\[a-z0-9\]\[a-z0-9_-\]\*\(\?:\/\[a-z0-9\]\[a-z0-9_-\]\*\)\*\}', policy: new Policy\(Access::Public\)\)\]\n\s*public function bare/);
    assert.match(pages, /\$this->root->indexFor\(\$folder\) === null\) \{\n\s*throw new RouteMiss\(\);/, 'only built folders redirect');
    assert.match(pages, /Response::redirect\("\/\{\$folder\}\/\{\$query\}", 301\)/);
  });
});

describe('Groddle extension: accounts (groddle-afternoon-site)', { skip: skipWithoutSite }, () => {
  const manifest = HAS_SITE ? JSON.parse(readFileSync(join(ext, 'minn.json'), 'utf8')) : {};
  const src = (f) => readFileSync(join(ext, 'src', f), 'utf8');

  it('declares its tables under its own names, with the keys the routes rely on', () => {
    assert.deepEqual(Object.keys(manifest.tables).sort(), ['groddle_admin_actions', 'groddle_admin_teleports', 'groddle_analytics_daily', 'groddle_analytics_seen', 'groddle_apartment_keys', 'groddle_auctions', 'groddle_bans', 'groddle_board_notes', 'groddle_board_pictures', 'groddle_board_reports', 'groddle_boards', 'groddle_book_readers', 'groddle_buddies', 'groddle_buddy_chat_people', 'groddle_buddy_chats', 'groddle_builder_assets', 'groddle_builder_drafts', 'groddle_builder_keys', 'groddle_builder_nonces', 'groddle_builder_revisions', 'groddle_butler_gift', 'groddle_butler_gifted', 'groddle_butler_parcels', 'groddle_butler_visits', 'groddle_character_logins', 'groddle_chat_held', 'groddle_chat_helpers', 'groddle_chat_line_revisions', 'groddle_chat_lines', 'groddle_chat_pins', 'groddle_chat_places', 'groddle_chat_poll_picks', 'groddle_chat_polls', 'groddle_clothes', 'groddle_clothes_reports', 'groddle_clothing_inbox', 'groddle_community_bans', 'groddle_community_boards', 'groddle_community_edits', 'groddle_community_notices', 'groddle_community_posts', 'groddle_community_reactions', 'groddle_community_reports', 'groddle_community_threads', 'groddle_contribute_costs', 'groddle_contribute_gifts', 'groddle_contribute_ledger', 'groddle_contribute_prices', 'groddle_drops', 'groddle_email_changes', 'groddle_event_guests', 'groddle_events', 'groddle_explainer_calls', 'groddle_explainer_history', 'groddle_explainer_idea_history', 'groddle_explainer_ideas', 'groddle_explainer_rounds', 'groddle_furniture_sales', 'groddle_gifts', 'groddle_glitchmas_cards', 'groddle_greeters', 'groddle_greets', 'groddle_group_about', 'groddle_group_bank_log', 'groddle_group_extras', 'groddle_group_halls', 'groddle_group_invites', 'groddle_group_members', 'groddle_group_removals', 'groddle_group_requests', 'groddle_group_titles', 'groddle_groups', 'groddle_hall_bays', 'groddle_hall_book_log', 'groddle_hall_book_reports', 'groddle_hall_books', 'groddle_hall_boxes', 'groddle_hall_free', 'groddle_hall_guestbook', 'groddle_hall_guestbook_reports', 'groddle_hall_guestbook_seen', 'groddle_hall_motion_picks', 'groddle_hall_motion_votes', 'groddle_hall_motions', 'groddle_hall_notes', 'groddle_hall_ops', 'groddle_hall_pool', 'groddle_hall_pool_runs', 'groddle_hall_refunds', 'groddle_hall_social', 'groddle_home_box_ops', 'groddle_home_boxes', 'groddle_home_icons', 'groddle_home_keys', 'groddle_home_machines', 'groddle_home_pool', 'groddle_home_pool_marks', 'groddle_home_restored', 'groddle_home_signposts', 'groddle_home_swaps', 'groddle_home_tending', 'groddle_home_visitors', 'groddle_home_yard', 'groddle_home_yard_stock', 'groddle_house_floors', 'groddle_house_keys', 'groddle_idea_list', 'groddle_idea_reports', 'groddle_ignores', 'groddle_im_line_revisions', 'groddle_im_lines', 'groddle_leaderboard', 'groddle_ledger', 'groddle_ledger_credited', 'groddle_ledger_items', 'groddle_ledger_log', 'groddle_ledger_outcomes', 'groddle_made_lines', 'groddle_made_requests', 'groddle_mail_sends', 'groddle_map_keys', 'groddle_map_plays', 'groddle_map_version_plays', 'groddle_map_version_votes', 'groddle_map_versions', 'groddle_map_vote_log', 'groddle_map_votes', 'groddle_message_pictures', 'groddle_mod_actions', 'groddle_mod_holds', 'groddle_mod_knocks', 'groddle_mod_reports', 'groddle_mod_restrictions', 'groddle_mod_reviews', 'groddle_mod_tokens', 'groddle_mp_save_backups', 'groddle_mp_saves', 'groddle_place_access', 'groddle_play_batches', 'groddle_player_mail', 'groddle_player_net', 'groddle_player_renames', 'groddle_player_reports', 'groddle_players', 'groddle_profiles', 'groddle_quarter_lots', 'groddle_quarter_ops', 'groddle_report_credit_items', 'groddle_report_credits', 'groddle_save_errors', 'groddle_signups', 'groddle_snap_reports', 'groddle_snaps', 'groddle_solo_backups', 'groddle_street_days', 'groddle_stripe_events', 'groddle_stuck_presses', 'groddle_support_payments', 'groddle_supports', 'groddle_ticket_drafts', 'groddle_ticket_files', 'groddle_ticket_message_reactions', 'groddle_ticket_message_revisions', 'groddle_ticket_messages', 'groddle_ticket_pictures', 'groddle_tickets', 'groddle_tower_guestbook', 'groddle_tower_guestbook_reports', 'groddle_tower_guestbook_seen', 'groddle_trades']);
    assert.ok(manifest.tables.groddle_players.includes('UNIQUE KEY name_key (name_key)'), 'no two characters share a name, whatever its letter case');
    assert.ok(manifest.tables.groddle_mp_saves.includes('PRIMARY KEY  (user_id)'), 'one multiplayer save per user');
    assert.ok(manifest.tables.groddle_solo_backups.includes('PRIMARY KEY  (user_id,slot)'), 'one backup per slot');
    for (const col of ['user_id', 'data', 'version', 'updated_at']) assert.ok(manifest.tables.groddle_mp_saves.some((l) => l.startsWith(`${col} `)), col);
    for (const col of ['user_id', 'slot', 'data', 'made_at', 'game_day', 'size']) assert.ok(manifest.tables.groddle_solo_backups.some((l) => l.startsWith(`${col} `)), col);
  });

  it('knows the same save entries as the game', () => {
    const entries = src('SaveShape.php').match(/public const ENTRIES = \[([^\]]+)\]/)[1].match(/'([a-zA-Z]+)'/g).map((s) => s.slice(1, -1));
    assert.deepEqual(entries, [...SAVE_ENTRY_NAMES]);
  });

  it('registers groddle/v1 REST routes: me open to anyone, every save, backup, realtime and buddy route signed-in', () => {
    assert.match(src('Extension.php'), /\$rest = \[new Player\(\$minn\), new PlayerAccount\(\$minn\), new MultiplayerSave\(\$minn\), new SoloBackups\(\$minn\), new RealtimeTicket\(\$minn\), new Buddies\(\$minn\)(?:, new \w+\(\$minn\))*\];[\s\S]*?\$minn->rest\(self::banGuard\(\$minn, \$rest\), \.\.\.\$rest\);/);
    const routes = [];
    for (const f of ['Player.php', 'PlayerAccount.php', 'MultiplayerSave.php', 'SoloBackups.php', 'RealtimeTicket.php', 'Buddies.php']) {
      for (const m of src(f).matchAll(/#\[Route\(Method::(\w+), '([^']+)', policy: new Policy\(Access::(\w+)\)\)\]/g)) routes.push(`${m[1]} ${m[2]} ${m[3]}`);
    }
    assert.deepEqual(routes.sort(), [
      'Delete /groddle/v1/backups/{slot:\\d+} SignedIn',
      'Delete /groddle/v1/buddies/ignores/{id:\\d+} SignedIn',
      'Delete /groddle/v1/buddies/{id:\\d+} SignedIn',
      'Delete /groddle/v1/session Public',
      'Get /groddle/v1/account/options Public',
      'Get /groddle/v1/backups SignedIn',
      'Get /groddle/v1/backups/{slot:\\d+} SignedIn',
      'Get /groddle/v1/buddies SignedIn',
      'Get /groddle/v1/me Public',
      'Get /groddle/v1/save SignedIn',
      'Post /groddle/v1/account/email/confirm Public',
      'Post /groddle/v1/buddies SignedIn',
      'Post /groddle/v1/buddies/ignores SignedIn',
      'Post /groddle/v1/password-reset Public',
      'Post /groddle/v1/password-reset/confirm Public',
      'Post /groddle/v1/players Public',
      'Post /groddle/v1/players/resend Public',
      'Post /groddle/v1/players/verify Public',
      'Post /groddle/v1/realtime SignedIn',
      'Post /groddle/v1/session Public',
      'Put /groddle/v1/account/email SignedIn',
      'Put /groddle/v1/account/password SignedIn',
      'Put /groddle/v1/backups/{slot:\\d+} SignedIn',
      'Put /groddle/v1/buddies/{id:\\d+}/pin SignedIn',
      'Put /groddle/v1/save SignedIn',
    ]);
  });

  it('signs realtime tickets the way the server\'s ticket.go checks them, for a minute, with the secret outside the webroot', { skip: skipWithoutServer }, () => {
    const ticket = src('RealtimeTicket.php');
    assert.match(ticket, /public const TTL = 60;/);
    assert.match(ticket, /hash_hmac\('sha256', \$body, \$secret, true\)/);
    assert.match(ticket, /strtr\(base64_encode\(\$bytes\), '\+\/', '-_'\), '='/, 'base64url without padding');
    assert.match(ticket, /'jti' => bin2hex\(random_bytes\(8\)\)/, 'a ticket works once');
    assert.match(ticket, /dirname\(rtrim\(ABSPATH, '\/'\)\) \. '\/realtime\.secret'/, 'beside the webroot, never in it');
    const go = readFileSync(serverPath('ticket.go'), 'utf8');
    for (const field of ['sub', 'name', 'iat', 'exp', 'jti']) assert.match(go, new RegExp(`json:"${field}"`), field);
    assert.match(go, /hmac\.New\(sha256\.New, t\.secret\)/);
    assert.match(go, /base64\.RawURLEncoding/);
  });

  it('reads and writes only the signed-in caller\'s rows, with the version check in the write itself', () => {
    const save = src('MultiplayerSave.php');
    assert.match(save, /UPDATE \{\$table\} SET data = \?, level = \?, version = version \+ 1, updated_at = \?, writer = \?, seq = \? WHERE user_id = \? AND version = \?/);
    assert.match(save, /'groddle_save_elsewhere'[^;]*409/);
    assert.match(save, /INSERT IGNORE INTO \{\$table\}/);
    assert.match(save, /'groddle_save_conflict'[^;]*409/);
    for (const f of ['MultiplayerSave.php', 'SoloBackups.php']) {
      for (const q of src(f).matchAll(/"((?:SELECT|UPDATE|DELETE|REPLACE|INSERT)[^"]*)"/g)) assert.match(q[1], /user_id/, `${f}: ${q[1]}`);
      assert.doesNotMatch(src(f), /\$request->(?:query|json\(\))\[?'?user/, 'the user is never read from the request');
    }
    assert.doesNotMatch(src('SoloBackups.php'), /groddle_mp_saves|MultiplayerSave::TABLE/, 'backups never touch the multiplayer save');
    assert.doesNotMatch(src('MultiplayerSave.php'), /groddle_solo_backups|SoloBackups::TABLE/);
  });

  it('players sign up by email and a character name: the username underneath is made up, the role is always subscriber', () => {
    const acct = src('PlayerAccount.php');
    assert.match(acct, /->registerQuietly\('player-' \. bin2hex\(random_bytes\(5\)\), \$email, \$password, \$name, self::ROLE\)/);
    assert.match(acct, /public const ROLE = 'subscriber';/, 'players never edit, so they never get the Minn bar');
    assert.match(acct, /\(new Characters\(\$this->minn->db\)\)->taken\(\$name\)/, 'no two players share a name');
    assert.match(src('Characters.php'), /WHERE name_key = \?/);
    assert.match(src('Characters.php'), /LOWER\(display_name\) = \?/, 'nor a name an existing account shows');
    assert.match(acct, /->signIn\(\$answer, \$email, \$password\)/, 'sign-in is by email');
    assert.ok(acct.includes("'/play/online/'") && acct.includes("$page . '#reset=' . rawurlencode($key) . '&login=' . rawurlencode($login)"), 'a reset link opens the game, the key in the fragment');
    assert.doesNotMatch(acct, /\$body\['username'\]/, 'no route reads a username');
    assert.equal(acct.match(/\$body\['login'\]/g)?.length, 1, 'only the reset confirm reads a login: the one the mailed link carried');
    assert.match(src('Player.php'), /'name' => \$characters->nameOf\(\$user\)/, 'the game shows the character name, not a display name a profile can change');
    assert.match(src('RealtimeTicket.php'), /'name' => \(new Characters\(\$this->minn->db\)\)->nameOf\(\$user\)/, 'other players see it too');
    assert.match(acct, /\(new Characters\(\$this->minn->db\)\)->claim\(\$made->id, \$name\)/);
  });

  it('runs no WordPress function (the engine\'s classes only)', () => {
    for (const f of ['Player.php', 'PlayerAccount.php', 'PlayerMail.php', 'Characters.php', 'MultiplayerSave.php', 'SoloBackups.php', 'SaveShape.php']) {
      assert.doesNotMatch(src(f), /\b(?:get_option|wp_[a-z_]+|current_user_can|get_current_user_id|esc_[a-z]+|\$wpdb)\s*\(/, f);
    }
  });

  const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
  it('the reset email: HTML in the site\'s look, from Groddle Afternoon, the character named and escaped, the username only inside the link', { skip: !existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)' }, () => {
    const mail = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/minn-accounts/player-mail.php'), engine, ext], { encoding: 'utf8' }));
    assert.equal(mail.subject, 'Reset your Groddle Afternoon password');
    assert.deepEqual(mail.headers, ['Content-Type: text/html; charset=UTF-8', 'From: Groddle Afternoon <noreply@groddle.example>']);
    assert.equal(mail.named[1], 'From: Groddle Afternoon <hello@groddle.example>', 'groddle_mail_from names the address');
    assert.equal(mail.bad[1], 'From: Groddle Afternoon <noreply@groddle.example>', 'an option that is not an address falls back');
    assert.match(mail.html, /Hi <strong>Zz &lt;b&gt;Bold&lt;\/b&gt; &amp; Co<\/strong>,/, 'the character name is escaped');
    assert.match(mail.html, /href="https:\/\/groddle\.example\/play\/online\/#reset=AbC123&amp;login=player-0123abcdef"/);
    assert.match(mail.html, /src="https:\/\/groddle\.example\/apple-touch-icon\.png"/, 'the mark from the site, absolute');
    assert.match(mail.html, /background:#dcefc9/, 'the site\'s moss background');
    assert.match(mail.html, /background:#e58b3f/, 'the orange Play button');
    const outsideLink = mail.html.replaceAll(/#reset=[^"<]+/g, '');
    assert.doesNotMatch(outsideLink, /player-[0-9a-f]{10}|username/i, 'no username anywhere but the link');
    assert.doesNotMatch(mail.html, /\u2014/, 'no em-dashes');
  });
  it('SaveShape checks the shape and the size, nothing more (php, when the engine is here)', { skip: !existsSync(join(engine, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)' }, () => {
    const out = execFileSync(PHP, [join(root, 'tests/fixtures/minn-accounts/save-shape.php'), engine, ext], { encoding: 'utf8' });
    const rows = JSON.parse(out);
    assert.deepEqual(rows, {
      solo: 'ok',
      multiplayer: 'ok',
      emptyMultiplayer: 'ok:{"kind":"groddle-multiplayer","format":1,"entries":{}}',
      soloAsMultiplayer: 'groddle_save_kind:400',
      multiplayerAsSolo: 'groddle_save_kind:400',
      unknownEntry: 'groddle_save_invalid:400',
      nonString: 'groddle_save_invalid:400',
      listEntries: 'groddle_save_invalid:400',
      soloWithoutPlayer: 'groddle_save_invalid:400',
      format2: 'groddle_save_format:400',
      tooLarge: 'groddle_save_too_large:413',
      time: '2026-10-25T18:00:00Z',
    });
  });
});

// The phone companion loads js/minn-account-core.js alone (its 240 KB budget); the game's
// createMinnAccount is that plus every call only the game makes.
describe('createMinnAccount: the core and the game\'s calls', () => {
  const opts = { baseUri: 'https://groddle.localhost/', nonce: 'abcdef0123' };
  const answer = (nonce) => ({ status: 200, ok: true, headers: { get: () => nonce }, json: async () => ({}), text: async () => '' });

  it('one account with every call: the core\'s and the game\'s', async () => {
    const { createMinnAccountCore, minnUrls: coreUrls } = await import('../public/js/minn-account-core.js?v=c79f653a');
    const core = createMinnAccountCore(opts);
    const full = createMinnAccount(opts);
    for (const name of Object.keys(core)) assert.ok(name in full, name);
    // #636: profile() and saveAbout() moved to the core: the phone page's Account tab writes the description.
    for (const name of ['profile', 'saveAbout']) assert.equal(typeof core[name], 'function', name);
    for (const name of ['realtimeTicket', 'addBuddy', 'groups', 'editGroup', 'home', 'radiance', 'teleportation', 'auctions', 'sendMail', 'snaps', 'listBackups', 'reportBug']) {
      assert.equal(typeof full[name], 'function', name);
      assert.equal(core[name], undefined, `${name} stays out of the phone`);
    }
    assert.equal(Object.keys(full).length, 185, 'no call lost in the move (I922 setChatSwears; W387 ideaList; I922 hideChannelLine and slowChannel; I960 removeFromGroup and letBackInGroup; I1344 buddyChat; I1345 chatExtras; I1346 statusWords and setStatusWords; I1341 chatPlaces; I1309 nameColours and setNameColour; I1342 searchChat; I961 buddySnaps; I861 butlerGiven; I886 setHallBoardMotionMulti; I804 askToJoinGroup, takeBackGroupAsk and answerGroupAsk; #1926 pinBuddy; I838 clothingMine, clothingAsk, clothingChange and clothingMade; I774 currantsHistory; I779 vendorBuyBack; #1545 lockBook and editBookPage; placelock placeAccess and setPlaceAccess; library408 nameHallBay; mail1206 markMailRead and deleteMail; #846 homeFloorDrops; groupadmin handOverGroup; hallux groupSkills; keepChats, Austin 2026-12-02; notes2 reportAuctionNote; hallbooks1203 hallLibrary, hallBook, shelveHallBook, takeHallBook, reportHallBook, hallCharter and setHallTitle; G567 added deleteChannelLine; alternate characters seven; confirmEmail; G872 reportPlayer; G1213 nameChange and changeName; G1186 quarter; #807 quarterLook; I502 unlockAbodeSlot; G1240 setSnapPublic; G1283 uploadTower; #698 editGroup; G1302 iconAct and homeIcons; greeters greeterState, optInGreeter, optOutGreeter, greet; Find Sellers boxSellers; #891 reportGroundNote; #897 framedSnap; Snap reports reportSnap; kitty1206 petCat and namePetCat; tphard teleportation; callfixes unbindHallBook; I342 editSnap; books publishBook and book; R63 publishGlitchmasCard and glitchmasCard; #1298 chatPersonByName; chat/IM edits, hosted events, hall notes, explainer, #1454 hall motions, #1792 reportSaveError)');
    assert.equal(minnUrls, coreUrls, 'one minnUrls, whichever file it is imported from');
  });

  it('the nonce stays live on the full account: a game call\'s answer updates what the core reads', async () => {
    const seen = [];
    const fetch = async (url, init) => {
      seen.push(init.headers['X-WP-Nonce']);
      return answer(seen.length === 1 ? 'fedcba9876' : null);
    };
    const a = createMinnAccount({ ...opts, fetch });
    assert.equal(a.nonce, 'abcdef0123');
    await a.groups();
    assert.equal(a.nonce, 'fedcba9876', 'a getter, not a copied value');
    await a.buddies();
    assert.deepEqual(seen, ['abcdef0123', 'fedcba9876'], 'game and core calls share one nonce');
  });
});

describe('the door a visit came through (home `via`), as the site is told it', () => {
  const askedWith = async (via) => {
    const calls = [];
    const fetch = async (url) => { calls.push(String(url)); return { status: 200, ok: true, headers: { get: () => null }, json: async () => ({}), text: async () => '{}' }; };
    await createMinnAccount({ baseUri: 'https://groddle.localhost/', fetch, nonce: 'abc' }).home(7, '', via).catch(() => null);
    return new URL(calls.find((u) => u.includes('homes/7'))).searchParams.get('via');
  };

  it('a Quarter lot, an apartment, a treehouse and a model home, each by its number', async () => {
    for (const via of ['lot', 'apartment', 'apartment:1', 'treehouse', 'treehouse:12', 'model:1', 'model:99', 'lot:1', 'lot:12']) assert.equal(await askedWith(via), via);
  });

  it('a model home is never asked for without its number, nor anything that is no door on a street', async () => {
    for (const via of ['model', 'model:0', 'model:100', 'house', 'apartment:0', 'apartment:x', 'castle:1', 'lot:0', 'lot:x', 'model:1&key=1', '', null, undefined]) assert.equal(await askedWith(via), null, String(via));
  });
});

/**
 * Austin's calls of 2026-12-02 on the site (groddle-afternoon-site src/Groups.php), run on a
 * throwaway MariaDB database by tests/fixtures/groups/group-chats.php:
 * - An invitation is told to the realtime server (group_invite, the server repo's
 *   group_invite.go), so the invitee's game hears it at once; before, the site only stored the row
 *   and the game learned of it at load or every 30 minutes. Glitch told the invitee
 *   (groups/group.js 1203-1235 invite: groups_invited).
 * - The chats a character keeps open are kept per character (PUT groddle/v1/groups/chats, user
 *   meta groddle_chats) and carried in every groups answer, so a phone and a computer match; before,
 *   each browser kept its own (localStorage groddle-chats:<id>). The game's side is
 *   tests/group-chats-kept.test.js.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, HAS_SITE, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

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
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const hasPhp = HAS_PHP;
// A PHP that has mysqli as a module only (Arch's) gets it loaded.
const phpArgs = hasPhp && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && hasPhp && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('group invitations and kept chats on a throwaway database (Groups)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/groups/group-chats.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('an invitation is told to the realtime server, signed, with who and what', () => {
    assert.equal(r.invite.status, 201);
    assert.equal(r.invite.calls.length, 1);
    assert.match(r.invite.calls[0].url, /\/ws\?call=group_invite$/);
    assert.deepEqual(r.invite.calls[0].body, { player: 931, group: r.invite.beaInvites[0][0], name: 'Zebra Club', by: 'Zz Ada' });
    assert.equal(r.invite.calls[0].signed, true);
    assert.deepEqual(r.invite.beaInvites.map((i) => i.slice(1)), [['Zebra Club', 'Zz Ada']]);
  });

  it('a refused invitation calls nobody, and one the server does not answer is kept', () => {
    assert.deepEqual([r.inviteAgain.status, r.inviteAgain.calls], [409, 1]);
    assert.deepEqual(r.inviteOffline, { status: 201, tried: 1, cyInvites: 1 });
  });

  it('keeps the chats per character: PUT groddle/v1/groups/chats, signed in', () => {
    assert.deepEqual(r.route, { method: 'PUT', path: '/groddle/v1/groups/chats', access: 'SignedIn' });
    assert.equal(r.chatsBefore, null, 'none stored yet: the game sends what this browser kept, once');
    const want = { channels: ['help', 'trade'], muted: ['group:12', 'help'], closed: [12, 13], quiet: [] };
    assert.deepEqual(r.keep, { status: 200, body: { chats: want } }, 'checked: known channels, chat names and group ids, each once');
    assert.deepEqual(r.chatsAfter, want, 'every groups answer carries them');
    assert.equal(r.adaChats, 'none', 'another character keeps their own');
    assert.deepEqual(r.cleared.body.chats, { channels: [], muted: [], closed: [], quiet: [] });
    assert.deepEqual([r.bad.status, r.bad.code], [400, 'groddle_chats_invalid']);
    assert.deepEqual(r.afterBad, { channels: [], muted: [], closed: [], quiet: [] }, 'a refused body changes nothing');
    assert.equal(r.manyClosed, 64);
    // calls1203: a first list's quiet groups, checked, never also closed.
    assert.deepEqual(r.quiet, { channels: [], muted: [], closed: [12], quiet: [14, 15] });
    assert.deepEqual([r.badQuiet.status, r.badQuiet.code], [400, 'groddle_chats_invalid']);
    assert.equal(r.cache, 'private, no-store');
  });
});

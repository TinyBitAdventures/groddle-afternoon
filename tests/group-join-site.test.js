/**
 * groupjoin (Austin 2026-12-12), the site's side (groddle-afternoon-site src/Groups.php), run on a
 * throwaway MariaDB database by tests/fixtures/groups/group-join.php:
 * - The invitations list carries each group's description and public or private (Groups::card), which
 *   the game's invitation card and Invitations list now show (tests/group-join-clarity.test.js).
 * - Joining keeps who sent the invitation on the membership (groddle_group_members.invited_by, an
 *   additive column; 0 for a public group joined without one), read before the invitation row goes.
 *   Not shown to players: for traces, as a player once joined a group from an invitation without
 *   knowing which group it was. Glitch kept the inviter on the invitation (groups/group.js 1203-1235).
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
const phpArgs = HAS_PHP && spawnSync(PHP, ['-r', 'exit(class_exists("mysqli") ? 0 : 1);']).status !== 0 ? ['-d', 'extension=mysqli'] : [];
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, [...phpArgs, '-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('joining keeps who invited you; invitations say what the group is (Groups)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/groups/group-join.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('minn.json adds invited_by to the members table, with a default (additive)', () => {
    assert.deepEqual(r.column, ['invited_by bigint(20) unsigned NOT NULL DEFAULT 0']);
  });

  it('an invitation in the list carries the group\'s description and mode', () => {
    assert.equal(r.invite, 201);
    assert.deepEqual(r.card, { name: 'Doon-Doon-Doon', description: 'Quoin runs on Sundays.', mode: 'private', members: 1, invitedBy: 'Zz Ada' });
  });

  it('joining from an invitation keeps who sent it, and takes up the invitation', () => {
    assert.equal(r.join, 200);
    assert.deepEqual(r.beaRow, { role: 'member', invited_by: 930 });
    assert.equal(r.inviteLeft, 0);
    assert.equal(r.again, 200);
    assert.deepEqual(r.beaRowAgain, { role: 'member', invited_by: 930 }, 'joining again changes nothing');
    assert.deepEqual(r.adaRow, { role: 'member', invited_by: 932 }, 'a public group\'s invitation too');
  });

  it('a public group joined uninvited, and the founder, have nobody; private still needs an invitation', () => {
    assert.equal(r.diJoin, 200);
    assert.deepEqual(r.diRow, { role: 'member', invited_by: 0 });
    assert.deepEqual(r.founderRow, { role: 'admin', invited_by: 0 });
    assert.deepEqual([r.diPrivate.status, r.diPrivate.code], [404, 'groddle_group_missing']);
    assert.equal(r.diPrivateRow, null);
  });

  it('no answer to a player carries it', () => {
    assert.doesNotMatch(r.beaAnswer, /invited_by|invitedBy":\{"id":930/);
    assert.ok(r.showAnswer && !r.showAnswer.includes('invited_by'));
  });
});

/**
 * Reports of a Garden Gnome's words are counted apart from reports of a player (groddle-afternoon-site
 * src/PlayerReports.php gnomeReports, src/DoorGnomes.php report): neither uses up the other, and no answer
 * to a gnome report tells whose gnome it is. A throwaway database, never the site's own tables.
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { HAS_SITE, SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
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
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const skip = (!HAS_SITE && skipWithoutSite) || (!HAS_PHP && phpSkip()) || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!db && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('gnome reports and player reports are counted apart', { skip }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(root, 'tests/fixtures/quarter/gnome-report-counts.php'), engineDir, SITE_DIR, join(root, 'public'), db.host, db.user, db.pass], { timeout: 60000, encoding: 'utf8' }));
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a gnome report does not turn away a report of its owner, so a refusal never hints whose gnome it is', () => {
    assert.equal(r.gnome.http, 201);
    assert.deepEqual([r.playerAfterGnome.http, r.playerAfterGnome.status], [201, 'reported']);
    assert.deepEqual([r.bystanderAfterGnome.http, r.bystanderAfterGnome.status], [201, 'reported'], 'the same answer as for one who owns no gnome');
    assert.equal(r.playerAgain.code, 'groddle_report_again', 'a second report of the same player still waits its hour');
  });

  it('nor does a player report turn away the gnome', () => {
    assert.deepEqual([r.gnomeAfterPlayer.http, r.gnomeAfterPlayer.status], [201, 'reported']);
  });

  it('the same words at the same door once a day; new words at once, and a new owner with the same words is not told apart', () => {
    assert.equal(r.gnomeAgain.status, 'already');
    assert.equal(r.soldSameWords.status, 'already');
    assert.equal(r.newWords.status, 'reported');
  });

  it('five a day each: neither limit counts the other', () => {
    assert.equal(r.sixthGnome.code, 'groddle_feedback_slow');
    assert.equal(r.playerWithGnomesFull.status, 'reported');
    assert.equal(r.sixthPlayer.code, 'groddle_report_slow');
    assert.equal(r.gnomeWithPlayersFull.status, 'reported');
  });

  it('a hidden owner, a shown one and a door that changed hands get the same words back', () => {
    const say = (x) => JSON.stringify({ ...x, ticket: 0 });
    assert.equal(say(r.gnome), say(r.gnomeShown));
    for (const x of [r.gnome, r.gnomeAgain, r.gnomeShown, r.newWords, r.soldSameWords, r.sixthGnome]) assert.doesNotMatch(JSON.stringify(x), /Zz |"owner"|"reported_id"|"7"|:7\b/);
  });
});

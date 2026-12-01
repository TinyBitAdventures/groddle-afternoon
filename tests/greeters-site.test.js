/**
 * Greeters on the site (Austin 2026-11-28, report #773: the Greeter Twig says it calls a greeter
 * but there were none). groddle-afternoon-site src/Greeters.php runs on a throwaway database
 * (tests/fixtures/greeters/greeters.php):
 *
 * - Opting in: the ledger's level 10 or more, the tutorial finished (skipped does not count; a character from before
 *   the tutorial, newxp status 'off', counts as finished), a multiplayer save; Austin's
 *   characters (users 1 and 54) are graduated and may always. Ineligible players get the reason.
 * - Greet tokens the realtime server signs (greeters.go, RealtimeTicket::sign's format) are the only
 *   way a greet is recorded or rated: forged, expired, someone else's or one's own other character's
 *   are refused; each rates once.
 * - Three Great!s (from full greeters and, ours, from new players) graduate a trainee (Glitch
 *   player.js 2817-2834). Trainees are called to new players too (Austin 2026-12-01, #868), so no
 *   rating is farmed: one counts only from a new character's greet (under level 10, no greeter, made
 *   at most 30 days before), and once for each new player and greeter. Three Meh.s with fewer Great!s than Meh.s take the badge away for 30 days
 *   (ours); a seed never loses it automatically.
 *
 * Run: GRODDLE_SITE_DIR=<site checkout> node --test tests/greeters-site.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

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
/** The reason a player who has not finished the tutorial is given (Greeters::TEXT_TUTORIAL). */
const TUTORIAL_TEXT = 'Finish the tutorial first. If you skipped it, the Magic Rock can send you back to Gentle Island to finish it.';
const site = (rel) => (HAS_SITE ? readFileSync(join(SITE_DIR, rel), 'utf8') : '');

describe('the greeter tables and routes are declared (minn.json, Extension.php)', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('two tables: who greets (opted, graduated, counts, bar) and each greet a token named', () => {
    const tables = JSON.parse(site('minn.json')).tables;
    assert.deepEqual(tables.groddle_greeters, [
      'user_id bigint(20) unsigned NOT NULL', 'opted tinyint(1) NOT NULL DEFAULT 0', 'graduated tinyint(1) NOT NULL DEFAULT 0',
      'great int(10) unsigned NOT NULL DEFAULT 0', 'meh int(10) unsigned NOT NULL DEFAULT 0', 'opted_at datetime DEFAULT NULL',
      'graduated_at datetime DEFAULT NULL', 'barred_until datetime DEFAULT NULL', 'barred_why varchar(12) DEFAULT NULL',
      'updated_at datetime NOT NULL', 'PRIMARY KEY  (user_id)',
    ]);
    assert.ok(tables.groddle_greets.includes('PRIMARY KEY  (n)'), 'a token is recorded and rated once');
    assert.ok(tables.groddle_greets.includes('KEY rater_greeter (rater_id,greeter_id)'), 'a block or report finds the greet');
  });

  it('the routes are signed-in only and registered', () => {
    const src = site('src/Greeters.php');
    for (const [m, path] of [['Get', 'me'], ['Post', 'me'], ['Delete', 'me'], ['Post', 'greets']]) {
      assert.match(src, new RegExp(`#\\[Route\\(Method::${m}, '/groddle/v1/greeters/${path}', policy: new Policy\\(Access::SignedIn\\)\\)\\]`), `${m} ${path}`);
    }
    assert.match(site('src/Extension.php'), /new Greeters\(\$minn\)/);
    for (const line of src.split('\n').filter((l) => /const TEXT_/.test(l))) assert.doesNotMatch(line, /—/, 'no em dash in what players read');
  });
});

describe('greeters on a throwaway database (src/Greeters.php)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [...phpArgs, join(GAME_DIR, 'tests/fixtures/greeters/greeters.php'), engineDir, SITE_DIR, db.host, db.user, db.pass], { timeout: 60000 }).toString());
  });

  it('level 10 and the tutorial finished, with a save; Austin\'s characters always; the reason otherwise', () => {
    assert.deepEqual(r.state['Zz Ada'], { eligible: true, why: '', text: '', level: 12, opted: false, graduated: false });
    assert.deepEqual(r.state['Zz Hal'], { eligible: true, why: '', text: '', level: 11, opted: false, graduated: false });
    assert.deepEqual(r.state['Zz Seed'], { eligible: true, why: '', text: '', level: 1, opted: false, graduated: true });
    assert.equal(r.state['Zz Bea'].why, 'level');
    assert.equal(r.state['Zz Bea'].text, "Greeters are level 10 or higher. You're level 5.");
    assert.equal(r.state['Zz Cy'].why, 'tutorial');
    assert.equal(r.state['Zz Di'].why, 'save');
    assert.deepEqual(r.optInRefused, {
      bea: { status: 400, code: 'groddle_greeter_level', message: "Greeters are level 10 or higher. You're level 5." },
      cy: { status: 400, code: 'groddle_greeter_tutorial', message: TUTORIAL_TEXT },
      di: { status: 400, code: 'groddle_greeter_save', message: 'Play online once first.' },
      ned: { status: 400, code: 'groddle_greeter_tutorial', message: TUTORIAL_TEXT },
    });
  });

  it('skipping the tutorial does not count (Austin 2026-11-28): only a finished one does, the replay\'s finish included', () => {
    for (const name of ['Zz Ned', 'Zz Pia', 'Zz Ray']) {
      assert.equal(r.state[name].why, 'tutorial', `${name} has not finished the tutorial`);
      assert.equal(r.state[name].eligible, false, name);
      assert.equal(r.state[name].text, TUTORIAL_TEXT, name);
    }
    assert.equal(r.state['Zz Cy'].text, TUTORIAL_TEXT);
    // Back to Gentle Island finished: status 'done', the quest completed (features/newxp-feature.js replayDone).
    assert.deepEqual(r.state['Zz Quy'], { eligible: true, why: '', text: '', level: 11, opted: false, graduated: false });
  });

  it('a character from before the tutorial (newxp status \'off\') counts as finished, as \'done\' does (Austin 2026-11-28)', () => {
    assert.deepEqual(r.state['Zz Ola'], { eligible: true, why: '', text: '', level: 12, opted: false, graduated: false });
  });

  it('opting in makes a trainee (a seed a full greeter), with the welcome', () => {
    assert.equal(r.optInAda.status, 200);
    assert.equal(r.optInAda.body.text, "You're a greeter in training. Your Greeter Badge is in your pack: unmute it to be called when a new player needs you. Three Great! ratings graduate you.");
    assert.equal(r.optInAda.body.trainee, true);
    assert.equal(r.optInAgain, 200);
    assert.equal(r.optInSeed.body.text, "You're a greeter. Your Greeter Badge is in your pack: unmute it to be called when a new player needs you.");
    assert.equal(r.optInSeed.body.graduated, true);
    assert.deepEqual(r.grs, { ada: 't', seed: 'f', bea: '' });
  });

  it('only a token the realtime server signed, for the signed-in rater, never one\'s own character', () => {
    assert.equal(r.token.forged.code, 'groddle_greet_token');
    assert.equal(r.token.expired.code, 'groddle_greet_token');
    assert.equal(r.token.garbage.code, 'groddle_greet_token');
    assert.equal(r.token['other rater'].status, 403);
    assert.equal(r.token['own other character'].status, 403);
    assert.equal(r.token['bad rating'].code, 'groddle_greet_rating');
  });

  it('records a greet, rates it once, and three Great!s graduate a trainee', () => {
    assert.deepEqual(r.rate.record.body, { status: 'recorded', greeter: { id: 940, name: 'Zz Ada' }, counted: false, graduated: false, removed: false });
    assert.equal(r.rate['record again'], 'already');
    assert.equal(r.rate.rate.body.status, 'rated');
    assert.equal(r.rate['rate again'], 'already', 'one rating a token');
    assert.equal(r.rate['after one'].great, 1);
    assert.equal(r.rate.mentor.graduated, false, 'a full greeter\'s Great! counts');
    assert.equal(r.rate.third.graduated, true, 'a new player\'s third Great! graduates her');
    assert.equal(r.rate['after three'].graduated, 1);
    assert.equal(r.rate.state.trainee, false);
    assert.equal(r.rate.fourth, false, 'graduates once');
  });

  it('#868: a new player\'s Great! counts once for each greeter, only a new character\'s; three graduate a trainee through play', () => {
    const f = r.farm;
    const counted = (k) => [f[k]?.status, f[k]?.counted];
    assert.deepEqual(counted('eve'), ['rated', true]);
    assert.deepEqual(counted('eve again'), ['rated', false], 'the same new player calling her again');
    assert.deepEqual(counted('eve meh'), ['rated', false], 'nor a Meh. after it');
    assert.deepEqual(counted('old character'), ['rated', false], 'a low character made 60 days ago');
    assert.deepEqual(counted('high level'), ['rated', false], 'a level 15 character');
    assert.deepEqual(counted('a greeter'), ['rated', false], 'a greeter is no new player');
    assert.deepEqual(counted('mentor'), ['rated', true], 'a full greeter beside her with a new player');
    assert.deepEqual(counted('mentor again'), ['rated', false], 'once for each new player they greeted together');
    assert.deepEqual(counted('mentor no newbie'), ['rated', false], 'greeting someone who is no new character');
    assert.deepEqual(f.after, { opted: 1, graduated: 0, great: 2, meh: 0, barred_why: null, barred: 0 });
    assert.equal(f.third.graduated, true, 'a third new player\'s Great! graduates her');
    assert.equal(f.graduated.graduated, 1);
    assert.equal(f.graduated.great, 3);
    assert.equal(f.kept, 10, 'every rating is kept, counted or not');
  });

  it('three Meh.s with fewer Great!s take the badge for 30 days; a seed keeps it', () => {
    assert.equal(r.meh.one, false);
    assert.equal(r.meh.two, false);
    assert.equal(r.meh.three.removed, true);
    assert.deepEqual(r.meh.row, { opted: 0, graduated: 0, great: 1, meh: 3, barred_why: 'meh', barred: 1 });
    assert.equal(r.meh.state.why, 'barred');
    assert.match(r.meh.state.text, /^You can be a greeter again on [A-Z][a-z]+ \d{1,2}\.$/);
    const days = (r.meh.state.barredUntil - Date.now() / 1000) / 86400;
    assert.ok(days > 29.9 && days <= 30.01, `about 30 days (${days})`);
    assert.equal(r.meh.optIn.code, 'groddle_greeter_barred');
    assert.equal(r.meh.gr, '');
    assert.equal(r.seedMeh.opted, 1, 'Austin\'s characters are never removed automatically');
  });

  it('opting out keeps the counts and graduation', () => {
    assert.equal(r.optOut.text, "You've stopped being a greeter. Thank you for all you did!");
    assert.equal(r.optOut.opted, false);
    assert.equal(r.afterOut.gr, '');
    assert.equal(r.afterOut.row.great, 4);
    assert.equal(r.optBackIn, true);
  });
  it('a new player they greeted blocking or reporting them takes the badge for 30 days; nobody else\'s block does', () => {
    assert.deepEqual(r.complaints, { block: 200, report: 201, stranger: 200, seed: 200 });
    assert.equal(r.complained.kit.opted, 0);
    assert.equal(r.complained.kit.barred_why, 'blocked');
    assert.equal(r.complained.lee.barred_why, 'reported');
    assert.equal(r.complained.mo.opted, 1, 'blocked by someone they never greeted');
    assert.equal(r.complained.mo.barred, 0);
    assert.equal(r.complained.seed, 1, 'Austin\'s characters are never removed automatically');
    assert.equal(r.complained.kitState, 'barred');
  });
  it('Menu > Groups: a greeter has the Greeters channel, "gr" in the watch and one more group (group.js 268)', () => {
    assert.deepEqual(r.groups.seed, { max: 21, greeters: true, c: 'global,newbie,greeters', gr: 'f' }, 'no save: the newbie Live Help');
    assert.deepEqual(r.groups.mo, { max: 21, greeters: true, c: 'global,help,greeters', gr: 't' }, 'a trainee');
    assert.deepEqual(r.groups.bea, { max: 20, greeters: false, c: 'global,newbie', gr: null });
  });
  it('the realtime server is told, signed, each time the site changes someone else\'s greeting', () => {
    assert.deepEqual(r.told.filter((c) => c.call === 'greeter'), [
      { call: 'greeter', body: { player: 940, gr: 'f' }, signed: true }, // graduated
      { call: 'greeter', body: { player: 947, gr: '' }, signed: true }, // three Meh.s
      { call: 'greeter', body: { player: 950, gr: '' }, signed: true }, // blocked
      { call: 'greeter', body: { player: 951, gr: '' }, signed: true }, // reported
    ]);
  });
  it('the console\'s Greeters panel: lists them, graduates, revokes for 30 days, clears a bar; each press logged and told', () => {
    const c = r.console;
    assert.deepEqual([...c.listed].sort(), ['Zz Ada', 'Zz Hal', 'Zz Kit', 'Zz Lee', 'Zz Mo', 'Zz Seed']);
    assert.equal(c.mo.graduated, false);
    assert.equal(c.graduate.greeter.graduated, true);
    assert.equal(c.graduate.text, 'Zz Mo is a full greeter now.');
    assert.equal(c.revoke, 'Zz Ada is no longer a greeter, and can opt in again in 30 days.');
    assert.equal(c.adaState, 'barred');
    assert.equal(c.clear.barredUntil, 0);
    assert.equal(c.clear.meh, 0, 'a bar for Meh.s clears its Meh.s too');
    assert.equal(c.halOptIn, 200, 'may opt in again at once');
    assert.equal(c.bad.code, 'groddle_admin_greeter');
    assert.equal(c.missing.status, 404);
    assert.deepEqual(c.log.map((l) => [l.player, l.kind, JSON.parse(l.detail).op, l.delivery]), [[952, 'greeter', 'graduate', 'live'], [940, 'greeter', 'revoke', 'live'], [947, 'greeter', 'clear', 'live']]);
    assert.deepEqual(c.told.map((t) => t.body), [{ player: 952, gr: 'f' }, { player: 940, gr: '' }, { player: 947, gr: '' }]);
  });
  it('the Greeters channel\'s lines are kept from the chat ingest, but /chat/ never reads it', () => {
    assert.deepEqual(r.chat, { stored: 1, unknown: 0, readable: null, listed: ['global', 'help'] });
  });
});

describe('the console\'s Greeters panel is administrators\' only and on the page (AdminGreeters.php, console/greeters.js)', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('manage_options routes, registered, the script on the console page', () => {
    const src = site('src/AdminGreeters.php');
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/greeters', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/greeters', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /private const ADMIN = 'manage_options';/);
    assert.match(site('src/Extension.php'), /new AdminGreeters\(\$minn\)/);
    assert.match(site('src/AdminConsolePage.php'), /greeters\.js\?v=" \. self::GREETERS_ASSET_KEY/);
  });

  it('words each row and offers only the presses that fit', async () => {
    const g = await import(pathToFileURL(join(SITE_DIR, 'console/greeters.js')).href);
    const now = 1_800_000_000;
    const base = { id: 7, name: 'Ada', opted: true, graduated: false, seed: false, great: 1, meh: 2, barredUntil: 0, barredWhy: '' };
    assert.equal(g.greeterStatus(base, now), 'Trainee · 1 Great!, 2 Meh.');
    assert.deepEqual(g.greeterPresses(base, now).map((p) => p.op), ['graduate', 'revoke']);
    assert.deepEqual(g.greeterPresses({ ...base, graduated: true }, now).map((p) => p.op), ['revoke']);
    assert.deepEqual(g.greeterPresses({ ...base, graduated: true, seed: true }, now).map((p) => p.op), [], 'Austin\'s characters are not revoked here');
    const barred = { ...base, opted: false, barredUntil: now + 86400, barredWhy: 'blocked' };
    assert.match(g.greeterStatus(barred, now), /^Barred until [A-Z][a-z]+ \d+ \(blocked by a new player they greeted\)/);
    assert.deepEqual(g.greeterPresses(barred, now).map((p) => p.op), ['clear']);
    const consoleJs = await import(pathToFileURL(join(SITE_DIR, 'console/console.js')).href);
    assert.equal(consoleJs.logWords({ kind: 'greeter', delivery: 'live', player: { id: 7, name: 'Ada' }, detail: { op: 'revoke' } }), "took Ada's Greeter Badge away for 30 days");
    assert.equal(consoleJs.logWords({ kind: 'greeter', delivery: 'live', player: { id: 7, name: 'Ada' }, detail: { op: 'graduate' } }), 'graduated Ada as a full greeter');
  });
});

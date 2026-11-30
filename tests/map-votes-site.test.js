/**
 * COMMUNITY MAPS: everyone sees the shared maps and votes on them (lane mapvote; Austin 2026-11-29:
 * "Did we implement voting? Everyone should be able to vote on maps"; the plan's rule,
 * research/coverage/community-maps-plan-2026-11-29.md 3.2: up only, after playing, never your own).
 * The site's half: groddle-afternoon-site src/MapVotes.php (the vote routes, the rules, the
 * administrators' list), src/PlayerMaps.php (the play bundle and maps/shared answer anyone, a
 * player's play is recorded when the bundle loads), src/MapsArt.php (a shared map's art for anyone)
 * and src/MapsPages.php (/maps/ for everyone, the vote button and its form, the Top tab).
 *
 * - Source checks: the routes and their gate, the additive schema (0.5.72, after live 0.5.71), the
 *   smoke cleanup sweeps a throwaway's votes and plays by user_id, the button's script.
 * - On a throwaway MariaDB database (tests/fixtures/maps/map-votes.php): who sees the list; who
 *   plays (guests too, a shared map only); the vote rules (not before playing, not your own login,
 *   one a login across its characters, the minimum (level 5 and 3 days), take back, players only,
 *   no keys, the rate); Top; the
 *   form without JavaScript; the administrators' voters; the owner leaving the testers and the
 *   option off.
 *
 * Run: GRODDLE_SITE_DIR=<site worktree> node --test tests/map-votes-site.test.js (MariaDB as
 * tests/maps-phase-a-site.test.js finds it).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';
import { ID_COLUMN_REGEXP } from '../tools/qa/smoke-cleanup.mjs';

const HAS_VOTES = existsSync(join(SITE_DIR, 'src/MapVotes.php'));
const site = (f) => readFileSync(join(SITE_DIR, f), 'utf8');

describe('map votes in the site\'s source', { skip: !HAS_VOTES && 'this site has no MapVotes.php (lane mapvote)' }, () => {
  it('php -l: the new and changed files parse', { skip: !HAS_PHP && 'no php' }, () => {
    for (const f of ['MapVotes', 'PlayerMaps', 'MapsPages', 'MapsArt', 'Extension']) {
      const r = spawnSync(PHP, ['-l', join(SITE_DIR, 'src', `${f}.php`)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${f}: ${r.stdout}${r.stderr}`);
    }
  });

  it('the routes: POST and DELETE maps/{id}/vote, the administrators\' list behind manage_options, the form route; registered', () => {
    const v = site('src/MapVotes.php');
    assert.match(v, /#\[Route\(Method::Post, self::BASE \. '\/\{id:\[a-z0-9-\]\+\}\/vote'/);
    assert.match(v, /#\[Route\(Method::Delete, self::BASE \. '\/\{id:\[a-z0-9-\]\+\}\/vote'/);
    assert.match(v, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/maps\/votes', policy: new Policy\(Access::Cap, 'manage_options'\)\)\]/);
    for (const line of ['POST   maps/{id}/vote', 'DELETE maps/{id}/vote', 'GET    admin/maps/votes']) assert.ok(v.includes(` *   ${line}`), line);
    // A key never votes; the maps' switch comes first.
    const answer = v.slice(v.indexOf('private function answer('));
    assert.ok(answer.indexOf('PlayerMaps::enabled') < answer.indexOf('MapKeys::tokenOf'));
    assert.match(answer, /maps_key_scope/);
    assert.match(site('src/MapsPages.php'), /#\[Route\(Method::Post, '\/maps\/\{id:\[a-z0-9-\]\+\}\/vote\/'/);
    assert.match(site('src/Extension.php'), /new PlayerMaps\(\$minn\), new MapVotes\(\$minn\)/);
    // A play is recorded only for a player's own session on a listed map: never a guest's or a key's.
    const play = site('src/PlayerMaps.php');
    const body = play.slice(play.indexOf('public function play('), play.indexOf('public static function bundle('));
    assert.match(body, /if \(\$listed && \$standing === 'player'\) \{\s*MapVotes::recordPlay\(\$db, \$id, \$user\);/);
    // Player words: no em dashes.
    for (const f of ['src/MapVotes.php', 'src/MapsPages.php', 'maps/maps.js']) assert.ok(!site(f).includes('—'), f);
  });

  it('the schema grows additively: votes, plays and the vote log, swept by user_id; version 0.5.72 or later (live is 0.5.71)', () => {
    const manifest = JSON.parse(site('minn.json'));
    const t = manifest.tables;
    assert.deepEqual(t.groddle_map_votes, ['map_id varchar(48) NOT NULL', 'login_id bigint(20) unsigned NOT NULL', 'user_id bigint(20) unsigned NOT NULL', 'created_at datetime NOT NULL', 'PRIMARY KEY  (map_id,login_id)', 'KEY user_id (user_id)', 'KEY login_id (login_id)']);
    assert.ok(t.groddle_map_plays.includes('PRIMARY KEY  (map_id,user_id,day)'));
    assert.ok(t.groddle_map_vote_log.includes('KEY login_at (login_id,at)'));
    for (const name of ['groddle_map_votes', 'groddle_map_plays', 'groddle_map_vote_log']) {
      assert.ok(t[name].some((c) => c.startsWith('user_id ')), `${name} has user_id`);
    }
    assert.ok(new RegExp(ID_COLUMN_REGEXP).test('user_id'));
    const [maj, min, patch] = manifest.version.split('.').map(Number);
    assert.ok(maj > 0 || min > 5 || (min === 5 && patch >= 72), manifest.version);
  });

  it('the listing loads the vote script, which calls the vote route with the page\'s nonce', () => {
    assert.match(site('src/MapsPages.php'), /public const SCRIPT = '\/wp-content\/themes\/groddle\/maps\/maps\.js';/);
    const js = site('maps/maps.js');
    assert.match(js, /\/wp-json\/groddle\/v1\/maps\/\$\{encodeURIComponent\(id\)\}\/vote/);
    assert.match(js, /method: up \? 'POST' : 'DELETE'/);
    assert.match(js, /'X-WP-Nonce': nonce/);
    assert.ok(spawnSync(process.execPath, ['--check', join(SITE_DIR, 'maps/maps.js')]).status === 0);
  });
});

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
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_VOTES && 'this site has no MapVotes.php (lane mapvote)')
  || phpSkip('mysqli') || phpSkip('gd')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('map votes on a throwaway database', { skip: skipDb }, () => {
  let r;
  let a;
  let b;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/maps/map-votes.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 180000 }).toString());
    ({ a, b } = r.maps || {});
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    assert.equal(r.maps.art, 201);
  });

  it('the list: every shared map to everyone (signed out, not a tester, no character, suspended); never an unshared one', () => {
    const l = r.list;
    assert.deepEqual(l.guest, [[200, null], [b, a]], 'newest shared first');
    assert.deepEqual(l.cy, [[200, null], [b, a]]);
    assert.deepEqual(l.nobody, [b, a]);
    assert.deepEqual(l.sam, [b, a]);
    assert.deepEqual(l.guestMine[a], { voted: false, played: false, canVote: false, why: 'signed_out' });
  });

  it('/maps/ signed out: the cards, read only, a fresh-character Play, no vote button, a line to sign in; the maker says who it is open to', () => {
    const [status, cache, cardA, cardB, secret, online, fresh, voteForm, signIn, makerTesters] = r.list.pageGuest;
    assert.deepEqual([status, cache, cardA, cardB, secret], [200, 'no-store', true, true, false]);
    assert.equal(online, false, 'no Play as without a character');
    assert.equal(fresh, true, 'Play with a fresh character');
    assert.equal(voteForm, false);
    assert.equal(signIn, true);
    assert.equal(makerTesters, true);
    assert.deepEqual(r.top.guestCard, [true, true], 'the count with why: sign in and play');
  });

  it('/maps/ signed in: Play as <character> and Fresh character for a player who is not a tester; the vote waits for a play; the owner sees "(you)" and no vote', () => {
    assert.deepEqual(r.list.pageCy, [200, true, true, true, false]);
    assert.deepEqual(r.list.pageAda, [200, true, true, false], 'a tester gets no line about who the maker is open to');
  });

  it('playing: a shared map\'s bundle and art answer anyone, a guest too (no play recorded); an unshared map only its owner', () => {
    const p = r.play;
    assert.deepEqual(p.guest, [200, false, { votes: 0, voted: false, played: false, canVote: false, why: 'signed_out' }, ['gz_u920_rock']]);
    assert.equal(p.guestPlays, 0);
    for (const k of ['guestSecret', 'cySecret']) assert.deepEqual(p[k], [404, 'maps_not_found'], k);
    assert.deepEqual(p.adaSecret, [200, null]);
    assert.deepEqual(p.adaSecretVote, [404, 'maps_not_found'], 'an unshared map is not voted on');
    assert.deepEqual(p.keyPlay, [401, 'maps_key_refused'], 'a key is judged by the key alone');
    assert.deepEqual(p.file, { guest: [200, 'image/webp'], cy: [200, 'image/webp'] });
  });

  it('votes: not before playing; the play (the bundle loading) turns it on; up once, again is the same', () => {
    const v = r.vote;
    assert.deepEqual(v.guest, [401, 'rest_not_logged_in']);
    assert.deepEqual(v.beforePlay, [403, 'maps_vote_not_played', null, null]);
    assert.deepEqual(v.cyPlayVote, { votes: 0, voted: false, played: true, canVote: true, why: null });
    const yes = { voted: true, played: true, canVote: true, why: null };
    assert.deepEqual(v.first, [200, null, 1, yes]);
    assert.deepEqual(v.twice, [200, null, 1, yes]);
  });

  it('one vote a login: another character of the same login has voted already, and its play counts for the login', () => {
    const v = r.vote;
    assert.deepEqual(v.alt, [200, null, 1, { voted: true, played: true, canVote: true, why: null }]);
    assert.equal(v.altRows, 1);
    assert.deepEqual(v.cyOnB, [200, null, 1, { voted: true, played: true, canVote: true, why: null }]);
  });

  it('never your own: the owner and the owner\'s other character are refused; another tester may vote', () => {
    const v = r.vote;
    assert.deepEqual(v.own, [[403, 'maps_vote_own', null, null], [403, 'maps_vote_own', null, null]]);
    assert.deepEqual(v.bea, [true, [200, null, 2, { voted: true, played: true, canVote: true, why: null }]]);
  });

  it('players only, and never a key: suspended, no character, a map key; not a listed map', () => {
    const v = r.vote;
    assert.deepEqual(v.sam, [[403, 'maps_suspended'], 0], 'and a suspended player\'s play is not recorded');
    assert.deepEqual(v.nobody, [403, 'maps_not_player']);
    assert.deepEqual(v.key, [403, 'maps_key_scope']);
    assert.deepEqual(v.missing, [404, 'maps_not_found']);
    assert.deepEqual(v.unshared, [404, 'maps_not_found']);
  });

  it('the minimum (Austin): a character of the login at level 5 or more and an account 3 days old; below it the card says why', () => {
    const m = r.minimum;
    const level = 'You can vote once you reach level 5.';
    const age = 'You can vote once your account is 3 days old.';
    const both = 'You can vote once you reach level 5 and your account is 3 days old.';
    assert.deepEqual(m.low, ['level', [403, 'maps_vote_minimum', 'level', level], false, 'level', level]);
    assert.deepEqual(m.fresh, ['new', [403, 'maps_vote_minimum', 'new', age], false, 'new', age]);
    assert.deepEqual(m.both, ['level_new', [403, 'maps_vote_minimum', 'level_new', both], false, 'level_new', both]);
    for (const text of [level, age, both]) assert.ok(!/\u2014/.test(text));
    // Both met: Cy votes (above); Cy's new level 1 character votes for the login, which meets it (alt, above).
    assert.equal(r.vote.first[0], 200);
    assert.deepEqual(r.vote.alt.slice(0, 3), [200, null, 1]);
  });

  it('take back: any of the login\'s characters takes the login\'s vote back; again is the same; then it can vote again', () => {
    const v = r.vote;
    const off = { voted: false, played: true, canVote: true, why: null };
    assert.deepEqual(v.back, [200, null, 1, off]);
    assert.deepEqual(v.backAgain, [200, null, 1, off]);
    assert.deepEqual(v.again, [200, null, 2, { voted: true, played: true, canVote: true, why: null }]);
    assert.deepEqual(v.rows.map((x) => [x.map_id, Number(x.login_id), Number(x.user_id)]), [[a, 921, 921], [a, 922, 922], [b, 922, 922]]);
    assert.deepEqual(v.log, ['up:922:922', 'up:922:922', 'up:921:921', 'back:922:925', 'up:922:922']);
  });

  it('Top: most votes first, ties newest; the page\'s tab and a voted card ("You voted", takes it back)', () => {
    assert.deepEqual(r.top.new, [b, a]);
    assert.deepEqual(r.top.top, [a, b]);
    assert.deepEqual(r.top.counts, { [a]: 2, [b]: 1 });
    // order, the Top tab current, New a link; the voted card: pressed, "You voted", do=back, its form, its sort, the count 2.
    assert.deepEqual(r.top.page, [true, true, true, true, true, true, true, true, true]);
  });

  it('the form without JavaScript: the page\'s nonce, back to the card with what happened', () => {
    const f = r.form;
    assert.deepEqual(f.back, [303, `/maps/?sort=top&vote=back#map-${a}`]);
    assert.deepEqual(f.badNonce, [303, `/maps/?vote=failed#map-${a}`]);
    assert.deepEqual(f.up, [303, `/maps/?vote=voted#map-${a}`]);
    assert.deepEqual(f.guest, [303, `/maps/?vote=signed_out#map-${a}`]);
    assert.deepEqual(f.own, [303, `/maps/?vote=own#map-${a}`]);
    assert.equal(f.count, 2);
    assert.equal(f.said, true);
  });

  it('the rate: 10 changes a minute a login, then 429 maps_rate with Retry-After', () => {
    assert.deepEqual(r.rate.codes.slice(0, 11), [...Array(10).fill(200), 429]);
    assert.equal(r.rate.code, 'maps_rate');
    assert.ok(Number(r.rate.header) >= 1 && Number(r.rate.header) <= 61, r.rate.header);
  });

  it('who voted: the administrators\' list names each voter, their login and the plays', () => {
    assert.deepEqual(r.admin.maps, [[a, 2, 7, [[921, 'Zz Bea', 921], [925, 'Zz Cyan', 922]]], [b, 1, 2, [[922, 'Zz Cy', 922]]]]);
    assert.deepEqual(r.admin.one, [b]);
  });

  it('the owner leaving the testers takes the map away; groddle_maps_enabled off switches everything off', () => {
    assert.deepEqual(r.gone, { list: [b], play: [404, 'maps_not_found'], vote: [404, 'maps_not_found'], file: [404, 'route_miss'] });
    assert.deepEqual(r.off, { list: [404, 'maps_disabled'], play: [404, 'maps_disabled'], vote: [404, 'maps_disabled'], page: [404, 'route_miss'], form: [404, 'route_miss'], file: [404, 'route_miss'], admin: [404, 'maps_disabled'] });
  });
});

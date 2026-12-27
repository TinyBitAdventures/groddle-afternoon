/**
 * #1551 (Austin 2026-12-18, pick A each; ours): the site's half of "Propose for Ur" and of the map
 * maker's Walk in your own look.
 *
 * - Propose for Ur: groddle-afternoon-site src/PlayerMaps.php (propose, withdraw, the ur columns on
 *   maps/me and maps/drafts, unshare and archive taking back a waiting proposal) and src/MapVotes.php
 *   (the administrators' GET admin/maps/proposals and POST admin/maps/proposals/{id}, which only
 *   record Accept or Decline). The console card is console/maps.js.
 * - The look: PlayerMaps GET me/look, the save's appearance entry only, read only.
 *
 * On a throwaway MariaDB database (tests/fixtures/maps/map-propose-ur.php), as
 * tests/map-votes-site.test.js. Run: node --test tests/map-propose-ur-site.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const site = (f) => readFileSync(join(SITE_DIR, f), 'utf8');
const HAS_UR = existsSync(join(SITE_DIR, 'src/PlayerMaps.php')) && site('src/PlayerMaps.php').includes('function propose(');

describe('#1551 Propose for Ur and the look route in the site\'s source', { skip: !HAS_UR && 'this site has no Propose for Ur' }, () => {
  it('php -l: the changed files parse; console/maps.js parses', { skip: !HAS_PHP && 'no php' }, () => {
    for (const f of ['PlayerMaps', 'MapVotes']) {
      const r = spawnSync(PHP, ['-l', join(SITE_DIR, 'src', `${f}.php`)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${f}: ${r.stdout}${r.stderr}`);
    }
    assert.equal(spawnSync(process.execPath, ['--check', join(SITE_DIR, 'console/maps.js')]).status, 0);
  });

  it('the routes: propose and withdraw (the session\'s, gated), the look (public, read only), the administrators\' two behind manage_options', () => {
    const p = site('src/PlayerMaps.php');
    assert.match(p, /#\[Route\(Method::Post, self::BASE \. '\/drafts\/\{id:\[a-z0-9-\]\+\}\/propose', policy: new Policy\(Access::Public\)\)\]/);
    assert.match(p, /#\[Route\(Method::Post, self::BASE \. '\/drafts\/\{id:\[a-z0-9-\]\+\}\/withdraw', policy: new Policy\(Access::Public\)\)\]/);
    assert.match(p, /#\[Route\(Method::Get, '\/groddle\/v1\/me\/look', policy: new Policy\(Access::Public\)\)\]/);
    const change = p.slice(p.indexOf('private function urChange('), p.indexOf('public static function changeUr('));
    assert.ok(change.indexOf('MapKeys::tokenOf') < change.indexOf('$this->gate('), 'a key is refused first');
    assert.match(change, /\$this->own\(\$this->gate\(\$request, false\), \$id\)/, 'own map only, the owner always the session\'s');
    const look = p.slice(p.indexOf('public function look('), p.indexOf('public static function lookOf('));
    assert.doesNotMatch(look, /execute\(|UPDATE|INSERT/, 'the look route writes nothing');
    const lookOf = p.slice(p.indexOf('public static function lookOf('));
    assert.match(lookOf.slice(0, 600), /entries->appearance/);
    const v = site('src/MapVotes.php');
    assert.match(v, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/maps\/proposals', policy: new Policy\(Access::Cap, 'manage_options'\)\)\]/);
    const g = site('src/MapGates.php');
    for (const m of ['Get', 'Post']) assert.ok(g.includes(`#[Route(Method::${m}, '/groddle/v1/admin/maps/gates', policy: new Policy(Access::Cap, 'manage_options'))]`), `${m} admin/maps/gates`);
    assert.match(v, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/maps\/proposals\/\{id:\[a-z0-9-\]\+\}', policy: new Policy\(Access::Cap, 'manage_options'\)\)\]/);
    const record = v.slice(v.indexOf('public static function record('), v.indexOf('public static function proposalList('));
    assert.doesNotMatch(record, /zone|link|publish/i, 'a decision only records');
    for (const f of ['src/PlayerMaps.php', 'src/MapVotes.php', 'console/maps.js']) assert.ok(!/[—–]/.test(site(f)), `${f}: no em or en dashes`);
    assert.doesNotMatch(site('console/maps.js'), /innerHTML/);
  });

  it('the console card\'s words (console/maps.js): state, flags, counts', async () => {
    const m = await import(join(SITE_DIR, 'console/maps.js'));
    assert.equal(m.proposalState({ ur: { state: 'proposed', proposedAt: '2026-12-18T10:00:00Z' } }), 'Waiting since 2026-12-18');
    assert.equal(m.proposalState({ ur: { state: 'accepted', decidedAt: '2026-12-19T10:00:00Z' } }), 'Accepted 2026-12-19');
    assert.equal(m.proposalState({ ur: { state: 'declined', decidedAt: '2026-12-20T10:00:00Z' } }), 'Declined 2026-12-20');
    assert.deepEqual(m.proposalFlags({ shared: false, archived: false, ownerAllowed: true }), ['no longer shared']);
    assert.deepEqual(m.proposalFlags({ shared: false, archived: true, ownerAllowed: false }), ['archived', 'maker no longer allowed to make maps']);
    assert.deepEqual(m.proposalFlags({ shared: true, archived: false, ownerAllowed: true }), []);
    assert.equal(m.proposalCounts({ votes: 1, plays: 12 }), '1 vote, 12 plays');
    const src = site('console/maps.js');
    assert.match(src, /api\.call\('maps\/proposals'\)/);
    assert.match(src, /method: 'POST', body: \{ decision \}/);
  });

  it('the schema grows additively on the drafts table (no new table), version 0.5.102 or later', () => {
    const manifest = JSON.parse(site('minn.json'));
    const d = manifest.tables.groddle_builder_drafts;
    for (const c of ['ur_proposed_at datetime NULL', "ur_decision varchar(12) NOT NULL DEFAULT ''", 'ur_decided_at datetime NULL', 'ur_decided_by bigint(20) unsigned NOT NULL DEFAULT 0', 'ur_changed_at datetime NULL', 'KEY ur_proposed (ur_proposed_at)']) assert.ok(d.includes(c), c);
    assert.ok(d.includes('shared_at datetime NULL') && d.includes('KEY shared (shared_at)'), 'nothing taken away');
    const [maj, min, patch] = manifest.version.split('.').map(Number);
    assert.ok(maj > 0 || min > 5 || (min === 5 && patch >= 102), manifest.version);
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
const skipDb = (!HAS_UR && 'this site has no Propose for Ur')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('#1551 Propose for Ur and the look on a throwaway database', { skip: skipDb }, () => {
  let r;
  let a;
  let u;
  let b;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/maps/map-propose-ur.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 180000 }).toString());
    ({ a, u, b } = r.maps || {});
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('before: every map says it is not proposed; the administrators\' list is empty', () => {
    assert.deepEqual(r.before.me, { [a]: null, [u]: null });
    assert.deepEqual(r.before.admin, []);
  });

  it('server-side checks: signed in, a maker let in, own map only, never a key, shared only', () => {
    const f = r.refused;
    assert.deepEqual(f.guest, [401, 'rest_not_logged_in', null]);
    assert.deepEqual(f.bea, [404, 'maps_not_found', null], 'another maker\'s map');
    assert.deepEqual(f.cy, [403, 'maps_not_allowed', null]);
    assert.deepEqual(f.key, [403, 'maps_key_scope', null]);
    assert.deepEqual(f.unshared, [409, 'maps_propose_not_shared', null]);
    assert.deepEqual(f.missing, [404, 'maps_not_found', null]);
    assert.equal(f.rows, 0, 'nothing was proposed');
  });

  it('propose (again is the same), the throttle, then withdraw; maps/me and maps/drafts carry the state', () => {
    const p = r.propose;
    assert.deepEqual(p.first, [200, null, 'proposed']);
    assert.equal(p.at, true);
    assert.deepEqual(p.again, [200, null, 'proposed']);
    assert.deepEqual(p.tooSoon, [[429, 'maps_rate', null], '30'], 'one change a map every 30 s, with Retry-After');
    assert.deepEqual(p.me, { [a]: 'proposed', [u]: null });
    assert.equal(p.drafts, 'proposed');
    assert.deepEqual(r.withdraw, { first: [200, null, null], again: [200, null, null], me: null });
  });

  it('the administrators\' list: waiting maps oldest first, with maker, votes, plays and the map\'s links', () => {
    assert.equal(r.admin.status, 200);
    assert.deepEqual(r.admin.rows, [
      [b, 'Bea Bridge', 921, 'Zz Bea', 0, 0, true, false, true, 'proposed', `/play/?mapdraft=${b}`, `/maps/#map-${b}`],
      [a, 'Ada Hollow', 920, 'Zz Ada', 2, 1, true, false, true, 'proposed', `/play/?mapdraft=${a}`, `/maps/#map-${a}`],
    ]);
  });

  it('Accept and Decline only record (the map is untouched); the maker sees the decision', () => {
    const d = r.decide;
    assert.deepEqual(d.accept, [200, 'accepted', 'Zz Root', true]);
    assert.deepEqual(d.bad, ['maps_bad_decision', 'maps_bad_decision']);
    assert.deepEqual(d.notProposed, [404, 'maps_not_found']);
    assert.equal(d.zoneSame, 2, 'the map\'s rev did not move');
    assert.equal(d.decline, 'declined');
    assert.deepEqual(d.me, ['accepted', 'declined']);
  });

  it('after a decision: an accepted map cannot be withdrawn (proposing is the same); a declined one can be proposed again; waiting maps list first', () => {
    const x = r.after;
    assert.deepEqual(x.withdrawAccepted, [409, 'maps_proposal_decided', null]);
    assert.deepEqual(x.proposeAccepted, [200, null, 'accepted']);
    assert.deepEqual(x.withdrawDeclined, [409, 'maps_proposal_decided', null]);
    assert.deepEqual(x.proposeDeclined, [200, null, 'proposed']);
    assert.deepEqual(x.order, [b, a]);
  });

  it('unsharing or archiving takes back a waiting proposal; a decision stays, flagged not shared', () => {
    const s = r.unshare;
    assert.equal(s.u, null);
    assert.deepEqual(s.a, ['accepted', false]);
    assert.equal(s.b, false, 'Bea\'s archived waiting proposal is gone');
    assert.deepEqual(s.ids, [a]);
  });

  it('behind groddle_maps_enabled, and the cooldown counts on its own clock', () => {
    assert.deepEqual(r.off.propose, [404, 'maps_disabled', null]);
    assert.deepEqual(r.off.admin, ['maps_disabled', 'maps_disabled']);
    assert.deepEqual(r.clock, ['maps_rate', 20]);
    assert.equal(r.clockLater, 'proposed');
  });

  it('me/look: the appearance entry only (no bags, no currants), no-store; signed out, no save, no character and suspended get none; it changes nothing', () => {
    const [status, body, cache] = r.look.cy;
    assert.equal(status, 200);
    assert.equal(cache, 'no-store');
    assert.deepEqual(Object.keys(body).sort(), ['appearance', 'signedIn']);
    assert.deepEqual(JSON.parse(body.appearance), { bodyStyle: 'vector', vector: { outfit: { hat: 'viking' } } });
    assert.doesNotMatch(r.look.raw, /currants|apple|playerState/);
    assert.deepEqual(r.look.guest, { signedIn: false, appearance: null });
    assert.deepEqual(r.look.empty, { signedIn: true, appearance: null }, 'a save with no look');
    assert.deepEqual(r.look.nobody, { signedIn: true, appearance: null });
    assert.deepEqual(r.look.sam, { signedIn: true, appearance: null });
    assert.equal(r.look.unchanged, true);
    assert.equal(r.look.off, 200, 'not behind the maps switch: the console builder walks too');
  });

  it('a map\'s wardrobe: its maker puts outfits in, held to shapes, size and kind names; visitors get them in the play bundle', () => {
    const w = r.wardrobe;
    assert.deepEqual([w.put, w.out], [200, 200]);
    assert.deepEqual(w.script, [422, 'builder_invalid']);
    assert.deepEqual(w.big, [422, 'builder_invalid']);
    assert.deepEqual(w.rude, [403, 'maps_op_not_allowed']);
    assert.equal(w.bea, 404, 'nobody else\'s map');
    assert.deepEqual(w.play.map((o) => [o.id, o.name]), [['keeper', 'Uniform']]);
    assert.deepEqual(w.gone, []);
  });

  it('clothes testers post hang beside the maps at once, for everyone to try on and vote on by the maps\' own rules', () => {
    const m = r.made;
    assert.deepEqual(m.off, [[404, 'clothes_disabled'], false], 'closed: the maps page is as it was');
    assert.deepEqual([m.guest, m.sam, m.noCc0, m.rude, m.script, m.again], [[401, 'rest_not_logged_in'], [403, 'clothes_suspended'], [400, 'clothes_cc0'], [422, 'clothes_name'], [422, 'clothes_refused'], [409, 'clothes_again']]);
    assert.equal(m.atOnce, 'live', 'up at once');
    assert.deepEqual(m.notTester, [403, 'clothes_not_allowed'], 'a player who is no tester looks and votes, and posts nothing');
    assert.deepEqual(m.waits, [201, 'waiting', [404, 'clothes_not_found'], 200, false, true, true], 'only its maker and administrators see it');
    assert.deepEqual(m.notYours, [403, 'rest_forbidden']);
    assert.equal(m.letIn, 'live');
    assert.deepEqual([m.own, m.untried, m.low], [[403, 'maps_vote_not_played'], [403, 'maps_vote_not_played'], [200, [403, 'maps_vote_minimum']]]);
    assert.equal(m.worn.canVote, true);
    assert.deepEqual(m.voted.slice(0, 3), [200, null, 1]);
    assert.deepEqual(m.sibling.slice(0, 3), [200, null, 1], 'one a login');
    assert.deepEqual(m.missing, [404, 'maps_not_found']);
    assert.deepEqual(m.page, [true, true, true, true, 0, false], 'one page, most votes first, and each filter keeps to its own');
    assert.equal(m.back[2], 0);
    assert.equal(m.reported, 'waiting', 'three reports put it back');
    assert.deepEqual(m.taken, [[404, 'clothes_not_found'], 200, [404, 'clothes_not_found']]);
    assert.deepEqual(m.after, ['live', true, 200, 200], 'a player who is no tester tries it on and votes');
    assert.deepEqual(m.letGo, [false, [404, 'clothes_not_found'], [404, 'maps_not_found']]);
    assert.equal(m.letBack, true);
    assert.deepEqual(m.many, [429, 'clothes_rate']);
  });

  it('the Clothing Sandbox\'s inbox: off by default; a code takes drawings for a day and only shapes, and an address is held to its limit', () => {
    const c = r.clothes;
    assert.deepEqual(c.off, [404, 'clothing_inbox_off']);
    assert.match(c.code, /^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    assert.equal(c.kept, 0, 'the code itself is not in the database');
    assert.deepEqual(c.empty, { drawings: [] });
    assert.deepEqual([c.sent, c.read], [201, true]);
    assert.deepEqual(c.after, { drawings: [] });
    assert.deepEqual(c.unknown, [404, 'clothing_code_unknown']);
    assert.deepEqual(c.bad, [422, 422, 422, 422]);
    assert.deepEqual(c.stale, [404, 'clothing_code_unknown']);
    assert.deepEqual(c.many, [429, 'clothing_rate']);
  });

  it('entrances (MapGates): an administrator puts a shared map\'s own picture on a street of Ur; unsharing or taking it down shuts it', () => {
    const g = r.gates;
    assert.deepEqual([g.notShared, g.noPicture], [[409, 'maps_gate_not_shared'], [409, 'maps_gate_no_picture']]);
    assert.deepEqual([g.badMap, g.badSpot, g.badStreet], [[400, 'maps_gate_map'], [400, 'maps_gate_place'], [400, 'maps_gate_place']]);
    assert.equal(g.put.gates.length, 1);
    assert.deepEqual([g.put.gates[0].x, g.put.gates[0].scale, g.put.gates[0].by, g.put.gates[0].shared, g.put.gates[0].picture], [-108, 1.6, 924, true, true], 'the size is held in');
    // Players get what is drawn and no ids of people: 500 by 300 at 1.6, the picture's own address.
    const [open] = g.guest.gates;
    assert.deepEqual(open, { author: 'Zz Ada', map: open.map, title: 'Ada Gate', tsid: 'GLI23FELDHD1O3C', x: -108, y: -104, w: 800, h: 480, flip: false, art: `/maps-art/${open.map}/${'ab'.repeat(32)}` });
    assert.equal(g.moved, 1, 'one a map: putting it up again moves it');
    assert.deepEqual(g.wayOuts, { GZPROP000000009: { x: 700, y: 910, w: 600, h: 180 } });
    assert.deepEqual(g.me, [true, null], 'only an administrator is offered it');
    assert.deepEqual(g.unshared, [{ gates: [] }, [false]]);
    assert.deepEqual(g.off, { gates: [] });
    assert.deepEqual(g.removed, [{ gates: [] }, { gates: [] }]);
  });
});

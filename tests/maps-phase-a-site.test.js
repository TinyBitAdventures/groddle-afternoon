/**
 * COMMUNITY MAPS, PHASE A (research/coverage/community-maps-plan-2026-11-29.md 2 and 4; Austin's
 * rulings 2026-11-29): the site's half of the private map maker (groddle-afternoon-site
 * src/PlayerMaps.php, MapsPages.php, MapFork.php, BuilderStore owner_id, BuilderOps::PLAYER_LIMITS,
 * the shared editor shell in AdminBuilderPage).
 *
 * - Source checks: the routes under groddle/v1/maps/ and their gate, the additive minn.json
 *   columns, the player limits table, the shared shell.
 * - On a throwaway MariaDB database (tests/fixtures/maps/player-maps.php): off is a 404 for
 *   everyone; a player not on groddle_maps_testers is refused (403, the page says so); a tester
 *   makes, edits and plays their own map; nobody else touches it; new art, edit.*, hub ops and
 *   signposts out of the map are refused; the limits, the quota and writes a minute hold; a fork
 *   copies a shipped street with basedOn; player maps keep fewer revisions; the console's Builder
 *   list shows administrators' drafts unless ?all=1.
 *
 * Run: GRODDLE_SITE_DIR=<site worktree> node --test tests/maps-phase-a-site.test.js (MariaDB as
 * g1240-snaps-full.test.js finds it).
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const HAS_SITE = existsSync(join(SITE_DIR, 'src/BuilderStore.php'));
const site = (f) => readFileSync(join(SITE_DIR, f), 'utf8');

describe('the players\' map maker in the site\'s source (groddle-afternoon-site)', { skip: !HAS_SITE && 'no site repo' }, () => {
  it('every maps route is public to the router and gates first; the editor shell is shared', () => {
    const s = site('src/PlayerMaps.php');
    const routes = [...s.matchAll(/#\[Route\(Method::(\w+), self::BASE \. '([^']+)', policy: new Policy\(Access::Public\)\)\]\s*public function (\w+)\(/g)].map((m) => `${m[1]} ${m[2]} ${m[3]}`);
    // Phase A's seven, A+'s art and sharing (tests/maps-art-share-site.test.js), and the agents' guide and validate (tests/maps-keys-site.test.js).
    assert.deepEqual(routes.sort(), [
      'Get /drafts drafts', 'Get /drafts/{id:[a-z0-9-]+} draft', 'Get /drafts/{id:[a-z0-9-]+}/art art', 'Get /drafts/{id:[a-z0-9-]+}/play play', 'Get /guide guide', 'Get /me me', 'Get /shared shared',
      'Post /drafts create', 'Post /drafts/{id:[a-z0-9-]+}/archive archive', 'Post /drafts/{id:[a-z0-9-]+}/art upload', 'Post /drafts/{id:[a-z0-9-]+}/ops ops',
      'Post /drafts/{id:[a-z0-9-]+}/share share', 'Post /drafts/{id:[a-z0-9-]+}/unshare unshare', 'Post /drafts/{id:[a-z0-9-]+}/validate validate',
    ]);
    assert.match(s, /private const BASE = '\/groddle\/v1\/maps';/);
    assert.match(s, /public const ENABLED = 'groddle_maps_enabled';/);
    assert.match(s, /public const TESTERS = 'groddle_maps_testers';/);
    assert.match(s, /public const HUB_ID = '899';/);
    assert.match(s, /public const MAX_DRAFTS = 5;/);
    // The owner is the session's user: nothing in a request names it.
    assert.doesNotMatch(s, /->owner\b|\$body->(owner|user)/);
    assert.doesNotMatch(s, /BuilderKeys|X-Groddle-Builder/);
    const ext = site('src/Extension.php');
    assert.match(ext, /new PlayerMaps\(\$minn\)/);
    assert.match(ext, /routes\(new MapsPages\(\$minn\)\)/);
    const page = site('src/AdminBuilderPage.php');
    assert.match(page, /public static function shell\(Seams \$minn, string \$path, string \$mode/);
    assert.match(page, /data-builder-mode="' \. Html::esc\(\$mode\)/);
    assert.match(site('src/MapsPages.php'), /AdminBuilderPage::shell\(\$this->minn, self::PATH, 'player'/);
  });

  it('drafts gain an owner and basedOn, additively, with the schema version moved on', () => {
    const manifest = JSON.parse(site('minn.json'));
    const t = manifest.tables.groddle_builder_drafts;
    assert.ok(t.includes('owner_id bigint(20) unsigned NOT NULL DEFAULT 0'));
    assert.ok(t.includes("based_on varchar(160) NOT NULL DEFAULT ''"));
    assert.ok(t.includes('KEY owner (owner_id,state)'));
    const [maj, min, patch] = manifest.version.split('.').map(Number);
    assert.ok(maj > 0 || min > 5 || (min === 5 && patch >= 68), manifest.version);
  });

  it('the player limits are the plan\'s table (2.4), and check() takes its limits', () => {
    const ops = site('src/BuilderOps.php');
    const table = ops.slice(ops.indexOf('public const PLAYER_LIMITS = ['), ops.indexOf('];', ops.indexOf('public const PLAYER_LIMITS = [')));
    const rows = Object.fromEntries([...table.matchAll(/'(\w+)' => (\d+)/g)].map((m) => [m[1], Number(m[2])]));
    assert.deepEqual(rows, {
      streets: 4, boundsW: 6000, boundsH: 3000, layers: 12, decos: 800, forkDecos: 1500, platforms: 200, connects: 4,
      zoneBytes: 524288, opsPerBatch: 200, writesPerMinute: 20, emitters: 10, particles: 150, rumble: 8,
      populationPerClass: 12, population: 40, quoins: 30, textureMB: 120, artPieces: 40, artMB: 16, thumbW: 640, thumbH: 272, thumbBytes: 153600,
    });
    assert.match(ops, /public static function check\(mixed \$zone, string \$id, array \$limits = self::LIMITS, \?string \$forkTsid = null\): array/);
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
const skipDb = (!HAS_SITE && 'no site repo')
  || (!existsSync(join(SITE_DIR, 'src/PlayerMaps.php')) && 'this site has no PlayerMaps.php')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the players\' map maker on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/maps/player-maps.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 120000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('off (groddle_maps_enabled unset): every route and the page are a 404, signed in or not', () => {
    assert.deepEqual(r.off, {
      me: [404, 'maps_disabled'], meSignedOut: [404, 'maps_disabled'], drafts: [404, 'maps_disabled'],
      create: [404, 'maps_disabled'], page: [404, 'route_miss'], pageSignedOut: [404, 'route_miss'],
    });
  });

  it('on: signed out is a 401 and a sign-in page; a player not on the testers list is refused and told so; a suspended tester too', () => {
    assert.deepEqual(r.gate.meSignedOut, [401, 'rest_not_logged_in']);
    assert.deepEqual(r.gate.cyMe, [200, false, 'not_allowed', []]);
    assert.deepEqual(r.gate.cyDrafts, [403, 'maps_not_allowed']);
    assert.deepEqual(r.gate.cyCreate, [403, 'maps_not_allowed']);
    assert.deepEqual(r.gate.deeCreate, [403, 'maps_suspended']);
    assert.deepEqual(r.gate.pageSignedOut, [200, true, true, false]);
    assert.deepEqual(r.gate.pageCy, [200, true, false]);
    assert.deepEqual(r.gate.pageAda, [200, true, true, 'no-store']);
  });

  it('maps/me for a tester: allowed, the quota and the limits', () => {
    assert.equal(r.me.status, 200);
    const b = r.me.body;
    assert.deepEqual([b.enabled, b.allowed, b.reason, b.drafts, b.maxDrafts, b.hubId], [true, true, null, [], 5, '899']);
    assert.equal(b.limits.streets, 4);
    assert.equal(b.limits.writesPerMinute, 20);
  });

  it('a tester makes a map: the server names it m<user id>-<6 hex>, the owner is the session\'s, the hub is 899 named after the map', () => {
    assert.deepEqual(r.create.badTitle, [400, 'maps_bad_title']);
    assert.equal(r.create.status, 201);
    assert.match(r.create.id, /^m920-[0-9a-f]{6}$/);
    assert.equal(r.create.etag, '"1"');
    assert.deepEqual(r.create.zone, { format: 'groddle-zone/1', id: r.create.id, title: 'Mossy Lane', rev: 1, hub: { id: '899', name: 'Mossy Lane' }, streets: [], edits: [], assets: {} });
    assert.deepEqual(r.create.row, { owner_id: 920, based_on: '', state: 'draft' });
  });

  it('ops as the admin route answers them: If-Match, 428, 409 with the rev; a new title renames the hub', () => {
    assert.equal(r.ops.added[0], 200);
    assert.deepEqual(r.ops.added[1], { rev: 2, changed: ['lane'] });
    assert.equal(r.ops.added[2], '"2"');
    assert.deepEqual(r.ops.noRev, [428, 'builder_rev_required']);
    assert.deepEqual(r.ops.stale, [409, 'builder_rev_conflict', 2]);
    assert.deepEqual(r.ops.renamed, [200, { id: '899', name: 'Mossy Hollow' }]);
  });

  it('the allowlist: no hub ops, no edit.*, no new art, no signposts out of the map, no other hub; refused whole, with the op\'s index', () => {
    const no = (reason, op = 0) => [403, 'maps_op_not_allowed', reason, op];
    assert.deepEqual(r.refused.hubSet, no('hub'));
    assert.deepEqual(r.refused.hubmap, no('hub'));
    assert.deepEqual(r.refused.editAdd, no('edit'));
    assert.deepEqual(r.refused.editRemove, no('edit'));
    assert.deepEqual(r.refused.newArtName, no('new_art'));
    assert.deepEqual(r.refused.newArtOrigin, no('new_art'));
    assert.deepEqual(r.refused.newArtDeco, no('new_art'));
    assert.deepEqual(r.refused.newArtDecoSet, no('new_art'));
    assert.deepEqual(r.refused.connectOut, no('connect_out'));
    assert.deepEqual(r.refused.signpostOut, no('connect_out'));
    assert.deepEqual(r.refused.streetAddHub, no('hub'));
    assert.deepEqual(r.refused.streetSetHub, no('hub'));
    assert.deepEqual(r.refused.title, no('title'));
    assert.deepEqual(r.refused.secondOfTwo, no('hub', 1));
    assert.deepEqual(r.refused.unknown, [422, 'builder_invalid', 'builder_bad_op', 0]);
    // Nothing refused was kept; an arm to the map's own street and library art go through.
    assert.deepEqual(r.allowed, { revUnchanged: true, connectIn: [200, null], libraryArt: [200, null] });
  });

  it('the player limits (plan 2.4, streets 4 since A+) hold: bounds, arms, population, quoins, effects, rumble, batch size, four streets', () => {
    assert.deepEqual(r.limits.wide, [422, 'builder_invalid', 'A street is at most 6,000 by 3,000.']);
    assert.deepEqual(r.limits.tall, [422, 'builder_invalid', 'A street is at most 6,000 by 3,000.']);
    assert.deepEqual(r.limits.connects, [422, 'builder_invalid', 'At most 4 arms on a signpost.']);
    assert.deepEqual(r.limits.population, [422, 'builder_invalid', 'At most 40 animals, trees and rocks on a street.']);
    assert.deepEqual(r.limits.perClass, [422, 'builder_invalid', 'At most 12 of a kind on a street (npc_piggy).']);
    assert.deepEqual(r.limits.quoins, [422, 'builder_invalid', 'At most 30 quoins on a street.']);
    assert.deepEqual(r.limits.emitters, [422, 'builder_invalid', 'At most 10 effects on a street.']);
    assert.deepEqual(r.limits.rumble, [422, 'builder_invalid', 'A rumble shakes at most 8 px.']);
    assert.deepEqual(r.limits.batch, [413, 'builder_too_large', 'At most 200 ops in a batch.']);
    assert.equal(r.limits.popOk[0], 200, r.limits.popOk[2]);
    assert.deepEqual(r.limits.fourStreets, [200, null]);
    assert.deepEqual(r.limits.fiveStreets, [422, 'builder_invalid', 'At most 4 streets in a zone.']);
  });

  it('nobody touches another\'s map: another tester gets 404s and never sees it; a non-tester 403; signed out 401; an administrator\'s draft is no player\'s', () => {
    assert.deepEqual(r.others.beaGet, [404, 'maps_not_found']);
    assert.deepEqual(r.others.beaOps, [404, 'maps_not_found']);
    assert.deepEqual(r.others.beaPlay, [404, 'maps_not_found']);
    assert.deepEqual(r.others.beaArchive, [404, 'maps_not_found']);
    assert.deepEqual(r.others.cyGet, [403, 'maps_not_allowed']);
    assert.deepEqual(r.others.signedOutGet, [401, 'rest_not_logged_in']);
    assert.deepEqual(r.others.beaList, []);
    assert.deepEqual(r.others.adminDraft, [404, 'maps_not_found']);
  });

  it('the owner\'s play bundle: AdminBuilder::bundle\'s shape with no edits (and no art: this map has none)', () => {
    assert.equal(r.play.status, 200);
    assert.deepEqual(r.play.draft, { id: r.create.id, title: 'Mossy Hollow', rev: r.play.draft.rev, basedOn: null, shared: false, mine: true, author: { id: 920, name: 'Zz Ada' }, vote: null });
    assert.equal(r.play.keys.lane, 'GZLANE000000001');
    assert.deepEqual(r.play.art, {});
    assert.deepEqual(r.play.edits, []);
    assert.deepEqual(r.play.index, { label: 'Lane', hubId: '899', hubName: 'Mossy Lane', draft: true });
    assert.deepEqual(r.play.hub, { id: '899', name: 'Mossy Hollow' });
  });

  it('a fork copies a shipped street into a new map (the server reads the game\'s files), with basedOn', () => {
    assert.equal(r.fork.status, 201, `${r.fork.code}: ${r.fork.message}`);
    assert.match(r.fork.tsid, /^GZ[0-9A-Z]{13}$/);
    assert.equal(r.fork.label, 'Market Copy');
    assert.deepEqual(r.fork.hub, ['899', 'Market Copy']);
    // Every arm of a shipped street leads out of the map, so none are kept; the field stays, empty,
    // because the zone schema requires it (a missing one is the validator's SCH-001 fatal).
    assert.deepEqual(r.fork.signposts, [], 'no signposts, and the field the schema requires');
    assert.equal(r.fork.events, false);
    assert.match(r.fork.source, /^groddle-builder m920-[0-9a-f]{6} \(fork of GLI104NPBDC1DC2\)$/);
    assert.deepEqual(r.fork.firstIds, ['d_1', 'd_2', 'd_3']);
    assert.equal(r.fork.statsDecos, r.fork.decoCount);
    assert.deepEqual(r.fork.assetOrigins, ['tinyspeck-cc0']);
    assert.ok(r.fork.assetCount > 0);
    assert.deepEqual(r.fork.basedOnList, { tsid: 'GLI104NPBDC1DC2', name: 'Market St', street: r.fork.tsid });
    assert.deepEqual(r.fork.basedOnPlay, { tsid: 'GLI104NPBDC1DC2', name: 'Market St' });
    assert.deepEqual(r.fork.unknown, [404, 'maps_bad_fork']);
    assert.deepEqual(r.fork.big, [422, 'maps_fork_too_big']);
    assert.deepEqual(r.fork.badFork, [400, 'maps_bad_fork']);
  });

  it('the quota: 5 maps that are not archived; archiving frees a place and the archived map is gone from the player', () => {
    assert.ok(r.quota.made.every((s) => s === 201), r.quota.made.join());
    assert.deepEqual(r.quota.over, [429, 'maps_quota', 5]);
    assert.deepEqual(r.quota.archived[0], 200);
    assert.equal(r.quota.archived[1].state, 'archived');
    assert.deepEqual(r.quota.archivedGet, [404, 'maps_not_found']);
    assert.deepEqual(r.quota.archivedOps, [404, 'maps_not_found']);
    assert.equal(r.quota.again, 201);
    assert.equal(r.quota.count, 5);
  });

  it('writes a minute: the 20th write in a minute is refused with Retry-After', () => {
    assert.deepEqual(r.rate.statuses, [...Array(19).fill(200), 429]);
    assert.equal(r.rate.code, 'maps_rate');
    assert.ok(Number(r.rate.retryAfter) >= 1 && Number(r.rate.retryAfter) <= 61, r.rate.retryAfter);
    assert.equal(r.rate.rev, 20);
  });

  it('revisions: a player\'s map keeps its newest 20, rev 1 and the first of each day; an administrator\'s keeps them all (to 200)', () => {
    const revs = r.revisions.player;
    for (let n = 21; n <= 40; n += 1) assert.ok(revs.includes(n), `rev ${n}`);
    assert.ok(revs.includes(1));
    const older = revs.filter((n) => n < 21);
    // Two writes a day 12 hours apart: one of each pair stays.
    assert.ok(older.length >= 10 && older.length <= 12, older.join());
    assert.equal(r.revisions.admin, 40);
  });

  it('the console\'s Builder list: administrators\' drafts only, players\' maps with ?all=1; players\' saves make no log lines', () => {
    assert.ok(Object.values(r.admin.list).every((o) => o === 0), JSON.stringify(r.admin.list));
    assert.ok('admin-zone' in r.admin.list && 'admin-thin' in r.admin.list);
    assert.ok(Object.keys(r.admin.all).some((id) => /^m920-/.test(id)) && 'm923-thin00' in r.admin.all);
    assert.deepEqual(r.admin.logBy, [924]);
  });
});

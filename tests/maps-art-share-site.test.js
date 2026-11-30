/**
 * COMMUNITY MAPS, PHASE A+ (scratchpad maps-art-share.md, Austin 2026-11-29: "native uploads for
 * native sharing"): the site's half of players' own art, sharing with testers and the
 * administrators' import (groddle-afternoon-site src/PlayerMaps.php art, share, unshare, shared and
 * play; MapsArt /maps-art/; AdminMapImport; AdminBuilderAssets' player list and removal;
 * BuilderAssets' player rows). The route shapes are in PlayerMaps' header.
 *
 * - Source checks: the routes and their gate, the additive columns (the smoke cleanup sweeps the
 *   uploads by owner_id), the closed headers on the art route.
 * - On a throwaway MariaDB database (tests/fixtures/maps/player-art.php): an upload runs intake
 *   into the caller's own map with the CC0 tick, named gz_u<id>_; the allowlist takes their own
 *   art in that map and nothing else; the quotas and the upload rate hold; the play bundle and
 *   /maps-art/ hand out only the art the map names, to whom may play it; sharing lists the map for
 *   the other testers and lets them play it, never edit it; archiving unshares; an administrator
 *   lists player uploads with their owner and removes one; the import puts a whole map in a
 *   player's name in one call, held to the community rules, all or nothing.
 *
 * Run: GRODDLE_SITE_DIR=<site worktree> node --test tests/maps-art-share-site.test.js (MariaDB as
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

const HAS_ART = existsSync(join(SITE_DIR, 'src/MapsArt.php'));
const site = (f) => readFileSync(join(SITE_DIR, f), 'utf8');

describe('players\' art, sharing and the import in the site\'s source', { skip: !HAS_ART && 'this site has no MapsArt.php (lane mapart-site)' }, () => {
  it('php -l: the new and changed files parse', { skip: !HAS_PHP && 'no php' }, () => {
    for (const f of ['PlayerMaps', 'MapsArt', 'AdminMapImport', 'AdminBuilderAssets', 'BuilderAssets', 'BuilderStore', 'BuilderActor', 'Extension']) {
      const r = spawnSync(PHP, ['-l', join(SITE_DIR, 'src', `${f}.php`)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${f}: ${r.stdout}${r.stderr}`);
    }
  });

  it('the new player routes gate first; the art route is a page route with /builder-art/\'s closed headers; the import is an administrator\'s', () => {
    const s = site('src/PlayerMaps.php');
    for (const fn of ['upload', 'art', 'share', 'unshare']) {
      const body = s.slice(s.indexOf(`public function ${fn}(`));
      assert.match(body.slice(0, body.indexOf('{') + 60), /\$this->gate\(\$request(, false)?\)/, `${fn} gates first`);
    }
    // The two routes that only look answer anyone while the maps are on (lane mapvote): looker() first.
    for (const fn of ['shared', 'play']) {
      const body = s.slice(s.indexOf(`public function ${fn}(`));
      assert.match(body.slice(0, body.indexOf('{') + 80), /\$this->looker\(\$request\)/, `${fn} looks first`);
    }
    // Every route is in the header, in its style.
    for (const line of ['POST maps/drafts/{id}/art', 'GET  maps/drafts/{id}/art', 'POST maps/drafts/{id}/share', 'POST maps/drafts/{id}/unshare', 'GET  maps/shared', 'GET  /maps-art/{id}/{sha256}', 'POST admin/maps/import/art', 'POST admin/maps/import', 'GET  admin/builder/assets?origin=player', 'DELETE admin/builder/assets/{name}']) {
      assert.ok(s.includes(` *   ${line}`), line);
    }
    assert.match(s, /public const CC0_TICK = 'I made this art, or it is already CC0, and I dedicate it to the public domain \(CC0\)\.';/);
    const art = site('src/MapsArt.php');
    assert.match(art, /#\[Route\(Method::Get, '\/maps-art\/\{id:\[a-z0-9-\]\+\}\/\{sha:\[0-9a-f\]\{64\}\}'/);
    assert.match(art, /BuilderArt::headers\(strlen\(\$bytes\)\)/);
    assert.match(art, /throw new RouteMiss\(\)/);
    assert.match(site('src/BuilderArt.php'), /'Content-Security-Policy' => "default-src 'none'; sandbox"/);
    const imp = site('src/AdminMapImport.php');
    assert.match(imp, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/maps\/import'/);
    assert.match(imp, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/maps\/import\/art'/);
    assert.match(s, /public const MAX_ART_BODY = 7_000_000;/);
    assert.match(imp, /\(new BuilderAuth\(\$this->minn\)\)->gate\(\$request, 'drafts:write', 'write'\)/);
    assert.match(imp, /\$who->can\('assets:write'\)/);
    const ext = site('src/Extension.php');
    assert.match(ext, /routes\(new MapsArt\(\$minn\)\)/);
    assert.match(ext, /new AdminMapImport\(\$minn\)/);
    // No player text with an em dash.
    for (const f of ['src/PlayerMaps.php', 'src/MapsArt.php', 'src/AdminMapImport.php']) {
      for (const m of site(f).matchAll(/new RestError\('[a-z_]+', '([^']*)'/g)) assert.ok(!m[1].includes('—'), m[1]);
    }
  });

  it('the schema grows additively: drafts.shared_at, assets.owner_id (swept by the smoke cleanup), version moved on', () => {
    const manifest = JSON.parse(site('minn.json'));
    const drafts = manifest.tables.groddle_builder_drafts;
    const assets = manifest.tables.groddle_builder_assets;
    assert.ok(drafts.includes('shared_at datetime NULL'));
    assert.ok(drafts.includes('KEY shared (shared_at)'));
    assert.ok(assets.includes('owner_id bigint(20) unsigned NOT NULL DEFAULT 0'));
    assert.ok(assets.includes('KEY owner (owner_id)'));
    assert.deepEqual(assets.slice(0, 14).map((l) => l.split(' ')[0]), ['name', 'sha256', 'draft_id', 'origin', 'licence', 'meta', 'file2', 'file3', 'width', 'height', 'bytes', 'report', 'created_by', 'created_at']);
    // tools/qa/smoke-cleanup.mjs deletes every wp_groddle_* row keyed to a throwaway by these columns.
    assert.ok(new RegExp(ID_COLUMN_REGEXP).test('owner_id'));
    const [maj, min, patch] = manifest.version.split('.').map(Number);
    assert.ok(maj > 0 || min > 5 || (min === 5 && patch >= 70), manifest.version);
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
const skipDb = (!HAS_ART && 'this site has no MapsArt.php (lane mapart-site)')
  || phpSkip('mysqli') || phpSkip('gd')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('players\' art, sharing and the import on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/maps/player-art.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 180000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('an upload: the CC0 tick, a name, intake\'s checks; kept as gz_u<id>_<name>, origin player, CC0-1.0, the character as maker', () => {
    const u = r.upload;
    assert.deepEqual(u.noTick, [400, 'maps_art_cc0']);
    assert.deepEqual(u.badName, [400, 'maps_art_bad_name']);
    assert.deepEqual(u.refused, [422, 'builder_asset_refused', false]);
    assert.equal(u.ok[0], 201);
    assert.equal(u.ok[1], 'gz_u920_lava_rock');
    assert.equal(u.ok[2], true);
    assert.equal(u.ok[3].pieces, 1);
    assert.deepEqual([u.asset.origin, u.asset.licence, u.asset.author, u.asset.tool, u.asset.source], ['player', 'CC0-1.0', 'Zz Ada', 'Pencil 2', 'Zz Ada with Pencil 2']);
    assert.match(u.asset.sha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(u.asset.inputs, ['own:a sketch']);
    assert.deepEqual(u.op, ['asset.set', 'gz_u920_lava_rock']);
    assert.deepEqual(u.again, [200, false]);
    assert.deepEqual(u.ember, [201, 'gz_u920_ember'], 'her own prefix is taken as given');
    assert.deepEqual(u.beaInto, [404, 'maps_not_found'], 'only into your own map');
    assert.deepEqual(u.cyInto, [403, 'maps_not_allowed']);
    assert.deepEqual(u.tooBig, [413, 'builder_too_large', 7000000], 'the live PHP takes 8 MB a body: a request stays under 7 MB');
    assert.deepEqual([u.row.origin, u.row.owner_id, u.row.licence, u.row.sha256], ['player', 920, 'CC0-1.0', u.asset.sha256]);
  });

  it('the allowlist: her own art in this map goes through; another\'s, another map\'s, a forged row or a non-player row does not', () => {
    const a = r.allow;
    assert.deepEqual(a.placeAsset, [200, null]);
    assert.deepEqual(a.placeDeco, [200, null]);
    assert.deepEqual(a.taken, [409, 'builder_asset_name_taken'], 'names are global: one map each');
    assert.deepEqual(a.beasArt, [403, 'maps_op_not_allowed', 'new_art']);
    assert.deepEqual(a.beasAsset, [403, 'maps_op_not_allowed', 'new_art']);
    assert.deepEqual(a.otherMap, [403, 'maps_op_not_allowed', 'new_art']);
    assert.deepEqual(a.forged, [422, 'builder_invalid', null], 'provenance is intake\'s');
    assert.deepEqual(a.notPlayer, [403, 'maps_op_not_allowed', 'new_art']);
    assert.equal(a.revUnchanged, true);
  });

  it('her art list and the play bundle: art is name => {sha256, url}, only what the map names', () => {
    assert.equal(r.list.status, 200);
    assert.deepEqual(r.list.names, { gz_u920_ember: false, gz_u920_lava_rock: true });
    assert.deepEqual(r.list.labels.sort(), ['ember', 'lava_rock']);
    assert.equal(r.list.usage.pieces, 2);
    assert.deepEqual(r.list.caps, [40, 16]);
    assert.match(r.list.url, /^\/maps-art\/m920-[0-9a-f]{6}\/[0-9a-f]{64}$/);
    assert.deepEqual(r.list.bea, [404, 'maps_not_found']);
    const id = r.play.draft.id;
    assert.deepEqual(r.play.art, { gz_u920_lava_rock: { sha256: r.play.lavaSha, url: `/maps-art/${id}/${r.play.lavaSha}` } });
    assert.deepEqual({ ...r.play.draft, rev: 0 }, { id, title: 'Lava Lane', rev: 0, basedOn: null, shared: false, mine: true, author: { id: 920, name: 'Zz Ada' }, vote: null });
  });

  it('/maps-art/: the WebP with the closed CSP to the owner and administrators; a 404 to everyone else before sharing', () => {
    const ok = [200, 'image/webp', true, "default-src 'none'; sandbox"];
    const miss = [404, 'route_miss', null, null];
    assert.deepEqual(r.file.owner, ok);
    assert.deepEqual(r.file.ownerUnplaced, ok, 'the owner sees art uploaded and not placed yet');
    assert.deepEqual(r.file.admin, ok);
    for (const k of ['bea', 'cy', 'signedOut', 'three', 'wrongMap']) assert.deepEqual(r.file[k], miss, k);
  });

  it('sharing: the owner shares; everyone lists it and plays it with its art (other testers, players who are not testers), never edits it; the owner leaving the testers takes it away; unshare and the option off hide it', () => {
    const s = r.share;
    const ok = [200, 'image/webp', true, "default-src 'none'; sandbox"];
    const miss = [404, 'route_miss', null, null];
    assert.deepEqual(s.before, { play: [404, 'maps_not_found'], list: [] });
    assert.deepEqual(s.beaShares, [404, 'maps_not_found']);
    assert.deepEqual(s.on, [200, true, true]);
    assert.equal(s.meShared, true);
    assert.equal(s.listed.length, 1);
    const m = s.listed[0];
    assert.deepEqual(Object.keys(m), ['id', 'title', 'author', 'basedOn', 'streets', 'updatedAt', 'votes', 'mine']);
    assert.equal(m.votes, 0);
    assert.deepEqual([m.title, m.author, m.basedOn, m.streets], ['Lava Lane', { id: 920, name: 'Zz Ada' }, null, [{ key: 'lane', tsid: 'GZLANE000000001', label: 'Lane' }]]);
    assert.equal(s.beaPlay[0], 200);
    assert.deepEqual([s.beaPlay[1].shared, s.beaPlay[1].mine, s.beaPlay[1].author], [true, false, { id: 920, name: 'Zz Ada' }]);
    assert.deepEqual(s.beaPlay[2], ['gz_u920_lava_rock']);
    assert.deepEqual(s.beaFile, ok);
    assert.deepEqual(s.beaUnplaced, miss, 'only art the map names');
    assert.deepEqual(s.cyFile, ok, 'a shared map\'s art is anyone\'s to see (lane mapvote)');
    for (const k of ['beaZone', 'beaOps', 'beaArtList', 'beaUpload']) assert.deepEqual(s[k], [404, 'maps_not_found'], k);
    assert.deepEqual(s.cyShared, [200, null], 'the shared list is open to every player (lane mapvote)');
    assert.deepEqual(s.ownerGone, { list: [], play: [404, 'maps_not_found'], file: miss });
    assert.deepEqual(s.off, [200, { id: m.id, shared: false, sharedAt: null }, [404, 'maps_not_found'], []]);
    assert.deepEqual(s.disabled, [[404, 'maps_disabled'], miss]);
  });

  it('the quotas: 40 pieces and 16 MB of kept art a map; 10 uploads a minute', () => {
    assert.deepEqual(r.quota.pieces, [413, 'maps_art_quota', 40, 40]);
    assert.deepEqual(r.quota.megs, [413, 'maps_art_quota', 16]);
    // Bea's one upload earlier in the minute counts: nine more, then refused.
    assert.deepEqual(r.quota.rate, [...Array(9).fill(201), 429, 429]);
    assert.equal(r.quota.rateCode, 'maps_rate');
    assert.ok(Number(r.quota.retryAfter) >= 1 && Number(r.quota.retryAfter) <= 61);
  });

  it('a picture already kept under another name (an administrator\'s) is kept for the player too, under its own key', () => {
    assert.deepEqual(r.collision, { status: 201, sameSha: true, columnIsKey: true, adminRow: true });
  });

  it('moderation: administrators list player uploads with their owner and remove one; the map keeps saving and draws the fallback; the picture cannot come back', () => {
    const m = r.moderation;
    assert.deepEqual(m.adaList, [403, 'rest_forbidden']);
    assert.deepEqual(m.row[0], { id: 920, name: 'Zz Ada' });
    assert.deepEqual(m.row.slice(1, 3), [false, 'player']);
    assert.match(m.row[3], /^m920-/);
    assert.equal(m.noAdmin, false, 'an administrator\'s own art is not in the players\' list');
    assert.equal(m.removed[0], 200);
    assert.deepEqual({ ...m.removed[1], draft: 'x' }, { name: 'gz_u920_lava_rock', draft: 'x', owner: 920, removed: true });
    assert.deepEqual(m.playArt, []);
    assert.deepEqual(m.file, [404, 'route_miss', null, null]);
    assert.deepEqual([m.bytes.origin, m.bytes.bytes], ['removed', 0]);
    assert.deepEqual(m.stillSaves, [200, null]);
    assert.deepEqual(m.reupload, [409, 'maps_art_removed']);
    assert.deepEqual(m.listed, [true]);
    assert.deepEqual(m.adminArt, [404, 'builder_not_found']);
    assert.deepEqual(m.again, [404, 'builder_not_found']);
    assert.equal(m.log, 1);
  });

  it('archiving unshares', () => {
    assert.deepEqual(r.archive, { list: [], sharedAt: null });
  });

  it('the import: administrators only; the community rules and limits, all or nothing', () => {
    const i = r.import;
    assert.deepEqual(i.player, [403, 'rest_forbidden']);
    assert.deepEqual(i.noOwner, [404, 'maps_import_owner']);
    assert.deepEqual(i.badTitle, [400, 'maps_bad_title']);
    assert.deepEqual(i.edits, [403, 'maps_op_not_allowed', 'edit']);
    assert.deepEqual(i.connectOut, [403, 'maps_op_not_allowed', 'connect_out', 'streets/1']);
    assert.deepEqual(i.otherHub, [403, 'maps_op_not_allowed', 'hub']);
    assert.deepEqual(i.badName, [400, 'maps_import_bad', 'art/1/name']);
    assert.deepEqual(i.unknownSprite, [403, 'maps_op_not_allowed', 'new_art']);
    assert.deepEqual(i.badArt, [422, 'builder_asset_refused', 1]);
    assert.deepEqual(i.fiveStreets, [422, 'builder_invalid', 'At most 4 streets in a zone.']);
    assert.deepEqual(i.missingPiece, [403, 'maps_op_not_allowed', 'new_art', 'assets/gz_u924_glow'], 'a gz_ name with no piece sent ahead');
    assert.deepEqual(i.tooBig, [413, 'builder_too_large', 7000000]);
    assert.equal(i.nothingKept, true);
  });

  it('the import\'s art ahead, a piece a request: the owner\'s names, intake, safe to send again, a newer picture replaces it; a piece no import takes in a day is swept', () => {
    const p = r.pieces;
    assert.deepEqual(p.player, [403, 'rest_forbidden']);
    assert.deepEqual(p.noOwner, [404, 'maps_import_owner']);
    assert.deepEqual(p.badName, [400, 'maps_import_bad', 'name']);
    assert.deepEqual(p.tooBig, [413, 'builder_too_large', 7000000]);
    assert.deepEqual(p.refused, [422, 'builder_asset_refused']);
    assert.deepEqual(p.taken, [409, 'builder_asset_name_taken'], 'a name already in a map');
    assert.deepEqual(p.first, [201, true, true, 'gz_u924_glow']);
    assert.deepEqual(p.replaced, [201, true, true]);
    assert.deepEqual(p.again, [200, false, true]);
    assert.equal(p.stray, 201);
    assert.deepEqual(p.pendingRow, ['', 'player'], 'kept for the owner in no map yet');
    assert.deepEqual(p.listed, [''], 'administrators see it waiting');
    assert.equal(p.straySwept, true);
  });

  it('the import: the map names its pieces (and carries a small one inline); the owner\'s map with its art, hub 899, shared; the testers see and play it', () => {
    const d = r.import.done;
    assert.equal(d.status, 201, `${d.code}: ${d.message}`);
    assert.match(d.body.id, /^m924-[0-9a-f]{6}$/);
    assert.deepEqual([d.body.rev, d.body.title, d.body.owner, d.body.shared], [1, 'Mount Test', { id: 924, name: 'Zz Root' }, true]);
    assert.deepEqual(d.body.art.map((a) => a.name), ['gz_u924_glow', 'gz_u924_cone']);
    assert.deepEqual(d.zone, { id: d.body.id, rev: 1, title: 'Mount Test', hub: { id: '899', name: 'Mount Test' }, edits: [], owner: 924, basedOn: null, shared: true, streets: ['foot', 'rim'] });
    assert.deepEqual([d.asset.origin, d.asset.licence, d.asset.author, d.asset.tool, d.asset.prompt], ['player', 'CC0-1.0', 'Zz Root', 'Some Model 1', 'a glowing stone']);
    assert.deepEqual(d.glowRow, ['player', 924, true, true], 'the same picture as other art: its own key');
    assert.deepEqual(d.listed.author, { id: 924, name: 'Zz Root' });
    assert.deepEqual(d.beaPlay, [200, ['gz_u924_glow', 'gz_u924_cone']]);
    assert.deepEqual(d.beaFile, [200, 'image/webp', true, "default-src 'none'; sandbox"]);
    assert.equal(d.log, 1);
    assert.deepEqual(d.rootEdits, [200, null], 'the owner edits it as their own');
  });
});

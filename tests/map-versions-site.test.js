/**
 * Versions of a community map, the site's half (Austin 2026-12-22; ours: Glitch had no player maps):
 * groddle-afternoon-site src/MapVersions.php, its routes on PlayerMaps, the import's `into`, the art route, the
 * entrances and the /maps/ card.
 *
 * - no versions: players get the draft, as before. One kept: players only ever get kept versions, and nothing of
 *   the draft (its name, streets or art) reaches anyone but its maker;
 * - ?v=n is that version or a 404, never another; a number is never used again; the last cannot be removed;
 * - an import into a map keeps its draft as v1, the pack as the next, all or nothing, votes and sharing as they were.
 *
 * On a throwaway MariaDB database (tests/fixtures/maps/map-versions.php), as tests/map-votes-site.test.js.
 * Run: node --test tests/map-versions-site.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { VERSION_NAME } from '../public/js/map-versions.js?v=f079bbb6';
import { NOTE_MAX } from '../public/js/builder/editor-versions.js?v=e6e27476';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const site = (f) => readFileSync(join(SITE_DIR, f), 'utf8');
const HAS = existsSync(join(SITE_DIR, 'src/MapVersions.php'));

describe('versions in the site\'s source', { skip: !HAS && 'this site has no MapVersions.php' }, () => {
  it('a key is refused before anything else; the words are plain; the note is as long as the maker\'s field', () => {
    const p = site('src/PlayerMaps.php');
    const write = p.slice(p.indexOf('private function versionWrite('), p.indexOf('private static function versionNoteOf('));
    assert.ok(write.indexOf('MapKeys::tokenOf') < write.indexOf('$this->gate('), 'a key is refused first');
    assert.match(write, /\$this->own\(\$user, \$id\)/);
    for (const fn of ['keepVersion', 'versionNote', 'versionMain', 'versionRemove', 'versionDraft']) assert.match(p, new RegExp(`function ${fn}\\([^)]*\\): Response\\s*\\{\\s*(?:\\[[^\\]]*\\] = )?\\$this->versionWrite\\(`), fn);
    const v = site('src/MapVersions.php');
    assert.ok(!/[\u2013\u2014]/.test(v));
    assert.equal(Number(/NOTE_MAX = (\d+)/.exec(v)[1]), NOTE_MAX);
    assert.equal(/NAME = '\/(.*)\/'/.exec(v)[1].replaceAll('[0-9]', '\\d').replace('\\z', '$'), VERSION_NAME.source, 'one rule for a name on both sides');
    assert.match(site('src/AdminBuilderKeys.php'), /MapVersions::purge\(\$db, \$id\)/, 'a purged map takes its versions');
  });

  it('the schema grows additively: one table, two columns on the drafts', () => {
    const t = JSON.parse(site('minn.json')).tables;
    assert.ok(t.groddle_map_versions.includes('PRIMARY KEY  (map_id,n)'));
    assert.ok(t.groddle_map_versions.includes("name varchar(8) NOT NULL DEFAULT ''") && t.groddle_builder_drafts.includes('version_names text NULL'));
    assert.ok(t.groddle_map_versions.includes('owner_id bigint(20) unsigned NOT NULL DEFAULT 0'), 'the smoke cleanup finds a throwaway\'s by it');
    assert.ok(t.groddle_builder_drafts.includes('main_version int(10) unsigned NULL') && t.groddle_builder_drafts.includes('versions_made int(10) unsigned NOT NULL DEFAULT 0'));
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
const skipDb = (!HAS && 'this site has no MapVersions.php')
  || phpSkip('mysqli', 'gd')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

const GONE = [404, 'maps_version_not_found', null, null, 0];

describe('versions on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/maps/map-versions.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 180000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a map with none is as it was: the draft to everyone, no versions named', () => {
    assert.deepEqual(r.none, { guest: [200, null, 'Mossy Zoo', null, 1], keys: false, draft: GONE, mine: [200, null, 'Mossy Zoo', null, 1], v1: GONE, list: [200, null, null, [], true], art: 200, shared: false });
  });

  it('keeping is the owner\'s session only, with a plain note, at the rev they are looking at', () => {
    const f = r.refused;
    assert.deepEqual([f.guest, f.guestList], [[401, 'rest_not_logged_in'], [401, 'rest_not_logged_in']]);
    assert.deepEqual([f.bea, f.beaList], [[404, 'maps_not_found'], [404, 'maps_not_found']]);
    assert.deepEqual(f.cy, [403, 'maps_not_allowed']);
    assert.deepEqual([f.key, f.keyMain], [[403, 'maps_key_scope'], [403, 'maps_key_scope']]);
    for (const k of ['long', 'dash', 'name', 'type']) assert.deepEqual(f[k], [400, 'maps_version_note'], k);
    assert.deepEqual([f.rev, f.empty, f.noSuch], [[409, 'builder_rev_conflict'], [422, 'maps_version_empty'], [404, 'maps_version_not_found']]);
    assert.equal(f.rows, 0);
  });

  it('once kept, nobody but the maker sees the draft: not its name, streets or art, on any route', () => {
    assert.deepEqual(r.first, [[201, null, 1, ['1*+'], false], 1, 'The first zoo', [409, 'maps_version_same']]);
    const p = r.private;
    for (const who of ['guest', 'cy', 'owner']) assert.deepEqual(p[who], [200, null, 'Mossy Zoo', 1, 1], who);
    assert.deepEqual(p.draft, [200, null, 'Secret Zoo', null, 2]);
    for (const who of ['guestDraft', 'beaDraft', 'rootDraft']) assert.deepEqual(p[who], GONE, who);
    assert.equal(p.leak, false, 'the play bundle, maps/shared, /maps/ and the entrances say nothing of it');
    assert.deepEqual(p.art, [200, 404, 200, 404], 'v1\'s picture to all, the draft\'s to its maker');
    assert.deepEqual([p.gate, p.changed, p.me, p.card], [[1, 'Mossy Zoo'], true, 1, false]);
  });

  it('the newest is what Play opens, the others stay playable, an unknown one is a 404', () => {
    const s = r.second;
    assert.deepEqual(s.answer, [201, null, 2, ['2*+', '1'], false]);
    assert.deepEqual([s.guest, s.v1, s.v2], [[200, null, 'Secret Zoo', 2, 2], [200, null, 'Mossy Zoo', 1, 1], [200, null, 'Secret Zoo', 2, 2]]);
    for (const x of s.odd) assert.deepEqual(x, [404, 'maps_version_not_found']);
    assert.deepEqual([s.notes, s.art, s.bundleArt], [['Calmer', 'The first zoo'], [200, 200], [['gz_u920_entrance'], ['gz_u920_stump']]]);
    assert.deepEqual(s.card, [true, false, 1, true], 'v1 is a link, the main one is what Play opens, v1\'s note shows');
    assert.deepEqual([s.shared, s.plays], [[2, 'Secret Zoo'], 1]);
  });

  it('the main one, notes, carrying on, removing; numbers are never used again', () => {
    const m = r.manage;
    assert.deepEqual([m.bea, m.pin, m.pinned, m.note, m.badNote], [[404, 'maps_not_found'], [200, null, 1, ['2+', '1*'], false], [200, null, 'Mossy Zoo', 1, 1], 'Seventy animals', [400, 'maps_version_note']]);
    assert.deepEqual([m.noRev, m.oldRev, m.back, m.draft, m.still], [[428, 'builder_rev_required'], [409, 'builder_rev_conflict'], 200, [200, null, 'Mossy Zoo', null, 1], [200, null, 'Mossy Zoo', 1, 1]]);
    assert.deepEqual([m.removeMain, m.last, m.goneV1, m.goneArt], [[200, null, 2, ['2*+'], true], [409, 'maps_version_last'], GONE, [404, 200]]);
    assert.deepEqual(m.third, [[201, null, 3, ['3*+', '2'], false], 3], 'v1 never comes back as another map');
    assert.deepEqual(m.full, [[409, 'maps_versions_full'], 5]);
    assert.deepEqual(m.unshared, [[404, 'maps_not_found'], [404, 'maps_not_found'], 200, 404]);
  });

  it('art: the limits hold what one version names, and 96 MB the whole map', () => {
    assert.deepEqual(r.quota, [[413, 'maps_art_quota'], [201, null], [1, true], [413, 'maps_art_quota'], [413, 'maps_art_quota']]);
  });

  it('what is in a map: streets, animals, who asks something of you, the maker\'s own pictures; what is 0 is not said', () => {
    const f = r.facts;
    assert.deepEqual(f.counted, { streets: 2, animals: 2, quests: 2, items: 0, badges: 0, pictures: 2, bytes: 1000 + 6 * 1048576 }, 'a creature once, scenery that takes something too, the hidden and nameless never; a picture under two names once; a removed one and the library never');
    assert.deepEqual([f.a.streets, f.a.pictures, f.a.bytes >= 2 * 1048576], [1, 2, true]);
    assert.deepEqual([f.kept, f.same, f.c], [true, true, [1, 99]], 'counted once a rev');
    assert.deepEqual(f.version, [99, 99], 'and once for a kept version');
    assert.deepEqual(f.words, [{ streets: '1 street', quests: '1 quest', pictures: '1 picture, 1 KB' }, { streets: '5 streets', animals: '20 animals', quests: '20 quests', pictures: '24 pictures, 6.1 MB' }, '', { streets: 0, animals: 0, quests: 0, items: 0, badges: 0, pictures: 0, bytes: 0 }]);
    assert.ok(f.row >= 1 && f.says === 1, 'the card says it in words');
  });

  it('an import into a map: v1 and v2 at once, pieces used again, votes and sharing kept, all or nothing', () => {
    assert.deepEqual(r.pieces, { new: 201, reused: [200, false, true], other: [409, 'builder_asset_name_taken'], without: [409, 'builder_asset_name_taken'], player: [403, 'rest_forbidden'] });
    const i = r.into;
    assert.deepEqual([i.player, i.notTheirs, i.noSuch, i.badNote, i.twice], [[403, 'rest_forbidden'], [404, 'maps_not_found'], [404, 'maps_not_found'], [400, 'maps_version_note'], [422, 'builder_invalid']]);
    assert.deepEqual([i.allOrNothing, i.nothingKept], [[413, 'maps_art_quota'], true]);
    assert.deepEqual(i.done, [201, null, null, true, [1, 2], 2, true, ['gz_u920_z2_sign']]);
    assert.deepEqual([i.guest, i.v1, i.draft], [[200, null, 'Quiet Zoo', 2, 1], [200, null, 'Old Zoo', 1, 1], [200, null, 'Quiet Zoo', null, 1]]);
    assert.deepEqual([i.notes, i.votes, i.art, i.maps, i.reused], [['Quieter', 'The first one'], 1, ['gz_u920_z2_sign', 'gz_u920_zoo_cover'], 3, 1]);
    assert.deepEqual([i.again, i.archived], [[409, 'maps_version_same'], [[404, 'maps_not_found'], [404, 'maps_not_found'], [404, 'maps_not_found']]]);
  });

  it('votes are for the version they were cast on; the map keeps one count over all of them', () => {
    const v = r.votes;
    assert.deepEqual(v.before, [1, { '2.1': 0, 2: 0, 1: 1 }], 'a vote from before versions were tracked is the first one\'s');
    assert.deepEqual([v.unplayed, v.notOne, v.none], [['maps_vote_not_played'], ['maps_vote_not_played'], ['maps_version_not_found']], 'each is voted on after playing that one');
    assert.deepEqual([v.two, v.main, v.twice], [[2, '2', 1, true], [2, '2.1', 1, true], [2, '2', 1, true]], 'a player who votes for two versions counts once for the map');
    assert.deepEqual(v.after, [2, { '2.1': 1, 2: 1, 1: 1 }]);
    assert.deepEqual([v.old, v.oldTally, v.mine], [[2, '2.1', 2, true], [2, { '2.1': 2, 2: 1, 1: 1 }], [true, false, true]], 'an old vote stays the first\'s beside a new one');
    assert.deepEqual([v.back, v.backAll, v.left], [[2, '2', 0, false], [1, '2.1', 1, false], [1, { '2.1': 1, 2: 0, 1: 1 }]], 'the map\'s goes with the last of them');
    assert.deepEqual(v.buttons, [{ '2.1': 'true', 2: 'false', 1: 'false' }, 1, 4], 'every version has a button of its own, a maker\'s once they have played it');
    assert.deepEqual(v.each, { 3: null, 2: null, 1: 'not_played' }, 'each opens after playing that one');
    assert.deepEqual([v.oldBack, v.end, v.card, v.rows], [[1, '1', 0, false], [1, { '2.1': 1, 2: 0, 1: 0 }], true, 1]);
  });

  it('a version is called what its maker likes: 2.1 beside 2, in the address and on the card, never twice', () => {
    const n = r.names;
    assert.deepEqual([n.before, n.as], [['2', '1'], [201, null, ['2.1', '2', '1'], [3], 3]]);
    assert.deepEqual(n.play, [[200, null, 'Fused Zoo', 3, 1], [200, null, 'Quiet Zoo', 2, 1], GONE, GONE], 'by its name, never by its place');
    assert.deepEqual([n.shared, n.bundle, n.card], [['2.1', '2', '1'], ['2.1', '2', '1'], [true, true, true]]);
    assert.deepEqual([n.importBad, n.importTaken, n.next], [[400, 'maps_version_name'], [409, 'maps_version_name_taken'], '3']);
    assert.deepEqual(n.bad, Array(10).fill([400, 'maps_version_name']));
    assert.deepEqual([n.removed, n.blank], [[[409, 'maps_version_name_taken'], '3'], [['3', '2', '1'], 4, '4']], 'a removed one\'s name stays used');
    assert.deepEqual(n.old, [['4', '2', '1'], [200, null, 'Next Zoo', 4, 1], '5', [409, 'maps_version_name_taken'], ['5', '4', '2', '1']]);
  });
});

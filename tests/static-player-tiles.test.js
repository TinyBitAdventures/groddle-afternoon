/**
 * Regression test: static .png mirror for listed player tiles & avatars (Kinsta phpzone 429 fix).
 *
 * Verifies:
 *  1. PHP syntax across Profiles.php, PlayerPages.php, AdminConsole.php, Buddies.php, and bin/profile-tiles.php.
 *  2. Profiles::writeStatic / ensureStatic / imageUrl / purgeStatic lifecycle:
 *     - falls back to /players/{id}/{kind}?v={stamp} when not mirrored on disk;
 *     - returns /wp-content/uploads/groddle-profiles/{id}-{kind}-{stamp}.png once mirrored;
 *     - atomically replaces superseded stamps and unlinks old PNGs on avatar update;
 *     - rejects non-static kinds ('home', 'tower-image') and invalid stamps (no path traversal);
 *     - purgeStatic() removes all static PNGs for a player immediately (on ban/unlist).
 *  3. PlayerPages::PER_PAGE is <= 48 and still a whole multiple of 8, 6, 4, 3, and 2.
 *  4. AdminConsole::ban() and banLogin() purge static PNGs for every sibling character of a banned login.
 *  5. buddies.js normalizeList() preserves site-supplied `face` URLs and buddies-feature.js prefers them.
 *
 * Run: node --test tests/static-player-tiles.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeList } from '../public/js/buddies.js?v=b2348885';
import { HAS_SITE, sitePath } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('Static player tile PNG mirroring & phpzone 429 prevention', () => {
  it('all touched site PHP files pass php -l', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    for (const rel of ['src/Profiles.php', 'src/PlayerPages.php', 'src/AdminConsole.php', 'src/Buddies.php', 'src/LedgerAuction.php', 'bin/profile-tiles.php']) {
      const r = spawnSync(PHP, ['-l', sitePath(rel)], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${rel} failed php -l: ${r.stderr || r.stdout}`);
    }
  });

  it('Profiles static PNG write, update cleanup, imageUrl selection, path-safety, and ban purge work end-to-end', (t) => {
    if (!HAS_SITE || !HAS_PHP) return t.skip('no site checkout or php');
    const tmp = mkdtempSync(join(tmpdir(), 'groddle-tiles-'));
    try {
      const script = `
        require ${JSON.stringify(sitePath('src/Profiles.php'))};
        use Groddle\\Minn\\Profiles;

        $root = ${JSON.stringify(tmp)};
        Profiles::setStaticRootForTest($root);

        $at1 = '2026-12-30 12:00:00';
        $at2 = '2026-12-30 13:00:00';
        $s1 = Profiles::stamp($at1);
        $s2 = Profiles::stamp($at2);

        $out = [];
        // Before mirroring: falls back to PHP route.
        $out['before'] = Profiles::imageUrl(42, 'tile', $at1);

        // Mirror tile + avatar at stamp 1.
        $out['wroteTile1'] = Profiles::writeStatic(42, 'tile', $s1, "PNG_TILE_1");
        $out['wroteAvatar1'] = Profiles::writeStatic(42, 'avatar', $s1, "PNG_AV_1");
        $out['afterTile1'] = Profiles::imageUrl(42, 'tile', $at1);
        $out['afterAvatar1'] = Profiles::imageUrl(42, 'avatar', $at1);

        // Non-static kinds ('home') never mirror or switch away from /players/.
        $out['homeWrite'] = Profiles::writeStatic(42, 'home', $s1, "HOME");
        $out['homeUrl'] = Profiles::imageUrl(42, 'home', $at1);
        // Path traversal stamp is refused.
        $out['badStamp'] = Profiles::writeStatic(42, 'tile', '../evil', "X");

        // Update tile to stamp 2 -> old stamp 1 file is unlinked, avatar stamp 1 stays intact.
        $out['wroteTile2'] = Profiles::writeStatic(42, 'tile', $s2, "PNG_TILE_2");
        $out['oldTileGone'] = !is_file(Profiles::staticFile(42, 'tile', $s1));
        $out['newTileExists'] = is_file(Profiles::staticFile(42, 'tile', $s2));
        $out['avatar1StillExists'] = is_file(Profiles::staticFile(42, 'avatar', $s1));
        $out['afterTile2'] = Profiles::imageUrl(42, 'tile', $at2);
        $out['newTileBytes'] = file_get_contents(Profiles::staticFile(42, 'tile', $s2));

        // Another player (99) is untouched when player 42 is purged (banned).
        Profiles::writeStatic(99, 'tile', $s1, "OTHER");
        Profiles::purgeStatic(42);
        $out['purged42Tile'] = !is_file(Profiles::staticFile(42, 'tile', $s2));
        $out['purged42Avatar'] = !is_file(Profiles::staticFile(42, 'avatar', $s1));
        $out['afterPurgeUrl'] = Profiles::imageUrl(42, 'tile', $at2);
        $out['player99Intact'] = is_file(Profiles::staticFile(99, 'tile', $s1));

        echo json_encode($out);
      `;
      const r = spawnSync(PHP, ['-r', script], { encoding: 'utf8' });
      assert.equal(r.status, 0, `PHP harness failed: ${r.stderr || r.stdout}`);
      const d = JSON.parse(r.stdout);
      assert.match(d.before, /^\/players\/42\/tile\?v=\d+$/);
      assert.equal(d.wroteTile1, true);
      assert.equal(d.wroteAvatar1, true);
      assert.match(d.afterTile1, /^\/wp-content\/uploads\/groddle-profiles\/42-tile-\d+\.png$/);
      assert.match(d.afterAvatar1, /^\/wp-content\/uploads\/groddle-profiles\/42-avatar-\d+\.png$/);
      assert.equal(d.homeWrite, false);
      assert.match(d.homeUrl, /^\/players\/42\/home\?v=\d+$/);
      assert.equal(d.badStamp, false);
      assert.equal(d.wroteTile2, true);
      assert.equal(d.oldTileGone, true, 'superseded tile PNG unlinked');
      assert.equal(d.newTileExists, true);
      assert.equal(d.avatar1StillExists, true);
      assert.match(d.afterTile2, /^\/wp-content\/uploads\/groddle-profiles\/42-tile-\d+\.png$/);
      assert.equal(d.newTileBytes, 'PNG_TILE_2');
      assert.equal(d.purged42Tile, true);
      assert.equal(d.purged42Avatar, true);
      assert.match(d.afterPurgeUrl, /^\/players\/42\/tile\?v=\d+$/, 'falls back after purge');
      assert.equal(d.player99Intact, true, 'purge only deletes the target player');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('PlayerPages::PER_PAGE is <= 48 (whole grid rows for 8/6/4/3/2) and ban hooks purge static files', (t) => {
    if (!HAS_SITE) return t.skip('no site checkout');
    const pp = readFileSync(sitePath('src/PlayerPages.php'), 'utf8');
    const m = pp.match(/public const PER_PAGE = (\d+);/);
    assert.ok(m, 'PER_PAGE defined');
    const perPage = Number(m[1]);
    assert.ok(perPage > 0 && perPage < 50, `PER_PAGE (${perPage}) must stay under Kinsta phpzone burst 50`);
    for (const cols of [8, 6, 4, 3, 2]) {
      assert.equal(perPage % cols, 0, `PER_PAGE (${perPage}) must divide evenly by ${cols}`);
    }
    assert.match(pp, /Profiles::ensureStatic\(\(int\) \$id, \$kind, \$stamp, \$row\['bytes'\]\)/);
    assert.match(pp, /Profiles::purgeStatic\(\(int\) \$id\)/);

    const ac = readFileSync(sitePath('src/AdminConsole.php'), 'utf8');
    const purgeCalls = ac.match(/Profiles::purgeStatic\(/g) || [];
    assert.ok(purgeCalls.length >= 2, 'both AdminConsole::ban() and banLogin() must purge static tiles');
  });

  it('buddies.js preserves site-supplied static face URLs and buddies-feature.js prefers them', () => {
    const list = normalizeList({
      buddies: [
        { id: 42, name: 'Riscy', face: '/wp-content/uploads/groddle-profiles/42-tile-1798031917.png' },
        { id: 43, name: 'Newbie' },
      ],
    });
    assert.equal(list.buddies[0].face, '/wp-content/uploads/groddle-profiles/42-tile-1798031917.png');
    assert.equal(list.buddies[1].face, '');

    const feat = readFileSync(join(ROOT, 'public/js/features/buddies-feature.js'), 'utf8');
    assert.match(feat, /entry\.face \|\| buddyFaceUrl\(entry\.id\)/);
    assert.match(feat, /b\.face \|\| buddyFaceUrl\(b\.id\)/);
  });
});

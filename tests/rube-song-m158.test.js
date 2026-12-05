/**
 * Player-memories audit M158: the Rube comes to his own song. GSJS plays RUBE_APPEARS as he comes
 * (items/npc_rube.js:645-651 setTarget), and inc_data_sounds.js:172 keys it to the server's
 * c2.glitch.bz/sounds/2011-10/1317492698-X_yappi_youpi.mp3. The remake played the downloads page's
 * The_Rube_Song_1290596637.mp3, the 2010 upload of the same recording. Now the key plays the server's
 * own file from Sounds.zip (tools/sound/sounds-zip-map.json), levelled by a static gain to the song
 * players already knew, as report #966's files were.
 * Run: node --test tests/rube-song-m158.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOUND_FILES } from '../public/js/sound-keys.js?v=ba985f6d';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const catalog = JSON.parse(readFileSync(join(pub, 'assets/content/sound-keys.json'), 'utf8')).keys;
const zipMap = JSON.parse(readFileSync(join(root, 'tools/sound/sounds-zip-map.json'), 'utf8'));
const ZIP_FILE = '1317492698-X_yappi_youpi.mp3';
const OLD_FILE = 'assets/audio/ambient/The_Rube_Song_1290596637.mp3';

function integrated(rel) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', join(pub, rel), '-map', '0:a:0',
    '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) return null;
  const m = /Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS/.exec(r.stderr);
  return m ? Number(m[1]) : null;
}

describe('M158: the Rube comes to the server\'s own yappi youpi', () => {
  it('RUBE_APPEARS is the Sounds.zip key file, marked as the other recovered server files are', () => {
    const row = catalog.RUBE_APPEARS;
    assert.equal(row.url, `http://c2.glitch.bz/sounds/2011-10/${ZIP_FILE}`);
    assert.equal(row.origin, 'sounds-zip');
    assert.equal(row.zipFile, ZIP_FILE);
    assert.equal(row.zipMatch, 'music_map');
    assert.equal(row.file, 'assets/audio/sfx/RUBE_APPEARS.mp3');
    assert.equal(SOUND_FILES.RUBE_APPEARS, row.file);
    assert.equal(row.downloadName, undefined, 'no longer the downloads-page best fit');
  });

  it('ships the levelled file the map names, made from the zip file', () => {
    const row = zipMap.files.find((f) => f.key === 'RUBE_APPEARS');
    assert.ok(row, 'sounds-zip-map.json has a RUBE_APPEARS row');
    assert.equal(row.zip, ZIP_FILE);
    assert.equal(row.md5, '9c0f860815c3d726a6a8a03e57f4c3a2');
    assert.ok(row.levelDb > 0 && row.levelWhy, 'a static level with its reason');
    const shipped = createHash('md5').update(readFileSync(join(pub, SOUND_FILES.RUBE_APPEARS))).digest('hex');
    assert.equal(shipped, row.shippedMd5);
  });

  it('plays as loud as the song players already heard him come to', (t) => {
    const now = integrated(SOUND_FILES.RUBE_APPEARS);
    const before = integrated(OLD_FILE);
    if (now === null || before === null) return t.skip('ffmpeg not available');
    assert.ok(Math.abs(now - before) <= 0.5, `${now} LUFS against ${before} LUFS`);
  });

  it('the Rube feature cues the key\'s file, not a path of its own', () => {
    const src = readFileSync(join(pub, 'js/features/rube-feature.js'), 'utf8');
    assert.match(src, /const SONG = SOUND_FILES\.RUBE_APPEARS;/);
    assert.ok(!src.includes('The_Rube_Song_1290596637'), 'the downloads-page file is no longer named');
  });
});

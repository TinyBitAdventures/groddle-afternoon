/**
 * The street music's levels: the quiet recordings are turned up towards the middle, no loud one is
 * touched and nothing can clip (tools/sound/build-music-gains.mjs, js/ambient-music.js musicTrackGain).
 * No ffmpeg needed: the measurements are kept in tools/sound/music-loudness.json with each file's size.
 *
 * Run: node --test tests/music-gains.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUES_FILE, CUE_TRACKS, GAINS_FILE, LEVELLED_TRACKS, LOUDNESS_FILE, MAX_GAIN_DB, TARGET_LUFS, gainsModule, streetTracks } from '../tools/sound/build-music-gains.mjs';
import { musicTrackGain } from '../public/js/ambient-music.js?v=e3e11f77';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const config = JSON.parse(read('public/assets/content/ambient-music.json'));
const rows = JSON.parse(readFileSync(LOUDNESS_FILE, 'utf8'));
const cues = JSON.parse(readFileSync(CUES_FILE, 'utf8'));
const db = (g) => 20 * Math.log10(g);

describe('street music levels', () => {
  it('every track a street plays is measured, and the files have not changed since', () => {
    assert.deepEqual(Object.keys(rows), streetTracks(config), 'run node tools/sound/build-music-gains.mjs');
    assert.deepEqual(Object.keys(cues), [...CUE_TRACKS], 'run node tools/sound/build-music-gains.mjs');
    for (const [url, r] of Object.entries({ ...rows, ...cues })) assert.equal(statSync(join(root, 'public', url)).size, r.bytes, url);
    assert.equal(readFileSync(GAINS_FILE, 'utf8'), gainsModule(rows, cues));
  });

  it('never turns a track down, never a loud one up, never past full scale', () => {
    for (const [url, r] of Object.entries(rows)) {
      if (LEVELLED_TRACKS.includes(url)) continue;
      const g = musicTrackGain(url);
      assert.ok(g >= 1, url);
      if (r.lufs >= TARGET_LUFS) assert.equal(g, 1, url);
      if (g > 1) assert.ok(r.peak + db(g) <= -1 + 1e-9 && r.lufs + db(g) <= TARGET_LUFS + 0.05, url);
    }
  });

  it('the quiet end comes up: what was under the middle ends at it, or MAX_GAIN_DB higher', () => {
    for (const [url, r] of Object.entries(rows)) {
      if (r.lufs >= TARGET_LUFS - 0.5) continue;
      const now = r.lufs + db(musicTrackGain(url));
      assert.ok(now >= TARGET_LUFS - 0.6 || now - r.lufs >= MAX_GAIN_DB - 0.1 || r.peak + now - r.lufs >= -1.2, `${url}: ${r.lufs} to ${now.toFixed(1)}`);
    }
  });

  it('I1098: the Bureaucratic Halls muzak, a loud recording, comes down to the middle', () => {
    assert.deepEqual([...LEVELLED_TRACKS], ['assets/audio/sfx/BUREAUCRATIC_HALL_MUZAK.mp3']);
    for (const url of LEVELLED_TRACKS) {
      assert.ok(musicTrackGain(url) < 1);
      assert.ok(Math.abs(rows[url].lufs + db(musicTrackGain(url)) - TARGET_LUFS) <= 0.3, url);
    }
  });

  it('a Musicblock, a cue and an unknown file play as they are', () => {
    for (const url of ['assets/audio/sfx/MUSICBLOCK_D_BLUE_03.mp3', 'x', '', null, undefined]) assert.equal(musicTrackGain(url), 1);
  });

  it('the game sets it on the street track, over its own mix', () => {
    assert.match(read('public/game.js'), /const mix = withMusicRoom\(near \* base \* musicTrackGain\(ambientTrackUrl\), ambientTrackUrl\);/);
  });
});

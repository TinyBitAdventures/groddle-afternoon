/**
 * Report #966: a player's archive of Glitch's sound CDN (the same 789 files as Sounds.zip) named the
 * butterfly massage sound, 1333467531-Massage_Butterfly_4.3.mp3. Reviewing it against the catalog found
 * more moments that played a stand-in where the server held a recording of their own. Austin's picks from the
 * before/after page (2026-12-03): the massage, milking (it played the Sing to sound) and CLOUD2-7 (they borrowed
 * CLOUD1's take) take the server's files, each levelled by a static gain to the sounds around it
 * (tools/sound/sounds-zip-map.json levelDb, installed by tools/sound/install-sounds-zip.mjs); QUOIN_SHARD_6-9 and
 * the quest log's close keep borrowing, as before; Gaare Grims' MB_ notes play the star-note files.
 * Run: node --test tests/sounds-player-archive-966.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOUND_ALIASES, SOUND_FILES } from '../public/js/sound-keys.js?v=ba985f6d';
import { resolveSound } from '../public/js/sound-board.js?v=0cf77e29';
import { soundForVerb } from '../public/js/sound-moments.js?v=3c397ba9';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const zipMap = JSON.parse(readFileSync(join(root, 'tools/sound/sounds-zip-map.json'), 'utf8'));
const archiveMap = JSON.parse(readFileSync(join(root, 'tools/sound/archiveorg-sfx-map.json'), 'utf8'));
const catalog = JSON.parse(readFileSync(join(pub, 'assets/content/sound-keys.json'), 'utf8')).keys;
const md5 = (rel) => createHash('md5').update(readFileSync(join(pub, rel))).digest('hex');

/** What a key plays: its own recording (file and the zip file it came from), or a stand-in. */
function plays(key) {
  const r = resolveSound(key);
  return { file: r.file, own: Boolean(SOUND_FILES[key]) && !SOUND_ALIASES[key], zip: catalog[key]?.zipFile || null };
}

const WIRED_966 = {
  BUTTERFLY_LOTION: '1333467531-Massage_Butterfly_4.3.mp3',
  BUTTERFLY_MILK: '1333032485-Milk_a_Butterfly_1.1.mp3',
  CLOUD2: '1338400409-cloud_2.1.mp3',
  CLOUD3: '1338400400-cloud_3.1.mp3',
  CLOUD4: '1338400379-cloud_4.1.mp3',
  CLOUD5: '1338400369-cloud_5.1.mp3',
  CLOUD6: '1338400359-cloud_6.1.mp3',
  CLOUD7: '1338400347-cloud_7.1.mp3',
};
/** Austin kept ours for these (2026-12-03): each borrows the take it borrowed before. */
const KEPT_OURS = { QUOIN_SHARD_6: 'QUOIN_SHARD_5', QUOIN_SHARD_7: 'QUOIN_SHARD_5', QUOIN_SHARD_8: 'QUOIN_SHARD_5', QUOIN_SHARD_9: 'QUOIN_SHARD_5', QUEST_DIALOGUE_BOX_CLOSE: 'QUEST_DIALOGUE_BOX' };
/** The sounds each levelled file was fitted to (the median of their momentary max). */
const SIBLINGS = {
  CLOUD: ['CLOUD1'],
  ANIMAL: ['BUTTERFLY_SING', 'PET_PIGGY', 'NIBBLE_PIGGY', 'FEED_PIGGY', 'CHICKEN_SQUEEZED', 'PIGGY_SCOFFS', 'RECEIVE_MEAT_FROM_PIGGY'],
};
const groupOf = (key) => (key.startsWith('CLOUD') ? 'CLOUD' : 'ANIMAL');

/**
 * Loudness of a short clip: the maximum EBU R128 momentary loudness (400 ms window) with 0.5 s of silence
 * either side, so a 0.2 s cloud and a 2 s butterfly are measured the same way; and its true peak.
 */
function loudness(rel) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', join(pub, rel), '-map', '0:a:0',
    '-af', 'adelay=500|500,apad=pad_dur=0.5,ebur128=peak=true:framelog=info', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = [...r.stderr.matchAll(/M:\s*(-?[\d.]+)/g)].map((x) => Number(x[1]));
  const summary = r.stderr.slice(r.stderr.lastIndexOf('Summary:'));
  return { mmax: Math.max(...m), tp: Number(summary.match(/Peak:\s+(-?[\d.]+) dBFS/)[1]) };
}
const median = (a) => { const s = [...a].sort((x, y) => x - y); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
const noFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 ? false : 'needs ffmpeg';

describe('report #966: the server\'s own recordings from a player\'s archive', () => {
  it('massaging a butterfly plays Massage_Butterfly_4.3, levelled', () => {
    const key = soundForVerb('npc_butterfly', 'massage');
    assert.equal(key, 'BUTTERFLY_LOTION');
    const p = plays(key);
    assert.equal(p.file, 'assets/audio/sfx/BUTTERFLY_LOTION.mp3');
    assert.ok(p.own);
    assert.equal(p.zip, '1333467531-Massage_Butterfly_4.3.mp3');
    assert.equal(catalog[key].origin, 'sounds-zip');
    const row = zipMap.files.find((r) => r.key === key);
    assert.equal(row.md5, 'e424469bd89f2c0491887418349172a3');
    assert.equal(md5(p.file), row.shippedMd5);
    // The archive.org unused set's take 1 is no longer what it plays.
    assert.equal(archiveMap.files.find((r) => r.key === 'BUTTERFLY_LOTION'), undefined);
    assert.ok(archiveMap.unmatched.some((r) => r.file === 'massage butterfly 1.mp3'));
  });

  it('milking a butterfly plays Milk_a_Butterfly_1.1, not the Sing to sound', () => {
    const key = soundForVerb('npc_butterfly', 'milk');
    assert.equal(key, 'BUTTERFLY_MILK');
    assert.notEqual(plays(key).file, plays('BUTTERFLY_SING').file);
    assert.equal(plays(key).zip, '1333032485-Milk_a_Butterfly_1.1.mp3');
    assert.match(catalog[key].doubt, /The key is ours/);
    assert.equal(soundForVerb('npc_butterfly', 'sing_to'), 'BUTTERFLY_SING');
  });

  it('every key wired from the archive plays its own file, the one the map names', () => {
    for (const [key, zip] of Object.entries(WIRED_966)) {
      const row = zipMap.files.find((r) => r.key === key);
      assert.ok(row, key);
      assert.equal(row.zip, zip, key);
      const p = plays(key);
      assert.ok(p.own, `${key} still borrows ${SOUND_ALIASES[key]}`);
      assert.equal(p.zip, zip, key);
      // Levelled (Austin 2026-12-03): no longer the zip's bytes; the map keeps both md5s.
      assert.equal(typeof row.levelDb, 'number', key);
      assert.equal(md5(p.file), row.shippedMd5, `${key} is not the levelled ${zip}`);
      assert.notEqual(row.shippedMd5, row.md5, key);
      assert.match(row.levelWhy, /No longer byte for byte/, key);
    }
  });

  it('each levelled file sits within 1.5 LU of its siblings, true peak at most -1 dBTP', { skip: noFfmpeg }, () => {
    const targets = Object.fromEntries(Object.entries(SIBLINGS).map(([g, keys]) => [g, median(keys.map((k) => loudness(SOUND_FILES[k]).mmax))]));
    for (const key of Object.keys(WIRED_966)) {
      const l = loudness(SOUND_FILES[key]);
      assert.ok(Math.abs(l.mmax - targets[groupOf(key)]) <= 1.5, `${key}: ${l.mmax} LUFS vs ${targets[groupOf(key)]}`);
      assert.ok(l.tp <= -1, `${key}: true peak ${l.tp} dBTP`);
    }
  });

  it('the quoin shards for 6-9 players and the quest log\'s close keep ours (Austin\'s pick)', () => {
    for (const [key, target] of Object.entries(KEPT_OURS)) {
      assert.equal(SOUND_ALIASES[key], target, key);
      assert.equal(SOUND_FILES[key], undefined, key);
      const held = zipMap.held.find((r) => r.key === key);
      assert.ok(held && /keep ours/.test(held.why), key);
    }
  });

  it('the Imagination menu\'s seven clouds: CLOUD2-7 each play a take of their own', () => {
    const files = [2, 3, 4, 5, 6, 7].map((n) => plays(`CLOUD${n}`).file);
    assert.equal(new Set(files).size, 6);
    assert.ok(!files.includes(plays('CLOUD1').file));
  });

  it('no key plays a synth fill or a borrowed take where the server\'s recording ships', () => {
    // Every Sounds.zip or archive.org row is a recording; the key it names must play it, never a recipe or an alias.
    const rows = [...zipMap.files.filter((r) => !r.sameAs), ...archiveMap.files];
    for (const row of rows) {
      const p = plays(row.key);
      assert.ok(p.own, `${row.key} has a recording but borrows ${SOUND_ALIASES[row.key]}`);
      assert.equal(p.file, `assets/audio/sfx/${row.key}.mp3`, row.key);
    }
    // None of the keys wired here borrows.
    for (const key of Object.keys(WIRED_966)) assert.equal(SOUND_ALIASES[key], undefined, key);
    // The calls for Austin are keys that already play a recording (a different take), never a fill.
    for (const c of zipMap.calls) {
      assert.ok(c.why && /#966/.test(c.why), c.key);
      assert.ok(SOUND_FILES[c.key], `${c.key} is a call, so it already plays a recording`);
    }
  });

  it('a timed verb warms its finish recording, so the first massage plays the file, not the synth fallback', () => {
    // sound-board.js falls back to a key's recipe when its file is still cold 350 ms after the call; the
    // first massage of a session played the synth squish (browser check, report #966).
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    const start = game.slice(game.indexOf('function startActionSoundLoop('), game.indexOf('function stopActionSoundLoop('));
    assert.match(start, /audio\.board\?\.preload\(\[soundForVerb\(classId, verbId\)\]\)/);
  });

  it('Gaare Grims\' five lights play the server\'s star notes B4 C5 E5 G5 B5, not synth bells', () => {
    // LA512IH5226256P.xml s1..s5 play MB_B1, MB_C2, MB_E2, MB_G2, MB_B2: the June 2012 star-note files B1, C2, E2,
    // G2, B2 (LITTLE_STAR_6, 7, 9, 10, 12), whose missing F notes the server added as mb_f1-3.
    const notes = { MB_B1: 'B1', MB_C2: 'C2', MB_E2: 'E2', MB_G2: 'G2', MB_B2: 'B2' };
    const street = JSON.parse(readFileSync(join(pub, 'assets/streets/GA512IH5226256P.json'), 'utf8'));
    Object.keys(notes).forEach((key, i) => {
      assert.ok(street.events[`s${i + 1}`].some((a) => a.type === 'play_sound' && a.name === key), key);
      const r = resolveSound(key);
      assert.ok(r.file, `${key} plays a synth bell`);
      assert.equal(catalog[SOUND_ALIASES[key]].zipFile.replace(/^\d+-/, ''), `${notes[key]}.mp3`, key);
      assert.match(catalog[key].doubt, /mb_f1-3/, key);
    });
    // The street's toys warm those files when the street loads, so a first click plays the recording.
    const toys = readFileSync(join(pub, 'js/features/street-toys-feature.js'), 'utf8');
    assert.match(toys, /engine\.preloadSounds\?\.\(\[\.\.\.new Set\(sounds\)\]\)/);
  });

  it('the source is named without the player: the zip\'s own files, and the archive that matched them', () => {
    assert.match(zipMap.source.playerArchive, /a player's own archive/);
    assert.match(zipMap.source.playerArchive, /782 files byte for byte/);
  });
});

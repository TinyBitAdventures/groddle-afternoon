/**
 * Report #966: a player's archive of Glitch's sound CDN (the same 789 files as Sounds.zip) named the
 * butterfly massage sound, 1333467531-Massage_Butterfly_4.3.mp3. Reviewing it against the catalog found
 * more moments that played a stand-in where the server held a recording of their own: milking played the
 * Sing to sound, CLOUD2-7 borrowed CLOUD1's take, QUOIN_SHARD_6-9 borrowed QUOIN_SHARD_5's and the quest
 * log's close borrowed its open. Each now plays the server's own file, byte for byte
 * (tools/sound/sounds-zip-map.json, installed by tools/sound/install-sounds-zip.mjs).
 * Run: node --test tests/sounds-player-archive-966.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOUND_ALIASES, SOUND_FILES } from '../public/js/sound-keys.js?v=b53b4c22';
import { resolveSound } from '../public/js/sound-board.js?v=722a6c17';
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
  QUOIN_SHARD_6: '1347062249-QS_six_1.4.mp3',
  QUOIN_SHARD_7: '1347062249-QS_seven_1.3.mp3',
  QUOIN_SHARD_8: '1347062249-QS_eight_1.2.mp3',
  QUOIN_SHARD_9: '1347062250-QS_nine_1.2.mp3',
  QUEST_DIALOGUE_BOX_CLOSE: '1338483059-Quest_Dialog_Box_Close_1.1.mp3',
};

describe('report #966: the server\'s own recordings from a player\'s archive', () => {
  it('massaging a butterfly plays Massage_Butterfly_4.3, byte for byte', () => {
    const key = soundForVerb('npc_butterfly', 'massage');
    assert.equal(key, 'BUTTERFLY_LOTION');
    const p = plays(key);
    assert.equal(p.file, 'assets/audio/sfx/BUTTERFLY_LOTION.mp3');
    assert.ok(p.own);
    assert.equal(p.zip, '1333467531-Massage_Butterfly_4.3.mp3');
    assert.equal(catalog[key].origin, 'sounds-zip');
    assert.equal(md5(p.file), 'e424469bd89f2c0491887418349172a3');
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
      assert.equal(md5(p.file), row.md5, `${key} is not ${zip}`);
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
    // An alias may only borrow where no take of its own survives: none of the keys wired here is one.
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

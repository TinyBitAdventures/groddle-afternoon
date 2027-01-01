/**
 * The Music slider's longer scale (js/music-scale.js) and the one move of every kept level to it
 * (js/audio-pref.js): the same loudness as before, never moved twice, never undone by an older open
 * tab; and nothing clips at the top.
 *
 * Run: node --test tests/music-scale.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MUSIC_DEFAULT, MUSIC_PEAK_ROOM, MUSIC_TOP, musicBusGain, musicLevelFromOld, musicPeak, musicRoom } from '../public/js/music-scale.js?v=b5851b1e';
import { AUDIO_LEVEL_KEYS, AUDIO_RESTORE_KEY, OLD_MUSIC_KEY, OLD_RESTORE_KEY, loadAudioLevels, loadAudioRestore, saveAudioLevel, saveAudioRestore } from '../public/js/audio-pref.js?v=02e3771f';
import { createAudioBuses } from '../public/js/audio-buses.js?v=d6463138';
import { musicTrackGain } from '../public/js/ambient-music.js?v=e3e11f77';
import { soundChannelToggle } from '../public/js/ui/topbar.js?v=ab7fe7c0';
import { volumeFrame } from '../public/js/classic/classic-topbar.js?v=843cbe45';
import { CUE_TRACKS } from '../tools/sound/build-music-gains.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const rows = JSON.parse(readFileSync(join(root, 'tools/sound/music-loudness.json'), 'utf8'));
const STREET_MIX = Number(game.match(/const STREET_MUSIC_MIX = ([\d.]+);/)[1]);
const db = (g) => 20 * Math.log10(g);
const store = (rowsIn = {}) => {
  const m = new Map(Object.entries(rowsIn));
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

describe('the kept Music level moves to the new scale once', () => {
  it('every old level sounds the same within 0.5 dB, and off stays off', () => {
    assert.equal(musicBusGain(MUSIC_DEFAULT), 1);
    assert.equal(loadAudioLevels(store()).music, MUSIC_DEFAULT, 'a new player hears the old 100');
    assert.equal(loadAudioLevels(store({ [OLD_MUSIC_KEY]: '0' })).music, 0);
    for (let old = 1; old <= 100; old += 1) {
      const now = loadAudioLevels(store({ [OLD_MUSIC_KEY]: String(old) })).music;
      assert.ok(Math.abs(db(musicBusGain(now)) - db(old / 100)) < 0.5, `${old} to ${now}`);
    }
  });

  it('read twice, saved and read again, it is moved once', () => {
    const s = store({ [OLD_MUSIC_KEY]: '40' });
    const first = loadAudioLevels(s).music;
    assert.equal(loadAudioLevels(s).music, first);
    saveAudioLevel('music', first, s);
    assert.equal(loadAudioLevels(s).music, first);
    assert.equal(s.getItem(OLD_MUSIC_KEY), '40', 'the old level is only read');
    saveAudioLevel('music', loadAudioLevels(s).music, s);
    assert.equal(loadAudioLevels(s).music, first);
  });

  it('an older open tab, or an old level put back later, does not undo the new one', () => {
    const s = store({ [OLD_MUSIC_KEY]: '40' });
    saveAudioLevel('music', 90, s);
    s.setItem(OLD_MUSIC_KEY, '10');
    s.setItem(OLD_RESTORE_KEY, '{"music":10}');
    assert.equal(loadAudioLevels(s).music, 90);
    saveAudioLevel('music', 0, s);
    assert.equal(loadAudioLevels(s).music, 0);
  });

  it('odd values: junk reads as the game\'s own mix, too much or too little stops at the ends', () => {
    const old = (v) => loadAudioLevels(store({ [OLD_MUSIC_KEY]: v })).music;
    for (const junk of ['', 'loud', 'NaN', 'Infinity', '{}', 'null', '12px']) assert.equal(old(junk), MUSIC_DEFAULT, junk);
    assert.equal(old('250'), MUSIC_DEFAULT);
    assert.equal(old('-5'), 0);
    assert.equal(old('25.4'), 25);
    assert.equal(old(' 25 '), 25);
    const now = (v) => loadAudioLevels(store({ [AUDIO_LEVEL_KEYS.music]: v, [OLD_MUSIC_KEY]: '10' })).music;
    for (const junk of ['', 'loud', 'NaN']) assert.equal(now(junk), MUSIC_DEFAULT, junk);
    assert.equal(now('250'), 100);
    assert.equal(now('-1'), 0);
    for (const v of [null, undefined, true, {}]) assert.equal(musicLevelFromOld(v), MUSIC_DEFAULT);
    const s = store();
    saveAudioLevel('music', NaN, s);
    assert.equal(loadAudioLevels(s).music, MUSIC_DEFAULT);
  });

  it('the level a click on Music brings back moves too, once; with none it is the usual level, not the top', () => {
    const s = store({ [OLD_RESTORE_KEY]: '{"effects":70,"music":64}' });
    const back = loadAudioRestore(s);
    assert.deepEqual(back, { effects: 70, music: 40 });
    saveAudioRestore(back, s);
    assert.deepEqual(loadAudioRestore(s), back);
    s.setItem(OLD_RESTORE_KEY, '{"music":1}');
    assert.deepEqual(loadAudioRestore(s), back);
    assert.deepEqual(loadAudioRestore(store({ [OLD_RESTORE_KEY]: 'x' })), {});
    assert.deepEqual(soundChannelToggle(0, undefined, MUSIC_DEFAULT), { level: 50, restore: 50 });
    assert.deepEqual(soundChannelToggle(0, 0, MUSIC_DEFAULT), { level: 50, restore: 50 });
    assert.deepEqual(soundChannelToggle(0, undefined), { level: 100, restore: 100 });
    assert.notEqual(AUDIO_RESTORE_KEY, OLD_RESTORE_KEY);
  });
});

describe('the top of the slider', () => {
  /** What a street track peaks at with the slider at `level`. */
  const street = (url, level) => {
    const own = STREET_MIX * musicTrackGain(url);
    return own * musicPeak(url) * musicRoom(musicBusGain(level), own * musicPeak(url)) * musicBusGain(level);
  };

  it('no street track passes its room at any level, and every one gets at least 4.9 dB louder', () => {
    for (const url of Object.keys(rows)) {
      let last = 0;
      for (let level = 0; level <= 100; level += 1) {
        const p = street(url, level);
        assert.ok(p <= MUSIC_PEAK_ROOM + 1e-9, `${url} at ${level}`);
        assert.ok(p >= last - 1e-9, `${url} at ${level}: never quieter further right`);
        last = p;
      }
      const gain = db(street(url, 100) / street(url, MUSIC_DEFAULT));
      assert.ok(gain >= 4.9 && gain <= db(MUSIC_TOP) + 1e-9, `${url}: ${gain}`);
    }
  });

  it('up to the middle every voice plays exactly as before', () => {
    for (const url of [...Object.keys(rows), ...CUE_TRACKS, 'nobody-measured.mp3']) {
      for (const level of [0, 1, 25, 49, 50]) assert.equal(musicRoom(musicBusGain(level), 0.6 * musicPeak(url)), 1);
    }
  });

  it('a cue follows the slider up to its room, never under what it played before, never clipping', () => {
    for (const url of [...CUE_TRACKS, 'nobody-measured.mp3']) {
      const was = 0.6 * musicPeak(url);
      const top = was * musicRoom(MUSIC_TOP, was) * MUSIC_TOP;
      assert.ok(top >= was - 1e-9 && top <= Math.max(was, MUSIC_PEAK_ROOM) + 1e-9, `${url} ${top}`);
    }
    // Esquibeth's quiet waterfall keeps its place over the street music the whole way.
    assert.equal(musicRoom(MUSIC_TOP, 0.45 * musicPeak('assets/audio/sfx/AMBIENT_WATERFALL.mp3')), 1);
  });

  it('the bus takes the wider range, the effects do not', () => {
    const gain = () => ({ gain: { value: 1, cancelScheduledValues() {}, setValueAtTime(v) { this.value = v; } }, connect() {} });
    const buses = createAudioBuses({ currentTime: 0, destination: {}, createGain: gain }, { music: 3, effects: 3 });
    assert.equal(buses.music.gain.value, 3);
    assert.equal(buses.sfx.gain.value, 1);
    buses.set({ music: 99 });
    assert.equal(buses.music.gain.value, MUSIC_TOP);
  });

  it('Classic\'s volume icon is full from the usual level up, and shows a very quiet one as sounding', () => {
    assert.equal(volumeFrame(0, MUSIC_DEFAULT, false), 0);
    assert.equal(volumeFrame(0, 35, false), 1);
    assert.equal(volumeFrame(0, 1, false), 2);
    assert.equal(volumeFrame(0, 0, false), 3);
  });

  it('every recording a cue plays by name is measured', () => {
    const files = ['public/js/quest-rooms', 'public/js/features'].flatMap((d) => readdirSync(join(root, d)).filter((f) => f.endsWith('.js')).map((f) => join(root, d, f)));
    const callers = files.filter((f) => /\bplayCue\?*\.?\(/.test(readFileSync(f, 'utf8'))).map((f) => f.split('/').pop()).sort();
    assert.deepEqual(callers, ['esquibeth.js', 'gwendolyn.js', 'location-events-feature.js', 'meditation-feature.js', 'player-verbs-mp-feature.js', 'rainbow-run.js', 'rook-attack-feature.js', 'rube-feature.js'],
      'a new cue: list its recording in tools/sound/build-music-gains.mjs CUE_TRACKS');
  });
});

/**
 * #1188 (root R6; Austin's ruling 2026-12-11): "Esquibeth's Quest carries the previous game music with
 * it, but very faintly!" The Esquibeth rooms named no music, so game.js enterScene left the last street's
 * track playing, and the room's waterfall (engine.playCue) only ducked it to 0.055 of the mix.
 *
 * Glitch: music (announce_music) and exclusive sounds stopped the ambient set (SoundMaster.as 264-277
 * ambientStop, a 1 s fade and a pause), and it came back where it stopped when the music ended
 * (onSoundComplete 612-645, ambientPlay 522-566, AMBIENT_FADE_MS 1 s); a move into a hub with no
 * ambient_hub_map row played the 'default' set (NetController.as 1843-1850), and a race or game played
 * none (no_ambient_music, location.js 2665-2668).
 *
 * Now (1) a music cue stops the street music until it ends, then the street's music comes back where
 * it stopped (js/music-cues.js); (2) a place that names no music plays the default set (FOREST_AMBIENT1-4,
 * ambient-music.js arrivalMusicFile): the quest rooms and every other scene, Mr. Block's Playroom, the
 * Back Alley, the Summer's Day Annex, the Museum of the Rook and the Paradise courses without music; a
 * neighbour's home street plays its style's home music and a race none.
 *
 * Browser part (1434x676, the report's size): start on Seldom Squish (the firebog set), start the quest
 * in Waterfall Hollow, read groddleQA.audio.state(). Failed on main: AMBIENT_FIREBOGS1 played on at mix
 * 0.055 under the waterfall. Holds the browser lock.
 * Run: node --test tests/quest-music-1188.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CUE_STREET_FADE_SEC, createCueHolds, cueStopsStreet, streetMusicStep } from '../public/js/music-cues.js?v=98389a2d';
import { HUB_DEFAULT_MUSIC, SILENT_THEME, arrivalMusicFile, resolveAmbientTheme, setAmbientMusicConfig, tracksForTheme } from '../public/js/ambient-music.js?v=54c9b180';
import { ROOM_HUBS } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const game = read('public/game.js');
const config = JSON.parse(read('public/assets/content/ambient-music.json'));
setAmbientMusicConfig(config);

let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** The body of a top-level function in game.js (from its line to the next top-level function). */
function fnBody(head) {
  const at = game.indexOf(head);
  assert.ok(at >= 0, `${head} is in game.js`);
  const next = game.slice(at + head.length).search(/\n(async )?function /);
  return game.slice(at, next < 0 ? undefined : at + head.length + next);
}

/** An engine method's body (two-space indent in the engine object). */
function methodBody(head) {
  const at = game.indexOf(head);
  assert.ok(at >= 0, `${head} is in game.js`);
  return game.slice(at, game.indexOf('\n  },', at));
}

/** The street voice through a run of cues, as syncStreetMusic steps it (js/music-cues.js). */
function streetVoice({ silent = false } = {}) {
  const holds = createCueHolds();
  const voice = { playing: true, from: 0, log: [] };
  const sync = () => {
    const step = streetMusicStep({ allowed: true, held: holds.held(), hasVoice: voice.playing, voicePlaying: voice.playing, hasList: true, silent: voice.silent ?? silent });
    if (step === 'pause') { voice.playing = false; voice.log.push('pause'); }
    if (step === 'start') { voice.playing = true; voice.log.push('start'); }
    return step;
  };
  return { holds, voice, sync };
}

describe('#1188 a music cue stops the street music and gives it back', () => {
  it('music cues stop it; a recorded effect cue does not (it ducks, as before)', () => {
    assert.equal(cueStopsStreet({}), true);
    assert.equal(cueStopsStreet({ loop: true }), true);
    assert.equal(cueStopsStreet({ effect: true }), false);
    assert.equal(CUE_STREET_FADE_SEC, 1, 'pauseMusic and ambientPlay fade 1 s (AMBIENT_FADE_MS)');
  });

  it('the street pauses when a cue is asked for and starts again when the last cue ends', () => {
    const { holds, voice, sync } = streetVoice();
    const waterfall = holds.take();
    assert.equal(sync(), 'pause');
    assert.equal(voice.playing, false);
    // Started again every 110 s (esquibeth.js tick): the new cue holds before the old one lets go.
    const again = holds.take();
    holds.release(waterfall);
    assert.equal(sync(), 'none', 'no street music between two takes of the waterfall');
    assert.equal(holds.release(again), true);
    assert.equal(holds.release(again), false, 'a hold lets go once');
    assert.equal(sync(), 'start');
    assert.deepEqual(voice.log, ['pause', 'start']);
  });

  it('a cue that never plays (a failed fetch, a hidden page) gives the street back', () => {
    const { holds, sync } = streetVoice();
    const hold = holds.take();
    assert.equal(sync(), 'pause');
    holds.release(hold);
    assert.equal(sync(), 'start');
  });

  it('not on a street with music when the cue ends (a NO_MUSIC place): nothing starts', () => {
    const { holds, voice, sync } = streetVoice();
    const hold = holds.take();
    sync();
    voice.silent = true;
    holds.release(hold);
    assert.equal(sync(), 'none');
    assert.equal(voice.playing, false);
  });

  it('muted or at Music 0 the voice stops at once, whatever holds it', () => {
    assert.equal(streetMusicStep({ allowed: false, held: true, hasVoice: true, voicePlaying: true, hasList: true, silent: false }), 'stop');
    assert.equal(streetMusicStep({ allowed: false, held: false, hasVoice: false, voicePlaying: false, hasList: true, silent: false }), 'none');
    assert.equal(streetMusicStep({ allowed: true, held: true, hasVoice: false, voicePlaying: false, hasList: true, silent: false }), 'none');
    assert.equal(streetMusicStep({ allowed: true, held: false, hasVoice: true, voicePlaying: true, hasList: true, silent: false }), 'none');
  });

  it('game.js: playCue holds from the ask and lets go at its end; the street waits and comes back with the cue fade', () => {
    const cue = methodBody('  async playCue(url, {');
    assert.ok(cue.indexOf('audio.cueHolds.take()') < cue.indexOf('await'), 'held before the cue loads');
    assert.match(cue, /const hold = cueStopsStreet\(\{ effect \}\) \? audio\.cueHolds\.take\(\) : null;/);
    assert.match(cue, /catch \{\n      letGo\(\);/);
    assert.match(cue, /if \(audioHushed\(\)\) \{\n      letGo\(\);/);
    assert.match(cue, /src\.onended = \(\) => \{\n      if \(audio\.musicblock === src\) audio\.musicblock = null;\n      if \(hold\) audio\.cueHolds\.release\(hold\);\n      applyMute\(\);/);
    const sync = fnBody('function syncStreetMusic(');
    assert.match(sync, /held: audio\.cueHolds\.held\(\),/);
    assert.match(sync, /audio\.musicResume = \{ url: voice\.url, time: voice\.time\(\) \};/);
    assert.match(sync, /if \(fade\) fadeGain\(voice\.gain\.gain, 0, fade, audio\.ctx\);/);
    // A place's set started under a cue makes no element; it starts when the cue ends.
    assert.match(fnBody('function startStreetTrack('), /if \(!streetMusicAllowed\(\) \|\| audio\.cueHolds\.held\(\)\) \{/);
    // The street track resumes where it stopped (the same url).
    assert.match(fnBody('function startStreetTrack('), /if \(audio\.musicResume\?\.url === url && audio\.musicResume\.time > 0\) \{/);
    assert.match(fnBody('function applyMute('), /const base = ambientThemeId === SILENT_THEME \|\| audio\.cueHolds\.held\(\)/);
  });

  it('every music cue goes through playCue without effect: waterfall, Gwendolyn, meditation, rook attack, Rube, Conch, loading music', () => {
    const calls = [
      ['public/js/quest-rooms/esquibeth.js', /ctx\.engine\.playCue\?\.\(`\$\{SFX\}\$\{file\}\.mp3`, \{ volume: 0\.45 \}\)/],
      ['public/js/quest-rooms/esquibeth.js', /engine\.playCue\?\.\(`\$\{SFX\}CONCH\.mp3`, \{ volume: 0\.6 \}\)/],
      ['public/js/quest-rooms/gwendolyn.js', /ctx\.engine\.playCue\?\.\(url, \{ volume: 0\.45 \}\)/],
      ['public/js/features/meditation-feature.js', /engine\.playCue\(out\.music, \{ volume: 0\.55, loop: true \}\)/],
      ['public/js/features/rook-attack-feature.js', /engine\.playCue\(ROOK_MUSIC, \{ volume: 0\.55, loop: true \}\)/],
      ['public/js/features/rube-feature.js', /engine\.playCue\?\.\(SONG, \{ volume: 0\.55 \}\)/],
      ['public/js/features/player-verbs-mp-feature.js', /engine\.playCue\('assets\/audio\/sfx\/CONCH\.mp3', \{ volume: 0\.6 \}\)/],
      ['public/game.js', /engine\.playCue\(loadingMusic, \{ loop: true, volume: 0\.5 \}\)/],
    ];
    for (const [file, re] of calls) assert.match(read(file), re, file);
    // The one effect cue: a location event's recorded sound with no catalog key.
    assert.match(read('public/js/features/location-events-feature.js'), /engine\.playCue\(url, \{ volume: 0\.5, effect: true \}\)/);
  });
});

describe('#1188 a place that names no music plays the default set', () => {
  it('arrivalMusicFile: its own music_file, else the hub default (the Forest library)', () => {
    assert.equal(arrivalMusicFile(null), HUB_DEFAULT_MUSIC);
    assert.equal(arrivalMusicFile(''), HUB_DEFAULT_MUSIC);
    assert.equal(arrivalMusicFile('  '), HUB_DEFAULT_MUSIC);
    assert.equal(arrivalMusicFile('NO_MUSIC'), 'NO_MUSIC');
    assert.equal(arrivalMusicFile('DE_EMBIGGENIFY'), 'DE_EMBIGGENIFY');
    assert.equal(config.defaultTheme, 'default');
    for (const hubName of ['', 'Rook Woods', 'Uralia', 'Groddle Forest']) {
      assert.equal(resolveAmbientTheme({ hubId: 'scene', hubName, musicFile: arrivalMusicFile(null) }), 'default', hubName);
    }
    assert.deepEqual(tracksForTheme('default').map((t) => t.split('/').pop()), ['FOREST_AMBIENT1.mp3', 'FOREST_AMBIENT2.mp3', 'FOREST_AMBIENT3.mp3', 'FOREST_AMBIENT4.mp3']);
    assert.equal(resolveAmbientTheme({ hubId: 'scene', musicFile: 'NO_MUSIC' }), SILENT_THEME);
  });

  it('every quest template hub had no ambient_hub_map row, so Glitch played the default set there', () => {
    for (const hub of [...Object.values(ROOM_HUBS), '61', '67', '69', '79', '117', '125', '132', '135']) {
      assert.equal(config.hubMap[hub], undefined, `hub ${hub}`);
    }
  });

  it('enterScene names the music of every scene; the scenes game.js draws itself name theirs', () => {
    const scene = methodBody('  enterScene(scene) {');
    assert.match(scene, /musicFile: arrivalMusicFile\(scene\.musicFile\),/);
    assert.match(scene, /\n    if \(state\.started && audio\.ctx\) setAmbientForStreet\(currentStreet\);/);
    for (const head of ['async function startFourLetterQuest(', 'function installLegalizeScene(', 'function setupRookMuseumInstance(']) {
      const body = fnBody(head);
      assert.match(body, /musicFile: arrivalMusicFile\(null\),\n {2,6}\};\n {2,4}if \(state\.started && audio\.ctx\) setAmbientForStreet\(currentStreet\);/, head);
    }
    assert.match(fnBody('function setupSummersDayAnnex('), /musicFile: arrivalMusicFile\(annex\.musicFile\),\n  \};\n  if \(state\.started && audio\.ctx\) setAmbientForStreet\(currentStreet\);/);
    const course = fnBody('function setupParadiseCourse(');
    assert.match(course, /musicFile: arrivalMusicFile\(course\.musicFile\),/);
    assert.match(course, /\n  if \(state\.started && audio\.ctx\) setAmbientForStreet\(currentStreet\);/);
    assert.doesNotMatch(course, /if \(course\.musicFile\) setAmbientForStreet/);
  });

  it('a neighbour home street plays its style\'s home music; a race plays none', () => {
    assert.match(read('public/js/features/street-furniture-feature.js'), /musicFile: homeMusicFile\(neighbour\.style\),/);
    assert.match(read('public/js/features/races-feature.js'), /hubName: '',\n[\s\S]{0,300}musicFile: 'NO_MUSIC',/);
  });

  it('the Esquibeth rooms name none of their own, so they play the default set', () => {
    const esq = read('public/js/quest-rooms/esquibeth.js');
    assert.doesNotMatch(esq, /^\s*musicFile:/m);
    assert.match(read('public/js/features/quest-instances-feature.js'), /musicFile: scene\.musicFile \?\? room\.musicFile \?\? null,/);
    // A run a street replaced (no onLeave) stops the waterfall too, or it would hold the street music.
    assert.match(esq, /clear\(ctx\) \{\n[^}]*if \(ctx\?\.data\) stopMusic\(ctx\);/);
  });
});

describe('#1188 in the browser: Waterfall Hollow at 1434x676', { skip: !chromium && 'no Playwright' }, () => {
  it('no street track plays under the waterfall; the room\'s set is the default one, held by the cue', { timeout: 32 * 60_000 }, async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    const server = await startServer({ root: join(root, 'public') });
    const chrome = await openBrowser({ label: 'quest-music-1188', waitMs: 30 * 60_000 });
    try {
      const ctx = await chrome.browser.newContext({ viewport: { width: 1434, height: 676 } });
      await ctx.addInitScript(() => { try { localStorage.setItem('groddle.audio.muted', '0'); } catch { /* */ } });
      const p = await ctx.newPage();
      const base = `http://127.0.0.1:${server.address().port}`;
      await p.goto(`${base}/play/?autostart=1&fresh=1&resetgame=1&questfx=0&streetdemo=GLI57G8I2HI1CSO`
        + '&questdemo=last_pilgrimage_of_esquibeth&esqstage=waterfall_04_wider');
      await p.waitForFunction(() => /Waterfall Hollow/.test(document.getElementById('street-name')?.textContent || ''), null, { timeout: 60_000 });
      await p.mouse.click(700, 400); // a gesture, as a player's first click
      await p.waitForFunction(() => window.groddleQA.audio.state().cueHolds > 0, null, { timeout: 20_000 });
      await p.waitForTimeout(2500); // the 1 s fades settle
      const s = await p.evaluate(() => window.groddleQA.audio.state());
      assert.equal(s.ctx, 'running', 'audio running');
      const audible = s.trackPlaying && (s.trackMix ?? 0) > 0;
      assert.equal(audible, false, `street track ${s.track} (${s.theme}) still plays at mix ${s.trackMix} inside the room`);
      assert.equal(s.trackElement, false, 'no street element under the waterfall');
      assert.equal(s.theme, 'default', 'the room\'s set is Glitch\'s default (Forest) set');
      assert.ok(!/FIREBOGS/.test(s.track || ''), `the street's track does not carry in (${s.track})`);
      await ctx.close();
    } finally {
      await chrome.close();
      await server.stop();
    }
  });
});

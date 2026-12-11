/**
 * #1025: inside Le Voyage Violet the remake keeps playing the street's music (Groddle Meadow's
 * forest set). Glitch played the room's own music_file, PURPLE_LOCATION (inc_data_sounds.js 175,
 * 1321639889-ZeGroupTheme.mp3, 84 s; we have it: assets/audio/sfx/PURPLE_LOCATION.mp3), looped
 * (location.js 481-482 announce_music(music_file, 999); SoundMaster.as 264-278 stops the ambient set),
 * and stopped it with a 1 s fade on leaving (location.js 981-982). The 2012 footage QWUQi4st5r0 has
 * ZeGroupTheme from 0 s at the Voyage's loading card, in step through 78 s, then looping.
 * Leaving: the street's music returns with Glitch's 1 s fade (game.js setAmbientForStreet).
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { fakePixi, FakeEl } from './fake-scene.js';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=cf2b304f';
import * as feature from '../public/js/features/purple-journey-feature.js?v=168618b4';
import * as ambient from '../public/js/ambient-music.js?v=54c9b180';

const SPIKE = join(import.meta.dirname, '..');
// The research checkout beside the game (a lane worktree elsewhere finds it under ~/Documents).
const GSJS = [join(SPIKE, '../glitch-GameServerJS'), join(homedir(), 'Documents/glitch-audit/glitch-GameServerJS')].find((p) => existsSync(p));

describe('#1025 Le Voyage Violet plays its own music', () => {
  const saved = {};
  let mods;
  before(async () => {
    saved.PIXI = globalThis.PIXI;
    saved.document = globalThis.document;
    globalThis.PIXI = fakePixi;
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
    await loadContentCatalogsFromDir(join(SPIKE, 'public/assets/content'));
    mods = { feature, ambient };
    mods.ambient.setAmbientMusicConfig(JSON.parse(readFileSync(join(SPIKE, 'public/assets/content/ambient-music.json'), 'utf8')));
  });
  after(() => {
    globalThis.PIXI = saved.PIXI;
    globalThis.document = saved.document;
  });

  it('Glitch: PURPLE_LOCATION is ZeGroupTheme, and a location music_file loops on entry', (t) => {
    if (!GSJS) return t.skip('no GameServerJS checkout');
    assert.match(readFileSync(join(GSJS, 'inc_data_sounds.js'), 'utf8'), /'PURPLE_LOCATION' : 'http:\/\/c2\.glitch\.bz\/sounds\/2011-11\/1321639889-ZeGroupTheme\.mp3'/);
    assert.match(readFileSync(join(GSJS, 'locations/location.js'), 'utf8'), /pc\.announce_music\(this\.geometry\.music_file, 999\)/);
    assert.match(readFileSync(join(GSJS, 'locations/location.js'), 'utf8'), /pc\.announce_music_stop\(this\.geometry\.music_file, 1\)/);
  });

  it('the recovered file is in the game', () => {
    assert.ok(existsSync(join(SPIKE, 'public/assets/audio/sfx/PURPLE_LOCATION.mp3')), 'the file is recovered');
  });

  it('leaving a place with its own music fades it out over 1 s (location.js 981-982)', () => {
    const game = readFileSync(join(SPIKE, 'public/game.js'), 'utf8');
    assert.match(game, /const LOCATION_MUSIC_STOP_FADE_SEC = 1;/);
    assert.match(game, /String\(ambientThemeId\)\.startsWith\('street:'\) && ambientThemeId !== theme \? LOCATION_MUSIC_STOP_FADE_SEC/);
  });

  it('entering the Voyage from Groddle Meadow switches the music to PURPLE_LOCATION', () => {
    const { feature, ambient } = mods;
    feature.purpleJourneyFeature._reset();
    const scenes = [];
    const buffs = new Set();
    const engine = {
      PIXI: globalThis.PIXI, started: true, inv: {}, pc: { mood: 50, moodMax: 100 }, player: { x: 500, y: 400 },
      streetTsid: 'LHV_PRESTNASH', unlockedAchievements: [],
      hasBuff: (id) => buffs.has(id), applyBuff: (id) => (buffs.add(id), { ok: true }), removeBuff: (id) => buffs.delete(id),
      enterScene: (s) => scenes.push(s), stopFollowing() {}, closeMap() {}, save() {}, setData() {}, pushActivity() {}, toast() {},
      playSound() {}, achievement() {}, param: () => null, homeContext: () => ({ inHome: false }), transientInstance: () => false, busy: () => false,
    };
    try { feature.enterVoyage(engine); } catch (e) { if (!scenes.length) throw e; }
    assert.equal(scenes.length, 1, 'enterVoyage entered a scene');
    const scene = scenes[0];
    // game.js engine.enterScene 17201-17216: only a scene with a musicFile changes the street music;
    // without one, the street's (here Groddle Meadow's forest set) carries on.
    assert.equal(scene.musicFile, 'PURPLE_LOCATION', 'the Voyage names its music_file');
    const theme = ambient.resolveAmbientTheme({ hubId: 'scene', hubName: scene.hubName || '', musicFile: scene.musicFile });
    assert.notEqual(theme, ambient.resolveAmbientTheme({ hubName: 'Groddle Meadow' }), 'not the Meadow theme');
    assert.deepEqual(ambient.tracksForTheme(theme), ['assets/audio/sfx/PURPLE_LOCATION.mp3']);
  });
});

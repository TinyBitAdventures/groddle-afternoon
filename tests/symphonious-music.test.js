/**
 * Symphonious Maximus's music and star notes (report #787): the street plays
 * MUSICAL_PARTY_SPACE_URALIA (GSJS inc_data_sounds.js 138), each Star-Jingler
 * has a note of its own (the toy_star items fix one note per star), and the
 * three big stars play the "large star variations" Uralia_Big_Star_1-3.
 * Data: js/symphonious-maximus.js, tools/build-symphonious-maximus.mjs;
 * runtime: features/symphonious-maximus-feature.js.
 * Run: node --test tests/symphonious-music.test.js
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setAmbientMusicConfig, resolveAmbientTheme, tracksForTheme, ambientPlaylist } from '../public/js/ambient-music.js?v=51b27b38';
import { SOUND_ALIASES, SOUND_FILES } from '../public/js/sound-keys.js?v=8bbe5a04';
import { BIG_STARS, FOOTAGE_NOTES, STARS, SYMPHONIOUS_MUSIC, SYMPHONIOUS_TSID, touchesStar } from '../public/js/symphonious-maximus.js?v=3c61f67b';
import { symphoniousMaximusFeature } from '../public/js/features/symphonious-maximus-feature.js?v=5ce5df18';

/** A stand-in PIXI for js/textures.js: every object takes any property and call (sprites are made, never drawn). */
function stub() {
  return new Proxy(function () {}, {
    get(o, k) {
      if (k === 'then') return undefined;
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () {};
      if (typeof k === 'symbol') return o[k];
      if (!(k in o)) o[k] = stub();
      return o[k];
    },
    set(o, k, v) {
      o[k] = v;
      return true;
    },
    apply: () => stub(),
    construct: (o, args) => {
      const s = stub();
      const a = args[0];
      if (a && typeof a === 'object') for (const k of Object.keys(a)) s[k] = a[k];
      return s;
    },
  });
}
globalThis.PIXI ||= stub();
globalThis.Image ||= class { addEventListener() {} };
globalThis.document ||= { createElement: () => stub() };

const spike = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(spike, 'public');
const sym = JSON.parse(readFileSync(join(pub, `assets/streets/${SYMPHONIOUS_TSID}.json`), 'utf8'));
const catalog = JSON.parse(readFileSync(join(pub, 'assets/content/sound-keys.json'), 'utf8')).keys;
const zipMap = JSON.parse(readFileSync(join(spike, 'tools/sound/sounds-zip-map.json'), 'utf8'));
const md5 = (p) => createHash('md5').update(readFileSync(p)).digest('hex');
const fileOf = (key) => SOUND_FILES[key] || SOUND_FILES[SOUND_ALIASES[key]];
const noteNo = (key) => Number(String(key).match(/_(\d+)$/)?.[1]);

before(() => setAmbientMusicConfig(JSON.parse(readFileSync(join(pub, 'assets/content/ambient-music.json'), 'utf8'))));

describe('Symphonious Maximus music', () => {
  it('names MUSICAL_PARTY_SPACE_URALIA as its music_file and loops that recording', () => {
    assert.equal(SYMPHONIOUS_MUSIC, 'MUSICAL_PARTY_SPACE_URALIA');
    assert.equal(sym.musicFile, 'MUSICAL_PARTY_SPACE_URALIA');
    const theme = resolveAmbientTheme(sym);
    assert.equal(theme, 'street:MUSICAL_PARTY_SPACE_URALIA');
    const file = fileOf('MUSICAL_PARTY_SPACE_URALIA');
    assert.equal(file, 'assets/audio/sfx/HOME_STREET_URALIA.mp3', 'the music_map file both keys name');
    assert.ok(existsSync(join(pub, file)));
    assert.deepEqual(tracksForTheme(theme), [file]);
    assert.deepEqual(ambientPlaylist(theme, { hubId: sym.hubId }), { tracks: [file], start: 0, loop: true });
    assert.equal(catalog.MUSICAL_PARTY_SPACE_URALIA.url, 'http://c2.glitch.bz/sounds/2012-07/1341949924-Musical_Party_Space_Uralia_1.3_plus_3db.mp3');
    assert.match(sym.why.music, /7SzDOzodeDQ/);
  });
});

describe('Star-Jingler notes', () => {
  it('every star has its own fixed note from the star note sets, each a shipped file', () => {
    assert.equal(sym.starJinglers.stars.length, 48);
    for (const s of sym.starJinglers.stars) {
      // The wm_ notes are the island stars report #824's footage hears (tests/symphonious-footage.test.js).
      assert.match(s.sound, /^((BIG|LITTLE)_STAR_\d+|WM_[A-G]\d)$/, s.id);
      assert.ok(SOUND_FILES[s.sound] && existsSync(join(pub, SOUND_FILES[s.sound])), `${s.id} ${s.sound}`);
      assert.equal(catalog[s.sound].origin, 'sounds-zip', s.sound);
    }
    const notes = new Set(sym.starJinglers.stars.map((s) => s.sound));
    assert.ok(notes.size >= 15, `${notes.size} different notes`);
    assert.deepEqual(sym.starJinglers.stars.map((s) => s.sound), STARS.map((s) => s.sound), 'street JSON from the module');
  });

  it('plays like an instrument: each row climbs left to right, the grid climbs with height, the tree stars are chords', () => {
    const rows = new Map();
    for (const s of STARS) (rows.get(s.where) || rows.set(s.where, []).get(s.where)).push(s);
    for (const [where, row] of rows) {
      // Report #824: the footage shows what the teal and first yellow islands play (the teal row does not
      // climb: e2 c3 a2 e3), so the climbing runs (ours) are only for the rows it never reaches.
      if (where === 'grid' || FOOTAGE_NOTES[where]) continue;
      const xs = [...row].sort((a, b) => a.x - b.x).map((s) => noteNo(s.sound));
      for (let i = 1; i < xs.length; i += 1) assert.ok(xs[i] > xs[i - 1], `${where}: ${xs}`);
    }
    const grid = rows.get('grid');
    for (const a of grid) for (const b of grid) if (a.y > b.y) assert.ok(noteNo(a.sound) < noteNo(b.sound), 'higher grid stars are higher notes');
    assert.ok(grid.every((s) => s.sound.startsWith('LITTLE_STAR_')));
    assert.ok(rows.get('mushroom trees').every((s) => s.sound.startsWith('BIG_STAR_')));
    // The video's notes at the trees (BIG_STAR_4, 5, 6, 11) and in the grid (LITTLE_STAR_7 at the bottom, 13, 17) are all there.
    const all = new Set(STARS.map((s) => s.sound));
    for (const k of ['BIG_STAR_4', 'BIG_STAR_5', 'BIG_STAR_6', 'BIG_STAR_11', 'LITTLE_STAR_7', 'LITTLE_STAR_13', 'LITTLE_STAR_17']) assert.ok(all.has(k), k);
  });

  it('the big stars play Uralia_Big_Star variations (forum 29544: large star variations 1, 2, 3), byte for byte', () => {
    // Report #824's footage hears the middle star play 2.2 (it was 1.3, ours); the outer two keep theirs.
    assert.deepEqual(BIG_STARS.map((s) => s.sound), ['URALIA_BIG_STAR_2', 'URALIA_BIG_STAR_2', 'URALIA_BIG_STAR_3']);
    assert.deepEqual(sym.starJinglers.bigStars.map((s) => s.sound), BIG_STARS.map((s) => s.sound));
    const zips = { URALIA_BIG_STAR_1: '1341949648-Uralia_Big_Star_1.3.mp3', URALIA_BIG_STAR_2: '1342110498-Uralia_Big_Star_2.2.mp3', URALIA_BIG_STAR_3: '1342036246-Uralia_Big_Star_3.1.mp3' };
    for (const [key, zip] of Object.entries(zips)) {
      const row = zipMap.files.find((r) => r.key === key);
      assert.ok(row, `${key} ships (no longer held)`);
      assert.equal(row.zip, zip);
      assert.ok(!zipMap.held.some((r) => r.key === key), key);
      assert.equal(SOUND_FILES[key], `assets/audio/sfx/${key}.mp3`);
      assert.equal(md5(join(pub, SOUND_FILES[key])), row.md5, key);
      assert.equal(catalog[key].origin, 'sounds-zip');
      assert.equal(catalog[key].zipFile, zip);
      assert.match(catalog[key].moment, /Symphonious Maximus/);
    }
  });
});

describe('feature: touching stars', () => {
  function engine(extra = {}) {
    const played = [];
    const data = {};
    const slot = {};
    class Sprite {
      constructor() { this.anchor = { set() {} }; this.visible = true; this.alpha = 1; }
      destroy() { this.destroyed = true; }
    }
    const layer = { addChild() {} };
    return {
      played,
      data,
      PIXI: { Sprite, Graphics: class { circle() { return this; } fill() { return this; } destroy() {} } },
      entityLayer: layer,
      player: { x: -9999, y: -9999 },
      param: () => null,
      streetSlot: () => slot,
      setData: (k, v) => { data[k] = v; },
      playSound: (key, opts) => played.push({ key, opts }),
      transientInstance: () => false,
      homeContext: () => ({ inHome: false }),
      decoViews: new Map(),
      query: () => null,
      ...extra,
    };
  }
  const feetUnder = (s) => ({ x: s.x, y: s.y + 21 + 60 });

  it('two different stars give two different notes', () => {
    const e = engine();
    symphoniousMaximusFeature.onStreetEnter(sym, e);
    const [a, b] = [sym.starJinglers.stars[0], sym.starJinglers.stars.find((s) => s.where === 'mushroom trees')];
    assert.notEqual(a.sound, b.sound);
    Object.assign(e.player, feetUnder(a));
    symphoniousMaximusFeature.onTick(16, 0, e);
    e.player.x = -9999;
    symphoniousMaximusFeature.onTick(16, 0, e);
    Object.assign(e.player, feetUnder(b));
    symphoniousMaximusFeature.onTick(16, 0, e);
    assert.deepEqual(e.played.map((p) => p.key), [a.sound, b.sound]);
    symphoniousMaximusFeature.onStreetClear();
  });

  it('a big star plays its variation', () => {
    const e = engine();
    symphoniousMaximusFeature.onStreetEnter(sym, e);
    const big = sym.starJinglers.bigStars[1];
    assert.equal(touchesStar(big, big.x, big.y + 100), true, 'its box is its drawn size');
    Object.assign(e.player, { x: big.x, y: big.y + 100 });
    symphoniousMaximusFeature.onTick(16, 0, e);
    assert.deepEqual(e.played.map((p) => p.key), [big.sound]);
    symphoniousMaximusFeature.onStreetClear();
  });

  it('online: another player touching a star plays its note here too (announce_sound_to_all)', () => {
    const others = [{ id: 7, x: -9999, y: -9999 }];
    const e = engine({ query: (name) => (name === 'minimapPlayers' ? others : null) });
    symphoniousMaximusFeature.onStreetEnter(sym, e);
    const s = sym.starJinglers.stars[5];
    Object.assign(others[0], feetUnder(s));
    symphoniousMaximusFeature.onTick(16, 0, e);
    symphoniousMaximusFeature.onTick(16, 0, e);
    assert.deepEqual(e.played.map((p) => p.key), [s.sound], 'once per touch');
    assert.ok(e.streetSlot().glowing[s.id], 'and it glows, as setAndBroadcastState showed everyone');
    symphoniousMaximusFeature.onStreetEnter(sym, e);
    assert.equal(e.data.symphoniousRemoteTouches, 1);
    assert.equal(e.data.symphoniousTouches, 3, 'the page\'s own touches from the tests above');
    symphoniousMaximusFeature.onStreetClear();
  });
});

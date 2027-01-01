import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as kit from '../public/js/quest-rooms/kit.js?v=0d14570e';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mod = await import('../public/js/quest-rooms/esquibeth.js?v=fe9704a8');

// Avatar reach (game.js physics): jump 9.6 px/frame against 0.42 gravity peaks near 110 px
// and carries about 200 px at run speed 4.4; keep margins.
const RISE = 95;

describe('The Last Pilgrimage of Esquibeth (esquibeth)', () => {
  it('keeps the source quests, locations and texts', () => {
    assert.equal(mod.MAIN, 'last_pilgrimage_of_esquibeth');
    assert.equal(mod.REMINISCE, 'last_pilgrimage_of_esquibeth_reminisce');
    assert.deepEqual(mod.STAGES, ['waterfall_01', 'waterfall_02', 'waterfall_03', 'waterfall_04_wider']);
    assert.deepEqual(Object.values(mod.STAGE_TSIDS), ['LIFQUHITQ583FKK', 'LIFR2OEUQ5832LQ', 'LIFR7REVQ583H6Q', 'LIFVOTC3H593H7H']);
    assert.deepEqual(Object.values(mod.STAGE_LABELS), ['Eastern Grotto', 'Western Grotto', 'Waterfall Climb', 'Waterfall Hollow']);
    const gsjs = join(root, '..', 'glitch-GameServerJS');
    if (existsSync(gsjs)) {
      const q1 = readFileSync(join(gsjs, 'quests/last_pilgrimage_of_esquibeth.js'), 'utf8');
      for (const tsid of Object.values(mod.STAGE_TSIDS)) assert.ok(q1.includes(tsid), tsid);
      assert.ok(q1.includes('"got_conch"'));
      const loc = readFileSync(join(gsjs, 'locations/location.js'), 'utf8');
      assert.ok(loc.includes(mod.LINES.endVog), 'end vog text');
      assert.ok(loc.includes('apiSetTimer("announce_vog_fade", 5000'), '5 s end vog');
      const rem = readFileSync(join(gsjs, 'quests/last_pilgrimage_of_esquibeth_reminisce.js'), 'utf8');
      assert.ok(rem.includes('4*60*60'), 'reminisce waits 4 hours');
      assert.equal(mod.REMINISCE_WAIT_HOURS, 4);
      const conch = readFileSync(join(gsjs, 'items/conch.js'), 'utf8');
      assert.ok(conch.includes('"music_duration"\t: "45000"'));
      assert.ok(conch.includes('var xpAmt = 1000;') && conch.includes('var favorAmt = 150;'));
      assert.ok(conch.includes("available_quests = ['last_pilgrimage_of_esquibeth_reminisce']"));
    }
    assert.equal(mod.CONCH.musicMs, 45_000);
    assert.equal(mod.CONCH.blowXp, 1000);
    assert.equal(mod.CONCH.blowFavor, 150);
    assert.equal(mod.DANCE_MS, Math.round((384 / 30) * 1000));
    // G310: the narration is remake copy; the sound warning is the CC0 overlay's.
    assert.equal(mod.LINES.intro.length, 2);
    assert.equal(mod.LINES.found(1, 3), 'Notes: 1 / 3');
    for (const gone of ['great uncertainty', 'drifting apart', 'Elevenness', 'final hope', 'Found 1 of']) assert.ok(!JSON.stringify(mod.LINES).includes(gone) && !mod.LINES.found(1, 3).includes(gone), gone);
    assert.equal(mod.room.durationMs, 0, 'the 5 * 60 is an exit delay, not a clock');
    // onStarted questInstanceLocation(..., 5*60): "Are you stuck?" after five minutes.
    assert.equal(mod.EXIT_PROMPT_MS, 300_000);
    assert.equal(mod.room.exitPromptMs, 300_000);
  });

  it('builds the song from the three recorded phrases', () => {
    assert.deepEqual(mod.NOTE_COUNTS, { waterfall_01: 3, waterfall_02: 4, waterfall_03: 5 });
    assert.deepEqual(mod.SONGS.waterfall_01, [1, 1, 2, 3]);
    assert.deepEqual(mod.SONGS.waterfall_02, [1, 1, 2, 3, 3, 1, 4]);
    assert.deepEqual(mod.SONGS.waterfall_03, [1, 1, 2, 3, 3, 1, 4, 4, 5, 4, 3]);
    assert.equal(mod.SONG_BEATS_MS.length, mod.SONGS.waterfall_03.length);
    // E E G D | D E C | C A C D on the five recovered bells (report 803).
    assert.deepEqual(mod.SONGS.waterfall_03.map((n) => mod.BELLS[n].slice(3, 4)).join(' '), 'E E G D D E C C A C D');
    for (const stage of ['waterfall_01', 'waterfall_02', 'waterfall_03']) {
      // Every note of a song is one you can find in that location.
      const found = new Set(mod.stageLayout(stage).notes.map((n) => n.n));
      assert.equal(found.size, mod.NOTE_COUNTS[stage]);
      for (const n of mod.SONGS[stage]) assert.ok(found.has(n), `${stage} note ${n}`);
      // The glyph carves one socket per note found there, marked for that note.
      assert.deepEqual(Object.keys(mod.glyphPlacement(stage).sockets).map(Number).sort(), [...found].sort());
    }
    for (const key of Object.values(mod.BELLS)) assert.ok(existsSync(join(root, 'public/assets/audio/sfx', `${key}.mp3`)), key);
  });

  it('checks the song note by note and starts over on a wrong note', () => {
    const song = mod.SONGS.waterfall_02;
    let s = { entered: [] };
    for (const [i, n] of song.entries()) {
      s = mod.songStep(song, s.entered, n);
      assert.ok(s.ok);
      assert.equal(s.done, i === song.length - 1);
    }
    s = mod.songStep(song, [1, 1], 4);
    assert.deepEqual(s, { ok: false, done: false, entered: [] });
    assert.equal(mod.nextStage('waterfall_01'), 'waterfall_02');
    assert.equal(mod.nextStage('waterfall_04_wider'), null);
  });

  it('pays the Conch tune like items/conch.js', () => {
    const now = Date.UTC(2026, 0, 1);
    assert.equal(mod.conchPlayReward(0, now).xp, 50);
    assert.equal(mod.conchPlayReward(now - 32 * 86400_000, now).xp, 100);
    assert.equal(mod.conchPlayReward(now - 5 * 3600_000, now, false).xp, 10);
    assert.equal(mod.conchPlayReward(now - 5 * 3600_000, now, true).xp, 0);
    assert.equal(mod.conchPlayReward(now - 60_000, now).msg, 'Good stuff, but play it too much and it gets stale, you know?');
  });

  it('keeps what you click within the visible band above the floor', () => {
    for (const stage of ['waterfall_01', 'waterfall_02', 'waterfall_03']) {
      const L = mod.stageLayout(stage);
      // The camera keeps about 370 px above the floor in view (1280 x 800): sockets and the staff stay well inside.
      const P = mod.glyphPlacement(stage);
      for (const [n, at] of Object.entries(P.sockets)) {
        const up = L.glyph.y - at.y;
        assert.ok(up >= 60 && up <= 220, `${stage} socket ${n} ${up}`);
      }
      // The measured grottos' staffs stand where the pictures have them (the Western one 250 px over the floor).
      assert.ok(L.glyph.y - P.staff.y <= (L.measured ? 280 : 260), `${stage} staff`);
      // The song's marks are on the staff.
      assert.equal(P.marks.length, mod.SONGS[stage].length);
    }
  });

  it('walks the Hollow from the arrival to the pedestal and the light', () => {
    const f = mod.HOLLOW.floor;
    for (let i = 1; i < f.length; i++) {
      assert.ok(f[i][0] > f[i - 1][0]);
      // Slopes, not steps: no segment climbs more than a jump in a short run.
      const rise = f[i - 1][1] - f[i][1];
      assert.ok(rise <= RISE || f[i][0] - f[i - 1][0] >= rise * 0.5, `segment ${i}`);
    }
    const at = (x) => {
      for (let i = 1; i < f.length; i++) {
        if (x >= f[i - 1][0] && x <= f[i][0]) return f[i - 1][1] + ((x - f[i - 1][0]) / (f[i][0] - f[i - 1][0])) * (f[i][1] - f[i - 1][1]);
      }
      return null;
    };
    assert.equal(at(mod.HOLLOW.spawn.x), mod.HOLLOW.spawn.y);
    assert.ok(Math.abs(at(mod.HOLLOW.pedestal.x) - mod.HOLLOW.pedestal.floor) < 6, 'pedestal stands on the floor');
    assert.ok(at(mod.HOLLOW.exit.x1 + 40) != null, 'exit on the floor');
    assert.ok(mod.HOLLOW.revealX < mod.HOLLOW.pedestal.x && mod.HOLLOW.revealX > mod.OWN_OVERLAYS.end.x * mod.HOLLOW.scale);
    const plats = mod.stagePlatforms(kit, 'waterfall_04_wider');
    assert.equal(plats.length, f.length - 1);
  });

  it('ships the recovered art and the room contract', () => {
    const art = join(root, 'public/assets/sprites/quest-rooms/esquibeth');
    for (const name of ['hollow.webp', 'hollow_grendaline.webp', 'conch_decoy.webp', 'button_in.webp', 'ghost_appear.webp', 'ghost_idle.webp', 'ghost_disappear.webp',
      ...[1, 2, 3, 4, 5].flatMap((n) => [`ghost_note${n}.webp`, `note${n}_1.webp`, `note${n}_right.webp`, `note${n}_wrong.webp`])]) {
      assert.ok(existsSync(join(art, name)), name);
    }
    assert.ok(existsSync(join(root, 'public/assets/sprites/icons/conch.webp')));
    assert.equal(mod.room.id, 'esquibeth');
    assert.equal(mod.room.firstStage, 'waterfall_01');
    assert.equal(mod.room.stageLabel('waterfall_03'), 'Waterfall Climb');
    assert.deepEqual(mod.room.itemClasses, ['conch']);
    for (const fn of ['build', 'enter', 'tick', 'objective', 'onLeave', 'publish', 'autoplay', 'itemVerbs', 'runItemVerb']) {
      assert.equal(typeof mod.room[fn], 'function', fn);
    }
    assert.equal(mod.CONCH_ITEM.baseCost, 700);
  });

  it('I1109: plays Tiny Speck\'s own Esquibeth overlays where the pictures have them, and frees the big ones', () => {
    const rows = JSON.parse(readFileSync(join(root, 'public/assets/sprites/overlays/overlays-more.json'), 'utf8'));
    const o = mod.OWN_OVERLAYS;
    const fla = { esquibeth_start_overlay: 'esquibeth_start_overlay', Esquibeth_End_Overlay: 'Esquibeth_End_Overlay', esquibeth_note_collect: 'esquibeth_note_collect', esquibeth_playback_notes: 'npc_esquibeth_playbackABC' };
    for (const { key } of Object.values(o)) assert.equal(rows[key]?.src, `glitch-overlays/${fla[key]}.fla`, key);
    // The start: stage 587 x 562 with its corner at 3136, 278 in the pictures; two passes.
    const start = rows[o.start.key];
    assert.deepEqual([o.start.x - start.stage[0] / 2, o.start.y - start.stage[1]], [3136, 278]);
    assert.equal(o.start.durationMs, Math.round(((start.frames * 2 - 1) * 1000 * 2) / 30));
    // The end: stage 373 x 215 with its corner at 454, 316 of the 1700 x 700 picture, once through.
    const end = rows[o.end.key];
    assert.deepEqual([o.end.x - end.stage[0] / 2, o.end.y - end.stage[1], o.end.stageW], [454, 316, end.stage[0]]);
    assert.ok(Math.abs(mod.DANCE_MS - (end.frames / end.fps) * 1000) < 100);
    for (const row of [start, end]) {
      assert.equal(row.track.length, row.frames);
      assert.ok(row.cell[0] < 220 && row.cell[1] < 200, 'cut close round her');
      for (const [x, y] of row.track) assert.ok(x > -40 && y > -40 && x < row.stage[0] && y < row.stage[1]);
    }
    assert.deepEqual(Object.keys(rows[o.notes.key].states), ['note1', 'note2', 'note3', 'note4', 'note5']);
    const src = readFileSync(join(root, 'public/js/quest-rooms/esquibeth.js'), 'utf8');
    assert.match(src, /finally \{\s*ctx\.setData\('esqOverlay', ''\);\s*sheet\.release\(\);/);
    assert.ok(existsSync(join(root, 'public', src.match(/SOUND_ICONS = '([^']+)'/)[1])), 'the sound icons ship');
  });

  it('I1109: the camera leans to her finale only where the view does not hold it', () => {
    assert.equal(mod.endLook(311, 1700), 0, 'a wide view already shows her');
    const x = 311 + mod.endLook(311, 408);
    assert.equal(x + 204, mod.END_RIGHT_X, "her far side is at a phone view's right edge");
    assert.ok(x - 204 < 454 * mod.HOLLOW.scale + 100, 'and her last step is still in it');
    assert.equal(mod.endLook(1000, 408), 0, 'a player who walked over is left alone');
    // The start walk goes left of you: a phone leans as far as keeps you on screen, a wide view not at all.
    assert.equal(mod.startLook(3725, 408), -144);
    assert.ok(mod.startLook(3725, 1200) === 0);
    assert.ok(mod.startLook(3200, 408) === 0, 'once you have run after her it is over');
  });

  it('I1109: her poses for our notes 4 and 5 are the item\'s note5 and note4; the song stays as report 803 has it', () => {
    assert.deepEqual(mod.GHOST_POSE, { 1: 'note1', 2: 'note2', 3: 'note3', 4: 'note5', 5: 'note4' });
    assert.deepEqual([...mod.SONGS.waterfall_03], [1, 1, 2, 3, 3, 1, 4, 4, 5, 4, 3]);
    assert.ok(mod.POSE_LEAD_MS < mod.SONG_BEATS.waterfall_03[1], 'a pose starts after the note before it');
  });

  it("plays the playback overlay's own melody take for the ghost", async () => {
    const { SOUND_FILES, SOUND_CATEGORIES } = await import('../public/js/sound-keys.js?v=205d42d6');
    const catalog = JSON.parse(readFileSync(join(root, 'public/assets/content/sound-keys.json'), 'utf8')).keys;
    // DOMSoundItem externalFileSize in glitch-overlays/npc_esquibeth_playback*.fla.
    const takes = {
      waterfall_01: ['ESQUIBETH_PLAYBACK_A', 'npc_esquibeth_playbackA.fla', 104414],
      waterfall_02: ['ESQUIBETH_PLAYBACK_AB', 'npc_esquibeth_playbackAB.fla', 142297],
      waterfall_03: ['ESQUIBETH_PLAYBACK_ABC', 'npc_esquibeth_playbackABC.fla', 215622],
    };
    assert.deepEqual(Object.keys(mod.PLAYBACK_SOUNDS), mod.STAGES.slice(0, 3));
    for (const [stage, [key, fla, bytes]] of Object.entries(takes)) {
      assert.equal(mod.PLAYBACK_SOUNDS[stage], key);
      assert.equal(SOUND_FILES[key], `assets/audio/sfx/${key}.mp3`);
      assert.equal(SOUND_CATEGORIES[key], 'music');
      assert.equal(catalog[key].origin, 'overlay-fla');
      assert.ok(catalog[key].overlaySource.startsWith(`glitch-overlays/${fla} LIBRARY/`), key);
      assert.equal(readFileSync(join(root, 'public', SOUND_FILES[key])).length, bytes, key);
    }
    assert.equal(mod.PLAYBACK_LEAD_MS, 30);
    const src = readFileSync(join(root, 'public/js/quest-rooms/esquibeth.js'), 'utf8');
    // The take carries the song; separate bells only when it cannot load.
    assert.match(src, /if \(recorded\) d\.playbackHandle = ctx\.sound\(melody/);
    assert.match(src, /if \(!recorded\) ctx\.sound\(BELLS\[n\]/);
    assert.match(src, /preloadSounds\?\.\(\[PLAYBACK_SOUNDS\[stage\]\]\)/);
    // music_map WATERFALL_MELODY is an earlier take that neither recording plays.
    assert.doesNotMatch(src, /sound\('WATERFALL_MELODY'/);
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    assert.match(game, /preloadSounds: \(keys\) =>/);
  });

  it('offers Blow once after part 1, and Play otherwise', () => {
    const clouds = [];
    const mem = {};
    const pc = { xp: 0, imagination: 0, mood: 10, energy: 50, giantFavor: { grendaline: 0 } };
    const engine = {
      pc,
      player: { x: 0, y: 0 },
      questState: { completed: [] },
      pushActivity() {},
      updateHud() {},
      floatText() {},
      showMusicblockFx: (...a) => clouds.push(a),
    };
    const wctx = { engine, questMemory: () => mem, save() {} };
    assert.deepEqual(mod.room.itemVerbs(wctx, 'conch').map((v) => v.id), ['conch_play']);
    engine.questState.completed.push(mod.MAIN);
    assert.deepEqual(mod.room.itemVerbs(wctx, 'conch').map((v) => v.id), ['conch_blow']);
    assert.equal(mod.room.runItemVerb(wctx, 'conch', 'conch_blow'), true);
    assert.equal(pc.xp, 1000);
    assert.equal(pc.giantFavor.grendaline, 150);
    assert.deepEqual(mod.room.itemVerbs(wctx, 'conch').map((v) => v.id), ['conch_play']);
    assert.equal(mod.room.runItemVerb(wctx, 'conch', 'conch_blow'), false);
    assert.equal(mod.room.runItemVerb(wctx, 'conch', 'conch_play'), true);
    assert.equal(pc.mood, 12);
    assert.equal(pc.energy, 48);
    // I1009: the Conch and its notes for 45 s (and the cloud for the others, game.js showMusicblockFx), once a use.
    assert.deepEqual(clouds, [['conch', { durationMs: 45_000 }], ['conch', { durationMs: 45_000 }]]);
  });
});

describe('Esquibeth: skies and rubble from the pictures', () => {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  it('the Climb stands under a magenta pink sky that turns to peach low down', async () => {
    const { LAYOUT } = await import('../public/js/quest-rooms/esquibeth-climb-art.js?v=6a7260b0');
    const [top, low] = LAYOUT.sky.map((c) => rgb(c.startsWith('#') ? c : `#${c}`));
    assert.ok(top[0] > 220 && top[2] > 220 && top[1] < 190, `top ${top}`);
    assert.ok(low[0] > 235 && low[1] > 210 && low[2] < 180, `low ${low}`);
  });
  it('the rubble of the Hollow is Alakol pieces tinted the Snaps\' lavender (G962, snap 93906)', () => {
    const src = readFileSync(join(root, 'public/js/quest-rooms/esquibeth.js'), 'utf8');
    for (const [name, w, h] of mod.BASALT.rubble) {
      assert.ok(existsSync(join(root, `public/assets/decos/groddle/${name}.webp`)), name);
      assert.ok(w > 0 && h > 0, name);
    }
    const c = mod.BASALT.tint;
    for (const [at, want] of [[16, 0.86], [8, 0.74], [0, 0.95]]) assert.ok(Math.abs(((c >> at) & 255) / 255 - want) < 0.03);
    // No rock drawn in code: hex caps, column strips, jagged ceilings or hexagon rocks.
    assert.doesNotMatch(src, /const PAL = |g\.poly\(pts\)|lips\.push|ceilD\$\{/);
  });
});

describe('G1161: the Eastern Grotto\'s far wall is the picture\'s own now (esquibeth-east-art.js)', () => {
  it('a long lavender wall of Alakol cliffsides end to end behind the islands, measured, not drawn', async () => {
    const { LAYOUT } = await import('../public/js/quest-rooms/esquibeth-east-art.js?v=9e046b91');
    // The far wall's cliffsides top out under the sky, 170 to 300 px down the picture.
    const wall = LAYOUT.layers.flatMap((l) => l.decos).filter(([n, , b, , h]) => /^cliffside_1[abc]_al1$/.test(n) && b - h < 300);
    const spans = wall.map(([, x, , w]) => [x - w * 0.4, x + w * 0.4]).sort((a, b) => a[0] - b[0]);
    assert.ok(spans[0][0] <= 400 && spans.at(-1)[1] >= 3500, 'across the street');
    assert.ok(!('HORIZON' in mod) && !mod.stageLayout('waterfall_01').horizon, 'the hand-made horizon is gone');
  });
});

/**
 * An Autumn Day (public/js/quest-rooms/an-autumn-day.js): source constants, the word climbs to the three
 * flitterbugs, the sentence puzzle and the three feeling rooms, all standing where players' pictures have them (I1020).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as kit from '../public/js/quest-rooms/kit.js?v=65a70e7f';
import { arrivalMusicFile } from '../public/js/ambient-music.js?v=e3e11f77';
import { QUEST_ROOMS, roomModulePath } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';
import { questSceneTsid } from '../public/js/quest-instance.js?v=93e005e8';
import {
  BENCH,
  BODY_H,
  CAPTION,
  CLEARING,
  CLIMBS,
  ENDINGS,
  EXIT_PROMPT_MS,
  FEELINGS,
  FEELING_LABEL,
  LINGER_MS,
  MAIN,
  MUSIC_FILE,
  MAIN_LABEL,
  ROOM,
  ROOM_ID,
  ROW_Y,
  SCRAMBLE,
  SENTENCE,
  SLOT_COUNT,
  SOURCE_TSIDS,
  cycleWord,
  feelingCaption,
  feelingFor,
  feelingLayout,
  feelingPlatforms,
  mainBarriers,
  mainPlatforms,
  mainWords,
  reachBug,
  raiseWords,
  room,
  sentenceReady,
  sentenceSlots,
  slotAt,
  slotCorrect,
  touchSlot,
  touchesToSolve,
} from '../public/js/quest-rooms/an-autumn-day.js?v=f499ed98';
import { FEELING_ROOM, WOOD } from '../public/js/quest-rooms/an-autumn-day-art.js?v=1b2e5dd0';
import { buildReachGraph } from '../public/js/builder/reach-graph.js?v=9a6c3272';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=256ba8e8';
import { Display, FakeEl, fakePixi as basePixi } from './fake-scene.js';
import {
  setAmbientMusicConfig,
  resolveAmbientTheme,
  tracksForTheme,
  ambientPlaylist,
} from '../public/js/ambient-music.js?v=e3e11f77';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => join(root, 'public', p);

/** The flitterbugs and the girl are animated sprites. */
const fakePixi = new Proxy(basePixi, { get: (t, k) => (k === 'AnimatedSprite' ? Display : t[k]) });
const pieces = (layout) => layout.layers.flatMap((l) => l.decos);
const yAt = (l, x) => l.y1 + ((l.y2 - l.y1) * (x - l.x1)) / (l.x2 - l.x1);
/** The ground's height at x. */
const groundAt = (plats, x, id = 'aad_floor') => { const l = plats.find((p) => p.id.startsWith(id) && x >= p.x1 && x <= p.x2); return yAt(l, x); };

/** The points a Glitchen gets to from the spawn with Glitch's own plain jump, and back from (the game's own stepper). */
function reachOf({ width, height, platforms, barriers = [] }, spawn) {
  const street = { tsid: 'ROOM', bounds: { l: 0, r: width, t: 0, b: height }, platforms, barriers, walls: [], signposts: [], doors: [], ladders: [] };
  const { graph: g } = buildReachGraph(street, { buff: NORMAL_BUFF, scale: 1, wallLandings: true });
  let start = -1;
  for (let n = 0; n < g.x.length; n += 1) if (g.kind[n] === 's' && Math.abs(g.y[n] - spawn.y) < 12 && (start < 0 || Math.abs(g.x[n] - spawn.x) < Math.abs(g.x[start] - spawn.x))) start = n;
  assert.ok(start >= 0, 'a place to start');
  const fwd = g.bfs([start]);
  const back = g.bfs([start], 'rev');
  return (l) => {
    let there = false;
    for (let n = 0; n < g.x.length; n += 1) if (fwd[n] && back[n] && g.x[n] >= l.x1 && g.x[n] <= l.x2 && Math.abs(g.y[n] - yAt(l, g.x[n])) < 2) there = true;
    return there;
  };
}

/** The room's own rules on a page with no renderer. */
function play(stage = 'main', data = {}) {
  const saved = { PIXI: globalThis.PIXI, document: globalThis.document };
  globalThis.PIXI = fakePixi;
  globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), head: new FakeEl('head'), body: new FakeEl('body'), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  const flags = new Set();
  const streets = [];
  const ctx = {
    PIXI: fakePixi, kit, data, stage, run: {}, param: () => null,
    engine: { platforms: [], buildStreetScene: (st) => { streets.push(st); return new fakePixi.Container(); } },
    player: { x: 0, y: 0, onGround: true },
    add: (o) => o, wait: async () => {}, fx: () => false, dialogOpen: () => false, activity() {}, sound() {},
    flag: (f) => flags.add(f),
    gotoStage: async (f) => { ctx.went = f; },
  };
  room.start(ctx);
  const scene = room.build(ctx, stage);
  ctx.engine.platforms.push(...scene.platforms);
  room.enter(ctx, stage);
  return { ctx, flags, scene, streets, ids: () => ctx.engine.platforms.map((p) => p.id), end: () => { globalThis.PIXI = saved.PIXI; globalThis.document = saved.document; } };
}

describe('An Autumn Day (an_autumn_day): source', () => {
  it('maps both quests to this room and keeps the source instance', () => {
    assert.equal(QUEST_ROOMS.an_autumn_day, ROOM_ID);
    assert.equal(QUEST_ROOMS.an_autumn_day_part2, ROOM_ID);
    assert.ok(existsSync(join(root, 'public/js/quest-rooms', roomModulePath(ROOM_ID))));
    // The 5 * 60 exit delay is the "Are you stuck?" prompt, not a clock.
    assert.equal(EXIT_PROMPT_MS, 5 * 60 * 1000);
    assert.equal(room.durationMs, 0);
    assert.equal(room.exitPromptMs, EXIT_PROMPT_MS);
    assert.equal(room.expireText, undefined);
    assert.equal(room.firstStage, 'main');
    assert.equal(questSceneTsid(ROOM_ID, 'wonder'), 'QI_AN_AUTUMN_DAY_WONDER');
    assert.deepEqual(SOURCE_TSIDS, {
      main: 'LUVCCQSMDIB3HOI',
      stillness: 'LUVCL0STDIB37HE',
      comfort: 'LUVCLOOUDIB3432',
      wonder: 'LUVCMAKVDIB33B4',
    });
    assert.equal(room.stageLabel('main'), MAIN_LABEL);
    for (const f of FEELINGS) assert.equal(room.stageLabel(f), FEELING_LABEL);
  });

  it('matches the quest catalog: one leave flag, no rewards, four locations', () => {
    const quests = JSON.parse(readFileSync(pub('assets/content/quests.json'), 'utf8'));
    const list = Array.isArray(quests) ? quests : quests.quests || Object.values(quests);
    for (const id of ['an_autumn_day', 'an_autumn_day_part2']) {
      const q = list.find((row) => row.classTsid === id);
      assert.ok(q, id);
      assert.deepEqual(q.requirements.map((r) => [r.type, r.name]), [['flag', 'leave']]);
      assert.deepEqual(q.rewards, {});
      assert.deepEqual(q.locations, ['an_autumn_day', 'an_autumn_day_stillness', 'an_autumn_day_comfort', 'an_autumn_day_wonder']);
    }
  });

  it('ships its art and the recovered AUTUMN_DAY music', () => {
    for (const f of ['bird_icon.webp']) assert.ok(existsSync(pub(`assets/sprites/quest-rooms/an_autumn_day/${f}`)), f);
    assert.ok(existsSync(pub('assets/audio/sfx/AUTUMN_DAY.mp3')));
    for (const d of ['flitterbug_limbo1', 'silhouette_girl_anautumsday', 'falling_leaves_01_anatumunsday']) {
      assert.ok(existsSync(pub(`assets/decos/animated/${d}.webp`)), d);
    }
    // The footage's caption (Austin 2026-12-30); the rooms keep GSJS's name (inc_data_maps_prod.js 17952-17954).
    assert.equal(CAPTION, 'Almost forgot this feeling of …');
    assert.equal(FEELING_LABEL, 'This feeling of …');
  });
});

describe('An Autumn Day: its music (#323)', () => {
  it('plays AUTUMN_DAY as the location music: looped, in place of the hub music', () => {
    setAmbientMusicConfig(JSON.parse(readFileSync(pub('assets/content/ambient-music.json'), 'utf8')));
    assert.equal(MUSIC_FILE, 'AUTUMN_DAY');
    assert.equal(room.musicFile, MUSIC_FILE);
    // A scene room has no hub (hubName ''): its music_file theme, not the default library.
    const theme = resolveAmbientTheme({ hubId: 'scene', hubName: '', musicFile: room.musicFile });
    assert.equal(theme, 'street:AUTUMN_DAY');
    assert.deepEqual(tracksForTheme(theme), ['assets/audio/sfx/AUTUMN_DAY.mp3']);
    // location.js 481-482: announce_music(music_file, 999), so it loops.
    assert.deepEqual(ambientPlaylist(theme), { tracks: ['assets/audio/sfx/AUTUMN_DAY.mp3'], start: 0, loop: true });
  });

  it('is no one-shot cue over the ducked hub music, and every room stage carries it', () => {
    const src = readFileSync(pub('js/quest-rooms/an-autumn-day.js'), 'utf8');
    assert.ok(!src.includes('playCue'), 'the room plays no cue of its own');
    const runner = readFileSync(pub('js/features/quest-instances-feature.js'), 'utf8');
    assert.match(runner, /musicFile: scene\.musicFile \?\? room\.musicFile/);
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const enter = game.slice(game.indexOf('  enterScene(scene) {'), game.indexOf('  playEmotion(emotion'));
    // #1188: a scene with no music_file plays the default set; one with its own still plays it.
    assert.match(enter, /musicFile: (?:scene\.musicFile \|\| null|arrivalMusicFile\(scene\.musicFile\))/);
    // #1188: every scene now sets its street music (its own file, else the default set), so the guard went.
    assert.match(enter, /(?:if \(scene\.musicFile\)|if \(state\.started && audio\.ctx\))[\s\S]*setAmbientForStreet\(currentStreet\)/);
    assert.equal(arrivalMusicFile('autumn_day.mp3'), 'autumn_day.mp3', 'a room\'s own music_file is what plays');
  });
});

describe('An Autumn Day: the words in the air', () => {
  it('hangs the words of the sentence and its three endings, one, three and four to a climb', () => {
    const words = mainWords();
    assert.deepEqual(new Set(words.map((w) => w.text)), new Set([...SENTENCE, ...ENDINGS]));
    assert.deepEqual(CLIMBS.map((c) => c.words.length), [1, 3, 4]);
    assert.equal(new Set(words.map((w) => w.id)).size, words.length);
  });

  it('every word, rock, the trunk, the bench and the sentence are a plain jump away, and back', () => {
    const plats = mainPlatforms(kit);
    const there = reachOf({ width: MAIN.W, height: MAIN.H, platforms: plats, barriers: mainBarriers() }, { x: 4870, y: 779 });
    for (const p of plats) assert.ok(there(p), p.id);
  });

  it('each flitterbug is a jump from its climb\'s last word, and out of reach from the ground', () => {
    const plats = mainPlatforms(kit);
    for (const c of CLIMBS) {
      const [, , x, y] = c.words.at(-1);
      // A jump rises 142 px and the head is BODY_H over the feet.
      assert.ok(Math.abs(c.bug.x - x) < 80 && y - 142 - BODY_H <= c.bug.y, c.lamp);
      assert.ok(groundAt(plats, c.bug.x) - 142 - BODY_H - 26 > c.bug.y, `${c.lamp} from the ground`);
    }
  });

  it('standing under a flitterbug brings its words up; reaching it takes them away and lights the lamp', () => {
    const { ctx, flags, ids, end } = play();
    try {
      assert.ok(!ids().some((id) => id.startsWith('aad_word_')), 'no words before you stand there');
      const c = CLIMBS[1];
      ctx.player = { x: 3510, y: 745, onGround: true };
      room.tick(ctx, 16);
      assert.deepEqual(ids().filter((id) => id.startsWith('aad_word_')), ['aad_word_almost', 'aad_word_wonder', 'aad_word_feeling']);
      ctx.player = { x: 3360, y: 697, onGround: true };
      room.tick(ctx, 16);
      assert.ok(flags.has('word_almost'));
      ctx.player = { x: c.bug.x, y: c.bug.y + 40, onGround: false };
      room.tick(ctx, 16);
      assert.ok(ctx.data.climbed[1]);
      assert.ok(!ids().some((id) => id.startsWith('aad_word_')), 'its words are gone for good');
      assert.equal(raiseWords(ctx, 1), false);
      assert.equal(reachBug(ctx, 1), false);
      assert.equal(ctx.data.climbed[0], undefined);
    } finally { end(); }
  });
});

describe('An Autumn Day: the sentence', () => {
  it('starts scrambled and cycles each slot', () => {
    assert.deepEqual([...SENTENCE], ['Almost', 'forgot', 'this', 'feeling', 'of']);
    assert.deepEqual([...SCRAMBLE], ['forgot', 'Almost', 'this', 'forgot', 'of', 'comfort.'], 'as the recording first shows it');
    assert.equal(sentenceSlots().length, SCRAMBLE.length);
    assert.equal(sentenceReady(SCRAMBLE), false);
    assert.equal(cycleWord(0, 'this'), 'feeling');
    assert.equal(cycleWord(0, 'of'), 'Almost');
    assert.equal(cycleWord(5, 'wonder.'), 'stillness.');
    assert.equal(cycleWord(5, 'comfort.'), 'wonder.');
    assert.ok(slotCorrect(5, 'stillness.'));
    assert.ok(!slotCorrect(1, 'of'));
    assert.equal(touchesToSolve(SCRAMBLE, 'wonder.'), 8);
    assert.equal(touchesToSolve(SCRAMBLE, 'comfort.'), 7);
  });

  it('leads to the room its last word names', () => {
    for (const end of ENDINGS) {
      const words = [...SENTENCE, end];
      assert.ok(sentenceReady(words));
      assert.equal(feelingFor(words), end.replace('.', ''));
    }
    assert.equal(feelingCaption('wonder'), 'Almost forgot this feeling of wonder.');
    // A four-word row from an old save is not a sentence.
    assert.equal(sentenceReady(['This', 'feeling', 'of', 'wonder.']), false);
    assert.equal(feelingFor(['x']), null);
  });

  it('changes a wrong word as you step onto it, holds a right one, and always changes the last', () => {
    const { ctx, end } = play();
    const step = (x) => {
      ctx.player = { x, y: ROW_Y - 40, onGround: false };
      room.tick(ctx, 16);
      ctx.player = { x, y: ROW_Y, onGround: true };
      room.tick(ctx, 16);
      room.tick(ctx, 16);
    };
    const [a, b, , d, , last] = sentenceSlots().map((s) => s.x);
    try {
      step(last);
      assert.equal(ctx.data.sentence[5], 'wonder.');
      step(a);
      assert.equal(ctx.data.sentence[0], 'this', 'once a step, however long you stand');
      step(a); step(a); step(a);
      assert.equal(ctx.data.sentence[0], 'Almost');
      step(a);
      assert.equal(ctx.data.sentence[0], 'Almost', 'a right word stays');
      step(b); step(d); step(d);
      assert.ok(sentenceReady(ctx.data.sentence));
      // Walking on along the row steps onto the next word.
      ctx.player.x = last;
      room.tick(ctx, 16);
      assert.equal(ctx.data.sentence[5], 'stillness.');
      assert.ok(sentenceReady(ctx.data.sentence), 'any ending will do');
      assert.equal(touchSlot(ctx, 1), false);
    } finally { end(); }
  });

  it('opens the room of the last word at the flitterbug, only once the sentence is right', async () => {
    const { ctx, end } = play();
    try {
      ctx.player = { x: CLEARING.land.x, y: 859, onGround: true };
      for (let i = 0; i < 200; i += 1) room.tick(ctx, 60);
      assert.equal(ctx.data.choosing, undefined);
      assert.ok(ctx.data.birdPos.y < ROW_Y - 100, 'it waits over the words');
      ctx.data.sentence = [...SENTENCE, 'comfort.'];
      for (let i = 0; i < 200; i += 1) room.tick(ctx, 60);
      await new Promise((r) => setTimeout(r, 5));
      assert.equal(ctx.went, 'comfort');
    } finally { end(); }
  });

  it('stands where the picture has it, reached from the rock beside it', () => {
    const slots = sentenceSlots();
    assert.equal(slots.length, SLOT_COUNT);
    slots.forEach((s, i) => {
      assert.equal(slotAt(s.x), i);
      if (i) assert.equal(s.x1, slots[i - 1].x2, 'one line, walked along');
    });
    assert.equal(slotAt(slots[0].x1 - 5), -1);
    const F = groundAt(mainPlatforms(kit), 700);
    assert.ok(F - ROW_Y > 142, 'not from the ground');
    assert.ok(CLEARING.land.x < slots[1].x && F - CLEARING.land.y < BODY_H, 'the flitterbug lands where you walk');
  });
});

describe('An Autumn Day: the feeling rooms', () => {
  it('has a bench, an exit at the left and a Qurazy Quoin within a jump', () => {
    assert.equal(LINGER_MS, 12_000);
    for (const f of FEELINGS) {
      const lay = feelingLayout(f);
      const plats = feelingPlatforms(kit, f);
      assert.ok(lay.exit.x < 200 && lay.spawn.x > BENCH.room + 100 && lay.spawn.x < ROOM.W - 50, f);
      const q = lay.quoin;
      const ok = plats.some((p) => q.x >= p.x1 && q.x <= p.x2 && yAt(p, q.x) - 142 - BODY_H <= q.y && yAt(p, q.x) - 142 >= q.y - 20);
      assert.ok(ok, `${f} quoin out of reach`);
      const there = reachOf({ width: ROOM.W, height: ROOM.H, platforms: plats }, lay.spawn);
      for (const p of plats) assert.ok(there(p), `${f} ${p.id}`);
    }
  });
});

describe('An Autumn Day: built of the pictures\' pieces, nothing drawn (I1020)', () => {
  const src = readFileSync(pub('js/quest-rooms/an-autumn-day.js'), 'utf8');

  it('the wood is 5000 x 1000 and a feeling room 1000 x 1000, every piece Tiny Speck\'s and shipped', () => {
    assert.deepEqual(WOOD.size, [MAIN.W, MAIN.H]);
    assert.deepEqual(FEELING_ROOM.size, [ROOM.W, ROOM.H]);
    assert.ok(pieces(WOOD).length > 200 && pieces(FEELING_ROOM).length > 50);
    for (const n of new Set([...pieces(WOOD), ...pieces(FEELING_ROOM)].map((d) => d[0]))) {
      assert.doesNotMatch(n, /^gz_/);
      assert.ok(existsSync(pub(`assets/decos/groddle/${n}.webp`)), n);
    }
    assert.doesNotMatch(src, /new PIXI\.Graphics|\.lineTo\(|\.fill\(|createRadialGradient|kit\.gradient|kit\.glow/);
  });

  it('you stand on what is drawn: the rocks, the trunk, the bench', () => {
    const plats = mainPlatforms(kit);
    const top = (id) => plats.find((p) => p.id === id);
    const rocks = pieces(WOOD).filter((d) => d[0] === 'boulder_1').sort((a, b) => a[1] - b[1]);
    assert.equal(rocks.length, 3);
    rocks.forEach(([, x, foot, , h], i) => {
      const p = top(`aad_rock${i}`);
      assert.ok(Math.abs((p.x1 + p.x2) / 2 - x) < 12, `rock ${i} across`);
      assert.ok(p.y1 > foot - h - 2 && p.y1 < foot - h + 16, `rock ${i} top ${foot - h}, line ${p.y1}`);
    });
    for (const [layout, at] of [[WOOD, BENCH.main], [FEELING_ROOM, BENCH.room]]) {
      const bench = pieces(layout).find((d) => d[0] === BENCH.deco);
      assert.deepEqual([bench[1], bench[2]], [at, BENCH.foot]);
    }
  });

  it('the lamps are out until their climb is done, and wonder\'s vines are only in wonder', () => {
    const named = pieces(WOOD).map((d) => d[7]).filter(Boolean);
    for (const c of CLIMBS) for (const k of [0, 1, 2]) assert.ok(named.includes(`${c.lamp}_${k}`), c.lamp);
    // The first lamp you reach is the right-hand one.
    const x = (l) => pieces(WOOD).find((d) => d[7] === `${l}_1`)[1];
    assert.ok(x('lamp1') > x('lamp2') && x('lamp2') > x('lamp3'));
    const room1 = pieces(FEELING_ROOM).map((d) => d[7]).filter(Boolean);
    assert.deepEqual(new Set(room1), new Set(['plant', 'vine_0', 'vine_1', 'vine_2', 'gold']));
  });
});

describe('G1159: the black ground runs to the bottom of every view', () => {
  it('ground pieces cover each room under its walk line, down to its bottom edge', () => {
    for (const [layout, plats, id] of [[WOOD, mainPlatforms(kit), 'aad_floor'], [FEELING_ROOM, feelingPlatforms(kit), 'aad_room_floor']]) {
      const [w, h] = layout.size;
      const black = layout.layers.filter((l) => l.filters.brightness === -255).flatMap((l) => l.decos).filter((d) => /^ground_0|gradient_shadow/.test(d[0]));
      for (let x = 320; x < w; x += 40) {
        const F = groundAt(plats, x, id);
        const cover = black.filter((d) => Math.abs(d[5]) < 10 && Math.abs(d[1] - x) < d[3] / 2);
        assert.ok(cover.some((d) => d[2] - d[4] < F + 40), `${id} ${x}: ground at the walk line`);
        assert.ok(cover.some((d) => d[2] >= h), `${id} ${x}: ground to the bottom`);
      }
    }
  });
});

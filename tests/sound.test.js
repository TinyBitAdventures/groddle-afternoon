import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { SOUND_ALIASES, SOUND_FILES, SOUND_GAINS, SOUND_KEY_COUNTS } from '../public/js/sound-keys.js?v=205d42d6';
import {
  SYNTH_KEY_RECIPES,
  SYNTH_RECIPE_NAMES,
  SYNTH_RECIPES,
  playSynthRecipe,
  recipeForKey,
} from '../public/js/synth-sfx.js?v=9244e180';
import { createSoundBoard, resolveSound } from '../public/js/sound-board.js?v=b549b306';
import {
  LEGACY_SFX_KEYS,
  actionLoopFor,
  soundForAward,
  soundForConsume,
  soundForDonation,
  soundForGameEvent,
  soundForMakingDone,
  soundForPanel,
  soundForQuoin,
  soundForVerb,
} from '../public/js/sound-moments.js?v=b83975f8';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const catalog = JSON.parse(fs.readFileSync(path.join(pub, 'assets/content/sound-keys.json'), 'utf8'));

/** Minimal Web Audio stand-in: enough surface for every recipe to schedule. */
function fakeAudioContext() {
  const param = () => ({
    value: 0,
    setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {},
    setTargetAtTime() {}, cancelScheduledValues() {},
  });
  const node = (extra = {}) => ({ connect() {}, disconnect() {}, ...extra });
  const made = { osc: 0, noise: 0, gain: 0 };
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    made,
    createGain() { made.gain += 1; return node({ gain: param() }); },
    createOscillator() {
      made.osc += 1;
      return node({ type: 'sine', frequency: param(), detune: param(), start() {}, stop() {} });
    },
    createBiquadFilter() { return node({ type: 'lowpass', frequency: param(), Q: param() }); },
    createBufferSource() {
      made.noise += 1;
      return node({ buffer: null, loop: false, playbackRate: param(), start() {}, stop() {}, onended: null });
    },
    createBuffer(channels, length) {
      const data = new Float32Array(length);
      return { duration: length / 8000, getChannelData: () => data };
    },
    decodeAudioData: async () => ({ duration: 1.5 }),
  };
  return ctx;
}

describe('sound-key catalog', () => {
  test('catalogs every GSJS, client and music key plus the remake moments', () => {
    const keys = Object.keys(catalog.keys);
    assert.equal(keys.length, SOUND_KEY_COUNTS.keys);
    assert.ok(keys.length >= 550, `only ${keys.length} keys`);
    for (const key of ['CLICK_SUCCESS', 'CLICK_FAILURE', 'ITEM_PICKUP', 'PET_PIGGY', 'CHICKEN_SQUEEZED',
      'HARVEST', 'PICK', 'HATCHET', 'WATERING_CAN', 'FRYING_PAN', 'TOOL_BREAKS', 'QUOIN_GOT', 'QUORAZY_QUOIN',
      'LEVEL_UP', 'QUEST_COMPLETE', 'OPEN_HUB_MAP', 'DOOR_OPEN', 'TELEPORT_AWAY', 'STEWARTDOLL10',
      'MUSICBLOCK_D_RED_01', 'AMBIENT_FIREBOGS1', 'QUOIN_SHARD_9', 'SPARKLE_POWDER']) {
      assert.ok(catalog.keys[key], key);
    }
    assert.equal(catalog.keys.PICK.category, 'tool');
    assert.equal(catalog.keys.AMBIENT_CAVERNS1.category, 'music');
    assert.match(catalog.keys.AMBIENT_CAVERNS1.url, /^http:\/\/c2\.glitch\.bz\/sounds\//);
    assert.match(catalog.keys.ITEM_PICKUP.sources[0], /takeable\.js/);
  });

  test('keys whose every call is commented out are dead in the final client, not missing', () => {
    const dead = Object.entries(catalog.keys).filter(([, r]) => r.dead).map(([k]) => k).sort();
    // trumpet: TSFrontController.as 2784/2792 (the shutdown plays GOODNIGHT_GRODDLE);
    // TALK_FROG "Removed per Danny" (npc_yoga_frog.js 221); CRAFTYBOT_IDLE_1 (npc_crafty_bot.js 3024).
    assert.deepEqual(dead, ['CRAFTYBOT_IDLE_1', 'TALK_FROG', 'trumpet']);
    assert.deepEqual(catalog.keys.trumpet.commentedOut.map((s) => s.match(/:(\d+) /)[1]), ['2784', '2792']);
    assert.equal(SOUND_KEY_COUNTS.dead, 3);
    assert.equal(SOUND_KEY_COUNTS.live, SOUND_KEY_COUNTS.keys - 3);
    for (const key of dead) {
      assert.equal(catalog.keys[key].file, undefined, key);
      assert.equal(catalog.keys[key].alias, undefined, key);
    }
    // A live call keeps a key alive: the chat easter egg (RightSideManager.as 203).
    assert.equal(catalog.keys.Prisencolinensinainciusol.dead, undefined);
    // Commented-out calls are not uses of a live key either.
    assert.ok(!catalog.keys.CLICK_FAILURE.sources.some((s) => /TSFrontController\.as:551 /.test(s)));
  });

  test('every recovered file exists, is MPEG audio, and keeps its CDN url', () => {
    assert.equal(SOUND_KEY_COUNTS.recoveredWayback, 38);
    // 2026-10-28 (Austin: use all of the original sound): every c2 file, the unused-SFX
    // takes and the downloads-page jingle ship as Tiny Speck's originals again.
    const c2 = Object.entries(catalog.keys).filter(([, r]) => r.origin === 'wayback-c2').map(([k]) => k);
    assert.equal(c2.length, 38);
    assert.ok(!Object.values(catalog.keys).some((r) => r.notCc0 || r.origin === 'archiveorg-derived'));
    const unused = Object.entries(catalog.keys).filter(([, r]) => r.archiveItem === 'glitch-mmo-tiny-speck-unused-sfx').map(([k]) => k).sort();
    // BUTTERFLY_LOTION left on report #966: it plays the server's Massage_Butterfly_4.3 (tests/sounds-player-archive-966.test.js).
    assert.deepEqual(unused, ['BEEN_TREE', 'BUBBLE_TREE', 'BUTLER_DOLL_FALL', 'BUTLER_DOLL_IDLE_2', 'EGG_TREE',
      'FRUIT_TREE', 'GAS_TREE', 'JUMP', 'MAKING_WAITING_COOKING', 'PAPER_TREE', 'TELEPORT_AWAY']);
    assert.equal(SOUND_FILES.IMAGINATION_PURCHASE, 'assets/audio/imagination_upgrade.mp3');
    assert.equal(catalog.keys.SAVE_AND_CHECKOUT.origin, 'slack-mirror');
    assert.equal(SOUND_KEY_COUNTS.mirrored, 1);
    for (const [key, file] of Object.entries(SOUND_FILES)) {
      const abs = path.join(pub, file);
      assert.ok(fs.existsSync(abs), `${key} → ${file}`);
      const head = fs.readFileSync(abs).subarray(0, 3);
      const mpeg = head.toString('latin1') === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
      assert.ok(mpeg, `${key} is not MPEG audio`);
      if (file.startsWith('assets/audio/sfx/')) {
        assert.equal(path.basename(file), `${key}.mp3`);
        if (catalog.keys[key].origin === 'archiveorg-sfx') {
          assert.match(catalog.keys[key].source, /^https:\/\/archive\.org\/download\/[a-z0-9-]+\/.+\.mp3$/);
        } else if (catalog.keys[key].origin === 'slack-mirror') {
          assert.match(catalog.keys[key].mirrorSource, /^https:\/\/archive\.org\/download\/slack_sfx\/[\w]+\.mp3$/);
        } else if (catalog.keys[key].origin === 'composer-clip') {
          // Cut from the composer's own clip: which one, where, and why it is this sound.
          assert.match(catalog.keys[key].clip, /\.mp4$/, key);
          assert.ok(catalog.keys[key].clipSeconds[1] > catalog.keys[key].clipSeconds[0] && catalog.keys[key].why, key);
        } else if (catalog.keys[key].origin === 'overlay-fla') {
          assert.match(catalog.keys[key].overlaySource, /^glitch-overlays\/[\w]+\.fla LIBRARY\/\d+-[\w.]+\.mp3$/);
        } else if (catalog.keys[key].origin === 'sounds-zip') {
          // Sounds.zip (2026-11-02): the zip's file name, md5 and how the key was matched.
          assert.match(catalog.keys[key].zipMd5, /^[0-9a-f]{32}$/, key);
          // same-take: the key's archive.org copy measured as this very take, so the server's file plays (tests/still-sounds.test.js).
          // footage: heard in a recording of where it played, matched by waveform (Symphonious Maximus, report #824).
          assert.ok(['music_map', 'client-url', 'filename', 'note-set', 'batch', 'forum', 'same-take', 'footage'].includes(catalog.keys[key].zipMatch), key);
          // music_map and client-url rows are the url's own file; the others are matched on evidence (no url survives).
          const exact = ['music_map', 'client-url'].includes(catalog.keys[key].zipMatch);
          if (exact) assert.match(catalog.keys[key].url, /^http:\/\/c2\.glitch\.bz\/sounds\/20\d\d-\d\d\//);
          if (exact && !catalog.keys[key].doubt) assert.ok(catalog.keys[key].url.endsWith(`/${catalog.keys[key].zipFile}`), key);
        } else if (catalog.keys[key].origin === 'ours') {
          assert.ok(catalog.keys[key].why, `${key} (ours) needs a why`);
        } else {
          assert.match(catalog.keys[key].url, /^http:\/\/c2\.glitch\.bz\/sounds\/20\d\d-\d\d\//);
          assert.equal(catalog.keys[key].origin, 'wayback-c2');
        }
      }
    }
    for (const [alias, target] of Object.entries(SOUND_ALIASES)) assert.ok(SOUND_FILES[target], alias);
  });

  test('every non-music key resolves to a recovered file or a synth recipe', () => {
    let synthesized = 0;
    for (const [key, row] of Object.entries(catalog.keys)) {
      const r = resolveSound(key);
      if (row.category === 'music' || row.category === 'voice') {
        // music_map also carries a few effects (TRAIN_ARRIVES); only those
        // named explicitly may synthesize.
        if (!SYNTH_KEY_RECIPES[key]) assert.equal(r.recipe, null, `${key} must not get a synthesized song or voice`);
        continue;
      }
      assert.ok(r.file || r.recipe, `${key} plays nothing`);
      if (r.recipe) assert.ok(SYNTH_RECIPES[r.recipe], `${key} → missing recipe ${r.recipe}`);
      if (!r.file) synthesized += 1;
    }
    // Recipes still cover the keys no recovered file answers (music-box notes,
    // remake moments ...); the Piano Party stars and card deals ship since hunt 6-7, and report #966
    // gave Gaare Grims' five MB_ notes their recordings (45 synthesized then); the mail frog's propeller left 38.
    assert.ok(synthesized >= 30 && synthesized <= 120, `${synthesized} synthesized`);
    const real = Object.keys(catalog.keys).filter((k) => resolveSound(k).file).length;
    assert.ok(real >= 350, `only ${real} keys play a real file`);
  });
});

describe('synth recipes', () => {
  test('explicit choices name real recipes', () => {
    for (const [key, name] of Object.entries(SYNTH_KEY_RECIPES)) assert.ok(SYNTH_RECIPES[name], `${key} → ${name}`);
  });

  test('every recipe schedules cleanly and stays short', () => {
    assert.ok(SYNTH_RECIPE_NAMES.length >= 70);
    for (const name of SYNTH_RECIPE_NAMES) {
      const ctx = fakeAudioContext();
      const seconds = playSynthRecipe(ctx, ctx.createGain(), name, { volume: 0.8, rate: 1, seed: 3 });
      assert.ok(seconds > 0 && seconds <= 2.5, `${name} lasts ${seconds}s`);
      assert.ok(ctx.made.osc + ctx.made.noise > 0, `${name} makes no sound`);
    }
  });

  test('pattern and category fallbacks', () => {
    assert.equal(recipeForKey('CLOUD3'), 'cloud');
    assert.equal(recipeForKey('QUOIN_SHARD_4'), 'quoinShard');
    assert.equal(recipeForKey('DANCER_POSE_FROG'), 'ribbit');
    assert.equal(recipeForKey('POTION_RAINBOW_JUICE'), 'brew');
    assert.equal(recipeForKey('SOMETHING_NEW', 'ui'), 'click');
    assert.equal(recipeForKey('STEWARTDOLL4'), null);
    assert.equal(recipeForKey('AMBIENT_URALIA1', 'music'), null);
  });
});

describe('sound moments', () => {
  test('world verbs use the production keys', () => {
    assert.equal(soundForVerb('npc_piggy', 'pet'), 'PET_PIGGY');
    assert.equal(soundForVerb('npc_piggy', 'nibble'), 'NIBBLE_PIGGY');
    assert.equal(soundForVerb('npc_piggy', 'feed:apple'), 'FEED_PIGGY');
    assert.equal(soundForVerb('npc_chicken', 'squeeze'), 'CHICKEN_SQUEEZED');
    // Report #966: milking plays the server's own milk take (BUTTERFLY_MILK), no longer the Sing to sound.
    assert.equal(soundForVerb('npc_butterfly', 'milk'), 'BUTTERFLY_MILK');
    // include/trants.js 325-346: each tree's own harvest sound, super harvest included.
    assert.equal(soundForVerb('trant_bean', 'harvest'), 'BEEN_TREE');
    assert.equal(soundForVerb('trant_fruit', 'harvest'), 'FRUIT_TREE');
    assert.equal(soundForVerb('trant_egg', 'harvest'), 'EGG_TREE');
    assert.equal(soundForVerb('trant_bubble', 'harvest'), 'BUBBLE_TREE');
    assert.equal(soundForVerb('trant_gas', 'harvest'), 'GAS_TREE');
    assert.equal(soundForVerb('trant_spice', 'harvest'), 'SPICE_TREE');
    assert.equal(soundForVerb('paper_tree', 'harvest'), 'PAPER_TREE');
    assert.equal(soundForVerb('wood_tree', 'harvest'), 'HARVEST');
    assert.equal(soundForVerb('trant_fruit', 'harvest', { harvest: { superHarvest: true } }), 'FRUIT_TREE');
    assert.equal(soundForVerb('npc_piggy', 'nibble', { animalKinship: { superHarvest: true } }), 'RAINBOW_SUPERHARVEST');
    assert.equal(soundForVerb('trant_bean', 'water'), 'WATERING_CAN');
    assert.equal(soundForVerb('wood_tree', 'pet'), 'PET_TRANT');
    assert.equal(soundForVerb('beryl_rock', 'mine'), 'PETRIFIED_ROCK');
    assert.equal(soundForVerb('apple', 'pickup'), 'ITEM_PICKUP');
    assert.equal(soundForVerb('npc_piggy', 'pet', { ok: false }), 'CLICK_FAILURE');
  });

  test('timed verbs loop the tool sound', () => {
    assert.deepEqual(actionLoopFor('beryl_rock', 'mine'), { key: 'PICK', intervalMs: 620 });
    assert.equal(actionLoopFor('wood_tree', 'harvest').key, 'HATCHET');
    assert.equal(actionLoopFor('trant_egg', 'water').key, 'WATERING_CAN');
    assert.equal(actionLoopFor('npc_piggy', 'talk_to'), null);
    // No tool, no loop: these play their sound once when they finish.
    for (const [cls, verb] of [['trant_fruit', 'harvest'], ['trant_bean', 'harvest'], ['npc_piggy', 'pet'], ['npc_piggy', 'nibble'], ['npc_chicken', 'squeeze'], ['npc_butterfly', 'milk'], ['npc_butterfly', 'massage']]) {
      assert.equal(actionLoopFor(cls, verb), null, `${cls} ${verb}`);
    }
  });

  test('quoins, awards, donations, panels, food and events', () => {
    assert.equal(soundForQuoin('qurazy'), 'QUORAZY_QUOIN');
    for (const type of ['xp', 'mood', 'energy', 'currants', 'mystery', 'favor', 'time']) {
      assert.match(soundForQuoin(type), /^QUOIN_/);
      assert.ok(catalog.keys[soundForQuoin(type)], type);
    }
    assert.equal(soundForAward('level'), 'LEVEL_UP');
    assert.equal(soundForAward('achievement'), 'ACHIEVEMENT_UNLOCKED');
    // By base cost (shrines.js 633-651), not favor: 120 is the third tier, a bonus the fourth.
    assert.equal(soundForDonation(5), 'DONATION_1ST_TIER');
    assert.equal(soundForDonation(100), 'DONATION_2ND_TIER');
    assert.equal(soundForDonation(120), 'DONATION_3RD_TIER');
    assert.equal(soundForDonation(501), 'DONATION_4TH_TIER');
    assert.equal(soundForDonation(5, 'huge'), 'DONATION_4TH_TIER');
    assert.equal(soundForPanel('map-panel', true), 'OPEN_HUB_MAP');
    assert.equal(soundForPanel('quest-panel', false), 'QUEST_DIALOGUE_BOX_CLOSE');
    assert.equal(soundForPanel('vendor-panel', true), 'UI_PANEL_OPEN');
    assert.equal(soundForConsume('bubble_tea'), 'ITEM_DRINK');
    assert.equal(soundForConsume('apple'), 'ITEM_EAT');
    assert.equal(soundForGameEvent('teleported'), 'TELEPORT_ARRIVE');
    assert.equal(soundForGameEvent('npc_piggy:pet'), null);
    for (const key of Object.values(LEGACY_SFX_KEYS)) assert.ok(catalog.keys[key], key);
  });

  test('a machine that finishes a job plays READY, the machine set\'s own file; the countdowns keep theirs under GAME_GO', () => {
    // players/inc_making.js:827-830: announce_sound('READY') for making_type machine, wherever it stands.
    for (const machine of ['woodworker', 'fuelmaker', 'metalmaker', 'blockmaker']) assert.equal(soundForMakingDone(machine), 'READY', machine);
    for (const tool of ['frying_pan', 'knife_and_board', 'still', '', undefined]) assert.equal(soundForMakingDone(tool), 'CRAFT_DONE', String(tool));
    const ready = catalog.keys.READY;
    assert.equal(ready.file, 'assets/audio/sfx/READY.mp3');
    assert.equal(ready.origin, 'sounds-zip');
    // The first machine set's own "ready" (2011-04, beside chassis1 and engine1), not the later chime of the same name.
    assert.equal(ready.zipFile, '1302286275-ready_30.mp3');
    assert.match(ready.sources.join(' '), /inc_making\.js:830/);
    // The take is matched by name only, and the catalog says so and names the other file.
    assert.match(ready.doubt, /Ready_1\.1/);
    assert.equal(resolveSound('READY').file, 'assets/audio/sfx/READY.mp3');
    // The later chime is the Still's alone.
    assert.equal(catalog.keys.STILL_READY.zipFile, '1322173657-Ready_1.1.mp3');
    assert.notEqual(fs.readFileSync(path.join(pub, SOUND_FILES.READY)).length, fs.readFileSync(path.join(pub, SOUND_FILES.STILL_READY)).length);
    // Cold, it falls back to the short beep it resembles, never the chime.
    assert.equal(resolveSound('READY').recipe, 'go');
    const feature = (name) => fs.readFileSync(path.join(pub, 'js/features', name), 'utf8');
    for (const name of ['home-machines-feature.js', 'machine-rooms-feature.js']) assert.match(feature(name), /playSound\?\.\('READY'/, name);
    assert.match(fs.readFileSync(path.join(pub, 'game.js'), 'utf8'), /soundForMakingDone\(record\.recipe\?\.tool\)/);
    // GO! of a race, Game of Crowns or Mayhem is a remake beep (the original's COUNT_DOWN ran through GO): never the machine chime.
    for (const name of ['crowns-feature.js', 'races-feature.js', 'mayhem-feature.js', 'hog-haul-mp-feature.js']) {
      assert.doesNotMatch(feature(name), /'READY'/, name);
    }
    for (const name of ['crowns-feature.js', 'races-feature.js', 'mayhem-feature.js']) assert.match(feature(name), /playSound\('GAME_GO'/, name);
    assert.equal(catalog.keys.GAME_GO.category, 'remake');
    assert.equal(catalog.keys.GAME_GO.file, undefined);
    assert.equal(recipeForKey('GAME_GO'), 'go');
    assert.equal(resolveSound('GAME_GO').recipe, 'go');
  });

  test('a key\'s own gain: READY plays 20 dB up and HEARTBEAT 2.8 dB up (#1022), each at Tiny Speck\'s level as shipped; nothing else is lifted', async () => {
    assert.deepEqual({ ...SOUND_GAINS }, { HEARTBEAT: 2.8, READY: 20 });
    const ready = catalog.keys.READY;
    assert.equal(ready.gainDb, 20);
    assert.equal(ready.peakDb, -32.2);
    assert.match(ready.gainWhy, /bytes ship untouched/);
    // A lifted file stays clear of clipping, by its measured peak.
    for (const [key, row] of Object.entries(catalog.keys)) {
      if (row.gainDb === undefined) continue;
      assert.ok(SOUND_FILES[key], `${key}: a gain needs its own file`);
      // At the voice -3 dB at most, and -6 dB on the effects bus under the board's 0.7 (DEFAULT_SFX_VOLUME).
      assert.ok(row.peakDb + row.gainDb <= -3, `${key}: ${row.peakDb} + ${row.gainDb} dB`);
      assert.ok(row.peakDb + row.gainDb + 20 * Math.log10(0.7) <= -6, `${key}: ${row.peakDb} + ${row.gainDb} dB on the bus`);
    }
    assert.equal(resolveSound('READY').gainDb, 20);
    assert.equal(resolveSound('HEARTBEAT').gainDb, 2.8);
    // The builder's bus check assumes the board's default ceiling.
    const { DEFAULT_SFX_VOLUME } = await import('../public/js/sound-board.js?v=b549b306');
    assert.equal(DEFAULT_SFX_VOLUME, 0.7);
    assert.match(fs.readFileSync(new URL('../build-sound-keys.mjs', import.meta.url), 'utf8'), /const BOARD_CEILING_DB = 20 \* Math\.log10\(0\.7\);/);
    for (const key of ['STILL_READY', 'CHASSIS1', 'COLLECT', 'GAME_GO', 'NOT_A_KEY']) assert.equal(resolveSound(key).gainDb, 0, key);
  });

  test('every literal key played in the game is catalogued and audible', () => {
    const files = [
      path.join(pub, 'game.js'),
      path.join(pub, 'js/sound-moments.js'),
      ...fs.readdirSync(path.join(pub, 'js/features')).map((f) => path.join(pub, 'js/features', f)),
    ];
    const used = new Set();
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(/playSound(?:Loop)?\??\.?\(\s*'([A-Z][A-Z0-9_]+)'/g)) used.add(m[1]);
      for (const m of text.matchAll(/return '([A-Z][A-Z0-9_]+)'/g)) used.add(m[1]);
      for (const m of text.matchAll(/(?:key|pet|water|dig|tend|plant|scrape|scoop|harvest): '([A-Z][A-Z0-9_]+)'/g)) used.add(m[1]);
    }
    // `return '<KEY>'` also catches a feature returning another kind of upper-case id: #1529's
    // item-finder-feature.js homeRoomKey returns the home rooms' place keys (street TSIDs), not sounds.
    const NOT_SOUNDS = new Set(['RH_HOME_APT', 'RH_HOME_TREE']);
    for (const key of NOT_SOUNDS) used.delete(key);
    assert.ok(used.size >= 60, `only ${used.size} keys wired`);
    for (const key of used) {
      assert.ok(catalog.keys[key], `${key} is played but not catalogued`);
      const r = resolveSound(key);
      assert.ok(r.file || r.recipe, `${key} is played but silent`);
    }
  });
});

describe('sound board', () => {
  function host({ muted = false, files = {} } = {}) {
    const ctx = fakeAudioContext();
    const destination = ctx.createGain();
    let clock = 0;
    const fetched = [];
    return {
      ctx,
      fetched,
      tick(ms) { clock += ms; },
      board: createSoundBoard({
        getContext: () => ctx,
        getDestination: () => destination,
        isMuted: () => muted,
        now: () => clock,
        fetchImpl: async (url) => {
          fetched.push(url);
          return { ok: url in files || true, arrayBuffer: async () => new ArrayBuffer(8) };
        },
      }),
    };
  }

  test('plays a recipe for a synthesized key and respects mute', () => {
    const h = host();
    const handle = h.board.play('BUTTERFLY_NET');
    assert.equal(handle.kind, 'synth');
    assert.equal(handle.recipe, recipeForKey('BUTTERFLY_NET', 'tool'));
    const muted = host({ muted: true });
    assert.equal(muted.board.play('BUTTERFLY_NET'), null);
  });

  test('prefers a recovered file over the recipe once it is warm', async () => {
    const h = host();
    const played = [];
    const board = createSoundBoard({
      getContext: () => h.ctx,
      getDestination: () => h.ctx.createGain(),
      now: () => 0,
      onPlayed: (last) => played.push(last),
      fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }),
    });
    assert.ok(resolveSound('PET_PIGGY').file);
    await board.preload(['PET_PIGGY', 'CLICK_SUCCESS', 'PICK']);
    assert.equal(board.play('PET_PIGGY').kind, 'file');
    assert.equal(board.play('CLICK_SUCCESS').kind, 'file');
    assert.deepEqual(played, ['PET_PIGGY:file', 'CLICK_SUCCESS:file']);
    const loop = board.loop('PICK', { intervalMs: 620 });
    assert.equal(loop.key, 'PICK');
    assert.equal(played.at(-1), 'PICK:file');
    loop.stop();
  });

  test('a rainbow\'s sound never plays over itself, warm or cold; other sounds still may (idea I816)', async () => {
    const h = host();
    let clock = 0;
    const played = [];
    const make = () => createSoundBoard({
      getContext: () => h.ctx,
      getDestination: () => h.ctx.createGain(),
      now: () => (clock += 40),
      onPlayed: (last) => played.push(last),
      fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }),
    });
    const board = make();
    await board.preload(['RAINBOW_SUPERHARVEST', 'PET_PIGGY']);
    const first = board.play('RAINBOW_SUPERHARVEST');
    assert.equal(first.kind, 'file');
    assert.equal(board.play('RAINBOW_SUPERHARVEST'), null, 'the second super harvest is quiet');
    assert.ok(board.play('PET_PIGGY') && board.play('PET_PIGGY'), 'petting two Piggies is two sounds');
    first.stop();
    assert.equal(board.play('RAINBOW_SUPERHARVEST').kind, 'file', 'heard again once the first is over');
    board.stopAll();
    // Two that wait on the same file start one copy.
    played.length = 0;
    const cold = make();
    cold.play('RAINBOW_SUPERHARVEST');
    cold.play('RAINBOW_SUPERHARVEST');
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(played, ['RAINBOW_SUPERHARVEST:file']);
    cold.stopAll();
  });

  test('a key with a gain of its own plays its file that much louder, on top of the caller\'s volume', async () => {
    const h = host();
    const gains = [];
    const createGain = h.ctx.createGain.bind(h.ctx);
    h.ctx.createGain = () => { const g = createGain(); gains.push(g); return g; };
    await h.board.preload(['READY', 'CHASSIS1']);
    assert.equal(h.board.play('READY', { volume: 0.55 }).kind, 'file');
    // 0.55 from the caller, times 10 (20 dB).
    assert.ok(Math.abs(gains.at(-1).gain.value - 5.5) < 1e-9, String(gains.at(-1).gain.value));
    assert.equal(h.board.play('CHASSIS1', { volume: 0.8 }).kind, 'file');
    assert.equal(gains.at(-1).gain.value, 0.8);
    // The synth stand-in is not lifted: the gain belongs to the file.
    h.tick(100);
    const before = gains.length;
    assert.equal(h.board.play('READY', { volume: 0.55, synth: true }).kind, 'synth');
    // The voice's own gain node is the first one the play makes; the recipe's nodes follow.
    assert.equal(gains[before].gain.value, 1);
  });

  test('a loop made of whole repeats plays inside itself, and a steady hum waits for its file with no stand-in tone', async () => {
    const h = host();
    const made = [];
    const create = h.ctx.createBufferSource.bind(h.ctx);
    h.ctx.createBufferSource = () => { const s = create(); s.start = (...a) => { s.started = a; }; made.push(s); return s; };
    const cold = h.board.loop('MOVE_FROG', { loopFrom: 0.5, loopTo: 2.5, waitForFile: true });
    assert.equal(h.board.stats.synth, 0, 'no croak while the file loads');
    cold.stop();
    await h.board.preload(['MOVE_FROG']);
    const loop = h.board.loop('MOVE_FROG', { loopFrom: 0.5, loopTo: 2.5, waitForFile: true });
    assert.deepEqual([made.at(-1).loop, made.at(-1).loopStart, made.at(-1).loopEnd, made.at(-1).started], [true, 0.5, 2.5, [0, 0.5]]);
    loop.stop();
    h.board.loop('PICK', {}).stop();
    assert.equal(made.at(-1).loopStart, undefined, 'other loops are whole');
  });

  test('throttles exact repeats but allows multiples on request', () => {
    const h = host();
    assert.ok(h.board.play('ITEM_PICKUP'));
    assert.equal(h.board.play('ITEM_PICKUP'), null);
    assert.ok(h.board.play('ITEM_PICKUP', { allowMultiple: true }));
    h.tick(50);
    assert.ok(h.board.play('ITEM_PICKUP'));
  });

  test('loads a recovered file once and plays it from the cache', async () => {
    const h = host();
    await h.board.preload(['HARVEST', 'HARVEST', 'pickup']);
    assert.deepEqual(h.fetched.sort(), ['assets/audio/discover_new_item.mp3', 'assets/audio/sfx/HARVEST.mp3']);
    const handle = h.board.play('HARVEST');
    assert.equal(handle.kind, 'file');
    assert.equal(h.board.stats.cached, 2);
  });

  test('a cold voice line plays once its file arrives', async () => {
    const h = host();
    const handle = h.board.play('STEWARTDOLL10');
    assert.equal(handle.kind, 'loading');
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(h.board.stats.file, 1);
  });
});

describe('sound board voices (#410)', () => {
  function board() {
    const ctx = fakeAudioContext();
    const destination = ctx.createGain();
    let clock = 0;
    return {
      tick(ms) { clock += ms; },
      board: createSoundBoard({
        getContext: () => ctx,
        getDestination: () => destination,
        now: () => clock,
        fetchImpl: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }),
      }),
    };
  }

  test('a stopped tool loop frees its voice, so many Acts in a row never fill the cap', async () => {
    const h = board();
    await h.board.preload(['PICK', 'ITEM_PICKUP']);
    for (let i = 0; i < 40; i += 1) {
      const loop = h.board.loop('PICK', { intervalMs: 620 });
      assert.equal(h.board.stats.voices, 1, `act ${i}`);
      loop.stop();
      assert.equal(h.board.stats.voices, 0, `act ${i} after stop`);
      h.tick(100);
    }
    assert.equal(h.board.play('ITEM_PICKUP').kind, 'file');
  });

  test('a played voice that is stopped by its handle leaves the count too', async () => {
    const h = board();
    await h.board.preload(['PICK']);
    const voice = h.board.play('PICK', { loop: true, allowMultiple: true });
    assert.equal(h.board.stats.voices, 1);
    voice.stop();
    voice.stop();
    assert.equal(h.board.stats.voices, 0);
  });
});

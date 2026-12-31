// G372-G396: more of Tiny Speck's overlay animations (tools/overlays/build.mjs -> overlays-more.json,
// played by public/js/overlays.js). The build matches the FLAs, the sheets stay lean, every
// placement matches the GSJS line it cites, and the players place and time them the way
// the client did. Browser pieces are stubbed (fetch, Image, canvas, requestAnimationFrame, PIXI).
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const gsjs = join(root, '..', 'glitch-GameServerJS');
const manifest = JSON.parse(readFileSync(join(pub, 'assets/sprites/overlays/overlays-more.json'), 'utf8'));
const read = (p) => readFileSync(join(pub, p), 'utf8');
const src = (p) => readFileSync(join(gsjs, p), 'utf8');
const hasGsjs = existsSync(join(gsjs, 'players/player.js'));

/** The announcement block around a GSJS line that names `key` (the `{ ... }` it sits in). */
function block(file, key, nth = 0) {
  const text = src(file);
  let at = -1;
  for (let i = 0; i <= nth; i += 1) at = text.indexOf(key, at + 1);
  assert.ok(at >= 0, `${key} in ${file}`);
  return text.slice(Math.max(0, at - 700), at + 500);
}

const saved = {};
let rafQueue = [];

class FakeSprite {
  constructor(texture) { this.texture = texture; this.visible = true; this.alpha = 1; }
  destroy() { this.destroyed = true; }
}
const FAKE_PIXI = {
  ImageSource: class { constructor(o) { Object.assign(this, o); } resize() { return true; } update() {} emit() {} },
  Texture: class { constructor(o) { Object.assign(this, o); } once() {} },
  Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } },
  Sprite: FakeSprite,
};

before(() => {
  for (const k of ['fetch', 'document', 'Image', 'requestAnimationFrame', 'PIXI', 'performance']) saved[k] = globalThis[k];
  globalThis.fetch = async (url) => (String(url).includes('overlays-more.json')
    ? { ok: true, json: async () => manifest }
    : { ok: false, status: 404, json: async () => null });
  globalThis.Image = class { set src(v) { this._src = v; queueMicrotask(() => this.onload?.()); } };
  globalThis.document = {
    createElement: () => ({ width: 0, height: 0, dataset: {}, style: { setProperty() {} }, isConnected: false, getContext: () => ({ clearRect() {}, drawImage() {} }), remove() { this.isConnected = false; } }),
    getElementById: () => null,
  };
  globalThis.requestAnimationFrame = (fn) => { rafQueue.push(fn); return rafQueue.length; };
  globalThis.PIXI = FAKE_PIXI;
});

after(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete globalThis[k];
    else globalThis[k] = v;
  }
});

/** G448: the overlays-more rows that also keep SVG frames (besides the rainbows). */
const G448_MORE = ['321_countdown', 'rook_feathers_falling', 'musicblock_notes', 'target_effect_powder_extreme', 'target_effect_powder_mild', 'glitchmas_cracker', 'shrine_power_up', 'phantom_glitch', 'avatar_power_up'];
/** G397: Math Mayhem's two winner pictures (500 and 330 px over the view) keep SVG frames too. */
const G397_VECTOR = ['crown_game_winner_you', 'crown_game_winner_someone_else'];
/** SHARP batch 2 (2026-11-02): the Tower name-sign scaffolding (tests/home-sharpness.test.js). */
const SHARP2_VECTOR = ['tower_sign_scaffolding_overlay'];
/** G379: Sparkle Powder fills the window (150%), so its frames are SVG on any screen; the half-size sheet is the fallback. */
const G379_VECTOR = ['overlay_sparkle_powder'];
// Lane art 2026-11-08 (G387): the eyeballing bubble and the Crown Game Teleporter's overlay.
const ART_NOV8_VECTOR = ['eyeballing', 'game_teleporter_overlay'];
// G892: the 25 x 7 typing dots, drawn about 5 device px per stage px on a phone.
const G892_VECTOR = ['typing_in_location_overlay'];
// W265: newly wired Tiny Speck CC0 overlays with crisp vector frames.
const W265_VECTOR = ['emo_bear_hug', 'firefly_jar_plus_one', 'sonic_boom', 'rook_familiar'];
/** G448: the overlays.json rows that do. */
const G448_ART = ['overlay_sneezing_powder', 'focusing_orb_laser_beam', 'shrine_laser_beam_1', 'shrine_laser_beam_2', 'shrine_laser_beam_3', 'smoke_puff', 'proto_puff', 'secret_location_marker', 'icon_giant_love', 'race_winner', 'grabemgood_winner', 'thegreathoghaul_winner', 'game_of_crowns_winner', 'focusing_orb_attack'];
/** The sharpness audit's first batch (2026-11-02, tests/sharp-rook-hi-overlays.test.js): the rest of the sheets the game shows. */
const SHARP1_MORE = ['trading', 'fox_bait_ignite', 'dice_overlay', 'twelve_sided_die', 'petrified_rock_open_overlay', 'right_arrow', 'crown_game_indicator_you', 'crown_game_indicator_someone_else', 'game_of_crowns_throbber'];
const SHARP1_ART = ['poisoned', 'rooked', 'amorous_philtre_heart', 'play_glitch'];

const overlays = () => import('../public/js/overlays.js?v=924ecd7a');
const flush = async (n = 3) => {
  for (let i = 0; i < n; i += 1) {
    await new Promise((r) => setTimeout(r, 0));
    const q = rafQueue;
    rafQueue = [];
    for (const fn of q) fn(performance.now());
  }
};

describe('tools/overlays/build.mjs', () => {
  it('--check: the manifest matches the config, the FLAs beside the game and the sheets', async () => {
    const { checkOverlays, OVERLAYS } = await import('../tools/overlays/build.mjs');
    assert.deepEqual(checkOverlays(), []);
    assert.deepEqual(Object.keys(manifest).sort(), Object.keys(OVERLAYS).sort());
  });

  it('every sheet is a WebP from a CC0 glitch-overlays FLA, lean enough to ship', async () => {
    const { webpSize } = await import('../tools/overlays/build.mjs');
    let total = 0;
    for (const [key, m] of Object.entries(manifest)) {
      assert.match(m.src, /^glitch-overlays\/[A-Za-z0-9_]+\.fla$/, key); // G678: letter_A_overlay ...
      assert.match(m.fla, /^[0-9a-f]{40}$/, key);
      // G765: a paged sheet (the Glitchmas Cracker) is several files, each within 4096 px.
      for (const file of m.pages ? m.pages.map((p) => p.file) : [m.file]) {
        const buf = readFileSync(join(pub, 'assets/sprites/overlays', file));
        const [w, h] = webpSize(buf);
        assert.ok(w <= 4096 && h <= (m.pages ? 4096 : 16383), `${key} ${file} ${w}x${h}`);
        // @Nx names carry the scale (textures.js resolutionOfUrl), so the logical size is the stage box.
        if (m.scale !== 1) assert.match(file, new RegExp(`@${m.scale}x\\.webp$`), key);
        total += buf.length;
      }
      const bytes = m.pages ? m.pages.reduce((n, p) => n + p.bytes, 0) : m.bytes;
      assert.ok(bytes <= 1_600_000, `${key} is ${bytes} bytes`);
    }
    // 17.7 MB as built (the seven rainbows are 1.25-1.5 MB each at 30 fps, as overlay-art's are; each loads when first
    // shown). Lane art 2026-11-08 added 1.8 MB: the slather splatter, click_to_prime, eyeballing, the teleporter, the subway window.
    // G678 added 0.5 MB: the 27 one-frame letter indicators (about 18 KB each).
    // G892 added 0.24 MB: the nine skill-package words other players see in a bubble (16-64 KB each).
    // W265 added ~4.2 MB: rainbow_goodjob, emo_bear_hug, firefly_jar_plus_one, rook_fly_up, sonic_boom, rook_familiar, and 5 machine pop-outs.
    // I1110 added 1.5 MB: rainbow_maxQuoinsToday, like the other rainbows.
    // I1109 added 2.5 MB: Esquibeth's two walks (0.8 and 1.5 MB, freed when each is over), a note's glow, the note at her hand, the sound icons.
    assert.ok(total < 27_500_000, `${total} bytes in all`);
  });

  it('I1109: a tracked sheet (Esquibeth\'s walks) moves its cell to where the frame is, and a held sheet is freed', async () => {
    const { playOverlay, setMoreOverlays, holdMoreOverlay } = await overlays();
    const row = { kind: 'sheet', fla: 'f'.repeat(40), fps: 10, frames: 2, stage: [100, 100], box: [0, 0, 20, 30], track: [[10, 20], [40, 50]], file: 'x.webp', scale: 1, cell: [20, 30], cols: 2, order: [0, 1] };
    setMoreOverlays({ walk: row });
    try {
      const at = async (holdMs) => {
        const h = playOverlay(FAKE_PIXI, 'walk', { layer: { addChild() {} }, at: () => ({ x: 500, y: 400 }), wh: 200, holdMs });
        await flush(4);
        const { x, y, width, height } = h.sprite;
        h.stop();
        await flush(2);
        return [x, y, width, height];
      };
      // wh 200 over a 100 px stage: 2x; the stage's corner is at 400, 200.
      assert.deepEqual(await at(0), [420, 240, 40, 60]);
      assert.deepEqual(await at(150), [480, 300, 40, 60]);
      const held = holdMoreOverlay('nothing');
      assert.equal(await held.ready, false);
      held.release();
    } finally { setMoreOverlays(null); }
  });

  it('is not one of the overlay-art keys (two manifests, no overlap)', () => {
    const first = JSON.parse(read('assets/sprites/overlays/overlays.json'));
    for (const key of Object.keys(manifest)) assert.ok(!first[key], key);
  });
});

describe('OVERLAY_USES against GSJS', { skip: !hasGsjs && 'glitch-GameServerJS is not beside the game' }, () => {
  it('show_rainbow is a 400 x 400 pc_overlay for 4 s (player.js 3014-3029)', async () => {
    const { RAINBOW, OVERLAY_USES } = await overlays();
    const b = block('players/player.js', 'function show_rainbow');
    assert.match(b, /var duration = 4000;/);
    assert.match(b, /width: 400,\s*height: 400/);
    assert.deepEqual({ ...RAINBOW }, { wh: 400, durationMs: 4000 });
    for (const key of ['rainbow_100coinstoday', 'rainbow_150coinstoday', 'rainbow_maxrelax', 'rainbow_superharvest', 'rainbow_spindoctor', 'rainbow_superdonation', 'rainbow_randomkindness', 'charades_gameover']) {
      assert.equal(OVERLAY_USES[key].wh, 400, key);
      assert.equal(OVERLAY_USES[key].durationMs, 4000, key);
      assert.ok(manifest[key], key);
    }
    assert.match(src('players/inc_stats.js'), /top == 150\)\{\s*this\.show_rainbow\('rainbow_150coinstoday'\);\s*\}else\{\s*this\.show_rainbow\('rainbow_100coinstoday'\);/);
    assert.match(src('items/include/trants.js'), /show_rainbow\('rainbow_superharvest', 1000\)/);
    assert.equal(OVERLAY_USES.rainbow_superharvest.delayMs, 1000);
    assert.match(src('items/npc_spinning_wheel.js'), /if \(currants >= 500\) targetPC\.show_rainbow\('rainbow_spindoctor'\)/);
    assert.match(src('items/include/shrines.js'), /if \(is_chance\(0\.01\) \|\| pc\.buffs_has\("max_luck"\)\)\{\s*pc\.show_rainbow\('rainbow_superdonation'\)/);
    assert.match(src('items/catalog_buffs.js'), /pc\.show_rainbow\('charades_gameover'\)/);
    assert.match(src('items/random_kindness.js'), /target\.show_rainbow\('rainbow_randomkindness'\)/);
    // The sounds the switch pairs (3038-3065).
    assert.match(b + src('players/player.js'), /case 'rainbow_maxrelax':\s*this\.announce_sound\('RAINBOW_MAXRELAX'/);
    assert.equal(OVERLAY_USES.rainbow_150coinstoday.sound, undefined);
  });

  it('I1110: the day\'s quoin limit shows an arc that names it: 100, 150, or "max quoins today!"', async () => {
    const { OVERLAY_USES, RAINBOW, quoinLimitRainbow } = await overlays();
    const { quoinDailyLimitFor } = await import('../public/js/quoins.js?v=42ba405b');
    assert.equal(quoinLimitRainbow(quoinDailyLimitFor([])), 'rainbow_100coinstoday');
    for (const tier of [1, 2, 3, 4]) assert.equal(quoinLimitRainbow(quoinDailyLimitFor([`daily_quoin_limit_${tier}`])), 'rainbow_maxQuoinsToday', `tier ${tier}`);
    assert.equal(quoinLimitRainbow(quoinDailyLimitFor(['daily_quoin_limit_5'])), 'rainbow_150coinstoday');
    assert.equal(quoinLimitRainbow(200), 'rainbow_maxQuoinsToday');
    const u = OVERLAY_USES.rainbow_maxQuoinsToday;
    assert.deepEqual([u.wh, u.durationMs, u.loop, u.sound], [RAINBOW.wh, 4000, false, 'RAINBOW_100COINSTODAY']);
    assert.equal(manifest.rainbow_maxQuoinsToday.src, 'glitch-overlays/rainbow_maxQuoinsToday.fla');
  });

  it('I1054: rainbow_youdidit for High Jumper, the Rook Egg and Rainbow Run (inc_quests.js 413-415, 1282-1285)', async () => {
    const { OVERLAY_USES, rainbowSound, setMoreOverlays, showRainbow } = await overlays();
    const quests = src('players/inc_quests.js');
    assert.match(quests, /if \(in_array\(quest_class, \['high_jump', 'rook_egg_smash'\]\)\)\{\s*this\.show_rainbow\('rainbow_youdidit'\);/);
    assert.match(quests, /apiSetTimer\('rainbow_run_victory', 2500\)\s*this\.show_rainbow\('rainbow_youdidit'\);\s*this\.playEmotionAnimation\('happy'\);/);
    assert.equal(OVERLAY_USES.rainbow_youdidit.wh, 400);
    // Its sheet is in the first manifest, so showRainbow must not look for it in this one.
    const first = JSON.parse(read('assets/sprites/overlays/overlays.json'));
    assert.ok(first.rainbow_youdidit && !manifest.rainbow_youdidit);
    assert.ok(existsSync(join(pub, 'assets/sprites/overlays', first.rainbow_youdidit.file)));
    const { SOUND_ALIASES, SOUND_FILES } = await import('../public/js/sound-keys.js?v=b4692b1e');
    const key = rainbowSound('rainbow_youdidit');
    assert.equal(key, 'RAINBOW_YOUDIDIT');
    assert.ok(existsSync(join(pub, SOUND_FILES[key] || SOUND_FILES[SOUND_ALIASES[key]])), 'its sound is a file we ship');
    let asked = 0;
    setMoreOverlays({ get rainbow_youdidit() { asked += 1; return null; } });
    const h = showRainbow(null, 'rainbow_youdidit', { layer: null, at: () => ({ x: 0, y: 0 }) });
    assert.equal(typeof h.cancel, 'function', 'played by overlay-art.js');
    await h.done;
    assert.equal(asked, 0);
    setMoreOverlays(null);
    // Where the two quests finish.
    assert.match(read('js/quest-rooms/top-of-tree.js'), /ctx\.turnIn\(\)\.then\(\(\) => \{\s*if \(ctx\.data\.leaving\) return;\s*youDidIt\(ctx\);/);
    assert.match(read('game.js'), /onDismiss: \(\) => \{\s*playerRainbow\('rainbow_youdidit'\);\s*setTimeout\(\(\) => returnFromRookWoods\(\), 2500\);/);
  });

  it('fox_bait_ignite: 150 px, delta_x 60 toward the facing, delta_y -80, 4 s (fox_bait.js 115-138)', async () => {
    const { OVERLAY_USES } = await overlays();
    const b = block('items/fox_bait.js', "overlay_key_to_url('fox_bait_ignite')");
    assert.match(b, /delta_x = -60;[\s\S]*delta_x = 60;/);
    assert.match(b, /duration: 4000/);
    assert.match(b, /delta_y: -80,\s*width: 150,\s*height: 150,\s*locking: true/);
    assert.deepEqual([OVERLAY_USES.fox_bait_ignite.wh, OVERLAY_USES.fox_bait_ignite.dx, OVERLAY_USES.fox_bait_ignite.dy, OVERLAY_USES.fox_bait_ignite.durationMs], [150, 60, -80, 4000]);
  });

  it('321_countdown: a 350 px vp_overlay at x 50%, top_y 50%, for 4 s (shared_instance_manager.js 672-683, inc_race.js 200-211)', async () => {
    const { OVERLAY_USES } = await overlays();
    for (const [file, key] of [['groups/shared_instance_manager.js', "overlay_key_to_url('321_countdown')"], ['locations/inc_race.js', "overlay_key_to_url('321_countdown')"]]) {
      const b = block(file, key);
      assert.match(b, /duration: 4000/);
      assert.match(b, /width: 350/);
    }
    assert.match(block('groups/shared_instance_manager.js', "overlay_key_to_url('321_countdown')"), /x: '50%',\s*top_y: '50%'/);
    const u = OVERLAY_USES['321_countdown'];
    assert.deepEqual([u.wh, u.durationMs, u.x, u.topY], [350, 4000, 0.5, 0.5]);
  });

  it('rook feathers: 3 s after 1 s, 220 px over the attacker (inc_rook.js 746-755), 200 over the shrine (shrines.js 1078-1087)', async () => {
    const { OVERLAY_USES } = await overlays();
    const b = block('locations/inc_rook.js', "swf_url:overlay_key_to_url('rook_feathers_falling')", 2);
    assert.match(b, /y: pc\.y - 220,[\s\S]*duration:3000,\s*delay_ms:1000/);
    assert.match(block('items/include/shrines.js', "overlay_key_to_url('rook_feathers_falling')"), /y: this\.y - 200/);
    const u = OVERLAY_USES.rook_feathers_falling;
    assert.deepEqual([u.dy, u.durationMs, u.delayMs], [-220, 3000, 1000]);
    assert.match(read('js/features/rook-attack-feature.js'), /featherFall\(engine, spr, -200\)/);
  });

  it('dice: two 56 px dice at delta_x -20 and 20, delta_y -120, 6 s, left lands at 1 s, right at 2 s; the 12-sided die at 2 s', async () => {
    const { OVERLAY_USES } = await overlays();
    const d = src('items/dice.js');
    assert.match(d, /state: 'spin',\s*duration: 6000/);
    assert.match(d, /delta_x: -20,\s*delta_y: -120,\s*width: 56,\s*height: 56/);
    assert.match(d, /rsp\.delta_x = 20;/);
    assert.match(d, /'onDiceRollCompleteLeft', 1000\);\s*this\.apiSetTimer\('onDiceRollCompleteRight', 2000\)/);
    const t = src('items/dice_12sided.js');
    assert.match(t, /'onDiceRollLand', 2000\)/);
    assert.match(t, /state: 'roll_'\+giant/);
    assert.deepEqual([...OVERLAY_USES.dice_overlay.rollAfterMs], [1000, 2000]);
    assert.deepEqual([...OVERLAY_USES.twelve_sided_die.rollAfterMs], [2000]);
    // Every giant the source can roll has a state (dice_12sided.js choices).
    for (const g of ['alph', 'cosma', 'friendly', 'grendaline', 'humbaba', 'lem', 'mab', 'pot', 'spriggan', 'ti', 'zille', 'rook']) {
      assert.ok(manifest.twelve_sided_die.states[`roll_${g}`], g);
    }
    for (let n = 1; n <= 6; n += 1) assert.ok(manifest.dice_overlay.states[`roll${n}`], n);
  });

  it('the rest: musicblock notes, petrified rock, powders, shrine power-up, glow, hell hole arrow, crown indicators', async () => {
    const { OVERLAY_USES: U } = await overlays();
    assert.match(block('items/musicblock_b_brown_01.js', "overlay_key_to_url('musicblock_notes')"), /delta_x: 140,\s*delta_y: -100,\s*width: 180,\s*height: 180/);
    assert.deepEqual([U.musicblock_notes.dx, U.musicblock_notes.dy, U.musicblock_notes.wh], [140, -100, 180]);
    assert.match(block('items/petrified_rock_small.js', "overlay_key_to_url('petrified_rock_open_overlay')"), /duration: 2000,[\s\S]*delta_y: -115/);
    assert.deepEqual([U.petrified_rock_open_overlay.durationMs, U.petrified_rock_open_overlay.dy], [2000, -115]);
    assert.match(block('items/fertilidust.js', "overlay_key_to_url('target_effect_powder_extreme')"), /duration: 5400,\s*delay_ms: 2000,\s*delta_x: 25,\s*delta_y: 200,\s*width: 300/);
    assert.match(block('items/fertilidust_lite.js', "overlay_key_to_url('target_effect_powder_mild')"), /duration: 4300,[\s\S]*delta_x: 75,\s*delta_y: 200,\s*width: 300/);
    assert.deepEqual([U.target_effect_powder_extreme.durationMs, U.target_effect_powder_extreme.dx, U.target_effect_powder_mild.durationMs, U.target_effect_powder_mild.dx], [5400, 25, 4300, 75]);
    assert.match(block('items/include/shrines.js', "swf_url:overlay_key_to_url('shrine_power_up')"), /x: this\.x - 40,\s*y: this\.y \+ 10,\s*delay_ms: 1000,\s*duration: 10000/);
    assert.deepEqual([U.shrine_power_up.dx, U.shrine_power_up.dy, U.shrine_power_up.delayMs, U.shrine_power_up.durationMs], [-40, 10, 1000, 10000]);
    assert.match(src('locations/inc_rook.js'), /this\.sendGlowMsg\(pc\.tsid, pc\.tsid, true\);/);
    assert.match(block('quests/hell_hole.js', "overlay_key_to_url('right_arrow')"), /x: '50%',\s*top_y: '15%',\s*width: 75/);
    assert.deepEqual([U.right_arrow.wh, U.right_arrow.x, U.right_arrow.topY], [75, 0.5, 0.15]);
    assert.match(block('players/inc_games.js', "overlay_key_to_url('crown_game_indicator_you')"), /width: 140,\s*y: '88%',\s*x: 70,/);
    assert.match(block('players/inc_games.js', "overlay_key_to_url('crown_game_indicator_someone_else')"), /width: 100,\s*y: '91%',\s*x: '94%',/);
    assert.deepEqual([U.crown_game_indicator_you.wh, U.crown_game_indicator_you.xPx, U.crown_game_indicator_you.y], [140, 70, 0.88]);
    assert.deepEqual([U.crown_game_indicator_someone_else.wh, U.crown_game_indicator_someone_else.x, U.crown_game_indicator_someone_else.y], [100, 0.94, 0.91]);
    assert.match(block('groups/shared_instance_manager.js', "overlay_key_to_url('game_of_crowns_throbber')"), /width: 200,\s*y: '50%',\s*x: '50%'/);
    assert.match(block('items/glitchmas_cracker.js', "'crackerPull', 3167"), /state: 'grab'/);
    // The grab clip runs 96 frames at 30 fps, about the 3167 ms until the pop.
    const grab = manifest.glitchmas_cracker.states.grab;
    assert.ok(Math.abs((grab.frames * 1000) / manifest.glitchmas_cracker.fps - 3167) < 100);
  });

  it('G892: the skill-package words are built for the others\' bubble; the actor sees word_progress (inc_skill_packages.js 256-314)', () => {
    const sp = src('players/inc_skill_packages.js');
    assert.match(sp, /word_progress: args\.word_progress/);
    // The bubble to everyone else: pc_overlay, bubble: true, 40 (bubble_width) x 40, delta_y -110, swf_url of the overlay.
    assert.match(sp, /bubble: true,\s*width: args\.bubble_width \? args\.bubble_width : 40,\s*height: 40/);
    assert.match(sp, /this\.location\.apiSendAnnouncementX\(anncx, this\)/);
    for (const key of ['pig_pet', 'pig_nibble', 'chicken_squeeze', 'butterfly_milk', 'butterfly_massage', 'trant_pet', 'trant_harvest', 'jellisac_scoop', 'rooked_revive']) {
      const m = manifest[key];
      assert.ok(m, key);
      assert.equal(m.frames, 20, key);
      assert.ok(m.bytes < 70000, `${key} stays small for phones (${m.bytes})`);
      assert.equal(m.src, `glitch-overlays/${key}.fla`);
    }
    const client = join(root, '..', 'glitch-client/com/tinyspeck/engine/view/gameoverlay/InLocationAnnouncementOverlay.as');
    if (existsSync(client)) assert.match(readFileSync(client, 'utf8'), /\} else if \(annc\.word_progress\) \{\s*_art_view = word_progress_bar;\s*\}\s*else if \(annc\.swf_url\)/);
  });
});

describe('js/overlays.js players', () => {
  it('playOverlay stands the art on its point (center_bottom), fits wh, fades, then ends', async () => {
    const { playOverlay } = await overlays();
    const added = [];
    const layer = { destroyed: false, addChild: (s) => added.push(s) };
    const h = playOverlay(FAKE_PIXI, 'rainbow_maxrelax', { layer, at: () => ({ x: 500, y: 300 }), wh: 400, durationMs: 4000, loop: false, holdMs: 2000 });
    await flush(4);
    const s = added[0];
    assert.ok(s, 'a sprite');
    const m = manifest.rainbow_maxrelax;
    const k = 400 / Math.max(...m.stage);
    assert.ok(Math.abs(s.width - m.box[2] * k) < 0.01);
    assert.ok(Math.abs(s.x - (500 - (m.stage[0] * k) / 2 + m.box[0] * k)) < 0.01);
    assert.ok(Math.abs(s.y - (300 - m.stage[1] * k + m.box[1] * k)) < 0.01);
    assert.equal(s.alpha, 1);
    h.stop();
    await flush(2);
    assert.equal(await h.done, false);
    assert.ok(s.destroyed);
  });

  it('G765: the Glitchmas Cracker draws each cell from its page (every page fits a 4096 px texture)', async () => {
    const { cellRect, sheetTexture } = await import('../public/js/overlay-art.js?v=2d1236e3');
    const c = manifest.glitchmas_cracker;
    const perPage = c.cols * c.pageRows;
    const last = Math.max(...c.order);
    assert.deepEqual(cellRect(c, 0), { x: 0, y: 0, w: c.cell[0], h: c.cell[1], page: 0 });
    assert.deepEqual(cellRect(c, perPage + 7), { x: 2 * c.cell[0], y: c.cell[1], w: c.cell[0], h: c.cell[1], page: 1 });
    const r = cellRect(c, last);
    assert.equal(r.page, c.pages.length - 1);
    assert.equal(r.y, (Math.floor(last / c.cols) - r.page * c.pageRows) * c.cell[1]);
    for (const [cell, page] of [[3, 0], [perPage, 1], [last, c.pages.length - 1]]) {
      const t = sheetTexture(FAKE_PIXI, 'glitchmas_cracker', c, cell);
      const label = String(t.source?.label || t.label || '');
      assert.match(label, new RegExp(`overlays/${c.pages[page].file.replace('.', '\\.')}\\?`), `cell ${cell}`);
    }
  });

  it('the dice: two overlays spin, then each lands on its own roll state', async () => {
    const { playDice } = await overlays();
    const layer = { destroyed: false, addChild() {} };
    const [left, right] = playDice(FAKE_PIXI, { layer, at: () => ({ x: 0, y: 0 }), values: [3, 5], rollAfterMs: [0, 5] });
    assert.equal(left.state, 'spin');
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(left.state, 'roll3');
    assert.equal(right.state, 'roll5');
    const [twelve] = playDice(FAKE_PIXI, { layer, at: () => ({ x: 0, y: 0 }), values: 'rook', twelve: true, holdMs: 2500 });
    assert.equal(twelve.state, 'roll_rook');
    for (const h of [left, right, twelve]) h.stop();
  });

  it('windowPlacement: top_y puts the stage top edge at that fraction (InWindowAnnouncementOverlay.as 286-295)', async () => {
    const { windowPlacement } = await overlays();
    const m = manifest['321_countdown'];
    const rect = { width: 960, height: 400, scale: 1 };
    const at = windowPlacement(m, rect, { wh: 350, x: 0.5, topY: 0.5 });
    const k = 350 / Math.max(...m.stage);
    assert.ok(Math.abs(at.top - (200 + m.box[1] * k)) < 0.01);
    assert.ok(Math.abs(at.left - (480 - (m.stage[0] * k) / 2 + m.box[0] * k)) < 0.01);
  });

  it('moreFrameAt: a state plays its own frames; a non-looping timeline holds its last frame', async () => {
    const { moreFrameAt } = await overlays();
    const c = manifest.glitchmas_cracker;
    assert.equal(moreFrameAt(c, 0, { state: 'grab' }), c.states.grab.from);
    assert.equal(moreFrameAt(c, 60_000, { state: 'grab' }), c.states.grab.from + c.states.grab.frames - 1);
    assert.ok(moreFrameAt(c, 60_000, { state: 'waiting' }) < c.states.waiting.frames);
    const r = manifest.rainbow_superharvest;
    assert.equal(moreFrameAt(r, 60_000, { loop: false }), r.frames - 1);
  });
});

describe('G441: the super harvest arc drawn from its SVG frames on dense screens', () => {
  const r = manifest.rainbow_superharvest;
  const vfile = join(pub, 'assets/sprites/overlays', r.vector.file);

  it('the build keeps the arc\'s SVG frames beside the sheet, one per unique frame, lean', () => {
    assert.equal(r.vector.file, 'rainbow_superharvest.frames.json');
    assert.equal(r.vector.order.length, r.frames);
    const data = JSON.parse(readFileSync(vfile, 'utf8'));
    assert.equal(data.frames.length, r.vector.frames);
    // 0.82 MB as built (about 100 KB gzipped), under the 1.3 MB sheet.
    assert.ok(readFileSync(vfile).length < 1_000_000);
    // G446: every 400 px rainbow (and the charades arc); G448: the other FLA overlays the audit found soft.
    for (const [key, m] of Object.entries(manifest)) assert.equal(Boolean(m.vector), /^rainbow_|^charades_gameover$/.test(key) || G448_MORE.includes(key) || G397_VECTOR.includes(key) || SHARP1_MORE.includes(key) || SHARP2_VECTOR.includes(key) || G379_VECTOR.includes(key) || ART_NOV8_VECTOR.includes(key) || G892_VECTOR.includes(key) || W265_VECTOR.includes(key), key);
  });

  it('vectorDensity: the sheet on a 1x screen, the SVG frames from 1.5 device px per stage px, capped', async () => {
    const { overlayDensity, vectorDensity, VECTOR_MAX_SIDE } = await overlays();
    const at = (resolution) => vectorDensity(r, overlayDensity(r, { wh: 400, resolution }));
    assert.equal(at(1), 0);
    assert.equal(at(1.2), 0);
    assert.equal(at(2), Math.ceil((400 / 330) * 2 * 4) / 4);
    assert.ok(at(3.3) >= (400 / 330) * 3.3);
    assert.ok(at(40) * Math.max(r.box[2], r.box[3]) <= VECTOR_MAX_SIDE + 1);
    assert.equal(vectorDensity(manifest.click_to_donate, 4), 0, 'no SVG frames: the sheet');
  });

  it('vectorFrameSvgs: each frame carries only the shared shapes it uses, sized to the canvas', async () => {
    const { vectorFrameSvgs } = await overlays();
    const data = JSON.parse(readFileSync(vfile, 'utf8'));
    const svgs = vectorFrameSvgs(data, 755, 473);
    assert.equal(svgs.length, data.frames.length);
    for (const svg of svgs) {
      assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="755" height="473" viewBox="/);
      const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
      for (const m of svg.matchAll(/#(_[a-z]+\d+)/g)) assert.ok(ids.has(m[1]), `${m[1]} defined`);
      assert.ok(svg.length < data.defs.length, 'not the whole shared set');
    }
  });

  it('playOverlay draws the SVG frames on a dense screen and the sheet on a 1x one, at the same size', async () => {
    const { playOverlay } = await overlays();
    const savedFetch = globalThis.fetch;
    const savedImage = globalThis.Image;
    const draws = [];
    const vtext = readFileSync(vfile, 'utf8');
    globalThis.fetch = async (url) => (String(url).includes(r.vector.file) ? { ok: true, json: async () => JSON.parse(vtext) } : savedFetch(url));
    globalThis.Image = class { constructor() { this.complete = true; } async decode() {} };
    const pixi = {
      ...FAKE_PIXI,
      CanvasSource: class { constructor(o) { Object.assign(this, o); this.updates = 0; } update() { this.updates += 1; } },
      Texture: class { constructor(o) { Object.assign(this, o); } once() {} destroy() { this.destroyed = true; } },
    };
    const savedDoc = globalThis.document;
    globalThis.document = { ...savedDoc, createElement: () => ({ width: 0, height: 0, getContext: () => ({ clearRect() {}, drawImage: (img, x, y, w, h) => draws.push([w, h]) }) }) };
    try {
      const play = async (resolution) => {
        const added = [];
        const layer = { destroyed: false, addChild: (s) => added.push(s) };
        const h = playOverlay(pixi, 'rainbow_superharvest', { layer, at: () => ({ x: 500, y: 300 }), wh: 400, durationMs: 4000, loop: false, holdMs: 2000, resolution });
        await flush(6);
        h.stop();
        await flush(2);
        await h.done;
        return { h, s: added[0] };
      };
      const dense = await play(3.3);
      assert.equal(dense.h.art, 'vector');
      assert.ok(dense.s.texture.source instanceof pixi.CanvasSource);
      assert.ok(dense.s.texture.source.resolution >= (400 / 330) * 3.3);
      assert.ok(draws.length >= 1 && draws[0][0] >= r.box[2] * 4, 'drawn at the screen\'s density');
      // R59b: the sprite shows the frame's shared texture, freed with the frames after the linger.
      assert.ok(dense.s.texture.destroyed || (await overlays()).vectorArtStats().some((e) => e.id.startsWith('rainbow_superharvest@') && e.lingering), 'the frame texture goes with the frames');
      const flat = await play(1);
      assert.equal(flat.h.art, 'sheet');
      assert.ok(Math.abs(dense.s.width - flat.s.width) < 0.01 && Math.abs(dense.s.y - flat.s.y) < 0.01);
    } finally {
      globalThis.fetch = savedFetch;
      globalThis.Image = savedImage;
      globalThis.document = savedDoc;
    }
  });

  it('G446: the other rainbows keep SVG frames too, each under 1 MB, and their callers pass the resolution', () => {
    for (const key of ['rainbow_100coinstoday', 'rainbow_150coinstoday', 'rainbow_maxQuoinsToday', 'rainbow_maxrelax', 'rainbow_spindoctor', 'rainbow_superdonation', 'rainbow_randomkindness', 'charades_gameover']) {
      const m = manifest[key];
      assert.equal(m.vector.file, `${key}.frames.json`, key);
      assert.equal(m.vector.order.length, m.frames, key);
      const data = readFileSync(join(pub, 'assets/sprites/overlays', m.vector.file));
      assert.equal(data.length, m.vector.bytes, key);
      assert.ok(data.length < 1_000_000, key);
    }
    assert.match(read('js/features/meditation-feature.js'), /showRainbow\(engine\.PIXI, 'rainbow_maxrelax', \{[^}]*\}\), resolution: engine\.resolution \|\| 1 \}\)/);
    assert.match(read('js/features/player-verbs-mp-feature.js'), /showRainbow\(engine\.PIXI, 'charades_gameover', \{[^}]*\}\), resolution: engine\.resolution \|\| 1 \}\)/);
  });

  it('G446: overlay-art\'s rainbows (you did it, fully revived, secret spot) keep SVG frames; playSheetOverlay draws them on a dense screen', async () => {
    const art = JSON.parse(readFileSync(join(pub, 'assets/sprites/overlays/overlays.json'), 'utf8'));
    for (const key of ['rainbow_youdidit', 'rainbow_fullyrevived', 'rainbow_secretspot']) {
      assert.equal(art[key].vector.file, `${key}.frames.json`, key);
      assert.equal(art[key].vector.order.length, art[key].frames, key);
    }
    // Nothing shows the race winner's rainbow (desk decisions), so it has no SVG frames.
    assert.ok(!art.rainbow_winner.vector);
    for (const f of ['player-verbs-mp-feature', 'rook-attack-feature', 'secret-spots-feature']) assert.match(read(`js/features/${f}.js`), /resolution: engine\.resolution \|\| 1/, f);
    const oa = await import('../public/js/overlay-art.js?v=2d1236e3');
    const ov = await overlays();
    assert.equal(ov.vectorDensity, oa.vectorDensity, 'one vector path');
    const y = art.rainbow_youdidit;
    const vtext = readFileSync(join(pub, 'assets/sprites/overlays', y.vector.file), 'utf8');
    const savedFetch = globalThis.fetch;
    const savedImage = globalThis.Image;
    const savedDoc = globalThis.document;
    const draws = [];
    globalThis.fetch = async (url) => {
      if (String(url).includes('overlays.json')) return { ok: true, json: async () => art };
      if (String(url).includes(y.vector.file)) return { ok: true, json: async () => JSON.parse(vtext) };
      return savedFetch(url);
    };
    globalThis.Image = class { constructor() { this.complete = true; } async decode() {} };
    globalThis.document = { ...savedDoc, createElement: () => ({ width: 0, height: 0, getContext: () => ({ clearRect() {}, drawImage: (img, x, yy, w, h) => draws.push([w, h]) }) }) };
    const pixi = {
      ...FAKE_PIXI,
      CanvasSource: class { constructor(o) { Object.assign(this, o); } update() {} },
      Texture: class { constructor(o) { Object.assign(this, o); } once() {} destroy() { this.destroyed = true; } },
    };
    try {
      const play = async (resolution) => {
        const added = [];
        const layer = { destroyed: false, addChild: (sp) => added.push(sp) };
        const h = oa.playSheetOverlay(pixi, 'rainbow_youdidit', { layer, at: () => ({ x: 500, y: 300 }), wh: 400, durationMs: 4000, loop: false, holdMs: 2000, resolution });
        await flush(6);
        h.stop();
        await flush(2);
        await h.done;
        return { h, sp: added[0] };
      };
      const dense = await play(3.3);
      assert.equal(dense.h.art, 'vector');
      assert.ok(dense.sp.texture.source instanceof pixi.CanvasSource);
      assert.ok(draws.length >= 1 && draws[0][0] >= y.box[2] * 4);
      assert.ok(dense.sp.texture.destroyed || oa.vectorArtStats().some((e) => e.id.startsWith('rainbow_youdidit@') && e.lingering));
      const flat = await play(1);
      assert.equal(flat.h.art, 'sheet');
      assert.ok(Math.abs(dense.sp.width - flat.sp.width) < 0.01 && Math.abs(dense.sp.y - flat.sp.y) < 0.01);
    } finally {
      globalThis.fetch = savedFetch;
      globalThis.Image = savedImage;
      globalThis.document = savedDoc;
    }
  });

  it('G448: the decoded frames are held while a rainbow plays, shared by one that overlaps, and let go after the last ends', async (t) => {
    const ov = await overlays();
    const { holdVectorArt, vectorArtStats, VECTOR_LINGER_MS } = ov;
    const vtext = readFileSync(vfile, 'utf8');
    const savedFetch = globalThis.fetch;
    const savedImage = globalThis.Image;
    const savedDoc = globalThis.document;
    let fetches = 0;
    const imgs = [];
    globalThis.fetch = async (url) => {
      if (String(url).includes(r.vector.file)) {
        fetches += 1;
        return { ok: true, json: async () => JSON.parse(vtext) };
      }
      return savedFetch(url);
    };
    globalThis.Image = class { constructor() { this.complete = true; imgs.push(this); } async decode() {} removeAttribute(n) { if (n === 'src') delete this.src; } };
    const canvases = [];
    globalThis.document = { ...savedDoc, createElement: () => { const c = { width: 0, height: 0, getContext: () => ({ clearRect() {}, drawImage() {} }) }; canvases.push(c); return c; } };
    const pixi = {
      ...FAKE_PIXI,
      CanvasSource: class { constructor(o) { Object.assign(this, o); } update() {} },
      Texture: class { constructor(o) { Object.assign(this, o); } once() {} destroy() { this.destroyed = true; } },
    };
    t.mock.timers.enable({ apis: ['setTimeout'] });
    try {
      const id = (d) => `rainbow_superharvest@${d}`;
      const a = holdVectorArt('rainbow_superharvest', r, 2.75);
      const b = holdVectorArt('rainbow_superharvest', r, 2.75);
      assert.equal(a.ready, b.ready, 'one decode for both');
      const art = await a.ready;
      // R59d: fetched at most once in this file (an earlier test may have left the text kept).
      const fetched = fetches;
      assert.ok(fetched <= 1);
      assert.equal(art.imgs.length, r.vector.frames);
      a.release();
      a.release();
      assert.deepEqual(vectorArtStats().find((e) => e.id === id(2.75)), { id: id(2.75), users: 1, lingering: false }, 'the overlapping one still draws');
      b.release();
      assert.equal(vectorArtStats().find((e) => e.id === id(2.75)).lingering, true);
      // Played again within the linger: the same frames.
      const c = holdVectorArt('rainbow_superharvest', r, 2.75);
      assert.equal(c.ready, a.ready);
      c.release();
      t.mock.timers.tick(VECTOR_LINGER_MS);
      await new Promise((res) => setImmediate(res));
      assert.equal(vectorArtStats().find((e) => e.id === id(2.75)), undefined, 'let go');
      assert.equal(art.imgs.length, 0);
      assert.ok(imgs.every((img) => img.src === undefined), 'every image\'s src dropped');
      // Twice in a row after that: decoded again, from the SVG text kept since the first (R59d: no
      // second fetch, parse or build), and at another density too.
      const d = holdVectorArt('rainbow_superharvest', r, 2.75);
      assert.notEqual(d.ready, a.ready);
      assert.equal((await d.ready).imgs.length, r.vector.frames);
      const e = holdVectorArt('rainbow_superharvest', r, 3.25);
      assert.equal((await e.ready).imgs.length, r.vector.frames);
      e.release();
      assert.equal(fetches, fetched);
      assert.ok(ov.vectorTextStats().some((x) => x.url.includes(r.vector.file) && x.chars > 0), 'the text is kept');
      d.release();
      t.mock.timers.tick(VECTOR_LINGER_MS);
      await new Promise((res) => setImmediate(res));
      // playOverlay holds them (at a density no earlier test left lingering) for its life and lets the texture, its canvas and the hold go at the end.
      const layer = { destroyed: false, addChild() {} };
      const h = ov.playOverlay(pixi, 'rainbow_superharvest', { layer, at: () => ({ x: 500, y: 300 }), wh: 400, durationMs: 4000, loop: false, holdMs: 2000, resolution: 2.6 });
      for (let i = 0; i < 6; i += 1) {
        await new Promise((res) => setImmediate(res));
        const q = rafQueue;
        rafQueue = [];
        for (const fn of q) fn(0);
      }
      assert.equal(h.art, 'vector');
      assert.equal(vectorArtStats().filter((e) => e.users > 0).length, 1);
      h.stop();
      for (let i = 0; i < 3; i += 1) {
        await new Promise((res) => setImmediate(res));
        const q = rafQueue;
        rafQueue = [];
        for (const fn of q) fn(0);
      }
      await h.done;
      assert.equal(vectorArtStats().filter((e) => e.users > 0).length, 0);
      t.mock.timers.tick(VECTOR_LINGER_MS);
      await new Promise((res) => setImmediate(res));
      // R59b: the overlay's own canvas at its end, the shared frames' canvases with the frames.
      assert.ok(canvases.length > 0 && canvases.every((c) => c.width === 0), 'the canvas pixels go with the textures');
      assert.equal(vectorArtStats().filter((e) => /@(2\.75|3\.25)$/.test(e.id)).length, 0);
    } finally {
      t.mock.timers.reset();
      globalThis.fetch = savedFetch;
      globalThis.Image = savedImage;
      globalThis.document = savedDoc;
    }
  });

  it('G448: the powders, notes, splashes, countdown, puffs, marker, giant love, cracker, Rook overlays and the phantom keep SVG frames, states and all', () => {
    const art = JSON.parse(readFileSync(join(pub, 'assets/sprites/overlays/overlays.json'), 'utf8'));
    for (const [rows, keys] of [[manifest, [...G448_MORE, ...G397_VECTOR]], [art, G448_ART]]) {
      for (const key of keys) {
        const m = rows[key];
        assert.equal(m.vector.file, `${key}.frames.json`, key);
        assert.equal(m.vector.order.length, m.frames, key);
        const data = readFileSync(join(pub, 'assets/sprites/overlays', m.vector.file));
        assert.equal(data.length, m.vector.bytes, key);
        assert.equal(JSON.parse(data).frames.length, m.vector.frames, key);
        assert.ok(data.length < 2_100_000, key);
      }
    }
    // Every overlays.json row with SVG frames is a G446 rainbow or one of these.
    for (const [key, m] of Object.entries(art)) assert.equal(Boolean(m.vector), /^rainbow_(youdidit|fullyrevived|secretspot)$/.test(key) || G448_ART.includes(key) || SHARP1_ART.includes(key), key);
    // game.js sets the default resolution, so callers that pass none (puffs, the marker, giant love) draw them too.
    assert.match(read('game.js'), /setOverlayResolution\(\(\) => app\?\.renderer\?\.resolution \|\| 1\)/);
  });

  it('G448: vectorFrameSvgs keeps the shared glow filters a frame uses (the cracker\'s pull hand)', async () => {
    const { vectorFrameSvgs } = await overlays();
    const data = JSON.parse(readFileSync(join(pub, 'assets/sprites/overlays/glitchmas_cracker.frames.json'), 'utf8'));
    const svgs = vectorFrameSvgs(data, 100, 50);
    const withFilter = svgs.filter((svg) => /filter="url\(#_f\d+\)"/.test(svg));
    assert.ok(withFilter.length > 0);
    for (const svg of withFilter) for (const m of svg.matchAll(/filter="url\(#(_f\d+)\)"/g)) assert.match(svg, new RegExp(`<filter id="${m[1]}"`));
  });

  it('G448: playOverlay uses the default resolution when given none; the countdown window overlay draws SVG frames on a dense screen', async () => {
    const ov = await overlays();
    const oa = await import('../public/js/overlay-art.js?v=2d1236e3');
    const m = manifest['321_countdown'];
    const vtext = readFileSync(join(pub, 'assets/sprites/overlays', m.vector.file), 'utf8');
    const savedFetch = globalThis.fetch;
    const savedImage = globalThis.Image;
    const savedDoc = globalThis.document;
    const savedDpr = globalThis.devicePixelRatio;
    const draws = [];
    globalThis.fetch = async (url) => (String(url).includes(m.vector.file) ? { ok: true, json: async () => JSON.parse(vtext) } : savedFetch(url));
    globalThis.Image = class { constructor() { this.complete = true; } async decode() {} set src(v) { this._src = v; queueMicrotask(() => this.onload?.()); } get src() { return this._src; } };
    const host = { clientWidth: 960, clientHeight: 540, children: [], appendChild(c) { this.children.push(c); c.isConnected = true; } };
    globalThis.document = { ...savedDoc, getElementById: () => null, createElement: () => ({ width: 0, height: 0, dataset: {}, style: { setProperty() {} }, isConnected: false, getContext: () => ({ clearRect() {}, drawImage: (img, ...a) => draws.push(a.length) }), remove() { this.isConnected = false; } }) };
    try {
      const play = async (dpr, scale) => {
        globalThis.devicePixelRatio = dpr;
        draws.length = 0;
        const h = ov.playWindowOverlay('321_countdown', { host, rect: { left: 0, top: 0, width: 960, height: 540, scale }, wh: 350, durationMs: 4000, loop: false, holdMs: 1000 });
        await flush(6);
        h.stop();
        await flush(2);
        await h.done;
        return { h, draws: [...draws] };
      };
      const dense = await play(2, 1.6);
      assert.equal(dense.h.art, 'vector');
      assert.equal(dense.draws[0], 4, 'the whole SVG frame, not a sheet cell');
      const flat = await play(1, 1);
      assert.equal(flat.h.art, 'sheet');
      assert.equal(flat.draws[0], 8);
      // No resolution passed: the one set by game.js.
      oa.setOverlayResolution(() => 3.3);
      assert.equal(oa.defaultOverlayResolution(), 3.3);
      oa.setOverlayResolution(() => 'x');
      assert.equal(oa.defaultOverlayResolution(), 1);
      oa.setOverlayResolution(null);
    } finally {
      globalThis.fetch = savedFetch;
      globalThis.Image = savedImage;
      globalThis.document = savedDoc;
      if (savedDpr === undefined) delete globalThis.devicePixelRatio;
      else globalThis.devicePixelRatio = savedDpr;
    }
  });

  it('game.js hands the renderer\'s resolution to the rainbows', () => {
    const game = read('game.js');
    assert.match(game, /showRainbow\(PIXI, key, \{.*resolution: app\?\.renderer\?\.resolution \|\| 1 \}\)/);
    assert.match(game, /dataset\.superHarvestArt = h\.art/);
    // G446: features read it from the engine.
    assert.match(game, /get resolution\(\) \{\n\s+return app\?\.renderer\?\.resolution \|\| 1;/);
  });
});

describe('wiring', () => {
  const game = read('game.js');
  it('game.js: quoin limit, super harvest, wheel and donation rainbows; musicblock notes; the phantom; the solo Hog Haul countdown', () => {
    assert.match(game, /import \{[^}]*showRainbow[^}]*\} from '\.\/js\/overlays\.js\?v=[0-9a-f]{8}'/);
    assert.match(game, /playerRainbow\(quoinLimitRainbow\(dailyLimit\)\)/);
    assert.match(game, /function announceQuoinLimit\(dailyLimit\) \{\s*\/\/[^\n]*\n\s*if \(paradiseIsInstanced\(\)\) return;/);
    assert.match(game, /playerRainbow\('rainbow_superharvest'/);
    assert.match(game, /playerRainbow\('rainbow_spindoctor'\)/);
    assert.match(game, /if \(result\.bonus\) playerRainbow\('rainbow_superdonation'\)/);
    assert.match(game, /playOverlay\(PIXI, 'musicblock_notes'/);
    assert.match(game, /playOverlay\(PIXI, 'phantom_glitch'/);
    assert.match(game, /playCountdownArt\(countdown\)/);
  });

  it('features: max relax, charades, fox bait, feathers, glow, prime, crack, powders, countdowns, logos, crowns, cracker, arrow, trading', () => {
    const f = (n) => read(`js/features/${n}-feature.js`);
    assert.match(f('meditation'), /showRainbow\(engine\.PIXI, 'rainbow_maxrelax'/);
    assert.match(f('player-verbs-mp'), /showRainbow\(engine\.PIXI, 'charades_gameover'/);
    assert.match(f('foxes'), /playOverlay\(engine\.PIXI, 'fox_bait_ignite'/);
    const rook = f('rook-attack');
    for (const k of ['rook_feathers_falling', 'avatar_power_up', 'shrine_power_up', 'click_to_donate']) assert.match(rook, new RegExp(`'${k}'`));
    assert.match(f('artifacts'), /'petrified_rock_open_overlay'/);
    assert.match(f('powders'), /powderBurst\(engine, 'target_effect_powder_extreme', trees\)/);
    assert.match(f('powders'), /powderBurst\(engine, 'target_effect_powder_mild'/);
    for (const n of ['races', 'crowns', 'hog-haul-mp']) assert.match(f(n), /playCountdownArt\(hud\.countdown\)/, n);
    assert.match(f('races'), /grabemgood_logo' : 'race_logo'/);
    assert.match(f('crowns'), /game_of_crowns_logo@1\.5x\.webp/);
    assert.match(f('hog-haul-mp'), /thegreathoghaul_logo@1\.5x\.webp/);
    assert.match(read('play/index.html'), /thegreathoghaul_logo@1\.5x\.webp/);
    assert.match(f('crowns'), /crown_game_indicator_you/);
    assert.match(f('crowns'), /'game_of_crowns_throbber'/);
    assert.match(f('seasons'), /playOverlay\(engine\.PIXI, 'glitchmas_cracker'/);
    assert.match(f('seasons'), /setState\('grab'\)/);
    assert.match(f('hell-tickets'), /playWindowOverlay\('right_arrow'/);
    assert.match(f('trade'), /playOverlay\(engine\.PIXI, 'trading'/);
    // Every key a module plays is built.
    for (const n of ['meditation', 'player-verbs-mp', 'foxes', 'rook-attack', 'artifacts', 'powders', 'seasons', 'hell-tickets', 'trade', 'crowns']) {
      for (const m of f(n).matchAll(/play(?:Overlay|WindowOverlay)\((?:engine\.PIXI, )?'([a-z0-9_]+)'/g)) assert.ok(manifest[m[1]], `${n}: ${m[1]}`);
    }
  });

  it('style.css hides the words under the countdown picture; the link carries the overlays key', () => {
    assert.match(read('style.css'), /\.hog-haul-countdown\.has-art,\s*\.hog-haul-countdown\.has-throbber \{ color: transparent; text-shadow: none; \}/);
    assert.match(read('play/index.html'), /href="style\.css\?v=[0-9a-f]{8}"/);
  });
});

/**
 * Build the sound-key catalog from Tiny Speck's GameServerJS and Flash client.
 *
 * Reads:
 *   glitch-GameServerJS/**.js   announce_sound*('KEY'), sound: 'KEY', use_sound,
 *                               class-named tool/musicblock sounds, music_map
 *   glitch-client/**.as         SoundMaster.playSound('KEY'), sound_id = 'KEY',
 *                               tween onStartParams:['KEY']
 *   public/assets/streets/G*.json  street event play_sound names
 *   glitch-overlays/*.fla          melodies embedded in overlay sources (OVERLAY)
 *
 * Writes:
 *   public/assets/content/sound-keys.json   every key: category, in-game moment,
 *                                           source call sites, CDN url, local file
 *   public/js/sound-keys.js                 small ES module: recovered files,
 *                                           aliases, and counts for the runtime
 *
 * The production sounds XML (c2.glitch.bz/sounds/2012-12/sounds_1354665929.xml)
 * that mapped SFX keys to files is not archived, so CDN urls are only known for
 * music_map keys and for the files recovered by name from the Wayback CDX index
 * (see RECOVERED). The archive.org Glitch SFX, unused-SFX and ringtone items are
 * matched to keys by hand in tools/sound/archiveorg-sfx-map.json (installed by
 * tools/sound/install-archiveorg-sfx.mjs). Everything else gets a Web Audio
 * recipe in js/synth-sfx.js.
 *
 * Run from spike root:
 *   node build-sound-keys.mjs
 */

import vm from 'node:vm';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const AUDIT = join(process.env.HOME || '', 'Documents/glitch-audit');
const GSJS = process.env.GLITCH_GSJS || join(AUDIT, 'glitch-GameServerJS');
const CLIENT = process.env.GLITCH_CLIENT || join(AUDIT, 'glitch-client');
const OUT_JSON = join(root, 'public/assets/content/sound-keys.json');
const OUT_JS = join(root, 'public/js/sound-keys.js');
const PUBLIC = join(root, 'public');

/**
 * Files recovered from the Wayback CDX index of c2.glitch.bz/sounds/ (38
 * captures, all from a 2023-03 crawl). Keys come from music_map where the url
 * matches exactly, from GSJS where the filename names the key (HARVEST,
 * PETRIFIED_ROCK, STEWARTDOLL1-14), and otherwise from the filename itself.
 *
 * They are Tiny Speck's own recordings and ship as the originals, byte for
 * byte (tools/sound/install-c2-sfx.mjs). G317 (2026-10-26) had held back the 28
 * with no CC0-tagged copy; Austin reversed that on 2026-10-28 ("use all of the
 * original sound"; research/coverage/g312-provenance.md "Original sounds,
 * 2026-10-28").
 */
const C2 = 'http://c2.glitch.bz/sounds/';
const RECOVERED = {
  HERE_YOU_GO_LIGHTER: { url: `${C2}2010-05/here_you_go_lighter.mp3`, keyFrom: 'filename' },
  FIREFLY_WHISTLE_1: { url: `${C2}2011-01/1296255471-Firefly_Whistle_1.3.mp3`, keyFrom: 'music_map' },
  FIREFLY_WHISTLE_2: { url: `${C2}2011-01/1296255489-Firefly_Whistle_2.2.mp3`, keyFrom: 'music_map' },
  FIREFLY_WHISTLE_3: { url: `${C2}2011-01/1296255520-Firefly_Whistle_3.3.mp3`, keyFrom: 'music_map' },
  MOONWALK: { url: `${C2}2011-09/1316194089-Moonwalk_1.1.mp3`, keyFrom: 'music_map' },
  TOXIC_MOON: { url: `${C2}2011-11/1322689572-Also_Sprach_Zarathustra_Loop_3.2_fades.mp3`, keyFrom: 'music_map' },
  HARVEST: { url: `${C2}2012-03/1333032669-Harvest_2.1.mp3`, keyFrom: 'gsjs-filename' },
  WATER_SPLASH: { url: `${C2}2012-06/1339778251-Water_Splash_1.1.mp3`, keyFrom: 'filename' },
  CLOUD_DROP_2: { url: `${C2}2012-06/1340390601-Rainbow_Run_A_Capella_8s_2.3.mp3`, keyFrom: 'music_map' },
  CLOUD_DROP_2_INTRO: { url: `${C2}2012-06/1340390619-Rainbow_Run_A_Cappella_Intro_1.1.mp3`, keyFrom: 'music_map' },
  PIANO_THEME1: { url: `${C2}2012-07/1341549958-Dreamy_Theme_Loop_1.1.mp3`, keyFrom: 'music_map' },
  BW_A1: { url: `${C2}2012-08/1346434794-BW_A1.mp3`, keyFrom: 'filename' },
  BW_C2: { url: `${C2}2012-08/1346434795-BW_C2.mp3`, keyFrom: 'filename' },
  BW_D2: { url: `${C2}2012-08/1346434795-BW_D2.mp3`, keyFrom: 'filename' },
  BW_E2: { url: `${C2}2012-08/1346434795-BW_E2.mp3`, keyFrom: 'filename' },
  BW_G2: { url: `${C2}2012-08/1346434796-BW_G2.mp3`, keyFrom: 'filename' },
  AMBIENT_WATERFALL: { url: `${C2}2012-09/1346892406-Waterfall_Background_1.1.mp3`, keyFrom: 'music_map' },
  AMBIENT_WATERFALL_LEVEL3: { url: `${C2}2012-09/1347325991-Waterfall_Background_No_Gurgle_1.1.mp3`, keyFrom: 'music_map' },
  ROCKS_DISAPPEAR: { url: `${C2}2012-09/1347481186-Rocks_Disappear_2.2.mp3`, keyFrom: 'filename' },
  WATERFALL_SUCCESS: { url: `${C2}2012-09/1347572925-Waterfall_3.3_more_throaght.mp3`, keyFrom: 'music_map' },
  CONCH: { url: `${C2}2012-09/1347572925-Waterfall_For_Conch_1.1.mp3`, keyFrom: 'music_map' },
  WATERFALL_SYMBOL_GLOW: { url: `${C2}2012-09/1347576005-Waterfall_Symbol_Glow_1.1.mp3`, keyFrom: 'filename' },
  PETRIFIED_ROCK: { url: `${C2}2012-10/1350083646-Petrified_Rock_1.1.mp3`, keyFrom: 'gsjs-filename' },
  AUTUMN_DAY: { url: `${C2}2012-10/1350096123-Autumn_Day_2.5.mp3`, keyFrom: 'music_map' },
};
const DOLL_STAMPS = [578, 578, 578, 579, 579, 579, 579, 580, 580, 580, 698, 698, 698, 699];
DOLL_STAMPS.forEach((stamp, i) => {
  RECOVERED[`STEWARTDOLL${i + 1}`] = { url: `${C2}2012-11/1353539${stamp}-Stewart_Doll_${i + 1}.mp3`, keyFrom: 'gsjs-filename' };
});
for (const [key, row] of Object.entries(RECOVERED)) {
  row.file = `assets/audio/sfx/${key}.mp3`;
  row.origin = 'wayback-c2';
}

/**
 * Glitch CDN files that survive only in a mirror. Slack (Tiny Speck's next
 * product) shipped some Glitch SFX as notification sounds; archive.org
 * `slack_sfx` (2015, a third-party upload) holds 11 of them, and its
 * here_you_go_lighter.mp3 is byte-identical to the Wayback c2 capture, so these
 * are the CDN bytes. Installed byte for byte (research/audio-hunt/raw/slack_sfx).
 */
const MIRRORED = {
  SAVE_AND_CHECKOUT: {
    mirrorFile: 'save_and_checkout.mp3',
    source: 'https://archive.org/download/slack_sfx/save_and_checkout.mp3',
    why: 'npc_crafty_bot.js:218. The only surviving copy is Slack\'s (md5 1f16c1a6...); its sibling here_you_go_lighter.mp3 is the c2 file byte for byte.',
  },
};
for (const [key, row] of Object.entries(MIRRORED)) row.file = `assets/audio/sfx/${key}.mp3`;

/**
 * Sounds that survive only inside the composer's own clips, cut out by tools/sound/composer-clips.py (Austin 2027-01-01).
 */
const COMPOSER_CLIPS = {
  MOVE_FROG: { clip: 'yoga_frog-1.mp4', seconds: [0.34, 1.13], why: 'npc_yoga_frog.js:417 loops it while the frog flies; the clip has it alone as the frog flies in.' },
  HAS_MAIL: { clip: 'Mailbox.mp4', seconds: [0.27, 2.48], why: 'npc_mailbox.js:337 looped it while mail waits (the home Mailbox stays quiet, Austin 2027-01-01); the clip has it alone under the has_mail wobble, and its other two sounds are INTERACT_MAILBOX (0.96) and MAILBOX_ALL_DONE (0.99).' },
  IDLE_FROG: { clip: 'yoga_frog-1.mp4', seconds: [7.66, 8.52], why: 'npc_yoga_frog.js:450 loops it while the frog hovers; the clip has it alone at its end.' },
};

/**
 * Recordings Tiny Speck embedded in the CC0 overlay sources
 * (glitch-overlays/<name>.fla, LIBRARY/<file>.mp3, streamed on the overlay's own
 * timeline). They have no GSJS key; the remake names them after the overlay.
 * Installed byte for byte as assets/audio/sfx/<KEY>.mp3.
 */
const OVERLAY = {
  ESQUIBETH_PLAYBACK_A: { fla: 'npc_esquibeth_playbackA.fla', name: '1346434877-Puzzle_Melody_Section_A_2.1.mp3',
    moment: "Esquibeth's ghost plays the song at the Eastern Grotto glyph (phrase A)" },
  ESQUIBETH_PLAYBACK_AB: { fla: 'npc_esquibeth_playbackAB.fla', name: '1346436214-Puzzle_Melody_Section_A_and_B_2.1.mp3',
    moment: "Esquibeth's ghost plays the song at the Western Grotto glyph (phrases A and B)" },
  ESQUIBETH_PLAYBACK_ABC: { fla: 'npc_esquibeth_playbackABC.fla', name: '1346436215-Puzzle_Melody_Section_A_and_B_and_C_2.1.mp3',
    moment: "Esquibeth's ghost plays the whole song at the Waterfall Climb glyph (phrases A, B and C)" },
};
for (const [key, row] of Object.entries(OVERLAY)) {
  row.file = `assets/audio/sfx/${key}.mp3`;
  row.source = `glitch-overlays/${row.fla} LIBRARY/${row.name}`;
}

/**
 * Tiny Speck's public downloads page (ringtones and alerts, c1.glitch.bz/misc)
 * published a few named SFX. Their production keys are not recorded, so these
 * are best-fit assignments by name.
 */
const DOWNLOADS = {
  QUEST_COMPLETE: { file: 'assets/audio/quest_complete.mp3', name: 'quest_complete.mp3', fit: 'exact name' },
  TRIPLE_JUMP: { file: 'assets/audio/triple_jump.mp3', name: 'triple_jump.mp3', fit: 'exact name' },
  SLOTH_ARRIVES: { file: 'assets/audio/sloth_arrives.mp3', name: 'sloth_arrives.mp3', fit: 'exact name' },
  LEVEL_UP: { file: 'assets/audio/level_up_kazoo.mp3', name: 'level_up_kazoo.mp3', fit: 'Level Up Kazoo' },
  DISCOVER_USEFUL_NEW_ITEM: { file: 'assets/audio/discover_new_item.mp3', name: 'discover_new_item.mp3', fit: 'Discover New Item' },
  QUORAZY_QUOIN: { file: 'assets/audio/qurazy_quoin.mp3', name: 'qurazy_quoin.mp3', fit: 'Quarazy Quoin' },
  QUEST_ADDED: { file: 'assets/audio/new_quest_alert.mp3', name: 'new_quest_alert.mp3', fit: 'New Quest Alert' },
  CLIENT_LOADED: { file: 'assets/audio/game_loaded.mp3', name: 'game_loaded.mp3', fit: 'Game Loaded' },
  STREET_LOADED: { file: 'assets/audio/game_loaded_2.mp3', name: 'game_loaded_2.mp3', fit: 'Game Loaded (second take)' },
  CAULDRON: { file: 'assets/audio/cauldron.mp3', name: 'cauldron.mp3', fit: 'Cauldron (tool class sound)' },
  TINCTURING_KIT: { file: 'assets/audio/tincture.mp3', name: 'tincture.mp3', fit: 'Tincture (tool class sound)' },
  IMAGINATION_PURCHASE: { file: 'assets/audio/imagination_upgrade.mp3', name: 'imagination_upgrade.mp3', fit: 'Imagination Upgrade' },
  FLITTERBUG_COLLISION: { file: 'assets/audio/flitterbug_collision.mp3', name: 'flitterbug_collision.mp3', fit: 'Flitterbug Collision' },
  PIGGY_PLOP: { file: 'assets/audio/piggy_plop.mp3', name: 'piggy_plop.mp3', fit: 'Piggy Plop' },
  SPINNING_WHEEL: { file: 'assets/audio/ambient/Spinning-Wheel_1292034939.mp3', name: 'Spinning-Wheel_1292034939.mp3', fit: 'Spinning Wheel' },
  METALMAKER: { file: 'assets/audio/ambient/metalmaker_1344997841.mp3', name: 'metalmaker_1344997841.mp3', fit: 'metalmaker (music_map METALMAKER)' },
  // NEWDAY's old stand-in, new_day_fanfare.mp3, was the client's licensed trumpet.mp3 and is gone (64216a47);
  // NEWDAY plays Tiny Speck's own "new day" recording from archive.org.
};

/**
 * Downloads-page music that also answers a music_map key: the in-game
 * Musicblock cuts, the Meditation variations (titles from the archive.org music
 * item), and tracks whose title is the key.
 */
Object.assign(DOWNLOADS, {
  MUSICBLOCK_D_GREEN_02: { file: 'assets/audio/ambient/Musicblock-DG-2_1291896713.mp3', name: 'Musicblock-DG-2_1291896713.mp3', fit: 'Musicblock DG-2 (in-game cut)' },
  MUSICBLOCK_D_GREEN_03: { file: 'assets/audio/ambient/Musicblock-DG-3_1291896740.mp3', name: 'Musicblock-DG-3_1291896740.mp3', fit: 'Musicblock DG-3 (in-game cut)' },
  MUSICBLOCK_D_RED_01: { file: 'assets/audio/ambient/Musicblock-DR-1_1291896467.mp3', name: 'Musicblock-DR-1_1291896467.mp3', fit: 'Musicblock DR-1 (in-game cut)' },
  MUSICBLOCK_D_RED_05: { file: 'assets/audio/ambient/Musicblock-DR-5_1291896506.mp3', name: 'Musicblock-DR-5_1291896506.mp3', fit: 'Musicblock DR-5 (in-game cut)' },
  MUSICBLOCK_X_SHINY_02: { file: 'assets/audio/ambient/Musicblock-XS-2_1292035400.mp3', name: 'Musicblock-XS-2_1292035400.mp3', fit: 'Musicblock XS-2 (in-game cut)' },
  MUSICBLOCK_X_SHINY_03: { file: 'assets/audio/ambient/Musicblock-XS-3_1291896779.mp3', name: 'Musicblock-XS-3_1291896779.mp3', fit: 'Musicblock XS-3 (in-game cut)' },
  FOCUSED_MEDITATION_ENERGY: { file: 'assets/audio/ambient/meditation2_1344997844.mp3', name: 'meditation2_1344997844.mp3', fit: 'Meditation (Korg) = music_map meditation_korg' },
  FOCUSED_MEDITATION_MOOD: { file: 'assets/audio/ambient/meditation3_1344997842.mp3', name: 'meditation3_1344997842.mp3', fit: 'Meditation (Wurly) = music_map meditation_wurly' },
  MEDITATIVE_ARTS_02: { file: 'assets/audio/ambient/meditation1_1344997850.mp3', name: 'meditation1_1344997850.mp3', fit: 'Meditation (AC30), nearest to music_map meditation_ac15' },
  ELEVATOR_MUSIC: { file: 'assets/audio/ambient/elevator_music_1344997334.mp3', name: 'elevator_music_1344997334.mp3', fit: 'Elevator Music' },
  WAITING_MUZAK: { file: 'assets/audio/ambient/waiting_muzak_1344997267.mp3', name: 'waiting_muzak_1344997267.mp3', fit: 'Waiting Muzak' },
  FUTURE_SWING_30: { file: 'assets/audio/ambient/Rainbow-Run_1291879159.mp3', name: 'Rainbow-Run_1291879159.mp3', fit: 'Rainbow Run (music_map FUTURE_SWING_30)' },
  // RUBE_APPEARS left this table for the server's own 1317492698-X_yappi_youpi.mp3 (sounds-zip-map.json, audit M158).
});

/** Keys that borrow another key's recovered file (best fit, documented). */
const ALIASES = {
  ITEM_GIVE: 'HERE_YOU_GO_LIGHTER',
};

/**
 * Sounds.zip (2026-11-02): a fan re-upload of Tiny Speck's c2.glitch.bz server
 * files (Drive 1saaFXUb0RipE6xqA-EDRVXGrFlwLHmlT, md5 1cba0c7f...; 68 of its files
 * are byte for byte files the game already shipped). tools/sound/sounds-zip-map.json
 * is the reviewed table: `match` music_map (the zip name is the music_map url's,
 * timestamp and all; `nearest` marks the two whose exact take is missing),
 * client-url (the Flash client's own default url) or filename (an SFX key matched
 * by name only, wired where the game plays the key and the file fits). Installed
 * byte for byte by tools/sound/install-sounds-zip.mjs; their own origin, so the
 * Wayback counts stay what the Wayback gave. A row may carry `gainDb` with the
 * file's measured `peakDb`: the sound board plays that key that many dB up or
 * down (SOUND_GAINS), so a file far off its set's level ships untouched.
 */
/**
 * A lifted file must stay clear of clipping. Every effect reaches the speakers through the sound board's bus at
 * DEFAULT_SFX_VOLUME (0.7, -3.1 dB: public/js/sound-board.js), so the lifted peak is held to -6 dB there; and to
 * -3 dB at the voice itself, so even the QA bus at full (?sfxvol=1) leaves headroom (#1022, HEARTBEAT).
 */
const BOARD_CEILING_DB = 20 * Math.log10(0.7);
const MAX_LIFTED_PEAK_DB = -6;
const MAX_LIFTED_VOICE_PEAK_DB = -3;
const ZIP_MAP = JSON.parse(readFileSync(join(root, 'tools/sound/sounds-zip-map.json'), 'utf8'));
const SOUNDS_ZIP = {};
for (const row of ZIP_MAP.files) {
  SOUNDS_ZIP[row.key] = {
    file: row.sameAs || `assets/audio/sfx/${row.key}.mp3`,
    zipFile: row.zip,
    zipMd5: row.md5,
    match: row.match,
    ...(row.url ? { url: row.url } : {}),
    ...(row.nearest ? { doubt: `nearest surviving take: ${row.nearest}` } : {}),
    ...(row.doubt ? { doubt: row.doubt } : {}),
    ...(row.sameAs ? { why: `the zip's ${row.zip} is ${row.sameAs.split('/').pop()} byte for byte` } : {}),
    ...(row.why ? { why: row.why } : {}),
    // Report #966: a static level fitted to the sounds around it, re-encoded (install-sounds-zip.mjs).
    ...(row.levelDb !== undefined ? { levelDb: row.levelDb, shippedMd5: row.shippedMd5, levelWhy: row.levelWhy } : {}),
  };
  if (row.gainDb !== undefined) {
    if (!Number.isFinite(row.gainDb) || !Number.isFinite(row.peakDb) || !row.gainWhy) throw new Error(`${row.key}: gainDb needs the file's measured peakDb and a gainWhy`);
    if (row.peakDb + row.gainDb > MAX_LIFTED_VOICE_PEAK_DB) throw new Error(`${row.key}: ${row.gainDb} dB on a ${row.peakDb} dB peak passes ${MAX_LIFTED_VOICE_PEAK_DB} dB at the voice`);
    if (row.peakDb + row.gainDb + BOARD_CEILING_DB > MAX_LIFTED_PEAK_DB) throw new Error(`${row.key}: ${row.gainDb} dB on a ${row.peakDb} dB peak passes ${MAX_LIFTED_PEAK_DB} dB on the effects bus`);
    if (row.sameAs) throw new Error(`${row.key}: a gain belongs on the row that ships the file`);
    Object.assign(SOUNDS_ZIP[row.key], { gainDb: row.gainDb, peakDb: row.peakDb, gainWhy: row.gainWhy });
  }
}
for (const [alias, target] of Object.entries(ZIP_MAP.aliases)) {
  if (ALIASES[alias]) throw new Error(`alias ${alias} mapped twice`);
  ALIASES[alias] = target;
}

/**
 * archive.org Glitch audio (tools/sound/archiveorg-sfx-map.json): one installed
 * file per key, plus the aliases each match lists. These win over the
 * downloads-page best fits (NEWDAY, STREET_LOADED); Wayback c2 files win over them.
 */
const ARCHIVE_MAP = JSON.parse(readFileSync(join(root, 'tools/sound/archiveorg-sfx-map.json'), 'utf8'));
const ARCHIVEORG = {};
for (const entry of ARCHIVE_MAP.files) {
  const item = ARCHIVE_MAP.items[entry.item];
  ARCHIVEORG[entry.key] = {
    file: `assets/audio/sfx/${entry.key}.mp3`,
    source: `https://archive.org/download/${item.id}/${encodeURIComponent(entry.file)}`,
    archiveItem: item.id,
    archiveFile: entry.file,
    ...(entry.why ? { why: entry.why } : {}),
    ...(entry.doubt ? { doubt: entry.doubt } : {}),
  };
  for (const alias of entry.aliases || []) {
    if (ALIASES[alias]) throw new Error(`alias ${alias} mapped twice`);
    ALIASES[alias] = entry.key;
  }
}

/** Hand-written in-game moments for the keys the remake plays. */
const MOMENTS = {
  CLICK_SUCCESS: 'Any enabled button in a dialog (client UI)',
  CLICK_FAILURE: 'A disabled button, or a verb that cannot run (garden, trants)',
  OPEN_HUB_MAP: 'Map opens',
  CLOSE_HUB_MAP: 'Map closes',
  QUEST_DIALOGUE_BOX: 'Quest log opens',
  QUEST_DIALOGUE_BOX_CLOSE: 'Quest log closes',
  IMAGINATION_OPEN: 'Imagination menu opens (remake: skills panel)',
  IMAGINATION_CLOSE: 'Imagination menu closes',
  QUEST_ADDED: 'A new quest lands in the quest log',
  COMPLETE_QUEST_REQUIREMENT: 'One quest requirement is met',
  QUEST_COMPLETE: 'Quest complete overlay',
  LEVEL_UP: 'Level up overlay',
  ACHIEVEMENT_UNLOCKED: 'Badge earned overlay',
  SKILL_ACHIEVED: 'A skill finishes learning',
  BEGIN_LEARNING_SKILL: 'Start learning a skill',
  DISCOVER_USEFUL_NEW_ITEM: 'First time an item class enters the pack',
  ITEM_PICKUP: 'Pick up an item from the street',
  ITEM_DROP: 'Drop an item on the street',
  ITEM_GIVE: 'Give an item to another player',
  ITEM_GIVEN_TO_YOU: 'Someone gives you an item',
  PACK_FULL: 'Pickup refused: pack is full',
  ITEM_EAT: 'Eat a food item',
  ITEM_DRINK: 'Drink a drink item',
  BURP: 'Arrive by dinosaur transit (GSJS location.js:289)',
  FART: 'Drop into Shim Shiri out of a monster (its own player_enter)',
  QUOIN_GOT: 'Touch a quoin (all types)',
  QUORAZY_QUOIN: 'Touch a Qurazy quoin',
  TRIPLE_JUMP: 'Third jump of a Triple Jump chain',
  NEWDAY: 'A new game day begins',
  PET_PIGGY: 'Pet a Piggy',
  NIBBLE_PIGGY: 'Nibble a Piggy',
  FEED_PIGGY: 'Feed a Piggy',
  RECEIVE_MEAT_FROM_PIGGY: 'Meat drops from a nibbled Piggy',
  PIGGY_SCOFFS: 'Piggy refuses food',
  CHICKEN_SQUEEZED: 'Squeeze a Chicken',
  HAPPY_CHICKEN: 'Chicken is happy after care',
  BUTTERFLY_SING: 'Sing to / milk a Butterfly',
  PET_TRANT: 'Pet a trant (any tree)',
  HARVEST: 'Harvest a trant or Wood Tree',
  WATERING_CAN: 'Water a trant or garden plot',
  HOE: 'Hoe a garden plot',
  PICK: 'Mining with a Pick (looped while the action runs)',
  FANCY_PICK: 'Mining with a Fancy Pick (looped)',
  HATCHET: 'Chopping a Wood Tree with a Hatchet (looped)',
  TOOL_BREAKS: 'A tool wears out',
  TINKERTOOL: 'Repair a tool with the Tinkertool',
  PURCHASE_ITEM: 'Buy from a vendor or furniture store',
  DONATE_TO_SHRINE: 'Donate to a Giant shrine',
  DONATION_RECIEVE_EMBLEM: 'Shrine favor fills: emblem',
  HAS_MAIL: 'Mailbox has new mail',
  INTERACT_MAILBOX: 'Open the mailbox',
  MAILBOX_ALL_DONE: 'Mailbox emptied',
  PACKAGE_SENT: 'Send a mail package',
  DOOR_OPEN: 'Walk through a door (client)',
  DOOR_CLOSE: 'Door closes behind you, 600 ms after entering (client)',
  STREET_LOADED: 'A street finishes loading',
  CLIENT_LOADED: 'Game loaded',
  TELEPORT_AWAY: 'Teleport away (Teleportation skill)',
  TELEPORT_AWAY_HUB: 'Teleport to a hub',
  SQUISH_GRAPES: 'Squish grapes in Hell',
  CROAK: 'Your Glitch croaks (energy hits zero)',
  SPINNING_WHEEL: 'Gameshow Ticket wheel spins',
  STEWARTDOLL1: 'Stoot pull-string doll line 1 (quotes 29-42 map to STEWARTDOLL1-14)',
  COUNT_DOWN: 'Race / Game of Crowns countdown',
  READY: 'A machine finishes its job',
  YOU_WIN: 'Win a race or game',
  YOU_LOSE: 'Lose a race or game',
  CROWN_CHANGES_HANDS: 'Game of Crowns: crown changes hands',
  YOU_TAKE_CROWN: 'Game of Crowns: you take the crown',
  YOU_LOSE_CROWN: 'Game of Crowns: you lose the crown',
  SLOTH_ARRIVES: 'A sloth arrives on the street',
  HI_FLOWERS: 'Hi signs thrown between players',
  FLIP_BACK: 'Imagination card flips back',
  FLIP_OVER: 'Imagination card flips over',
  HERE_YOU_GO_LIGHTER: 'Recovered c2 file with no surviving key; a "here you go" hand-over, so ITEM_GIVE borrows it',
  WATER_SPLASH: 'Recovered c2 file with no surviving key; a water splash (2012-06, the Paradise / Summer\'s Day era)',
  BW_A1: 'Recovered c2 bell note (2012-08 waterfall puzzle bells, Blue & White set)',
  BW_C2: 'Recovered c2 bell note (2012-08 waterfall puzzle bells, Blue & White set)',
  BW_D2: 'Recovered c2 bell note (2012-08 waterfall puzzle bells, Blue & White set)',
  BW_E2: 'Recovered c2 bell note (2012-08 waterfall puzzle bells, Blue & White set)',
  BW_G2: 'Recovered c2 bell note (2012-08 waterfall puzzle bells, Blue & White set)',
  ROCKS_DISAPPEAR: 'Recovered c2 file with no surviving key; rocks vanish in the 2012-09 waterfall puzzle',
  WATERFALL_SYMBOL_GLOW: 'Recovered c2 file with no surviving key; a waterfall puzzle symbol lights up',
  PETRIFIED_ROCK: 'Mine a petrified rock (remake: a rock mining action finishes)',
};

function walk(dir, ext, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, ext, out);
    else if (name.endsWith(ext)) out.push(p);
  }
  return out;
}

/**
 * The source with every comment blanked to spaces (same length, newlines kept),
 * so a match can be told apart from a call that was commented out. Strings
 * ('...', "...", `...`) are skipped so a // inside a url does not count.
 */
export function blankComments(text) {
  const out = text.split('');
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const d = text[i + 1];
    if (c === '/' && d === '/') {
      while (i < text.length && text[i] !== '\n') out[i++] = ' ';
    } else if (c === '/' && d === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? text.length : end + 2;
      for (; i < stop; i += 1) if (text[i] !== '\n') out[i] = ' ';
    } else if (c === '"' || c === "'" || c === '`') {
      i += 1;
      while (i < text.length && text[i] !== c && (c === '`' || text[i] !== '\n')) i += text[i] === '\\' ? 2 : 1;
      i += 1;
    } else {
      i += 1;
    }
  }
  return out.join('');
}

/** Whether the match at column `at` of line i sits in a comment (blankComments). */
const inComment = (lines, code, i, at) => lines[i][at] !== ' ' && code[i]?.[at] === ' ';

function contextName(lines, index) {
  for (let i = index; i >= 0 && i > index - 400; i -= 1) {
    const line = lines[i];
    let m = line.match(/^\s*(?:public |private |protected |override |static )*function\s+([A-Za-z0-9_]+)/);
    if (m) return m[1];
    m = line.match(/verbs\[['"]([a-z0-9_]+)['"]\]\s*=/);
    if (m) return `verb ${m[1]}`;
  }
  return '';
}

const keys = new Map();
function note(key, { category = '', where, context = '', via, commented = false }) {
  // Keys may start with a number word prefix (11_SECRET_LOCATIONS_BEACON_LOOP, inc_eleven_secrets.js).
  if (!key || !/^(?:[A-Za-z]|\d+_[A-Za-z])[A-Za-z0-9_]*$/.test(key)) return;
  const row = keys.get(key) || { key, category, uses: 0, plays: 0, sources: [], via: new Set(), commentedOut: [] };
  // A call that was commented out is not a use: kept apart, it decides whether
  // the key is dead in the final client (no live call left).
  if (commented) {
    if (category && !row.category) row.category = category;
    row.commentedOut.push(context ? `${where} (${context})` : where);
    keys.set(key, row);
    return;
  }
  row.uses += 1;
  // An embedded asset (Assets.as) is not a play; only a call site keeps a key alive.
  if (via !== 'embedded') row.plays += 1;
  row.via.add(via);
  if (category && !row.category) row.category = category;
  if (row.sources.length < 6) row.sources.push(context ? `${where} (${context})` : where);
  keys.set(key, row);
}

// —— GSJS ——
const gsjsFiles = walk(GSJS, '.js');
const toolFiles = new Set();
const PATTERNS = [
  { re: /announce_sound(?:_to_all|_delayed)?\(\s*['"]([A-Za-z0-9_]+)['"]/g, via: 'announce_sound' },
  { re: /\bsound\w*['"]?\s*[:=]\s*['"]([A-Z][A-Z0-9_]+)['"]/g, via: 'sound field' },
];
for (const file of gsjsFiles) {
  const rel = relative(GSJS, file);
  if (rel === 'inc_data_sounds.js') continue;
  const text = readFileSync(file, 'utf8');
  if (!/sound/i.test(text)) continue;
  const lines = text.split('\n');
  const code = blankComments(text).split('\n');
  lines.forEach((line, i) => {
    for (const { re, via } of PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(line))) {
        let key = m[1];
        if (/_$/.test(key)) continue; // concatenated families are expanded below
        note(key, { where: `gsjs:${rel}:${i + 1}`, context: contextName(lines, i), via, commented: inComment(lines, code, i, m.index) });
      }
    }
  });
  if (/announce_sound\('TOOL_BREAKS'/.test(text) && rel.startsWith('items/')) toolFiles.add(rel);
}
// Concatenated families.
for (let n = 2; n <= 9; n += 1) note(`QUOIN_SHARD_${n}`, { where: 'gsjs:items/quoin.js:94', context: 'onPlayerCollision (shared quoin)', via: 'family' });
for (let n = 1; n <= 3; n += 1) note(`FIREFLY_WHISTLE_${n}`, { where: 'gsjs:items/firefly_jar.js:204', context: 'whistle', via: 'family' });
// Tools announce their own class name while a skill package or making job runs
// (players/inc_skill_packages.js:388, players/inc_making.js:478, items/include/jobs.js:308).
for (const rel of toolFiles) {
  const cls = rel.replace(/^items\//, '').replace(/\.js$/, '');
  note(cls.toUpperCase(), { category: 'tool', where: `gsjs:${rel}`, context: 'tool class sound while working', via: 'tool class' });
}
// Musicblocks and the conch announce their own class name on play.
for (const rel of gsjsFiles.map((f) => relative(GSJS, f))) {
  const m = rel.match(/^items\/(musicblock_[a-z0-9_]+|conch)\.js$/);
  if (m) note(m[1].toUpperCase(), { category: 'music', where: `gsjs:${rel}`, context: 'play', via: 'class sound' });
}
// Powders carry use_sound class props.
for (const file of gsjsFiles) {
  const text = readFileSync(file, 'utf8');
  const m = text.match(/"use_sound"\s*:\s*"([A-Z0-9_]+)"/);
  if (m) note(m[1], { category: 'powder', where: `gsjs:${relative(GSJS, file)}`, context: 'use_sound', via: 'use_sound' });
}

// —— music_map ——
const musicCtx = {};
vm.createContext(musicCtx);
vm.runInContext(readFileSync(join(GSJS, 'inc_data_sounds.js'), 'utf8') + '\nthis.music_map = music_map;', musicCtx);
const musicMap = musicCtx.music_map || {};
for (const [key, url] of Object.entries(musicMap)) {
  note(key, { category: 'music', where: 'gsjs:inc_data_sounds.js', context: 'music_map', via: 'music_map' });
  keys.get(key).url = url;
}

// —— Flash client ——
const CLIENT_PATTERNS = [
  /playSound(?:AllowMultiples)?\(\s*['"]([A-Za-z0-9_]+)['"]/g,
  /playSound\([^)]*\?\s*['"]([A-Z0-9_]+)['"]\s*:\s*['"]([A-Z0-9_]+)['"]/g,
  /sound_id\s*=\s*['"]([A-Z0-9_]+)['"]/g,
  /onStartParams:\s*\[\s*['"]([A-Z0-9_]+)['"]/g,
];
for (const file of walk(CLIENT, '.as')) {
  const text = readFileSync(file, 'utf8');
  if (!/playSound|sound_id|onStartParams/.test(text)) continue;
  const rel = relative(CLIENT, file);
  const lines = text.split('\n');
  const code = blankComments(text).split('\n');
  lines.forEach((line, i) => {
    for (const re of CLIENT_PATTERNS) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(line))) {
        if (line.slice(m.index + m[0].length).startsWith('+')) continue; // CARD_DEAL'+n family
        for (const key of m.slice(1).filter(Boolean)) {
          note(key, { category: 'ui', where: `client:${rel}:${i + 1}`, context: contextName(lines, i), via: 'client', commented: inComment(lines, code, i, m.index) });
        }
      }
    }
  });
}
// ImaginationHandUI.as 493 plays 'CARD_DEAL'+(card id+1) per dealt card; the id is the
// hand slot and the hand has three (players/inc_imagination.js 497), so the family is 1-3.
for (let n = 1; n <= 3; n += 1) note(`CARD_DEAL${n}`, { category: 'ui', where: 'client:com/tinyspeck/engine/view/ui/imagination/ImaginationHandUI.as:493', context: 'deal cards', via: 'family' });
// Shim Shiri's player_enter announces FART in a code_player action, which the street build leaves out (js/gut-burp.js).
note('FART', { category: 'event', where: 'streets:location_data/LA9BT2I0ILD340S.xml player_enter', context: 'Shim Shiri player_enter', via: 'street event' });
note('FLIP_OVER', { category: 'ui', where: 'client:com/tinyspeck/engine/view/ui/imagination/ImgCardUI.as:540', context: 'flip', via: 'client' });
note('Prisencolinensinainciusol', { category: 'ui', where: 'client:TSEngineAssets/src/Assets.as:8', context: 'embedded easter egg', via: 'embedded' });
note('trumpet', { category: 'ui', where: 'client:TSEngineAssets/src/Assets.as:10', context: 'embedded', via: 'embedded' });

// —— Street event scripts (L*.xml `events` play_sound, in assets/streets) ——
// Puzzle streets name their own sounds (Piano Party's LITTLE_STAR_1-19 and
// BIG_STAR_1-12, MOON_APPEARS, Blooian's SWITCH_PRESS/RESET_BLOOIAN, ...).
{
  const streetsDir = join(PUBLIC, 'assets/streets');
  for (const file of existsSync(streetsDir) ? readdirSync(streetsDir).filter((f) => /^G[A-Z0-9]+\.json$/.test(f)).sort() : []) {
    const street = JSON.parse(readFileSync(join(streetsDir, file), 'utf8'));
    for (const [name, actions] of Object.entries(street.events || {})) {
      for (const act of actions) {
        if (act.type !== 'play_sound' || !act.name) continue;
        note(act.name, { category: 'event', where: `street:${street.tsid}`, context: `${street.label || ''} ${name}`.trim(), via: 'street event' });
      }
    }
  }
}

// —— Remake-only keys (moments the remake has that never had their own key) ——
const REMAKE = {
  UI_PANEL_OPEN: 'Any side panel or dialog opens',
  UI_PANEL_CLOSE: 'Any side panel or dialog closes',
  UI_TOGGLE: 'Mute and other small toggles',
  VERB_MENU_OPEN: 'Verb menu pops up over a target',
  QUOIN_XP: 'iMG quoin',
  QUOIN_MOOD: 'Mood quoin',
  QUOIN_ENERGY: 'Energy quoin',
  QUOIN_CURRANTS: 'Currant quoin',
  QUOIN_MYSTERY: 'Mystery quoin',
  QUOIN_FAVOR: 'Favor quoin',
  QUOIN_TIME: 'Time quoin',
  VENDOR_SELL: 'Sell an item to a vendor',
  SIGNPOST_TRAVEL: 'Walk through a signpost or map travel',
  TELEPORT_ARRIVE: 'Arrive after a teleport',
  DOOR_CREAK: 'Doors and house entrances',
  FOOTSTEP: 'Soft step (slides, crafting ticks)',
  JUMP: 'Ordinary jump',
  CRAFT_DONE: 'A making job finishes',
  CRAFT_TICK: 'Making progress tick',
  MINE_HIT: 'One pick strike on a rock',
  CHOP_HIT: 'One hatchet strike on a Wood Tree',
  GARDEN_PLANT: 'Plant seeds in a garden plot',
  GARDEN_CLEAR: 'Clear a garden plot',
  BADGE_FANFARE: 'Badge overlay (synth stand-in for ACHIEVEMENT_UNLOCKED)',
  ROOK_CAW: 'Rook caw during attacks',
  RAIN: 'Rain and weather patter',
  QUEST_OFFER: 'Magic Rock offers a quest',
  QUEST_ACCEPT: 'Accept a quest',
  SHRINE_EMBLEM: 'Claim a Giant emblem',
  FOX_YIP: 'Fox bark',
  KITTY_MEW: 'Heli kitty mew',
  NEIGHBOUR_WAVE: 'Neighbour chore greeting',
  GAME_GO: 'A race or game starts, on GO! (the original played only COUNT_DOWN, which runs through GO)',
};
for (const [key, moment] of Object.entries(REMAKE)) {
  note(key, { category: 'remake', where: 'remake', context: moment, via: 'remake' });
  keys.get(key).moment = moment;
}

// —— Tiny Speck files whose keys are lost with their street (no location file, no sounds XML) ——
// The key names are ours; the files are the server's own (tools/sound/sounds-zip-map.json says why each is the one).
const LOST_KEYS = {
  URALIA_BIG_STAR_1: 'Symphonious Maximus large star variation 1 (Uralia_Big_Star_1.3): no big star plays it since report #824 showed the middle one plays 2.2',
  URALIA_BIG_STAR_2: 'Symphonious Maximus: a touch on the left or middle big star (Uralia_Big_Star_2.2, the low one; the middle from video QsV4XRlJ-mI)',
  URALIA_BIG_STAR_3: 'Symphonious Maximus: a touch on the right big star (Uralia_Big_Star_3.1, the high one)',
};
for (const [key, moment] of Object.entries(LOST_KEYS)) {
  note(key, { category: 'event', where: 'forum:general/29544', context: 'Symphonious Maximus large star variations 1, 2, 3', via: 'lost key' });
  keys.get(key).moment = moment;
}
// —— Tiny Speck files only ours plays (no key or call survives; the key names are ours) ——
const OURS_KEYS = {
  AMBIENT_FIREPLACE: 'Weather preview (#796): the fire presets crackle quietly (Fireplace_1.1)',
};
for (const [key, moment] of Object.entries(OURS_KEYS)) {
  note(key, { category: 'music', where: 'remake', context: moment, via: 'remake' });
  keys.get(key).moment = moment;
}
// Report #966: the server's own milk recording; GSJS announces no sound for milking, so the key name is ours.
const OURS_ANIMAL_KEYS = {
  BUTTERFLY_MILK: 'Milk a Butterfly (Milk_a_Butterfly_1.1; sound-moments.js soundForVerb)',
};
for (const [key, moment] of Object.entries(OURS_ANIMAL_KEYS)) {
  note(key, { category: 'animal', where: 'remake', context: moment, via: 'remake' });
  keys.get(key).moment = moment;
}
// Sounds made for the game (ours, CC0): the file and the script that makes it.
const OURS_FILES = {
  NOTICE_ALERT: { moment: 'A notice about you: your name called in a chat, an invitation (js/alert-sound.js)', file: 'assets/audio/sfx/NOTICE_ALERT.mp3', madeBy: 'tools/sound/notice-alert.py', why: 'The chat sound, simpler and lighter (Austin 2026-12-30).' },
};
for (const [key, row] of Object.entries(OURS_FILES)) {
  note(key, { category: 'remake', where: 'remake', context: row.moment, via: 'remake' });
  keys.get(key).moment = row.moment;
}
// The July 2012 percussion set the street's glow orbs play (js/symphonious-maximus.js ORB_DRUMS); keys from the file names.
const ORB_DRUM_KEYS = {
  LOW_DRUM_1_2: 'low_drum_1.2',
  LOW_DRUM_2_2: 'low_drum_2.2',
  LOW_DRUM_3_2: 'low_drum_3.2',
  LOW_DRUM_4_2: 'low_drum_4.2',
  CONGA_LOW_1_2: 'conga_low_1.2',
  CONGA_HIGH_1_2: 'conga_high_1.2',
  CONGA_SLAP_1_2: 'conga_slap_1.2',
  BONGO_LOW_1_2: 'bongo_low_1.2',
  BONGO_LOW_1_3: 'bongo_low_1.3',
  BONGO_HIGH_1_2: 'bongo_high_1.2',
  BONGO_HIGH_1_3: 'bongo_high_1.3',
};
for (const [key, file] of Object.entries(ORB_DRUM_KEYS)) {
  note(key, { category: 'event', where: 'forum:general/29544', context: 'Bongo sounds (4 total), Conga (3 total), Low Drum (4 total)', via: 'lost key' });
  keys.get(key).moment = `Symphonious Maximus: a touch on a glow orb that plays ${file}`;
}
// Report #824: what video QsV4XRlJ-mI hears on Symphonious Maximus beside those (js/symphonious-maximus.js
// FOOTAGE_NOTES, ORB_TONES, CRATERS, SHIMMER); keys from the file names, where no key survives.
const SYMPHONIOUS_FOOTAGE_KEYS = {
  WM_B1: 'Symphonious Maximus: the first yellow island\'s second low star (wm_b1)',
  WM_C3: 'Symphonious Maximus: the teal island\'s second star (wm_c3)',
  WM_E3: 'Symphonious Maximus: the teal island\'s right star (wm_e3)',
  BLUIP_2_2: 'Symphonious Maximus: a touch on a glow orb by crater c7 (bluip_2.2)',
  BLUIP_3_2: 'Symphonious Maximus: a touch on a glow orb by crater c7 (bluip_3.2)',
  BLUIP_4_2: 'Symphonious Maximus: a touch on a glow orb by crater c7 (bluip_4.2)',
  BLUIP_6_2: 'Symphonious Maximus: a touch on a glow orb by crater c7 (bluip_6.2)',
  BLUIP_7_2: 'Symphonious Maximus: a touch on a glow orb by crater c7 (bluip_7.2)',
  BEEP1_3: 'Symphonious Maximus: a touch on a glow orb at the left end (beep1.3)',
  BEEP_1_2: 'Symphonious Maximus: a touch on a glow orb at the left end (beep_1.2)',
  GUIRO_SHORT_1_2: 'Symphonious Maximus: passing through the oval of light over the blue mushroom tree (guiro_short_1.2)',
};
for (const [key, moment] of Object.entries(SYMPHONIOUS_FOOTAGE_KEYS)) {
  note(key, { category: 'event', where: 'video:QsV4XRlJ-mI', context: 'report #824', via: 'lost key' });
  keys.get(key).moment = moment;
}
// GSJS keys (Ding a Lingers, Lotha Harte) the same footage hears on the street's island stars.
for (const key of ['WM_A1', 'WM_A2', 'WM_C2', 'WM_E2', 'WM_G2']) {
  note(key, { category: 'event', where: 'video:QsV4XRlJ-mI', context: 'report #824, Symphonious Maximus island stars', via: 'footage' });
}

// —— Recovered files ——
for (const [key, row] of Object.entries(RECOVERED)) {
  if (!keys.has(key)) {
    const doll = key.startsWith('STEWARTDOLL');
    note(key, {
      category: doll ? 'voice' : 'recovered',
      where: doll ? 'gsjs:items/stoot_barfield_pullstring_doll.js:217' : `wayback:${row.url}`,
      context: doll ? 'getSound' : 'filename',
      via: doll ? 'return key' : 'wayback',
    });
  }
  const entry = keys.get(key);
  entry.url = row.url;
  entry.keyFrom = row.keyFrom;
  entry.file = row.file;
  entry.origin = 'wayback-c2';
  if (!existsSync(join(PUBLIC, row.file))) throw new Error(`missing recovered file ${row.file} (run tools/sound/install-c2-sfx.mjs)`);
}
for (const [key, row] of Object.entries(MIRRORED)) {
  if (!keys.has(key)) throw new Error(`mirrored key ${key} is not catalogued`);
  const entry = keys.get(key);
  if (entry.file) throw new Error(`mirrored ${key} would replace ${entry.file}`);
  Object.assign(entry, { file: row.file, origin: 'slack-mirror', mirrorSource: row.source, mirrorFile: row.mirrorFile, why: row.why });
  if (!existsSync(join(PUBLIC, row.file))) throw new Error(`missing mirrored file ${row.file}`);
}
for (const [key, row] of Object.entries(COMPOSER_CLIPS)) {
  if (!keys.has(key)) throw new Error(`composer clip key ${key} is not catalogued`);
  const entry = keys.get(key);
  if (entry.file) throw new Error(`composer clip ${key} would replace ${entry.file}`);
  Object.assign(entry, { file: `assets/audio/sfx/${key}.mp3`, origin: 'composer-clip', clip: row.clip, clipSeconds: row.seconds, why: row.why });
  if (!existsSync(join(PUBLIC, entry.file))) throw new Error(`missing ${entry.file} (run tools/sound/composer-clips.py)`);
}
for (const [key, row] of Object.entries(OVERLAY)) {
  if (keys.has(key)) throw new Error(`overlay key ${key} is already catalogued`);
  note(key, { category: 'music', where: `overlay:glitch-overlays/${row.fla}`, context: row.name, via: 'overlay' });
  const entry = keys.get(key);
  entry.moment = row.moment;
  Object.assign(entry, { file: row.file, origin: 'overlay-fla', overlaySource: row.source });
  if (!existsSync(join(PUBLIC, row.file))) throw new Error(`missing overlay file ${row.file}`);
}
for (const [key, row] of Object.entries(ARCHIVEORG)) {
  if (!keys.has(key)) throw new Error(`archive.org map names uncatalogued key ${key}`);
  const entry = keys.get(key);
  if (entry.file) throw new Error(`archive.org map ${key} would replace ${entry.file}`);
  Object.assign(entry, { file: row.file, origin: 'archiveorg-sfx', source: row.source, archiveItem: row.archiveItem,
    archiveFile: row.archiveFile, why: row.why, doubt: row.doubt });
  if (!existsSync(join(PUBLIC, row.file))) throw new Error(`missing archive.org file ${row.file} (run tools/sound/install-archiveorg-sfx.mjs)`);
}
for (const [key, row] of Object.entries(SOUNDS_ZIP)) {
  if (!keys.has(key)) throw new Error(`Sounds.zip map names uncatalogued key ${key}`);
  const entry = keys.get(key);
  if (entry.file) throw new Error(`Sounds.zip map ${key} would replace ${entry.file}`);
  if (row.match === 'music_map' && !entry.url?.endsWith(`/${row.zipFile}`) && !row.doubt) {
    throw new Error(`${key}: ${row.zipFile} is not its music_map url ${entry.url}`);
  }
  Object.assign(entry, { file: row.file, origin: 'sounds-zip', zipFile: row.zipFile, zipMd5: row.zipMd5, zipMatch: row.match,
    why: row.why, doubt: row.doubt, gainDb: row.gainDb, peakDb: row.peakDb, gainWhy: row.gainWhy,
    levelDb: row.levelDb, shippedMd5: row.shippedMd5, levelWhy: row.levelWhy });
  if (row.url) entry.url = row.url;
  if (!existsSync(join(PUBLIC, row.file))) throw new Error(`missing Sounds.zip file ${row.file} (run tools/sound/install-sounds-zip.mjs)`);
}
for (const [key, row] of Object.entries(OURS_FILES)) {
  Object.assign(keys.get(key), { file: row.file, origin: 'ours', madeBy: row.madeBy, why: row.why });
  if (!existsSync(join(PUBLIC, row.file))) throw new Error(`missing ${row.file} (run ${row.madeBy})`);
}
for (const [alias, doubt] of Object.entries(ZIP_MAP.aliasDoubts || {})) keys.get(alias).doubt = doubt;
for (const [key, row] of Object.entries(DOWNLOADS)) {
  if (!keys.has(key)) note(key, { category: 'downloads', where: 'downloads.html', context: row.fit, via: 'downloads' });
  const entry = keys.get(key);
  entry.file ||= row.file;
  entry.origin ||= 'downloads-best-fit';
  entry.downloadName = row.name;
  entry.fit = row.fit;
  if (!existsSync(join(PUBLIC, row.file))) throw new Error(`missing downloads file ${row.file}`);
}

function categorize(key, row) {
  if (row.category) return row.category;
  if (/^STEWARTDOLL/.test(key)) return 'voice';
  if (/^QUOIN|QUORAZY/.test(key)) return 'quoin';
  if (/^(CLICK_|OPEN_|CLOSE_|FLIP|CARD_|CLOUD\d|IMAGINATION|HAND_|TOGGLE|INCOMING_CHAT|QUEST_DIALOGUE)/.test(key)) return 'ui';
  if (/PIGGY|CHICKEN|BUTTERFLY|FOX|KITTY|FROG|SLOTH|SALMON|BARNACLE|JELLISAC|ROOK|CRAB|BAT|SQUIRREL|DEER/.test(key)) return 'animal';
  if (/TREE|TRANT|HARVEST|WATERING|HOE|GARDEN|PLANT|PETRIFIED/.test(key)) return 'nature';
  if (/^ITEM_|PACK_|PURCHASE|PAY_|DROP|PICKUP/.test(key)) return 'item';
  if (/QUEST|ACHIEVEMENT|LEVEL|SKILL|BADGE|TROPHY|RAINBOW_|DONAT|EMBLEM|GIANT|GONG/.test(key)) return 'reward';
  if (/TELEPORT|DOOR|TRAIN|SUBWAY|ELEVATOR|STREET|LOADED|TRAVEL/.test(key)) return 'travel';
  if (/CRAFT|MAKING|FUELMAKER|CHASSIS|ENGINE|PLATES|STAND|COLLECT|METAL|TOOL|STILL/.test(key)) return 'making';
  return 'event';
}

const catalog = {};
for (const key of [...keys.keys()].sort((a, b) => a.localeCompare(b))) {
  const row = keys.get(key);
  const category = categorize(key, row);
  // Dead in the final client: every call site that plays the key is commented
  // out (trumpet: TSFrontController.as 2784/2792, the shutdown plays
  // GOODNIGHT_GRODDLE instead). Catalogued, but never counted as missing.
  const dead = !row.plays && row.commentedOut.length > 0 && !row.file;
  const fallbackMoment = (dead ? row.commentedOut[0] : row.sources[0])?.replace(/^(gsjs|client):/, '') || '';
  catalog[key] = {
    category,
    moment: row.moment || MOMENTS[key] || (key.startsWith('STEWARTDOLL') ? `Stoot pull-string doll voice line ${key.slice(11)}` : fallbackMoment),
    uses: row.uses,
    via: [...row.via].sort(),
    sources: row.sources,
    ...(row.url ? { url: row.url } : {}),
    ...(row.file ? { file: row.file, origin: row.origin } : {}),
    ...(row.keyFrom ? { keyFrom: row.keyFrom } : {}),
    ...(row.overlaySource ? { overlaySource: row.overlaySource } : {}),
    ...(row.source ? { source: row.source, archiveItem: row.archiveItem, archiveFile: row.archiveFile } : {}),
    ...(row.why ? { why: row.why } : {}),
    ...(row.doubt ? { doubt: row.doubt } : {}),
    ...(row.clip ? { clip: row.clip, clipSeconds: row.clipSeconds } : {}),
    ...(row.mirrorSource ? { mirrorSource: row.mirrorSource, mirrorFile: row.mirrorFile } : {}),
    ...(row.zipFile ? { zipFile: row.zipFile, zipMd5: row.zipMd5, zipMatch: row.zipMatch } : {}),
    ...(row.gainDb !== undefined ? { gainDb: row.gainDb, peakDb: row.peakDb, gainWhy: row.gainWhy } : {}),
    ...(row.levelDb !== undefined ? { levelDb: row.levelDb, shippedMd5: row.shippedMd5, levelWhy: row.levelWhy } : {}),
    ...(row.fit && !row.source ? { fit: row.fit } : {}),
    ...(ALIASES[key] ? { alias: ALIASES[key] } : {}),
    ...(dead ? { dead: 'commented out in the final client', commentedOut: row.commentedOut } : {}),
  };
}
for (const [alias, target] of Object.entries(ALIASES)) {
  if (!catalog[alias]) throw new Error(`alias ${alias} is not catalogued`);
  if (catalog[alias].file) throw new Error(`alias ${alias} already has its own file`);
  if (!catalog[target]?.file) throw new Error(`alias target ${target} has no file`);
}

const files = {};
for (const [key, row] of Object.entries(catalog)) if (row.file) files[key] = row.file;
const gains = {};
for (const [key, row] of Object.entries(catalog)) if (row.file && row.gainDb) gains[key] = row.gainDb;
const counts = {
  keys: Object.keys(catalog).length,
  original: Object.values(catalog).filter((r) => r.category !== 'remake' && r.origin !== 'overlay-fla').length,
  music: Object.values(catalog).filter((r) => r.category === 'music').length,
  remake: Object.values(catalog).filter((r) => r.category === 'remake').length,
  recoveredWayback: Object.keys(RECOVERED).length,
  mirrored: Object.keys(MIRRORED).length,
  composerClips: Object.keys(COMPOSER_CLIPS).length,
  downloadsBestFit: Object.values(catalog).filter((r) => r.origin === 'downloads-best-fit').length,
  archiveorgSfx: Object.keys(ARCHIVEORG).length,
  soundsZip: Object.keys(SOUNDS_ZIP).length,
  overlayFla: Object.keys(OVERLAY).length,
  withFile: Object.keys(files).length,
  aliases: Object.keys(ALIASES).length,
  playable: Object.keys(catalog).filter((k) => files[k] || files[ALIASES[k]]).length,
  /** Keys no live call plays in the final client (every call site commented out). */
  dead: Object.values(catalog).filter((r) => r.dead).length,
};
/** Keys the final game could play: the scorecard's "Sound keys with a real recording" denominator. */
counts.live = counts.keys - counts.dead;

writeFileSync(
  OUT_JSON,
  `${JSON.stringify({ generatedBy: 'build-sound-keys.mjs', soundsXml: 'http://c2.glitch.bz/sounds/2012-12/sounds_1354665929.xml (not archived)', counts, keys: catalog }, null, 1)}\n`
);

const js = `/**
 * GENERATED by build-sound-keys.mjs. Do not edit by hand; re-run the builder.
 * ${counts.keys} catalogued keys (${counts.original} from GSJS/client, ${counts.overlayFla} from overlay sources, ${counts.remake} remake-only),
 * ${counts.withFile} with a recovered file. Full catalog: assets/content/sound-keys.json.
 */

export const SOUND_KEY_COUNTS = Object.freeze(${JSON.stringify(counts)});

/** Key → recovered audio file (relative to public/). */
export const SOUND_FILES = Object.freeze(${JSON.stringify(files, null, 2)});

/** Keys that borrow another key's recovered file. */
export const SOUND_ALIASES = Object.freeze(${JSON.stringify(ALIASES, null, 2)});

/** Key → dB the sound board adds when it plays that key's file (the file ships at its own level). */
export const SOUND_GAINS = Object.freeze(${JSON.stringify(gains, null, 2)});

/** Key → catalog category, for synth recipe selection without the JSON. */
export const SOUND_CATEGORIES = Object.freeze(${JSON.stringify(Object.fromEntries(Object.entries(catalog).map(([k, r]) => [k, r.category])))});
`;
writeFileSync(OUT_JS, js);
console.log(JSON.stringify(counts));

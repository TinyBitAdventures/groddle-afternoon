/**
 * Mr. Block's playroom (`kids_room`, template LIF149EVS2A22H1): Child's Play
 * (quests/letter_block_1.js) and Word Up (quests/letter_block_3.js).
 *
 * The same template hosts Four Letter Words (letter_block_2), which game.js runs itself in this very room
 * (`playroom`, `teaSeats`, TEA_PARTY and the spots below); both use the recovered blue letter blocks
 * (assets/sprites/quests/four-letter/letter-block-*.png, two 139x197 frames). Mr. Block wears the red
 * npc_letterblock_variant_<L> art (two 121x117 frames, assets/sprites/quest-rooms/kids_room/mr-block-*.png),
 * hovering as in the source.
 *
 * Child's Play: onAccepted picks Mr. Block's letter from A B E M S T; walking
 * into him starts `blocks_request`; Give takes any pack item whose label
 * starts with that letter (npc_letterblock.js give: label.substring(0,1)),
 * sets `correct_letter_item` and he hands over the completion. With nothing
 * suitable, `no_items` re-embiggens you to go and find something.
 *
 * Word Up: `anagrams` (or `anagram_start` on Talk to) creates three blocks
 * showing M, S, B that each spin A, B, E, M, S, T; for three minutes every
 * new word from the 24-word list counts (callback_letterChanged checks after
 * each spin). doneSpelling picks the reply by count: <=2 spelling_fail (try
 * again), 3-9 done_spelling_1 (+200 iMG, 20 Friendly), 10-19
 * done_spelling_3 (+400, 40), 20+ done_spelling_5 (+800, 80); each then sets
 * `spell_words`, completing the quest (500 iMG, 500 currants, 250 mood).
 *
 * All three carry the tea party between friend Bear and friend Thing (callback_teaParty, exact lines
 * and delays): friend Bear is the teddy and friend Thing the pink tall guy at the tea table. The source puts
 * its first line 100 px left of the table's middle, over the pink one, and the answer 175 px right, over the
 * teddy, and a Snap of the second quest shows the first bubble there.
 *
 * THE ROOM (research/hunts/room-pieces-2026-12-29/work/kids/notes.md) is 4000 x 1000, every piece Tiny Speck's own
 * where a player's whole-room picture has it (js/quest-rooms/kids-room-art.js). You are toy sized: a full size Glitchen
 * in a child's bedroom, as the four Snaps show, one standing on the bed, one on the tea table, one on the stool by the
 * door. GSJS places the rest, x and y from the floor's middle: you arrive at -1528, -143 (on that stool), the blocks come
 * at 0, 150 and 300 and 120 above the bottom, you are put at 150, -68 (the floor) and at 471, facing Mr. Block.
 * Ours, for no source shows it: Mr. Block's own spot just right of 471 and how high he floats, the step up to the bed by
 * the ring stacker, the walk line on the kids' table and the small stools, and where the word board hangs.
 */

import { runOutcome } from '../autoplay-log.js?v=55bb4823';
import { applyRewards } from '../quests.js?v=88d338c2';
import { ITEM_CATALOG, isToolItem } from '../inventory.js?v=f2b875a0';
import { frameTexture, isLoaded, onLoaded, sourceFromUrl } from '../textures.js?v=fd83a729';
import { playPoofIn } from '../overlay-art.js?v=2d1236e3';
import { measuredView } from '../measured-room.js?v=7f9b2b6e';
import { KIDS_ROOM } from './kids-room-art.js?v=d414f3b5';
import { plat } from './kit.js?v=f59f3d22';
import { standOnFeet } from '../sprite-feet.js?v=236c05d2';

const [W, H] = KIDS_ROOM.size;
/** GSJS x 0, y 0 in the picture: the middle of the floor's bottom edge. */
const AT = (x, y = 0) => ({ x: W / 2 + x, y: H + y });
/** letter_block_3.js move_avatar y -68: the feet of the tea table and the stools stand on it too. */
export const FLOOR = AT(0, -68).y;
const BLOCK_ART = 'assets/sprites/quests/four-letter/letter-block-';
const ROOM_ART = 'assets/sprites/quest-rooms/kids_room/';

export const LETTERS = Object.freeze(['A', 'B', 'E', 'M', 'S', 'T']);
/** letter_block_3.js onAccepted valid_words (24, in source order). */
export const WORD_UP_WORDS = Object.freeze(['TEA', 'TAB', 'TAT', 'SET', 'SEA', 'SAT', 'MET', 'MAT', 'MAS', 'ETA', 'EMS', 'EAT', 'BET', 'BAT', 'BAM', 'ATE', 'ABS', 'BEE', 'TEE', 'SEE', 'BAA', 'EBB', 'MAB', 'ATM']);
/** letter_block_3.js callback_createBlocks time_left 180: the word game's own Time overlay (a real clock). */
export const SPELL_MS = 180_000;
/**
 * source: letter_block_1.js onStarted 133 and letter_block_3.js onStarted 253:
 * questInstanceLocation(pc, 'kids_room', -1528, -143, 5*60). That exit delay is the "Are you
 * stuck?" prompt (players/inc_instances.js 317-357), not a clock: the room stays open until you
 * leave. callback_createBlocks (letter_block_3.js 67-68) cancels it and asks again 5*60 later.
 */
export const EXIT_PROMPT_MS = 5 * 60 * 1000;
/** callback_createBlocks: block_1..3 at x 0/150/300 showing M, S, B. */
export const START_LETTERS = Object.freeze(['M', 'S', 'B']);

/** letter_block.js nextLetter: the next of A,B,E,M,S,T, wrapping. */
export function nextLetter(letter) {
  const i = LETTERS.indexOf(letter);
  return LETTERS[(i + 1) % LETTERS.length];
}

/** doneSpelling tiers and the conversation bonus each pays. */
export function spellingTier(count) {
  if (count <= 2) return { id: 'fail', xp: 0, favor: 0 };
  if (count <= 9) return { id: 'done_spelling_1', xp: 200, favor: 20 };
  if (count <= 19) return { id: 'done_spelling_3', xp: 400, favor: 40 };
  return { id: 'done_spelling_5', xp: 800, favor: 80 };
}

/** Add a word to the run when it is valid and new (callback_letterChanged). */
export function recordWord(spelled, letters) {
  const word = letters.join('');
  if (!WORD_UP_WORDS.includes(word) || spelled.includes(word)) return null;
  spelled.push(word);
  return word;
}

/** Pack items Mr. Block will take: label starts with his letter (tools stay with you). */
export function giftable(inv, letter, catalog = ITEM_CATALOG) {
  const out = [];
  for (const [id, n] of Object.entries(inv || {})) {
    if (!(Number(n) > 0) || isToolItem(id)) continue;
    const label = catalog[id]?.label || id.replace(/_/g, ' ');
    if (label.slice(0, 1).toUpperCase() === letter) out.push({ id, label });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

const DIALOG = {
  blocks_request(letter) {
    const ask = {
      A: ['Why, all my games are fun games! I need you to find me something that starts with the letter A for my collection of vocalic objects. Would you have anything of that nature about your person? Can you give me an apple? An airplane? Perhaps a captive aardvark?', 'Hm… let me check.'],
      B: ['Why, all my games are fun games! I need you to find me something that starts with the letter B for my collection of consonantal objects. Would you have anything of that nature about your person? Can you give me a banana? A balloon? Perhaps a small bazooka?', 'Maybe I can!'],
      E: ['Why, all my games are fun games! I need you to find me something that starts with the letter E for my collection of vocalic objects. Would you have anything of that nature about your person? Can you give me an egg? An earwig? Even a stately equestrian?', "I'm not sure!"],
      M: ['Why, all my games are fun games! I need you to find me something that starts with the letter M for my collection of consonantal objects. Would you have anything of that nature about your person? Can you give me a mangosteen? A mole? Possibly a pail of molten magma?', "It's possible…"],
      S: ['Why, all my games are fun games! I need you to find me something that starts with the letter S for my collection of consonantal objects. Would you have anything of that nature about your person? Can you give me a strawberry? A shrug? Maybe a slithering serpent?', 'Let me check my pack…'],
      T: ['Why, all my games are fun games! I need you to find me something that starts with the letter T for my collection of consonantal objects. Would you have anything of that nature about your person? Can you give me a tomato? a tomahawk? Just some miscellaneous tchotchke?', 'I might have something like that…'],
    }[letter];
    return [
      { text: 'Hello! Hello! Young person!', response: 'Me?' },
      { text: 'Yes, you. You have the look of a promising young abecedarian about you. Perhaps you would like to play a game?', response: 'Is it a fun game?' },
      { text: ask[0], response: ask[1] },
    ];
  },
  letter_match_explain: [{ text: "You see, I'm trying to start a collection of items that start with my particular letter of choice. If you could bring me one, I would be most grateful. Plus, I believe the entire exercise will be terrific fun!", response: 'OK' }],
  no_items: [
    { text: "Oh dear, you don't seem to have any items beginning with the correct letter, not one.", response: 'Sorry.' },
    { text: "No, it's fine. In fact, the game will be more fun this way! You're going to need to be re-embiggened to go find an item beginning with the correct letter.", response: 'Sounds like a plan.' },
    { text: 'You can talk to your Magic Rock whenever you please to return here. Please keep an eye out for an appropriately named item.', response: 'Will do.' },
  ],
  want_leave: [{ text: 'Oh, are you not having fun here? Would you prefer to leave?', response: 'Leave' }],
  want_leave_yes: [{ text: 'Well, if you decide to come back later, tell your Magic Rock and it will help you find your way.', response: 'Thanks.' }],
  anagrams: [
    { text: 'Hello! Hello! My friend, I am so glad to see you again. I have a game of utmost import, and you simply must assist me!', response: 'Well, OK!' },
    { text: 'The game is simple, but at the same time oh so difficult! From a pool of six different letters—A, B, E, M, S and T—you must make as many three letter words as you can within the space of three minutes.', response: 'Sounds simple enough.' },
    { text: 'Is it? Many have tried, only to face the embarrassment of crushing defeat.', response: "I'm certain I can do it." },
    { text: "Then I wish you luck, my young friend. I'm exceptionally excited about this one. All my hopes and dreams are riding on your shoulders.", response: 'Yeah, no pressure or anything.' },
    { text: 'Remember, you will only have three minutes to spell as many three letter words using only A, B, E, M, S and T. Are you ready to start now?', response: '' },
  ],
  anagrams_choices: [{ label: "Yes, I'm ready.", value: 'yes' }, { label: "No, I'm not ready.", value: 'no' }],
  anagrams_no: [{ text: 'Very well. Come talk to me when you feel you are ready.', response: 'OK' }],
  anagram_start: [{ text: 'Ah, are you ready to begin?', response: '' }],
  anagram_start_choices: [{ label: 'Yes', value: 'yes' }, { label: 'No', value: 'no' }],
  anagram_start_yes: [{ text: 'Then you have three minutes to spell as many words as you can with the letters A, B, E, M, S and T. Begin!', response: 'OK!' }],
  anagram_start_no: [{ text: "Hrmph. Take your time, then. It's better that you be prepared, after all.", response: 'Thanks!' }],
  done_spelling_1: [
    { text: 'Oh.', response: 'Was that not good?' },
    { text: 'No. That was… well, it was fine. You tried admirably against impossible odds.', response: 'Well, I did what I could.' },
    { text: '… Which is all that can be asked of anyone! As a reward, please accept 200 iMG and 20 favor with Friendly, the Giant of writing.', response: 'Gladly.' },
  ],
  done_spelling_3: [
    { text: 'Excellent work!', response: 'Thanks.' },
    { text: 'Yes, quite splendid indeed. As a reward, please accept 400 iMG and 40 favor with Friendly, the Giant of writing.', response: 'Gladly!' },
  ],
  done_spelling_5: [
    { text: 'Oh my.', response: 'Was that good?' },
    { text: 'Good? My young friend, that was simply magnificent. Breathtaking!', response: 'Aw, shucks.' },
    { text: 'For your outstanding accomplishments in the field of spelling, please accept 800 iMG and 80 favor with Friendly, the Giant of writing.', response: 'Gladly!' },
  ],
  spelling_fail: [
    { text: 'Hm…', response: "That wasn't very good, was it?" },
    { text: "Well, you are very young. Perhaps you don't know many words yet?", response: 'I can do better! I got distracted.' },
    { text: 'Distracted you say? Of course. Would you like to try again, then?', response: '' },
  ],
  spelling_fail_choices: [{ label: "Yes, I'm ready.", value: 'yes' }, { label: "No, I'd like to think about this.", value: 'no' }],
  spelling_fail_no: [{ text: 'Very well, please talk to me when you are ready to try again.', response: 'OK' }],
  anagram_explain: [{ text: "Yes, you'll need to make as many three-letter words as you possibly can using only the letters A, B, E, M, S and T. It's trickier than it sounds!", response: 'Gotcha.' }],
};

/** callback_teaParty lines: [speaker, text, delay s, bubble s]; delta_x -100 is the pink one, 175 the teddy. */
export const TEA_PARTY = {
  letter_block_1: [
    ['thing', 'This tea is delicious.', 0, 3],
    ['bear', 'Why, thank you. I try to make sure never to steep it for too long.', 3, 5],
    ['thing', 'You are a very gracious host.', 8, 3],
    ['bear', 'Yes, I am hosting a tea party.', 11, 3],
    ['thing', 'We are having fun.', 14, 3],
  ],
  letter_block_2: [
    ['thing', 'The tea party is lovely today.', 0, 5],
    ['bear', 'Yes. What is your favourite kind of tea?', 3, 3],
    ['thing', "I'm glad you asked. My favourite kind of tea is every kind of tea.", 6, 5],
    ['bear', 'What a coincidence as that is also my favourite.', 11, 5],
    ['thing', 'It is good to have a tea party.', 16, 3],
    ['bear', 'Yes, we should always have a tea party.', 19, 3],
    ['thing', 'The tea party will never stop.', 22, 3],
  ],
  letter_block_3: [
    ['thing', 'I have a confession, friend Bear.', 0, 3],
    ['bear', 'The tea party is a time of unburdening, friend. Let your confession be heard.', 3, 5],
    ['thing', 'Over the past several years, I feel I have lost my enthusiasm for the tea party.', 8, 6],
    ['bear', 'I also have a confession, friend Thing.', 14, 3],
    ['thing', 'It is unwise to trouble your soul with heavy thoughts.', 17, 5],
    ['bear', 'Over the past several years I too have lost my enthusiasm for the tea party.', 23, 6],
    ['thing', 'Let us be done with this ridiculous farce.', 29, 3],
    ['bear', 'The tea party is over.', 32, 3],
    ['thing', 'Please pass the sugar.', 37, 3],
  ],
};

/** callback_createBlocks (letter_block_3.js 75-87): x 0, 150, 300 at y -120, floating (obey_physics false). */
export const BLOCKS = [0, 150, 300].map((x) => AT(x, -120));
/** Right of where done_spelling puts you (471, facing right). His spot and height are ours. */
export const MR_BLOCK = { x: 2640, y: FLOOR - 40 };
/**
 * The middle of the tea table; the party starts once you are beside it. The two bubbles' tips are where a Snap of the
 * second quest shows the first one, and 275 px right of it (delta_x -100 and 175), 80 lower (delta_y -550 and -470).
 */
export const TEA = { x: 3157, reach: 350, thing: [3061, 573], bear: [3336, 653] };
/** Over the blocks and in view from the floor (the view is 625 px tall), clear of the outlet. */
const BOARD = { x: 2130, y: 452 };
/** letter_block_1.js 133: -1528, -143, on the little stool by the door. */
export const SPAWN = { x: AT(-1528).x, y: 857 };

/** What you can stand on: [id, left, right, y], along the middle of each lit top. */
export const LEDGES = Object.freeze([
  ['kids_stool', 412, 540, 857],
  ['kids_table', 0, 362, 808],
  ['kids_rings', 800, 878, 812],
  ['kids_bed', 868, 1722, 687],
  ['kids_tea_stool_l', 2722, 2816, 868],
  ['kids_tea_table', 2838, 3478, 805],
  ['kids_tea_stool_r', 3521, 3613, 866],
]);

/** The room itself, for all three of Mr. Block's quests: its picture, floor and ledges, and where you arrive. */
export function playroom(engine, label = 'kids-room') {
  return {
    width: W,
    height: H,
    background: measuredView(engine, KIDS_ROOM, { tsid: 'kids_room', label }),
    platforms: [
      plat(0, FLOOR, W, FLOOR, 'invisible', { id: 'kids_floor' }),
      ...LEDGES.map(([id, x1, x2, y]) => plat(x1, y, x2, y, 'invisible', { id })),
    ],
    spawn: { ...SPAWN },
  };
}

/**
 * Friend Bear and friend Thing are the room's own teddy and pink tall guy; their words come from two unseen
 * spots by them, as the source's hidden_guy. `add` puts a container in the room and returns it.
 */
export function teaSeats(PIXI, add) {
  const seat = ([x, y], label) => {
    const sprite = add(new PIXI.Container());
    sprite.x = x;
    sprite.y = y + 72; // the bubble's tip: the seat's own 60 px and the 12 px gap above it
    return { sprite, label, artHeight: 60 };
  };
  return { thing: seat(TEA.thing, 'Thing'), bear: seat(TEA.bear, 'Bear') };
}

function blockTexture(PIXI, letter, frame = 0) {
  const base = sourceFromUrl(`${BLOCK_ART}${letter}.webp`);
  const make = () => frameTexture(base, new PIXI.Rectangle(frame * 139, 0, 139, 197));
  return isLoaded(base) ? make() : null;
}

function setBlockLetter(ctx, block, letter) {
  const { PIXI } = ctx;
  block.letter = letter;
  const url = `${BLOCK_ART}${letter}.webp`;
  const tex = blockTexture(PIXI, letter);
  if (tex) block.sprite.texture = tex;
  else {
    const base = sourceFromUrl(url);
    onLoaded(base, () => {
      if (block.letter === letter && !block.sprite.destroyed) block.sprite.texture = blockTexture(PIXI, letter);
    });
  }
  block.target.subtitle = `Shows ${letter}`;
}

function mrBlockSprite(ctx, letter) {
  const { PIXI } = ctx;
  const base = sourceFromUrl(`${ROOM_ART}mr-block-${letter}.webp`);
  const spr = new PIXI.Sprite(PIXI.Texture.EMPTY);
  const apply = () => { spr.texture = frameTexture(base, new PIXI.Rectangle(0, 0, 121, 117)); };
  if (isLoaded(base)) apply();
  else onLoaded(base, apply);
  standOnFeet(spr);
  return spr;
}

/* ------------------------------------------------------------------ */
/* Conversations                                                       */
/* ------------------------------------------------------------------ */

const talk = (ctx, beats, choices) => ctx.converse({ title: 'Mr. Block', kicker: ctx.def?.title || '', beats: beats.map((b) => ({ ...b })), choices });

async function blocksRequest(ctx) {
  ctx.data.talked = true;
  await talk(ctx, DIALOG.blocks_request(ctx.data.letter));
}

async function giveItem(ctx, preset) {
  const items = giftable(ctx.engine.inv, ctx.data.letter);
  if (!items.length) {
    await talk(ctx, DIALOG.no_items);
    ctx.leave();
    return false;
  }
  const choice = preset || await ctx.converse({
    title: 'Mr. Block',
    kicker: 'Give Mr. Block an item',
    text: `Give Mr. Block something that starts with ${ctx.data.letter}:`,
    choices: [...items.slice(0, 7).map((it) => ({ label: it.label, value: it.id })), { label: 'Never mind', value: '', cancel: true }],
  });
  const item = items.find((it) => it.id === choice);
  if (!item) return false;
  ctx.take(item.id, 1);
  ctx.data.gave = item.id;
  ctx.activity(`You give Mr. Block your ${item.label}.`);
  ctx.progress('correct_letter_item');
  ctx.solve();
  ctx.sound('QUEST_COMPLETE', { volume: 0.4 });
  await ctx.turnIn();
  ctx.leave();
  return true;
}

async function wantLeave(ctx) {
  const answer = await talk(ctx, DIALOG.want_leave, [{ label: 'Leave', value: 'leave' }, { label: 'Stay', value: 'stay', cancel: true }]);
  if (answer !== 'leave') return;
  await talk(ctx, DIALOG.want_leave_yes);
  ctx.leave();
}

async function anagrams(ctx) {
  ctx.data.talked = true;
  const answer = await talk(ctx, DIALOG.anagrams, DIALOG.anagrams_choices);
  if (answer === 'yes') createBlocks(ctx);
  else await talk(ctx, DIALOG.anagrams_no);
}

async function anagramStart(ctx) {
  const answer = await talk(ctx, DIALOG.anagram_start, DIALOG.anagram_start_choices);
  if (answer === 'yes') {
    await talk(ctx, DIALOG.anagram_start_yes);
    createBlocks(ctx);
  } else await talk(ctx, DIALOG.anagram_start_no);
}

/* ------------------------------------------------------------------ */
/* Word Up blocks                                                      */
/* ------------------------------------------------------------------ */

/** A block's own height (the lower part of its 139 x 197 cell). */
export const BLOCK_H = 94;

function createBlocks(ctx) {
  removeBlocks(ctx);
  const { PIXI } = ctx;
  ctx.data.spelled = [];
  ctx.data.blocks = START_LETTERS.map((letter, i) => {
    const spr = new PIXI.Sprite(PIXI.Texture.EMPTY);
    standOnFeet(spr);
    spr.x = BLOCKS[i].x;
    spr.y = BLOCKS[i].y;
    spr.zIndex = 45;
    const target = ctx.register({ classId: 'letter_block', label: `Letter Block ${i + 1}`, subtitle: `Shows ${letter}`, sprite: spr, qiBlock: i });
    const block = { sprite: spr, target, letter, spin: 0 };
    setBlockLetter(ctx, block, letter);
    return block;
  });
  // callback_createBlocks makes each with createItemStackWithPoof
  // (letter_block_3.js 75-92, location.js 2054-2070): proto_puff poof_in and PROTO_PUFF (G285).
  const puffs = ctx.add(new PIXI.Container(), 46);
  for (const b of ctx.data.blocks) playPoofIn(PIXI, { layer: puffs, x: b.sprite.x, bottom: b.sprite.y, itemH: BLOCK_H });
  ctx.sound('PROTO_PUFF', { volume: 0.5 });
  ctx.data.spelling = true;
  ctx.data.spellEndsAt = Date.now() + SPELL_MS;
  // letter_block_3.js 67-68: instances_cancel_exit_prompt('kids_room') (an open "Are you
  // stuck?" goes), then instances_schedule_exit_prompt('kids_room', 5*60).
  ctx.cancelStuckPrompt?.();
  ctx.scheduleStuckPrompt?.(EXIT_PROMPT_MS);
  // move_avatar x 150 (the middle block), facing left.
  ctx.place(BLOCKS[1].x, FLOOR);
  if (ctx.player) ctx.player.facing = 'left';
  ctx.sound('QUEST_ACCEPT', { volume: 0.4 });
  drawBoard(ctx);
}

function removeBlocks(ctx) {
  for (const b of ctx.data.blocks || []) ctx.unregister(b.target);
  ctx.data.blocks = [];
}

export function spinBlock(ctx, index) {
  const block = ctx.data.blocks?.[index];
  if (!block || !ctx.data.spelling) return null;
  setBlockLetter(ctx, block, nextLetter(block.letter));
  block.spin = Date.now();
  ctx.sound('CLICK_SUCCESS', { volume: 0.32 });
  const word = recordWord(ctx.data.spelled, ctx.data.blocks.map((b) => b.letter));
  if (word) {
    ctx.floatText(BLOCKS[1].x, BLOCKS[1].y - 120, `${word}!`, 0xffe066);
    ctx.sound('QUOIN_XP', { volume: 0.35 });
    drawBoard(ctx);
  }
  return word;
}

/** The word list overlay (doSpellingOverlays), as a board on the wall: ??? until spelled. */
function drawBoard(ctx) {
  const { PIXI, kit } = ctx;
  if (ctx.data.board && !ctx.data.board.destroyed) ctx.data.board.destroy({ children: true });
  const board = new PIXI.Container();
  const g = new PIXI.Graphics();
  g.roundRect(BOARD.x, BOARD.y, 500, 266, 12).fill(0x2f5a4a).stroke({ width: 10, color: 0x9b6b3f, alpha: 1 });
  board.addChild(g);
  board.addChild(kit.label(PIXI, `WORDS  ${ctx.data.spelled.length}/${WORD_UP_WORDS.length}`, BOARD.x + 250, BOARD.y + 24, { size: 17, fill: 0xf4f0d6, weight: '900' }));
  WORD_UP_WORDS.forEach((word, i) => {
    const col = Math.floor(i / 6);
    const row = i % 6;
    const done = ctx.data.spelled.includes(word);
    board.addChild(kit.label(PIXI, done ? word : '???', BOARD.x + 65 + col * 124, BOARD.y + 62 + row * 32, {
      size: 19, fill: done ? 0xffe066 : 0x8fb3a3, weight: done ? '900' : '700', alpha: done ? 1 : 0.7,
    }));
  });
  board.zIndex = 5;
  ctx.data.board = ctx.add(board, 5);
}

async function doneSpelling(ctx) {
  ctx.data.spelling = false;
  removeBlocks(ctx);
  const count = ctx.data.spelled.length;
  ctx.data.lastCount = count;
  // move_avatar x 471, facing right (toward Mr. Block).
  ctx.place(AT(471).x, FLOOR);
  if (ctx.player) ctx.player.facing = 'right';
  const tier = spellingTier(count);
  ctx.data.tier = tier.id;
  if (tier.id === 'fail') {
    const answer = await talk(ctx, DIALOG.spelling_fail, DIALOG.spelling_fail_choices);
    if (answer === 'yes') createBlocks(ctx);
    else await talk(ctx, DIALOG.spelling_fail_no);
    return;
  }
  await talk(ctx, DIALOG[tier.id]);
  applyRewards(ctx.engine.pc, { xp: tier.xp, favor: { giant: 'friendly', points: tier.favor } });
  ctx.floatText(ctx.player.x, ctx.player.y - 90, `+${tier.xp} iMG`, 0xc9a7ff);
  ctx.engine.updateHud();
  ctx.progress('spell_words');
  ctx.solve();
  await ctx.turnIn();
  ctx.leave();
}

/* ------------------------------------------------------------------ */
/* Tea party                                                           */
/* ------------------------------------------------------------------ */

function teaParty(ctx) {
  if (ctx.data.teaDone) return;
  ctx.data.teaDone = true;
  const lines = TEA_PARTY[ctx.questId] || TEA_PARTY.letter_block_1;
  for (const [who, text, delay, secs] of lines) {
    const t = setTimeout(() => {
      const speaker = ctx.data.tea?.[who];
      if (speaker && !speaker.sprite.destroyed && ctx.run) ctx.say(speaker, text, secs * 1000);
    }, delay * 1000);
    (ctx.data.timers ||= []).push(t);
  }
}

/* ------------------------------------------------------------------ */
/* Room                                                                */
/* ------------------------------------------------------------------ */

export const room = {
  id: 'kids_room',
  title: "Mr. Block's Playroom",
  icon: 'assets/sprites/quests/four-letter/quest-icon.webp',
  theme: 'warm',
  // G315: template in hub 61 'Simple Level Quests' (inc_data_maps_prod.js 245), a dev label; plain remake wording.
  hubName: 'Quest',
  durationMs: 0,
  clientJump: true, // laid out at Glitch's own scale: its real jump, 142 px
  exitPromptMs: EXIT_PROMPT_MS, // "Are you stuck?" after 5 * 60 (runtime maybeAskStuck)
  leaveText: 'Oh, are you not having fun here? Would you prefer to leave?',

  start(ctx) {
    const forced = String(ctx.param('kidsletter') || '').toUpperCase();
    ctx.data.letter = LETTERS.includes(forced) ? forced : LETTERS[Math.floor(Math.random() * LETTERS.length)];
  },

  stageLabel: () => "Mr. Block's Playroom",

  build(ctx) {
    return { label: "Mr. Block's Playroom", hubName: 'Quest', ...playroom(ctx.engine) };
  },

  enter(ctx) {
    ctx.data.talked = false;
    ctx.data.teaDone = false;
    // The word board is drawn on entry, before anagrams() starts the game.
    if (!Array.isArray(ctx.data.spelled)) ctx.data.spelled = [];
    const spr = mrBlockSprite(ctx, ctx.data.letter);
    spr.x = MR_BLOCK.x;
    spr.y = MR_BLOCK.y;
    spr.zIndex = 44;
    ctx.data.mrBlock = ctx.register({
      classId: 'npc_letterblock',
      label: 'Mr. Block',
      // G318: Mr. Block's own description (items/npc_letterblock.js 8); the other line is the quest's want.
      subtitle: ctx.questId === 'letter_block_3' ? 'A block with a letter on it.' : `Collects things that start with ${ctx.data.letter}`,
      sprite: spr,
    });
    ctx.data.tea = teaSeats(ctx.PIXI, (seat) => ctx.add(seat, 44));
    if (ctx.data.spelling) createBlocks(ctx);
    else if (ctx.questId === 'letter_block_3') drawBoard(ctx);
    ctx.activity('You shrink down and arrive in Mr. Block’s Playroom.');
  },

  clear(ctx) {
    for (const t of ctx.data.timers || []) clearTimeout(t);
    ctx.data.timers = [];
  },

  /** Word Up's own Time overlay while the blocks are out (letter_block_3.js updateTimeOverlay); no other clock. */
  clock(ctx) {
    return ctx.data.spelling ? Math.max(0, ctx.data.spellEndsAt - Date.now()) : undefined;
  },
  lowMs: 20_000,

  tick(ctx) {
    const p = ctx.player;
    if (!p) return;
    const t = Date.now();
    const mb = ctx.data.mrBlock?.sprite;
    if (mb && !mb.destroyed) mb.y = MR_BLOCK.y + Math.sin(t / 420) * 6;
    for (const b of ctx.data.blocks || []) {
      if (!b.spin || b.sprite.destroyed) continue;
      const k = Math.min(1, (t - b.spin) / 450);
      b.sprite.scale.x = Math.abs(Math.cos(k * Math.PI));
      if (k >= 1) {
        b.sprite.scale.x = 1;
        b.spin = 0;
      }
    }
    // engine.busy() is always true inside a room scene; only a verb, menu or dialogue interrupts here.
    const interrupted = ctx.engine.acting() || ctx.engine.questDialogueOpen();
    if (!ctx.data.talked && !ctx.dialogOpen() && !interrupted && Math.abs(p.x - MR_BLOCK.x) < 120) {
      if (ctx.questId === 'letter_block_3') anagrams(ctx);
      else blocksRequest(ctx);
    }
    if (!ctx.data.teaDone && Math.abs(p.x - TEA.x) < TEA.reach) teaParty(ctx);
    if (ctx.data.spelling && t >= ctx.data.spellEndsAt) doneSpelling(ctx);
  },

  verbs(ctx, target) {
    if (target.classId === 'letter_block') {
      return [{ id: 'spin', label: 'Spin', enabled: ctx.data.spelling === true, tooltip: 'Click to spin this letter block and see what you get!' }];
    }
    if (target.classId !== 'npc_letterblock') return [];
    const out = [];
    if (!ctx.data.spelling) out.push({ id: 'talk_to', label: 'Talk to', enabled: true, tooltip: 'Talk to Mr. Block' });
    if (ctx.questId === 'letter_block_1') out.push({ id: 'give', label: 'Give', enabled: true, tooltip: 'Give Mr. Block an item' });
    out.push({ id: 'leave', label: 'Leave', enabled: true, tooltip: 'Get yourself out of here!' });
    return out;
  },

  runVerb(ctx, target, verbId) {
    if (target.classId === 'letter_block') {
      if (verbId === 'spin') spinBlock(ctx, target.qiBlock);
      return true;
    }
    if (verbId === 'leave') wantLeave(ctx);
    else if (verbId === 'give') giveItem(ctx);
    else if (verbId === 'talk_to') {
      if (ctx.questId === 'letter_block_3') {
        if (!ctx.data.talked) anagrams(ctx);
        else anagramStart(ctx);
      } else if (!ctx.data.talked) blocksRequest(ctx);
      else talk(ctx, DIALOG.letter_match_explain);
    }
    return true;
  },

  objective(ctx) {
    if (ctx.questId === 'letter_block_3') {
      if (ctx.data.spelling) {
        return { text: 'Spin the blocks to spell three-letter words from A, B, E, M, S and T.', stats: [['words', `${ctx.data.spelled.length}/${WORD_UP_WORDS.length}`]] };
      }
      return { text: ctx.data.talked ? 'Talk to Mr. Block when you are ready.' : 'Find Mr. Block.', stats: [['words', `${ctx.data.lastCount ?? 0}/${WORD_UP_WORDS.length}`]] };
    }
    return {
      text: ctx.data.talked ? `Give Mr. Block something that starts with ${ctx.data.letter}.` : 'Find Mr. Block.',
      stats: [['letter', ctx.data.letter]],
    };
  },

  publish(ctx) {
    ctx.setData('kidsLetter', ctx.data.letter || '');
    ctx.setData('kidsTalked', ctx.data.talked ? '1' : '0');
    ctx.setData('kidsGave', ctx.data.gave || '');
    ctx.setData('kidsSpelling', ctx.data.spelling ? '1' : '0');
    ctx.setData('kidsWords', (ctx.data.spelled || []).join(','));
    ctx.setData('kidsTier', ctx.data.tier || '');
    ctx.setData('kidsTea', ctx.data.teaDone ? '1' : '0');
    ctx.setData('kidsBlocks', (ctx.data.blocks || []).map((b) => b.letter).join(''));
  },

  /**
   * G971: the tea party and Mr. Block's talk; Child's Play then gives an item
   * (none: the no-item line sends you out), Word Up spells words to the
   * mode's count and gets its tier; then out.
   */
  autoplaySteps(ctx, mode) {
    const out = ['tea', 'talk'];
    if (ctx.questId === 'letter_block_1') {
      if (mode === 'talk') return out;
      // none: no item to give is played too (the no-item line sends you out).
      if (mode === 'none' && !giftable(ctx.engine.inv, ctx.data.letter).length) return [...out, 'left'];
      return mode === 'award' ? [...out, 'gift'] : [...out, 'gift', 'exit'];
    }
    out.push('ready');
    if (mode === 'blocks') return out;
    out.push('words');
    if (mode === 'fail') return [...out, 'fail'];
    return mode === 'award' ? [...out, 'tier'] : [...out, 'tier', 'exit'];
  },

  async autoplay(ctx, mode) {
    const run = ctx.run;
    const settle = async (pred, ms = 15_000) => {
      const end = Date.now() + ms;
      while (!pred() && Date.now() < end) await ctx.wait(120);
    };
    const pressThrough = async (pick) => {
      // Advance the open conversation; on the last page take `pick` (index) if given.
      for (let i = 0; i < 20 && ctx.dialogOpen(); i++) {
        const buttons = [...document.querySelectorAll('#qi-dialogue [data-qi-choices] button')];
        if (buttons.length > 1 && pick != null) buttons[pick]?.click();
        else ctx.advanceDialog();
        await ctx.wait(250);
      }
    };
    const dismissAward = async () => {
      for (let i = 0; i < 40; i++) {
        const el = document.getElementById('award-screen');
        if (el && !el.hidden) el.querySelector('[data-award-next]:not([hidden])')?.click() || el.querySelector('[data-award-close]')?.click();
        await ctx.wait(300);
        if (!ctx.run) return;
      }
    };
    await ctx.wait(800);
    // Tea party first, then walk into Mr. Block.
    ctx.place(TEA.x, FLOOR);
    await settle(() => ctx.data.teaDone, 4000);
    await ctx.wait(1200);
    ctx.place(MR_BLOCK.x - 60, FLOOR);
    await settle(() => ctx.dialogOpen());
    ctx.step('tea', ctx.data.teaDone === true);
    ctx.step('talk', ctx.dialogOpen());
    if (ctx.questId === 'letter_block_1') {
      await pressThrough();
      if (mode === 'talk') return 'talked';
      const item = giftable(ctx.engine.inv, ctx.data.letter)[0];
      if (!item && mode !== 'none') return 'no-item';
      const giving = giveItem(ctx, item?.id);
      await ctx.wait(400);
      await pressThrough();
      if (item) ctx.step('gift', ctx.data.gave === item.id);
      if (mode === 'award') return 'award';
      await dismissAward();
      await giving;
      if (!item) return ctx.step('left', !ctx.data.gave && runOutcome(run) !== 'complete' && !ctx.run) ? 'left' : 'stuck';
      return ctx.step('exit', runOutcome(run) === 'complete') ? 'complete' : 'stuck';
    }
    await pressThrough(0); // Yes, I'm ready.
    await settle(() => ctx.data.spelling);
    if (!ctx.step('ready', ctx.data.spelling === true)) return 'stuck:ready';
    if (mode === 'blocks') return 'spelling';
    const target = mode === 'fail' ? 2 : mode === 'some' ? 5 : 21;
    const words = [...WORD_UP_WORDS];
    while (ctx.data.spelling && ctx.data.spelled.length < target && words.length) {
      const word = words.shift();
      for (let i = 0; i < 3; i++) {
        let guard = 0;
        // G971: a spin can spell a word on the way; stop at the target (fail must stay under 3).
        while (ctx.data.blocks[i].letter !== word[i] && guard++ < 6 && ctx.data.spelled.length < target) spinBlock(ctx, i);
      }
      await ctx.wait(60);
    }
    await ctx.wait(1500);
    ctx.step('words', mode === 'fail' ? ctx.data.spelled.length < 3 : ctx.data.spelled.length >= target);
    ctx.data.spellEndsAt = Date.now();
    await settle(() => ctx.dialogOpen());
    await ctx.wait(400);
    if (mode === 'fail') {
      await pressThrough(1);
      return ctx.step('fail', ctx.data.tier === 'fail') ? 'failed' : 'stuck';
    }
    await pressThrough();
    ctx.step('tier', Boolean(ctx.data.tier) && ctx.data.tier !== 'fail');
    if (mode === 'award') return 'award';
    await ctx.wait(800);
    await dismissAward();
    for (let i = 0; i < 20 && run?.status !== 'left'; i++) await ctx.wait(200);
    return ctx.step('exit', runOutcome(run) === 'complete') ? 'complete' : 'stuck';
  },
};

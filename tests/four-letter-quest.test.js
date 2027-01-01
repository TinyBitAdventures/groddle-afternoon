import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  FOUR_LETTER_BLOCKS,
  FOUR_LETTER_LAYOUT,
  FOUR_LETTER_QUEST_ID,
  FOUR_LETTER_REWARD,
  createFourLetterState,
  currentFourLetterRiddle,
  fourLetterObjective,
  fourLetterWord,
  spinFourLetterBlock,
  startFourLetterPuzzle,
} from '../public/js/four-letter-quest.js?v=1f99ccdd';
import { BLOCKS, FLOOR, LEDGES, MR_BLOCK, SPAWN, TEA, TEA_PARTY, playroom, teaSeats } from '../public/js/quest-rooms/kids-room.js?v=c5cf8b3c';
import { fakePixi } from './fake-scene.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, '..', 'public');

function spinUntil(state, blockIndex, wanted) {
  let result = null;
  for (let i = 0; i < FOUR_LETTER_BLOCKS[blockIndex].letters.length; i += 1) {
    result = spinFourLetterBlock(state, blockIndex);
    if (state.letters[blockIndex] === wanted) return result;
  }
  throw new Error(`Could not spin block ${blockIndex} to ${wanted}`);
}

test('Four Letter Words uses the exact source block setup and reward', () => {
  const state = createFourLetterState();
  assert.equal(FOUR_LETTER_QUEST_ID, 'letter_block_2');
  assert.deepEqual(state.letters, ['B', 'S', 'M', 'E']);
  assert.deepEqual(FOUR_LETTER_BLOCKS.map((block) => [...block.letters]), [
    ['M', 'T', 'B'],
    ['E', 'A', 'S'],
    ['A', 'M', 'S'],
    ['T', 'E', 'B'],
  ]);
  assert.deepEqual(FOUR_LETTER_REWARD, {
    xp: 500,
    currants: 300,
    mood: 200,
    favor: { giant: 'lem', points: 50 },
  });
});

test('blocks cannot spin before Mr. Block starts the puzzle', () => {
  const state = createFourLetterState();
  assert.equal(spinFourLetterBlock(state, 0).reason, 'not_running');
  assert.equal(startFourLetterPuzzle(state).ok, true);
  assert.equal(currentFourLetterRiddle(state).answer, 'MAST');
  assert.match(fourLetterObjective(state), /Riddle 1 of 3/);
});

test('spinning cycles each restricted letter list in source order', () => {
  const state = createFourLetterState();
  startFourLetterPuzzle(state);
  assert.equal(spinFourLetterBlock(state, 0).letter, 'M');
  assert.equal(spinFourLetterBlock(state, 0).letter, 'T');
  assert.equal(spinFourLetterBlock(state, 0).letter, 'B');
  assert.equal(fourLetterWord(state), 'BSME');
});

test('the three source words solve in order and finish the puzzle', () => {
  const state = createFourLetterState();
  startFourLetterPuzzle(state);

  spinUntil(state, 0, 'M');
  spinUntil(state, 1, 'A');
  spinUntil(state, 2, 'S');
  let result = spinUntil(state, 3, 'T');
  assert.equal(result.reason, 'riddle_solved');
  assert.deepEqual(state.solvedWords, ['MAST']);

  spinUntil(state, 0, 'T');
  spinUntil(state, 3, 'E');
  result = spinUntil(state, 2, 'M');
  assert.equal(result.reason, 'riddle_solved');
  assert.deepEqual(state.solvedWords, ['MAST', 'TAME']);

  spinUntil(state, 0, 'B');
  spinUntil(state, 1, 'E');
  spinUntil(state, 2, 'A');
  result = spinUntil(state, 3, 'T');
  assert.equal(result.reason, 'complete');
  assert.equal(result.complete, true);
  assert.equal(state.status, 'solved');
  assert.deepEqual(state.solvedWords, ['MAST', 'TAME', 'BEAT']);
  assert.equal(currentFourLetterRiddle(state), null);
  assert.equal(fourLetterObjective(state), 'All three riddles solved');
});

test('client ships the clean room, original block art, verbs, HUD, and deterministic QA route', () => {
  const game = fs.readFileSync(path.join(publicDir, 'game.js'), 'utf8');
  const content = fs.readFileSync(path.join(publicDir, 'content.js'), 'utf8');
  const html = fs.readFileSync(path.join(publicDir, 'play/index.html'), 'utf8');
  const css = fs.readFileSync(path.join(publicDir, 'style.css'), 'utf8');

  for (const letter of ['A', 'B', 'E', 'M', 'S', 'T']) {
    assert.equal(
      fs.existsSync(path.join(publicDir, 'assets', 'sprites', 'quests', 'four-letter', `letter-block-${letter}.webp`)),
      true
    );
  }
  assert.equal(
    fs.existsSync(path.join(publicDir, 'assets', 'sprites', 'quests', 'four-letter', 'mr-block.webp')),
    true
  );
  assert.match(game, /letterautoplay/);
  assert.match(game, /handleFourLetterTarget/);
  assert.match(content, /classId === 'letter_block'/);
  assert.match(content, /classId === 'npc_letterblock'/);
  assert.match(html, /id="four-letter-hud"/);
  assert.match(css, /\.four-letter-word span\.is-spinning/);
});

test('the puzzle is where letter_block_2.js puts it in the Kid\'s Room of the other two quests', () => {
  const game = fs.readFileSync(path.join(publicDir, 'game.js'), 'utf8');
  const fn = (name) => new RegExp(`\\n(?:async )?function ${name}\\([\\s\\S]*?\\n\\}\\n`).exec(game)[0];
  const at = (x) => 2000 + x; // GSJS x 0 is the middle of the room
  assert.deepEqual([...FOUR_LETTER_LAYOUT.blockXs], [-150, 0, 150, 300].map(at));
  assert.equal(FOUR_LETTER_LAYOUT.blockY, BLOCKS[0].y);
  assert.deepEqual([FOUR_LETTER_LAYOUT.startX, FOUR_LETTER_LAYOUT.solvedX], [at(75), at(471)]);
  assert.ok(FOUR_LETTER_LAYOUT.solvedX < MR_BLOCK.x);
  const scene = playroom({ buildStreetScene: () => new fakePixi.Container() }, 'four-letter-playroom');
  assert.deepEqual([scene.width, scene.height, FLOOR], [4000, 1000, 932]);
  assert.deepEqual(scene.spawn, SPAWN);
  assert.equal(scene.platforms.length, LEDGES.length + 1);
  const start = fn('startFourLetterQuest');
  assert.match(start, /import\('\.\/js\/quest-rooms\/kids-room\.js\?v=[0-9a-f]{8}'\)/);
  assert.match(start, /fourLetterRoom\.playroom\(engine/);
  assert.match(start, /bounds: \{ l: 0, r: scene\.width, t: 0, b: scene\.height \}/);
  assert.match(start, /player\.x = scene\.spawn\.x;\s*player\.y = scene\.spawn\.y;/);
  assert.match(start, /hubId: 'scene',/, 'indoors: no Glitchmas snow in the room');
  // You are full size: the room is the big thing (four players' pictures).
  assert.doesNotMatch(start + fn('leaveFourLetterQuest'), /baseScale/);
  assert.doesNotMatch(game, /kids-room-scene/);
});

test('Mr. Block speaks when you reach him, then the blocks come, and each answer brings you back to him', () => {
  const game = fs.readFileSync(path.join(publicDir, 'game.js'), 'utf8');
  const fn = (name) => new RegExp(`\\n(?:async )?function ${name}\\([\\s\\S]*?\\n\\}\\n`).exec(game)[0];
  assert.doesNotMatch(fn('startFourLetterQuest'), /openScriptedQuestDialogue|spawnFourLetterBlocks/);
  assert.match(fn('updateFourLetterQuest'), /!fourLetterState\._met && [^\n]*Math\.abs\(player\.x - MR_BLOCK\.x\) < 120\) meetFourLetterMrBlock\(\);/);
  assert.match(fn('meetFourLetterMrBlock'), /beats: FOUR_LETTER_INTRO,\s*onComplete: beginFourLetterRiddles,/);
  assert.match(fn('beginFourLetterRiddles'), /startFourLetterPuzzle\(fourLetterState\)[\s\S]*spawnFourLetterBlocks\(\);[\s\S]*placeFourLetterPlayer\(FOUR_LETTER_LAYOUT\.startX, 'left'\);/);
  assert.match(fn('handleFourLetterTarget'), /status === 'staging'\) meetFourLetterMrBlock\(\);[\s\S]*placeFourLetterPlayer\(FOUR_LETTER_LAYOUT\.solvedX, 'right'\);/);
});

test('the tea party has this quest\'s own lines and times, the pink one first (callback_teaParty)', () => {
  const lines = TEA_PARTY.letter_block_2;
  assert.deepEqual(lines.map((l) => l[2]), [0, 3, 6, 11, 16, 19, 22]);
  assert.deepEqual(lines.map((l) => l[3]), [5, 3, 5, 5, 3, 3, 3]);
  assert.equal(lines[0][1], 'The tea party is lovely today.');
  assert.equal(lines.at(-1)[1], 'The tea party will never stop.');
  lines.forEach(([who], i) => assert.equal(who, i % 2 ? 'bear' : 'thing'));
  const seats = teaSeats(fakePixi, (s) => s);
  assert.deepEqual([seats.thing.sprite.x, seats.bear.sprite.x], [TEA.thing[0], TEA.bear[0]]);
});

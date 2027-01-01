/**
 * The Kid's Room (public/js/quest-rooms/kids-room.js): built of Tiny Speck's own pieces where a player's whole-room
 * picture has them, with the quests' own places (I1020), and everything you can stand on within a plain jump.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as kit from '../public/js/quest-rooms/kit.js?v=f59f3d22';
import { BLOCKS, FLOOR, LEDGES, MR_BLOCK, SPAWN, TEA, TEA_PARTY, room } from '../public/js/quest-rooms/kids-room.js?v=e0f5e334';
import { KIDS_ROOM } from '../public/js/quest-rooms/kids-room-art.js?v=d414f3b5';
import { buildReachGraph } from '../public/js/builder/reach-graph.js?v=5901380a';
import { NORMAL_BUFF } from '../public/js/avatar-step.js?v=7d051e08';
import { fakePixi } from './fake-scene.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => join(root, 'public', p);
const pieces = KIDS_ROOM.layers.flatMap((l) => l.decos);
const [W, H] = KIDS_ROOM.size;
const scene = room.build({ PIXI: fakePixi, kit, data: {}, engine: { buildStreetScene: () => new fakePixi.Container() } });

describe("The Kid's Room: the picture's own pieces", () => {
  it('the room is the picture, 4000 x 1000, with everything the picture has in it', () => {
    assert.deepEqual([W, H, scene.width, scene.height], [4000, 1000, 4000, 1000]);
    const count = (n) => pieces.filter(([p]) => p === `k04_${n}`).length;
    for (const n of ['bed_01', 'doll_01_panda', 'wallcrack_02', 'door_01', 'door_02', 'dresser_03', 'teapot_01', 'teddybear_01', 'tallguything_01', 'table_07', 'table_08', 'xylophone_01', 'babyrings_01', 'sneaker_01', 'sock_01', 'pandasketch_01', 'cookbook_01', 'book_01_blue', 'electric_outlet_01']) assert.equal(count(n), 1, n);
    assert.equal(count('teacup_01'), 3);
    assert.equal(count('stool_01'), 4);
    assert.ok(pieces.length >= 75);
  });

  it('every piece is Tiny Speck\'s and shipped, and nothing of the room is drawn by hand', () => {
    for (const n of new Set(pieces.map(([p]) => p))) assert.ok(existsSync(pub(`assets/decos/groddle/${n}.webp`)), n);
    const src = readFileSync(pub('js/quest-rooms/kids-room.js'), 'utf8');
    assert.match(src, /measuredView\(engine, KIDS_ROOM/);
    assert.doesNotMatch(src, /buildKidsRoomScene|kit\.deco|kit\.gradient/);
    // The one drawn thing is the word board, the original's overlay.
    assert.equal(src.match(/new PIXI\.Graphics\(\)/g).length, 1);
  });
});

describe("The Kid's Room: the quests' own places", () => {
  it('you arrive on the stool, the blocks float at 0, 150 and 300, Mr. Block is right of 471', () => {
    assert.equal(FLOOR, H - 68);
    assert.equal(SPAWN.x, W / 2 - 1528);
    const stool = LEDGES.find(([id]) => id === 'kids_stool');
    assert.ok(SPAWN.x > stool[1] && SPAWN.x < stool[2] && SPAWN.y === stool[3]);
    assert.deepEqual(BLOCKS, [{ x: 2000, y: 880 }, { x: 2150, y: 880 }, { x: 2300, y: 880 }]);
    // Put at 471 after spelling, you are not yet in his box: his words are the tier's, not the first talk again.
    assert.ok(MR_BLOCK.x - (W / 2 + 471) > 120);
    assert.ok(TEA.x - TEA.reach > MR_BLOCK.x + 120, 'the tea party waits past him');
  });

  it('you are full size in a big room (four Snaps), with Glitch\'s own jump', () => {
    assert.equal(room.clientJump, true);
    assert.doesNotMatch(readFileSync(pub('js/quest-rooms/kids-room.js'), 'utf8'), /scalePlayer/);
  });

  it('the pink one speaks first and calls the other friend Bear; the teddy answers friend Thing', () => {
    for (const lines of Object.values(TEA_PARTY)) {
      lines.forEach(([who], i) => assert.equal(who, i % 2 ? 'bear' : 'thing'));
      for (const [who, text] of lines) {
        if (/friend Bear/.test(text)) assert.equal(who, 'thing');
        if (/friend Thing/.test(text)) assert.equal(who, 'bear');
      }
    }
    assert.ok(TEA.thing[0] < TEA.x && TEA.bear[0] > TEA.x);
  });

  it('the bed, the tables, the stools and the rings are a plain jump away, and back', () => {
    const street = { tsid: 'ROOM', bounds: { l: 0, r: W, t: 0, b: H }, platforms: scene.platforms, barriers: [], walls: [], signposts: [], doors: [], ladders: [] };
    const { graph: g } = buildReachGraph(street, { buff: NORMAL_BUFF, scale: 1, wallLandings: true });
    let start = -1;
    for (let n = 0; n < g.x.length; n += 1) if (g.kind[n] === 's' && Math.abs(g.y[n] - SPAWN.y) < 4 && (start < 0 || Math.abs(g.x[n] - SPAWN.x) < Math.abs(g.x[start] - SPAWN.x))) start = n;
    assert.ok(start >= 0);
    const fwd = g.bfs([start]);
    const back = g.bfs([start], 'rev');
    for (const [id, x1, x2, y] of LEDGES) {
      let there = false;
      for (let n = 0; n < g.x.length; n += 1) if (fwd[n] && back[n] && g.x[n] >= x1 && g.x[n] <= x2 && Math.abs(g.y[n] - y) < 2) there = true;
      assert.ok(there, id);
    }
  });
});

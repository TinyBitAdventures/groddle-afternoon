/**
 * #885 (Kelba Vallu skill shot), root R2. Austin's rulings, 2026-12-01:
 * (a) "Place quoins where players' pictures show Glitch had them": the Eleven snaps measured 487
 *     streets (tests/quoin-spots.test.js); every other street's quoins stood on planner spots.
 *     tools/quoin-spots/measure.py places players' other pictures (whole-street tumblr posts,
 *     Flickr and glitch.com screenshots, gameplay video frames) on their streets and measures the
 *     quoins in them; tools/quoin-spots/pictures.json records each spot's picture and confidence,
 *     public/js/quoin-picture-spots-data.js is what the game and the realtime server read.
 * (b) "Use each street's archived quoin count instead of the default 8": a street with planned
 *     spots gets as many quoins as its 2012 file names (Quoin and Coin objrefs, street-ecology.json
 *     archivedQuoins); measured streets keep their measured counts.
 * Kelba Vallu: a player remembered a jump off the top branch's left side that hit a high value
 * quoin. johnexploresur's whole-street picture (0.64 scale) shows five quoins arcing up and over
 * from that branch's tip (566, 304); a 1:1 screenshot (slothknockers) confirms the top two and a
 * glitch.com snap the far end, a Flickr screenshot the time quoin over the trunk's stairs. On the
 * base build (v0.88.1) the planner put all of Kelba Vallu's eight on floors.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=b8ea30df';
import { streetHeight, streetWidth } from '../public/js/street-model.js?v=a9a05f9d';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=2c959c73';
import { JUMP_SPEED, NORMAL_BUFF, WALK_MAX, avatarFall } from '../public/js/avatar-step.js?v=af87f39f';
import { QUOIN_TOUCH, QUOIN_TYPES, measuredStreetQuoins } from '../public/js/quoins.js?v=93f196b0';
import { QUOIN_SPOTS } from '../public/js/quoin-spots-data.js?v=7c343cbc';
import { PICTURE_QUOIN_COINS, PICTURE_QUOIN_SPOTS } from '../public/js/quoin-picture-spots-data.js?v=e7a976fa';
import { streetQuoinLayout } from '../tools/build-realtime-quoins.mjs';

const root = join(import.meta.dirname, '..');
const read = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const index = read('public/assets/streets/index.json');
const ecology = read('public/assets/content/street-ecology.json');
const pictures = read('tools/quoin-spots/pictures.json');
const KELBA = 'GA9M05J386A296V';
/** The top branch's tip: the last floor segment's right end (platformsScreen 492,331 to 566,304). */
const BRANCH_TIP = [566, 304];
/** Read off johnexploresur's picture (x / 0.64): the arc from the branch tip, then two more. */
const KELBA_ARC = [[657, 121, 'mood'], [794, 115, 'energy'], [908, 157, 'xp'], [956, 277, 'energy'], [1021, 365, 'mood']];
const KELBA_MORE = [[1508, 374, 'favor'], [174, 2164, 'time']];
const NATURAL = Object.keys(QUOIN_TYPES).filter((id) => id !== 'qurazy');

/** Feet rise per frame of a running jump (x mult), as tests/quoin-reach-sweep.test.js steps it. */
function jumpRise(mult = 1) {
  const body = { vx: 0, vy: JUMP_SPEED * mult, onGround: false };
  const rise = [0];
  for (let t = 1, y = 0; t < 600; t += 1) {
    avatarFall(body, NORMAL_BUFF, 1);
    y += body.vy;
    rise.push(-y);
  }
  return rise;
}

/** Whether a running jump off feet (x0, y0) can touch quoin q (the sweep's bound: no walls, no air control). */
function runningJumpTakes(q, [x0, y0], mult = 1) {
  const rise = jumpRise(mult);
  const halfW = (QUOIN_TOUCH.coinW + QUOIN_TOUCH.playerW) / 2;
  const need = y0 - QUOIN_TOUCH.playerH / 2 - q[1] - (QUOIN_TOUCH.coinH + QUOIN_TOUCH.playerH) / 2;
  let last = -1;
  for (let t = rise.length - 1; t >= 0; t -= 1) if (rise[t] >= need) { last = t; break; }
  return last >= 0 && WALK_MAX * last + halfW >= Math.abs(q[0] - x0);
}

let kelba;
before(async () => {
  setZoneStreetsShown(false);
  applyStreetIndex(index);
  setStreetEcologyCatalog(ecology);
  kelba = await loadStreetDataFromFs(KELBA, join(root, 'public/assets/streets'));
});

describe('#885: Kelba Vallu\'s quoins hang where players\' pictures show them', () => {
  it('the shared layout (the same as solo) has the arc over the top branch\'s tip, of the kinds the pictures show', () => {
    const layout = streetQuoinLayout(kelba);
    for (const [x, y, kind] of [...KELBA_ARC, ...KELBA_MORE]) {
      const hit = layout.find(([lx, ly]) => Math.abs(lx - x) <= 8 && Math.abs(ly - y) <= 8);
      assert.ok(hit, `a quoin at (${x}, ${y}): ${JSON.stringify(layout)}`);
      assert.equal(hit[2], kind, `(${x}, ${y})`);
    }
    // Its 2012 file names nine (7 Quoin, 2 Coin objrefs): the pictures show seven, the planner tops up the rest.
    assert.equal(ecology.streets[KELBA].archivedQuoins, 9);
    assert.equal(layout.length, 9);
  });

  it('the skill shot: a running jump off the branch tip takes the top of the arc; a big jump the rest of it', () => {
    const [mood, energy, xp, energy2] = KELBA_ARC;
    assert.ok(runningJumpTakes(mood, BRANCH_TIP));
    assert.ok(runningJumpTakes(energy, BRANCH_TIP));
    assert.ok(!runningJumpTakes(xp, BRANCH_TIP), 'the far side of the arc takes more than a plain jump');
    assert.ok(runningJumpTakes(xp, BRANCH_TIP, 1.8) && runningJumpTakes(energy2, BRANCH_TIP, 1.8), 'a triple jump arcs over it');
  });

  it('each Kelba Vallu spot says which picture it came from', () => {
    const entry = pictures.streets[KELBA];
    assert.equal(entry.status, 'applied');
    assert.equal(entry.spots.length, 7);
    for (const [, , , conf, src] of entry.spots) {
      assert.ok(conf > 0.6 && conf <= 1, `confidence ${conf}`);
      assert.match(entry.pictures[src].file, /^research\//);
    }
    assert.ok(entry.pictures.some((p) => /johnexploresur_59813358565/.test(p.file) && p.fit === 'full' && p.scale === 0.64));
  });
});

describe('#885: the picture-measured spots', () => {
  it('has the documented shape: real streets the Eleven snaps did not measure, inside each street, within its file count', () => {
    assert.match(pictures.source, /no pixels/i);
    const tsids = Object.keys(PICTURE_QUOIN_SPOTS);
    assert.ok(tsids.length >= 20, `${tsids.length} streets`);
    for (const tsid of tsids) {
      assert.ok(index.streets[tsid], tsid);
      assert.equal(QUOIN_SPOTS[tsid], undefined, `${tsid} is an Eleven street`);
      const data = read(`public/assets/streets/${tsid}.json`);
      const spots = PICTURE_QUOIN_SPOTS[tsid];
      assert.ok(spots.length >= 1 && spots.length <= PICTURE_QUOIN_COINS[tsid], `${tsid} ${spots.length} of ${PICTURE_QUOIN_COINS[tsid]}`);
      assert.equal(PICTURE_QUOIN_COINS[tsid], ecology.streets[tsid].archivedQuoins ?? ecology.streets[tsid].quoins, tsid);
      for (const [x, y, kind] of spots) {
        assert.ok(x > 0 && x < streetWidth(data) && y > 0 && y < streetHeight(data), `${tsid} (${x}, ${y})`);
        assert.ok(NATURAL.includes(kind) || kind === '', `${tsid} kind ${kind}`);
      }
      for (let i = 0; i < spots.length; i += 1) {
        for (let j = i + 1; j < spots.length; j += 1) {
          assert.ok(Math.hypot(spots[i][0] - spots[j][0], spots[i][1] - spots[j][1]) > 20, `${tsid} ${i} ${j}`);
        }
      }
      // Each applied spot names its picture, placed on the street, and a confidence.
      const entry = pictures.streets[tsid];
      assert.equal(entry.spots.length, spots.length, tsid);
      for (const [x, y, kind, conf, src] of entry.spots) {
        assert.ok(conf > 0 && conf <= 1, `${tsid} confidence ${conf}`);
        assert.ok(['full', 'partial', 'manual'].includes(entry.pictures[src]?.fit), `${tsid} picture ${src}`);
      }
    }
  });

  it('is what the game reads (js/quoin-picture-spots-data.js matches pictures.json)', () => {
    const applied = Object.fromEntries(Object.entries(pictures.streets).filter(([, v]) => v.spots.length)
      .map(([t, v]) => [t, v.spots.map(([x, y, k]) => [x, y, k])]));
    assert.deepEqual(JSON.parse(JSON.stringify(PICTURE_QUOIN_SPOTS)), applied);
    const py = spawnSync('python3.11', ['-I', join(root, 'tools/quoin-spots/measure.py'), '--check'], { cwd: root, encoding: 'utf8' });
    if (py.error) return; // no python3.11: the deepEqual above is the check
    assert.equal(py.status, 0, py.stdout + py.stderr);
  });

  it('measured streets read the picture spots after the Eleven snaps, at their own y', () => {
    const spots = measuredStreetQuoins(KELBA);
    assert.equal(spots.length, PICTURE_QUOIN_SPOTS[KELBA].length);
    for (const s of spots) assert.equal(s.exactY, true);
    assert.deepEqual(measuredStreetQuoins(`L${KELBA.slice(1)}`), spots);
  });
});

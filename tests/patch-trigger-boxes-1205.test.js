/**
 * #1205 (Austin 2026-12-11): the street planner kept clear of signposts, doors, ladders and the rest but
 * not of puzzle trigger boxes, so Piano Party's patch:0 stood on piano key 17 and patch:1 on keys 5 and
 * 6 (a Patch over a key: clicking it walks you onto the key). Glitch set each Patch by hand, off the
 * keys. Now every puzzle trigger box (assets/content/puzzle-triggers.json, through
 * puzzle-trigger-boxes-data.js) is on the keep-clear list (street-ecology.js streetReservedSpots), and
 * the shared layouts were rebuilt: Piano Party's two Patches moved (still two, as Glitch); no other plot.
 * Run: node --test tests/patch-trigger-boxes-1205.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PUZZLE_TRIGGER_BOXES } from '../public/js/puzzle-trigger-boxes-data.js?v=1fbb3734';
import { streetReservedSpots, triggerBoxCovers } from '../public/js/street-ecology.js?v=19eb81a8';
import { OUT, render, triggerBoxes } from '../tools/build-puzzle-trigger-boxes.mjs';
import { GAME_DIR, HAS_SERVER, serverPath } from '../tools/repos.mjs';

const TRIGGERS = JSON.parse(readFileSync(join(GAME_DIR, 'public/assets/content/puzzle-triggers.json'), 'utf8'));
const PIANO = 'GA96OS42D6F3M9P';
// A plot's foot within this of a box's edge stands on it (a Patch is drawn about 140 px wide).
const PAD = 30;
const on = (x, y, b) => Math.abs(x - b.x) <= b.w / 2 + PAD && Math.abs(y - (b.y - b.h / 2)) <= b.h / 2 + PAD;

describe('#1205 nothing planned on a puzzle trigger box', () => {
  it('the planner\'s copy of the boxes is current (node tools/build-puzzle-trigger-boxes.mjs)', () => {
    assert.equal(readFileSync(OUT, 'utf8'), render(triggerBoxes(TRIGGERS)));
    assert.equal(PUZZLE_TRIGGER_BOXES[PIANO].length, 65, 'Piano Party: 19 keys, 34 stars, 12 big stars');
  });

  it('every trigger box is a keep-clear spot of its street, its box as it is', () => {
    const street = { tsid: PIANO, signposts: [], doors: [], ladders: [] };
    const spots = streetReservedSpots(street).filter((s) => String(s.key).startsWith('trigger:'));
    assert.equal(spots.length, 65);
    const key17 = spots.find((s) => s.key === 'trigger:key17');
    const raw = TRIGGERS.streets[PIANO].triggers.find((t) => t.id === 'key17');
    assert.deepEqual(key17.block, { l: raw.x - raw.w / 2, r: raw.x + raw.w / 2, t: raw.y - raw.h, b: raw.y });
    assert.deepEqual(triggerBoxCovers({ tsid: 'GLI2V0UN7RD1T2J' }), [], 'a street with no puzzle keeps nothing more');
  });

  it('no shared Patch stands on a trigger box; Piano Party keeps its two Patches', { skip: HAS_SERVER ? false : 'needs the server beside the game' }, () => {
    const streets = JSON.parse(readFileSync(serverPath('data', 'patches.json'), 'utf8')).streets;
    const bad = [];
    for (const [tsid, st] of Object.entries(TRIGGERS.streets)) {
      for (const [key, , x, y] of streets[tsid]?.plots || []) {
        for (const b of st.triggers || []) if (on(x, y, b)) bad.push(`${tsid} ${key} on ${b.id}`);
      }
    }
    assert.deepEqual(bad, []);
    assert.deepEqual(streets[PIANO].plots.map((p) => [p[0], p[1]]), [['patch:0', 'patch'], ['patch:1', 'patch']]);
  });
});

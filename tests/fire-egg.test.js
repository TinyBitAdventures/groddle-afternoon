/**
 * The Fire Egg (Austin 2026-12-28, a player's Tower: "it's currently not animated or producing light"): a style of the
 * Testers' Lab that was on neither list a fire needs, the moving styles and the night's lights. Tiny Speck's SWF has one
 * frame, so its flicker is ours, made from its own still (tools/furniture-anim/fire-egg.py).
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { FURNITURE_ANIM } from '../public/js/furniture-anim-data.js?v=bdb23c9e';
import { FURNITURE_ANIM_MADE } from '../public/js/furniture-anim-made.js?v=f0681c48';
import { furnitureAnim, isFireAnim } from '../public/js/furniture-anim-core.js?v=940ad4a7';
import { pieceArt } from '../public/js/home-decor.js?v=e8f1b5df';
import { isSwitchable } from '../public/js/home-lights.js?v=54591cab';
import { lightFor } from '../public/js/home-night.js?v=3d70d161';

const EGG = ['furniture_roomdeco', '9324'];
const file = (p) => new URL(`../public/${p}`, import.meta.url).pathname;

function webpSize(path) {
  const b = readFileSync(path);
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return [1 + (bits & 0x3fff), 1 + ((bits >> 14) & 0x3fff)];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe('the Fire Egg burns', () => {
  it('moves, in lite graphics too, as a fire does', () => {
    assert.match(pieceArt(...EGG).path, /lab_deco_fire_egg/);
    assert.equal(furnitureAnim(...EGG), FURNITURE_ANIM_MADE[EGG.join('/')]);
    assert.equal(isFireAnim(EGG.join('/')), true);
    for (const key of Object.keys(FURNITURE_ANIM_MADE)) assert.equal(FURNITURE_ANIM[key], undefined, `${key}: Tiny Speck's own loop wins`);
  });

  it('its frames fit its still, at each density', () => {
    const row = furnitureAnim(...EGG);
    const art = pieceArt(...EGG);
    assert.deepEqual([...row.still], [art.w, art.h]);
    const [x, y, w, h] = row.band;
    assert.ok(x >= 0 && y >= 0 && x + w <= art.w && y + h <= art.h);
    for (const [i, p] of row.sheets.entries()) {
      assert.ok(existsSync(file(p)), p);
      assert.deepEqual(webpSize(file(p)), [row.cols * w * (i + 1), Math.ceil(row.cells / row.cols) * h * (i + 1)], p);
    }
  });

  it('gives a warm, flickering light at night, as far as the Firebog Fire Bowl\'s, and has the light\'s switch', () => {
    const egg = lightFor(...EGG);
    const bowl = lightFor('furniture_tabledeco', '358');
    assert.deepEqual([egg.kind, egg.flicker, egg.radius], ['fire', true, bowl.radius]);
    assert.equal(isSwitchable({ classTsid: EGG[0], upgradeId: EGG[1] }), true);
    assert.equal(lightFor('furniture_roomdeco', '171'), null, 'other room decorations give none');
  });
});

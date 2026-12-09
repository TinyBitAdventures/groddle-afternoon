/**
 * The Get Info window's tips (public/assets/content/item-info.json, tools/item-info/build.mjs, lane
 * sys-getinfo) name nearly every item class. tools/build-economy.mjs reads a class named anywhere in the
 * game as granted by something, so the file lifted the ledger's "credit" gate from items nothing gives
 * (Fuelmaker Engine, the misspelt butterfly clip pieces; the Winter Wingding Party Pack until the Toy
 * Vendor sold it at Glitchmas, 2026-12-09). It is a catalog.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { gameText } from '../tools/build-economy.mjs';

it('the Get Info tips are a catalog: naming a class there grants nothing', () => {
  const text = gameText();
  for (const c of ['fuelmaker_engine', 'artifact_butterlfy_hair_clip_piece1', 'artifact_butterlfy_hair_clip_piece2']) {
    assert.doesNotMatch(text, new RegExp(`[^a-z0-9_]${c}[^a-z0-9_]`), `${c} reads as granted`);
  }
});

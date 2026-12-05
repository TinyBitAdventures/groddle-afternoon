/**
 * #998 (flask): the Vine Radio's Musicblocks tab took only the blocks in the pack, so a block kept in
 * a cabinet left the radio and the saved medley shrank for visitors too. Austin 2026-12-04, "Heard
 * once unlocks": a musicblock you have played, or heard played for you (musicblocks.js heardAt, which
 * player-verbs-mp.js hearMusicblock also writes), stays on the radio for good, like regions (visited)
 * and theme tracks (heard). Glitch had no radio (ours-vine-radio); it kept the same record as
 * pc.musicblocks_heard (musicblock_d_blue_01.js play).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { RADIO_TEXT, normalizeRadioState } from '../public/js/vine-radio.js?v=2332f989';
import { MUSICBLOCK_CATALOG, createMusicblockState, playMusicblock } from '../public/js/musicblocks.js?v=8fa29ce7';
import { hearMusicblock } from '../public/js/player-verbs-mp.js?v=44bd6c24';
import { radioFeature } from '../public/js/features/vine-radio-feature.js?v=14a5903e';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const ORDER = Object.keys(MUSICBLOCK_CATALOG);
const [A, B, C] = ['musicblock_d_blue_01', 'musicblock_b_brown_02', 'musicblock_d_red_01'];

/** An owner on their home street; `sets` collects what the radio saves (homeRadioSet). */
function ownerEngine({ state, heardAt = {}, inv = {} }) {
  const sets = [];
  return {
    sets,
    started: true,
    player: {},
    streetTsid: 'RH_HOME_EXT',
    street: { tsid: 'RH_HOME_EXT' },
    inv,
    musicblockHeard: () => heardAt,
    homeContext: () => ({ inHome: true, room: 'street' }),
    query(name, arg) {
      if (name === 'homeRadio') return { state };
      if (name === 'homeRadioSet') { sets.push(arg); return arg; }
      return null;
    },
    setData() {},
    param: () => null,
    refreshStreetMusic() {},
    streetMusicNow: () => null,
    setStreetMusicNear() {},
    pushActivity() {},
    save() {},
  };
}

describe('#998 a musicblock heard once stays on the radio', () => {
  it('a block you played, now in a cabinet (not the pack), plays in your medley', () => {
    const mb = createMusicblockState();
    playMusicblock(mb, { metabolics: { energy: 100, mood: 50 }, stats: {} }, A, Date.now() - 864e5);
    const engine = ownerEngine({ state: { on: true, pick: 'blocks', blocks: [A] }, heardAt: mb.heardAt });
    const list = radioFeature.streetMusicOverride(engine.street, engine);
    assert.ok(list, 'the medley plays');
    assert.equal(list.tracks.length, 1);
    assert.equal(list.tracks[0], MUSICBLOCK_CATALOG[A].audio);
  });

  it('a block another player played for you counts too', () => {
    const heardAt = {};
    hearMusicblock(heardAt, B, { now: Date.now(), from: 'Pip' });
    const engine = ownerEngine({ state: { on: true, pick: 'blocks' }, heardAt });
    const list = radioFeature.streetMusicOverride(engine.street, engine);
    assert.deepEqual(list?.tracks, [MUSICBLOCK_CATALOG[B].audio]);
  });

  it('the medley is in catalog order: heard, carried and already saved together', () => {
    const engine = ownerEngine({ state: { on: true, pick: 'blocks', blocks: [C] }, heardAt: { [B]: 1 }, inv: { [A]: 1 } });
    const list = radioFeature.streetMusicOverride(engine.street, engine);
    const want = ORDER.filter((k) => [A, B, C].includes(k));
    assert.equal(list.key, `blocks:${want.join(',')}`);
  });

  it('the saved medley (what visitors hear) never loses a tune when blocks leave the pack', () => {
    const engine = ownerEngine({ state: { on: true, pick: 'blocks', blocks: [A, C] }, heardAt: { [A]: 1 } });
    radioFeature._sync(engine);
    for (const s of engine.sets) {
      assert.ok(s.blocks.includes(A) && s.blocks.includes(C), `saved medley kept both tunes: ${JSON.stringify(s.blocks)}`);
    }
  });

  it('a block heard after the medley was saved is added to it for visitors', () => {
    const engine = ownerEngine({ state: { on: true, pick: 'blocks', blocks: [A] }, heardAt: { [A]: 1, [B]: 2 } });
    radioFeature._sync(engine);
    const last = engine.sets.at(-1);
    assert.ok(last, 'the medley was saved');
    assert.deepEqual(normalizeRadioState(last).blocks, ORDER.filter((k) => k === A || k === B));
  });

  it('the sheet says how a tune is added, and the radio reads heardAt', () => {
    assert.ok(!/carry/i.test(RADIO_TEXT.noBlocks), RADIO_TEXT.noBlocks);
    assert.match(RADIO_TEXT.noBlocks, /play/i);
    const feature = read('public/js/features/vine-radio-feature.js');
    assert.match(feature, /musicblockHeard\?\.\(\)/);
    assert.ok(!/not in your pack/.test(feature));
  });
});

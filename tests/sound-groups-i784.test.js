/**
 * I784 (Austin 2026-12-25): buttons and fanfares have a slider of their own beside the world's sounds.
 * Run: node --test tests/sound-groups-i784.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SOUND_CATEGORIES } from '../public/js/sound-keys.js?v=c5e48df6';
import { SOUND_GROUP_LISTS, soundGroupOf } from '../public/js/sound-groups.js?v=f1cb3c55';
import { loadAudioLevels, saveAudioLevel } from '../public/js/audio-pref.js?v=c507bfb5';
import { createAudioBuses } from '../public/js/audio-buses.js?v=4c49953f';
import { createSoundBoard } from '../public/js/sound-board.js?v=d5baaa7f';

function fakeCtx() {
  const node = () => ({ gain: { value: 1, cancelScheduledValues() {}, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime() {} }, out: [], connect(n) { this.out.push(n); }, disconnect() {} });
  return { currentTime: 0, destination: node(), createGain: node, createBufferSource: () => ({ playbackRate: { value: 1 }, connect(g) { this.g = g; }, start() {}, stop() {} }), decodeAudioData: async () => ({ duration: 1 }) };
}

describe('two groups of effects', () => {
  it('a card and a click are the interface\'s; animals, tools and the ghost\'s heartbeat are the world\'s', () => {
    for (const k of ['CLICK_SUCCESS', 'SPINNING_WHEEL', 'LEVEL_UP', 'QUEST_COMPLETE', 'UI_PANEL_OPEN', 'BADGE_FANFARE', 'RAINBOW_GOODJOB']) assert.equal(soundGroupOf(k), 'interface', k);
    for (const k of ['HEARTBEAT', 'PET_PIGGY', 'PICK', 'HARVEST', 'DOOR_OPEN', 'TRIPLE_JUMP', 'QUOIN_GOT', 'RAINBOW_SUPERHARVEST', 'A_NEW_SOUND']) assert.equal(soundGroupOf(k), 'effects', k);
    for (const k of [...SOUND_GROUP_LISTS.uiButWorld, ...SOUND_GROUP_LISTS.fanfares]) assert.ok(k in SOUND_CATEGORIES, `${k} is a sound`);
  });
  it('each plays into its own bus, under Mute', async () => {
    const ctx = fakeCtx(), buses = createAudioBuses(ctx, { effects: 1, interface: 0.4 });
    const asked = [];
    const board = createSoundBoard({ getContext: () => ctx, getDestination: (g) => { asked.push(g); return g === 'interface' ? buses.ui : buses.sfx; }, fetchImpl: async () => ({ ok: true, arrayBuffer: async () => ({}) }), now: () => 0 });
    await board.preload(['SPINNING_WHEEL', 'HEARTBEAT']);
    asked.length = 0; assert.ok(board.play('SPINNING_WHEEL')); assert.equal(asked.at(-1), 'interface');
    asked.length = 0; assert.ok(board.play('HEARTBEAT')); assert.equal(asked.at(-1), 'effects');
    assert.equal(buses.ui.gain.value, 0.4);
    assert.equal(buses.sfx.gain.value, 1);
    assert.deepEqual(buses.ui.out, [buses.master]);
    buses.set({ muted: true });
    assert.equal(buses.master.gain.value, 0);
  });
  it('starts where the one Effects slider was, and stays there when the world\'s moves', () => {
    const m = new Map([['groddle.audio.effects', '40']]), st = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    assert.deepEqual(loadAudioLevels(st), { effects: 40, interface: 40, music: 100 });
    saveAudioLevel('effects', 90, st);
    assert.deepEqual(loadAudioLevels(st), { effects: 90, interface: 40, music: 100 });
    saveAudioLevel('interface', 10, st);
    saveAudioLevel('effects', 0, st);
    assert.deepEqual(loadAudioLevels(st), { effects: 0, interface: 10, music: 100 });
  });
});

/**
 * Report #847: the Conch's Play for online, as a musicblock's (items/conch.js
 * verbs.play_for 130-288): the pack row behind the Play's own gate, the
 * server's word (verbs.go verbBlockRe takes "conch"), the doer's -2 energy and
 * line, and the listener's +2 mood, iMG by their own last hearing (50, 100
 * after a month, 10 once a game day, nothing while stale) with the source's lines.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { CONCH, conchHeardFor, conchVerbsOpen } from '../public/js/conch.js?v=846ffad2';
import { doerCounters, doerSide } from '../public/js/player-verbs-mp.js?v=44bd6c24';
import { playerVerbsMpFeature } from '../public/js/features/player-verbs-mp-feature.js?v=aa855b9e';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const QUEST = 'last_pilgrimage_of_esquibeth';

function fakeClient() {
  const l = new Map();
  return {
    me: { id: 1, name: 'Ada' },
    state: 'online',
    players: [{ id: 2, name: 'Bo', x: 10, y: 0 }],
    sent: [],
    on(t, f) {
      if (!l.has(t)) l.set(t, new Set());
      l.get(t).add(f);
      return () => l.get(t).delete(f);
    },
    send(k, p) {
      this.sent.push([k, p]);
      return true;
    },
    msg(m) {
      for (const f of l.get(`msg:${m.t}`) || []) f(m);
    },
  };
}

const client = fakeClient();
const memory = {};
const log = { activity: [], cues: [], fx: [], achievements: [] };
const engine = {
  mode: 'multiplayer',
  started: true,
  streetTsid: 'GA5A',
  player: { x: 0, y: 0 },
  pc: { energy: 100, mood: 50, maxEnergy: 100, maxMood: 100, energyMax: 100, xp: 0, imagination: 0 },
  inv: { conch: 1, musicblock_d_green_01: 1 },
  questState: { completed: [], active: {} },
  query(h, ...args) {
    if (h === 'realtimeClient') return client;
    if (h === 'questMemory') {
      const [id, , opts] = args;
      return opts?.create ? (memory[id] ||= {}) : memory[id] || null;
    }
    return null;
  },
  targetVerbs: () => [],
  updateHud() {},
  save() {},
  refreshPack() {},
  pushActivity(t) { log.activity.push(t); },
  toast() {},
  playCue(url) { log.cues.push(url); },
  showMusicblockFx(cls, opts) { log.fx.push([cls, opts?.durationMs || 0]); return true; },
  achievement(c, n) { log.achievements.push([c, n]); },
};

const labels = (cls) => playerVerbsMpFeature.packVerbs(cls, engine)?.map((r) => r.label) ?? null;

describe('#847 the Conch plays for another player online', () => {
  it('a musicblock offers Play for online (control)', () => {
    playerVerbsMpFeature.init(engine);
    playerVerbsMpFeature.restore?.(null, engine);
    playerVerbsMpFeature.onTick(16, 1000, engine);
    assert.deepEqual(labels('musicblock_d_green_01'), ['Play for']);
  });

  it('the Conch offers Play for online, as in Glitch (conch.js 130-139)', () => {
    const row = playerVerbsMpFeature.packVerbs('conch', engine)?.[0];
    assert.deepEqual(labels('conch'), ['Play for']);
    assert.equal(row.tooltip, 'Let someone else listen');
    assert.equal(row.enabled, true);
  });

  it('keeps the Play\'s gate (conch.js 141-147): hidden after the quest until the Conch is blown', () => {
    assert.equal(conchVerbsOpen({ done: false, blown: false }), true);
    assert.equal(conchVerbsOpen({ done: true, blown: false }), false);
    assert.equal(conchVerbsOpen({ done: true, blown: true }), true);
    engine.questState.completed = [QUEST];
    assert.equal(labels('conch'), null);
    memory[QUEST] = { conchBlown: Date.now() - 1000 };
    assert.deepEqual(labels('conch'), ['Play for']);
    client.players = [];
    assert.equal(playerVerbsMpFeature.packVerbs('conch', engine)[0].enabled, false, 'nobody here');
    client.players = [{ id: 2, name: 'Bo', x: 10, y: 0 }];
  });

  it('sends play_for with the block "conch" for the player picked', () => {
    client.sent.length = 0;
    // runPackVerb opens the musicblock's whom picker (needs a page); its click is act().
    assert.equal(globalThis.groddlePlayerVerbs.act('play_for', { id: 2, name: 'Bo' }, { block: 'conch' }), true);
    const [kind, p] = client.sent.at(-1);
    assert.equal(kind, 'verb_do');
    assert.deepEqual([p.verb, p.to, p.block], ['play_for', 2, 'conch']);
  });

  it('charges the player 2 energy and counts no musicblock badge (conch.js 254-258, 280)', () => {
    assert.deepEqual(doerSide('play_for', { name: 'Bo', block: 'conch' }), { energy: 2, mood: 0, text: 'You played for Bo with a Conch. Energy -2' });
    assert.deepEqual(doerCounters('play_for', { to: 2, block: 'conch' }), { achievements: [], quests: [] });
    engine.pc.energy = 100;
    log.achievements.length = 0;
    client.msg({ t: 'verb_done', verb: 'play_for', ref: 'pv1-99', status: 'ok', id: 'v-1', to: { id: 2, name: 'Bo' }, block: 'conch' });
    assert.equal(engine.pc.energy, 98);
    assert.equal(log.activity.at(-1), 'You played for Bo with a Conch. Energy -2');
    assert.deepEqual(log.achievements, []);
  });

  it('hears it: +2 mood, 50 iMG the first time with the source lines, its sound and overlay', () => {
    delete memory[QUEST];
    engine.pc.mood = 70; // x1 mood bonus (inc_stats.js 237-257)
    const xp0 = engine.pc.xp;
    client.msg({ t: 'verb_got', verb: 'play_for', id: 'v-2', from: { id: 2, name: 'Bo' }, block: 'conch' });
    assert.equal(engine.pc.mood, 72);
    assert.equal(engine.pc.xp - xp0, 50);
    assert.equal(log.activity.at(-1), 'You heard a Conch. This makes you think of Esquibeth! Neato! It was generous of Bo to share it! +2 mood, +50 iMG');
    assert.ok(log.cues.at(-1).endsWith('assets/audio/sfx/CONCH.mp3'));
    assert.deepEqual(log.fx.at(-1), ['conch', CONCH.musicMs]);
    assert.ok(memory[QUEST].conchHeard > 0, 'the hearing is kept in the row the Play uses');
    assert.ok(!log.achievements.some(([c]) => c.startsWith('musicblocks_heard')));
    // Again at once: stale, no iMG, still the mood.
    client.msg({ t: 'verb_got', verb: 'play_for', id: 'v-3', from: { id: 2, name: 'Bo' }, block: 'conch' });
    assert.equal(engine.pc.xp - xp0, 50);
    assert.equal(log.activity.at(-1), 'You heard a Conch. Good stuff, but play it too much and it gets stale, you know? Still, it was generous of Bo to share it! +2 mood');
  });

  it('pays 100 after a month and 10 once a game day (conch.js 220-246)', () => {
    const now = Date.UTC(2026, 10, 30);
    assert.deepEqual(conchHeardFor(0, now, 'Bo'), { xp: 50, lines: ['This makes you think of Esquibeth! Neato!', 'It was generous of Bo to share it!'] });
    assert.deepEqual(conchHeardFor(now - 31 * 86_400_000, now, 'Bo'), { xp: 100, lines: ['Mmmnn. This tune brings back memories.', 'It was generous of Bo to play it for you!'] });
    assert.deepEqual(conchHeardFor(now - 5 * 3_600_000, now, 'Bo'), { xp: 10, lines: ["Ah, haven't heard that yet today!", 'It was generous of Bo to play it for you!'] });
    assert.deepEqual(conchHeardFor(now - 60_000, now, 'Bo').xp, 0);
    memory[QUEST].conchHeard = Date.now() - 5 * 3_600_000;
    engine.pc.mood = 70;
    const xp0 = engine.pc.xp;
    client.msg({ t: 'verb_got', verb: 'play_for', id: 'v-4', from: { id: 2, name: 'Bo' }, block: 'conch' });
    assert.equal(engine.pc.xp - xp0, 10);
  });

  it('the server takes a conch Play for (verbs.go verbBlockRe)', { skip: skipWithoutServer }, () => {
    const src = readFileSync(serverPath('verbs.go'), 'utf8');
    const re = new RegExp(src.match(/verbBlockRe = regexp\.MustCompile\(`([^`]+)`\)/)[1]);
    assert.ok(re.test('conch'), 'verb_do play_for block "conch" is refused as verbTextBad');
    assert.ok(re.test('musicblock_d_green_01'));
    assert.ok(!re.test('conch_decoy'));
  });
});

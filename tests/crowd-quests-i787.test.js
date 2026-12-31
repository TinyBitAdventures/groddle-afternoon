/**
 * I787 (Austin 2026-12-29, the smaller version): the few quests that need other players say how many
 * others online have the same quest, with a button that asks in Global Chat. No quest's numbers change.
 * The server counts, writes the line and holds an account to one an hour (crowd_quests_test.go there).
 *
 * Run: node --test tests/crowd-quests-i787.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BLOCKS_THAT_ROCK_HINT, CROWD_QUESTS, CROWD_TEXT, crowdCountText, crowdPanel, crowdQuestsIn, crowdWaitText, readCrowdAnswer } from '../public/js/crowd-quests.js?v=915e26a6';
import { crowdQuestsFeature, resetCrowdQuests } from '../public/js/features/crowd-quests-feature.js?v=95c6f489';
import { multiplayerQuest } from '../public/js/quests-mp.js?v=8b71bb8c';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const SERVER = process.env.GRODDLE_SERVER_DIR || join(ROOT, '..', 'groddle-afternoon-server');
const OM = 'meditative_arts_with_friends';
const ROCK = 'play_musicblocks';

describe('I787 the words', () => {
  it('counts others plainly, and says what is still true at none', () => {
    assert.equal(crowdCountText(0), 'Nobody else online has this quest right now, but anyone can help.');
    assert.equal(crowdCountText(1), '1 other player online has this quest');
    assert.equal(crowdCountText(6), '6 other players online have this quest');
    assert.equal(crowdCountText(undefined), crowdCountText(0));
  });

  it('never says 0 minutes', () => {
    assert.match(crowdWaitText(1), /again in 1 minute\.$/);
    assert.match(crowdWaitText(3_600_000), /again in 60 minutes\.$/);
  });

  it('plain words: no dashes, and never the old game\'s name', () => {
    for (const s of [...Object.values(CROWD_TEXT), BLOCKS_THAT_ROCK_HINT, crowdCountText(0), crowdWaitText(5)]) assert.doesNotMatch(s, /[—–]|Glitch/);
  });

  it('Tiny Speck\'s Blocks That Rock keeps its words and its 25', () => {
    const q = JSON.parse(read('public/assets/content/quests.json'))[ROCK];
    assert.equal(q.desc, "Get out there and amp up other players' moods: 25 musicblocks, 25 players, 1 game day.");
    assert.equal(q.requirements.length, 25);
    assert.match(BLOCKS_THAT_ROCK_HINT, /don't have to be there together/);
  });
});

describe('I787 the quests', () => {
  it('each is a real quest the game offers only between players', () => {
    const quests = JSON.parse(read('public/assets/content/quests.json'));
    for (const id of CROWD_QUESTS) {
      assert.ok(quests[id], id);
      assert.ok(multiplayerQuest(id), `${id} is offered online`);
    }
  });

  it('the server has words for the same ones, and names each quest as the game does', { skip: !existsSync(join(SERVER, 'crowd_quests.go')) && 'no server repo beside this one' }, () => {
    const quests = JSON.parse(read('public/assets/content/quests.json'));
    const go = readFileSync(join(SERVER, 'crowd_quests.go'), 'utf8');
    const lines = Object.fromEntries([...go.matchAll(/^\t"([a-z_]+)":\s+"(.*)",$/gm)].map((m) => [m[1], m[2]]));
    assert.deepEqual(Object.keys(lines).sort(), [...CROWD_QUESTS].sort());
    for (const [id, line] of Object.entries(lines)) assert.ok(line.includes(quests[id].title.trim()), `${id}: ${line}`);
  });

  it('counts the ones in the log: not a try that ended, not one on hold', () => {
    const qs = { active: { [ROCK]: {}, [OM]: {}, watering_time: {}, mining_mine_rocks: {} }, offers: { failed: { [ROCK]: 1 } } };
    assert.deepEqual(crowdQuestsIn(qs, (id) => id === 'watering_time'), [OM]);
    assert.deepEqual(crowdQuestsIn(null), []);
  });
});

describe('I787 the panel', () => {
  const at = 1_000_000;
  const answer = (more = {}) => readCrowdAnswer({ quests: { [OM]: { n: 6, line: 'Would anyone like to meditate together?' }, evil: { n: 9 } }, why: '', wait: 0, ...more }, at);

  it('only for a quest the server counted', () => {
    assert.equal(crowdPanel(answer(), ROCK, at), null);
    assert.equal(crowdPanel(null, OM, at), null);
    assert.equal(readCrowdAnswer({}), null);
    assert.deepEqual(Object.keys(answer().quests), [OM]);
  });

  it('shows the line before it is said', () => {
    assert.deepEqual(crowdPanel(answer(), OM, at), { count: '6 other players online have this quest', note: '', line: 'Would anyone like to meditate together?', button: { id: 'ask', label: 'Ask in Global Chat', off: false } });
  });

  it('says why it can\'t ask', () => {
    assert.deepEqual(crowdPanel(answer({ why: 'wait', wait: 120_000 }), OM, at).button.off, true);
    assert.match(crowdPanel(answer({ why: 'wait', wait: 120_000 }), OM, at + 60_000).note, /in 1 minute\./);
    assert.equal(crowdPanel(answer({ why: 'wait', wait: 120_000 }), OM, at + 120_000).button.off, false, 'the hour is up');
    assert.equal(crowdPanel(answer({ why: 'place' }), OM, at).note, CROWD_TEXT.place);
    assert.equal(crowdPanel(answer({ why: 'suspended' }), OM, at).button.off, true);
    assert.deepEqual(crowdPanel(answer({ why: 'global' }), OM, at).button, { id: 'open', label: 'Open Global Chat', off: false });
  });
});

describe('I787 talking to the server', () => {
  let sent;
  let on;
  let client;
  let engine;
  beforeEach(() => {
    resetCrowdQuests();
    sent = [];
    on = {};
    client = { state: 'online', me: { id: 1, crowd: true }, send: (t, d) => { sent.push([t, d]); return true; }, on: (k, fn) => { (on[k] ||= []).push(fn); } };
    engine = { mode: 'multiplayer', started: true, questState: { active: { [OM]: {} } }, query: (n) => (n === 'realtimeClient' ? client : null), setData() {} };
    globalThis.document = undefined;
  });
  /** Ticks half a second later each time (the feature looks that often). */
  let clock = Date.now();
  const tick = (t) => {
    const real = Date.now;
    clock += 600;
    Date.now = () => clock;
    try { crowdQuestsFeature.onTick(16, clock, engine); } finally { Date.now = real; }
    return t;
  };

  it('says which crowd quests are in the log once, and again when that changes or the socket is new', () => {
    tick(); tick();
    assert.deepEqual(sent, [['crowd_watch', { quests: [OM] }]]);
    engine.questState.active = {};
    tick(); tick();
    assert.deepEqual(sent.slice(1), [['crowd_watch', { quests: [] }]]);
    engine.questState.active = { [ROCK]: {} };
    tick();
    for (const fn of on.hello) fn();
    tick();
    assert.deepEqual(sent.slice(2), [['crowd_watch', { quests: [ROCK] }], ['crowd_watch', { quests: [ROCK] }]]);
  });

  it('a log with none says nothing at all', () => {
    engine.questState.active = { mining_mine_rocks: {} };
    tick(); tick();
    assert.deepEqual(sent, []);
  });

  it('an older server (no "crowd" in its hello) is sent nothing and no panel is drawn', () => {
    client.me = { id: 1, crowd: false };
    tick(); tick();
    assert.deepEqual(sent, []);
    assert.equal(crowdQuestsFeature.questLogPanel(OM, engine), null);
  });

  it('solo: nothing is sent and no panel is drawn', () => {
    engine.mode = 'solo';
    tick();
    assert.deepEqual(sent, []);
    assert.equal(crowdQuestsFeature.questLogPanel(OM, engine), null);
  });

  it('an open window asks for the count at once, then every 15 seconds', () => {
    globalThis.document = { getElementById: () => ({ hidden: false }) };
    try {
      tick();
      assert.deepEqual(sent, [['crowd_watch', { quests: [OM], look: true }]]);
      for (let i = 0; i < 20; i += 1) tick();
      assert.equal(sent.length, 1);
      for (let i = 0; i < 6; i += 1) tick();
      assert.equal(sent.length, 2);
    } finally {
      globalThis.document = undefined;
    }
  });

  it('the hello carries it, and the card asks for the panel', () => {
    assert.match(read('public/js/realtime-client.js'), /crowd: msg\.crowd === true/);
    assert.match(read('public/game.js'), /p\.active \? features\.query\('questLogPanel', p\.def\.classTsid, engine\) : null/);
  });
});

describe('I1363 asking first', () => {
  /** Just enough of a page for the panel: elements with children, text and a click. */
  const page = () => ({
    createElement: () => ({ dataset: {}, kids: [], on: null, title: '', appendChild(k) { this.kids.push(k); }, setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k] ?? null; }, addEventListener(_, fn) { this.on = fn; } }),
    getElementById: () => null,
    querySelector: () => null,
  });
  const all = (el) => [el, ...(el.kids || []).flatMap(all)];
  it('one press sends nothing, nor does a double press; Send it a moment later does, once', () => {
    resetCrowdQuests();
    const sent = [];
    const on = {};
    const client = { state: 'online', me: { id: 1, crowd: true }, send: (t, d) => sent.push([t, d]), on: (k, fn) => { on[k] = fn; } };
    const engine = { mode: 'multiplayer', started: true, questState: { active: { [OM]: {} } }, query: (n) => (n === 'realtimeClient' ? client : null), setData() {} };
    const real = Date.now;
    let clock = real();
    Date.now = () => clock;
    try {
      const doc = page();
      crowdQuestsFeature.questLogPanel(OM, engine);
      on['msg:crowd_quests']({ quests: { [OM]: { n: 2, line: 'Come along.' } }, why: '', wait: 0 });
      const session = globalThis.groddleCrowdQuests;
      const press = (label) => all(session.panel(OM, doc)).find((e) => e.textContent === label)?.on();
      press('Ask in Global Chat');
      press('Send it');
      assert.deepEqual(sent, []);
      press('Not now');
      assert.equal(all(session.panel(OM, doc)).some((e) => e.textContent === 'Send it'), false);
      press('Ask in Global Chat');
      clock += 700;
      press('Send it');
      assert.deepEqual(sent, [['crowd_call', { quest: OM }]]);
    } finally { Date.now = real; resetCrowdQuests(); }
  });
});

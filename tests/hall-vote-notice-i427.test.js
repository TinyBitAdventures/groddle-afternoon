/**
 * I427 (Austin 2026-12-11, report #1181; ours: Glitch had no group Giant or vote, GSJS groups/group.js):
 * "when there is a group vote going on, either have a pop up when the player logs in, or a dedicated
 * place to vote inside the group hall."
 *
 * - The rules (js/group-hall-shrine.js): the notice is due for a member who hasn't voted, once a
 *   session, not after Not now for that vote (saved), not after voting, and again for a new vote.
 * - The feature (js/features/group-hall-shrine-feature.js): the notice on reaching the hall street and on
 *   log-in (each hall group's shrine once a session), its Vote opening the vote window, a vote taking it
 *   away; the shrine plinth (the empty dais) at the shrine's spot before there is a Giant, with the vote.
 * - The group chat line when a vote opens is the server's (group_hall_shrine.go hallVoteOpenService).
 *
 * Run: node --test tests/hall-vote-notice-i427.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

import { page } from './social-fake-dom.js';
import { fakePixi } from './fake-scene.js';
import {
  HALL_SHRINE_SPOTS, HALL_SHRINE_TEXT, HALL_VOTE_NOTICE_KEEP, cleanVoteNoticeOff, plinthVerbs, shrineView, voteNoticeDue, voteNoticeKey, voteNoticeOff,
} from '../public/js/group-hall-shrine.js?v=0a4f839c';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=bf0ae0dc';
import { setHallDemo } from '../public/js/hall-demo.js?v=90f2bb8d';
import { resetHallShrineDemo } from '../public/js/hall-shrine-demo.js?v=73503f06';
import { groupHallShrineFeature as feature } from '../public/js/features/group-hall-shrine-feature.js?v=c8df8951';
import { storageWindowKind, closeStorageWindow } from '../public/js/ui/storage-windows.js?v=1b35167e';
import { SERVER_DIR } from '../tools/repos.mjs';

setHallFeatures(true);

// The vote window is a storage window: a small page for it.
const t = page();
t.doc.removeEventListener = () => {};
const make = t.doc.createElement;
t.doc.createElement = (tag) => Object.assign(make(tag), tag === 'canvas' ? { getContext: () => ({}) } : {});
globalThis.document = t.doc;
// The plinth's picture (js/textures.js) on the vendored Pixi, in a vm; pictures never arrive here.
{
  const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
  g.window = g;
  g.self = g;
  g.globalThis = g;
  vm.createContext(g);
  vm.runInContext(readFileSync(join(import.meta.dirname, '..', 'public/vendor/pixi/pixi-8.23.0.min.js'), 'utf8'), g);
  globalThis.PIXI = g.PIXI;
  globalThis.Image = class { constructor() { this.naturalWidth = 40; this.naturalHeight = 40; } };
}

const HALL = 'GA51318ODPB2UF7'; // hall job 692's street
const ELSEWHERE = 'GA5101HF7F429V5';
const DAY = 24 * 3600 * 1000;
const NOW = Date.now();
const VOTE = (extra = {}) => ({ giant: '', favor: 0, vote: { opened: NOW - DAY, ends: NOW + 2 * DAY, by: 'A lead', tally: { cosma: 1 }, votes: 1, mine: '', ...extra }, nextVote: NOW + 6 * DAY });

function engineFor({ mode = 'multiplayer', tsid = HALL, role = 'member', groups = null } = {}) {
  const sent = [];
  const log = [];
  const data = {};
  const handlers = {};
  const prompts = [];
  const removed = [];
  const registered = [];
  const client = { state: 'online', send: (k, body) => sent.push({ t: k, ...body }), on: (k, fn) => { handlers[k] = fn; } };
  const list = groups || [{ id: 12, name: 'Zz Club', role, hall: { job: '692' } }];
  return {
    mode,
    streetTsid: tsid,
    pc: { mood: 50, energy: 50, energyMax: 200 },
    player: { x: 4300, y: 950 },
    PIXI: fakePixi,
    entityLayer: new (fakePixi.Container)(),
    platforms: [],
    sent, log, data, handlers, prompts, removed, registered,
    toast: (x) => log.push(x),
    pushActivity: () => {},
    floatText: () => {},
    updateHud: () => {},
    save: () => log.push('saved'),
    setData: (k, v) => { data[k] = v; },
    param: () => null,
    busy: () => true,
    prompt: (p) => { prompts.push(p); return `p${prompts.length}`; },
    removePrompt: (uid) => removed.push(uid),
    register: (target) => { registered.push(target); return target; },
    unregister: (target) => { const i = registered.indexOf(target); if (i >= 0) registered.splice(i, 1); },
    query: (hook) => (hook === 'realtimeClient' ? client : hook === 'groupHallOwner' ? { owned: true, group: { id: 12, name: 'Zz Club' } } : hook === 'myGroupList' ? list : null),
  };
}

afterEach(() => {
  feature._reset();
  setHallDemo(null);
  resetHallShrineDemo();
  closeStorageWindow();
  delete globalThis.location;
});

describe('I427 the notice\'s rules (js/group-hall-shrine.js)', () => {
  const view = shrineView(VOTE());
  const key = voteNoticeKey('692', view);

  it('keys a vote by its hall and when it opened', () => {
    assert.equal(key, `692:${NOW - DAY}`);
    assert.equal(voteNoticeKey('692', shrineView({ giant: 'cosma' })), '', 'no vote, no key');
  });

  it('is due for a member who hasn\'t voted, once a session', () => {
    assert.equal(voteNoticeDue({ job: '692', view, member: true }), true);
    assert.equal(voteNoticeDue({ job: '692', view, member: false }), false, 'not for a visitor');
    assert.equal(voteNoticeDue({ job: '692', view, member: true, shown: new Set([key]) }), false, 'shown once a session');
  });

  it('not after voting, nor after Not now, nor once the vote is over', () => {
    assert.equal(voteNoticeDue({ job: '692', view: shrineView(VOTE({ mine: 'alph' })), member: true }), false, 'voted');
    assert.equal(voteNoticeDue({ job: '692', view, member: true, off: [key] }), false, 'Not now');
    assert.equal(voteNoticeDue({ job: '692', view, member: true, now: NOW + 3 * DAY }), false, 'over');
    assert.equal(voteNoticeDue({ job: '692', view: shrineView({ giant: 'cosma' }), member: true }), false, 'no vote');
  });

  it('a new vote shows it again', () => {
    const next = shrineView(VOTE({ opened: NOW + 7 * DAY, ends: NOW + 10 * DAY }));
    assert.equal(voteNoticeDue({ job: '692', view: next, member: true, shown: new Set([key]), off: [key], now: NOW + 8 * DAY }), true);
  });

  it('keeps the newest dismissed votes, cleaned', () => {
    let off = [];
    for (let i = 0; i < HALL_VOTE_NOTICE_KEEP + 5; i += 1) off = voteNoticeOff(off, `692:${i}`);
    assert.equal(off.length, HALL_VOTE_NOTICE_KEEP);
    assert.equal(off.at(-1), `692:${HALL_VOTE_NOTICE_KEEP + 4}`);
    assert.deepEqual(voteNoticeOff(['692:1', '692:2'], '692:1'), ['692:2', '692:1'], 'once each, the newest last');
    assert.deepEqual(cleanVoteNoticeOff(['692:1', 7, 'x', null, '692:2:3']), ['692:1']);
  });

  it('plain words, no em-dashes', () => {
    const T = HALL_SHRINE_TEXT;
    for (const s of [T.notice('Zz Club'), T.notice(''), T.noticeVote, T.noticeLater, T.plinth, T.plinthSub, T.plinthVote]) assert.doesNotMatch(s, /—/);
    assert.equal(T.notice(''), 'Your group is choosing its Giant.');
    assert.equal(T.noticeVote, 'Vote');
  });
});

describe('I427 the plinth\'s verbs', () => {
  it('the vote while one is open; a lead\'s open a vote otherwise; look always', () => {
    assert.deepEqual(plinthVerbs(shrineView(VOTE())).map((v) => v.id), ['hall_shrine_vote', 'hall_shrine_look']);
    assert.equal(plinthVerbs(shrineView(VOTE()))[0].label, 'vote for our Giant');
    assert.deepEqual(plinthVerbs(shrineView({ giant: '' }), { lead: true }).map((v) => v.id), ['hall_shrine_open', 'hall_shrine_look']);
    assert.deepEqual(plinthVerbs(shrineView({ giant: '', nextVote: NOW + DAY }), { lead: true, now: NOW }).map((v) => v.id), ['hall_shrine_look'], 'not before the week is up');
    assert.deepEqual(plinthVerbs(shrineView({ giant: '' })).map((v) => v.id), ['hall_shrine_look'], 'a member, no vote');
  });
});

describe('I427 the notice in the game (js/features/group-hall-shrine-feature.js)', () => {
  it('on the hall street: shown once, Vote opens the vote window', async () => {
    const engine = engineFor();
    feature.onStreetEnter({ tsid: HALL }, engine);
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE() });
    assert.equal(engine.prompts.length, 1);
    const p = engine.prompts[0];
    assert.equal(p.text, 'Your group Zz Club is choosing its Giant.');
    assert.deepEqual(p.choices.map((c) => c.label), ['Not now', 'Vote']);
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE() });
    assert.equal(engine.prompts.length, 1, 'once a session');
    p.onChoice('vote');
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(storageWindowKind(), 'pick', 'the vote window is open');
    assert.equal(engine.data.hallShrineLast, 'vote:open');
  });

  it('Not now keeps it away for that vote (saved); a new vote shows it again', () => {
    const engine = engineFor();
    feature.onStreetEnter({ tsid: HALL }, engine);
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE() });
    engine.prompts[0].onChoice('later');
    const saved = feature.save();
    assert.deepEqual(saved.voteNoticeOff, [`692:${NOW - DAY}`]);
    assert.ok(engine.log.includes('saved'));
    // The next session: restored, the same vote stays quiet.
    feature._reset();
    feature.restore(saved);
    const next = engineFor();
    feature.onStreetEnter({ tsid: HALL }, next);
    next.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE() });
    assert.equal(next.prompts.length, 0, 'not again for that vote');
    next.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE({ opened: NOW + 1000 }) });
    assert.equal(next.prompts.length, 1, 'a new vote shows it');
  });

  it('voting takes the notice away, and none comes after', () => {
    const engine = engineFor();
    feature.onStreetEnter({ tsid: HALL }, engine);
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE() });
    assert.equal(engine.prompts.length, 1);
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE({ mine: 'cosma' }) });
    assert.deepEqual(engine.removed, ['p1']);
    feature._reset();
    const later = engineFor();
    feature.onStreetEnter({ tsid: HALL }, later);
    later.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE({ mine: 'cosma' }) });
    assert.equal(later.prompts.length, 0);
  });

  it('not for a visitor, nor for the one who opened the vote', () => {
    const visitor = engineFor({ groups: [] });
    feature.onStreetEnter({ tsid: HALL }, visitor);
    visitor.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE() });
    assert.equal(visitor.prompts.length, 0);
    assert.match(read('public/js/features/group-hall-shrine-feature.js'), /const key = voteNoticeKey\(job, shrineView\(a\?\.shrine\)\);\n\s*if \(key\) noticeShown\.add\(key\);\n\s*keep\(engine, job, a\?\.shrine\);/);
  });

  it('on log-in, anywhere: each hall group asked once a session (the solo demo)', async () => {
    globalThis.location = { search: '?halldemo=built&hallshrine=vote' };
    setHallDemo('?halldemo=built&hallshrine=vote');
    resetHallShrineDemo();
    const engine = engineFor({ mode: 'solo', tsid: ELSEWHERE });
    feature.onTick(16, 0, engine);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(engine.prompts.length, 1, 'the notice on log-in');
    assert.equal(engine.data.hallShrineNotice, voteNoticeKey('692', feature._state().views['692']));
    feature.onTick(16, 0, engine);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(engine.prompts.length, 1, 'asked once');
  });
});

describe('I427 the shrine plinth', () => {
  it('stands at the shrine\'s spot for members before there is a Giant, with the vote', async () => {
    const engine = engineFor();
    const bounds = { l: -3000, t: -1000 };
    feature.onStreetEnter({ tsid: HALL, bounds }, engine);
    feature.onTick(16, 0, engine);
    assert.equal(engine.registered.length, 0, 'nothing before the view comes');
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE() });
    engine.prompts.length = 0;
    feature.onTick(16, 0, engine);
    assert.equal(engine.registered.length, 1);
    const target = engine.registered[0];
    assert.equal(target.label, 'Shrine plinth');
    assert.equal(feature._state().plinth.x, HALL_SHRINE_SPOTS['692'].x - bounds.l);
    assert.match(engine.data.hallShrinePlinth, /^on:4300:/);
    const verbs = feature.verbsFor(target, engine);
    assert.equal(verbs[0].id, 'hall_shrine_vote');
    assert.equal(verbs[0].label, 'vote for our Giant');
    assert.equal(feature.runVerb(target, verbs[0].id, engine), true);
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(storageWindowKind(), 'pick', 'the plinth opens the vote window');
  });

  it('goes once the group has a Giant (the shrine stands there), and is not for visitors', () => {
    const engine = engineFor();
    feature.onStreetEnter({ tsid: HALL, bounds: { l: -3000, t: -1000 } }, engine);
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE() });
    feature.onTick(16, 0, engine);
    assert.equal(engine.registered.length, 1);
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: { giant: 'cosma', favor: 10 } });
    feature.onTick(16, 0, engine);
    assert.equal(engine.registered.length, 0);
    assert.equal(engine.data.hallShrinePlinth, '');
    const visitor = engineFor({ groups: [] });
    feature._reset();
    feature.onStreetEnter({ tsid: HALL, bounds: { l: -3000, t: -1000 } }, visitor);
    visitor.handlers['msg:hall_shrine']({ job: '692', shrine: { giant: '', public: true } });
    feature.onTick(16, 0, visitor);
    assert.equal(visitor.registered.length, 0);
  });

  it('cleared when the street goes', () => {
    const engine = engineFor();
    feature.onStreetEnter({ tsid: HALL, bounds: { l: -3000, t: -1000 } }, engine);
    engine.handlers['msg:hall_shrine']({ job: '692', shrine: VOTE() });
    feature.onTick(16, 0, engine);
    feature.onStreetClear(engine);
    assert.equal(engine.registered.length, 0);
    assert.equal(feature._state().plinth, null);
  });
});

describe('I427 the group chat line when a vote opens (the server)', () => {
  const file = SERVER_DIR && join(SERVER_DIR, 'group_hall_shrine.go');
  it('the server posts it on the group\'s channel', { skip: !(file && existsSync(file)) && 'no server checkout' }, () => {
    const go = readFileSync(file, 'utf8');
    assert.match(go, /m\.note\(r\.Group, by\+" opened a vote for the group's Giant\. Every member has one vote, at the hall's shrine or in Groups/);
    assert.match(read('public/js/features/group-hall-shrine-feature.js'), /c\.on\('msg:channel_note', \(msg\) => heardGroupNote\(engine, String\(msg\?\.channel \|\| ''\)\)\);/);
  });
});

function read(rel) {
  return readFileSync(join(import.meta.dirname, '..', rel), 'utf8');
}

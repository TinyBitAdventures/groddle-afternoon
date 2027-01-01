/**
 * I1226 (ours): a Group Hall's sign outside says who the group is and how to join, with Report. The game's words and
 * rows (js/hall-sign-about.js, features/hall-sign-about-feature.js) and the site's side (GroupReports: what a sign says
 * by the kind of group, the report's ticket), on a throwaway database.
 *
 * Run: node --test tests/hall-sign-about-i1226.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

import { LOT_CLASS } from '../public/js/group-hall-lot.js?v=69600f67';
import { SIGN_CUT, SIGN_TEXT, SIGN_VERBS as V, normalizeAbout, signCut, signNote, signVerbs } from '../public/js/hall-sign-about.js?v=008fabc4';
import { hallSignAboutFeature as feature } from '../public/js/features/hall-sign-about-feature.js?v=f613c1bd';
import { runGuests, skip } from './fixtures/hall-guests/run.mjs';

const outside = { member: false, admin: false, invited: false, asking: false, full: 0 };
const ids = (about, place) => signVerbs(about, place).map((v) => `${v.id}${v.enabled ? '' : ' off'}`);
const about = (mode, text = 'We grow gardens.') => normalizeAbout({ text, mode, members: 12 });

describe('I1226: what the sign says', () => {
  it('a private group, an older site and an odd answer say nothing', () => {
    for (const a of [null, undefined, {}, { mode: 'private', text: 'Secret', members: 3 }]) {
      assert.equal(normalizeAbout(a), null);
      assert.deepEqual(signVerbs(normalizeAbout(a), outside), []);
    }
  });

  it('who can join and how many', () => {
    assert.equal(signNote(about('public')), 'Anyone can join · 12 members');
    assert.equal(signNote(normalizeAbout({ mode: 'request', members: 1 })), 'Anyone can ask to join · 1 member');
  });

  it('the description is cut between words, whole when it fits', () => {
    assert.equal(signCut('  We grow gardens. '), 'We grow gardens.');
    const cut = signCut('cherry '.repeat(40));
    assert.ok(cut.endsWith('cherry…') && [...cut].length <= SIGN_CUT + 1, cut);
    assert.equal([...signCut('x'.repeat(300))].length, SIGN_CUT + 1);
  });

  it('the rows fit the group and the player', () => {
    assert.deepEqual(ids(about('public'), outside), [V.join, V.about]);
    assert.deepEqual(ids(about('request'), outside), [V.ask, V.about]);
    assert.deepEqual(ids(about('request'), { ...outside, asking: true }), [V.takeBack, V.about]);
    assert.deepEqual(ids(about('request'), { ...outside, invited: true }), [V.join, V.about]);
    assert.deepEqual(ids(about('public'), { ...outside, member: true }), [V.about]);
    assert.deepEqual(ids(about('public'), { ...outside, full: 20 }), [`${V.join} off`, V.about]);
    assert.deepEqual(ids(about('public'), null), [V.about], 'nothing about joining before your groups have come');
  });

  it('no dash and no old game name in the words', () => {
    const all = Object.values(SIGN_TEXT).map((t) => (typeof t === 'function' ? t('Zebra Club') : t)).join('\n');
    assert.doesNotMatch(all, /[\u2013\u2014]|Glitch/);
  });
});

describe('I1226: joining from the sign', () => {
  const row = { gid: 7, job: '692', name: 'Zebra Club', about: about('public') };
  const stage = (place, more = {}) => {
    const asked = [];
    const prompts = [];
    const engine = {
      mode: 'multiplayer',
      setData() {},
      prompt: (p) => prompts.push(p),
      query(name, a) {
        if (name === 'hallSignHere') return more.row === undefined ? row : more.row;
        if (name === 'groupPlace') return place;
        asked.push([name, a]);
        return name === 'groupJoinFrom' ? Promise.resolve(more.done ?? true) : true;
      },
    };
    return { engine, asked, prompts };
  };
  const lot = { classId: LOT_CLASS };
  const settle = () => new Promise((r) => { setTimeout(r, 0); });

  it('asks first, then goes through the Groups window\'s own call, and reads the hall again', async () => {
    const { engine, asked, prompts } = stage(outside);
    assert.equal(feature.runVerbOverride(lot, V.join, engine), true);
    assert.deepEqual(asked, []);
    prompts[0].onChoice(false);
    assert.deepEqual(asked, []);
    prompts[0].onChoice(true);
    await settle();
    assert.deepEqual(asked, [['groupJoinFrom', { id: 7, name: 'Zebra Club', how: 'join' }], ['hallSignReload', '692']]);
  });

  it('a refusal changes nothing here', async () => {
    const { engine, asked, prompts } = stage(outside, { done: false });
    feature.runVerbOverride(lot, V.join, engine);
    prompts[0].onChoice(true);
    await settle();
    assert.deepEqual(asked.map((a) => a[0]), ['groupJoinFrom']);
  });

  it('other targets, other rows and a private group are left alone', () => {
    const { engine } = stage(outside, { row: null });
    assert.equal(feature.extraVerbs(lot, engine), null);
    assert.equal(feature.hallSignWords('692', engine), null);
    assert.equal(feature.extraVerbs({ classId: 'npc_piggy' }, engine), null);
    assert.equal(feature.runVerbOverride(lot, 'enter', engine), null);
  });

  it('the words belong to this hall only, and are the same object until the answer changes', () => {
    const { engine } = stage(outside);
    const w = feature.hallSignWords('692', engine);
    assert.deepEqual(w, { line: 'We grow gardens.', note: 'Anyone can join · 12 members' });
    assert.equal(feature.hallSignWords('692', engine), w);
    assert.equal(feature.hallSignWords('697', engine), null);
  });
});

describe('I1226: the site (throwaway database)', { skip }, () => {
  let r;
  before(() => { r = runGuests('about'); });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a public group and one by request say theirs to a member and to an outsider', () => {
    assert.deepEqual(r.public, { member: { text: 'We grow gardens.', mode: 'public', members: 3 }, outsider: { text: 'We grow gardens.', mode: 'public', members: 3 } });
    assert.equal(r.request.outsider.mode, 'request');
  });

  it('a private group says none of it, to anyone, its hall open or not', () => {
    assert.deepEqual(r.private, { member: null, outsider: null, open: null, leaks: false });
  });

  it('joining has the Groups window\'s rules: public joins, by request asks, private neither', () => {
    assert.deepEqual(r.join, { public: 200, request: 'groddle_group_by_request', ask: 201, private: 'groddle_group_private' });
  });

  it('a report is a ticket with the words as they were, once a login for the same words', () => {
    assert.equal(r.report.status, 201);
    assert.equal(r.report.body.status, 'reported');
    for (const part of ['Reporting a group: Sunday Club', 'Administrator: Zz Ada (player 930)', 'Description: We grow gardens.', 'Why: Rude words']) assert.ok(r.ticket.includes(part), `${part}\n${r.ticket}`);
    assert.deepEqual([r.again, r.alt], ['already', 'already']);
    assert.equal(r.changed, 'reported', 'new words can be reported');
    assert.ok(r.idLength <= 40);
  });

  it('not your own group\'s, and a private group is not found by an outsider', () => {
    assert.equal(r.own.code, 'groddle_group_own');
    assert.equal(r.hidden.code, 'groddle_group_missing');
  });
});

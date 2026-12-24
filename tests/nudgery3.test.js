/**
 * Nudgery III, Steward (ours: Austin 2026-12-12, the simplified Nudgery plan) and the Steward's
 * Qualification, the Bureaucratic Hall form whose badge it asks for (Dr Flavius's idea).
 *
 * Run: node --test tests/nudgery3.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

import { getSkillCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=86521b97';
import { canLearnSkill, createSkillState, grantSkill, studySecondsForSkill } from '../public/js/skills.js?v=e4437e33';
import { skillRemakeNote, skillTitle, unlocksAfter } from '../public/js/skill-tree.js?v=384c702c';
import { skillArtFor } from '../public/js/familiar.js?v=3e8b85a8';
import { NUDGERY_3, NUDGERY_3_SKILL, STEWARD_BADGE, STEWARD_LEARNED, STEWARD_RULING, hasSteward, withNudgery } from '../public/js/nudgery.js?v=50f81283';
import {
  CARD_BADGE,
  STEWARD_BADGES,
  STEWARD_DOC,
  STEWARD_FEE,
  STEWARD_FORM,
  STEWARD_TEXT,
  signCheck,
  stewardFormOffered,
} from '../public/js/stewards-qualification.js?v=b8485687';
import { HALL, HALL_LAYOUT, HALL_QUESTIONS, HALL_TEXT, PLEASE_WAIT_MS, createHallFlow, hallItems } from '../public/js/bureaucratic-hall.js?v=5cb28b7c';
import { DESIGNED_ACHIEVEMENTS } from '../tools/achievement-overrides.mjs';

const root = join(import.meta.dirname, '..');
await loadContentCatalogsFromDir(join(root, 'public/assets/content'));
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

describe('Nudgery III, Steward: the skill (ours)', () => {
  it('is in the catalog as Nudgery III: about 5 h (180,000 points), level 20, after Nudgery II and the qualification', () => {
    const def = getSkillCatalog()[NUDGERY_3];
    assert.ok(def, 'nudgery_3 in the skill catalog');
    assert.equal(def.name, 'Nudgery');
    assert.equal(def.level, 3);
    assert.equal(def.pointCost, 180000);
    assert.equal(studySecondsForSkill(def), 18000, 'five hours at the base rate');
    assert.equal(def.requiresLevel, 20);
    assert.deepEqual(def.reqSkills, ['nudgery_2']);
    assert.deepEqual(def.reqAchievements, ['stewards_qualification']);
    assert.equal(def.categoryId, getSkillCatalog().nudgery_1.categoryId);
    assert.deepEqual(Object.keys(def.giants), ['mab']);
    assert.equal(def.learned, 'Your friends trust you with their sofas. Do not let them down.');
    assert.equal(def.learned, STEWARD_LEARNED);
    assert.equal(def.groddle, true);
    assert.equal(def.subtitle, 'Steward');
    assert.equal(skillTitle(def), 'Nudgery III');
    assert.deepEqual(unlocksAfter('nudgery_2'), ['nudgery_3']);
    assert.ok(!/—/.test(def.description), 'no em-dashes');
    const skills = json('public/assets/content/skills.json');
    assert.equal(skills.nudgery_3, undefined, 'skills.json keeps Tiny Speck’s only');
  });

  it('needs Nudgery II, level 20 and the Steward’s Qualification badge', () => {
    const state = createSkillState({});
    assert.equal(canLearnSkill(state, NUDGERY_3, { level: 30 }).reason, 'req_skill');
    grantSkill(state, 'nudgery_1', true);
    grantSkill(state, 'nudgery_2', true);
    assert.equal(canLearnSkill(state, NUDGERY_3, { level: 19, unlockedAchievements: [STEWARD_BADGE] }).reason, 'level');
    const noBadge = canLearnSkill(state, NUDGERY_3, { level: 20, unlockedAchievements: [] });
    assert.equal(noBadge.reason, 'req_achievement');
    assert.equal(noBadge.need, 'stewards_qualification');
    assert.equal(canLearnSkill(state, NUDGERY_3, { level: 20, unlockedAchievements: [STEWARD_BADGE] }).ok, true);
  });

  it('wears the Nudgery card art and its note says what it does', () => {
    assert.equal(skillArtFor(NUDGERY_3, ['art_skill_nudgery']), 'assets/imagination/cards/art_skill_nudgery.svg');
    const note = skillRemakeNote(NUDGERY_3);
    assert.match(note.note, /Groddle's own/);
    assert.match(note.note, /Steward's Qualification/);
  });

  it('withNudgery adds both ranks once and chains them', () => {
    const cat = { nudgery_1: { classTsid: 'nudgery_1', postSkills: [] } };
    withNudgery(cat);
    withNudgery(cat);
    assert.deepEqual(cat.nudgery_1.postSkills, ['nudgery_2']);
    assert.deepEqual(cat.nudgery_2.postSkills, ['nudgery_3']);
    assert.equal(cat.nudgery_3.pointCost, NUDGERY_3_SKILL.pointCost);
    assert.deepEqual(cat.nudgery_3.reqAchievements, [STEWARD_BADGE]);
    assert.ok(!Object.isFrozen(cat.nudgery_3.reqAchievements), 'a copy, not the frozen row');
    assert.equal(hasSteward(['nudgery_3']), true);
    assert.equal(hasSteward(new Set(['nudgery_3'])), true);
    assert.equal(hasSteward(['nudgery_2']), false);
  });

  it('the Encyclopedia’s page says it is Groddle’s own', () => {
    const build = readFileSync(join(root, 'tools/encyclopedia/build.mjs'), 'utf8');
    assert.match(build, /nudgery_3: 'New in Groddle:/);
    const inv = json('tools/inventory/overrides.json');
    assert.equal(inv['skill:nudgery_3'].status, 'reimagined');
    assert.equal(inv['skill:nudgery_3'].register, 'nudgery-3-steward');
  });

  it('is in the inventions register with Austin’s ruling, and so is the qualification', () => {
    const reg = json('tools/inventions/inventions.json');
    const e = reg.entries.find((x) => x.id === 'nudgery-3-steward');
    assert.equal(e.status, 'kept');
    assert.match(e.ruling, new RegExp(STEWARD_RULING));
    const q = reg.entries.find((x) => x.id === 'stewards-qualification');
    assert.ok(q, 'qualification entry');
    assert.match(q.why, /250/);
  });
});

describe('the Steward’s Qualification (ours, in the Bureaucrocs’ style)', () => {
  it('is offered to a card holder with Nudgery II and no Steward’s badge, and to no one else', () => {
    assert.equal(stewardFormOffered(['nudgery_2'], [CARD_BADGE]), true);
    assert.equal(stewardFormOffered(['nudgery_1'], [CARD_BADGE]), false, 'needs Nudgery II');
    assert.equal(stewardFormOffered(['nudgery_2'], []), false, 'needs the card');
    assert.equal(stewardFormOffered(['nudgery_2'], [CARD_BADGE, STEWARD_BADGE]), false, 'once');
    assert.deepEqual(hallItems(['nudgery_2'], [CARD_BADGE]).map((r) => r.classTsid), ['card_carrying_qualification', STEWARD_DOC]);
    assert.deepEqual(hallItems(['nudgery_2', 'bureaucraticarts_1'], [CARD_BADGE]).map((r) => r.classTsid), ['card_carrying_qualification', 'your_papers', STEWARD_DOC]);
    assert.deepEqual(hallItems([], []).map((r) => r.classTsid), ['card_carrying_qualification']);
    assert.equal(hallItems(['nudgery_2'], [CARD_BADGE]).at(-1).cost, STEWARD_FEE);
    assert.equal(STEWARD_FEE, 250);
  });

  it('signing it from the pack: the form, the card’s badge, once', () => {
    assert.equal(signCheck(0, [CARD_BADGE]).reason, 'missing');
    assert.equal(signCheck(1, []).reason, 'card');
    assert.equal(signCheck(1, [CARD_BADGE, STEWARD_BADGE]).reason, 'done');
    assert.deepEqual(signCheck(1, [CARD_BADGE]), { ok: true, badge: STEWARD_BADGE });
  });

  it('its badge is a designed row with generated art', () => {
    assert.ok(DESIGNED_ACHIEVEMENTS[STEWARD_BADGE], 'designed');
    const cat = json('public/assets/content/achievements.json');
    assert.equal(cat[STEWARD_BADGE].name, STEWARD_BADGES[STEWARD_BADGE].name);
    const art = json('public/assets/content/badge-icons-generated.json');
    assert.ok(art[STEWARD_BADGE]?.path, 'generated badge art');
  });

  it('words are plain: no em-dashes', () => {
    const words = [...Object.values(STEWARD_TEXT), ...STEWARD_FORM.flatMap((s) => [s.txt, ...s.options]), ...Object.values(STEWARD_BADGES[STEWARD_BADGE]).filter((v) => typeof v === 'string')];
    for (const w of words) assert.ok(!/—/.test(w), w);
  });
});

describe('the form at the counter', () => {
  const flush = () => new Promise((r) => setImmediate(r));
  function fakeHost(over = {}) {
    let t = 1000;
    const calls = { prompts: [], talks: [], bought: [], buffs: [] };
    const pos = { x: HALL_LAYOUT.arrival.x, y: HALL.ground };
    let answer = null;
    const host = {
      now: () => t,
      player: () => pos,
      pcLabel: () => 'Ur',
      clerkCount: 4,
      clerkLabel: (i) => ['A', 'B', 'C', 'D'][i],
      drawClerk() {},
      say() {},
      converse: (i, opts) => new Promise((resolve) => { calls.talks.push({ i, ...opts }); answer = resolve; }),
      prompt: (opts) => { calls.prompts.push(opts); return `p${calls.prompts.length}`; },
      removePrompt() {},
      applyBuff: () => calls.buffs.push('on'),
      removeBuff: () => calls.buffs.push('off'),
      acting: () => false,
      learned: () => ['nudgery_1', 'nudgery_2'],
      achievements: () => [CARD_BADGE],
      buy: (item) => { calls.bought.push(item.classTsid); return 'ok'; },
      setData() {},
      rng: () => 0.9,
      ...over,
    };
    return {
      host, calls, pos,
      advance: (ms) => (t += ms),
      answer: async (value) => { const r = answer; answer = null; r(value); await flush(); },
      lastTalk: () => calls.talks[calls.talks.length - 1],
    };
  }

  it('a card holder with Nudgery II waits instead of being sent away, then fills in three sections and pays 250', async () => {
    const h = fakeHost();
    const flow = createHallFlow(h.host);
    flow.tick(16);
    flow.hurryClerks();
    flow.tick(16);
    await h.answer('greeting-ok');
    flow.hurryClerks();
    flow.tick(16);
    h.pos.x = 900;
    flow.tick(16);
    assert.notEqual(h.calls.prompts.at(-1)?.text, HALL_TEXT.cardNoSkill, 'not sent away');
    assert.deepEqual(h.calls.buffs, ['on'], 'waits like anyone');
    h.advance(PLEASE_WAIT_MS);
    flow.tick(16);
    flow.hurryClerks();
    flow.tick(16);
    flow.talk(flow.state.helping);
    await flush();
    assert.deepEqual(h.lastTalk().choices.map((c) => c.label), ['Card-Carrying Qualification (50c)', "Steward's Qualification (250c)", 'Nevermind']);
    await h.answer(STEWARD_DOC);
    await h.answer('ok');
    flow.hurryClerks();
    flow.tick(16);
    await flush();
    await h.answer('yes');
    assert.equal(h.lastTalk().text, STEWARD_TEXT.formIntro);
    await h.answer('ok');
    for (const sec of STEWARD_FORM) {
      assert.equal(h.lastTalk().text, sec.txt);
      assert.ok(!HALL_QUESTIONS.some((q) => q.txt === sec.txt));
      await h.answer('form-1');
    }
    assert.deepEqual(flow.state.form, [1, 1, 1]);
    assert.match(h.lastTalk().text, /<b>250<\/b>/);
    assert.deepEqual(h.lastTalk().choices.map((c) => c.label), ['Pay 250', 'Nevermind']);
    await h.answer('purchase');
    assert.deepEqual(h.calls.bought, [STEWARD_DOC]);
  });

  it('closing the form ends the visit, nothing bought', async () => {
    const h = fakeHost({ learned: () => ['nudgery_2', 'bureaucraticarts_1'] });
    const flow = createHallFlow(h.host);
    flow.tick(16);
    flow.hurryClerks();
    flow.tick(16);
    await h.answer('greeting-ok');
    flow.hurryClerks();
    flow.tick(16);
    h.pos.x = 900;
    flow.tick(16);
    h.advance(PLEASE_WAIT_MS);
    flow.tick(16);
    flow.hurryClerks();
    flow.tick(16);
    flow.talk(flow.state.helping);
    await flush();
    await h.answer(STEWARD_DOC);
    await h.answer('ok');
    flow.hurryClerks();
    flow.tick(16);
    await flush();
    await h.answer('yes');
    await h.answer('ok');
    await h.answer(null);
    assert.deepEqual(h.calls.bought, []);
    assert.equal(flow.state.done, true);
  });
});

describe('Steward’s tools in a room (js/home-steward.js, pure)', async () => {
  const d = await import('../public/js/home-decor.js?v=61fa3d1f');
  const st = await import('../public/js/home-steward.js?v=52a18afc');
  const { FURNITURE_FIELDS } = await import('../public/js/home-arrange.js?v=670e127e');

  function room() {
    const state = d.createHomeDecorState({});
    state.storage = { furniture_painting: 5, furniture_walldeco: 5, furniture_chair: 5, furniture_table: 3, furniture_tabledeco: 3, furniture_smallwindow: 2 };
    const put = (c, at) => d.placeFurniture(state, {}, c, at).item;
    const a = put('furniture_painting', { x: 300, y: 378 });
    const b = put('furniture_painting', { x: 500, y: 378 });
    const c = put('furniture_walldeco', { x: 800, y: 345 });
    const chair = put('furniture_chair', { x: 300 });
    const table = put('furniture_table', { x: 600 });
    const deco = put('furniture_tabledeco', { x: 600, y: table.y - 60 });
    return { state, a, b, c, chair, table, deco };
  }

  it('moves several pieces together, keeping their arrangement, or none of them', () => {
    const { state, a, b, c } = room();
    const res = st.moveGroup(state, [a.id, b.id, c.id], 40, 20);
    assert.equal(res.ok, true);
    assert.deepEqual([a.x, b.x, c.x], [340, 540, 840]);
    assert.deepEqual([a.y, b.y, c.y], [398, 398, 365]);
    assert.equal(st.moveGroup(state, [a.id, b.id, c.id], 0, -40).ok, false, 'the paintings would go above the wall');
    const was = JSON.stringify(state.placed);
    assert.equal(st.moveGroup(state, [a.id, b.id, c.id], 400).ok, false, 'the walldeco would hit the wall: nobody moves');
    assert.equal(JSON.stringify(state.placed), was);
  });

  it('a drag into the wall stops the group there, still in its arrangement', () => {
    const { state, a, b, c } = room();
    const res = st.fitGroupDelta(state, [a.id, b.id, c.id], -5000, 0);
    assert.equal(res.ok, true);
    assert.equal(b.x - a.x, 200);
    assert.equal(c.x - b.x, 300);
    assert.ok(st.moveGroup(state, [a.id], -1).ok === false, 'the leftmost is against the wall');
  });

  it('a floor piece never goes up or down, and what rests on a picked piece rides along', () => {
    const { state, a, chair, table, deco } = room();
    assert.equal(st.moveGroup(state, [a.id, chair.id], 10, -10).reason, 'axis');
    assert.equal(st.groupMovesUpDown(state, [a.id]), true);
    assert.equal(st.groupMovesUpDown(state, [a.id, chair.id]), false);
    assert.deepEqual(st.groupLeaders(state, [table.id, deco.id]).map((r) => r.id), [table.id]);
    assert.equal(st.moveGroup(state, [table.id, deco.id], 30).ok, true);
    assert.deepEqual([table.x, deco.x, deco.on], [630, 630, table.id]);
    assert.equal(st.moveGroup(state, [deco.id], 400).ok, false, 'off its table: refused, not dropped');
    assert.equal(deco.on, table.id);
  });

  it('lines wall pieces up with the first picked, and spaces three or more evenly', () => {
    const { state, a, b, c } = room();
    st.moveGroup(state, [b.id], 0, 30);
    assert.equal(st.lineUp(state, [a.id, b.id, c.id], a.id).ok, true);
    assert.deepEqual([a.y, b.y, c.y], [378, 378, 378]);
    assert.equal(st.lineUp(state, [a.id, b.id, c.id], a.id).reason, 'same');
    const res = st.spaceEvenly(state, [a.id, b.id, c.id]);
    assert.equal(res.ok, true);
    const w = (r) => d.furnitureSize(r.classTsid).w;
    const gap1 = b.x - w(b) / 2 - (a.x + w(a) / 2);
    const gap2 = c.x - w(c) / 2 - (b.x + w(b) / 2);
    assert.ok(Math.abs(gap1 - gap2) <= 1, `${gap1} ${gap2}`);
    assert.deepEqual([a.x, c.x], [300, 800], 'the outer two stay');
    assert.equal(st.spaceEvenly(state, [a.id, b.id]).reason, 'few');
  });

  it('lines a stack of wall pieces up in a column and spaces it from top to bottom (#1765)', () => {
    const { state, a, b, c, chair } = room();
    const p = d.placeFurniture(state, {}, 'furniture_painting', { x: 310, y: 250 }).item;
    const q = d.placeFurniture(state, {}, 'furniture_painting', { x: 290, y: 330 }).item;
    const top = p.y;
    const mid = q.y;
    assert.equal(st.moveGroup(state, [a.id], 0, 90).ok, true);
    const ids = [p.id, q.id, a.id];
    assert.equal(st.lineUpColumn(state, ids, p.id).ok, true);
    assert.deepEqual([p.x, q.x, a.x], [310, 310, 310], 'under the first picked');
    assert.deepEqual([p.y, q.y, a.y], [top, mid, 468], 'each at its own height');
    assert.equal(st.lineUpColumn(state, ids, p.id).reason, 'same');
    assert.equal(st.spaceColumn(state, ids).ok, true);
    assert.deepEqual([p.y, a.y], [top, 468], 'the top and bottom ones stay');
    assert.ok(Math.abs(q.y - (top + 468) / 2) <= 1, `${top} ${q.y} 468`);
    assert.equal(st.spaceColumn(state, ids).reason, 'same');
    // Pieces of different heights: the gaps are equal, not the bottoms.
    assert.equal(st.moveGroup(state, [c.id], 0, 20).ok, true);
    assert.equal(st.spaceColumn(state, [p.id, c.id, a.id]).ok, true);
    const [k1, k2, k3] = [p, c, a].map(st.rowBox);
    assert.ok(Math.abs((k2.t - k1.b) - (k3.t - k2.b)) <= 1 || k3.t - k1.b < k2.b - k2.t, 'equal gaps');
    assert.equal(st.spaceColumn(state, [p.id, a.id]).reason, 'few');
    // Only pieces hung on the wall.
    assert.equal(st.lineUpColumn(state, [b.id, chair.id], b.id).reason, 'axis');
    assert.equal(b.x, 500);
  });

  it('a box on the floor picks what it touches; Shift-click adds and takes away', () => {
    const { state, a, b, chair } = room();
    assert.deepEqual(st.boxSelect(state, { x: 250, y: 300 }, { x: 520, y: 360 }).sort(), [a.id, b.id].sort());
    assert.ok(st.boxSelect(state, { x: 280, y: 590 }, { x: 320, y: 600 }).includes(chair.id));
    assert.deepEqual(st.togglePick([1, 2], 3), [1, 2, 3]);
    assert.deepEqual(st.togglePick([1, 2, 3], 2), [1, 3]);
  });

  it('tilts small decorations a step at a time, up to 8 degrees, and keeps it with the room', () => {
    const { state, a, chair, table, deco } = room();
    assert.equal(st.canTilt(a), true);
    assert.equal(st.canTilt(deco), true);
    assert.equal(st.canTilt(table), false, 'a table holds things');
    assert.equal(st.canTilt(chair), false, 'a floor piece');
    const win = d.placeFurniture(state, {}, 'furniture_smallwindow', { x: 650, y: 378 }).item;
    assert.equal(st.canTilt(win), false, 'a window stays square');
    for (let i = 0; i < 4; i++) assert.equal(st.tiltFurniture(state, a.id, 1).ok, true);
    assert.equal(a.tilt, 8);
    assert.equal(st.tiltFurniture(state, a.id, 1).reason, 'end');
    assert.equal(st.tiltFurniture(state, a.id, 0).ok, true);
    assert.equal(a.tilt, undefined, 'straight again: no field');
    st.tiltFurniture(state, a.id, -1);
    assert.ok(FURNITURE_FIELDS.includes('tilt'), 'undo covers a tilt');
    const again = d.normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    assert.equal(d.placedItem(again, a.id).tilt, -2);
    assert.equal(d.normalizeHomeDecorState({ ...state, placed: [{ ...a, tilt: 45 }] }).placed[0].tilt, 8, 'cleaned to the most');
  });
});

describe('saved room layouts (js/home-steward.js, pure)', async () => {
  const d = await import('../public/js/home-decor.js?v=61fa3d1f');
  const st = await import('../public/js/home-steward.js?v=52a18afc');

  function room() {
    const state = d.createHomeDecorState({});
    state.storage = { furniture_painting: 5, furniture_chair: 5, furniture_table: 3, furniture_tabledeco: 3 };
    const put = (c, at) => d.placeFurniture(state, {}, c, at).item;
    const a = put('furniture_painting', { x: 300, y: 378 });
    const chair = put('furniture_chair', { x: 300 });
    const table = put('furniture_table', { x: 600 });
    const deco = put('furniture_tabledeco', { x: 600, y: table.y - 60 });
    return { state, a, chair, table, deco };
  }

  it('keeps up to three arrangements and puts the room back as one keeps it', () => {
    const { state, a, chair, table, deco } = room();
    st.tiltFurniture(state, a.id, 1);
    assert.deepEqual(st.saveLayout(state, 0).name, 'Layout 1');
    const kept = JSON.stringify(state.placed.map((r) => [r.id, r.x, r.y, r.on, r.tilt]));
    d.moveFurniture(state, chair.id, { x: 700 });
    d.moveFurniture(state, table.id, { x: 450 });
    d.moveFurniture(state, a.id, { x: 500, y: 420 });
    st.tiltFurniture(state, a.id, 0);
    assert.equal(st.saveLayout(state, 1, 'Party').name, 'Party');
    assert.equal(st.saveLayout(state, 3).ok, false, 'only three');
    const res = st.useLayout(state, 0);
    assert.equal(res.ok, true);
    assert.equal(res.missed, 0);
    assert.equal(JSON.stringify(state.placed.map((r) => [r.id, r.x, r.y, r.on, r.tilt])), kept);
    assert.equal(deco.on, table.id, 'the ornament is back on its table');
    assert.equal(st.useLayout(state, 1).name, 'Party');
    assert.equal(chair.x, 700);
    assert.equal(st.useLayout(state, 2).reason, 'empty');
  });

  it('a piece gone since is skipped; one whose spot cannot be had stays and is counted', () => {
    const { state, a, chair } = room();
    st.saveLayout(state, 0);
    d.moveFurniture(state, chair.id, { x: 700 });
    state.layouts[0].rows[a.id].x = 99999;
    const res = st.useLayout(state, 0);
    assert.equal(res.ok, true);
    assert.equal(res.missed, 1);
    assert.equal(a.x, 300, 'stayed');
    assert.equal(chair.x, 300, 'went back');
  });

  it('are kept with the room, cleaned', () => {
    const { state } = room();
    st.saveLayout(state, 2, 'Evening <b>');
    const again = d.normalizeHomeDecorState(JSON.parse(JSON.stringify(state)));
    assert.equal(again.layouts.length, 3);
    assert.equal(again.layouts[0], null);
    assert.equal(again.layouts[2].name, 'Evening b');
    assert.deepEqual(d.normalizeLayouts([{ name: 'x', rows: { abc: { x: 1, y: 2 }, 5: { x: 'no' } } }]), [{ name: 'x', rows: {} }, null, null]);
    assert.deepEqual(d.normalizeLayouts('junk'), []);
    assert.equal(d.normalizeHomeDecorState({}).layouts, undefined, 'none: no field');
  });
});

describe('arranging a group hall as a Steward (the client’s side of the site’s check)', async () => {
  const d = await import('../public/js/home-decor.js?v=61fa3d1f');
  const st = await import('../public/js/home-steward.js?v=52a18afc');
  const gh = await import('../public/js/group-hall-social.js?v=f7e61033');

  const hall = () => gh.hallRoomDecor({ placed: [{ id: 1, classTsid: 'furniture_rug', x: 700, y: 620 }, { id: 2, classTsid: 'furniture_chair', x: 640, y: 620 }, { id: 3, classTsid: 'furniture_painting', x: 900, y: 400 }], nextId: 4, wall: 'creamy_stripes' });
  const edit = (decor, fn) => {
    const copy = d.normalizeHomeDecorState(JSON.parse(JSON.stringify(decor)));
    if (decor.fixtures) copy.fixtures = { ...decor.fixtures };
    fn(copy);
    gh.hallClearOfDoors(copy);
    const was = d.normalizeHomeDecorState(JSON.parse(JSON.stringify(decor)));
    if (decor.fixtures) was.fixtures = { ...decor.fixtures };
    return st.arrangeOnlyChange(gh.decorForSite(was), gh.decorForSite(copy));
  };

  it('moving, flipping, restacking and tilting are arranging; placing, picking up and the walls are not', () => {
    const room = hall();
    assert.equal(edit(room, (s) => d.moveFurniture(s, 2, { x: 760 })), true);
    assert.equal(edit(room, (s) => d.flipFurniture(s, 2)), true);
    assert.equal(edit(room, (s) => d.restackFurniture(s, 1)), true);
    assert.equal(edit(room, (s) => st.tiltFurniture(s, 3, 1)), true);
    assert.equal(edit(room, (s) => gh.moveHallFixture(s, 'vault', 820)), true, 'the vault and the cabinet move too');
    assert.equal(edit(room, (s) => d.pickUpFurniture(s, 2)), false);
    assert.equal(edit(room, (s) => { s.wall = 'woodpanel'; }), false, 'a new wallpaper');
    assert.equal(edit(room, (s) => d.placeFurniture(s, { furniture_chair: 1 }, 'furniture_chair', { x: 500 }, { from: 'pack' })), false);
  });

  it('refuses a piece whose other fields change, or two pieces with one id', () => {
    const a = { placed: [{ id: 1, classTsid: 'furniture_chair', x: 1, y: 2 }], wall: 'w' };
    assert.equal(st.arrangeOnlyChange(a, { wall: 'w', placed: [{ y: 9, x: 5, classTsid: 'furniture_chair', id: 1 }] }), true, 'key order does not matter');
    assert.equal(st.arrangeOnlyChange(a, { ...a, placed: [{ id: 1, classTsid: 'furniture_rug', x: 1, y: 2 }] }), false);
    assert.equal(st.arrangeOnlyChange(a, { ...a, placed: [{ id: 1, classTsid: 'furniture_chair', x: 1, y: 2, upgradeId: 'gold' }] }), false);
    assert.equal(st.arrangeOnlyChange({ placed: [...a.placed, { id: 2, classTsid: 'furniture_chair', x: 1, y: 2 }] }, { placed: [a.placed[0], { ...a.placed[0] }] }), false);
  });
});

describe('a Steward’s change is sent onto the room as the site had it', async () => {
  const st = await import('../public/js/home-steward.js?v=52a18afc');
  it('takes only where each piece stands (and the fixtures) from the edited room', () => {
    const raw = { placed: [{ id: 1, classTsid: 'furniture_chair', x: 10, y: 620, odd: 'kept' }, { id: 2, classTsid: 'furniture_rug', x: 50, y: 620, facingRight: true }], wall: 'w' };
    const edited = { placed: [{ id: 2, classTsid: 'furniture_rug', x: 90, y: 620, upgradeId: '' }, { id: 1, classTsid: 'furniture_chair', x: 10, y: 620, tilt: 2, upgradeId: '' }], wall: 'w', layout: 'house', fixtures: { vault: 700 } };
    const r = st.arrangeOnto(raw, edited);
    assert.equal(r.ok, true);
    assert.deepEqual(r.decor, { placed: [{ id: 1, classTsid: 'furniture_chair', x: 10, y: 620, odd: 'kept', tilt: 2 }, { id: 2, classTsid: 'furniture_rug', x: 90, y: 620 }], wall: 'w', fixtures: { vault: 700 } });
    assert.equal(st.arrangeOnlyChange(raw, r.decor), true);
  });
  it('refuses a room nobody has set out, or one with other pieces', () => {
    assert.equal(st.arrangeOnto({ placed: [], fresh: true }, { placed: [] }).ok, false);
    assert.equal(st.arrangeOnto({ storage: {} }, { placed: [] }).ok, false);
    assert.equal(st.arrangeOnto({ placed: [{ id: 1 }] }, { placed: [{ id: 2 }] }).ok, false);
    assert.equal(st.arrangeOnto({ placed: [{ id: 1 }] }, { placed: [{ id: 1 }, { id: 2 }] }).ok, false);
  });
});

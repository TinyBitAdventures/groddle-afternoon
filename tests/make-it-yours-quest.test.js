/**
 * Make It Yours (ours; Austin 2026-12-19, Explainer dec-19-quests-for-finished-features call 3, A): a short quest
 * the Magic Rock offers in your own house, teaching Decorate and Furniture storage (js/make-it-yours-quest.js,
 * features/make-it-yours-feature.js, hooks in features/homes-feature.js and features/home-storage-feature.js).
 * Run: node --test tests/make-it-yours-quest.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MAKE_IT_YOURS_DEF,
  MAKE_IT_YOURS_EVENTS,
  MAKE_IT_YOURS_QUEST,
  makeItYoursActive,
  makeItYoursCounts,
  makeItYoursStep,
  makeItYoursToOffer,
  withMakeItYoursQuest,
} from '../public/js/make-it-yours-quest.js?v=286b4675';
import { QUEST_SCHEDULE, questOpensAt } from '../public/js/quest-schedule.js?v=952459e0';
// The hashed URLs the quest modules share their catalog through (as tests/crafty-bot-polish-dec19.test.js).
import { getQuestCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=4c2e9681';
import { createQuestState } from '../public/js/quests.js?v=7316c8df';
import { acceptOffer, classifyQuests, routeQuestEvent, turnInQuest } from '../public/js/quest-offers.js?v=00262cda';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = join(ROOT, 'public');
const HOMES = readFileSync(join(PUBLIC, 'js/features/homes-feature.js'), 'utf8');
const STORAGE = readFileSync(join(PUBLIC, 'js/features/home-storage-feature.js'), 'utf8');
const FEATURE = readFileSync(join(PUBLIC, 'js/features/make-it-yours-feature.js'), 'utf8');

const OWN = Object.freeze({ inHome: true, owned: true, place: 'house', room: 'interior' });
/** Open whatever the schedule says (the lead adds the quest's date to js/quest-schedule.js). */
const OPEN_NOW = (questOpensAt(MAKE_IT_YOURS_QUEST) || Date.UTC(2027, 0, 1)) + 1;

before(async () => {
  await loadContentCatalogsFromDir(join(PUBLIC, 'assets/content'));
  // Until js/content-catalogs.js registers it (the lead's line), put it in the loaded catalog the same way.
  const cat = getQuestCatalog();
  if (!cat[MAKE_IT_YOURS_QUEST]) cat[MAKE_IT_YOURS_QUEST] = JSON.parse(JSON.stringify(MAKE_IT_YOURS_DEF));
});

after(() => {
  delete globalThis.groddlePractice;
});

function fakeEngine({ home = OWN, qs = createQuestState() } = {}) {
  const seen = [];
  return {
    seen,
    questState: qs,
    homeContext: () => home,
    achievement: (name, n) => {
      seen.push(name);
      routeQuestEvent(qs, name, n, { inv: {} });
    },
  };
}

describe('the quest', () => {
  it('is ours and custom (the familiar never offers it), not repeatable, one flag a step', () => {
    const def = MAKE_IT_YOURS_DEF;
    assert.equal(def.classTsid, MAKE_IT_YOURS_QUEST);
    assert.equal(def.ours, true);
    assert.equal(def.custom, true);
    assert.equal(def.isRepeatable, false);
    assert.equal(def.requirements.length, 6);
    assert.deepEqual(def.requirements.map((r) => r.name), Object.values(MAKE_IT_YOURS_EVENTS));
    for (const r of def.requirements) assert.equal(r.type, 'flag');
    assert.ok(classifyQuests(getQuestCatalog()).custom.some((r) => r.classTsid === MAKE_IT_YOURS_QUEST));
  });

  it('words in the rock\'s voice, no em or en dashes; modest rewards, no currants or items', () => {
    const def = MAKE_IT_YOURS_DEF;
    const text = [def.title, def.desc, def.offer, def.completion, def.acceptLabel, ...def.requirements.map((r) => r.desc)].join(' ');
    assert.doesNotMatch(text, /[–—]/);
    assert.match(def.offer, /kid/i);
    assert.match(def.offer, /Furniture storage/);
    assert.ok(!def.rewards.currants && !def.rewards.items, 'the ledger credits currants and items only for its own table');
    assert.ok(def.rewards.xp <= 150 && def.rewards.mood <= 30 && def.rewards.energy <= 30);
  });

  it('merges into a catalog once', () => {
    const once = withMakeItYoursQuest({ other: { title: 'x' } });
    assert.equal(once[MAKE_IT_YOURS_QUEST].title, 'Make It Yours');
    assert.equal(withMakeItYoursQuest(once), once, 'merging twice changes nothing');
  });
});

describe('where it counts', () => {
  it('only in a home of your own, never a practice copy or the Showroom', () => {
    assert.equal(makeItYoursCounts(OWN), true);
    assert.equal(makeItYoursCounts({ ...OWN, place: 'tower' }), true, 'a Tower floor is yours too');
    assert.equal(makeItYoursCounts({ ...OWN, inHome: false }), false, 'away (a visit, a hall)');
    assert.equal(makeItYoursCounts({ ...OWN, owned: false }), false);
    assert.equal(makeItYoursCounts(OWN, { practice: true }), false);
    assert.equal(makeItYoursCounts(OWN, { showroom: true }), false);
    assert.equal(makeItYoursCounts(null), false);
  });

  it('a step reaches the quest only while it runs, here, and only its own events', () => {
    const eng = fakeEngine();
    assert.equal(makeItYoursStep(eng, MAKE_IT_YOURS_EVENTS.decorate), false, 'not taken yet');
    assert.equal(acceptOffer(eng.questState, MAKE_IT_YOURS_QUEST, { inv: {} }).ok, true);
    assert.equal(makeItYoursActive(eng.questState), true);
    assert.equal(makeItYoursStep(eng, 'upgraded:furniture_chair'), false, 'not one of its events');
    assert.equal(makeItYoursStep(eng, MAKE_IT_YOURS_EVENTS.flipped, { showroom: true }), false, 'the Showroom');
    globalThis.groddlePractice = true;
    assert.equal(makeItYoursStep(eng, MAKE_IT_YOURS_EVENTS.flipped), false, 'a practice copy');
    delete globalThis.groddlePractice;
    const away = fakeEngine({ home: { inHome: false, owned: true }, qs: eng.questState });
    assert.equal(makeItYoursStep(away, MAKE_IT_YOURS_EVENTS.flipped), false, 'someone else\'s home');
    assert.deepEqual(eng.seen, []);
    assert.equal(makeItYoursStep(eng, MAKE_IT_YOURS_EVENTS.flipped), true);
    assert.deepEqual(eng.seen, [MAKE_IT_YOURS_EVENTS.flipped]);
  });
});

describe('the offer', () => {
  it('in your own house only, once its date has come, never while taken or done', () => {
    const qs = createQuestState();
    const o = (opts) => makeItYoursToOffer(qs, { now: OPEN_NOW, ...opts });
    assert.equal(o({ home: OWN }), MAKE_IT_YOURS_QUEST);
    assert.equal(o({ home: { ...OWN, place: 'street' } }), null, 'the home street: the house is where you decorate');
    assert.equal(o({ home: { ...OWN, place: 'apartment' } }), null);
    assert.equal(o({ home: { ...OWN, inHome: false } }), null);
    assert.equal(o({ home: { ...OWN, owned: false } }), null);
    assert.equal(o({ home: OWN, practice: true }), null);
    assert.equal(o({ home: OWN, showroom: true }), null);
    if (QUEST_SCHEDULE[MAKE_IT_YOURS_QUEST]) assert.equal(o({ home: OWN, now: questOpensAt(MAKE_IT_YOURS_QUEST) - 1 }), null, 'before its date');
    acceptOffer(qs, MAKE_IT_YOURS_QUEST, { inv: {} });
    assert.equal(o({ home: OWN }), null, 'while it runs');
  });

  it('the Magic Rock offers it through the quest card, quiet first, and respects questoffer=off', () => {
    assert.match(FEATURE, /kicker: 'Magic Rock'/);
    assert.match(FEATURE, /engine\.param\?\.\('questoffer'\) === 'off'/);
    assert.match(FEATURE, /if \(engine\.query\?\.\('homeEditMode'\)\) return false;/);
    assert.match(FEATURE, /qaHandlesAllowed\(\)/, 'its QA levers are the QA gate\'s');
  });
});

describe('a whole run', () => {
  it('six real steps complete it; it pays once; it cannot be taken again', () => {
    const qs = createQuestState();
    const eng = fakeEngine({ qs });
    assert.equal(acceptOffer(qs, MAKE_IT_YOURS_QUEST, { inv: {} }).ok, true);
    const events = Object.values(MAKE_IT_YOURS_EVENTS);
    for (const ev of events.slice(0, -1)) makeItYoursStep(eng, ev);
    let r = routeQuestEvent(qs, 'nothing', 1, { inv: {} });
    assert.equal(r.completable.length, 0, 'five of six is not done');
    // The same step twice is still one step.
    makeItYoursStep(eng, MAKE_IT_YOURS_EVENTS.flipped);
    r = routeQuestEvent(qs, MAKE_IT_YOURS_EVENTS.putAway, 1, { inv: {} });
    assert.equal(r.completable[0]?.classTsid, MAKE_IT_YOURS_QUEST);
    assert.equal(r.completable[0].turnIn, 'auto');
    const pc = { xp: 0, imagination: 0, mood: 10, energy: 10, giantFavor: {} };
    assert.equal(turnInQuest(qs, MAKE_IT_YOURS_QUEST, pc, { inv: {} }).ok, true);
    assert.equal(pc.xp, MAKE_IT_YOURS_DEF.rewards.xp);
    assert.equal(turnInQuest(qs, MAKE_IT_YOURS_QUEST, pc, { inv: {} }).ok, false, 'a second turn-in pays nothing');
    assert.equal(acceptOffer(qs, MAKE_IT_YOURS_QUEST, { inv: {} }).reason, 'already_completed');
    assert.equal(makeItYoursStep(eng, MAKE_IT_YOURS_EVENTS.flipped), false, 'steps after it count for nothing');
    assert.equal(pc.xp, MAKE_IT_YOURS_DEF.rewards.xp);
    assert.equal(makeItYoursToOffer(qs, { home: OWN, now: OPEN_NOW }), null);
  });
});

describe('the hooks', () => {
  it('homes-feature passes each step after a change it made, never the Showroom', () => {
    assert.match(HOMES, /function makeItYours\(engine, step\) \{\s*return makeItYoursStep\(engine, MAKE_IT_YOURS_EVENTS\[step\], \{ showroom: showroomActive \}\);/);
    assert.match(HOMES, /const opensDecorate = next === 'decorate' && mode !== 'decorate';\s*mode = next;\s*if \(opensDecorate\) makeItYours\(engine, 'decorate'\);/);
    assert.match(HOMES, /if \(result\.ok\) makeItYours\(engine, onCase && !caseNote \? 'putAway' : placing\.moveId \? 'moved' : result\.from === 'storage' \? 'setOut' : ''\);/);
    assert.match(HOMES, /result = flipFurniture\(decor, id\);[\s\S]{0,200}if \(result\?\.ok\) makeItYours\(engine, 'flipped'\);/);
    assert.match(HOMES, /It went into your furniture storage\.`\);\s*\}\s*makeItYours\(engine, 'putAway'\);/);
    // Change style: only the saved style (saveFurnitureUpgrade after applyUpgrade said ok), never the preview.
    assert.match(HOMES, /engine\.achievement\?\.\(result\.counter, 1\);\s*makeItYours\(engine, 'styled'\);/);
    const preview = HOMES.slice(HOMES.indexOf('onPreview: (upgradeId) => {'), HOMES.indexOf('onSave: (upgradeId) =>'));
    assert.doesNotMatch(preview, /makeItYours/);
  });

  it('a trophy put in its case through Open counts too', () => {
    assert.match(STORAGE, /const res = after\(casePut\(decor, row, cls, slot\)\);[\s\S]{0,200}if \(res\?\.ok\) makeItYoursStep\(engine, MAKE_IT_YOURS_EVENTS\.putAway\);/);
  });
});

/**
 * New quests one at a time, as 2012 (Austin 2026-11-30, card quests, part 1; was #300 / G699), with the
 * waiting offers listed in the Offered tab again (#932, Austin 2026-12-03: G712 kept that list; each has
 * Show me, which opens that offer's card; tests/r932-offered-lists-waiting.test.js).
 *
 * The Magic Rock's offers that wait unanswered (G225) are a count and "Show me one", not a list:
 * glitch-client QuestsDialog.as updateCountToast 241-252 says "You have N new quests" with "Show me
 * one" ("Show me" for one), and onToastStarted 222-238 opens a single offer, the oldest
 * (getUnacceptedQuests is sorted newest first by QuestManager.as sortQuests 404-410, and the dialog
 * takes quests[quests.length-1]). QuestListUI.as 155-156 leaves a quest out of the log until it is
 * accepted (or its offer is open). #300 (11-13) had put every waiting offer in the Offered tab as a
 * card; with 40 of them that read as a flood. The log of accepted quests (and quests put off with
 * "Not right now", which are accepted, quest.js 1101-1124) is unchanged. Emergencies still pop on
 * the street and are not counted.
 * Run: node --test tests/quest-offered-tab300.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getQuestCatalog, loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=b4cdcc48';
import { createQuestState } from '../public/js/quests.js?v=4ad34914';
import { listDeclinedOffers, markOffered, offerCanWait, putOffOffer, waitingOffers } from '../public/js/quest-offers.js?v=74f84869';
import { questCountToast, questOffersFeature, showWaitingOffer } from '../public/js/features/quest-offers-feature.js?v=9573908d';
import { questCardTab } from '../public/js/ui/quest-sheet.js?v=a390fd09';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '../public');

/** Just enough of a DOM for the log's cards. */
class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.className = '';
    this.textContent = '';
    this.title = '';
    this.disabled = false;
    this.listeners = {};
    const self = this;
    this.classList = { contains: (c) => self.className.split(/\s+/).includes(c) };
  }
  append(...n) { this.children.push(...n); }
  appendChild(n) { this.children.push(n); return n; }
  addEventListener(type, fn) { this.listeners[type] = fn; }
  click() { this.listeners.click?.(); }
  find(pred) { return this.children.find(pred); }
}
const fakeDocument = {
  createElement: (t) => new El(t),
  createTextNode: (text) => ({ nodeType: 3, textContent: text }),
  getElementById: () => null,
};

before(async () => {
  resetContentCatalogs();
  await loadContentCatalogsFromDir(join(PUBLIC, 'assets/content'));
});

function engine() {
  const data = {};
  const opened = [];
  return {
    data,
    opened,
    started: true,
    pc: { level: 5, xp: 0, energy: 50, mood: 50, currants: 0, giantFavor: {} },
    inv: {},
    learnedSkills: [],
    unlockedAchievements: [],
    questState: createQuestState(),
    streetTsid: 'GLI2V0UN7RD1T2J',
    param: () => null,
    activeBuffIds: () => [],
    questDialogueOpen: () => false,
    offerQuestDialogue(card) { opened.push(card); },
    playSound() {},
    setData: (k, v) => { data[k] = v; },
    updateHud() {},
    refreshPack() {},
    save() {},
    pushActivity() {},
    toast() {},
    award() {},
    query: () => null,
  };
}

function withDocument(fn) {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document');
  globalThis.document = fakeDocument;
  try {
    return fn();
  } finally {
    if (had) Object.defineProperty(globalThis, 'document', had);
    else delete globalThis.document;
  }
}

const ordinary = (n) => Object.values(getQuestCatalog()).filter((d) => !d.isEmergency && (d.requirements || []).length).slice(0, n);

describe('new quests one at a time: a count and "Show me one", as 2012', () => {
  it('waiting offers are listed in the Offered tab (#932); the count says how many', () => {
    const e = engine();
    ordinary(5).forEach((d, i) => markOffered(e.questState, d.classTsid, 1000 + i));
    assert.equal(waitingOffers(e.questState).filter((r) => !r.emergency).length, 5);
    const cards = withDocument(() => questOffersFeature.questLogCards(e));
    assert.equal(cards.length, 5, '#932: every waiting offer can be picked');
    for (const c of cards) assert.equal(questCardTab(c), 'offered');
    assert.deepEqual(questCountToast(5), { count: 5, text: 'You have 5 new quests', button: 'Show me one' });
    assert.deepEqual(questCountToast(1), { count: 1, text: 'You have 1 new quest', button: 'Show me' });
  });

  it('"Show me one" opens one offer, the oldest, and the next waits its turn', () => {
    const e = engine();
    const defs = ordinary(3);
    defs.forEach((d, i) => markOffered(e.questState, d.classTsid, 1000 + i));
    assert.equal(withDocument(() => showWaitingOffer(e)), true);
    assert.equal(e.opened.length, 1, 'one card at a time');
    assert.equal(e.opened[0].title, defs[0].title, 'the oldest first (QuestsDialog.as 225-228)');
    assert.equal(e.opened[0].inLog, true);
    assert.equal(withDocument(() => showWaitingOffer(e)), false, 'not a second while one is open');
    e.opened[0].onAccept();
    assert.ok(e.questState.active[defs[0].classTsid], 'accepted from its card');
    assert.equal(e.data.questOffersWaiting, '2');
    assert.equal(withDocument(() => showWaitingOffer(e)), true);
    assert.equal(e.opened[1].title, defs[1].title);
  });

  it('a quest put off with "Not right now" is in the log (accepted, not started), drawn once', () => {
    const e = engine();
    const def = Object.values(getQuestCatalog()).find((d) => !d.isEmergency && offerCanWait(d));
    markOffered(e.questState, def.classTsid, 1000);
    putOffOffer(e.questState, def.classTsid, 2000);
    assert.equal(listDeclinedOffers(e.questState).length, 1);
    const cards = withDocument(() => questOffersFeature.questLogCards(e));
    assert.equal(cards.length, 1);
    assert.equal(cards[0].className, 'q-card q-put-off');
    assert.equal(questCardTab(cards[0]), 'offered');
    markOffered(e.questState, def.classTsid, 3000);
    assert.equal(withDocument(() => questOffersFeature.questLogCards(e)).length, 1, 'offered again: still one card');
  });

  it('emergencies pop on the street and are neither counted nor drawn', () => {
    const e = engine();
    const em = Object.values(getQuestCatalog()).find((d) => d.isEmergency);
    if (!em) return;
    markOffered(e.questState, em.classTsid, 1000);
    assert.equal(withDocument(() => questOffersFeature.questLogCards(e)).length, 0);
    assert.equal(withDocument(() => showWaitingOffer(e)), false);
  });

  it('the log asks for the waiting and put-off cards; the toast button opens one offer', () => {
    const feature = readFileSync(join(PUBLIC, 'js/features/quest-offers-feature.js'), 'utf8');
    assert.match(feature, /return \[\.\.\.waitingOfferCards\(engine\), \.\.\.putOffCards\(engine\)\];/);
    assert.match(feature, /addEventListener\('click', \(\) => showWaitingOffer\(engine\)\)/);
  });
});

/**
 * #932 (Firefox, desktop 1376x841): "I can't access my 42 new quests. I can only see one - and it's
 * not one I want to do right now. I used to be able to see all of the offered."
 * Cause: card quests part 1 (b05b04c7407) took the waiting offers out of the Offered tab, and "Show me
 * one" always opens the oldest (features/quest-offers-feature.js showWaitingOffer). An oldest offer
 * that cannot wait has no "Not right now", so closing it left it oldest and the other 41 out of reach.
 * Austin 2026-12-03 (G712 again): the Offered tab lists every waiting offer; any one can be picked
 * and opens as its card; "Show me one" still opens the oldest.
 * Run: node --test tests/r932-offered-lists-waiting.test.js
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getQuestCatalog, loadContentCatalogsFromDir, resetContentCatalogs } from '../public/js/content-catalogs.js?v=b4cdcc48';
import { createQuestState } from '../public/js/quests.js?v=4ad34914';
import { markOffered, offerCanWait } from '../public/js/quest-offers.js?v=74f84869';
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


const ordinary = (n) => Object.values(getQuestCatalog()).filter((d) => !d.isEmergency && (d.requirements || []).length && !offerCanWait(d)).slice(0, n);
const showButton = (card) => card.children.find((c) => c.dataset?.questShow);

describe('#932 42 waiting offers, one unwanted at the front', () => {
  it('the Offered tab lists all 42, oldest first', () => {
    const e = engine();
    const defs = ordinary(42);
    assert.equal(defs.length, 42);
    defs.forEach((d, i) => markOffered(e.questState, d.classTsid, 1000 + i));
    const cards = withDocument(() => questOffersFeature.questLogCards(e));
    assert.equal(cards.length, 42);
    assert.deepEqual(cards.map((c) => c.dataset.questWaiting), defs.map((d) => d.classTsid));
    for (const c of cards) assert.equal(questCardTab(c), 'offered');
    assert.equal(cards[0].children[0].textContent, defs[0].title);
  });

  it('any waiting offer can be picked from the list and opens as its card', () => {
    const e = engine();
    const defs = ordinary(42);
    defs.forEach((d, i) => markOffered(e.questState, d.classTsid, 1000 + i));
    // Show me one -> the oldest, which cannot wait; closed with the X it stays waiting.
    assert.equal(withDocument(() => showWaitingOffer(e)), true);
    assert.equal(e.opened[0].title, defs[0].title);
    assert.equal(e.opened[0].declinable, false);
    e.busy = () => true;
    e.param = () => 'off';
    questOffersFeature.onTick(16, Date.now(), e);
    const cards = withDocument(() => questOffersFeature.questLogCards(e));
    const pick = cards.find((c) => c.dataset.questWaiting === defs[30].classTsid);
    withDocument(() => showButton(pick).click());
    assert.equal(e.opened.length, 2);
    assert.equal(e.opened[1].title, defs[30].title, 'the picked offer opens, not the oldest');
    assert.equal(e.opened[1].inLog, true);
    e.opened[1].onAccept();
    assert.ok(e.questState.active[defs[30].classTsid], 'accepted from its card');
    assert.equal(e.data.questOffersWaiting, '41');
    const after = withDocument(() => questOffersFeature.questLogCards(e));
    assert.equal(after.length, 41);
    assert.ok(!after.some((c) => c.dataset.questWaiting === defs[30].classTsid));
  });

  it('"Show me one" still opens the oldest', () => {
    const e = engine();
    const defs = ordinary(3);
    defs.forEach((d, i) => markOffered(e.questState, d.classTsid, 1000 + i));
    assert.equal(withDocument(() => showWaitingOffer(e)), true);
    assert.equal(e.opened[0].title, defs[0].title);
    assert.equal(questCountToast(3).button, 'Show me one');
  });
});

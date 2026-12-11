/**
 * #1051: the Ancestral Paperweight in the pack with no Carry That Weight quest in the log, and it
 * "can't be dropped". Two roads led there:
 *  - Part II done: the Paperweight is Part II's reward (help_juju_bandits_2.js 48) and keeps its
 *    quest-item tag, so Drop said "needed for a quest" with no quest left (js/keepsakes.js);
 *  - Part II's offer lost: Part I turns in on the dig street and Part II is offered in a dialog
 *    (juju-camp.js dig); a reload or a party trip that closed it left nothing in the log, and Grandma,
 *    Part II's only giver, is reached only by starting it (js/chain-offers.js).
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as mod from '../public/js/quest-rooms/juju-camp.js?v=2033d66b';
import { offerInRoom } from '../public/js/features/quest-instances-feature.js?v=5a740cd1';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=cf2b304f';
import { acceptOffer, listDeclinedOffers, normalizeQuestOfferState, questStatus } from '../public/js/quest-offers.js?v=e621b5f6';
import { createQuestState } from '../public/js/quests.js?v=f79d8d61';
import { repairLostChainOffers } from '../public/js/chain-offers.js?v=1984c3c7';
import { DROP_HIDDEN, keepsakeReason } from '../public/js/keepsakes.js?v=371479f9';
import { GIFT_TEXT, giveReason } from '../public/js/gifts.js?v=b576bb64';
import { QUEST_ROOMS } from '../public/js/quest-rooms/catalog.js?v=c1d5dc9c';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const Q1 = 'help_juju_bandits';
const Q2 = 'help_juju_bandits_2';
const PW = 'juju_paperweight';

before(async () => {
  await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
});

/** The save as a reload reads it back. */
const reload = (qs) => {
  const back = JSON.parse(JSON.stringify(qs));
  back.offers = normalizeQuestOfferState(back.offers);
  return back;
};

/** A world ctx for the dig-site hooks, holding the third hint on its street, armed; offerQuest is the real offerInRoom. */
function fakeWorld({ answer }) {
  const inv = { juju_trowel: 1, note_hint: 1 };
  const memory = {};
  const qs = createQuestState();
  qs.active[Q1] = { progress: {} };
  memory[mod.HUNT_KEY] = { hub: 'baqala', location: Object.keys(mod.HINTS.baqala)[0], hint: 3, color: 'red' };
  const saves = [];
  const engine = { questState: qs, inv, pc: { level: 10, xp: 0 }, save: () => saves.push(JSON.stringify(qs)), pushActivity() {} };
  const w = {
    data: { juju: { armed: { left: -1e9, right: 1e9 } } },
    engine: { player: { x: 0, y: 0 }, streetTsid: 'x', questState: qs, pc: null, setData() {}, updateHud() {} },
    count: (c) => inv[c] || 0,
    give: (c, n) => { inv[c] = (inv[c] || 0) + n; },
    take: (c, n) => { inv[c] = Math.max(0, (inv[c] || 0) - n); },
    activity() {}, sound() {}, save() {}, setData() {}, floatText() {},
    questMemory: (k) => (memory[k] ||= {}),
    questActive: (q) => Boolean(qs.active[q]),
    questProgress: () => 2,
    progressQuest() {},
    // The Q1 turn-in: completed, out of the log (familiar turn-in).
    turnInQuest: async (q) => { delete qs.active[q]; qs.completed.push(q); return true; },
    // A dialog closed with null: a reload, or a party trip's closeQuestRoomConverse.
    offerQuest: (q, opts) => offerInRoom(engine, q, { ...opts, ask: async () => answer }),
    startInstance: async () => {},
  };
  return { w, inv, qs, saves };
}

describe('#1051 Paperweight held, no quest', () => {
  it('Part II offered and the dialog closed unanswered: Part II waits in the log with Try it', async () => {
    const { w, inv, qs, saves } = fakeWorld({ answer: null });
    mod.room.world.runPackVerb(w, 'juju_trowel', 'dig', null);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(inv[PW], 1, 'paperweight in the pack');
    assert.deepEqual(qs.completed, [Q1]);
    assert.equal(Boolean(qs.active[Q2]), false);
    // Saved before the dialog opened: the reload reads it back.
    assert.ok(saves.length >= 1, 'saved as it was offered');
    const back = reload(JSON.parse(saves[0]));
    assert.equal(questStatus(back, Q2), 'declined', 'put off: the log has it, not started');
    assert.deepEqual(listDeclinedOffers(back).map((r) => r.classTsid), [Q2]);
    // Try it accepts it (quest-offers-feature acceptCard), and the room that holds Grandma starts.
    assert.equal(acceptOffer(back, Q2, { inv }).ok, true);
    assert.ok(back.offers.managed[Q2], 'managed: questsWaitingToStart takes it into its room');
    assert.equal(QUEST_ROOMS[Q2], 'juju_camp');
  });

  it('accepting in the dialog still starts Part II at once, nothing left behind', async () => {
    const { w, qs } = fakeWorld({ answer: 'yes' });
    mod.room.world.runPackVerb(w, 'juju_trowel', 'dig', null);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(questStatus(qs, Q2), 'active');
    assert.equal(qs.offers.declined[Q2], undefined);
    assert.equal(qs.offers.offered[Q2], undefined);
  });

  it('a save already stuck (Part I done, Part II nowhere, the Paperweight held) gets Part II back on load', () => {
    const qs = createQuestState();
    qs.completed.push(Q1);
    assert.deepEqual(repairLostChainOffers(qs, (c) => (c === PW ? 1 : 0)), [Q2]);
    assert.equal(questStatus(qs, Q2), 'declined');
    // Not twice, nor for a save that put it off, finished it, or has no Paperweight.
    assert.deepEqual(repairLostChainOffers(qs, () => 1), []);
    const done = createQuestState();
    done.completed.push(Q1, Q2);
    assert.deepEqual(repairLostChainOffers(done, () => 1), []);
    const none = createQuestState();
    none.completed.push(Q1);
    assert.deepEqual(repairLostChainOffers(none, () => 0), []);
  });

  it('game.js runs the repair on load, after the save and the features are restored', () => {
    const src = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    const at = src.indexOf('repairLostChainOffers(questState, (cls) => countItem(inv, cls));');
    assert.ok(at > src.indexOf('features.restore(savedFeatureSlices, engine);'));
    assert.ok(at < src.indexOf('backfillStreetVisits();', at));
  });

  it('offerInRoom keeps the offer before the dialog opens', () => {
    const src = readFileSync(join(ROOT, 'public/js/features/quest-instances-feature.js'), 'utf8');
    const body = src.slice(src.indexOf('export async function offerInRoom('), src.indexOf('export { converse as questRoomConverse };'));
    assert.ok(body.indexOf('holdChainOffer(engine.questState, questId)') < body.indexOf('await ask(engine'), 'held first');
  });

  it('the drop refusal says a quest needs it only while one does', () => {
    const src = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    const body = src.slice(src.indexOf('function packDropBlockReason('), src.indexOf('function leavingToolPoints('));
    assert.match(body, /keepsakeReason\(classTsid, questState\) \|\| "This item is needed for a quest and can't be dropped\."/);
    const qs = createQuestState();
    qs.active[Q1] = { progress: {} };
    assert.equal(keepsakeReason(PW, qs), '', 'Part I under way: needed for a quest');
    delete qs.active[Q1];
    qs.completed.push(Q1);
    qs.offers = normalizeQuestOfferState({ declined: { [Q2]: 1 } });
    assert.equal(keepsakeReason(PW, qs), '', 'Part II put off: still needed');
    qs.offers.declined = {};
    qs.completed.push(Q2);
    const words = keepsakeReason(PW, qs);
    assert.equal(words, "The Ancestral Paperweight is Grandma's keepsake; it can't leave your keeping. It fits in a cabinet or a display box.");
    assert.doesNotMatch(words, /quest|—/);
    assert.equal(giveReason(PW, { items: {} }, ['quest-item'], qs), words, 'Give says the same');
    assert.equal(giveReason(PW, { items: {} }, ['quest-item'], createQuestState()), "The Ancestral Paperweight is Grandma's keepsake; it can't leave your keeping.");
    assert.equal(giveReason('juju_trowel', { items: {} }, ['quest-item'], qs), GIFT_TEXT.quest, 'other quest items keep the words');
    assert.equal(keepsakeReason('juju_trowel', qs), '');
  });

  it('Drop is hidden as Glitch hid it (canDrop returns false)', () => {
    assert.ok(DROP_HIDDEN.has(PW));
    assert.ok(DROP_HIDDEN.has('juju_trowel'));
    const gsjs = join(ROOT, '../glitch-GameServerJS/items');
    for (const cls of DROP_HIDDEN) {
      let src = '';
      try { src = readFileSync(join(gsjs, `${cls}.js`), 'utf8'); } catch { continue; }
      assert.match(src, /function canDrop\(\)\{ \/\/ defined by \w+\s+return false;/, cls);
    }
    const game = readFileSync(join(ROOT, 'public/game.js'), 'utf8');
    assert.match(game, /!isElementClass\(classTsid\) && !DROP_HIDDEN\.has\(classTsid\) && !features\.query\('packOwnDrop'/);
  });
});

/**
 * #1051 siblings: every chain whose next part is offered only in a dialog inside its room keeps
 * that offer in the log from the moment it is made (js/chain-offers.js, quest-instances-feature
 * offerInRoom), and a save already stuck between parts gets it back on load. One test per chain:
 * the dialog closes unanswered (a reload), the save is read back, and the next part can still be
 * taken from the log into its room.
 */
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { offerInRoom } from '../public/js/features/quest-instances-feature.js?v=599ba95c';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=ae71135a';
import { acceptOffer, normalizeQuestOfferState, questStatus, waitingOffers } from '../public/js/quest-offers.js?v=e171cecb';
import { createQuestState } from '../public/js/quests.js?v=56ede532';
import { ROOM_CHAIN_OFFERS, holdChainOffer, repairLostChainOffers } from '../public/js/chain-offers.js?v=dba7c34a';
import { QUEST_ROOMS } from '../public/js/quest-rooms/catalog.js?v=656c5dae';
import { stageForQuest } from '../public/js/quest-rooms/gwendolyn.js?v=91edfb8e';
import { cellStep } from '../public/js/quest-rooms/penalty.js?v=4a3d9f0c';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

before(async () => {
  await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content'));
});

const reload = (qs) => {
  const back = JSON.parse(JSON.stringify(qs));
  back.offers = normalizeQuestOfferState(back.offers);
  return back;
};

/** The room offers `next` with `after` done; the dialog closes with `answer`; the last save is read back. */
async function offeredThenReloaded(after, next, answer = null) {
  const qs = createQuestState();
  qs.completed.push(...after);
  const saves = [];
  const lines = [];
  const engine = { questState: qs, inv: {}, pc: { level: 20, xp: 0 }, save: () => saves.push(JSON.stringify(qs)), pushActivity: (t) => lines.push(t) };
  const yes = await offerInRoom(engine, next, { kicker: 'test', ask: async () => answer });
  assert.equal(yes, false);
  assert.ok(saves.length, 'saved');
  return { back: reload(JSON.parse(saves[0])), last: reload(JSON.parse(saves.at(-1))), lines };
}

/** From the log's Offered card (Show me, accept): under way, managed, so its room starts (questsWaitingToStart). */
function takenFromLog(back, next, room) {
  assert.equal(questStatus(back, next), 'offered', 'waits under Offered');
  assert.ok(waitingOffers(back).some((r) => r.classTsid === next), 'listed in the Offered tab');
  assert.equal(acceptOffer(back, next, {}).ok, true);
  assert.equal(questStatus(back, next), 'active');
  assert.ok(back.offers.managed[next]);
  assert.equal(back.offers.offered[next], undefined, 'accepting clears the offer');
  assert.equal(QUEST_ROOMS[next], room);
}

describe('#1051 chain offers made in a room survive a reload', () => {
  it("Le Misérable II (MaintenanceBot M-64's offer)", async () => {
    const { back } = await offeredThenReloaded(['le_miserable'], 'le_miserable_part_2');
    takenFromLog(back, 'le_miserable_part_2', 'le_miserable');
  });

  it("Smuggle the Smuggler II (the Smuggler's offer in the cell)", async () => {
    const { back } = await offeredThenReloaded(['smuggle_the_smuggler_part1'], 'smuggle_the_smuggler_part2');
    takenFromLog(back, 'smuggle_the_smuggler_part2', 'penalty');
    assert.equal(cellStep({ part2Active: true, dug: false }), 'dig', 'the cell opens on digging');
  });

  it('Smuggle the Smuggler III (offered when the hole is dug)', async () => {
    const { back } = await offeredThenReloaded(['smuggle_the_smuggler_part1', 'smuggle_the_smuggler_part2'], 'smuggle_the_smuggler_part3');
    takenFromLog(back, 'smuggle_the_smuggler_part3', 'penalty');
    assert.equal(cellStep({ part3Active: true, part2Done: true }), 'crawl');
  });

  it("Gwendolyn's Task II (Zzybzfrx in Area 42)", async () => {
    const { back } = await offeredThenReloaded(['tower_quest'], 'tower_quest_part2');
    takenFromLog(back, 'tower_quest_part2', 'gwendolyn');
    assert.equal(stageForQuest('tower_quest_part2'), 'outer_mind');
  });

  it("Gwendolyn's Task III (Zzybzfrx in the Outer Mind)", async () => {
    const { back } = await offeredThenReloaded(['tower_quest', 'tower_quest_part2'], 'tower_quest_part3');
    takenFromLog(back, 'tower_quest_part3', 'gwendolyn');
    assert.equal(stageForQuest('tower_quest_part3'), 'inner_mind');
  });

  it('"Not right now" on a quest that cannot wait keeps it under Offered, and says where', async () => {
    const { last, lines } = await offeredThenReloaded(['le_miserable'], 'le_miserable_part_2', 'no');
    assert.equal(questStatus(last, 'le_miserable_part_2'), 'offered');
    assert.match(lines.at(-1), /under Offered/);
    const juju = await offeredThenReloaded(['help_juju_bandits'], 'help_juju_bandits_2', 'no');
    assert.equal(questStatus(juju.last, 'help_juju_bandits_2'), 'declined', '#607: put off, Try it');
    assert.match(juju.lines.at(-1), /Choose Try it there/);
  });

  it('nothing is held for a quest under way or done for good', () => {
    const qs = createQuestState();
    qs.active.tower_quest_part2 = { progress: {} };
    assert.equal(holdChainOffer(qs, 'tower_quest_part2').ok, false);
    qs.completed.push('smuggle_the_smuggler_part3');
    assert.equal(holdChainOffer(qs, 'smuggle_the_smuggler_part3').ok, false);
    assert.equal(holdChainOffer(qs, 'no_such_quest').ok, false);
  });

  it('a save stuck between parts gets each next part back on load, once', () => {
    for (const row of ROOM_CHAIN_OFFERS) {
      const qs = createQuestState();
      // Its chain done up to `after`: `after` and the part before it, if the table has one.
      const before = ROOM_CHAIN_OFFERS.find((r) => r.next === row.after);
      if (before) qs.completed.push(before.after);
      qs.completed.push(row.after);
      const got = repairLostChainOffers(qs, () => 1);
      assert.ok(got.includes(row.next), `${row.after} -> ${row.next}`);
      assert.notEqual(questStatus(qs, row.next), 'none');
      assert.deepEqual(repairLostChainOffers(qs, () => 1).filter((id) => id === row.next), [], 'not twice');
    }
    // Part 3's repeat stands for part 3.
    const qs = createQuestState();
    qs.completed.push('tower_quest', 'tower_quest_part2');
    qs.active.tower_quest_part3repeat = { progress: {} };
    assert.deepEqual(repairLostChainOffers(qs, () => 1), []);
  });

  it('every room offer goes through offerInRoom and its quest is in the chain table', () => {
    const dir = join(ROOT, 'public/js/quest-rooms');
    const nexts = new Set(ROOM_CHAIN_OFFERS.map((r) => r.next));
    const roomsWithOffers = new Set();
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
      const src = readFileSync(join(dir, f), 'utf8');
      if (!/\b(?:ctx|w)\.offerQuest\(/.test(src)) continue;
      const roomId = { 'juju-camp.js': 'juju_camp', 'le-miserable.js': 'le_miserable', 'penalty.js': 'penalty', 'gwendolyn.js': 'gwendolyn' }[f];
      assert.ok(roomId, `${f} offers a quest in a dialog: add its chain to ROOM_CHAIN_OFFERS (js/chain-offers.js)`);
      roomsWithOffers.add(roomId);
    }
    for (const room of roomsWithOffers) assert.ok([...nexts].some((id) => QUEST_ROOMS[id] === room), room);
    const qi = readFileSync(join(ROOT, 'public/js/features/quest-instances-feature.js'), 'utf8');
    assert.equal((qi.match(/=> offerInRoom\(engine, /g) || []).length, 1, 'one road: the room context');
  });
});

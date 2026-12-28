/**
 * W168 (root R63): a player sends the Pick at 45 of three, or the Cubimal called Alph, and the game closes before
 * its save has applied the move. The site applies it on the next load (groddle-afternoon-site src/Ledger.php
 * catchUp). It moved the count alone, so the pack lost its last copy instead: the letter's Pick was held twice
 * and another was gone. Now the copy that leaves is the one the move's own record names by its wear and words
 * (src/LedgerCopies.php), for a letter, an auction, a trade, a give, a bag, a drop, a Butler's parcel and gift, a
 * key-holder's put and a box sale. The counts and the applied list are what they were.
 *
 * The site runs on a throwaway MariaDB database (tests/fixtures/leaving-copies/leaving-copies.php), made-up players.
 *
 * Run: node --test tests/leaving-copy-w168.test.js
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { skipDb } from './fixtures/mail-inbox/run.mjs';
import { PHP, phpSkip } from './php.js';
import { bindToolInventory, copyTags, normalizeToolConditionState, toolCopies } from '../public/js/tools.js?v=c61f1c2c';

function database() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return [host, user, pass.join(' ')];
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  const text = existsSync(cfg) ? readFileSync(cfg, 'utf8') : '';
  return ['DB_HOST', 'DB_USER', 'DB_PASSWORD'].map((k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1] || '');
}

/** Each case's copies after the load: [points] or [points, words]. */
const POLE = { size: 'Short', pole: '3', sign: '5', flip: true };
const TALL = { ...POLE, size: 'Tall' };
const WANT = {
  // A letter: the Pick at 45 of 45, 100, 80.
  mailPick: { pick: [[100, 80]] },
  mailLast: { pick: [[45, 100]] },
  mailTwo: { pick: [[100, 80]] },
  mailNew: { pick: [[45]] },
  mailOldRow: { pick: [[100, 100]] },
  mailBoth: { pick: [[80]] },
  mailTag: { npc_cubimal_chick: [[0, 0], [null, 'Beta']] },
  mailPlain: { npc_cubimal_chick: [[0, 0], ['Alph', 'Beta']] },
  // No copy answers to the record: the last one goes, as before.
  mailNoMatch: { pick: [[45, 100]] },
  mailNoWear: { pick: [[45, 100]] },
  mailTagGone: { npc_cubimal_chick: [[0, 0], ['Alph', null]] },
  mailApples: { pick: [[45, 100, 80]] },
  auctionPick: { pick: [[100, 80]] },
  auctionTag: { note_pole: [[0, 0], [null, TALL]] },
  auctionNoMatch: { pick: [[45, 100]] },
  // A trade: what comes keeps its own too, or the same class back would be a repair.
  tradePick: { pick: [[100, 80]] },
  tradeSwap: { npc_cubimal_chick: [[0, 0, 0], [null, 'Beta', 'Dot']], pick: [[9]] },
  tradeHeld: { pick: [[100, 80]] },
  tradePart: { pick: [[100, 60]] },
  tradeBack: { npc_cubimal_chick: [[0, 0], ['Alph', 'Dot']] },
  givePick: { pick: [[100, 80]] },
  giveTag: { npc_cubimal_chick: [[0, 0], [null, 'Beta']] },
  giveBag: { pick: [[80]] },
  dropPick: { pick: [[100, 80]] },
  dropTag: { npc_cubimal_chick: [[0, 0], [null, 'Beta']] },
  parcelPick: { pick: [[100, 80]] },
  parcelTag: { npc_cubimal_chick: [[0, 0], [null, 'Beta']] },
  parcelIn: { pick: [[45, 100, 80, 7]] },
  butlerGift: { pick: [[100, 80, 9]] },
  cabinetPut: { note_pole: [[0, 0], [POLE, TALL]] },
  boxSale: { pick: [[100, 80]] },
};

/** What each case moves by count: everything else in the pack, and the currants, stay. */
const MOVED = {
  mailPick: [{ pick: -1 }, -60], mailTwo: [{ pick: -2 }], mailBoth: [{ pick: -2 }], mailApples: [{ apple: -3 }], tradeSwap: [{ pick: 1 }, 0],
  tradeHeld: [{}, 0], tradePart: [{ pick: -1 }, 0], tradeBack: [{ npc_cubimal_chick: 1 }, 0], giveBag: [{ bag_generic: -1, pick: -2 }, 0], parcelIn: [{ pick: 1 }, 0], butlerGift: [{}, 0],
};

describe('W168 the copy the player chose is the one that leaves', { skip: skipDb }, () => {
  let r;
  before(() => {
    const engine = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
    r = JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'fixtures/leaving-copies/leaving-copies.php'), engine, SITE_DIR, ...database()], { timeout: 120000, maxBuffer: 16 * 1024 * 1024 }).toString());
  });

  /** The save as the game loads it (js/tools.js): each copy's points, and words where a class keeps them. */
  function played(state) {
    const tools = bindToolInventory(normalizeToolConditionState(state.systems.tools), { ...state.inventory });
    return Object.fromEntries(Object.keys(state.systems.tools.condition).map((c) => {
      const tags = copyTags(tools, c);
      return [c, [toolCopies(tools, c).map((x) => x.remaining), ...(tags.length ? [tags] : [])]];
    }));
  }

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
    assert.deepEqual(Object.keys(r.cases).sort(), [...Object.keys(WANT), 'mailNote'].sort());
    for (const [k, c] of Object.entries(r.cases)) assert.match(c.did, /^(sent|sent,sent|listed|settled)$/, k);
  });

  for (const [key, want] of Object.entries(WANT)) {
    it(key, () => assert.deepEqual(played(r.cases[key].state), want));
  }

  it('a note leaves the pack\'s own list as well, so the ones kept keep their words', () => {
    const { after } = r.cases.mailNote;
    assert.deepEqual(after.carried, ['Second', 'Third']);
    assert.deepEqual(after.tags.note.map((t) => t.title), ['Second', 'Third']);
    assert.equal(after.pack.note, 2);
  });

  it('the counts are only what the move says', () => {
    for (const [k, c] of Object.entries(r.cases)) {
      const cls = k === 'mailNote' ? 'note' : Object.keys(WANT[k])[0];
      const [moved, currants] = MOVED[k] || [{ [cls]: -1 }];
      const want = { ...c.before.pack };
      for (const [x, n] of Object.entries(moved)) want[x] = (want[x] || 0) + n;
      assert.deepEqual(c.after.pack, want, k);
      if (currants !== undefined) assert.equal(c.after.currants - c.before.currants, currants, k);
      assert.equal(c.after.hold, null, `${k}: the hold is let go`);
      for (const [x, list] of Object.entries(c.after.copies)) {
        assert.ok(list.length <= c.after.pack[x], `${k}: no copy past the count`);
        if (c.after.tags[x]) assert.equal(c.after.tags[x].length, list.length, `${k}: words beside their copies`);
      }
    }
  });

  it('applied once: a second load changes nothing, and a kept copy of the save loses the same copy', () => {
    for (const [k, c] of Object.entries(r.cases)) {
      assert.deepEqual(c.twice, { same: true, changed: false }, k);
      assert.equal(c.after.applied.length, k === 'mailBoth' ? 2 : 1, k);
      assert.deepEqual(c.kept, c.after, k);
    }
  });
});

describe('W168 choosing the copies is cheap, whatever the save says', { skip: skipWithoutSite || phpSkip() }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(import.meta.dirname, 'fixtures/leaving-copies/choose.php'), SITE_DIR, '168', '20000'], { timeout: 60000 }).toString());
  });

  it('chooses as comparing every copy with every other did, on random small packs', () => {
    assert.equal(r.cases, 20000);
    assert.ok(r.named > 2000, 'often not just the last ones');
    assert.deepEqual(r.wrong, []);
  });

  it('takes well under 100 ms for 9,999 of 50,000, named or not, and of two thousand million claimed', () => {
    for (const [k, t] of Object.entries(r.time)) {
      assert.ok(t.ms < 100, `${k}: ${t.ms} ms`);
      assert.ok(t.mb < 64, `${k}: ${t.mb} MB`);
    }
    assert.ok(r.time.claimed.listed < 10, 'a claimed count is not written out');
  });

  it('a hold that claims as much gives back what it lists', () => {
    assert.deepEqual([r.hold.back[0], r.hold.left], [80, []]);
    assert.ok(r.hold.back.length < 10 && r.hold.ms < 100);
  });
});

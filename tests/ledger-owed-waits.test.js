/**
 * What a player is owed waits for them, however long they are away. The site took a settled trade no save had listed for
 * applied after 24 hours (Ledger::pending): a Feat's currants and a street project's Emblem then came only from the realtime
 * server's own message, and were taken back out of the save when the page had saved before it heard and the player had no
 * earning budget left; a box sale, a friend's put, a pickup or a returned stack never came at all. Now only a save
 * settles a trade: it is listed, or a load applies it.
 *
 * Any new kind of trade is in the class: "a kind made tomorrow" below passes with no word about it in the site, and
 * nothing in the site may stamp a trade by its age.
 *
 * The site runs on a throwaway MariaDB database (tests/fixtures/ledger-owed/owed-waits.php), made-up players. The
 * realtime server's side: groddle-afternoon-server owed_away_test.go.
 *
 * Run: node --test tests/ledger-owed-waits.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { runDbFixture, skipDb } from './fixtures/mail-inbox/run.mjs';
import { FEAT_REWARDS, PROJECT_REWARD } from './fixtures/ledger-owed/messages.mjs';
import { appliedFrom, rewardParts as featParts } from '../public/js/feats-mp.js?v=67ad32a9';
import { listsFrom, rewardParts as projectParts, rewardPlan } from '../public/js/street-jobs-mp.js?v=0ca1646d';

describe('what a player is owed waits for them', { skip: skipDb }, () => {
  let r;
  before(() => { r = runDbFixture(join(import.meta.dirname, 'fixtures/ledger-owed/owed-waits.php')); });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a Feat\'s currants, earned three days before the next visit: in the save on the load, once, whenever the page hears', () => {
    for (const [how, c] of Object.entries(r.rewards.feat)) {
      assert.equal(c.settled, 'settled');
      assert.deepEqual([c.load.currants, c.listed, c.stampedAtLoad], [1510, true, true], `${how}: the load brings them`);
      assert.deepEqual([c.end.currants, c.ledger, c.clamped], [1510, 1510, []], how);
      // The page's own reading of the loaded save: the rest of the reward, without the currants.
      const lists = appliedFrom({ applied: [c.id] });
      assert.deepEqual(lists, [c.id], 'an id the page knows');
      const parts = featParts({ ...FEAT_REWARDS, id: c.id }, { ledger: !lists.includes(c.id) });
      assert.deepEqual([parts.rewards.currants, parts.rewards.xp, parts.items.length], [0, 635, 1]);
    }
  });

  it('a street project\'s Emblem, trophy piece and currants the same', () => {
    for (const [how, c] of Object.entries(r.rewards.project)) {
      const want = { pack: { plank: 3, emblem_humbaba: 1, trophy_street_creator_dirt_piece4: 1 }, currants: 1040 };
      assert.deepEqual([c.load, c.listed], [want, true], `${how}: the load brings them`);
      assert.deepEqual([c.end, c.ledger, c.clamped], [want, 1040, []], how);
      const plan = rewardPlan({ ...PROJECT_REWARD, id: c.id }, listsFrom({ applied: [c.id], rewarded: [] }));
      assert.deepEqual(plan, { skip: false, ledger: false });
      const parts = projectParts(PROJECT_REWARD, { ledger: plan.ledger });
      assert.deepEqual([parts.performance.items, parts.performance.currants, parts.rewards.xp], [[], 0, 120]);
    }
  });

  it('every kind of trade, a kind made tomorrow too, a year later: waits for the save, comes on the load, once', () => {
    assert.ok(Object.keys(r.kinds).length > 35);
    for (const [k, c] of Object.entries(r.kinds)) assert.deepEqual(c, { waits: true, end: [6, 1070], stamped: true }, k);
  });

  it('what went and what came go together, so nothing comes twice', () => {
    assert.deepEqual(r.both, { pack: { plank: 6, apple: 6 }, currants: 1070 });
    assert.equal(r.givenBack.pack.plank, 10, 'a project gift taken and given back, neither heard of');
    assert.deepEqual([r.dropAndReturn.pack.plank, r.dropAndReturn.ledger], [10, 10], 'a drop never heard of, sent back');
  });

  it('a kept copy (a takeover) gets once what the other window\'s load brought', () => {
    assert.deepEqual([r.takeover.other.currants, r.takeover.kept.currants, r.takeover.again.currants], [1070, 1070, 1070]);
  });

  it('sixty at once: the page is told every id, for what the realtime server still tells of', async () => {
    assert.deepEqual([r.many.currants, r.many.applied, r.many.slice.stamp.length], [1060, 24, 60]);
    const { tradeFeature } = await import('../public/js/features/trade-feature.js?v=985d92f9');
    tradeFeature.restore(r.many.slice, { mode: 'multiplayer' });
    for (const id of r.many.slice.stamp) assert.equal(tradeFeature.ledgerReceipt(id, { mode: 'multiplayer' }), false, id);
    assert.equal(tradeFeature.save().applied.length, 60, 'and lists them all until a write lands');
    assert.equal(tradeFeature.ledgerReceipt('crowns-ffffffffffffffff-1-7', { mode: 'multiplayer' }), true);
  });
});

describe('no clock settles a trade', { skip: skipWithoutSite }, () => {
  const src = Object.fromEntries(readdirSync(join(SITE_DIR, 'src')).filter((f) => f.endsWith('.php')).map((f) => [f, readFileSync(join(SITE_DIR, 'src', f), 'utf8')]));

  it('Ledger::pending looks at no time and no kind', () => {
    const at = src['Ledger.php'].indexOf('public function pending(');
    const code = src['Ledger.php'].slice(at, src['Ledger.php'].indexOf('public function stamp(', at));
    assert.doesNotMatch(code, /strtotime|PENDING_FOR|\$now\s*[-<>]|::is[A-Z]\w*\(|waitsForSave|str_starts_with/);
  });

  it('only Ledger::stamp marks a settled trade applied, and no list of what waits leaves out old ones', () => {
    for (const [f, text] of Object.entries(src)) {
      const marks = [...text.matchAll(/UPDATE[^;]*?_applied_at\s*=/g)].length;
      assert.equal(marks, 0, `${f} marks a trade applied itself`);
      for (const q of text.match(/[^;]*_applied_at IS NULL[^;]*;/g) || []) assert.doesNotMatch(q.replace(/^\s*\*.*$|\/\/.*$/gm, ''), /created_at\s*(>=|<|>)/, `${f}: ${q.trim().slice(0, 160)}`);
      if (f !== 'Ledger.php') assert.doesNotMatch(text, /Ledger::PENDING_FOR/, f);
    }
    assert.match(src['Ledger.php'], /" SET \{\$col\} = \? WHERE trade_id = \? AND \{\$col\} IS NULL"/);
  });
});

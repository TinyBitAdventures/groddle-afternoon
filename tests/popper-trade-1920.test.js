/**
 * #1920 (Austin 2026-12-27): Confetti Poppers sell, trade and mail like any item. The site's tables know them, the
 * ones a player already held when the ledger began to carry them are counted in once (never taken back), and
 * rolling one from Paper, a Sparkly and 50 of an Element costs no earning budget.
 * Run: node --test tests/popper-trade-1920.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { canBeTraded, tradeRefusal } from '../public/js/tradeable.js?v=2e257171';
import { shopRefuses } from '../public/js/group-hall-social.js?v=ec56b50d';
import { BUBBLY, KEEPSAKE, POPPERS } from '../public/js/new-ur-party.js?v=7a936cb6';
import { HAS_PHP, PHP } from './php.js';

const skip = skipWithoutSite || !HAS_PHP;
const data = (name) => JSON.parse(readFileSync(join(SITE_DIR, 'data', name), 'utf8'));

function check(ledger, credited, inv, budget) {
  const entries = { playerState: JSON.stringify({ version: 7, inventory: inv, player: { currants: 0, xp: 5000, level: 5 }, systems: { quests: { completed: [] }, achievements: { unlocked: [] }, shrines: { emblems: {}, favor: {}, donations: 0 }, features: {} } }) };
  const code = `
    foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    $a = json_decode(stream_get_contents(STDIN), true);
    echo json_encode(Groddle\\Minn\\LedgerMath::check($a[0], $a[1], [], $a[2], (float) $a[3], 50000.0, Groddle\\Minn\\Economy::shared(), null, fn (): int => 0));`;
  return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify([ledger, credited, entries, budget]) })));
}
const START = { base: { base: 1 }, level: { level: 5 } };
const count = (o, c) => Number(o?.[c]) || 0;

describe('the game', () => {
  it('every popper may go to another player and into a hall box; the keepsake and Bubbly stay', () => {
    for (const c of POPPERS) assert.deepEqual([canBeTraded(c), shopRefuses(c)], [true, ''], c);
    for (const c of [KEEPSAKE, BUBBLY]) assert.equal(tradeRefusal(c), 'no_trade', c);
  });
});

describe('the site', { skip: skip && 'needs the site repo and php' }, () => {
  it('its tables carry each one: a price, no gate, a stack of 20, listable and mailable', () => {
    const economy = data('economy.json');
    const slots = data('pack-slots.json').classes;
    for (const c of POPPERS) {
      assert.equal(economy.items[c].v, 18, c);
      assert.equal(economy.items[c].g, undefined, `${c}: not read as something nothing gives`);
      assert.ok(economy.items[c].sv <= economy.items[c].v && economy.items[c].v < 25, 'a vendor never pays what the Toy Vendor asks');
      assert.deepEqual(slots[c].slice(0, 2), [20, ''], c);
      assert.match(JSON.stringify(data('auctions.json')), new RegExp(`"${c}"`));
    }
    for (const c of [KEEPSAKE, BUBBLY]) assert.equal(economy.items[c], undefined, c);
  });

  it('a full stack of each held before is counted in once, with nothing in the budget', () => {
    const inv = Object.fromEntries(POPPERS.map((c) => [c, 20]));
    const first = check({ items: {}, currants: 0 }, START, inv, 0);
    for (const c of POPPERS) {
      assert.equal(count(first.after.items, c), 20, c);
      assert.ok(first.rows.some((r) => r[0] === 'mark' && r[1] === `seed:${c}` && r[2] === 1), c);
    }
    assert.deepEqual(Object.keys(first.reconciled.clamped.items), [], 'none taken back');
    // The mark is kept: a second pile out of nowhere is not.
    const marked = { ...START, mark: Object.fromEntries(POPPERS.map((c) => [`seed:${c}`, 1])) };
    const again = check({ items: { confetti_popper: 20 }, currants: 0 }, marked, { confetti_popper: 40 }, 0);
    assert.equal(count(again.reconciled.clamped.items, 'confetti_popper'), 20);
    assert.equal(count(again.after.items, 'confetti_popper'), 20);
  });

  it('one rolled from its Paper, Sparkly and Element stands with no budget', () => {
    const marked = { ...START, mark: { 'seed:confetti_popper_red': 1 } };
    const r = check({ items: { paper: 3, sparkly: 3, element_red: 200 }, currants: 0 }, marked, { paper: 1, sparkly: 1, element_red: 100, confetti_popper_red: 2 }, 0);
    assert.deepEqual(Object.keys(r.reconciled.clamped.items), []);
    assert.equal(count(r.after.items, 'confetti_popper_red'), 2);
  });
});

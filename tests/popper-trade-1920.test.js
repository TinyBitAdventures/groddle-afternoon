/**
 * #1920 (Austin 2026-12-27) & #2173: Confetti Poppers and crafted Bubbly sell, trade, give, Butler-gift,
 * auction and mail like any item. The site's tables know them, pre-existing holdings are seeded once from
 * the server-side stored save in Ledger::write (never minted from untrusted PUTs, #1953), and crafting
 * either costs no earning budget.
 * Run: node --test tests/popper-trade-1920.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { ensureItem } from '../public/js/inventory.js?v=f2b875a0';
import { butlerCarries } from '../public/js/butler-drop.js?v=d9a168c5';
import { canBeTraded, tradeRefusal } from '../public/js/tradeable.js?v=74913b08';
import { shopRefuses } from '../public/js/group-hall-social.js?v=1ee5b5b8';
import { BUBBLY, KEEPSAKE, NEW_UR_ITEMS, POPPERS } from '../public/js/new-ur-party.js?v=fe83c9fc';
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
  it('every popper and Bubbly may be traded, given, Butler-gifted and put in a hall box; the keepsake stays (#1920, #2173)', () => {
    for (const [id, meta] of Object.entries(NEW_UR_ITEMS)) ensureItem(id, meta);
    for (const c of [...POPPERS, BUBBLY]) {
      assert.deepEqual([canBeTraded(c), tradeRefusal(c), shopRefuses(c), butlerCarries(c)], [true, '', '', true], c);
    }
    assert.equal(tradeRefusal(KEEPSAKE), 'no_trade', KEEPSAKE);
    assert.equal(butlerCarries(KEEPSAKE), false, KEEPSAKE);
  });
});

describe('the site', { skip: skip && 'needs the site repo and php' }, () => {
  it('its tables carry poppers and Bubbly: a price, no gate, a stack of 20, listable and mailable', () => {
    const economy = data('economy.json');
    const slots = data('pack-slots.json').classes;
    const auctions = data('auctions.json');
    const mail = data('mail.json');
    for (const c of POPPERS) {
      assert.equal(economy.items[c].v, 18, c);
      assert.equal(economy.items[c].g, undefined, `${c}: not read as something nothing gives`);
      assert.ok(economy.items[c].sv <= economy.items[c].v && economy.items[c].v < 25, 'a vendor never pays what the Toy Vendor asks');
      assert.deepEqual(slots[c].slice(0, 2), [20, ''], c);
      assert.equal(auctions.items[c], 'other', c);
      assert.equal(mail.unpriced.includes(c), false, c);
      assert.equal(mail.refused[c], undefined, c);
    }
    // #2173: Bubbly (baseCost 18 -> v 16, sv 15), drink in auction house, fridge-storable ('f'), mailable via ledger.
    assert.equal(economy.items[BUBBLY].v, 16, BUBBLY);
    assert.equal(economy.items[BUBBLY].sv, 15, BUBBLY);
    assert.equal(economy.items[BUBBLY].g, undefined, `${BUBBLY}: not read as something nothing gives`);
    assert.deepEqual(slots[BUBBLY].slice(0, 2), [20, 'f'], BUBBLY);
    assert.equal(auctions.items[BUBBLY], 'drink', BUBBLY);
    assert.equal(auctions.refused[BUBBLY], undefined, BUBBLY);
    assert.equal(mail.unpriced.includes(BUBBLY), false, BUBBLY);
    assert.equal(mail.refused[BUBBLY], undefined, BUBBLY);
    assert.equal(economy.items[KEEPSAKE], undefined, KEEPSAKE);

    const mailCheck = String(execFileSync(PHP, ['-r', `
      foreach (['Economy', 'LedgerMath', 'WordFilter', 'CopyTags', 'LedgerGift', 'LedgerMail', 'Ledger'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
      echo json_encode([
        'bubbly_mail' => Groddle\\Minn\\LedgerMail::sendRefusal('', ['c' => 'bubbly', 'n' => 1], 0),
        'popper_classes' => Groddle\\Minn\\LedgerMath::POPPER_CLASSES,
      ]);`]));
    const phpOut = JSON.parse(mailCheck);
    assert.equal(phpOut.bubbly_mail, null, 'Bubbly is mailable through LedgerMail');
    assert.ok(phpOut.popper_classes.includes(BUBBLY), 'Bubbly is seeded from stored save in Ledger::write');
  });

  it('does not credit untrusted incoming poppers or Bubbly in LedgerMath::earned (#1953 follow-up: seeded from stored save in Ledger::write)', () => {
    const classes = [...POPPERS, BUBBLY];
    const inv = Object.fromEntries(classes.map((c) => [c, 20]));
    const first = check({ items: {}, currants: 0 }, START, inv, 0);
    for (const c of classes) {
      assert.equal(count(first.after.items, c), 0, `${c} must not be minted from untrusted PUT`);
      assert.equal(count(first.reconciled.clamped.items, c), 20, `${c} clamped with 0 budget`);
    }
    const ledgerSrc = readFileSync(join(SITE_DIR, 'src', 'Ledger.php'), 'utf8');
    assert.match(ledgerSrc, /LedgerMath::POPPER_CLASSES/);
    assert.match(ledgerSrc, /LedgerMath::holdings\(\$prev, \$this->economy\)/);
  });

  it('one popper rolled from its Paper, Sparkly and Element stands with no budget', () => {
    const marked = { ...START, mark: { 'seed:confetti_popper_red': 1 } };
    const r = check({ items: { paper: 3, sparkly: 3, element_red: 200 }, currants: 0 }, marked, { paper: 1, sparkly: 1, element_red: 100, confetti_popper_red: 2 }, 0);
    assert.deepEqual(Object.keys(r.reconciled.clamped.items), []);
    assert.equal(count(r.after.items, 'confetti_popper_red'), 2);
  });

  it('Bubbly shaken from Bunch of Grapes and Tiny Bubble stands with no budget (#2173)', () => {
    const marked = { ...START, mark: { 'seed:bubbly': 1 } };
    const r = check({ items: { bunch_of_grapes: 5, tiny_bubble: 5 }, currants: 0 }, marked, { bunch_of_grapes: 2, tiny_bubble: 2, bubbly: 3 }, 0);
    assert.deepEqual(Object.keys(r.reconciled.clamped.items), []);
    assert.equal(count(r.after.items, BUBBLY), 3);
  });
});

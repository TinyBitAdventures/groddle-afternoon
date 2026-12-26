/**
 * I465: Break down on the Test Tube's compounds. A tenth of every Element is lost, so nothing can be made and
 * broken for a profit, at any count; the game and the site do the same sums.
 *
 * Run: GRODDLE_SITE_DIR=<site> node --test tests/break-compounds-i465.test.js
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { RECIPE_CATALOG, loadRecipeCatalogFromFile } from '../public/js/making.js?v=e007760f';
import { breakdownOf, compoundElements, isCompound } from '../public/js/compound-breakdown.js?v=6c34f309';
import { BREAKDOWN_TEXT, makingBreakdownFeature as feature } from '../public/js/features/making-breakdown-feature.js?v=7730415c';

const recipesFile = new URL('../public/assets/content/recipes.json', import.meta.url).pathname;
const ALL = ['groddlene', 'friendly_acid', 'abbasidose', 'spriggase', 'potoxin', 'alphose', 'rubemycin', 'tiite', 'ixite', 'humbabol', 'cosmox', 'zillene', 'lemene', 'grendalinunin', 'mabon', 'diabolic_acid'];
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const recipeOf = (cls) => Object.values(RECIPE_CATALOG).find((r) => r.tool === 'test_tube' && r.outputs[0].classTsid === cls);
/** The Elements a player spent for `n` of it. */
const costOf = (cls, n) => Object.fromEntries(recipeOf(cls).inputs.map((i) => [i.classTsid, i.qty * n]));

function fakeEngine(inv, room = null) {
  const log = [];
  return {
    inv, log, pc: { imagination: 5, xp: 7, mood: 50, energy: 50 },
    query: (hook, cls, n) => (hook === 'packRoom' && room ? Math.min(n, room[cls] ?? n) : null),
    toast: (t) => log.push(['toast', t]),
    achievement: (...a) => log.push(['achievement', ...a]),
    save: () => log.push(['save']),
    setData: () => {},
  };
}

before(async () => { await loadRecipeCatalogFromFile(recipesFile); });

describe('I465 the sums', () => {
  it('knows the sixteen compounds and nothing else', () => {
    assert.deepEqual(Object.keys(compoundElements()).sort(), [...ALL].sort());
    assert.equal(isCompound('element_red'), false);
    assert.equal(isCompound('flour'), false);
    assert.equal(isCompound('toString'), false);
  });

  it('gives back what the picture of it says: 40 Humbabol, 36 Blue and 180 Shiny', () => {
    assert.deepEqual(breakdownOf('humbabol', 40), { element_blue: 36, element_shiny: 180 });
    assert.deepEqual(breakdownOf('humbabol', 1), { element_shiny: 4 });
    assert.deepEqual(breakdownOf('diabolic_acid', 1), {});
    assert.deepEqual(breakdownOf('humbabol', 0), {});
    assert.deepEqual(breakdownOf('humbabol', -5), {});
  });

  it('never gives back as much of any Element as it cost, at any count', () => {
    for (const cls of ALL) {
      for (let n = 1; n <= 1000; n += 1) {
        const back = breakdownOf(cls, n);
        for (const [el, spent] of Object.entries(costOf(cls, n))) assert.ok((back[el] || 0) < spent, `${n} ${cls}: ${el}`);
        assert.ok(sum(back) <= sum(costOf(cls, n)) * 0.9, `${n} ${cls} loses a tenth`);
      }
    }
  });

  it('counts an Abbasidose and the acid made beside it as the one lot of Elements they came from', () => {
    for (let n = 1; n <= 1000; n += 1) {
      const cost = costOf('abbasidose', n);
      const a = breakdownOf('abbasidose', n);
      const b = breakdownOf('diabolic_acid', n);
      for (const [el, spent] of Object.entries(cost)) assert.ok((a[el] || 0) + (b[el] || 0) < spent, `${n}: ${el}`);
    }
  });

  it('pays no more for a stack broken in parts than for the whole', () => {
    for (const cls of ALL) {
      for (const [x, y] of [[1, 9], [7, 7], [3, 38], [125, 125]]) {
        const whole = breakdownOf(cls, x + y);
        for (const [el, n] of Object.entries(breakdownOf(cls, x))) assert.ok(n + (breakdownOf(cls, y)[el] || 0) <= whole[el]);
      }
    }
  });
});

describe('I465 the pack verb', () => {
  it('shows only with a Test Tube, and asks how many', () => {
    assert.deepEqual(feature.packVerbs('humbabol', fakeEngine({ humbabol: 40 })), []);
    assert.deepEqual(feature.packVerbs('element_red', fakeEngine({ element_red: 40, test_tube: 1 })), []);
    const [v] = feature.packVerbs('humbabol', fakeEngine({ humbabol: 40, test_tube: 1 }), { stackCount: 40 });
    assert.equal(v.label, 'Break down');
    assert.equal(v.count.max, 40);
    assert.equal(v.tooltip, 'Needs your Test Tube. 40 Humbabol give back 36 Blue Elements and 180 Shiny Elements. At least a tenth is lost.');
    assert.equal(v.count.quote(1).tip, 'Needs your Test Tube. 1 Humbabol gives back 4 Shiny Elements. At least a tenth is lost.');
  });

  it('greys one that would leave nothing', () => {
    const e = fakeEngine({ diabolic_acid: 1, test_tube: 1 });
    const [v] = feature.packVerbs('diabolic_acid', e, { stackCount: 1 });
    assert.equal(v.enabled, false);
    assert.equal(v.reason, '1 Diabolic Acid is too little to break down. Nothing would be left.');
    feature.runPackVerb('diabolic_acid', 'breakdown:1', e);
    assert.deepEqual(e.inv, { diabolic_acid: 1, test_tube: 1 });
  });

  it('swaps them in one step, with no iMG and no badge count', () => {
    const e = fakeEngine({ humbabol: 40, test_tube: 1, bag_elemental_pouch: 1 });
    const pc = { ...e.pc };
    assert.equal(feature.runPackVerb('humbabol', 'breakdown:30', e), true);
    assert.equal(e.inv.humbabol, 10);
    assert.equal(e.inv.element_blue, 27);
    assert.equal(e.inv.element_shiny, 135);
    assert.equal(e.inv.test_tube, 1);
    assert.deepEqual(e.pc, pc);
    assert.equal(e.log.filter(([k]) => k === 'achievement').length, 0);
    assert.equal(e.log.filter(([k]) => k === 'save').length, 1);
    // Asked for more than there are: only what is there.
    feature.runPackVerb('humbabol', 'breakdown:999', e);
    assert.equal(e.inv.humbabol || 0, 0);
    assert.equal(e.inv.element_blue, 27 + 9);
    assert.equal(feature.runPackVerb('humbabol', 'breakdown:1', e), false);
  });

  it('breaks nothing when the pouches cannot hold all of it', () => {
    const inv = { humbabol: 40, test_tube: 1, bag_elemental_pouch: 1, element_shiny: 4900 };
    const e = fakeEngine({ ...inv }, { element_shiny: 100 });
    feature.runPackVerb('humbabol', 'breakdown:40', e);
    assert.deepEqual(e.inv, inv);
    assert.deepEqual(e.log, [['toast', BREAKDOWN_TEXT.noRoom]]);
    const bare = fakeEngine({ humbabol: 40, test_tube: 1 }, { element_shiny: 0, element_blue: 0 });
    assert.equal(feature.packVerbs('humbabol', bare)[0].count.quote(40).reason, BREAKDOWN_TEXT.noPouch);
  });

  it('keeps dashes out of its words', () => {
    const e = fakeEngine({ humbabol: 40, test_tube: 1 });
    const words = [...Object.values(BREAKDOWN_TEXT).map((t) => (typeof t === 'function' ? t('1 a', '2 b') : t)), feature.packVerbs('humbabol', e)[0].tooltip];
    for (const w of words) assert.doesNotMatch(w, /[–—]/);
  });
});

describe('I465 the site', { skip: skipWithoutSite || !HAS_PHP }, () => {
  /** Runs many saves through LedgerMath::check in one PHP. */
  function check(jobs) {
    const code = `
      foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR || '')} . "/src/$c.php";
      use Groddle\\Minn\\{Economy, LedgerMath};
      $e = Economy::shared();
      $out = [];
      foreach (json_decode(stream_get_contents(STDIN), true) as [$ledger, $inv, $budget, $credited]) {
        $save = ['playerState' => json_encode(['version' => 7, 'inventory' => $inv, 'player' => ['currants' => 0, 'xp' => 5000, 'level' => 5], 'systems' => ['quests' => ['completed' => []], 'achievements' => ['unlocked' => []], 'features' => []]])];
        $r = LedgerMath::check(['items' => $ledger, 'currants' => 0], $credited, [], $save, (float) $budget, 50000.0, $e, null, fn (): int => 0, 1765000000);
        $out[] = ['after' => $r['after']['items'], 'clamped' => $r['reconciled']['clamped']['items'], 'rows' => $r['rows'], 'budget' => $r['reconciled']['budget'] ?? null];
      }
      echo json_encode($out);`;
    return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify(jobs), maxBuffer: 1 << 28 })));
  }
  const credited = { base: { base: 1 }, level: { level: 5 }, mark: { base: 1, base905: 1, books: 1 }, builtn: { base: 1 } };

  it('holds the same Elements for a compound as the game', () => {
    const code = `foreach (['Economy', 'LedgerMath'] as $c) require ${JSON.stringify(SITE_DIR || '')} . "/src/$c.php";
      $o = []; foreach (json_decode(stream_get_contents(STDIN), true) as $c) $o[$c] = Groddle\\Minn\\LedgerMath::compoundElements($c, Groddle\\Minn\\Economy::shared()); echo json_encode($o);`;
    const php = JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify([...ALL, 'flour', 'element_red']) })));
    for (const cls of ALL) assert.deepEqual(php[cls], { ...compoundElements()[cls] }, cls);
    assert.deepEqual([php.flour, php.element_red], [[], []]);
  });

  it('lets every honest break stand with an empty budget, and no Element more', () => {
    const jobs = [];
    const say = [];
    for (const cls of ALL) {
      for (const n of [...Array.from({ length: 31 }, (_, i) => i + 1), 99, 250, 1777]) {
        const back = breakdownOf(cls, n);
        if (!sum(back)) continue;
        jobs.push([{ [cls]: n, test_tube: 1 }, { test_tube: 1, ...back }, 0, credited]);
        say.push([cls, n, back, false]);
        const el = Object.keys(back)[0];
        jobs.push([{ [cls]: n, test_tube: 1 }, { test_tube: 1, ...back, [el]: back[el] + 1 }, 0, credited]);
        say.push([cls, n, back, true]);
      }
    }
    const got = check(jobs);
    got.forEach((r, i) => {
      const [cls, n, back, greedy] = say[i];
      const kept = Object.fromEntries(Object.entries(r.after).filter(([c, k]) => k && c.startsWith('element_')));
      if (!greedy) {
        assert.deepEqual(kept, back, `${n} ${cls}`);
        assert.equal(sum(r.clamped), 0, `${n} ${cls} clamped nothing`);
      } else {
        // The loss of the compound may fund a few Elements at what a vendor pays, as any loss does; never the whole cost.
        assert.ok(sum(kept) <= sum(back) + 1, `${n} ${cls}`);
      }
    });
  });

  it('takes several compounds broken in one save, and one broken then made into another', () => {
    const add = (...rows) => rows.reduce((o, r) => { for (const [k, v] of Object.entries(r)) o[k] = (o[k] || 0) + v; return o; }, {});
    const mix = add(breakdownOf('abbasidose', 14), breakdownOf('diabolic_acid', 14), breakdownOf('mabon', 7), breakdownOf('humbabol', 23));
    const re = add(breakdownOf('mabon', 40)); // 252 of each; then 30 Humbabol made
    re.element_blue -= 30; re.element_shiny -= 150;
    const [a, b, c] = check([
      [{ abbasidose: 14, diabolic_acid: 14, mabon: 7, humbabol: 23 }, mix, 0, credited],
      [{ mabon: 40 }, { ...re, humbabol: 30 }, 0, credited],
      // The day's transform surplus spent: breaking still stands, it is never a gain.
      [{ mabon: 250 }, breakdownOf('mabon', 250), 0, { ...credited, xfday: { surplus: 20000 } }],
    ]);
    assert.equal(sum(a.clamped), 0);
    assert.equal(sum(b.clamped), 0, JSON.stringify(b));
    assert.equal(sum(c.clamped), 0);
  });

  it('gives nothing for Elements with no compound gone', () => {
    const [r] = check([[{ humbabol: 40 }, { humbabol: 40, element_shiny: 180 }, 0, credited]]);
    assert.equal(r.after.element_shiny || 0, 0);
  });
});

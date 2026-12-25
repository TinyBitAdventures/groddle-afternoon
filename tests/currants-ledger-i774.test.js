import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { itemIcon } from '../public/js/inventory.js?v=f2b875a0';
import { applyRewards } from '../public/js/quests.js?v=9ddec34b';
import { creditQuoinStat } from '../public/js/quoins.js?v=b62bc1e6';
import { SUBWAY_RIDE, payFare } from '../public/js/subway.js?v=a5efa28d';

// The game's own copy of the ledger (its cache key makes it another module), so what the rules note lands in it.
const KEYED = /currants-ledger\.js\?v=\w+/.exec(readFileSync(new URL('../public/js/features/currants-ledger-feature.js', import.meta.url), 'utf8'))[0];
const {
  CURRANTS_KINDS, CURRANTS_LEDGER_DAYS, CURRANTS_LEDGER_ROWS, bindCurrants, currantsByKind, currantsRows, currantsTotals, historyRows, noteCurrants,
  restoreCurrantsLedger, saveCurrantsLedger, syncCurrants,
} = await import(`../public/js/${KEYED}`);

const PUBLIC = new URL('../public/', import.meta.url).pathname;
const NOW = new Date(2026, 11, 24, 12, 0).getTime();
const DAY = 86400000;
/** A fresh ledger on a purse. */
function start(currants, now = NOW) {
  const pc = { currants };
  bindCurrants(pc);
  restoreCurrantsLedger(undefined, now);
  syncCurrants(now);
  return pc;
}
const net = (now = NOW) => currantsTotals(currantsRows(now)).net;

test('a noted change is written once, and the ledger adds up to the purse', () => {
  const pc = start(1000);
  pc.currants -= 60;
  noteCurrants(pc, -60, 'vendor', { c: 'olive_oil', n: 10, p: 'Groceries Vendor' }, NOW);
  syncCurrants(NOW);
  const rows = currantsRows(NOW);
  assert.equal(rows.length, 1);
  assert.deepEqual({ k: rows[0].k, a: rows[0].a, c: rows[0].c, n: rows[0].n, p: rows[0].p }, { k: 'vendor', a: -60, c: 'olive_oil', n: 10, p: 'Groceries Vendor' });
  assert.equal(net(), pc.currants - 1000);
});

test('a change nobody noted goes under Everything else', () => {
  const pc = start(1000);
  pc.currants += 35;
  syncCurrants(NOW);
  assert.deepEqual(currantsRows(NOW).map((r) => [r.k, r.a]), [['other', 35]]);
});

test('same thing, place and day is one line; another day is another', () => {
  const pc = start(1000);
  for (const t of [NOW, NOW + 60000, NOW + DAY]) { pc.currants -= 25; noteCurrants(pc, -25, 'vendor', { c: 'seed_corn', n: 1, p: 'Shop' }, t); }
  assert.deepEqual(currantsRows(NOW + DAY).map((r) => [r.day, r.a, r.n]), [[0, -25, 1], [1, -50, 2]]);
});

test('a refund takes its line back out', () => {
  const pc = start(1000);
  assert.equal(payFare(pc), true);
  assert.equal(payFare(pc), true);
  pc.currants += 50;
  noteCurrants(pc, 50, 'travel', { ...SUBWAY_RIDE, back: true });
  assert.deepEqual(currantsRows().map((r) => [r.a, r.n]), [[-50, 1]]);
  pc.currants += 50;
  noteCurrants(pc, 50, 'travel', { ...SUBWAY_RIDE, back: true });
  assert.equal(currantsRows().length, 0);
});

test('notes for another purse, and before the first look, are not kept', () => {
  const pc = start(1000);
  noteCurrants({ currants: 5 }, 500, 'gift');
  assert.equal(currantsRows(NOW).length, 0);
  restoreCurrantsLedger(undefined, NOW);
  noteCurrants(pc, 100, 'gift', {}, NOW);
  syncCurrants(NOW);
  assert.equal(currantsRows(NOW).length, 0);
});

test('a save round trip keeps the rows, and a purse the site moved in between reads as away', () => {
  const pc = start(1000);
  pc.currants += 200;
  noteCurrants(pc, 200, 'quest', { l: 'Quest: A Test' }, NOW);
  const slice = JSON.parse(JSON.stringify(saveCurrantsLedger(NOW)));
  assert.deepEqual(JSON.parse(JSON.stringify(saveCurrantsLedger(NOW + 5000))), slice, 'nothing changed, so the save text does not');
  restoreCurrantsLedger(slice, NOW);
  syncCurrants(NOW);
  assert.equal(currantsRows(NOW).length, 1);
  restoreCurrantsLedger(slice, NOW);
  pc.currants += 40;
  syncCurrants(NOW);
  assert.deepEqual(currantsRows(NOW).map((r) => [r.k, r.a]).sort(), [['away', 40], ['quest', 200]]);
});

test('a broken or hostile slice is cleaned', () => {
  start(10);
  restoreCurrantsLedger({ v: 1, on: 'yes', since: NOW - DAY, purse: 10, rows: [null, [NOW / 60000, 'nope', -5, '<b>', 1, 'x'.repeat(500), ''], [0, 'vendor', 5], [NOW / 60000, 'vendor', 'NaN']] }, NOW);
  const rows = currantsRows(NOW);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].k, 'other');
  assert.equal(rows[0].c, '');
  assert.equal(rows[0].l.length, 80);
  assert.equal(saveCurrantsLedger(NOW).on, false);
});

test('rows go after 14 days, and a very busy save stays small without losing the sums', () => {
  const pc = start(1000000);
  for (let d = 0; d < 20; d += 1) { pc.currants -= 10; noteCurrants(pc, -10, 'vendor', { c: 'plank', n: 1 }, NOW + d * DAY); }
  assert.equal(currantsRows(NOW + 19 * DAY).length, CURRANTS_LEDGER_DAYS);
  const big = start(1000000);
  for (let i = 0; i < 900; i += 1) { big.currants -= 1; noteCurrants(big, -1, 'vendor', { l: `Thing ${i}` }, NOW - (i < 600 ? DAY : 0)); }
  const slice = saveCurrantsLedger(NOW);
  assert.ok(slice.rows.length <= CURRANTS_LEDGER_ROWS);
  assert.equal(net(), -900);
});

test('quoins and rewards note themselves', () => {
  const pc = start(0);
  creditQuoinStat(pc, 'currants', 30);
  creditQuoinStat(pc, 'currants', 20);
  applyRewards(pc, { currants: 100 }, { why: 'Badge: Test' });
  syncCurrants();
  assert.deepEqual(currantsRows().map((r) => [r.k, r.a, r.l]).sort(), [['quest', 100, 'Badge: Test'], ['quoin', 50, '']]);
  assert.deepEqual(currantsByKind(currantsRows(), 'in').map((k) => k.k), ['quest', 'quoin']);
});

test("the site's rows are only the days before the ledger began", () => {
  const rows = historyRows([{ at: NOW - DAY, k: 'auction', a: -1450, c: 'girder', n: 1, l: '' }, { at: NOW + 1, k: 'mail', a: 5 }, { at: NOW - DAY, k: 'mail', a: 0 }, 'x'], NOW);
  assert.deepEqual(rows, [{ at: NOW - DAY, k: 'auction', a: -1450, c: 'girder', n: 1, l: '', p: '' }]);
});

test('every kind has two headings and a picture that exists', () => {
  for (const [k, [out, inn, icon]] of Object.entries(CURRANTS_KINDS)) {
    assert.ok(out && inn, k);
    assert.ok(readFileSync(join(PUBLIC, itemIcon(icon).split('?')[0])).length > 100, `${k}: ${icon}`);
  }
});

/** Sets the purse for a demo or a check; what it changes goes under Everything else, and only there. */
const QA = [
  /pc\.currants = Math\.max\((?:Number\()?(?:engine\.)?pc\.currants/, /pc\.currants = (?:1_|999_|\d|currants;|40000|STEWARD_FEE)/, /pc\.currants = CHEAP_BAG_PRICE \* /, /^ {2}engine\.pc\.currants = \(engine\.pc\.currants \|\| 0\) \+ currants;$/,
  /pc\.currants = Math\.max\(0, Math\.floor\(Number\((?:currants|purseQA|purse|purseParam)\)/,
];
test('every place that changes the purse says why, beside the change', () => {
  const files = ['game.js', ...readdirSync(join(PUBLIC, 'js'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`)];
  const missing = [];
  for (const file of files) {
    const lines = readFileSync(join(PUBLIC, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (!/\b(?:pc|player)\.currants (?:[+-]?=) /.test(line) || /^\s*(?:\/\/|\*)/.test(line) || QA.some((re) => re.test(line))) return;
      if (!/noteCurrants\(|noteVendor\(/.test(lines.slice(i, i + 6).join('\n'))) missing.push(`${file}:${i + 1} ${line.trim()}`);
    });
  }
  // js/vendor.js is noted by its caller, which knows the vendor's name (game.js noteVendor).
  assert.deepEqual(missing.filter((m) => !m.startsWith('js/vendor.js:')), []);
  const game = readFileSync(join(PUBLIC, 'game.js'), 'utf8');
  assert.equal(game.match(/(?<!function )\bvendor(?:Buy|Sell)\(pc/g).length, game.match(/noteVendor\(vendor(?:Buy|Sell)\(pc/g).length);
});

/**
 * The Contribute page (/contribute/, Austin 2026-11-03): a Minn page made once
 * by tools/contribute/to-minn.mjs, with two theme blocks drawn by the site's
 * src/Contribute.php from public/contribute/data.json
 * (tools/contribute/build-data.mjs, from ledger.json; since 2026-12-03 the
 * ledger itself is the site's database once imported, data.json its seed and
 * fallback: tests/contribute-ledger-db.test.js): the street
 * with Pot's shrine, whose Support opens the support page or GitHub Sponsors, and the open ledger,
 * worked out on the day the page is read. The PHP's arithmetic is held to the
 * builder's ledgerTotals here, on fixed dates, price changes included (a cost's
 * `amounts`, Austin 2026-12-03: AI tokens went from $50 to $100 a month in
 * December, and each cost's row opens on its charges), a cost added later
 * (charged from its first price's day) and a cost that ended (`ends`: not
 * charged on that day or after), both made in the console's Contribute tab.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { chargeDay, charges, contributeData, ledgerTotals, parseDate, toCents } from '../tools/contribute/build-data.mjs';
import { BANDS, EMAIL, SPONSORS, contributeContent } from '../tools/contribute/to-minn.mjs';
import { servedByMinn } from './minn-served.js';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';

const root = join(import.meta.dirname, '..');
const data = JSON.parse(readFileSync(join(root, 'public/contribute/data.json'), 'utf8'));
const ledger = JSON.parse(readFileSync(join(root, 'tools/contribute/ledger.json'), 'utf8'));

let php = true;
try { execFileSync(PHP, ['-v'], { stdio: 'ignore' }); } catch { php = false; }
const skipPhp = skipWithoutSite || (php ? false : 'no php on PATH');

/**
 * Runs the site's Contribute class under plain PHP (no engine): a stand-in for
 * the two Minn\Html helpers it draws with, then `body` with $d the data.
 */
function runPhp(d, body) {
  const dir = mkdtempSync(join(tmpdir(), 'contribute-'));
  try {
    writeFileSync(join(dir, 'data.json'), JSON.stringify(d));
    writeFileSync(join(dir, 'run.php'), `<?php
namespace Minn { if (!class_exists('Minn\\\\Html')) { final class Html {
  public static function esc($s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
  public static function attr($s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
  public static function split(string $s): array { return preg_split('/(<[^>]*>)/', $s, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY); }
} } }
namespace {
require ${JSON.stringify(sitePath('src/Inline.php'))};
require ${JSON.stringify(sitePath('src/Contribute.php'))};
use Groddle\\Minn\\Contribute;
$d = json_decode(file_get_contents(${JSON.stringify(join(dir, 'data.json'))}), true);
${body}
}
`);
    return execFileSync(PHP, [join(dir, 'run.php')], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Data with gifts, a month-end start and price changes (one between charge days, one on an anniversary), for the arithmetic's edges. */
const EDGES = {
  ...data,
  start: '2026-01-31',
  costs: [
    { id: 'monthly', name: 'Monthly', every: 'month', amounts: [{ from: '2026-01-31', cents: 1250 }, { from: '2026-03-15', cents: 1400 }, { from: '2027-01-31', cents: 0 }] },
    { id: 'yearly', name: 'Yearly', every: 'year', amounts: [{ from: '2025-06-01', cents: 999 }, { from: '2027-01-31', cents: 1500 }] },
    // Added later (the console's Add a cost): charged from its first price's day, on the ledger's charge days.
    { id: 'late', name: 'Late', every: 'month', amounts: [{ from: '2026-06-10', cents: 300 }] },
    // Ended (the console's End): not charged on that day or after.
    { id: 'gone', name: 'Gone', every: 'month', amounts: [{ from: '2026-01-31', cents: 400 }], ends: '2026-03-31' },
    { id: 'gone-yearly', name: 'Gone yearly', every: 'year', amounts: [{ from: '2026-01-31', cents: 2000 }], ends: '2028-01-31' },
  ],
  in: [
    { date: '2026-02-01', source: 'GitHub Sponsors', cents: 500 },
    { date: '2026-03-10', source: 'GitHub Sponsors', cents: 2550 },
  ],
};
const DAYS = ['2026-10-31', '2026-11-01', '2026-11-03', '2026-11-30', '2026-12-01', '2027-03-15', '2027-10-31', '2027-11-01', '2028-02-29'];
/** data.json as written before price histories (one cents a cost): the site still draws it. */
const LEGACY = { ...data, costs: data.costs.map(({ amounts, ...c }) => ({ ...c, cents: amounts.at(-1).cents })) };
const EDGE_DAYS = ['2026-01-30', '2026-01-31', '2026-02-27', '2026-02-28', '2026-03-09', '2026-03-10', '2026-03-31', '2027-01-30', '2027-01-31', '2028-02-29'];

describe('the Contribute page data (tools/contribute/build-data.mjs)', () => {
  it('is current: data.json is what the builder writes from ledger.json', () => {
    execFileSync(process.execPath, [join(root, 'tools/contribute/build-data.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('holds the ledger Austin set out: from 1 November 2026, the domain yearly and three monthly costs, money in by hand', () => {
    assert.equal(ledger.start, '2026-11-01');
    assert.equal(ledger.sponsors, SPONSORS);
    const from = (cents) => [{ from: '2026-11-01', cents }];
    assert.deepEqual(data.costs.map((c) => [c.id, c.every, c.amounts]), [['domain', 'year', from(1000)], ['server', 'month', from(600)], ['hosting', 'month', from(2000)], ['ai', 'month', [{ from: '2026-11-01', cents: 5000 }, { from: '2026-12-01', cents: 10000 }]]]);
    assert.deepEqual(ledger.in.slice(-2), [{ date: '2026-12-01', source: 'GitHub Sponsors (one time)', amount: 27 }, { date: '2026-12-03', source: 'GitHub Sponsors (one time)', amount: 20 }]);
    assert.ok(ledger.in.every((e) => /^GitHub Sponsors( \((one time|upgrade)\))?$/.test(e.source)), 'money in names where it came from, never who');
    assert.ok(Array.isArray(ledger.in), 'money in is a list kept by hand');
    assert.equal(data.shrine.name, 'Pot');
    for (const key of ['sheet', 'sheet3x']) assert.ok(existsSync(join(root, 'public', data.shrine[key])), key);
  });

  it('charges a monthly cost on the start day of each month and a yearly one on each anniversary', () => {
    const t = (iso) => ledgerTotals(data, iso);
    assert.equal(t('2026-10-31').out, 0);
    assert.equal(t('2026-11-01').out, 8600, 'the first day: $76 of monthly costs and the $10 domain');
    assert.deepEqual([t('2026-11-03').out, t('2026-11-03').months], [8600, 1]);
    assert.deepEqual([t('2026-11-30').out, t('2026-12-01').out, t('2026-12-01').months], [8600, 21200, 2], 'December: AI tokens at $100');
    const dec3 = t('2026-12-03');
    assert.deepEqual([dec3.out, dec3.in, dec3.gifts, dec3.difference], [21200, 8700, 7, -12500], 'on 3 December 2026: $212 out, $87 in');
    const march = t('2027-03-15');
    assert.deepEqual([march.out, march.months, march.in, march.difference], [59000, 5, 8700, -50300], 'three $5 gifts by GitHub Sponsors (14, 15 and 18 November 2026), a one-time $10 on 19 November, a $15 upgrade on 23 November, one-time $27 and $20 on 1 and 3 December');
    assert.deepEqual([t('2026-11-13').in, t('2026-11-14').in, t('2026-11-14').gifts], [0, 500, 1]);
    assert.deepEqual([t('2026-11-17').in, t('2026-11-17').gifts, t('2026-11-18').in, t('2026-11-18').gifts], [1000, 2, 1500, 3]);
    assert.deepEqual([t('2026-11-19').in, t('2026-11-19').gifts], [2500, 4]);
    assert.deepEqual([t('2026-11-22').in, t('2026-11-23').in, t('2026-11-23').gifts], [2500, 4000, 5]);
    assert.deepEqual(march.costs.map((c) => c.times), [1, 5, 5, 5]);
    assert.deepEqual([t('2026-11-30').in, t('2026-12-01').in, t('2026-12-02').in, t('2026-12-03').in], [4000, 6700, 6700, 8700]);
    assert.deepEqual([t('2027-10-31').out, t('2027-11-01').out], [147200, 160800], 'the domain renews on the anniversary');
    // A start on the 31st: a short month is charged on its last day, a leap day's anniversary on 28 February.
    const s = parseDate('2026-01-31');
    assert.deepEqual(['2026-01-30', '2026-01-31', '2026-02-27', '2026-02-28', '2026-03-30', '2026-03-31'].map((iso) => charges(s, 'month', parseDate(iso))), [0, 1, 1, 2, 2, 3]);
    const leap = parseDate('2028-02-29');
    assert.deepEqual(['2029-02-27', '2029-02-28', '2032-02-28', '2032-02-29'].map((iso) => charges(leap, 'year', parseDate(iso))), [1, 2, 4, 5]);
    // Money in counts from the day it came.
    assert.deepEqual([ledgerTotals(EDGES, '2026-03-09').in, ledgerTotals(EDGES, '2026-03-10').in, ledgerTotals(EDGES, '2026-03-10').gifts], [500, 3050, 2]);
  });

  it('charges each time the price in effect that day: AI tokens $50 in November, $100 from December, the domain yearly', () => {
    const ai = (iso) => ledgerTotals(data, iso).costs.find((c) => c.id === 'ai');
    assert.deepEqual(ai('2026-11-30'), { id: 'ai', times: 1, cents: 5000, now: 5000, charges: [{ date: '2026-11-01', cents: 5000 }] });
    assert.deepEqual(ai('2026-12-01'), { id: 'ai', times: 2, cents: 15000, now: 10000, charges: [{ date: '2026-11-01', cents: 5000 }, { date: '2026-12-01', cents: 10000 }] });
    assert.deepEqual(ai('2027-01-01').charges.map((x) => x.date), ['2026-11-01', '2026-12-01', '2027-01-01']);
    const domain = ledgerTotals(data, '2027-11-01').costs[0];
    assert.deepEqual([domain.times, domain.cents, domain.charges], [2, 2000, [{ date: '2026-11-01', cents: 1000 }, { date: '2027-11-01', cents: 1000 }]]);
    assert.equal(ledgerTotals(data, '2026-10-31').costs[3].now, 5000, 'before the start, the first price');
    // A price change between charge days takes the next charge; one on an anniversary takes that day's charge.
    const e = (iso) => ledgerTotals(EDGES, iso).costs;
    assert.deepEqual(e('2026-03-31')[0].charges.map((x) => x.cents), [1250, 1250, 1400]);
    assert.deepEqual([e('2026-03-14')[0].now, e('2026-03-15')[0].now], [1250, 1400]);
    assert.deepEqual([e('2027-01-30')[1].charges, e('2027-01-31')[1].charges.at(-1)], [[{ date: '2026-01-31', cents: 999 }], { date: '2027-01-31', cents: 1500 }]);
    assert.deepEqual([e('2027-01-31')[0].charges.at(-1), e('2027-01-31')[0].now], [{ date: '2027-01-31', cents: 0 }, 0], 'a price of nothing is charged as nothing');
    assert.deepEqual([chargeDay(parseDate('2026-01-31'), 'month', 1), chargeDay(parseDate('2026-01-31'), 'month', 11), chargeDay(parseDate('2028-02-29'), 'year', 1)], [{ y: 2026, m: 2, d: 28 }, { y: 2026, m: 12, d: 31 }, { y: 2029, m: 2, d: 28 }]);
    // A cost added later is charged from its first price's day; an ended one stops on its end day.
    assert.deepEqual(e('2026-06-29')[2], { id: 'late', times: 0, cents: 0, now: 300, charges: [] });
    assert.deepEqual(e('2026-08-31')[2].charges, [{ date: '2026-06-30', cents: 300 }, { date: '2026-07-31', cents: 300 }, { date: '2026-08-31', cents: 300 }]);
    assert.deepEqual(e('2027-01-31')[3].charges.map((x) => x.date), ['2026-01-31', '2026-02-28'], 'not on 31 March, its end day, or after');
    assert.deepEqual([e('2028-01-30')[4].times, e('2028-02-29')[4].times, e('2028-02-29')[4].cents], [2, 2, 4000]);
    // Every charge listed adds up to the cost's total, and the totals to money out.
    for (const iso of [...DAYS, '2026-12-03']) {
      const t = ledgerTotals(data, iso);
      for (const c of t.costs) assert.equal(c.charges.reduce((n, x) => n + x.cents, 0), c.cents);
      assert.equal(t.costs.reduce((n, c) => n + c.cents, 0), t.out);
    }
  });

  it('refuses a ledger it cannot draw honestly', () => {
    const bad = (change) => () => contributeData({ ...ledger, ...change });
    assert.throws(bad({ start: '2026-02-30' }), /start/);
    assert.throws(bad({ costs: [{ id: 'x', name: 'X', amount: 5, every: 'week' }] }), /every/);
    assert.throws(bad({ costs: [{ id: 'x', name: 'X', amount: 0, every: 'month' }] }), /amount/);
    assert.throws(bad({ in: [{ date: '2026-10-01', amount: 5, source: 'GitHub Sponsors' }] }), /on or after/);
    assert.throws(bad({ in: [{ date: '2026-11-10', amount: 5, source: '' }] }), /source/);
    const ai = (amounts, more = {}) => bad({ costs: [{ id: 'ai', name: 'AI tokens', every: 'month', amounts, ...more }] });
    assert.throws(ai([{ from: '2026-11-02', amount: 50 }]), /first price must start on or before 2026-11-01/);
    assert.throws(ai([{ from: '2026-11-01', amount: 50 }, { from: '2026-11-01', amount: 100 }]), /date order/);
    assert.throws(ai([{ from: '2026-11-01', amount: 50 }, { from: '2026-12-01', amount: 100 }, { from: '2026-11-15', amount: 60 }]), /date order/);
    assert.throws(ai([{ from: '2026-11-01', amount: 50 }, { from: '2026-12-32', amount: 100 }]), /from is a YYYY-MM-DD date/);
    assert.throws(ai([{ from: '2026-11-01', amount: -1 }]), /zero or more/);
    assert.throws(ai([]), /amounts/);
    assert.throws(ai([{ from: '2026-11-01', amount: 50 }], { amount: 50 }), /not both/);
    assert.throws(bad({ costs: [{ id: 'ai', name: 'AI tokens', every: 'month' }] }), /an amount, or amounts/);
    assert.throws(bad({ costs: [{ id: 'x', name: 'X', amount: 5, every: 'month', ends: '2026-11-01' }] }), /ends is a YYYY-MM-DD date after 2026-11-01/);
    assert.throws(bad({ costs: [{ id: 'x', name: 'X', amount: 5, every: 'month', ends: '2027-02-30' }] }), /ends/);
    assert.deepEqual(contributeData({ ...ledger, costs: [{ id: 'x', name: 'X', amount: 5, every: 'month', ends: '2027-01-01' }] }).costs[0], { id: 'x', name: 'X', every: 'month', amounts: [{ from: '2026-11-01', cents: 500 }], ends: '2027-01-01' });
    assert.deepEqual(contributeData({ ...ledger, costs: [{ id: 'ai', name: 'AI tokens', every: 'month', amounts: [{ from: '2026-10-01', amount: 50 }, { from: '2027-01-01', amount: 0 }] }] }).costs[0].amounts, [{ from: '2026-10-01', cents: 5000 }, { from: '2027-01-01', cents: 0 }]);
    assert.throws(() => toCents(1.005, 'x'), /two decimals/);
    assert.throws(() => toCents('5', 'x'), /amount/);
    assert.equal(toCents(5.5, 'x'), 550);
    assert.deepEqual(contributeData({ ...ledger, in: [{ date: '2026-12-02', amount: 25, source: 'GitHub Sponsors' }, { date: '2026-11-20', amount: 5, source: 'GitHub Sponsors' }] }).in.map((e) => e.date), ['2026-11-20', '2026-12-02']);
  });
});

describe('the site draws the ledger and the shrine (groddle-afternoon-site src/Contribute.php)', () => {
  it('works out the same totals as the builder on every day tried', { skip: skipPhp }, () => {
    for (const [d, days] of [[data, [...DAYS, '2026-12-03']], [EDGES, EDGE_DAYS], [LEGACY, DAYS]]) {
      const out = runPhp(d, `foreach (${JSON.stringify(days)} as $day) echo json_encode(Contribute::totals($d, $day)), "\\n";`).trim().split('\n').map((l) => JSON.parse(l));
      assert.deepEqual(out, days.map((day) => ledgerTotals(d, day)));
    }
  });

  it('the first supporter, and support that covers it all, have words of their own', { skip: skipPhp }, () => {
    const out = runPhp(data, "echo Contribute::tiles(['people' => 0, 'cents' => 0], 12600, 1000), '\n---\n', Contribute::tiles(['people' => 30, 'cents' => 15000], 12600, 0);").split('---');
    assert.match(out[0], /You could be the first/);
    assert.match(out[0], /aria-valuenow="0"><\/div>/);
    assert.match(out[0], /a month, and \$10 a year/);
    assert.match(out[1], /Monthly support covers what the game costs each month\. Thank you!/);
    assert.match(out[1], /width:100%/);
  });

  it('draws the ledger for a fixed day: totals, each cost, nothing in yet, then the first gift', { skip: skipPhp }, () => {
    // Nothing in: the ledger as it stood before its first gift.
    const html = runPhp({ ...data, in: [] }, `echo Contribute::ledger($d, '2027-03-15', 'Updated automatically each month. Money in is added by hand when it arrives.', ['people' => 4, 'cents' => 2000]);`);
    const num = (label) => html.match(new RegExp(`<p class="tile-label">${label}</p><div class="tile-num">([^<]+)</div>`))?.[1];
    // Austin 2026-12-27: it opens with who gives every month and what that comes to, never with what is left over.
    assert.equal(num('Monthly supporters'), '4');
    assert.equal(num('Monthly support'), '$20');
    assert.equal(num('What it costs'), '$126');
    assert.match(html, /Monthly support covers \$20 of the \$126 the game costs each month\./);
    assert.match(html, /role="meter"[^>]*aria-valuenow="15"><span style="width:15%">/);
    assert.doesNotMatch(html, /Difference|More in than out|More out than in|all time<\/p>|Months counted/);
    // Each cost's name opens on its charges, without a script: one line a charge, then their total.
    assert.match(html, /<th scope="row"><details class="ct-hist"><summary><span class="ct-name">Domain \(groddleafternoon\.com\)<\/span><span class="ct-every">Every year, on 1 November<\/span><\/summary><div class="ct-hist-body"><ul class="ct-charges" aria-label="Charges for Domain \(groddleafternoon\.com\)"><li><time datetime="2026-11-01">Nov 2026<\/time> <span class="ct-num">\$10<\/span><\/li><\/ul><p class="ct-hist-total">Total so far <span class="ct-num">\$10<\/span><\/p><\/div><\/details><\/th><td class="ct-when">Every year, on 1 November<\/td><td class="ct-num ct-each">\$10<\/td><td class="ct-num ct-times">1<\/td><td class="ct-num">\$10<\/td>/);
    const aiLines = ['Nov 2026', '$50', 'Dec 2026', '$100', 'Jan 2027', '$100', 'Feb 2027', '$100', 'Mar 2027', '$100'];
    const aiList = aiLines.reduce((acc, v, i) => (i % 2 ? acc + `</time> <span class="ct-num">\\${v}</span></li>` : acc + `<li><time datetime="[0-9-]+">${v}`), '');
    assert.match(html, new RegExp(`<summary><span class="ct-name">AI tokens</span><span class="ct-every">Every month, on the 1st</span></summary><div class="ct-hist-body"><ul class="ct-charges" aria-label="Charges for AI tokens">${aiList}</ul><p class="ct-hist-total">Total so far <span class="ct-num">\\$450</span></p></div></details></th>`));
    // The price now, and what it was until it changed.
    assert.match(html, /<td class="ct-when">Every month, on the 1st<\/td><td class="ct-num ct-each">\$100<span class="ct-was">was \$50 until Nov 2026<\/span><\/td><td class="ct-num ct-times">5<\/td><td class="ct-num">\$450<\/td><\/tr>/);
    assert.equal(html.match(/class="ct-was"/g).length, 1, 'only the cost whose price changed says so');
    assert.match(html, /<th scope="row">Money out<span class="ct-every">\$126 a month and \$10 a year<\/span><\/th><td class="ct-when">\$126 a month and \$10 a year<\/td><td><\/td><td class="ct-times"><\/td><td class="ct-num">\$590<\/td>/);
    const november = runPhp(data, `echo Contribute::ledger($d, '2026-11-30', '');`);
    assert.doesNotMatch(november, /ct-was/, 'in November AI tokens has had one price');
    assert.match(november, /<td class="ct-num ct-each">\$50<\/td>/);
    const before = runPhp(data, `echo Contribute::ledger($d, '2026-10-31', '');`);
    assert.equal(before.match(/<p class="ct-hist-none">Not charged yet\.<\/p>/g).length, 4);
    assert.ok(runPhp(LEGACY, `echo Contribute::ledger($d, '2026-12-03', '');`).includes('<li><time datetime="2026-12-01">Dec 2026</time> <span class="ct-num">$100</span></li>'), 'data.json from before price histories still draws');
    assert.match(html, /Nothing has come in yet\./);
    assert.match(html, /As of 15 March 2027\. Updated automatically each month\. Money in is added by hand when it arrives\./);
    const real = runPhp(data, `echo Contribute::ledger($d, '2026-11-14', '');`);
    assert.match(real, /<td class="ct-date"><time datetime="2026-11-14">14 Nov 2026<\/time><\/td><td>GitHub Sponsors<\/td><td class="ct-num">\$5<\/td>/);
    assert.match(real, /<tfoot><tr><th scope="row" colspan="2">Money in<\/th><td class="ct-num">\$5<\/td>/, 'what came in stays, in its own table');
    assert.doesNotMatch(real, /Monthly supporters|ct-cover/, 'the count cannot be read: no number is made up');
    const gifts = runPhp(EDGES, `echo Contribute::ledger($d, '2026-03-10', '');`);
    assert.match(gifts, /<td class="ct-date"><time datetime="2026-03-10">10 Mar 2026<\/time><\/td><td>GitHub Sponsors<\/td><td class="ct-num">\$25\.50<\/td>/);
    assert.match(gifts, /<tfoot><tr><th scope="row" colspan="2">Money in<\/th><td class="ct-num">\$30\.50<\/td>/);
    const edgeGiftsBody = gifts.match(/<table class="ct-table ct-gifts"[^>]*>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)?.[1] || '';
    const edgeGiftDates = [...edgeGiftsBody.matchAll(/datetime="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(edgeGiftDates.length, 2);
    assert.ok(edgeGiftDates[0] >= edgeGiftDates[1], 'Money in is sorted newest date first');
    assert.doesNotMatch(gifts, /id="ct-gifts-all"/, 'no View more modal when 5 or fewer payments');

    // More than 5 payments: inline table shows only the 5 newest, and a View more button opens all rows in a spreadsheet modal.
    const many = {
      ...data,
      in: [
        { date: '2026-11-14', source: 'GitHub Sponsors', cents: 500 },
        { date: '2026-11-15', source: 'GitHub Sponsors', cents: 500 },
        { date: '2026-11-18', source: 'GitHub Sponsors', cents: 500 },
        { date: '2026-11-19', source: 'GitHub Sponsors (one time)', cents: 1000 },
        { date: '2026-11-22', source: 'GitHub Sponsors', cents: 2000 },
        { date: '2026-11-25', source: 'Stripe', cents: 1500 },
        { date: '2026-11-30', source: 'Stripe (one time)', cents: 2500 },
      ],
    };
    const paged = runPhp(many, `echo Contribute::ledger($d, '2026-12-01', '');`);
    const inlineBody = paged.match(/<table class="ct-table ct-gifts"[^>]*>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)?.[1] || '';
    const inlineDates = [...inlineBody.matchAll(/datetime="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(inlineDates, ['2026-11-30', '2026-11-25', '2026-11-22', '2026-11-19', '2026-11-18'], 'inline table shows the 5 most recent entries newest-first');
    assert.match(paged, /popovertarget="ct-gifts-all">See all 7 payments<\/button>/);
    assert.match(paged, />Money in, all 7 payments<\/th><td class="ct-num">\$85</, 'the total under the 5 newest says it counts them all');
    assert.match(paged, /popovertargetaction="hide" aria-label="Close" autofocus>/, 'the keyboard starts in the window');
    const modalBody = paged.match(/<table class="ct-sheet"[^>]*>[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)?.[1] || '';
    const modalDates = [...modalBody.matchAll(/datetime="([^"]+)"/g)].map((m) => m[1]);
    assert.deepEqual(modalDates, ['2026-11-30', '2026-11-25', '2026-11-22', '2026-11-19', '2026-11-18', '2026-11-15', '2026-11-14'], 'spreadsheet modal lists all entries newest-first');
    // Running totals climb chronologically: the newest row (#7) equals the grand total ($85), the oldest (#1) the first payment ($5).
    assert.match(modalBody, /<td class="ct-sheet-rn">7<\/td><td class="ct-date"><time datetime="2026-11-30">30 Nov 2026<\/time><\/td><td>Stripe \(one time\)<\/td><td class="ct-num">\$25<\/td><td class="ct-num ct-sheet-run">\$85<\/td>/);
    assert.match(modalBody, /<td class="ct-sheet-rn">1<\/td><td class="ct-date"><time datetime="2026-11-14">14 Nov 2026<\/time><\/td><td>GitHub Sponsors<\/td><td class="ct-num">\$5<\/td><td class="ct-num ct-sheet-run">\$5<\/td>/);
  });

  it('draws the shrine as a link to Sponsors that the script turns into the game\'s verb menu', { skip: skipPhp }, () => {
    const html = runPhp(data, `$m = new ReflectionMethod(Contribute::class, 'shrine'); echo $m->invoke(null, $d, 'Click the shrine', 'Opens GitHub Sponsors in a new tab.');`);
    assert.match(html, new RegExp(`<a class="ct-shrine" id="ct-shrine" href="${SPONSORS}" target="_blank" rel="noopener" data-ct-shrine>`));
    assert.match(html, /<span class="ct-nameplate">Shrine to Pot<\/span>/);
    assert.match(html, /<div class="ct-menu" id="ct-shrine-menu" role="menu" aria-labelledby="ct-shrine-menu-title" hidden>/);
    assert.match(html, new RegExp(`<a class="ct-menu-row" role="menuitem" href="${SPONSORS}" target="_blank" rel="noopener" aria-keyshortcuts="1"><span class="ct-key" aria-hidden="true">1</span><span class="ct-label">Support</span>`));
    assert.ok(html.includes(data.shrine.description));
    const script = readFileSync(join(root, 'public/contribute/contribute.js'), 'utf8');
    for (const hook of ['[data-ct-street]', '[data-ct-shrine]', '.ct-menu', '[role="menuitem"]', '[data-ct-sr]']) assert.ok(script.includes(`'${hook}'`), hook);
    for (const hook of ['data-ct-street', 'data-ct-shrine', 'data-ct-sr']) assert.ok(html.includes(hook), hook);
    // Every picture on the street is the game's own art.
    const pictures = [...html.matchAll(/src="([^"]+)"/g), ...html.matchAll(/url\(&#039;([^&]+)&#039;\)/g)].map((m) => m[1]);
    assert.ok(pictures.length >= 10);
    for (const src of pictures) {
      assert.match(src, /^\/assets\/(decos|sprites)\//, src);
      assert.ok(existsSync(join(root, 'public', src)), src);
    }
  });

  it('styles it from the site\'s tokens, both themes, and its art from the game', { skip: skipWithoutSite }, () => {
    const css = readFileSync(sitePath('style.css'), 'utf8');
    const ours = css.slice(css.indexOf('/* The Contribute page'), css.indexOf('/* The Known gaps page') > 0 ? css.indexOf('/* The Known gaps page') : undefined); // later pages' own sections follow
    assert.ok(ours.length > 2000);
    const tokens = new Set([...readFileSync(join(root, 'public/restoration/restoration.css'), 'utf8').matchAll(/(--[a-z-]+):/g)].map((m) => m[1]));
    const local = new Set(['--u', '--x', '--b', '--w', '--fw', '--fh', '--sheet']);
    for (const [, name] of ours.matchAll(/var\((--[a-z-]+)/g)) assert.ok(tokens.has(name) || local.has(name), `${name} is a restoration.css token`);
    for (const [, url] of ours.matchAll(/url\("([^"]+)"\)/g)) assert.ok(existsSync(join(root, 'public', url)), url);
    assert.match(ours, /@media \(prefers-reduced-motion: reduce\)/);
  });
});

describe('the Contribute page (tools/contribute/to-minn.mjs)', () => {
  const content = contributeContent();

  it('is words in core blocks around its three data blocks, in the house style', { skip: skipWithoutSite }, () => {
    const names = new Set([...content.matchAll(/<!-- wp:([a-z0-9/-]+)/g)].map((m) => m[1]));
    assert.deepEqual([...names].sort(), ['groddle/contribute-credits', 'groddle/contribute-ledger', 'groddle/contribute-shrine', 'group', 'heading', 'list', 'list-item', 'paragraph']);
    const declared = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8')).blocks;
    for (const name of names) if (name.startsWith('groddle/')) assert.ok(declared.includes(name), name);
    assert.doesNotMatch(content, /\u2014/, 'no em-dashes');
    assert.doesNotMatch(content, /wp:html/);
    const bands = [...content.matchAll(/<section class="wp-block-group band[^"]*" id="([a-z]+)">/g)].map((m) => m[1]);
    assert.deepEqual(bands, BANDS.map(([id]) => id));
    for (const [, id] of content.matchAll(/<a href="#([a-z]+)">/g)) assert.ok(bands.includes(id), id);
  });

  it('points at the ways to help: the repos, playing and reporting, the address for materials, and Sponsors', () => {
    for (const repo of ['groddle-afternoon', 'groddle-afternoon-server', 'groddle-afternoon-site']) assert.ok(content.includes(`href="https://github.com/TinyBitAdventures/${repo}"`), repo);
    assert.ok(content.includes('href="/play/"') && content.includes('href="/play/online/"'));
    assert.match(content, /press R\b/);
    assert.ok(content.includes(`<a href="mailto:${EMAIL}">${EMAIL}</a>`), 'the address as a mail link and as text');
    // Sponsors is the shrine block's to draw (a line under the street without Stripe), so the words hold either way.
    assert.ok(!content.includes('GitHub Sponsors') && content.includes('<!-- wp:groddle/contribute-shrine /-->'));
    assert.match(content, /free to play and open source\. I have no plans to charge for it or to run ads\./);
    assert.match(content, /CC0/);
  });

  it('refuses to overwrite the page without --force, makes it full width, and is served by Minn over a data folder', () => {
    const src = readFileSync(join(root, 'tools/contribute/to-minn.mjs'), 'utf8');
    assert.match(src, /if \(found\[0\] && !args\.force\) \{/);
    assert.match(src, /slug: 'contribute', status: 'publish', template: 'page-wide'/);
    assert.ok(servedByMinn('/contribute/'));
    assert.ok(!existsSync(join(root, 'public/contribute/index.html')), 'no built page shadows the Minn page');
  });
});

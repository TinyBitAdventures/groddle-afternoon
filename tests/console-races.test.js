/**
 * Austin 2026-12-31: the console's Races tab (site src/AdminRaces.php, console/races.js): races, rounds of the Game
 * of Crowns and cubimal races by day and by course, from the realtime server's record, and the days before it from
 * the ledger's rows. Counts only.
 * Run: node --test tests/console-races.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { HAS_SITE, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { RACES } from '../public/js/races.js?v=060fe935';

const skip = skipWithoutSite || (!HAS_PHP && 'needs the php CLI');
const mod = HAS_SITE ? await import(pathToFileURL(sitePath('console/races.js')).href) : {};

function php(op, args) {
  const code = `require ${JSON.stringify(SITE_DIR)} . '/src/AdminRaces.php';
    $in = json_decode(stream_get_contents(STDIN), true); $a = $in['args'];
    use Groddle\\Minn\\AdminRaces;
    echo json_encode(match ($in['op']) {
      'report' => AdminRaces::report($a[0], $a[1], $a[2]),
      'credits' => AdminRaces::fromCredits($a[0], $a[1]),
      'days' => array_map(fn ($d) => AdminRaces::days($d), $a),
      'titles' => AdminRaces::TITLES,
    });`;
  return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify({ op, args }) })));
}
const NOW = Date.UTC(2026, 11, 31, 15) / 1000;

test('every course a ticket can open has its name', { skip }, () => {
  const titles = php('titles', []);
  for (const r of Object.values(RACES)) assert.equal(titles[r.id], r.title);
  assert.equal(titles.hogtie_piggy, 'The Great Hog Haul');
});

test('the server\'s record is passed on as counts, and nothing else of it', { skip }, () => {
  const out = php('report', [{ status: 'ok', since: '2026-12-30', rows: [
    { day: '2026-12-31', kind: 'race', course: 'canyon_run', won: 3, off: 1, nobody: 2, asked: 1, far: 1, name: 'Somebody' },
    { day: 'x', kind: 'race', course: 'canyon_run', won: 9 },
    { day: '2026-12-31', kind: 'chat', course: 'canyon_run', won: 9 },
  ] }, 30, NOW]);
  assert.equal(out.record, true);
  assert.equal(out.since, '2026-12-30');
  assert.deepEqual(out.rows, [{ day: '2026-12-31', kind: 'race', course: 'canyon_run', title: 'Canyon Run', won: 3, off: 1, nobody: 2, asked: 1, far: 1 }]);
  for (const bad of [null, { status: 'bad', http: 404 }, { status: 'ok', since: 'never', rows: [] }]) {
    const none = php('report', [bad, 7, NOW]);
    assert.equal(none.record, false, 'an older server, or none');
    assert.deepEqual(none.rows, []);
  }
  assert.deepEqual(php('days', ['7', '90', '91', '0', 'x', null]), [7, 90, 30, 30, 30, 30]);
});

test('older days are read from the ledger: tickets spent, tickets sent back, wins paid', { skip }, () => {
  const at = '2026-12-29 10:00:00';
  const use = (c) => ({ at, detail: JSON.stringify({ use: 'use-1', c, k: 0, n: 1, left: 0, spent: true }) });
  const credit = (race, items) => ({ at, detail: JSON.stringify({ server: { race, online: 1 }, got: { items, currants: 100 } }) });
  const out = php('credits', [
    [use('race_ticket'), use('race_ticket_canyon_run'), use('race_ticket_canyon_run'), use('race_ticket_it_game'), use('race_ticket_dispenser')],
    [credit(1, {}), credit(2, { race_ticket_canyon_run: 1, apple: 5 }), { at, detail: '{"server":{"online":2}}' }, { at, detail: 'torn' }],
  ]);
  assert.deepEqual(out.tickets.map((t) => [t.title, t.used]), [['A Race Ticket (any course)', 1], ['Canyon Run', 2], ['Game of Crowns', 1]]);
  assert.deepEqual(out.paid, [{ day: '2026-12-29', back: 1, won: 2 }]);
  assert.deepEqual(mod.olderDays(out), [{ day: '2026-12-29', tickets: 4, back: 1, won: 2, begun: 3, courses: 'Canyon Run 2, A Race Ticket (any course) 1, Game of Crowns 1' }]);
});

test('the page sums by kind, by course and by day', { skip: skipWithoutSite }, () => {
  const row = (day, kind, course, won, off = 0, nobody = 0, asked = 0) => ({ day, kind, course, title: course, won, off, nobody, asked, far: 0 });
  const s = mod.sums([row('2026-12-30', 'race', 'a', 1, 1, 1, 2), row('2026-12-31', 'race', 'b', 5), row('2026-12-31', 'crowns', 'it_game', 2), row('2026-12-31', 'cubimal', 'cubimal', 4, 1)]);
  assert.equal(s.kinds.race.won, 6);
  assert.equal(s.kinds.race.asked, 2);
  assert.deepEqual(s.courses.map((c) => [c.course, c.all]), [['b', 5], ['cubimal', 5], ['a', 3], ['it_game', 2]]);
  assert.deepEqual(s.days.map((d) => [d.day, d.race.won, d.crowns.won, d.cubimal.won]), [['2026-12-31', 5, 2, 4], ['2026-12-30', 1, 0, 0]]);
  assert.equal(mod.dayWords('2026-12-31'), 'Thu, Dec 31');
});

test('the routes are for administrators, and the page loads its files', { skip: skipWithoutSite }, () => {
  const src = readFileSync(sitePath('src/AdminRaces.php'), 'utf8');
  assert.equal((src.match(/#\[Route\(/g) || []).length, (src.match(/Access::Cap, 'manage_options'/g) || []).length);
  assert.doesNotMatch(src, /user_id|namesOf/, 'no player is read');
  const page = readFileSync(sitePath('src/AdminConsolePage.php'), 'utf8');
  for (const f of ['races.js', 'races.css']) assert.ok(page.includes(`{$a}${f}?v=" . self::RACES_ASSET_KEY`), f);
  assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /new AdminRaces\(\$minn\)/);
});

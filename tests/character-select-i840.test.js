/**
 * Choosing a character on the loading screen (I840, Austin 2026-12-25): js/character-select.js, its place in
 * js/online-boot.js and the page, and what the site sends for it (CharacterRoutes.php ?looks=1).
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { SELECT_COPY, hillAt, spotsFor, vectorOf } from '../public/js/character-select.js?v=6184686e';
import { characterChoices } from '../public/js/online-boot.js?v=594b9b10';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('feet follow the hill the page draws', () => {
  assert.match(read('public/play/index.html'), /class="boot-hill-near" d="M0 186C218 154 461 146 717 148S1088 168 1280 194V201H0Z"/, 'js/character-select.js HILL is this path');
  assert.ok(Math.abs(hillAt(0) - 14) < 0.5);
  assert.ok(Math.abs(hillAt(717 / 1280) - 52) < 0.5);
  assert.ok(Math.abs(hillAt(1) - 6) < 0.5);
  assert.ok(hillAt(0.5) > hillAt(0.8));
});

test('everyone has room, beside the tree on a computer and across a phone', () => {
  assert.deepEqual(spotsFor(0), []);
  for (const phone of [false, true]) for (const n of [1, 2, 3, 4, 5]) {
    const at = spotsFor(n, phone);
    assert.equal(at.length, n);
    for (let i = 0; i < n; i += 1) assert.ok(at[i] >= (phone ? 0.18 : 0.44) && at[i] <= 0.87, `${n}: ${at}`);
    for (let i = 1; i < n; i += 1) assert.ok(at[i] > at[i - 1]);
  }
});

test('a look that is no look is the starting clothes', () => {
  assert.deepEqual(vectorOf('{"vector":{"outfit":{"hat":"a"}}}'), { outfit: { hat: 'a' } });
  for (const bad of ['', null, 'x', '[]', '{"vector":[1]}', '{"vector":"a"}']) assert.deepEqual(vectorOf(bad), {});
});

test('what each wears goes with their row, and an older site leaves the card in charge', () => {
  const list = { current: 7, limit: 3, canCreate: false, characters: [{ id: 5, name: 'Ada', level: 9, look: '{}', hood: true, made: 12, first: true }, { id: 7, name: 'Bo', level: 2, look: '', made: 0 }] };
  const { rows } = characterChoices(list, { player: { id: 7, name: 'Bo' } });
  assert.deepEqual(rows.map((r) => [r.id, r.look, r.hood, r.made]), [[7, '', undefined, undefined], [5, '{}', true, 12]]);
  assert.equal('look' in characterChoices({ ...list, characters: [{ id: 7, name: 'Bo' }] }, null).rows[0], false);
  const boot = read('public/js/online-boot.js');
  assert.match(boot, /if \(!\(await chooseOnScene\(gate, opts, loading\)\)\) showGate\(gate, 'choose', opts\);/);
  assert.match(boot, /!choices\.rows\.some\(\(c\) => typeof c\.look === 'string'\)\) return false;/);
});

test('it never loads the save store: the store reads the boot data once, and there is none yet', () => {
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)[^'"`;]*?from\s*'(\.[^'?]+)|import\('(\.[^'?]+)/g)) walk(join(dirname(file), m[1] || m[2]));
  };
  walk(join(root, 'public/js/character-select.js'));
  assert.ok(seen.size > 5);
  assert.ok(![...seen].some((f) => /\/(save-store|character-builder)\.js$/.test(f)), [...seen].join('\n'));
});

test('the loading screen stands behind the gate from the start, and its words wait for the game', () => {
  const page = read('public/play/online/index.html');
  assert.match(page, /<body class="is-booting online-gated online-scene">/);
  assert.match(page, /body\.online-gated #wrap > :not\(#boot-loader\) \{ display: none; \}/);
  assert.match(page, /<noscript><style>body\.online-scene \.online-gate \{ display: grid; \}<\/style><\/noscript>/);
  assert.match(read('public/js/boot-progress.js'), /if \(doc\.body\?\.classList\?\.contains\('online-gated'\)\) return;/);
  for (const v of Object.values(SELECT_COPY)) assert.doesNotMatch(typeof v === 'function' ? v('Ada', 2) : v, /[–—]/);
});

test('the site sends looks only when asked, for characters still played, and only a piece that is theirs', { skip: skipWithoutSite }, () => {
  const routes = readFileSync(sitePath('src/CharacterRoutes.php'), 'utf8');
  assert.match(routes, /\$request->query\('looks'\) === '1' \? \$this->dressed\(/);
  assert.match(routes, /if \(\$c\['retired'\]\) \{\s*continue;/);
  assert.match(routes, /strlen\(\$look\) <= PlayerMaps::LOOK_MAX/);
  assert.match(readFileSync(sitePath('src/MadeForYou.php'), 'utf8'), /l\.kind = 'piece' AND r\.user_id = \? AND r\.state <> 'cancelled'/);
  assert.ok(existsSync(join(root, 'public/js/character-select.js')));
});

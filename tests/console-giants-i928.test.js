/**
 * I928: the console's Speak as a Giant tab (site src/AdminGiantSays.php, console/giants.js): administrators only,
 * one Giant, a few plain words, everyone online, once every ten minutes at most.
 * Run: node --test tests/console-giants-i928.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HAS_SITE, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { GIANT_SAYS_MAX, GIANT_SCREEN, LOVE_GIANTS, giantCutArt } from '../public/js/giant-love.js?v=550457af';

const skip = skipWithoutSite || (!HAS_PHP && 'needs the php CLI');
const mod = HAS_SITE ? await import(pathToFileURL(sitePath('console/giants.js')).href) : {};
const page = HAS_SITE ? await import(pathToFileURL(sitePath('console/console.js')).href) : {};
const site = (p) => readFileSync(sitePath(p), 'utf8');

function php(expr, args) {
  const code = `require ${JSON.stringify(SITE_DIR)} . '/src/AdminGiantSays.php';
    use Groddle\\Minn\\AdminGiantSays as G; $a = json_decode(stream_get_contents(STDIN), true); echo json_encode(${expr});`;
  return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify(args) })));
}

test('the site, the page, the server and the game know the same 11 Giants and the same cap', { skip }, () => {
  const names = php('G::GIANTS', []);
  assert.deepEqual(Object.keys(names).sort(), [...LOVE_GIANTS].sort());
  assert.deepEqual(mod.GIANTS.map(([id]) => id), [...LOVE_GIANTS]);
  for (const [id, name, bg] of mod.GIANTS) {
    const screen = GIANT_SCREEN[id === 'ti' ? 'tii' : id];
    assert.deepEqual([name, bg, names[id]], [screen.label, screen.bg, screen.label]);
    assert.ok(existsSync(new URL(`../public/${giantCutArt(id).src}`, import.meta.url)));
  }
  assert.deepEqual([php('[G::MAX, G::GAP]', []), mod.MAX], [[GIANT_SAYS_MAX, 600], GIANT_SAYS_MAX]);
  const go = join(SITE_DIR, '../groddle-afternoon-server/giant_says.go');
  if (existsSync(go)) {
    const src = readFileSync(go, 'utf8');
    for (const [id, name] of Object.entries(names)) assert.ok(src.includes(`"${id}": "${name}"`), id);
    assert.match(src, /giantSaysGap = 10 \* time\.Minute/);
    assert.match(src, new RegExp(`giantSaysMax = ${GIANT_SAYS_MAX}\\b`));
  }
});

test('the words are one plain line, capped, and a Giant has to be chosen', { skip }, () => {
  const of = (body) => php('G::callOf($a)', body);
  assert.deepEqual(of({ giant: 'ti', text: ' Dig\n <b>deep</b> \u0007 now ' }), { giant: 'ti', text: 'Dig <b>deep</b> now' });
  assert.deepEqual(of({ giant: 'lem', text: 'é'.repeat(140) }), { giant: 'lem', text: 'é'.repeat(140) });
  assert.match(of({ giant: 'lem', text: 'é'.repeat(141) }), /too long/);
  for (const bad of [{ giant: 'rook', text: 'Hi' }, { text: 'Hi' }, { giant: ['lem'], text: 'Hi' }, null]) assert.match(of(bad), /Choose a Giant/);
  for (const bad of [{ giant: 'lem' }, { giant: 'lem', text: ' \n ' }, { giant: 'lem', text: ['Hi'] }]) assert.match(of(bad), /few words/);
  assert.equal(mod.left('é'.repeat(141)), -1);
  assert.equal(mod.plainWords(' a\n  b '), 'a b');
});

test('the ten minutes are kept by the site too, and each answer has plain words', { skip }, () => {
  assert.deepEqual(php('array_map(fn ($n) => G::waitOf(1000, $n), $a)', [1000, 1090, 1599, 1600, 9000, 500]), [600, 510, 1, 0, 0, 600]);
  assert.deepEqual(php('array_map(G::deliveryOf(...), $a)', [{ status: 'sent' }, { status: 'wait' }, { status: 'nobody' }, { status: 'bad', http: 400 }, null]), ['live', 'wait', 'none', 'down', 'down']);
  assert.equal(php("G::text('Tii', 'live', 1, 600)", []), 'Tii spoke to 1 player online.');
  assert.match(php("G::text('Tii', 'wait', 0, 61)", []), /in 2 minutes\.$/);
  const src = site('src/AdminGiantSays.php');
  assert.match(src, /kind = 'giant_says' AND delivery = 'live'/);
  assert.equal((src.match(/#\[Route\(/g) || []).length, 2);
  assert.equal((src.match(/Access::Cap, self::ADMIN/g) || []).length, 2);
  assert.match(src, /const ADMIN = 'manage_options'/);
  assert.match(site('src/Extension.php'), /new AdminGiantSays\(\$minn\)/);
});

test('the page: its address, its files, a last question before Send, and words only ever as text', { skip: skipWithoutSite }, () => {
  assert.equal(page.consolePath({ tab: 'giants' }), '/console/giants/');
  const html = site('src/AdminConsolePage.php');
  for (const f of ['giants.js', 'giants.css']) assert.ok(html.includes(`{$a}${f}?v=" . self::GIANTS_ASSET_KEY`), f);
  assert.match(html, /data-console-tab="giants">Speak as a Giant</);
  const js = site('console/giants.js');
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|location\.hash/);
  assert.match(js, /if \(state\.sending \|\| !state\.asking\) return;/, 'nothing is sent without the question');
  assert.equal(mod.confirmWords('Zille', 14), 'Zille will say this to everyone online (14 players), and to Global Chat. It cannot be taken back.');
  assert.equal(mod.statusWords({ up: true, players: 1, wait: 0 }), '1 player online. A Giant may speak now.');
  assert.match(mod.statusWords({ up: true, players: 3, wait: 545 }), /in 9:05\.$/);
  assert.match(mod.statusWords({ up: false, wait: 0 }), /not answering\. Nothing can be sent/);
  assert.equal(page.giantSaysLogWords({ giant: 'ti', text: 'Hi', players: 2 }, 'live'), 'spoke as Tii to 2 players online: “Hi”');
  assert.match(page.giantSaysLogWords({ giant: 'lem', text: 'Hi' }, 'none'), /^tried to speak as Lem, but nobody was online/);
});

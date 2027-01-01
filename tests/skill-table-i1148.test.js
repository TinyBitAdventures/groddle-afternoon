/**
 * I1148 (Austin 2026-12-31): the table of skills on a profile's Skills page (site src/SkillTable.php):
 * every skill the Encyclopedia lists, in the same seven groups, the learned ones marked, a count for each
 * group, and what the player is learning now, which only their own page is given.
 * Run: node --test tests/skill-table-i1148.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';
import { SKILL_CATEGORIES, SKILL_CATEGORY_ORDER } from '../public/js/skill-tree.js?v=2838e201';
import { SKILL_POINTS_PER_SECOND } from '../public/js/skills.js?v=541e2941';

const skip = skipWithoutSite || (!HAS_PHP && 'needs the php CLI');
const pub = (p) => new URL(`../public/${p}`, import.meta.url).pathname;

function php(op, args) {
  const code = `
    eval('namespace Minn; final class Html { static function esc($s) { return htmlspecialchars((string) $s, ENT_NOQUOTES); } static function attr($s) { return htmlspecialchars((string) $s, ENT_QUOTES); } }');
    require ${JSON.stringify(SITE_DIR)} . '/src/SkillTable.php';
    require ${JSON.stringify(SITE_DIR)} . '/src/PlayerPages.php';
    $in = json_decode(stream_get_contents(STDIN), true); $a = $in['args'];
    $cat = json_decode(file_get_contents(${JSON.stringify(pub('assets/content/skills.json'))}), true);
    echo json_encode(match ($in['op']) {
      'groups' => Groddle\\Minn\\SkillTable::groups($cat, $a[0]),
      'names' => Groddle\\Minn\\SkillTable::GROUPS,
      'learning' => Groddle\\Minn\\SkillTable::learning($a[0], $a[1]),
      'left' => array_map([Groddle\\Minn\\SkillTable::class, 'left'], $a),
      'section' => Groddle\\Minn\\SkillTable::section($cat, $a[0], $a[1], fn ($ids) => Groddle\\Minn\\PlayerPages::skillRows($ids, $cat, ${JSON.stringify(pub('').replace(/\/$/, ''))})),
    });`;
  return JSON.parse(String(execFileSync(PHP, ['-r', code], { input: JSON.stringify({ op, args }) })));
}

test('the table holds the Encyclopedia\'s skills in the Encyclopedia\'s groups', { skip }, () => {
  const groups = php('groups', [[]]);
  const html = readFileSync(pub('encyclopedia/skills/index.html'), 'utf8');
  const theirs = {};
  for (const m of html.matchAll(/<section class="ency-group" aria-label="([^"]+)".*?<\/section>/gs)) theirs[m[1]] = [...new Set([...m[0].matchAll(/encyclopedia\/skills\/([a-z0-9_]+)\//g)].map((x) => x[1]))].sort();
  assert.deepEqual(Object.fromEntries(groups.map((g) => [g.name, g.skills.map((s) => s.id).sort()])), theirs);
  assert.equal(groups.reduce((n, g) => n + g.skills.length, 0), 111);
  assert.deepEqual(groups.map((g) => g.name), SKILL_CATEGORY_ORDER.map((id) => SKILL_CATEGORIES[id]), "the game's names and order");
});

test('learned skills are counted for each group and drawn as learned; the rest say they are not', { skip }, () => {
  const html = php('section', [['mining_1', 'nudgery_2', 'betterlearning_1', 'not_a_skill'], null]);
  assert.match(html, /3 of 111 skills/);
  assert.match(html, />Industrial<\/h3><span class="skill-group-n">1 of 21</);
  assert.match(html, /class="skill-cell is-learned" href="\/encyclopedia\/skills\/mining_1\/"/);
  assert.match(html, /Mining I<span class="visually-hidden">, learned</);
  assert.match(html, /class="skill-cell" href="\/encyclopedia\/skills\/mining_2\/"/);
  assert.match(html, /Mining II<span class="visually-hidden">, not learned yet</);
  assert.doesNotMatch(html, /skill-learning|is-learning/, 'nothing about learning without a study');
  assert.equal((html.match(/<a class="skill-cell/g) || []).length, 111);
});

test('the study under way: seconds left by the clock, never a paused one, and no nonsense from a broken save', { skip }, () => {
  const now = 1_800_000_000_000;
  const row = { totalPoints: 14400, timeFactor: 1.5, endsAt: now + 540_000, isPaused: false };
  assert.equal(SKILL_POINTS_PER_SECOND, 10);
  assert.deepEqual(php('learning', [{ alchemy_1: { ...row, isPaused: true, endsAt: 0 }, mining_2: row }, now]), { id: 'mining_2', left: 540, total: 2160 });
  assert.equal(php('learning', [{ mining_2: { ...row, endsAt: now - 5 } }, now]).left, 0);
  for (const bad of [null, 'x', { mining_2: 4 }, { '<b>': row }, { mining_2: { ...row, endsAt: 'soon' } }, {}]) assert.equal(php('learning', [bad, now]), null);
  assert.deepEqual(php('left', [0, 30, 540, 3600, 7500, 90000]), ['Learned when you next play', 'Less than a minute left', '9 min left', '1 h left', '2 h 5 min left', '1 day 1 h left']);
  const html = php('section', [['mining_1'], { id: 'mining_2', left: 540, total: 2160 }]);
  assert.match(html, /Learning <strong>Mining II<\/strong>.*9 min left/);
  assert.match(html, /aria-valuenow="75"/);
  assert.match(html, /class="skill-cell is-learning" href="\/encyclopedia\/skills\/mining_2\/"/);
  assert.doesNotMatch(php('section', [['mining_2'], { id: 'mining_2', left: 0, total: 2160 }]), /skill-learning/, 'a skill already learned is not being learned');
});

test('only the player\'s own page is told what they are learning', { skip }, () => {
  const src = readFileSync(sitePath('src/PlayerPages.php'), 'utf8');
  assert.match(src, /\$who\['own'\] \? \$who\['facts'\]\['learning'\] : null/);
  assert.equal((src.match(/\['learning'\]/g) || []).length, 1);
});

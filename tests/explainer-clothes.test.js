/**
 * The Explainer's Clothes tab (Austin 2026-12-28: "a place to see the queue of requested clothing as well as to see
 * your first drafts"): the order of the queue, what a player last asked for, and that nothing on the page writes to live
 * (groddle-afternoon-site src/AdminClothes.php, explainer/clothes.js).
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { PHP, phpSkip } from './php.js';
import { SITE_DIR, skipWithoutSite } from '../tools/repos.mjs';

const read = (f) => readFileSync(join(SITE_DIR, f), 'utf8');
const line = (kind, at, text = '') => ({ kind, at, text, id: 1, name: kind === 'piece' ? 'Hat' : '' });

describe('the Clothes tab', { skip: skipWithoutSite }, () => {
  it('puts what needs Austin first, the longest waiting on top, and the newest finished first', async () => {
    const { inOrder, STAGES } = await import(pathToFileURL(join(SITE_DIR, 'explainer/clothes.js')));
    const r = (id, stage, updatedAt) => ({ id, stage, updatedAt });
    assert.deepEqual(inOrder([r(1, 'player', '2026-01-01'), r(2, 'draw', '2026-01-02'), r(3, 'look', '2026-01-04'), r(4, 'look', '2026-01-03'), r(5, 'player', '2026-01-05'), r(6, 'change', '2026-01-06')]).map((x) => x.id), [4, 3, 6, 2, 5, 1]);
    assert.equal(Object.keys(STAGES)[0], 'look');
  });
  it('shows what the player wrote since the last version, or everything before the first', async () => {
    const { latestAsk, versionsOf, wroteSince } = await import(pathToFileURL(join(SITE_DIR, 'explainer/clothes.js')));
    const lines = [line('ask', '1', 'a hat'), line('note', '2', 'a red one'), line('piece', '3'), line('note', '4', 'redder')];
    assert.deepEqual(latestAsk(lines).map((l) => l.text), ['redder']);
    assert.deepEqual(latestAsk(lines.slice(0, 2)).map((l) => l.text), ['a hat', 'a red one']);
    assert.deepEqual(latestAsk(lines.slice(0, 3)).map((l) => l.text), ['a hat', 'a red one'], 'nothing new: what the version was made from');
    assert.deepEqual(versionsOf([line('piece', '1'), line('piece', '2')]).map((v) => v.n), [2, 1]);
    assert.equal(wroteSince(lines, { at: '3' }), true);
    assert.equal(wroteSince(lines, { at: '5' }), false);
  });
  it('picks a player by typing: everyone first, then A to Z, each with how many requests and how many wait here', async () => {
    const { playerChoices, EVERYONE } = await import(pathToFileURL(join(SITE_DIR, 'explainer/clothes.js')));
    const r = (character, stage) => ({ character, stage });
    const c = playerChoices([r('Zed', 'done'), r('amy', 'look'), r('Zed', 'draw'), r('Bo', 'player')]);
    assert.deepEqual(c.options, [EVERYONE, 'amy', 'Bo', 'Zed']);
    assert.deepEqual(c.words, { [EVERYONE]: '3 players', amy: '1 request, 1 to do', Bo: '1 request', Zed: '2 requests, 1 to do' });
    assert.equal(c.names[EVERYONE], 'Everyone');
    assert.match(read('src/AdminExplainerPage.php'), /<div class="exp-clothes-players" data-clothes-players><\/div>/);
  });
  it('says what a player already has: the newest of each name', async () => {
    const { heldOf } = await import(pathToFileURL(join(SITE_DIR, 'explainer/clothes.js')));
    const piece = (name, at) => ({ ...line('piece', at), name });
    assert.deepEqual(heldOf([line('ask', '0'), piece('Wrap', '1'), piece('Gown', '2'), piece('Wrap', '3')]).map((v) => [v.name, v.n]), [['Wrap', 3], ['Gown', 2]]);
    assert.deepEqual(heldOf([line('ask', '0')]), []);
  });
  it('knows where a request stands', { skip: phpSkip() }, () => {
    const code = `namespace Groddle\\Minn; $s = file_get_contents('${join(SITE_DIR, 'src/AdminClothes.php')}'); preg_match('/public static function stage\\(.*?\\n    \\}\\n/s', $s, $m); eval('namespace Groddle\\Minn; class T { ' . $m[0] . ' }');
      echo json_encode([T::stage('waiting', []), T::stage('waiting', ['send', 'new']), T::stage('ready', []), T::stage('ready', ['change', 'send']), T::stage('waiting', ['send']), T::stage('kept', []), T::stage('declined', [])]);`;
    assert.deepEqual(JSON.parse(execFileSync(PHP, ['-r', code], { encoding: 'utf8' })), ['draw', 'look', 'player', 'change', 'send', 'done', 'done']);
  });
  it('counts on its badge only the drafts the page shows: one whose request was taken back is on neither', () => {
    const count = read('src/AdminClothes.php').split('function toLookAt')[1].split('public static function')[0];
    assert.match(count, /INNER JOIN ' \. \$db->table\(self::TABLE\) \. " r ON r\.request_id = d\.request_id WHERE d\.state = 'new'/);
  });

  it('is for administrators, sends nothing to live, and says so only through text', () => {
    const php = read('src/AdminClothes.php');
    const routes = php.match(/#\[Route\(.*\]/g);
    assert.equal(routes.length, 3);
    for (const r of routes) assert.match(r, /Access::Cap, self::ADMIN/);
    const web = php.slice(php.indexOf('#[Route('));
    assert.doesNotMatch(web, /self::live\(/, 'no route calls live but to read, through pull()');
    assert.match(php.slice(php.indexOf('function pull('), php.indexOf('function stage(')), /self::live\('admin\/clothing\/requests'\)/);
    assert.doesNotMatch(read('explainer/clothes.js'), /innerHTML|insertAdjacentHTML/);
    assert.match(read('bin/explainer.php'), /\(\$opts\['go'\] \?\? ''\) !== '1'/, 'sending needs go=1');
  });
  it('gives each section a picture and keeps its word', () => {
    const page = read('src/AdminExplainerPage.php');
    for (const [k, w] of [['decisions', 'Decisions'], ['ideas', 'Ideas'], ['clothes', 'Clothes'], ['release', 'Release']]) {
      assert.match(page, new RegExp(`'${k}' => '<path|'${k}' => '<circle`));
      assert.match(page, new RegExp(`\\$tab\\('${k}', '[^']+', '${w}'`));
    }
    assert.match(page, /data-release-badge/);
  });
});

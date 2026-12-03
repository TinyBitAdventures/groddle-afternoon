/**
 * Idea I311 (a player's; Austin's OK for this round): a badge not begun read as locked. Its card now
 * says "Not started", as the window's filter does since c4ba390514b; a secret one not begun keeps its
 * own words, and a begun or earned one never says it.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';
import * as ach from '../public/js/achievements.js?v=147d0017';

const note = (row) => {
  assert.equal(typeof ach.achievementStatusNote, 'function', 'achievements.js gives a card its status words');
  return ach.achievementStatusNote(row);
};

describe('I311: badges not begun say Not started', () => {
  before(async () => { await loadContentCatalogsFromDir(fileURLToPath(new URL('../public/assets/content', import.meta.url))); });
  it('every not-begun badge in the browser, and only those, says Not started', () => {
    const state = ach.createAchievementState();
    const rows = ach.browseAchievementLog(state, {});
    const plain = rows.filter((r) => r.status === 'locked' && !r.redacted);
    assert.ok(plain.length > 500);
    for (const r of plain) assert.equal(note(r), 'Not started', r.def.classTsid);
    for (const r of rows.filter((x) => x.redacted)) assert.equal(note(r), '', 'a secret one keeps its own words');
    assert.equal(note({ status: 'progress', unlocked: false }), '');
    assert.equal(note({ status: 'unlocked', unlocked: true }), '');
  });
  it('the Achievements window puts it on the card, and its filter uses the same words', () => {
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    assert.match(game, /const notStarted = (?:outOfReach \? '' : )?achievementStatusNote\(row\);[\s\S]{0,300}label\.textContent = notStarted;/);
    const page = readFileSync(new URL('../public/play/index.html', import.meta.url), 'utf8');
    assert.match(page, /data-achieve-status="locked" aria-pressed="false">Not started</);
  });
});

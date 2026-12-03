/**
 * calls1203 (Austin 2026-12-02, card meditext): Meditation Station's card and offer say what the quest
 * checks. #856 made it Glitch's rule (r470, meditation_time 60: 60 seconds of meditating anywhere,
 * focusing_orb.js 845), but the card still carried Glitch's own words, "meditate for 60 seconds ... on
 * 11 game days" and "meditate there for the next 11 game days", which misled a player. The words now
 * depart from Glitch's text on purpose (build-quests.mjs TEXT_OVERRIDES).
 */
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { getQuestCatalog, loadContentCatalogsFromDir } from '../public/js/content-catalogs.js?v=b4cdcc48';

const ROOT = join(import.meta.dirname, '..');
const QUEST = 'meditativearts_meditation_station';

describe('calls1203: the Meditation Station card says 60 seconds, anywhere', () => {
  before(async () => { await loadContentCatalogsFromDir(join(ROOT, 'public/assets/content')); });

  it('no "game days" on the card, the offer or the completion', () => {
    const q = getQuestCatalog()[QUEST];
    for (const key of ['desc', 'offer', 'completion']) assert.doesNotMatch(q[key], /game days?|same street/i, key);
  });

  it('the card and the offer ask for 60 seconds of meditating, anywhere, in plain words', () => {
    const q = getQuestCatalog()[QUEST];
    assert.equal(q.desc, 'Meditate for 60 seconds, anywhere you like.');
    assert.match(q.offer, /Meditate for 60 seconds, wherever you like/);
    assert.deepEqual(q.requirements.map((r) => [r.name, r.num, r.desc]), [['meditation_time', 60, 'Meditate for 60 seconds']]);
    for (const key of ['desc', 'offer']) assert.doesNotMatch(q[key], /—/, `${key}: no em dash`);
  });
});

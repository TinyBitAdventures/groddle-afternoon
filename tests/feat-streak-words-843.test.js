/**
 * #843: The Lucky Streak's card said "1,000 pixels", a unit players cannot see. Glitch's
 * Feat had no description (inc_data_feats_prod.js 90-97); the card is the remake's own words.
 * The rule stays location.js 1041-1055 (1,000 px straight line from where you came in or went
 * nekkid, catalog_buffs.js 1441-1443); the card says it as walking time at the 264 px/s walk.
 * Every player-facing Feat text is held to the same: no pixels, no px.
 * Run: node --test tests/feat-streak-words-843.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SOLO_FEATS, FEAT_BY_ID, STREAK_PX, streakCheck, LOST_COMMIT_TEXT, COMPLETE_TITLE, REWARD_LABEL } from '../public/js/solo-feats.js?v=a4799e40';
import { MP_TEXT } from '../public/js/feats-mp.js?v=c355e797';
import { WALK_MAX } from '../public/js/avatar-step.js?v=af87f39f';

const WALK_PX_S = WALK_MAX * 60;

describe('#843 The Lucky Streak card', () => {
  it('keeps the rule at 1,000 px in a straight line', () => {
    const s = { streaked: [] };
    const base = { tsid: 'LXXX', dayKey: 'd', nekkid: true, realStreet: true, entry: { x: 0, y: 0 } };
    assert.equal(streakCheck(s, { ...base, exit: { x: 999, y: 0 } }).reason, 'too_short');
    assert.equal(streakCheck(s, { ...base, exit: { x: 1000, y: 0 } }).ok, true);
    assert.equal(STREAK_PX, 1000);
  });

  it('says the distance as seconds of walking that match the rule', () => {
    const what = FEAT_BY_ID.streaking.what;
    assert.equal(WALK_PX_S, 264);
    const seconds = Math.ceil(STREAK_PX / WALK_PX_S);
    assert.equal(seconds, 4);
    assert.match(what, new RegExp(`at least ${seconds} seconds' walk from where you came in or stripped`));
  });

  it('no player-facing Feat text says pixels or px', () => {
    const texts = [];
    for (const f of SOLO_FEATS) {
      for (const k of ['title', 'vog_text', 'what', 'unit']) if (typeof f[k] === 'string') texts.push([`${f.id}.${k}`, f[k]]);
    }
    for (const [k, v] of Object.entries(MP_TEXT)) texts.push([`MP_TEXT.${k}`, v]);
    texts.push(['LOST_COMMIT_TEXT', LOST_COMMIT_TEXT], ['COMPLETE_TITLE', COMPLETE_TITLE], ['REWARD_LABEL', REWARD_LABEL]);
    assert.ok(texts.length > 40);
    for (const [where, text] of texts) {
      assert.doesNotMatch(text, /pixels?\b|\d\s*px\b|\bpx\b/i, `${where}: ${text}`);
    }
  });
});

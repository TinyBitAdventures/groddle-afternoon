/**
 * #919 (Austin 2026-12-02): in Decorate a trophy let go over an Ok Trophy Case (or any trophy case)
 * was set down on the floor in front of it with no word, so the case seemed to refuse trophies. Now
 * it stays where it was and says how a case works: "Click the case and choose Open to arrange your
 * trophies." (the case's Open, bag_trophycase_base verbs.open; the window home-storage-feature draws).
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TROPHY_CASE_HINT, trophyCaseUnderDrop } from '../public/js/old-house-storage.js?v=4008ab67';

const root = join(import.meta.dirname, '..');
// A case on the wall at x 577, its bottom at y 427 (as the trace put one), 120 x 110.
const ok = { id: 1, classTsid: 'bag_trophycase_ok', x: 577, y: 427 };
const shelf = { id: 2, classTsid: 'furniture_shelf', x: 300, y: 380 };
const bounds = (item) => ({ x: item.x - 60, y: item.y - 110, w: 120, h: 110 });

it('#919: a trophy over a trophy case is caught, with the words', () => {
  assert.equal(TROPHY_CASE_HINT, 'Click the case and choose Open to arrange your trophies.');
  assert.equal(trophyCaseUnderDrop('trophy_gem', { x: 580, y: 400 }, 50, [ok, shelf], bounds), ok, 'feet inside the case');
  assert.equal(trophyCaseUnderDrop('trophy_fruit', { x: 560, y: 450 }, 50, [ok], bounds), ok, 'its middle inside the case');
  for (const cls of ['bag_trophycase_crap', 'bag_trophycase_nice', 'bag_trophycase_fancy']) {
    assert.equal(trophyCaseUnderDrop('trophy_gem', { x: 580, y: 400 }, 50, [{ ...ok, classTsid: cls }], bounds)?.classTsid, cls, cls);
  }
});

it('#919: anything else, or off the case, goes on as before', () => {
  assert.equal(trophyCaseUnderDrop('trophy_gem', { x: 300, y: 370 }, 50, [ok, shelf], bounds), null, 'over a shelf');
  assert.equal(trophyCaseUnderDrop('trophy_gem', { x: 900, y: 600 }, 50, [ok], bounds), null, 'the floor');
  assert.equal(trophyCaseUnderDrop('furniture_chair', { x: 580, y: 400 }, 50, [ok], bounds), null, 'not a trophy');
});

it('#919: Decorate refuses the drop with the hint before it places anything', () => {
  const src = readFileSync(join(root, 'public/js/features/homes-feature.js'), 'utf8');
  const body = src.slice(src.indexOf('function placeAtPointer(engine, at)'), src.indexOf('function destroyGhost()'));
  const caught = body.indexOf('trophyCaseUnderDrop(placing.classTsid, at,');
  assert.ok(caught > 0 && caught < body.indexOf('placeFurniture(decor'), 'checked before it is placed');
  assert.match(body, /result = \{ ok: false, reason: 'trophycase', msg: TROPHY_CASE_HINT \};/);
  assert.match(body, /if \(!result\.ok && result\.msg\) engine\.toast\(result\.msg\);/);
});

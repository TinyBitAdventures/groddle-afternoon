/**
 * Report #1776 (2026-12-23): the Projects window said "2 you can do now" on a cleanup whose next phase was
 * hours off, with "opens in 348 min" at the end of a small line, so a player spent the energy to teleport to a
 * closed project. A waiting card now says when it opens first, by the player's own clock.
 * Run: node --test tests/project-opens-when-1776.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { clockWhen, opensWhen, waitShort } from '../public/js/opens-when.js?v=be99d655';
import { needEntry, statusLine, waitLine } from '../public/js/projects-tracker.js?v=c248cb6d';
import { needsSummary } from '../public/js/ui/projects-sheet.js?v=d0cf130d';
import { featuredPillText, featuredStatus } from '../public/js/featured-project.js?v=f4a8c518';

const now = new Date(2026, 11, 23, 10, 40).getTime();
const H = 3600_000;
const until = now + 5 * H + 48 * 60_000;
const req = { id: 'r1', type: 'item', classId: 'cherry', need: 10, got: 0, open: true };
const ctx = { inv: { cherry: 50 } };
const entry = (o = {}) => ({ jobId: 'clean-s01', kind: 'upkeep', label: 'Doon Way', hub: 'Muufo', status: 'active', until: 0, waiting: false, finished: false, known: true, phase: 1, phaseCount: 2, phaseName: 'Sweep', shares: [], needs: [needEntry(req, {}, ctx)], ...o });
const waiting = (o = {}) => entry({ status: 'delayed', until, waiting: true, needs: [needEntry(req, {}, ctx, { waiting: true })], ...o });

describe('#1776: a project that is not open says when', () => {
  it('writes a wait in hours, with the player\'s own clock time', () => {
    assert.equal(waitShort(12), '12 min');
    assert.equal(waitShort(348), '5 hours 48 min');
    assert.equal(waitShort(120), '2 hours');
    assert.equal(opensWhen(until, now), 'in 5 hours 48 min, at 4:28 PM your time');
    assert.equal(clockWhen(now + 20 * H, now), 'tomorrow at 6:40 AM');
    assert.equal(clockWhen(now + 72 * H, now), 'on Dec 26 at 10:40 AM');
    assert.equal(opensWhen(now - 1, now), '');
  });
  it('says it on the card, and nothing for one that is open', () => {
    assert.deepEqual(waitLine(waiting(), now), { text: 'Phase 2 opens in 5 hours 48 min, at 4:28 PM your time.', note: 'Nothing can be put in until then.', until });
    assert.equal(waitLine(entry(), now), null);
    assert.equal(waitLine(waiting(), until + 1), null, 'its time has come');
    assert.match(waitLine(waiting({ status: 'cooldown' }), now).text, /^Opens in 5 hours/);
    assert.doesNotMatch(statusLine(waiting(), now), /min/);
  });
  it('no longer says you can do it now while it is closed', () => {
    const w = waiting();
    assert.equal(needsSummary(w.needs, w.waiting), 'Needed when it opens (1)');
    assert.equal(w.needs[0].mark, 'You have 50');
    assert.match(needsSummary(entry().needs), /1 you can do now/);
  });
  it('says so when your share of everything open is in, and when you can put in more', () => {
    const capped = needEntry(req, {}, ctx, { cap: { cap: 5, capLeft: 0, capLiftsAt: until } });
    assert.equal(capped.can, 'wait');
    const line = waitLine(entry({ needs: [capped] }), now);
    assert.match(line.text, /done your share/);
    assert.equal(line.note, 'You can add more in 5 hours 48 min, at 4:28 PM your time.');
    assert.equal(waitLine(entry({ needs: [capped, needEntry({ ...req, id: 'r2' }, {}, ctx)] }), now), null, 'something else is still open to you');
    assert.doesNotMatch(needsSummary([capped]), /now/);
  });
  it('the featured line says it too', () => {
    const f = { jobId: 'clean-s01', kind: 'upkeep', label: 'Doon Way', phase: 1, phases: 2, percent: 0, readyAt: until };
    assert.equal(featuredPillText(f, now), 'Featured: Clean Up Doon Way · opens in 5 hours 48 min');
    assert.equal(featuredStatus(f, now), 'Phase 2 of 2 opens in 5 hours 48 min');
  });
});

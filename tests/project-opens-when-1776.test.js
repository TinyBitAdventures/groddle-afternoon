/**
 * Report #1776 (2026-12-23): the Projects window said "2 you can do now" on a cleanup whose next phase was
 * hours off, with "opens in 348 min" at the end of a small line, so a player spent the energy to teleport to a
 * closed project. A waiting card now says when it opens first, by the player's own clock.
 * Run: node --test tests/project-opens-when-1776.test.js
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { clockWhen, opensWhen, waitShort } from '../public/js/opens-when.js?v=be99d655';
import { needEntry, projectEntry, statusLine, waitLine } from '../public/js/projects-tracker.js?v=3475891c';
import { needsSummary } from '../public/js/ui/projects-sheet.js?v=d2aa7685';
import { featuredPillText, featuredStatus } from '../public/js/featured-project.js?v=485716de';
import { mergePersonalRow, rowFromServer } from '../public/js/street-jobs-mp.js?v=0ca1646d';
import { normalizeStreetJobState } from '../public/js/street-jobs.js?v=a45bfb57';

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
  it('reopened #1776: featured card preserves personal cap from project_mine / project_state instead of saying "you can do now"', () => {
    const liftsAt = now + 4 * H;
    // Broadcast project_featured row has reader=0 (no mine, no cap/capLeft/capLiftsAt).
    const shared = rowFromServer({ phase: 0, got: { r1: 4 }, started: now - H }, 0);
    // Player's own row from project_mine / project_state has reached their share cap on r1.
    const own = rowFromServer({ phase: 0, got: { r1: 4 }, mine: { c1: 40 }, started: now - H, cap: { r1: 2 }, capLeft: { r1: 0 }, capLiftsAt: liftsAt }, 0);
    const merged = mergePersonalRow(shared, own);
    assert.deepEqual(merged.cap, { r1: 2 });
    assert.deepEqual(merged.capLeft, { r1: 0 });
    assert.equal(merged.capLiftsAt, liftsAt);
    const catalog = {
      jobs: { 'clean-test': { kind: 'upkeep', label: 'Sabudana Tower', hub: 'Aranna', divisor: 1, phases: [{ classTsid: 'c1', name: 'Clean' }] } },
      classes: { c1: { requirements: [{ id: 'r1', type: 'item', classId: 'cherry', num: 10, baseCost: 10, group: 1, bucket: 'items' }] } },
      byStreet: { G1: ['clean-test'] },
    };
    const e = projectEntry(normalizeStreetJobState({ initialized: true }), catalog, 'clean-test', merged, { now, ctx });
    assert.equal(e.needs.length, 1);
    assert.equal(e.needs[0].can, 'wait');
    assert.doesNotMatch(needsSummary(e.needs, e.waiting), /you can do now/);
    const line = waitLine(e, now);
    assert.match(line?.text || '', /done your share/);
    assert.match(line?.note || '', /4 hours/);

    // When the featured project moves to a later phase, stale cap fields from an earlier phase are dropped.
    const nextPhase = mergePersonalRow(rowFromServer({ phase: 1, got: {}, started: now }, 0), own);
    assert.equal(nextPhase.cap, undefined);
    assert.deepEqual(nextPhase.mine, { c1: 40 });

    // Both featuredEntry() and aheadRow() overlay personal cap via mergePersonalRow().
    const src = readFileSync(new URL('../public/js/features/street-jobs-feature.js', import.meta.url), 'utf8');
    assert.match(src, /mergePersonalRow\(rowFromServer\(featured\.row/);
    assert.doesNotMatch(src, /\{\s*\.\.\.rowFromServer\(featured\.row[^}]*mine:\s*own\?\.mine\s*\|\|\s*\{\}\s*\}/);
  });
});

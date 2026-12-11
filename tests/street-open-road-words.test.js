/**
 * Road wording (chat 2026-12-09, no ticket): a finished street project said "The road to <street> is
 * open!" to everyone on its board's street, and its finish dialog said "the road from <board street>
 * is open", even when no road joins the two. Job 745: Medam Mads's board is on Chingam Chai, and
 * Koumbahm Bahm, still closed, stands between them. The road is named open only when a road joins
 * them (the server's roads: signposts and unlocked doors); otherwise the words say the street is open
 * and that the Teleportation Script takes you there.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { roadJoins, streetGraph } from '../public/js/street-graph.js?v=3ef25a3e';
import { streetOpenWords } from '../public/js/street-jobs.js?v=69601e19';
import { HAS_SERVER, serverPath } from '../tools/repos.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const graph = streetGraph(JSON.parse(read('public/assets/content/signpost-graph.json')));
const jobs = JSON.parse(read('public/assets/content/street-jobs.json')).jobs;
const CHINGAM_CHAI = 'GUV5DRKRFNF2BNO';
const KOUMBAHM_BAHM = 'GUV3TN6CIDF2DL5';

describe('a finished street project names the road open only when one joins them', () => {
  it('job 745: no road joins Chingam Chai and Medam Mads; Koumbahm Bahm joins both', () => {
    const job = jobs['745'];
    assert.equal(job.label, 'Medam Mads');
    assert.deepEqual(job.connecting, [CHINGAM_CHAI]);
    assert.equal(roadJoins(graph, CHINGAM_CHAI, job.street), false);
    assert.equal(roadJoins(graph, KOUMBAHM_BAHM, job.street), true);
    assert.equal(roadJoins(graph, job.street, KOUMBAHM_BAHM), true, 'either way');
  });

  it('agrees with the server\'s roads for every street project (signposts and unlocked doors)', () => {
    const roads = JSON.parse(read('public/assets/content/signpost-graph.json'));
    // The server's roads (data/projects.json), when its repo is beside the game (tools/repos.mjs).
    const server = HAS_SERVER ? JSON.parse(readFileSync(serverPath('data', 'projects.json'), 'utf8')).roads : null;
    const apart = [];
    for (const [id, job] of Object.entries(jobs)) {
      if (job.kind !== 'street') continue;
      const joined = job.connecting.some((b) => roadJoins(graph, b, job.street));
      if (!joined) apart.push(id);
      if (server) {
        const s = job.connecting.some((b) => (server[b] || []).includes(job.street) || (server[job.street] || []).includes(b));
        assert.equal(joined, s, `job ${id}`);
      }
    }
    assert.ok(roads.streets);
    assert.ok(apart.includes('745'), apart.join(','));
    assert.ok(apart.length < 10, `few boards stand a street away: ${apart.join(',')}`);
  });

  it('the words: a road, no road, the roads not loaded', () => {
    const job = { label: 'Medam Mads' };
    const yes = streetOpenWords(job, { fromLabel: 'Koumbahm Bahm', road: true });
    assert.equal(yes.toast, 'The road to Medam Mads is open!');
    assert.equal(yes.finish, "You've been given a Teleportation Script to take you to Medam Mads, and the road from Koumbahm Bahm is open.");
    const no = streetOpenWords(job, { fromLabel: 'Chingam Chai', road: false });
    for (const text of Object.values(no)) {
      assert.doesNotMatch(text, /road (to|from) \S.* is open/, text);
      assert.match(text, /Teleportation Script/);
      assert.doesNotMatch(text, /—/, 'no em-dash');
    }
    assert.equal(no.toast, 'Medam Mads is open! No road leads there from Chingam Chai yet, but a Teleportation Script will take you.');
    assert.equal(no.finish, "You've been given a Teleportation Script to take you to Medam Mads. No road leads there from Chingam Chai yet, so read the script in your pack to go there.");
    const unknown = streetOpenWords(job, { fromLabel: 'Chingam Chai', road: null });
    assert.equal(unknown.toast, 'Medam Mads is open!');
    assert.doesNotMatch(Object.values(unknown).join(' '), /road/);
  });

  it('street-jobs-feature says it through openWords in all three places', () => {
    const src = read('public/js/features/street-jobs-feature.js');
    assert.doesNotMatch(src, /`The road to \$\{job\.label\} is open/);
    assert.doesNotMatch(src, /and the road from \$\{streetLabel\(from\)\} is open/);
    assert.equal(src.match(/(?<!function )openWords\(job, /g)?.length, 3);
  });
});

/**
 * Report #780: an administrator featured Mien Evoke (job 300) with four unbuilt street projects
 * before its board, and the Projects panel showed it as featured with no way to reach it. The
 * server now features the first step on the road instead (groddle-afternoon-server
 * projects_featured.go featuredRoad); the page also refuses to show a featured project whose board
 * stands out of reach (js/featured-project.js featuredInReach, street-jobs-feature.js featuredShown).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { featuredFromServer, featuredInReach } from '../public/js/featured-project.js?v=c1cf482c';
import { closedForEveryone, freeWays, openWorld } from '../public/js/open-roads.js?v=3c207c57';
import { TELEPORTERS } from '../public/js/hidden-floors.js?v=023336cb';
import { WINTRY_PORTAL_TELEPORTERS } from '../public/js/wintry-portal.js?v=1437deda';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const readJson = (rel) => JSON.parse(read(rel));
const offersOf = (catalog, id) => Object.entries(catalog.byStreet).filter(([, ids]) => ids.includes(id)).map(([t]) => t.replace(/^L/, 'G'));

describe('#780: the featured card only for a project players can reach', () => {
  it('reads reach from the board, any offering street, or an upgrade street, and trusts the server while the roads load', () => {
    const f = featuredFromServer({ job: '3', kind: 'street', street: 'GX', board: 'GB', label: 'Ex Lane' });
    const reach = new Set(['GS', 'GA']);
    assert.equal(featuredInReach(f, { kind: 'street', street: 'GX' }, ['GB'], reach), false);
    assert.equal(featuredInReach(f, { kind: 'street', street: 'GX' }, ['GB', 'GA'], reach), true, 'another offering street in reach');
    assert.equal(featuredInReach({ ...f, board: 'GA' }, { kind: 'street', street: 'GX' }, [], reach), true, 'the server board in reach');
    const up = featuredFromServer({ job: '7', kind: 'upgrade', street: 'GA', board: 'GA', label: 'Ay Way' });
    assert.equal(featuredInReach(up, { kind: 'upgrade', street: 'GA' }, [], reach), true);
    assert.equal(featuredInReach(up, { kind: 'upgrade', street: 'GQ' }, [], reach), false);
    assert.equal(featuredInReach(f, null, [], null), true, 'roads still loading');
    assert.equal(featuredInReach(null, null, [], reach), false);
  });

  it('Mien Evoke (job 300) on a new world is held back; a project on the open world shows', () => {
    const catalog = readJson('public/assets/content/street-jobs.json');
    const index = readJson('public/assets/streets/index.json');
    const graph = readJson('public/assets/content/signpost-graph.json');
    const rows = Object.fromEntries(Object.entries(catalog.jobs).filter(([, j]) => j.builtFromStart).map(([id]) => [id, { doneAt: 1 }]));
    const closed = closedForEveryone(catalog, rows, { starters: [index.default] });
    const reach = openWorld(graph, { closed, starter: index.default, free: freeWays([...TELEPORTERS, ...WINTRY_PORTAL_TELEPORTERS]) });
    const job = catalog.jobs['300'];
    assert.equal(job.label, 'Mien Evoke');
    const sent = featuredFromServer({ job: '300', kind: 'street', street: job.street, board: 'GHVD0VVK8U2262J', label: job.label, hub: job.hub, by: 'admin' });
    assert.equal(featuredInReach(sent, job, offersOf(catalog, '300'), reach), false, 'report #780: its board stands past four unbuilt streets');
    // One with its board in the open world shows.
    const [id] = Object.entries(catalog.jobs).find(([jid, j]) => j.kind === 'street' && !rows[jid] && closed.includes(j.street) && offersOf(catalog, jid).some((t) => reach.has(t))) || [];
    assert.ok(id, 'a new world has a reachable street project');
    const ok = featuredFromServer({ job: id, kind: 'street', street: catalog.jobs[id].street, board: offersOf(catalog, id)[0], label: catalog.jobs[id].label });
    assert.equal(featuredInReach(ok, catalog.jobs[id], offersOf(catalog, id), reach), true);
  });

  it('the board feature shows project_featured only through the reach guard', () => {
    const feature = read('public/js/features/street-jobs-feature.js');
    assert.match(feature, /const shown = featuredShown\(engine, next\);/);
    assert.match(feature, /featuredInReach\(f, jobDef\(catalog, f\.jobId\), offersOf\(f\.jobId\), reach\)/);
    assert.match(feature, /f\.subway \? openBySubway\(\) : openForEveryone\(\)/, 'a "by subway" pick is checked with the subway');
    assert.match(feature, /waitingWorld\(\) \? null/, 'before project_world nothing is held back');
    assert.match(feature, /ways\?\.then\(\(\) => recheckFeatured\(engine\)\)/, 'checked again once the roads load');
  });
});

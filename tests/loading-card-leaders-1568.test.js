// #1568: the loading card credited whoever was looking at 100% for a street's finished upgrade.
// The leaders now come from the upgrade's own record (street-jobs-mp.js upgradeLeadersOf): online
// the server's top contributors of the last phase, solo the player's own part, and none for an
// upgrade nobody here contributed to (the world-built ones). Glitch: location.js 3201-3229 (top 3).
import test from 'node:test';
import assert from 'node:assert/strict';
import { upgradeLeadersOf } from '../public/js/street-jobs-mp.js?v=0ca1646d';
import { loadingCardDetails } from '../public/js/exploration.js?v=cf3bf47f';

const def = { requirements: [{ num: 10, baseCost: 10 }] };
const job = { kind: 'upgrade', phases: [{ classTsid: 'p1' }, { classTsid: 'p2' }] };

test('online: the top 3 of the last phase, with their shares, whoever is looking', () => {
  const row = { top: [{ id: 7, name: 'Ada', cost: 50 }, { id: 8, name: 'Bo', cost: 30 }, { id: 9, name: 'Cy', cost: 15 }, { id: 10, name: 'Di', cost: 5 }] };
  const leaders = upgradeLeadersOf(row, job, def, 1, { shared: true, playerLabel: 'Viewer' });
  assert.deepEqual(leaders.map((l) => l.name), ['Ada', 'Bo', 'Cy']);
  assert.ok(leaders.every((l) => l.contributions > 0 && l.contributions <= 100));
  const html = loadingCardDetails({ upgradedAt: Date.now() - 86_400_000, leaders }).upgradeHtml;
  assert.match(html, /Ada/);
  assert.doesNotMatch(html, /Viewer/);
});

test('a world-built upgrade (no contributors) names nobody, never the viewer', () => {
  assert.deepEqual(upgradeLeadersOf({ top: [] }, job, def, 1, { shared: true, playerLabel: 'Viewer' }), []);
  assert.deepEqual(upgradeLeadersOf({ mine: {} }, job, def, 1, { shared: false, playerLabel: 'Viewer' }), []);
  const html = loadingCardDetails({ upgradedAt: Date.now() - 86_400_000, leaders: [] }).upgradeHtml;
  assert.doesNotMatch(html, /Viewer|Led by/);
});

test('solo: the player is credited with their own part of the last phase', () => {
  const leaders = upgradeLeadersOf({ mine: { p2: 25 } }, job, def, 1, { shared: false, playerLabel: 'Me' });
  assert.equal(leaders.length, 1);
  assert.equal(leaders[0].name, 'Me');
  assert.ok(leaders[0].contributions > 0);
});

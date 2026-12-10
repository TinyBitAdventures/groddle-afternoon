/**
 * The Groups window freeze (Austin 2026-12-10, Chrome locked up on Menu > Groups): every redraw of a row
 * whose crest was still being asked for queued another redraw in hall-extras-feature crestWaiters, and
 * each answer ran them all, each queueing one more per crest still out. With Find Groups' public groups
 * listed the redraws multiplied (5, 65, 725, 7325...). The waiters are a Set, the window's redraw is
 * one coalesced function, and a bank already being fetched is not asked for again.
 */
//
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SPIKE = new URL('../public/js', import.meta.url).pathname;

// The least of a page: createSite reads document.baseURI; groupPic returns null (no DOM) for a group with no crest.
globalThis.document = { baseURI: 'https://groddle.localhost/play/online/', getElementById: () => ({}), head: { append() {} }, createElement: () => ({ setAttribute() {}, append() {} }) };
globalThis.GRODDLE_MP_BOOT = { nonce: '0123456789' };

// The site: crests and extras answers held until the test lets them go.
const held = [];
globalThis.fetch = (url) => new Promise((resolve) => {
  held.push({ url: String(url), answer: () => {
    const u = new URL(String(url));
    const body = u.pathname.endsWith('/groups/crests')
      ? { crests: Object.fromEntries(u.searchParams.get('ids').split(',').map((id) => [id, null])) }
      : { group: { id: 1, name: 'G' }, member: true, bank: { balance: 0, log: [] }, crest: null };
    resolve({ ok: true, status: 200, headers: { get: () => null }, json: async () => body });
  } });
});

const { hallExtrasFeature } = await import(pathToFileURL(join(SPIKE, 'features/hall-extras-feature.js')).href);
const feature = hallExtrasFeature;

it('a Find Groups list of 12 uncrested public groups does not render thousands of times', async () => {
  const engine = { mode: 'multiplayer', query: (k) => (k === 'realtimeClient' ? { state: 'online', me: { hallExtras: true } } : null), setData() {} };
  const K = 12;
  const CAP = 20000;
  let renders = 0;
  const render = () => {
    renders += 1;
    if (renders > CAP) throw new Error('runaway');
    for (let gid = 100; gid < 100 + K; gid += 1) feature.groupPic({ id: gid }, engine);
  };
  // groups-feature myGroupRow hands its render over (rerenderGroups).
  feature.groupExtrasSection({ group: { id: 1 }, rerender: render }, engine);
  // The window opening: render, refresh's render, the list's render, the search's render, while the crests are out.
  for (let i = 0; i < 4; i += 1) render();
  const before = renders;
  let runaway = false;
  const steps = [];
  // The crest answers come back one at a time.
  while (held.length) {
    const h = held.shift();
    try {
      h.answer();
      await new Promise((r) => setTimeout(r, 0));
    } catch {
      runaway = true;
    }
    steps.push(renders);
    if (renders > CAP) { runaway = true; break; }
  }
  console.log(`renders before answers: ${before}; after each answer: ${steps.join(', ')}; total ${renders}${runaway || renders > CAP ? ' (stopped at the cap)' : ''}`);
  assert.ok(renders < 100, `the Groups window rendered ${renders} times for ${K} crests`);
});

/**
 * #1045 (R59): standing still made about 7 MB/s of throwaway objects (Oktyabrya at night, Chrome: the
 * JS heap climbed 50 to 73 MB and was cleared every 3 s), which slower computers feel as GC stutter.
 * The sites that made most of it now keep what they work out, or read without copying:
 *
 * - imagination.js imaginationPhysics: the physics cards listed once, owned read in place (was a key
 *   list, a Set, a filter and a sort every movement step); feature-host physics: its factor names once.
 * - seasons.js urDate: the last minute's date kept (the date turns on the hour); new-ur.js
 *   urMidnightOf and each year's eve worked out once.
 * - bags-feature opts: no copy of every label (layoutPack reads the catalog's own), the catalog's order
 *   one kept list (inventory.js itemCatalogClasses); pack-slots classOrder without a joined copy.
 * - mailbox.js unreadMailCount: counted off the saved rows (homeContext asks every frame).
 * - hell.js isPooped and lowEnergyNow, street-jobs appliedUpgrade, quest-rooms roomForStreet,
 *   quest-instances questsWaitingToStart, help-mine's pick check: no copy of state each frame.
 * - meteor-shower.js drawMeteorStreaks: each streak's shapes built once and moved (tests/meteor-shower).
 *
 * Unit part: each fixed site gives the answers it gave before (a copy of the old code here).
 * Browser part: stand still on Oktyabrya at night for 15 s (CDP sampling heap profile, collected
 * objects included) and fail over IDLE_ALLOC_BUDGET MB/s. Measured 2026-12-06 (Chrome, Framework
 * laptop): 7.0 MB/s before, about 4.0 after (QA tool: tools/qa/idle-alloc.mjs). Holds the browser lock.
 * Run: node --test tests/idle-alloc-budget.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { join } from 'node:path';
import { IMAGINATION_UPGRADES, imaginationPhysics, SOURCE_DEFAULT_PHYSICS } from '../public/js/imagination.js?v=db4f5b36';
import { urDate } from '../public/js/seasons.js?v=7f2fd51a';
import { newUrMidnights, newUrMoment, urMidnightOf } from '../public/js/new-ur.js?v=aee72b91';
import { listMailboxMessages, unreadMailCount } from '../public/js/mailbox.js?v=d04b8238';
import { isPooped, lowEnergyNow, normalizeHellState, shouldWarnLowEnergy } from '../public/js/hell.js?v=542c0e6f';
import { ROOM_STREETS, roomForStreet } from '../public/js/quest-rooms/catalog.js?v=5ed103d4';
import { ITEM_CATALOG, ensureItem, itemCatalogClasses } from '../public/js/inventory.js?v=a765eb41';
import { appliedUpgrade } from '../public/js/street-jobs.js?v=64a90119';

const root = join(import.meta.dirname, '..');
let chromium = null;
try { await import('../tools/qa/playwright-env.mjs'); chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

/** MB/s of allocation standing still on Oktyabrya (after #1045: about 4.0; before: 7.0). */
export const IDLE_ALLOC_BUDGET = 5;

/** A small seeded random (the same cases every run). */
function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

describe('#1045: the fixed sites answer as before', () => {
  it('imaginationPhysics: the cards listed once give the old stacking (arrays, Sets, junk)', () => {
    const old = (owned) => {
      const set = owned instanceof Set ? owned : new Set(Array.isArray(owned) ? owned : []);
      const out = { ...SOURCE_DEFAULT_PHYSICS, can_3_jump: 0, multiplier_3_jump: 1, can_wall_jump: 0 };
      const order = (id) => { const m = id.match(/_(\d+)$/); return m ? Number(m[1]) : 0; };
      const ids = Object.keys(IMAGINATION_UPGRADES)
        .filter((id) => set.has(id) && IMAGINATION_UPGRADES[id].rewards.some((r) => r.type === 1))
        .sort((a, b) => order(a) - order(b));
      for (const id of ids) {
        const data = IMAGINATION_UPGRADES[id].rewards.find((r) => r.type === 1).data;
        for (const key of ['vx_max', 'vy_jump', 'gravity', 'can_3_jump', 'multiplier_3_jump', 'can_wall_jump']) {
          if (data[key] !== undefined && data[key] !== null) out[key] = data[key];
        }
      }
      return out;
    };
    const all = Object.keys(IMAGINATION_UPGRADES);
    const physicsIds = all.filter((id) => IMAGINATION_UPGRADES[id].rewards.some((r) => r.type === 1));
    assert.ok(physicsIds.length >= 6, 'walk, jump and triple jump cards');
    const r = rand(1045);
    const cases = [[], null, 'walk_speed_1', {}, physicsIds, [...physicsIds].reverse(), all];
    for (let i = 0; i < 200; i++) cases.push(all.filter(() => r() < 0.1).concat(physicsIds.filter(() => r() < 0.4)));
    for (const owned of cases) {
      assert.deepEqual(imaginationPhysics(owned), old(owned));
      if (Array.isArray(owned)) assert.deepEqual(imaginationPhysics(new Set(owned)), old(new Set(owned)));
    }
  });

  it('urDate: the kept minute answers as Intl does, across midnights and the clock changes', () => {
    const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', year: 'numeric', month: 'numeric', day: 'numeric' });
    const fresh = (t) => { const p = Object.fromEntries(fmt.formatToParts(new Date(t)).map((x) => [x.type, x.value])); return { y: +p.year, m: +p.month, d: +p.day }; };
    // Every 7 minutes over 2026's spring and autumn changes and New Year, asked twice each (the kept minute).
    for (const [from, to] of [[Date.UTC(2026, 2, 7), Date.UTC(2026, 2, 10)], [Date.UTC(2026, 9, 31), Date.UTC(2026, 10, 3)], [Date.UTC(2026, 11, 31), Date.UTC(2027, 0, 2)]]) {
      for (let t = from; t < to; t += 7 * 60_000 + 13_000) {
        assert.deepEqual(urDate(t), fresh(t), new Date(t).toISOString());
        assert.deepEqual(urDate(t + 999), fresh(t + 999));
      }
    }
    const a = urDate(Date.UTC(2026, 5, 1, 12));
    a.y = 1;
    assert.equal(urDate(Date.UTC(2026, 5, 1, 12)).y, 2026, 'a caller changing its answer changes nothing kept');
    assert.deepEqual(urDate(new Date(Date.UTC(2026, 5, 1, 12))), { y: 2026, m: 6, d: 1 }, 'a Date still works');
    assert.throws(() => urDate(NaN), RangeError, 'no time is no date, as before');
  });

  it('New Ur: the kept midnights and eves are the same, and a caller cannot change them', () => {
    const list = newUrMidnights(2026);
    assert.equal(list.length, 6);
    list.pop();
    list.push('junk');
    assert.equal(newUrMidnights(2026).length, 6, 'each caller gets its own list');
    assert.equal(newUrMidnights(2026).at(-1).index, 6);
    assert.ok(Object.isFrozen(newUrMidnights(2026)[0]));
    assert.equal(urMidnightOf(2026, 12, 31), urMidnightOf(2026, 12, 31));
    assert.equal(new Date(urMidnightOf(2026, 12, 31)).toISOString(), '2026-12-31T08:00:00.000Z', 'PST midnight');
    assert.equal(new Date(urMidnightOf(2026, 7, 4)).toISOString(), '2026-07-04T07:00:00.000Z', 'PDT midnight');
    const big = newUrMidnights(2026).find((m) => m.big);
    assert.equal(newUrMoment(big.at - 30_000).phase, 'big');
    assert.equal(newUrMoment(Date.UTC(2026, 5, 1)).phase, 'none');
  });

  it('unreadMailCount: counted off the saved rows, the same count as the listed letters', () => {
    const old = (state, now) => listMailboxMessages(state, { now }).filter((m) => !m.read).length;
    const r = rand(77);
    const pick = (...xs) => xs[Math.floor(r() * xs.length)];
    const now = Date.UTC(2026, 11, 6, 12);
    for (let n = 0; n < 300; n++) {
      const messages = [];
      const count = pick(0, 1, 3, 12, 260);
      for (let i = 0; i < count; i++) {
        messages.push(pick(null, undefined, 'x', {
          id: pick('a', 'b', ''),
          read: pick(true, false, 'yes', undefined),
          is_read: pick(true, undefined),
          archived: pick(true, false, 1),
          deleted: pick(true, false, undefined),
          outgoing: pick(true, false, undefined),
          sentAt: pick(now - 5000, now + 5000, 'soon', undefined, null, -3),
          received: pick(now - 1, undefined),
          deliveryAt: pick(now, now + 1, now - 1, undefined, null, 'later', Infinity),
          delivery_time: pick(now + 10, now - 10, undefined),
        }));
      }
      const state = pick({ messages }, { messages: 'none' }, null, undefined, {});
      for (const at of [now, now - 10_000, now + 10_000]) assert.equal(unreadMailCount(state, at), old(state, at));
      assert.equal(unreadMailCount(state), old(state, Date.now()));
    }
  });

  it('isPooped and the low-energy check read the same as the normalized state', () => {
    const now = Date.UTC(2026, 11, 6);
    const old = (state, t) => { const s = normalizeHellState(state); return !s.pooped || t >= s.pooped.expiresAt ? null : s.pooped.kind; };
    for (const pooped of [null, undefined, 'x', {}, { kind: 'pooped', expiresAt: now + 5 }, { kind: 'super_pooped', expiresAt: now - 5 }, { kind: 'super_pooped', expiresAt: 'soon' }, { kind: 'pooped' }, { kind: 'stinky', expiresAt: now + 5 }]) {
      for (const state of [{ pooped }, { pooped, isDead: true }]) {
        for (const t of [now, now + 10]) assert.equal(isPooped(state, t), old(state, t), JSON.stringify(state));
      }
    }
    assert.equal(isPooped(null, now), null);
    assert.equal(isPooped(undefined, now), null);
    // Above 10% energy shouldWarnLowEnergy never warns, so hell-feature skips the check.
    for (const energy of [0, 5, 10, 11, 50, 100, 'x', undefined]) {
      const pc = { energy, energyMax: 100 };
      if (!lowEnergyNow(pc)) assert.equal(shouldWarnLowEnergy(pc, {}, now), null, `energy ${energy}`);
    }
    assert.equal(lowEnergyNow({ energy: 10, energyMax: 100 }), true);
    assert.equal(lowEnergyNow({ energy: 11, energyMax: 100 }), false);
  });

  it('roomForStreet: the turned-round index finds the first room listing a street, either prefix', () => {
    const old = (tsid) => {
      const key = String(tsid || '').slice(1);
      if (!key) return null;
      for (const [roomId, streets] of Object.entries(ROOM_STREETS)) if (streets.some((t) => t.slice(1) === key)) return roomId;
      return null;
    };
    const asked = [null, '', 'G', 'GNOSUCHSTREET00', ...Object.values(ROOM_STREETS).flat()];
    for (const t of [...asked]) if (t) asked.push(`L${t.slice(1)}`, `G${t.slice(1)}`);
    for (const t of asked) assert.equal(roomForStreet(t), old(t), String(t));
  });

  it('appliedUpgrade: walked in place, the same option', () => {
    const catalog = {
      jobs: { a: { kind: 'street', street: 'GA1' }, b: { kind: 'upgrade', street: 'GA1' }, c: { kind: 'upgrade', street: 'GA1' } },
      upgrades: { GA1: { options: [{ id: 'one' }, { id: 'two' }] } },
    };
    assert.equal(appliedUpgrade({ jobs: {} }, catalog, 'GA1'), null);
    assert.equal(appliedUpgrade({ jobs: { c: { doneAt: 1, option: 'two' } } }, catalog, 'GA1').id, 'two');
    assert.equal(appliedUpgrade({ jobs: { b: { doneAt: 1, option: 'one' }, c: { doneAt: 1, option: 'two' } } }, catalog, 'GA1').id, 'one', 'the first job in order');
    assert.equal(appliedUpgrade({ jobs: {} }, {}, 'GA1'), null);
  });

  it('itemCatalogClasses: the catalog\'s order, kept until a new class arrives', () => {
    const a = itemCatalogClasses();
    assert.deepEqual([...a], Object.keys(ITEM_CATALOG));
    assert.equal(itemCatalogClasses(), a, 'kept');
    assert.ok(Object.isFrozen(a));
    ensureItem(a[0], { label: 'Relabelled' });
    assert.equal(itemCatalogClasses(), a, 'a relabel keeps the order');
    ensureItem('qa_idle_alloc_1045_thing', { label: 'Thing' });
    assert.notEqual(itemCatalogClasses(), a);
    assert.equal(itemCatalogClasses().at(-1), 'qa_idle_alloc_1045_thing');
    assert.deepEqual([...itemCatalogClasses()], Object.keys(ITEM_CATALOG));
  });
});

describe('#1045: standing still on Oktyabrya at night stays under the allocation budget', { skip: !chromium && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import('../tools/qa/serve.mjs');
    h.server = await startServer({ root: join(root, 'public') });
  });
  after(async () => {
    await h.server?.stop();
  });

  it(`under ${IDLE_ALLOC_BUDGET} MB/s over 15 s`, { timeout: 30 * 60_000 }, async () => {
    const { measureIdleAlloc } = await import('../tools/qa/idle-alloc.mjs');
    const res = await measureIdleAlloc({ port: h.server.address().port, query: 'streetdemo=GIF101NCNU112O2&timedemo=night', seconds: 15, label: 'idle-alloc-budget' });
    const top = res.top.slice(0, 8).map((t) => `${t.MB} MB ${t.site}`).join('\n  ');
    assert.ok(res.MBps < IDLE_ALLOC_BUDGET, `${res.MBps} MB/s standing still (budget ${IDLE_ALLOC_BUDGET}); top sites:\n  ${top}`);
  });
});

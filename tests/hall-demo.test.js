/**
 * The group hall solo demo (lane hallon, Austin 2026-12-07: "a SOLO DEMO so Austin can explore
 * everything without an account"): js/hall-demo.js stands in for the site and the realtime server on
 * a solo page with ?halldemo=, at each build and upgrade stage, with an open house switch. Here: its
 * link's switches, that the online page never runs it, its site's rules (the stage 1 decisions: the
 * founder and officers decide, a box is its stocker's, what is placed stays the hall's), its project
 * rows (an upgrade waits for its Start), and the machine room's arch door asking out or in.
 *
 * Run: node --test tests/hall-demo.test.js
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { readFileSync } from 'node:fs';

import {
  HALL_DEMO_GROUP,
  HALL_DEMO_JOB,
  HALL_DEMO_SPOTS,
  hallDemoSpots,
  decorChange,
  hallDemoClient,
  hallDemoFrom,
  hallDemoGroups,
  hallDemoLevel,
  hallDemoOpen,
  hallDemoRows,
  hallDemoSite,
  hallLive,
  setHallDemo,
} from '../public/js/hall-demo.js?v=c720b3bb';
import { mergeHalls, rowFromServer } from '../public/js/street-jobs-mp.js?v=0ca1646d';
import { hallUpgradeBegun } from '../public/js/group-hall-upgrades.js?v=39c307d6';
import { oneClickChoice } from '../public/js/world-context-menu.js?v=d0650ab9';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';

// The hall demo turns the held-back hall work on in its page (js/group-hall-lot.js HALL_QA_PARAMS); so do these tests.
setHallFeatures(true);

const catalog = () => {
  const c = JSON.parse(readFileSync(new URL('../public/assets/content/street-jobs.json', import.meta.url), 'utf8'));
  mergeHalls(c);
  return c;
};

afterEach(() => setHallDemo(null));

describe('the link (js/hall-demo.js hallDemoFrom)', () => {
  it('reads its stage, start, role and open house; a build stage starts at the lot', () => {
    assert.equal(hallDemoFrom('?autostart=1', 'solo'), null, 'no ?halldemo=: no demo');
    const d = hallDemoFrom('?halldemo=mansion&hallstart=room&hallrole=officer&hallopen=1', 'solo');
    assert.deepEqual([d.stage, d.start, d.role, d.open], ['mansion', 'room', 'officer', true]);
    assert.equal(hallDemoFrom('?halldemo=nonsense', 'solo').stage, 'built');
    // Someone outside the group, in an open house (the door check, 2026-12-07).
    const v = hallDemoFrom('?halldemo=clubhouse&hallrole=visitor', 'solo');
    assert.deepEqual([v.visitor, v.open, v.role], [true, true, 'member']);
    const o = hallDemoFrom('?halldemo=built&hallrole=outsider', 'solo');
    assert.deepEqual([o.visitor, o.open], [true, false], 'outside the group, no open house');
    assert.equal(hallDemoFrom('?halldemo=build&hallstart=room', 'solo').start, 'lot');
    assert.deepEqual(['built', 'build', 'garden', 'clubhouse', 'mining', 'mansion'].map((s) => hallDemoLevel(s)), [0, 0, 0, 1, 1, 2]);
  });

  it('&halljob= runs it on another built hall (lane libfind): its lot, its street, by its Bookcase; 692 otherwise', () => {
    const d = hallDemoFrom('?halldemo=mansion&halljob=689&hallstart=library', 'solo');
    assert.equal(d.job, '689');
    // By its Bookcase (world 2580 since #1505 moved it onto the flat right terrace), 250 px toward its charter wall (-2490),
    // on its street (screen px).
    assert.deepEqual(d.at, { tsid: 'GIF3E4IKDPB2SCK', x: 5330, y: 873 });
    assert.equal(hallDemoFrom('?halldemo=mansion&halljob=689&hallstart=room', 'solo').at.tsid, HALL_STREET_JOBS['689'].lot, 'the room: in from its own lot');
    assert.equal(hallDemoFrom('?halldemo=mansion&halljob=1234', 'solo').job, '692', 'not a hall: the demo\'s own');
    assert.equal(hallDemoFrom('?halldemo=mansion', 'solo').job, '692');
    assert.equal(hallDemoSpots('692'), HALL_DEMO_SPOTS);
    try {
      setHallDemo('?halldemo=mansion&halljob=689');
      assert.equal(HALL_DEMO_JOB, '689');
      assert.ok(Object.keys(hallDemoRows(catalog())).every((id) => id === '689' || id.startsWith('hall689-')), Object.keys(hallDemoRows(catalog())).join(' '));
    } finally {
      setHallDemo(null);
    }
    assert.equal(HALL_DEMO_JOB, '692');
  });

  it('never runs online, and the online page strips its query string before any module loads', () => {
    assert.equal(hallDemoFrom('?halldemo=built', 'multiplayer'), null);
    assert.equal(hallLive({ mode: 'solo' }), false, 'no demo: solo is solo');
    setHallDemo('?halldemo=built');
    assert.equal(hallLive({ mode: 'solo' }), true);
  });
});

describe('the stand-ins', () => {
  it('you found the Zebra Club, which owns the hall; its open house when asked', async () => {
    setHallDemo('?halldemo=built&hallopen=1');
    const [g] = hallDemoGroups();
    assert.equal(g.name, HALL_DEMO_GROUP.name);
    assert.equal(g.role, 'admin');
    assert.equal(g.hall.job, HALL_DEMO_JOB);
    assert.equal(hallDemoOpen()[0].job, HALL_DEMO_JOB);
    setHallDemo('?halldemo=build');
    assert.equal(hallDemoGroups()[0].hall, null, 'mid-build: no hall yet');
    assert.deepEqual(hallDemoOpen(), []);
  });

  it('what is placed in the hall stays the hall\'s: holdings may rise from a pack, never fall', async () => {
    const before = { placed: [{ id: 1, classTsid: 'furniture_chair' }], storage: { furniture_rug: 1 } };
    assert.deepEqual(decorChange(before, { placed: [], storage: { furniture_chair: 1, furniture_rug: 1 } }), { ok: true, gave: {} }, 'put away: still the hall\'s');
    assert.deepEqual(decorChange(before, { ...before, placed: [...before.placed, { id: 2, classTsid: 'furniture_bed' }] }), { ok: true, gave: { furniture_bed: 1 } }, 'placed from the pack');
    assert.equal(decorChange(before, { placed: [], storage: { furniture_rug: 1 } }).ok, false, 'to a pack: refused');
    setHallDemo('?halldemo=built');
    const site = hallDemoSite();
    const a = await site.hall(1);
    await assert.rejects(site.decor(1, { rev: a.rev, decor: { ...a.decor, placed: [] } }), /belongs to the hall/);
  });

  it('a box is its stocker\'s; the founder and officers open the hall and start projects, a member does not', async () => {
    setHallDemo('?halldemo=built');
    const site = hallDemoSite();
    const { boxes } = await site.hall(1);
    assert.equal(boxes.find((b) => b.uid === 2).mine, true);
    assert.equal(boxes.find((b) => b.uid === 1).mine, false);
    await assert.rejects(site.price(1, 1, 9), /another member's/);
    assert.equal((await site.price(1, 2, 30)).box.price, 30);
    assert.equal((await site.collect(1, 2)).currants, 75, 'your box\'s takings are yours');
    assert.equal((await site.upgrade(1, 'garden')).status, 'started');
    setHallDemo('?halldemo=built&hallrole=member');
    const member = hallDemoSite();
    await assert.rejects(member.open(1), /administrator and officers/);
    await assert.rejects(member.upgrade(1, 'garden'), /administrator and officers/);
  });

  it('the realtime stand-in moves the cabinet and sells from the shop', async () => {
    setHallDemo('?halldemo=built');
    const c = hallDemoClient();
    assert.equal(c.state, 'online');
    const got = await new Promise((resolve) => {
      c.on('msg:hall_sdb_bought', resolve);
      c.send('hall_sdb_buy', { op: 'hsdb-1', uid: 1, count: 2 });
    });
    assert.deepEqual([got.status, got.class, got.n, got.total], ['settled', 'cherry', 2, 8]);
  });
});

describe('the projects (hallDemoRows)', () => {
  it('mid-build: the hall claimed, its last phase half done', () => {
    setHallDemo('?halldemo=build');
    const rows = hallDemoRows(catalog(), 1_000_000);
    assert.deepEqual(Object.keys(rows), [HALL_DEMO_JOB]);
    assert.equal(rows[HALL_DEMO_JOB].hall.owned, false);
    assert.ok(Object.values(rows[HALL_DEMO_JOB].got).some((n) => n > 0));
  });

  it('built: the Community Garden waits for the founder\'s Start; each stage after has its rows', () => {
    const c = catalog();
    setHallDemo('?halldemo=built');
    let rows = hallDemoRows(c);
    const garden = `hall${HALL_DEMO_JOB}-garden`;
    assert.equal(rows[garden].begun, false);
    assert.equal(hallUpgradeBegun(rowFromServer(rows[garden])), false, 'the board locks it');
    assert.equal(hallUpgradeBegun(rowFromServer({ phase: 0 })), true, 'a row from an older server is open');
    setHallDemo('?halldemo=garden');
    assert.equal(hallDemoRows(c)[garden].begun, true);
    setHallDemo('?halldemo=mansion');
    rows = hallDemoRows(c);
    assert.ok(rows[garden].done && rows[`hall${HALL_DEMO_JOB}-mining`].done, 'both built');
  });
});

describe('the machine room\'s arch door asks out or in', () => {
  it('a door with a second way through opens its menu; a plain door goes straight through', () => {
    const door = { classId: 'street_door', door: { id: 'door_group_hall_room_exit' } };
    const enter = { id: 'enter', label: 'Enter', enabled: true };
    assert.equal(oneClickChoice(door, [enter]).kind, 'run');
    assert.equal(oneClickChoice(door, [enter, { id: 'hall_room_enter', enabled: true, through: true }]).kind, 'menu');
    assert.equal(oneClickChoice(door, [enter, { id: 'hall_room_enter', enabled: false, through: true }]).kind, 'run', 'offline: out, as ever');
  });
});

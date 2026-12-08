/**
 * Lane hallsocial1203 (Austin 2026-12-02): a group hall's social side. The founder and officers
 * choose who decorates (Glitch's Administrator and Member, groups/group.js:46-50, and an Officer
 * between, ours); the hall's room is decorated with the homes' furniture and swatches; a shared
 * group cabinet; a members' shop of display boxes at the hall's front; Go to my hall (the Home
 * window's places and /hall, Teleport home's rules; Glitch's hall ferry, inc_transit.js:561, was never
 * written); the open house, an hour open to everyone, announced in Global at most every 3 hours.
 *
 * The site's side is tests/hall-social-site.test.js (src/HallSocial.php, the roles in src/Groups.php);
 * the realtime server's is groddle-afternoon-server group_hall_social_test.go. Here: the pure rules,
 * the feature's verbs and its handling of the server's frames, /hall, the open house letting anyone
 * through the hall street's gate, and the three repos agreeing on the halls, the room id and the boxes.
 *
 * Run: GRODDLE_SITE_DIR=<site> GRODDLE_SERVER_DIR=<server> node --test tests/hall-social.test.js
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

import {
  HALL_ROOM_DOORS,
  HALL_TEXT,
  SHOP_BOXES,
  decorForSite,
  hallChoices,
  hallHere,
  hallRoomDecor,
  hallRoomJob,
  hallRoomTsid,
  lotStreetJob,
  mayDecorate,
  mayEnterHall,
  mayLead,
  mayNameOfficers,
  normalizeBox,
  openMinutesLeft,
  parseHallPrice,
  roleControls,
  shopBoxVerbs,
  shopBoxXs,
} from '../public/js/group-hall-social.js?v=9284f6bd';
import { OPEN_HALL_STREETS, setHallFeatures } from '../public/js/group-hall-lot.js?v=22569549';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=8ba42723';
import { groupHallSocialFeature as F, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=61556339';
import { hallEntryFor } from '../public/js/features/group-hall-street-feature.js?v=71b4add0';
import { normalizeGroup } from '../public/js/groups.js?v=322c3b69';
import { COMMAND_HELP, slashPlan } from '../public/js/slash-commands.js?v=dc4fff29';
import { serverPath, sitePath, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';

// The group hall work is held back for players (js/group-hall-lot.js HALL_FEATURES, Austin 2026-12-02); these tests turn it on.
setHallFeatures(true);

/** A fake realtime client: handlers by event, frames sent. */
function fakeClient() {
  const handlers = new Map();
  return {
    state: 'online',
    sent: [],
    on(ev, fn) {
      if (!handlers.has(ev)) handlers.set(ev, []);
      handlers.get(ev).push(fn);
    },
    send(kind, payload) {
      this.sent.push({ kind, ...payload });
    },
    emit(ev, msg) {
      for (const fn of handlers.get(ev) || []) fn(msg);
    },
  };
}

function fakeEngine(client, extra = {}) {
  const applied = new Set();
  const data = {};
  const e = {
    mode: 'multiplayer',
    streetTsid: 'GLI32N0F1UD114O',
    inv: { apple: 5 },
    pc: { currants: 100 },
    data,
    setData: (k, v) => { data[k] = v; },
    toasts: [],
    toast(text) { this.toasts.push(text); },
    pushActivity() {},
    refreshPack() {},
    updateHud() {},
    save() {},
    query(name, ...args) {
      if (name === 'realtimeClient') return client;
      if (name === 'ledgerReceipt') {
        if (applied.has(args[0])) return false;
        applied.add(args[0]);
        return true;
      }
      if (name === 'myGroupList') return extra.groups || [];
      if (name === 'myGroupIds') return (extra.groups || []).map((g) => g.id);
      if (name === 'groupHallOwner') return extra.owner || null;
      if (name === 'hallOpenHouse') return F.hallOpenHouse(args[0]);
      return undefined;
    },
  };
  return e;
}

describe('the rules (js/group-hall-social.js)', () => {
  it('the room is HALLCLUB_<job> for each hall with a street, and each has its door', () => {
    for (const job of OPEN_HALL_STREETS) {
      assert.equal(hallRoomJob(hallRoomTsid(job)), job);
      assert.equal(hallHere(hallRoomTsid(job)), job);
      assert.equal(hallHere(HALL_STREET_JOBS[job].tsid), job);
      assert.equal(lotStreetJob(HALL_STREET_JOBS[job].lot), job);
      // A tree door for the two halls laid by hand; the template halls have none (lane hallstreets; hallon uses the hut's arch).
      if (['692', '697'].includes(job)) assert.ok(HALL_ROOM_DOORS[job], `hall ${job} has a door to its room`);
    }
    assert.equal(hallRoomJob('HALLCLUB_699'), '', 'a hall with no street has no room');
    assert.equal(hallHere('GA5101HF7F429V5'), '');
  });

  it("Glitch's roles: administrators and officers decorate and open the hall, members when let; only administrators name officers", () => {
    assert.equal(mayDecorate('admin'), true);
    assert.equal(mayDecorate('officer'), true);
    assert.equal(mayDecorate('member'), false);
    assert.equal(mayDecorate('member', true), true);
    assert.equal(mayLead('officer'), true);
    assert.equal(mayLead('member'), false);
    assert.equal(mayNameOfficers('admin'), true);
    assert.equal(mayNameOfficers('officer'), false);
    const ids = (cs) => cs.map((c) => c.id);
    assert.deepEqual(ids(roleControls({ role: 'admin' }, { id: 2, role: 'member' }, 1)), ['promote', 'decorate']);
    assert.deepEqual(ids(roleControls({ role: 'admin' }, { id: 2, role: 'officer' }, 1)), ['demote']);
    assert.deepEqual(ids(roleControls({ role: 'officer' }, { id: 2, role: 'member', decorate: true }, 1)), ['undecorate']);
    assert.deepEqual(ids(roleControls({ role: 'member' }, { id: 2, role: 'member' }, 1)), []);
    assert.deepEqual(ids(roleControls({ role: 'admin' }, { id: 1, role: 'admin' }, 1)), [], 'nothing for yourself');
    assert.deepEqual(ids(roleControls({ role: 'admin' }, { id: 3, role: 'admin' }, 1)), [], 'an administrator stays one');
    // The groups list keeps an officer and who decorates.
    assert.equal(normalizeGroup({ id: 3, role: 'officer', decorate: true }).role, 'officer');
    assert.equal(normalizeGroup({ id: 3, role: 'officer', decorate: true }).decorate, true);
    assert.equal(normalizeGroup({ id: 3, role: 'boss' }).role, 'member');
  });

  it('the open house: members always, anyone while it is open, an hour shown in minutes', () => {
    const now = 1_000_000;
    assert.equal(mayEnterHall({ member: true, now }), true);
    assert.equal(mayEnterHall({ member: false, openUntil: now + 1, now }), true);
    assert.equal(mayEnterHall({ member: false, openUntil: now, now }), false);
    assert.equal(openMinutesLeft(now + 3600000, now), 60);
    assert.equal(openMinutesLeft(now + 1, now), 1);
    assert.equal(openMinutesLeft(now, now), 0);
    assert.equal(HALL_TEXT.announce('Zebra Club'), 'The Zebra Club hall is open: come visit!');
  });

  it('Go to my hall: your groups with a hall street first, then the open halls, each once', () => {
    const now = 5;
    const list = hallChoices([
      { id: 3, name: 'Ada Pals', hall: { job: '692' } },
      { id: 4, name: 'No Hall' },
      { id: 5, name: 'Old Hall', hall: { job: '699' } },
    ], [
      { job: '692', group: 3, name: 'Ada Pals', until: 99 },
      { job: '697', group: 9, name: 'Bo Club', until: 99 },
      { job: '697', group: 9, name: 'Bo Club', until: 1 },
    ], now);
    assert.deepEqual(list, [
      { job: '692', group: 3, name: 'Ada Pals', mine: true, open: false },
      { job: '697', group: 9, name: 'Bo Club', mine: false, open: true },
    ]);
  });

  it("the shop: four boxes along the lot's rope; Buy for anyone while it sells, the rest for decorators", () => {
    assert.equal(SHOP_BOXES, 4);
    assert.deepEqual(shopBoxXs({ x: 1000, y: -40 }, 1), [1190, 1270, 1350, 1430]);
    assert.deepEqual(shopBoxXs({ x: 1000, y: -40 }, -1), [810, 730, 650, 570]);
    const ids = (vs) => vs.map((v) => v.id);
    const selling = { uid: 1, class: 'apple', stock: 3, price: 12, income: 24 };
    assert.deepEqual(ids(shopBoxVerbs(selling)), ['hall_buy']);
    assert.deepEqual(ids(shopBoxVerbs(selling, { decorate: true })), ['hall_buy', 'hall_stock', 'hall_price', 'hall_take', 'hall_collect']);
    assert.deepEqual(ids(shopBoxVerbs({ uid: 2 })), []);
    assert.deepEqual(ids(shopBoxVerbs({ uid: 2 }, { decorate: true })), ['hall_stock']);
    assert.equal(normalizeBox({ uid: 2, class: 'Bad Class!', stock: 5, price: 3 }).selling, false);
    assert.equal(normalizeBox({ uid: 2, class: 'apple', stock: 0, price: 3 }).selling, false);
    assert.equal(parseHallPrice('12'), 12);
    assert.equal(parseHallPrice('0'), 0);
    assert.equal(parseHallPrice('12345678'), null);
    assert.equal(parseHallPrice('1.5'), null);
  });

  it("the room's decor never carries the hall a furniture storage (a piece picked up goes to your pack)", () => {
    const d = hallRoomDecor({ placed: [{ id: 1, classTsid: 'furniture_chair', x: 300, y: 600 }], storage: { furniture_bed: 2 }, styles: {}, wall: 'x' });
    assert.equal(d.storage, undefined);
    assert.equal(d.starterKit, true, 'no free starter furniture in a hall');
    assert.equal(d.wallSegments, 10);
    assert.equal(decorForSite({ placed: [], storage: { furniture_chair: 1 } }).storage, undefined);
  });
});

describe('/hall', () => {
  it('goes to your hall (the feature decides which), held where going home is held', () => {
    assert.deepEqual(slashPlan('/hall', {}), { command: '/hall', hall: true });
    assert.equal(slashPlan('/hall', { dead: true }).say, 'You are dead.');
    assert.ok(COMMAND_HELP.some(([c]) => c === '/hall'), 'the command list names it');
  });
});

describe('the feature, online', () => {
  beforeEach(() => resetHallSocial());

  it("an open house the server announces lets anyone through the hall street's gate, until it ends", () => {
    const c = fakeClient();
    const owner = { owned: true, group: { id: 12, name: 'Zebra Club' } };
    const e = fakeEngine(c, { owner, groups: [] });
    F.onTick(16, 0, e);
    assert.equal(hallEntryFor(e, '692').ok, false, 'a non-member is kept out');
    c.emit('msg:hall_open', { t: 'hall_open', job: '692', group: 12, name: 'Zebra Club', until: Date.now() + 3600000, announce: true });
    assert.equal(F.hallOpenHouse('692'), true);
    assert.equal(hallEntryFor(e, '692').ok, true, 'anyone while it is open');
    assert.equal(hallSocialState().open[0].name, 'Zebra Club');
    c.emit('msg:hall_open', { t: 'hall_open', job: '692', until: 0, announce: false });
    assert.equal(F.hallOpenHouse('692'), false);
    assert.equal(hallEntryFor(e, '692').ok, false, 'and out again once it is over');
  });

  it("the cabinet's settled move changes the pack once; a refusal changes nothing", () => {
    const c = fakeClient();
    const e = fakeEngine(c);
    F.onTick(16, 0, e);
    c.emit('msg:hall_cabinet_moved', { t: 'hall_cabinet_moved', group: 12, op: 'hcab-0000000000000001', status: 'settled', kind: 'put', class: 'apple', n: 3, contents: [{ classTsid: 'apple', count: 3 }] });
    assert.equal(e.inv.apple, 2);
    c.emit('msg:hall_cabinet_moved', { t: 'hall_cabinet_moved', group: 12, op: 'hcab-0000000000000001', status: 'settled', kind: 'put', class: 'apple', n: 3 });
    assert.equal(e.inv.apple, 2, 'the same op again moves nothing');
    c.emit('msg:hall_cabinet_moved', { t: 'hall_cabinet_moved', group: 12, op: 'hcab-0000000000000002', status: 'settled', kind: 'take', class: 'plum', n: 2 });
    assert.equal(e.inv.plum, 2);
    c.emit('msg:hall_cabinet_moved', { t: 'hall_cabinet_moved', group: 12, op: 'hcab-0000000000000003', status: 'refused', why: 'member', text: "Only the group's members can use its cabinet." });
    assert.equal(e.inv.plum, 2);
    assert.match(hallSocialState().last, /^cabinet:refused:member/);
  });

  it('a purchase from the shop pays its total and brings the things, once', () => {
    const c = fakeClient();
    const e = fakeEngine(c);
    F.onTick(16, 0, e);
    const msg = { t: 'hall_sdb_bought', group: 12, op: 'hsdb-00000000000000aa', uid: 2, status: 'settled', class: 'plum', n: 3, price: 12, total: 36, stock: 4 };
    c.emit('msg:hall_sdb_bought', msg);
    c.emit('msg:hall_sdb_bought', msg);
    assert.equal(e.pc.currants, 64);
    assert.equal(e.inv.plum, 3);
  });

  it("the room's door, exit, cabinet and the shop's boxes answer their verbs", () => {
    const c = fakeClient();
    const e = fakeEngine(c);
    assert.equal(F.verbsFor({ classId: 'group_hall_room_door', state: { job: '692' } }, e)[0].id, 'hall_room_enter');
    assert.equal(F.verbsFor({ classId: 'group_hall_room_exit', state: { job: '692' } }, e)[0].id, 'hall_room_leave');
    const cab = F.verbsFor({ classId: 'group_hall_cabinet', state: { job: '692' } }, e)[0];
    assert.equal(cab.enabled, false, 'not a member here: no cabinet');
    assert.equal(cab.reason, HALL_TEXT.cabinetVisitor);
    assert.equal(F.verbsFor({ classId: 'group_hall_shop_box', state: { uid: 1 } }, e)[0].enabled, false);
    assert.equal(F.verbsFor({ classId: 'npc_piggy' }, e), null);
  });

  it('a reload in the room starts at the hall\'s lot; your halls are places in the Home window', () => {
    const r = F.reloadLocation({ tsid: 'HALLCLUB_697' });
    assert.equal(r.tsid, HALL_STREET_JOBS[697].lot);
    assert.equal(F.reloadLocation({ tsid: 'GA5101HF7F429V5' }), null);
    const e = fakeEngine(fakeClient(), { groups: [{ id: 12, name: 'Zebra Club', hall: { job: '697' } }, { id: 13, name: 'Other' }] });
    const places = F.hallPlaces(e);
    assert.equal(places.length, 1);
    assert.equal(places[0].job, '697');
    assert.equal(places[0].name, "Zebra Club's Group Hall");
    assert.deepEqual(F.hallPlaces({ ...e, mode: 'solo' }), [], 'solo has none');
  });
});

describe('the three repos agree', () => {
  it('the site keeps the same halls, boxes and hour (src/HallSocial.php)', { skip: skipWithoutSite }, () => {
    const php = sitePath('src/HallSocial.php');
    assert.ok(existsSync(php), 'the site has HallSocial.php');
    const src = readFileSync(php, 'utf8');
    assert.deepEqual(JSON.parse(src.match(/const STREETS = (\[[^\]]*\])/)[1].replace(/'/g, '"')), [...OPEN_HALL_STREETS]);
    assert.equal(Number(src.match(/const BOXES = (\d+)/)[1]), SHOP_BOXES);
    assert.equal(Number(src.match(/const OPEN_SECONDS = (\d+)/)[1]), 3600);
    assert.equal(Number(src.match(/const ANNOUNCE_EVERY = (\d+)/)[1]), 3 * 3600);
  });

  it('the realtime server keeps the same room id and boxes (group_hall_social.go)', { skip: skipWithoutServer }, () => {
    const go = serverPath('group_hall_social.go');
    assert.ok(existsSync(go), 'the server has group_hall_social.go');
    const src = readFileSync(go, 'utf8');
    // hallClubPrefix since landing with hall1203 (its hallRoomPrefix names the machine room).
    assert.equal(src.match(/hallClubPrefix\s*=\s*"([^"]+)"/)[1], 'HALLCLUB_');
    assert.equal(Number(src.match(/hallBoxesMax\s*=\s*(\d+)/)[1]), SHOP_BOXES);
  });
});

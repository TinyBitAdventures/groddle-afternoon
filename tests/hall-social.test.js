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
  ARCH_DOOR_ID,
  HALL_TEXT,
  hallRoomDoor,
  SHOP_BOXES,
  decorForSite,
  hallChoices,
  hallHere,
  hallStore,
  isShopBoxPotion,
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
  shopBoxLine,
  shopBoxVerbs,
  shopBoxXs,
  shopStockMax,
} from '../public/js/group-hall-social.js?v=f347d824';
import { bindToolInventory, copyTags, createToolConditionState, fullChargeCopyTags, receiveToolCopies, syncToolCopies, takeFullChargeCopies, toolCopies } from '../public/js/tools.js?v=4c56dd02';
import { OPEN_HALL_STREETS, setHallFeatures } from '../public/js/group-hall-lot.js?v=69600f67';
import { HALL_STREET_JOBS } from '../public/js/group-hall-street.js?v=22ed396c';
import { groupHallSocialFeature as F, hallSocialState, resetHallSocial } from '../public/js/features/group-hall-social-feature.js?v=0dc167c9';
import { hallEntryFor } from '../public/js/features/group-hall-street-feature.js?v=64adf541';
import { normalizeGroup } from '../public/js/groups.js?v=adb697fb';
import { COMMAND_HELP, slashPlan } from '../public/js/slash-commands.js?v=9bec2ec9';
import { serverPath, sitePath, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';

// The group hall work is on since stage 1 (js/group-hall-lot.js HALL_FEATURES, Austin 2026-12-07).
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
  it('the room is HALLCLUB_<job> for each hall with a street, entered by the hall building\'s door (I415); its machine room keeps its one arched door', () => {
    for (const job of OPEN_HALL_STREETS) {
      assert.equal(hallRoomJob(hallRoomTsid(job)), job);
      assert.equal(hallHere(hallRoomTsid(job)), job);
      assert.equal(hallHere(HALL_STREET_JOBS[job].tsid), job);
      assert.equal(lotStreetJob(HALL_STREET_JOBS[job].lot), job);
      const machine = JSON.parse(readFileSync(new URL(`../public/assets/streets/GHALLROOM${job.padStart(5, '0')}.json`, import.meta.url), 'utf8'));
      assert.deepEqual(machine.doors.map((d) => d.id), [ARCH_DOOR_ID], `hall ${job}'s machine room has its one arched door`);
      assert.deepEqual(hallRoomDoor(HALL_STREET_JOBS[job].tsid, 'door_group_hall_room'), { job, from: 'street' }, `hall ${job}: in by the building's door`);
    }
    const street = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    assert.doesNotMatch(street, /woodtreedoor/, 'no tree door on the hall street (Austin 2026-12-07)');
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

  it("the shop: four boxes along the lot's rope; Buy for anyone while it sells; a box is its stocker's (Austin 2026-12-07)", () => {
    assert.equal(SHOP_BOXES, 4);
    assert.deepEqual(shopBoxXs({ x: 1000, y: -40 }, 1), [1190, 1270, 1350, 1430]);
    assert.deepEqual(shopBoxXs({ x: 1000, y: -40 }, -1), [810, 730, 650, 570]);
    const ids = (vs) => vs.map((v) => v.id);
    const mine = { uid: 1, class: 'apple', stock: 3, price: 12, income: 24, stocker: { id: 7, name: 'Ada' }, mine: true };
    const theirs = { uid: 3, class: 'plum', stock: 3, price: 12, stocker: { id: 8, name: 'Bo' }, mine: false };
    assert.deepEqual(ids(shopBoxVerbs(mine)), ['hall_buy', 'hall_price', 'hall_take', 'hall_collect'], 'the stocker keeps their box, decorating or not');
    assert.deepEqual(ids(shopBoxVerbs(mine, { decorate: true })), ['hall_buy', 'hall_stock', 'hall_price', 'hall_take', 'hall_collect']);
    assert.deepEqual(ids(shopBoxVerbs(theirs, { decorate: true })), ['hall_buy'], "another member's box: only Buy");
    assert.deepEqual(ids(shopBoxVerbs({ uid: 2 })), []);
    assert.deepEqual(ids(shopBoxVerbs({ uid: 2 }, { decorate: true })), ['hall_stock'], 'a free box: a decorator stocks it');
    assert.equal(shopBoxLine(theirs), 'stocked by Bo');
    assert.equal(shopBoxLine(mine), 'stocked by you');
    assert.deepEqual(normalizeBox(normalizeBox(mine)), normalizeBox(mine), 'a box normalized twice keeps what it sells');
    assert.deepEqual(ids(shopBoxVerbs(normalizeBox(theirs))), ['hall_buy']);
    assert.equal(normalizeBox({ uid: 2, class: 'Bad Class!', stock: 5, price: 3 }).selling, false);
    assert.equal(normalizeBox({ uid: 2, class: 'apple', stock: 0, price: 3 }).selling, false);
    assert.equal(parseHallPrice('12'), 12);
    assert.equal(parseHallPrice('0'), 0);
    assert.equal(parseHallPrice('12345678'), null);
    assert.equal(parseHallPrice('1.5'), null);
  });

  it("what is placed belongs to the hall: the room's decor keeps the hall's own store (Austin 2026-12-07)", () => {
    const d = hallRoomDecor({ placed: [{ id: 1, classTsid: 'furniture_chair', x: 300, y: 600 }], storage: { furniture_bed: 2 }, styles: {}, wall: 'x' });
    assert.deepEqual(d.storage, { furniture_bed: 2 }, 'put-away pieces stay the hall\'s');
    assert.equal(d.starterKit, true, 'no free starter furniture in a hall');
    assert.equal(d.wallSegments, 10);
    assert.deepEqual(decorForSite({ placed: [], storage: { furniture_chair: 1 } }).storage, { furniture_chair: 1 });
    assert.deepEqual(hallStore({ storage: { furniture_chair: 2, furniture_bed: 0, furniture_rug: 1 } }), [{ cls: 'furniture_chair', n: 2 }, { cls: 'furniture_rug', n: 1 }]);
    assert.equal(HALL_TEXT.staysTitle, 'This stays in the hall');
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

  it("the hall building's door and the machine room's arch lead into the room (I415); the room's doors, cabinet and the shop's boxes answer their verbs", () => {
    const c = fakeClient();
    const e = fakeEngine(c);
    const arch = { classId: 'street_door', featureId: 'doors', door: { id: ARCH_DOOR_ID } };
    const hut = { classId: 'street_door', featureId: 'doors', door: { id: 'door_group_hall_room' } };
    assert.deepEqual(F.verbOverride(arch, { ...e, streetTsid: 'GHALLROOM00692' }).map((v) => [v.id, v.label]), [['enter', 'Exit']], 'one Exit, back into the room');
    assert.deepEqual(F.verbOverride(hut, { ...e, streetTsid: 'GA51318ODPB2UF7' }).map((v) => [v.id, v.label]), [['enter', 'Enter the Hall']]);
    assert.equal(F.verbOverride(arch, { ...e, streetTsid: 'GA51318ODPB2UF7' }), null, 'the arch only in the machine room');
    assert.equal(F.verbOverride(hut, { ...e, streetTsid: 'GHALLROOM00692' }), null, 'the building door only on the hall street');
    assert.equal(F.verbOverride({ ...arch, door: { id: 'door_other' } }, { ...e, streetTsid: 'GHALLROOM00692' }), null);
    assert.equal(F.verbsFor({ classId: 'group_hall_room_exit', state: { job: '692' } }, e)[0].id, 'hall_room_leave');
    assert.equal(F.verbsFor({ classId: 'group_hall_machine_door', state: { job: '692' } }, e)[0].id, 'hall_room_machine');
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

describe("the hall room's way out (Austin 2026-12-07: \"This door looks funky.\")", () => {
  it("is a house's own door on the right end wall, with one verb, out to the hall street (I415, hallobby), and the same door mirrored on the left, Leave, to the lot", () => {
    const feature = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    const homes = readFileSync(new URL('../public/js/features/homes-feature.js', import.meta.url), 'utf8');
    assert.doesNotMatch(feature, /drawTowerExit/, 'not the flat Tower door on the slanted left wall');
    assert.match(feature, /const exit = spots\.door;/);
    assert.match(feature, /hallRoomSpawnX\(room\.from, \{ doorX: built\.doorX, leftDoorX: built\.leftDoorX, width: built\.width \}\)/, 'in by the door, in front of it, as in a house');
    const scene = homes.slice(homes.indexOf('export function hallRoomScene'), homes.indexOf('export function visitorHomeScene'));
    assert.match(scene, /background\.room\?\.door \|\| \{ piece: 'door_asset_entry_basic', x: width - 84, y: GROUND_Y \+ 18, w: 75, h: 236 \}/, "a house interior's door spec (spawnInteriorTargets)");
    const verbs = F.verbsFor({ classId: 'group_hall_room_exit', state: { job: '692' } }, {});
    assert.deepEqual(verbs.map((v) => [v.id, v.label, v.tooltip]), [['hall_room_leave', 'Out to the hall street', "Out to the group's street, in front of the hall building"]]);
    // Lane hallobby: the left door is the same art, flipped; lane hallenddoors: each end door in its own end wall's
    // side wall (group-hall-style.js hallEndDoorAt; the left at the right's distance from its end on the hall's walls).
    assert.match(scene, /const leftDoor = new PIXI\.Sprite\(door\.texture\);/);
    assert.match(scene, /leftDoor\.scale\.x = -Math\.abs\(leftDoor\.scale\.x \|\| 1\);\n\s*leftDoor\.x = leftSpec\.x;/);
    assert.match(scene, /const d = hallEndDoorAt\(side, width, ends\[side\]\);/);
    const lot = F.verbsFor({ classId: 'group_hall_lot_door', state: { job: '692' } }, {});
    assert.deepEqual(lot.map((v) => [v.id, v.label, v.tooltip]), [['hall_room_lot', 'Leave', 'Back out to Archimedes Acres']]);
  });
});

describe('#1864 / #1957: full-charge potions (including Draught of Giant Amicability) in Group Hall Shop Boxes', () => {
  it('allows multi-use potions and giant-tagged potion_favor while keeping tools, powders, cubimals, and notes out', () => {
    assert.equal(isShopBoxPotion('potion_amorous_philtre'), true);
    assert.equal(isShopBoxPotion('potion_rook_balm'), true);
    assert.equal(isShopBoxPotion('potion_garden_water'), true);
    assert.equal(isShopBoxPotion('potion_animal_youth'), true);
    // #1957: Draught of Giant Amicability is allowed and preserves its Giant tag per bottle FIFO.
    assert.equal(isShopBoxPotion('potion_favor'), true);
    // Regular tools, powders, cubimals, and notes stay out.
    assert.equal(isShopBoxPotion('pick'), false);
    assert.equal(isShopBoxPotion('hoe'), false);
    assert.equal(isShopBoxPotion('sneezing_powder'), false);
    assert.equal(isShopBoxPotion('npc_cubimal_chick'), false);
    assert.equal(isShopBoxPotion('note'), false);
    assert.doesNotMatch(HALL_TEXT.shopUsedPotion, /[—–]/);
  });

  it('counts only untouched full-charge bottles and preserves Giant tags in lockstep when stocking/receiving potion_favor', () => {
    const inv = {
      potion_amorous_philtre: 3,
      potion_rainbow_juice: 2,
      potion_favor: 3,
      pick: 2,
      apple: 5,
    };
    const toolState = createToolConditionState({
      condition: {
        potion_amorous_philtre: { copies: [5, 2, 5], remaining: 2, broken: false, uses: 3, repairs: 0 },
        potion_favor: { copies: [11, 6, 11], tags: ['alph', 'cosma', 'mab'], remaining: 6, broken: false, uses: 5, repairs: 0 },
      },
    });
    bindToolInventory(toolState, inv);

    assert.equal(shopStockMax('apple', inv, toolState), 5);
    assert.equal(shopStockMax('potion_rainbow_juice', inv, toolState), 2, '1-use potions stay stockable');
    assert.equal(shopStockMax('potion_amorous_philtre', inv, toolState), 2, 'only the 2 full 5/5 bottles count');
    assert.equal(shopStockMax('potion_favor', inv, toolState), 2, 'only the 2 full 11/11 Draughts count');
    assert.equal(shopStockMax('pick', inv, toolState), 2, '#2015: brand-new wear tools may be stocked');
    assert.equal(shopStockMax('firefly_jar', { firefly_jar: 1 }, toolState), 0, 'contents tools stay out');

    // Stock both full untagged bottles: the partially-used 2/5 bottle must remain untouched in the player pack.
    assert.equal(takeFullChargeCopies(toolState, 'potion_amorous_philtre', 2), 2);
    inv.potion_amorous_philtre -= 2;
    syncToolCopies(toolState, 'potion_amorous_philtre');
    assert.deepEqual(toolCopies(toolState, 'potion_amorous_philtre').map((c) => c.remaining), [2]);
    assert.equal(shopStockMax('potion_amorous_philtre', inv, toolState), 0, 'only used bottle left');

    // #1957: stocking 1 full potion_favor picks the first full bottle (Alph) and keeps Cosma (6/11) and Mab (11/11).
    assert.deepEqual(fullChargeCopyTags(toolState, 'potion_favor', 1), ['alph']);
    assert.deepEqual(fullChargeCopyTags(toolState, 'potion_favor', 2), ['alph', 'mab']);
    assert.equal(takeFullChargeCopies(toolState, 'potion_favor', 1), 1);
    inv.potion_favor -= 1;
    syncToolCopies(toolState, 'potion_favor');
    assert.deepEqual(toolCopies(toolState, 'potion_favor').map((c) => c.remaining), [6, 11]);
    assert.deepEqual(copyTags(toolState, 'potion_favor'), ['cosma', 'mab']);

    // Receiving a bought/returned potion_favor preserves its Giant tag.
    inv.potion_favor += 1;
    syncToolCopies(toolState, 'potion_favor');
    receiveToolCopies(toolState, 'potion_favor', [{ r: null, t: 'alph' }]);
    assert.deepEqual(copyTags(toolState, 'potion_favor'), ['cosma', 'mab', 'alph']);
    assert.equal(toolCopies(toolState, 'potion_favor')[2].remaining, 11);

    // normalizeBox preserves per-copy Giant tags.
    const box = normalizeBox({ uid: 1, class: 'potion_favor', stock: 2, price: 500, tags: ['alph', 'mab'] });
    assert.deepEqual(box.tags, ['alph', 'mab']);

    // Buying or taking back an untagged bottle grants a fresh full-charge bottle alongside the used one.
    inv.potion_amorous_philtre += 1;
    syncToolCopies(toolState, 'potion_amorous_philtre');
    assert.deepEqual(toolCopies(toolState, 'potion_amorous_philtre').map((c) => c.remaining), [2, 5]);
    assert.equal(shopStockMax('potion_amorous_philtre', inv, toolState), 1);
  });

  it('wires shopStockMax, fullChargeCopyTags, takeFullChargeCopies, and shopUsedPotion into group-hall-social-feature.js', () => {
    const feature = readFileSync(new URL('../public/js/features/group-hall-social-feature.js', import.meta.url), 'utf8');
    assert.match(feature, /shopStockMax\(cls, engine\.inv, engine\.toolState\)/);
    assert.match(feature, /fullChargeCopyTags\(engine\.toolState, cls, n\)/);
    assert.match(feature, /takeFullChargeCopies\(engine\.toolState, cls, moved\)/);
    assert.match(feature, /HALL_TEXT\.shopUsedPotion/);
  });
});

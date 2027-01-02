/**
 * #1053 (Austin 2026-12-07: shared, one chain for the whole world, as Glitch): online a Door Drink's
 * Hyperspacetime Portal Door is the world's. potion_chris.js onPour 531-536 asked the one
 * portal_group (config_prod.js) for a door at the pourer's feet; groups/portal.js set_active_portal
 * 48-84 made it lead to the last door anyone poured and every older door lead to it; items/portal.js
 * let anyone enter. The realtime server keeps the chain (groddle-afternoon-server portals.go); this
 * checks the page's side (js/features/door-drink-feature.js): the doors come from the server, the
 * pour shows at once and is settled or undone by the server's word, entering is this page's own
 * teleport, the save's own doors are cleared on the first connect, and the site's ledger knows the
 * Door Drink's three pours. Run: node --test tests/door-drink-shared-1053.test.js
 */
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DOOR_DRINK, DOOR_DRINK_COPY, DOOR_DRINK_USES, applyServerUse, normalizePortalGroup, retireSoloDoors, sharedDoor } from '../public/js/door-drink.js?v=3e487ea2';
import { doorDrinkFeature, completePour } from '../public/js/features/door-drink-feature.js?v=cbdb465a';
import { ANSWER_WAIT_FALLBACK_MS } from '../public/js/online-request.js?v=5fa7a635';
import { SERVER_DIR, SITE_DIR, skipWithoutServer, skipWithoutSite } from '../tools/repos.mjs';
import { HAS_PHP, PHP } from './php.js';

const A = 'GLI2V0UN7RD1T2J';
const B = 'GCR10NQRPKJ16H6';

beforeEach(() => doorDrinkFeature._reset());

function mockClient({ state = 'online' } = {}) {
  const listeners = new Map();
  return {
    state,
    me: { id: 7 },
    sent: [],
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
      return () => {};
    },
    send(kind, payload = {}) {
      this.sent.push({ t: kind, ...payload });
      return true;
    },
    emit(type, detail) {
      for (const fn of listeners.get(type) || []) fn(detail);
    },
  };
}

function rig({ mode = 'multiplayer', client = mockClient(), inv = { [DOOR_DRINK]: 1 }, tsid = A, x = 500, y = 300 } = {}) {
  const calls = { activity: [], counters: [], entered: [], receipts: [], saves: 0 };
  const engine = {
    mode,
    inv: { ...inv },
    player: { x, y },
    streetTsid: tsid,
    street: { hubId: '58', bounds: { l: -3000, t: -1000 }, signposts: [] },
    data: {},
    homeContext: () => ({ inHome: false }),
    transientInstance: () => false,
    inScene: () => false,
    pushActivity: (m) => calls.activity.push(m),
    toast: () => {},
    achievement: (c, n) => calls.counters.push([c, n]),
    refreshPack: () => {},
    save: () => { calls.saves += 1; },
    setData(k, v) { this.data[k] = String(v); },
    enter: (t, o) => calls.entered.push([t, o]),
    travelGate: () => ({ ok: true }),
    param: () => null,
    query(hook, ...args) {
      if (hook === 'realtimeClient') return mode === 'multiplayer' ? client : null;
      if (hook === 'ledgerReceipt') { calls.receipts.push(args[0]); return true; }
      return null;
    },
  };
  return { engine, client, calls };
}

/** The page joins its street and the server sends the doors there. */
function arrive(engine, client, doors = []) {
  doorDrinkFeature.onStreetEnter({}, engine);
  client.emit('roster', { street: engine.streetTsid, players: [] });
  if (doors.length) client.emit('msg:portal_doors', { t: 'portal_doors', street: engine.streetTsid, doors });
}

const poured = (client) => client.sent.filter((m) => m.t === 'portal_pour');

describe('#1053 the doors online are the world\'s', () => {
  it('draws the doors the server sends for this street, and enters one by teleporting to where it leads', () => {
    const { engine, client, calls } = rig();
    arrive(engine, client, [{ id: 4, x: 120, y: -40, target: { street: B, x: 900, y: -60 } }, { id: 5, x: 800, y: -40 }]);
    assert.equal(engine.data.doorDrinkShared, 'world');
    assert.equal(engine.data.doorDrinkPortals, `s4@${A}:120,-40->${B};s5@${A}:800,-40->none`);
    const through = doorDrinkFeature.verbsFor({ classId: 'portal', portalId: 's4' });
    assert.deepEqual(through.map((v) => [v.id, v.enabled]), [['enter', true]]);
    const first = doorDrinkFeature.verbsFor({ classId: 'portal', portalId: 's5' });
    assert.equal(first[0].enabled, false);
    assert.equal(first[0].reason, `${DOOR_DRINK_COPY.noDestination} ${DOOR_DRINK_COPY.linkDoors}`);
    doorDrinkFeature._enterDoor(engine, 's4');
    assert.deepEqual(calls.entered, [[B, { spawnX: 900, spawnY: -60, teleport: true }]], 'the trip is this page\'s own teleport');
    assert.deepEqual(client.sent, [{ t: 'portal_open', street: A, id: 4 }], 'the others are told (I1604); nothing is asked');
  });

  it('I1604: a door somebody else goes through swings open here, and stays open for the next one', () => {
    const { engine, client, calls } = rig();
    arrive(engine, client, [{ id: 4, x: 120, y: -40, target: { street: B, x: 1, y: 2 } }]);
    const v = { mode: 'closed', modeAt: 0, closeAt: 0, travel: null };
    doorDrinkFeature._state().views.set('s4', v);
    const opened = (m) => client.emit('msg:portal_opened', { t: 'portal_opened', street: A, id: 4, ...m });
    opened({ street: B });
    opened({ id: 9 });
    opened({ id: 'x' });
    assert.equal(v.mode, 'closed', 'another street\'s door, or none here, opens nothing');
    opened();
    assert.equal(v.mode, 'opening');
    assert.equal(v.travel, null, 'nobody here goes anywhere');
    v.mode = 'open';
    v.closeAt = 1;
    opened();
    assert.equal(v.mode, 'open');
    assert.ok(v.closeAt > Date.now(), 'it shuts 2 s after the last of them (items/portal.js 84)');
    v.mode = 'closing';
    opened();
    assert.equal(v.mode, 'opening');
    // Going through yourself at the same moment: your own trip stands.
    doorDrinkFeature._enterDoor(engine, 's4');
    const trip = v.travel;
    assert.equal(trip.tsid, B);
    const at = v.modeAt;
    opened();
    assert.deepEqual([v.mode, v.modeAt, v.travel], ['opening', at, trip]);
    assert.equal(calls.entered.length, 0);
    assert.equal(client.sent.filter((m) => m.t === 'portal_open').length, 1, 'hearing of a door tells nobody');
  });

  it('I1604: a door that leads nowhere, and one opened offline or solo, tells nobody', () => {
    const { engine, client } = rig();
    arrive(engine, client, [{ id: 5, x: 800, y: -40 }, { id: 4, x: 120, y: -40, target: { street: B, x: 1, y: 2 } }]);
    doorDrinkFeature._enterDoor(engine, 's5');
    client.state = 'reconnecting';
    doorDrinkFeature._enterDoor(engine, 's4');
    assert.equal(client.sent.length, 0);
  });

  it('a frame for another street is not drawn, and a new street starts with none until the server says', () => {
    const { engine, client } = rig();
    arrive(engine, client, [{ id: 4, x: 120, y: -40 }]);
    client.emit('msg:portal_doors', { t: 'portal_doors', street: B, doors: [{ id: 9, x: 1, y: 1 }] });
    assert.deepEqual([...doorDrinkFeature._state().shared.doors.keys()], ['s4']);
    engine.streetTsid = B;
    arrive(engine, client);
    assert.equal(doorDrinkFeature._state().shared.doors.size, 0);
    assert.equal(engine.data.doorDrinkPortals, 'none');
  });

  it('a door that goes is gone for this page too', () => {
    const { engine, client } = rig();
    arrive(engine, client, [{ id: 4, x: 120, y: -40, target: { street: B, x: 1, y: 2 } }]);
    client.emit('msg:portal_doors', { t: 'portal_doors', street: A, doors: [] });
    assert.equal(doorDrinkFeature._state().shared.doors.size, 0);
    assert.equal(doorDrinkFeature.verbsFor({ classId: 'portal', portalId: 's4' })[0].enabled, false);
  });
});

describe('#1053 a pour online shows at once and the server settles it', () => {
  it('shows the door and takes the pour off at once, and asks the server where the game stood it', () => {
    const { engine, client, calls } = rig({ x: 500, y: 300 });
    arrive(engine, client);
    const id = completePour(engine);
    assert.match(id, /^pending-d\d+$/);
    const [ask] = poured(client);
    assert.deepEqual(ask, { t: 'portal_pour', street: A, x: 500, y: 300, tag: 'd1' });
    const st = doorDrinkFeature._state();
    assert.equal(st.group.bottleUses, DOOR_DRINK_USES - 1, 'the pour is off the bottle at once');
    assert.deepEqual(Object.keys(st.group.portals), [], 'no door of the save\'s own');
    assert.equal(engine.data.doorDrinkPending, 'asking');
    assert.equal(calls.activity.at(-1), DOOR_DRINK_COPY.poured);
    assert.equal(doorDrinkFeature.save().bottleUses, DOOR_DRINK_USES, 'the save keeps the bottle as it was while the ledger is asked');
    assert.equal(calls.counters.length, 0, 'counted on the server\'s word');
    // The pack's Pour waits for the answer.
    assert.equal(doorDrinkFeature.packVerbs(DOOR_DRINK, engine)[0].enabled, false);
  });

  it('the go-ahead makes the door the world\'s and the ledger\'s pours the bottle\'s', () => {
    const { engine, client, calls } = rig();
    arrive(engine, client);
    completePour(engine);
    client.emit('msg:portal_doors', { t: 'portal_doors', street: A, doors: [{ id: 12, x: 500, y: 300 }] });
    client.emit('msg:portal_poured', { t: 'portal_poured', tag: 'd1', ok: true, door: { id: 12, x: 500, y: 300 }, use: { op: 'use-0000000000000001', c: DOOR_DRINK, left: 2, spent: false } });
    const st = doorDrinkFeature._state();
    assert.equal(st.pending, null);
    assert.equal(st.group.bottleUses, 2);
    assert.equal(engine.inv[DOOR_DRINK], 1);
    assert.deepEqual([...st.shared.doors.keys()], ['s12']);
    assert.deepEqual(calls.counters.map(([c]) => c), [`potions_used:${DOOR_DRINK}`, `${DOOR_DRINK}:pour`, `VERB:pour:${DOOR_DRINK}`]);
    assert.deepEqual(calls.receipts, [], 'a bottle with pours left is no spend');
    assert.equal(doorDrinkFeature.save().bottleUses, 2);
    assert.ok(calls.saves >= 1);
  });

  it('the pour that empties the bottle takes it from the pack once, by the ledger\'s op', () => {
    const { engine, client, calls } = rig({ inv: { [DOOR_DRINK]: 2 } });
    doorDrinkFeature.restore({ bottleUses: 1 });
    arrive(engine, client);
    completePour(engine);
    client.emit('msg:portal_poured', { t: 'portal_poured', tag: 'd1', ok: true, door: { id: 3, x: 500, y: 300 }, use: { op: 'use-00000000000000ab', c: DOOR_DRINK, left: 0, spent: true } });
    assert.equal(engine.inv[DOOR_DRINK], 1);
    assert.equal(doorDrinkFeature._state().group.bottleUses, DOOR_DRINK_USES, 'the next bottle starts full');
    assert.deepEqual(calls.receipts, ['use-00000000000000ab']);
  });

  it('a refusal takes the door away and puts the pour back, with the server\'s line', () => {
    const { engine, client, calls } = rig();
    arrive(engine, client);
    completePour(engine);
    client.emit('msg:portal_poured', { t: 'portal_poured', tag: 'd1', ok: false, why: 'no_item', message: "You don't have enough of that item." });
    const st = doorDrinkFeature._state();
    assert.equal(st.group.bottleUses, DOOR_DRINK_USES);
    assert.equal(engine.inv[DOOR_DRINK], 1);
    assert.equal(st.pending, null);
    assert.equal(engine.data.doorDrinkPortals, 'none');
    assert.equal(calls.activity.at(-1), "You don't have enough of that item.");
    assert.equal(calls.counters.length, 0);
    assert.equal(doorDrinkFeature.packVerbs(DOOR_DRINK, engine)[0].enabled, true, 'Pour again');
  });

  it('an answer for another pour is not this one\'s', () => {
    const { engine, client } = rig();
    arrive(engine, client);
    completePour(engine);
    client.emit('msg:portal_poured', { t: 'portal_poured', tag: 'd9', ok: false, why: 'where', message: 'x' });
    assert.equal(engine.data.doorDrinkPending, 'asking');
  });

  it('no answer within the server\'s wait undoes the pour; a late go-ahead still counts it', () => {
    const { engine, client, calls } = rig();
    arrive(engine, client);
    completePour(engine);
    const at = doorDrinkFeature._state().pending.at;
    doorDrinkFeature.onTick(16, at + ANSWER_WAIT_FALLBACK_MS + 1, engine);
    assert.equal(doorDrinkFeature._state().group.bottleUses, DOOR_DRINK_USES);
    assert.equal(engine.data.doorDrinkPending, 'late');
    assert.equal(calls.activity.at(-1), 'Your pack could not be checked just now. Try again in a moment.');
    client.emit('msg:portal_poured', { t: 'portal_poured', tag: 'd1', ok: true, door: { id: 2, x: 500, y: 300 }, use: { op: 'use-0000000000000002', c: DOOR_DRINK, left: 2, spent: false } });
    assert.equal(doorDrinkFeature._state().group.bottleUses, 2);
    assert.equal(calls.counters.length, 3);
  });

  it('a socket that drops while asking undoes the pour (its answer went to that socket)', () => {
    const { engine, client } = rig();
    arrive(engine, client);
    completePour(engine);
    client.state = 'offline';
    client.emit('state', { state: 'offline' });
    assert.equal(doorDrinkFeature._state().group.bottleUses, DOOR_DRINK_USES);
    assert.equal(engine.data.doorDrinkPortals, 'none');
  });

  it('refuses to pour while the street cannot be reached', () => {
    const client = mockClient({ state: 'offline' });
    const { engine, calls } = rig({ client });
    arrive(engine, client);
    doorDrinkFeature.runPackVerb(DOOR_DRINK, 'pour', engine);
    assert.equal(doorDrinkFeature._state().pouring, null);
    assert.equal(calls.activity.at(-1), 'Reconnecting...');
  });
});

describe('#1053 the save\'s own doors from before', () => {
  const old = { active: 'p2', seq: 2, bottleUses: 1, portals: {
    p1: { tsid: A, x: 1, y: 2, createdAt: 1, deleteAt: 0, target: { tsid: B, x: 3, y: 4 } },
    p2: { tsid: B, x: 3, y: 4, createdAt: 2, deleteAt: 0, target: { tsid: A, x: 1, y: 2 } },
  } };

  it('are never drawn online, and are cleared on the first connect (the bottle and seq stay)', () => {
    const client = mockClient({ state: 'connecting' });
    const { engine, calls } = rig({ client });
    doorDrinkFeature.restore(old);
    arrive(engine, client);
    assert.equal(engine.data.doorDrinkPortals, 'none', 'ignored before the connect');
    client.state = 'online';
    client.emit('state', { state: 'online' });
    const { group } = doorDrinkFeature._state();
    assert.deepEqual(group.portals, {});
    assert.equal(group.active, null);
    assert.equal(group.seq, 2);
    assert.equal(group.bottleUses, 1);
    assert.equal(group.retired, 2);
    assert.ok(calls.saves >= 1);
    assert.equal(normalizePortalGroup(doorDrinkFeature.save()).retired, 2, 'the count survives a save');
    client.emit('state', { state: 'online' });
    assert.equal(doorDrinkFeature._state().group.retired, 2, 'cleared once');
  });

  it('solo keeps its own doors and pours as before', () => {
    const { engine, calls } = rig({ mode: 'solo' });
    doorDrinkFeature.restore(old);
    doorDrinkFeature.onStreetEnter({}, engine);
    assert.equal(engine.data.doorDrinkShared, 'own');
    assert.match(engine.data.doorDrinkPortals, /^p1@/);
    const id = completePour(engine, 5000);
    assert.equal(id, 'p3');
    assert.equal(doorDrinkFeature._state().group.portals.p3.target.tsid, B);
    assert.equal(calls.counters.length, 3);
  });

  it('a site with no realtime keeps the doors here too', () => {
    const client = mockClient({ state: 'off' });
    const { engine } = rig({ client });
    doorDrinkFeature.restore(old);
    arrive(engine, client);
    assert.equal(engine.data.doorDrinkShared, 'own');
    assert.equal(completePour(engine, 5000), 'p3');
    assert.equal(client.sent.length, 0);
  });
});

describe('#1053 pure helpers', () => {
  it('reads a server door, refusing what is not one', () => {
    assert.deepEqual(sharedDoor({ id: 7, x: 10.4, y: -3, target: { street: B, x: 5, y: 6 } }), { id: 's7', x: 10, y: -3, target: { tsid: B, x: 5, y: 6 } });
    assert.deepEqual(sharedDoor({ id: 7, x: 1, y: 1, target: { street: 'not a street!', x: 0, y: 0 } }).target, null);
    for (const bad of [null, {}, { id: 0 }, { id: -1 }, { id: 1.5 }, { id: 'x' }]) assert.equal(sharedDoor(bad), null);
  });

  it('settles the bottle from the ledger\'s word, or one pour off without it', () => {
    const g = normalizePortalGroup({ bottleUses: 3 });
    const inv = { [DOOR_DRINK]: 1 };
    assert.deepEqual(applyServerUse(g, inv, { left: 1, spent: false }), { consumed: false });
    assert.equal(g.bottleUses, 1);
    assert.deepEqual(applyServerUse(g, inv, { left: 0, spent: true }), { consumed: true });
    assert.equal(inv[DOOR_DRINK], 0);
    assert.equal(g.bottleUses, 3);
    const h = normalizePortalGroup({});
    const inv2 = { [DOOR_DRINK]: 2 };
    applyServerUse(h, inv2, null, 1);
    assert.equal(inv2[DOOR_DRINK], 1);
    assert.equal(h.bottleUses, 3);
    applyServerUse(h, inv2, null, 3);
    assert.equal(h.bottleUses, 2);
  });

  it('retires a save\'s doors once', () => {
    const g = normalizePortalGroup({ active: 'p1', seq: 1, portals: { p1: { tsid: A, x: 0, y: 0, createdAt: 1 } } });
    assert.equal(retireSoloDoors(g), 1);
    assert.equal(retireSoloDoors(g), 0);
    assert.equal(g.retired, 1);
  });
});

describe('#1053 the server and the site', () => {
  it('the server keeps the one chain and declares how its messages reach the player', { skip: skipWithoutServer }, () => {
    const go = readFileSync(join(SERVER_DIR, 'portals.go'), 'utf8');
    assert.match(go, /r\.Handle\("portal_pour", m\.pour\)/);
    assert.match(go, /portalDeleteAfter = 10 \* time\.Second/);
    assert.match(go, /useDoorDrink = "potion_chris"/);
    const delivery = readFileSync(join(SERVER_DIR, 'delivery.go'), 'utf8');
    for (const kind of ['portal_doors', 'portal_poured']) assert.match(delivery, new RegExp(`"${kind}":\\s+\\{deliver`));
    // The page's handlers are the kinds the server sends.
    const feature = readFileSync(join(import.meta.dirname, '../public/js/features/door-drink-feature.js'), 'utf8');
    for (const kind of ['portal_doors', 'portal_poured']) assert.ok(feature.includes(`'msg:${kind}'`), kind);
    assert.match(readFileSync(join(SERVER_DIR, 'deploy/groddle-realtime.service'), 'utf8'), /-portals-file \/var\/lib\/groddle-realtime\/realtime-portals\.json/);
  });

  const php = (op, args) => JSON.parse(String(execFileSync(PHP, ['-r', `
    foreach (['Economy', 'LedgerMath', 'LedgerCredits', 'Ledger', 'LedgerUse'] as $c) require ${JSON.stringify(SITE_DIR)} . "/src/$c.php";
    use Groddle\\Minn\\{LedgerUse};
    $in = json_decode(stream_get_contents(STDIN), true);
    $a = $in['args'];
    echo json_encode(match ($in['op']) {
      'savedLeft' => LedgerUse::savedLeft($a[0], $a[1], $a[2] ?? null),
      'catchUp' => LedgerUse::catchUp($a[0], ['trade' => $a[1], 'gave' => $a[2], 'got' => ['items' => [], 'currants' => 0], 'k' => []]),
      'classes' => LedgerUse::CLASSES,
    });`], { input: JSON.stringify({ op, args }) })));
  const save = (bottleUses, inv = { [DOOR_DRINK]: 1 }) => ({ playerState: JSON.stringify({ version: 7, inventory: inv, player: { currants: 0 }, systems: { features: { 'door-drink': { version: 1, active: null, seq: 3, portals: {}, bottleUses } } } }) });

  it('the site\'s ledger knows the Door Drink\'s three pours, kept as the feature keeps them', { skip: skipWithoutSite || !HAS_PHP }, () => {
    assert.deepEqual(php('classes', [])[DOOR_DRINK], [3, 'door-drink', 'bottleUses', true]);
    assert.equal(php('savedLeft', [save(2), DOOR_DRINK]), 2);
    assert.equal(php('savedLeft', [save(3), DOOR_DRINK]), null, 'a full bottle');
    // A load that applies an emptying pour the save has not: the bottle leaves and the next starts full.
    const after = php('catchUp', [save(1), 'use-00000000000000cd', { items: { [DOOR_DRINK]: 1 }, currants: 0 }]);
    const st = JSON.parse(after.playerState);
    assert.equal(st.inventory[DOOR_DRINK] ?? 0, 0);
    assert.equal(normalizePortalGroup(st.systems.features['door-drink']).bottleUses, DOOR_DRINK_USES);
  });

});

describe('#1053 the refund tool (tools/ops/door-drink-refund.mjs)', () => {
  it('finds the saves with a poured door, and leaves out those given one and the staff', async () => {
    const { doorEvidence, refundPlan } = await import('../tools/ops/door-drink-refund.mjs');
    assert.equal(doorEvidence({ version: 1, active: null, seq: 0, portals: {}, bottleUses: 3 }).poured, false, 'a fresh save');
    assert.equal(doorEvidence(null).poured, false);
    assert.deepEqual(doorEvidence({ seq: 2, portals: { p2: {} }, bottleUses: 1 }).why, ['1 door in the save', '2 poured (seq)']);
    assert.deepEqual(doorEvidence({ seq: 0, retired: 1, bottleUses: 3 }).why, ['1 cleared online']);
    const rows = [
      { id: 1, slice: { seq: 4 } },
      { id: 70, slice: { seq: 1, bottleUses: 2 } },
      { id: 76, slice: { seq: 0, bottleUses: 1, portals: {} } }, // an online pour since the release
      { id: 71, slice: { seq: 0, bottleUses: 3, portals: {} } },
      { id: 72, slice: { retired: 2 } },
      { id: 73, slice: { seq: 3 } },
      { id: 74, slice: undefined },
      { id: 75, slice: null },
    ];
    const plan = refundPlan(rows, { given: new Set([73]) });
    assert.deepEqual(plan.grant.map((r) => r.id), [70, 72]);
    assert.deepEqual(plan.given.map((r) => r.id), [73]);
    assert.deepEqual(plan.staff.map((r) => r.id), [1]);
    assert.equal(plan.unread, 1);
    assert.deepEqual(refundPlan(rows, { includeStaff: true }).grant.map((r) => r.id), [1, 70, 72, 73]);
  });

  it('writes nothing without --apply, and grants through the site\'s administrator give', () => {
    const src = readFileSync(join(import.meta.dirname, '../tools/ops/door-drink-refund.mjs'), 'utf8');
    assert.match(src, /if \(!opts\.apply\) \{/);
    assert.match(src, /m\.rest\('POST', '\/groddle\/v1\/admin\/give', \{ player: r\.id, items: \[\{ c: DOOR_DRINK, n: 1 \}\] \}\)/);
    // Every query it makes reads.
    for (const sql of src.match(/`SELECT[\s\S]*?;`/g) || []) assert.doesNotMatch(sql, /\b(INSERT|UPDATE|DELETE|REPLACE|DROP|ALTER)\b/i);
  });
});

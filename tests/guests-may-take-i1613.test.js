/**
 * "Guests may take this" (I1613, ours; Austin 2027-01-01: the smaller version, the first guest gets the whole
 * stack): one switch on a thing its owner set on a table, off by default (js/guests-may-take.js).
 *
 * - The game: who gets the switch and when; on, the row leaves the save through the pack and goes down open where
 *   it stands; refused, it is back on its table; off, the owner takes it back, or hears a guest was first.
 * - The site (src/LedgerDrop.php) on a throwaway database: tests/fixtures/drops/ledger-drop-open.php.
 * - The realtime server's side: groddle-afternoon-server drops_open_test.go.
 *
 * Run: node --test tests/guests-may-take-i1613.test.js
 */
import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createFeatureHost } from '../public/js/feature-host.js?v=658580e9';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?v=723bfbd9';
import { GUESTS_TEXT, GUESTS_VERB, guestsMayTakeClass, guestsMayTakeRow, withGuestsRow, withoutOpened } from '../public/js/guests-may-take.js?v=39dde823';
import { dropLockedNow, likeSharedStack, normalizeGroundStack } from '../public/js/drops-mp.js?v=08f86f56';
import { ownRowToSharedFloor } from '../public/js/home-floor-share.js?v=1dfff9aa';
import { makeVerbRow } from '../public/js/ui/verb-menu.js?v=87d91eac';
import { createDroppedItemState, setDownStack } from '../public/js/world-items.js?v=db0b7e34';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const OP = 'drop-00000000000000c1';
const TABLE = { items: { sammich: { max: 10, food: true }, apple: { max: 100, food: true }, pick: { max: 1 }, bag_bigger_gray: { max: 1 }, npc_cubimal_fox: { max: 1, tag: 'name' } }, untradeable: {} };
const HOME = 'RH_HOME_INT';
const settle = () => new Promise((r) => setTimeout(r, 30));

describe('who gets the switch', () => {
  const row = { id: 'a', classTsid: 'sammich', count: 3, x: 1000, y: 540, on: 4, decor: true };
  it('a plain thing on a piece of furniture, never on the floor', () => {
    assert.equal(guestsMayTakeRow(row, { max: 10 }), true);
    assert.equal(guestsMayTakeRow({ ...row, on: undefined }, { max: 10 }), false);
    assert.equal(guestsMayTakeRow(row, null), false, 'nothing the shared floor does not take');
  });
  it('never furniture, cabinets, bags, wrapped presents, rare things, tools or things with words or contents', () => {
    for (const c of ['furniture_tabledining', 'bag_furniture_cabinet', 'bag_bigger_gray', 'bag_gift_box_wrapped', 'pick']) assert.equal(guestsMayTakeClass(c, { max: 1 }), false, c);
    assert.equal(guestsMayTakeClass('npc_cubimal_fox', { max: 1, tag: 'name' }), false);
    for (const more of [{ contents: [{ c: 'apple' }] }, { name: 'Mine' }, { points: [4] }, { tags: ['x'] }]) assert.equal(guestsMayTakeRow({ ...row, ...more }, { max: 10 }), false);
  });
  it('sits right after Pick up, drawn as a switch', () => {
    const rows = withGuestsRow([{ id: 'pickup', label: 'Pick up', enabled: true }, { id: 'pull_string' }], { on: true, enabled: true });
    assert.deepEqual(rows.map((v) => v.id), ['pickup', GUESTS_VERB, 'pull_string']);
    assert.deepEqual([rows[1].on, rows[1].tooltip, rows[1].durationMs], [true, 'The first guest to pick it up keeps it.', 0]);
    const attrs = {};
    const btn = makeVerbRow({ createElement: () => ({ dataset: {}, setAttribute: (k, v) => { attrs[k] = v; } }) }, rows[1]);
    assert.equal(attrs.role, 'menuitemcheckbox');
    assert.equal(attrs['aria-checked'], 'true');
    assert.ok(btn.innerHTML.includes('vm-switch is-on'));
  });
  it('a guest sees it once: the locked copy of the saved home gives way to the open one', () => {
    const rows = [{ id: 'mp1', classTsid: 'sammich', x: 1000, y: 540 }, { id: 'mp2', classTsid: 'sammich', x: 1100, y: 540 }];
    assert.deepEqual(withoutOpened(rows, [{ classTsid: 'sammich', x: 1000, y: 540, open: true }]).map((r) => r.id), ['mp2']);
    assert.equal(withoutOpened(rows, [{ classTsid: 'sammich', x: 1000, y: 540 }]).length, 2, 'not for a floor stack');
  });
  it('an open stack is never held for the owner beside it, and no floor pile joins it', () => {
    const s = normalizeGroundStack({ id: OP, c: 'sammich', n: 3, x: 250, y: 540, open: true, by: { id: 7, name: 'Ada' } }, 'HOUSE_7', 9);
    assert.equal(s.open, true);
    assert.equal(dropLockedNow(s, 9, { x: 250, y: 540 }), false);
    assert.equal(dropLockedNow({ ...s, open: undefined }, 9, { x: 250, y: 540 }), true);
    assert.equal(likeSharedStack([s], 'HOUSE_7', { c: 'sammich', x: 250, y: 540, by: 7 }, TABLE.items.sammich), null);
  });
});

describe('the owner turns it on and off', () => {
  const handlers = {};
  const client = {
    state: 'online', street: 'HOUSE_7', me: { id: 7, name: 'Ada' }, sent: [],
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
    send(kind, payload) { this.sent.push([kind, payload]); return true; },
    emit(ev, msg) { for (const fn of handlers[ev] || []) fn(msg); },
  };
  const applied = new Set();
  const toasts = [];
  let host;
  let own = true;
  let table = true;
  let room = null;
  const engine = {
    mode: 'multiplayer', started: true, streetTsid: HOME, dropTsid: HOME, inv: {}, player: { x: 1000, y: 620 },
    droppedItems: createDroppedItemState({ streets: {} }),
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'homeDropOrigin') return { owner: own ? 7 : 9, room: 'interior', floor: 0, houseX: 750, own };
      if (hook === 'openStackHost') return table && args[0]?.open ? { on: 4, y: args[0].y } : null;
      if (hook === 'packRoom') return room;
      if (hook === 'ledgerReceipt') return applied.has(args[0]) ? false : Boolean(applied.add(args[0]));
      return host.query(hook, ...args);
    },
    collect: () => [], redrawDroppedStacks: () => {}, setData: () => {}, toast: (t) => toasts.push(t), pushActivity: () => {},
    playSound: () => {}, floatText: () => {}, refreshPack: () => {}, save: () => {}, packDropBlocked: () => '',
    shareOwnStack: (id, x, y, opts) => ownRowToSharedFloor(host, engine, { state: engine.droppedItems, key: HOME, inv: engine.inv, id, x, y, ...opts }),
    placeOwnStack: (tsid, c, n, { x, y, ...o }) => setDownStack(engine.droppedItems, tsid, c, n, { x, y }, o),
  };
  const rows = () => engine.droppedItems.streets[HOME] || [];
  const last = (kind) => client.sent.filter(([k]) => k === kind).at(-1)?.[1];
  const session = () => globalThis.groddleDrops;
  const ground = (stacks = [], more = {}) => client.emit('msg:ground_state', { street: 'HOUSE_7', stacks, open: true, ...more });
  const opened = (n = 3) => ({ id: OP, c: 'sammich', n, x: 250, y: 540, open: true, by: { id: 7, name: 'Ada' }, at: 1 });

  before(async () => {
    globalThis.document = { baseURI: 'https://groddle.localhost/' };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.fetch = async (url) => {
      const body = String(url).includes('trade-items.json') ? TABLE : { drops: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    host = createFeatureHost([dropsMpFeature]);
    dropsMpFeature.init(engine);
    dropsMpFeature.onTick(16, 0, engine);
    await settle();
  });
  after(() => {
    for (const k of ['document', 'GRODDLE_MP_BOOT', 'fetch', 'groddleDrops']) delete globalThis[k];
  });
  beforeEach(() => {
    own = true;
    table = true;
    room = null;
    engine.inv = {};
    engine.droppedItems = createDroppedItemState({ streets: { [HOME]: [{ id: 'world-item-1', classTsid: 'sammich', count: 3, x: 1000, y: 540, on: 4, decor: true }] } });
    client.sent.length = 0;
    toasts.length = 0;
    applied.clear();
    ground();
  });
  const target = (id, extra = {}) => ({ classId: 'dropped_item', worldItemId: id, state: { id, classTsid: 'sammich', count: 3, ...extra } });

  it('off by default, and only at home with a server that knows it', () => {
    assert.deepEqual(session().guests('world-item-1'), { on: false, enabled: true, reason: '' });
    const verbs = dropsMpFeature.decorateVerbs(target('world-item-1'), [{ id: 'pickup', enabled: true }], engine);
    assert.deepEqual(verbs.map((v) => v.id), ['pickup', GUESTS_VERB]);
    ground([], { open: undefined });
    assert.equal(session().guests('world-item-1'), null, 'an older server');
    ground();
    own = false;
    assert.equal(session().guests('world-item-1'), null, 'on a visit');
  });

  it('solo and the Testing Lab never have it: the switch is asked of the live session only', () => {
    assert.equal(dropsMpFeature.guestsMayTake('world-item-1', { ...engine, mode: 'solo' }), null);
    assert.equal(dropsMpFeature.setGuestsMayTake('world-item-1', { ...engine, mode: 'solo' }), null);
  });

  it('a full pack, or a thing you keep, says why and moves nothing', () => {
    room = 0;
    assert.equal(session().guests('world-item-1').reason, GUESTS_TEXT.full);
    dropsMpFeature.setGuestsMayTake('world-item-1', engine);
    assert.equal(rows().length, 1);
    assert.equal(client.sent.length, 0);
    assert.equal(toasts.at(-1), GUESTS_TEXT.full);
    room = null;
    engine.packDropBlocked = () => 'You are keeping it.';
    assert.deepEqual(session().guests('world-item-1'), { on: false, enabled: false, reason: 'You are keeping it.' });
    engine.packDropBlocked = () => '';
  });

  it('on: it leaves the save for the shared floor where it stands, once, and the pack ends as it was', async () => {
    engine.inv = { sammich: 2 };
    assert.equal(dropsMpFeature.runVerbOverride(target('world-item-1'), GUESTS_VERB, engine), true);
    assert.equal(rows().length, 0);
    assert.equal(session().list(HOME).find((s) => s.open)?.count, 3, 'shown on its table at once');
    await settle();
    assert.deepEqual([last('ground_drop').item, last('ground_drop').x, last('ground_drop').y, last('ground_drop').open, last('ground_drop').merge], [{ c: 'sammich', n: 3 }, 1000, 540, true, false]);
    const answer = { ref: last('ground_drop').ref, op: OP, status: 'settled', stack: opened() };
    client.emit('msg:ground_dropped', answer);
    client.emit('msg:ground_dropped', answer);
    assert.equal(engine.inv.sammich, 2, 'taken out of the pack once');
    assert.equal(toasts.at(-1), 'Guests may take your Sammiches now. The first to pick it up keeps it.');
    assert.deepEqual(session().guests(OP), { on: true, enabled: true, reason: '' });
    table = false;
    assert.equal(session().guests(OP), null, 'its table gone, it lies on the floor');
  });

  it('refused, it is back on its table and nothing is in the pack', async () => {
    session().turnGuests('world-item-1');
    await settle();
    client.emit('msg:ground_dropped', { ref: last('ground_drop').ref, status: 'refused', why: 'busy', text: 'Wait a moment.' });
    assert.equal(engine.inv.sammich || 0, 0);
    assert.deepEqual(rows().map((r) => [r.classTsid, r.count, r.x, r.y, r.on, r.decor]), [['sammich', 3, 1000, 540, 4, true]]);
  });

  it('no word from the site: it waits in the pack, never both on the table and on the floor', async () => {
    session().turnGuests('world-item-1');
    await settle();
    client.emit('msg:ground_dropped', { ref: last('ground_drop').ref, op: OP, status: 'refused', why: 'off', text: 'Not now.' });
    assert.equal(engine.inv.sammich, 3);
    assert.equal(rows().length, 0);
  });

  it('the line lost before it was sent: back on the table', () => {
    session().turnGuests('world-item-1');
    client.state = 'offline';
    client.emit('state', { state: 'offline' });
    client.state = 'online';
    assert.equal(engine.inv.sammich || 0, 0);
    assert.equal(rows().length, 1);
  });

  it('off: back onto its table, locked; a guest who was first keeps it', async () => {
    engine.droppedItems = createDroppedItemState({ streets: {} });
    ground([opened()]);
    session().turnGuests(OP);
    assert.equal(last('ground_pickup').id, OP);
    client.emit('msg:ground_taken', { op: `${OP}-t`, id: OP, status: 'settled', item: { c: 'sammich', n: 3 } });
    assert.deepEqual(rows().map((r) => [r.count, r.x, r.y, r.on, r.decor]), [[3, 1000, 540, 4, true]]);
    assert.equal(engine.inv.sammich || 0, 0);
    assert.equal(toasts.at(-1), 'Only you can pick up your Sammiches now.');

    engine.droppedItems = createDroppedItemState({ streets: {} });
    ground([opened()]);
    session().turnGuests(OP);
    client.emit('msg:ground_taken', { id: OP, status: 'refused', why: 'gone', text: 'That stack has already been picked up.' });
    assert.equal(rows().length, 0);
    assert.equal(toasts.at(-1), 'That stack has already been picked up.');
  });
});

/** The database to make the throwaway one on (as tests/g560-shared-pickup.test.js). */
function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const hasPhp = HAS_PHP;
const db = mysql();
const reachable = db && hasPhp && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!existsSync(join(SITE_DIR, 'src/LedgerDrop.php')) && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site keeps it (LedgerDrop)', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/drops/ledger-drop-open.php'), engineDir, SITE_DIR, 'run', db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });
  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });
  it('out of the owner\'s belongings once, and the list says it is open', () => {
    assert.equal(r.call, true);
    assert.deepEqual([r.opened, r.again], [{ status: 'settled' }, { status: 'settled' }]);
    assert.equal(r.afterOpen.ledger['7'], 55);
    assert.deepEqual([r.afterOpen.row.count, r.afterOpen.row.floated, r.afterOpen.listed.open, r.afterOpen.listed.float], [5, 2, true, undefined]);
  });
  it('nothing joins it', () => {
    assert.deepEqual(r.beside, { status: 'settled' });
    assert.deepEqual([r.afterBeside.a.count, r.afterBeside.b.count, r.afterBeside.listed.open], [5, 2, undefined]);
  });
  it('only the owner, only at home', () => {
    assert.deepEqual([r.guest.why, r.street.why], ['open_place', 'open_place']);
    assert.deepEqual([r.afterRefused['7'], r.afterRefused['11']], [53, 5], 'nothing moved');
  });
  it('one person gets it', () => {
    assert.equal(r.guestTakes.status, 'settled');
    assert.equal(r.ownerTakes.status, 'refused');
    assert.deepEqual([r.afterTake.row.status, r.afterTake.row.taker_id, r.afterTake.ledger['9'], r.afterTake.ledger['7']], ['taken', 9, 5, 53]);
  });
  it('set down elsewhere it is an ordinary stack; a floating one still floats', () => {
    assert.equal(r.moved.status, 'settled');
    assert.deepEqual([r.afterMove.row.floated, r.afterMove.row.x, r.afterMove.listed.open], [0, 300, undefined]);
    assert.deepEqual([r.floating.row.floated, r.floating.listed.float], [1, true]);
  });
});

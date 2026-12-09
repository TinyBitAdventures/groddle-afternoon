/**
 * Root R3 (2026-12-06): a result reaches the character whatever happened to the socket that asked.
 * The server keeps it (groddle-afternoon-server owe.go) and sends it again until the page acks it
 * after saving; the page applies each oid once (js/owed-book.js, realtime-client owed()). Ledger
 * receipts stay in every save write until one holding them lands, so the site stamps each by id.
 */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createRealtimeClient } from '../public/js/realtime-client.js?v=6b8e817f';
import { createOwedBook, OWED_KEEP_MS, OWED_MAX } from '../public/js/owed-book.js?v=fbbefb52';
import { tradeFeature } from '../public/js/features/trade-feature.js?v=d05ef0ab';
import { greetersFeature } from '../public/js/features/greeters-feature.js?v=822f6c1f';
import { TWIG } from '../public/js/greeters.js?v=b9cb8379';
import { SERVER_DIR, skipWithoutServer } from '../tools/repos.mjs';

const root = join(import.meta.dirname, '..');
const flush = () => new Promise((r) => setImmediate(r));

/** A realtime client on a fake socket, online as player 7. */
async function onlineClient() {
  const made = [];
  class FakeSocket {
    constructor() { this.readyState = 0; this.sent = []; made.push(this); }
    send(data) { this.sent.push(JSON.parse(data)); }
    close() { this.readyState = 3; }
  }
  const client = createRealtimeClient({ ticket: async () => ({ ticket: 't', path: '/ws' }), baseUri: 'https://groddle.localhost/play/online/', WebSocket: FakeSocket, setTimeout: () => 0, clearTimeout: () => {}, now: () => 1_000_000, random: () => 0.5 });
  client.start();
  await flush();
  const ws = made.at(-1);
  ws.readyState = 1;
  ws.onopen?.();
  ws.onmessage({ data: JSON.stringify({ t: 'hello', you: { id: 7, name: 'Ada' } }) });
  const receive = async (msg) => { ws.onmessage({ data: JSON.stringify(msg) }); await flush(); await flush(); };
  const acks = () => ws.sent.filter((m) => m.t === 'owed_ack').map((m) => m.id);
  return { client, receive, acks };
}

/** A store over an owed book whose saves land when `landed` says. */
function store(book = createOwedBook()) {
  const s = { book, landed: true, persists: 0, has: (oid) => book.has(oid), add: (oid) => book.add(oid), async persist() { s.persists += 1; return s.landed; } };
  return s;
}

describe('owed results on the page (realtime-client owed)', () => {
  it('applies an owed result once, acks it after the save lands, and acks again what it already has', async () => {
    const { client, receive, acks } = await onlineClient();
    const st = store();
    client.useOwedStore(st);
    const got = [];
    const plain = [];
    client.owed('radiate_done', (m) => { got.push(m.rad); });
    client.on('msg:radiate_done', (m) => plain.push(m.rad));
    const msg = { t: 'radiate_done', oid: 'radiate_done:7-1', rad: '7-1' };
    await receive(msg);
    assert.deepEqual(got, ['7-1']);
    assert.deepEqual(acks(), ['radiate_done:7-1']);
    // Sent again (a reconnect before the ack arrived): not applied twice, acked again.
    await receive(msg);
    assert.deepEqual(got, ['7-1']);
    assert.deepEqual(acks(), ['radiate_done:7-1', 'radiate_done:7-1']);
    // Without an oid (an older server) it is a plain message.
    await receive({ t: 'radiate_done', rad: '7-2' });
    assert.deepEqual(plain, ['7-2']);
    assert.deepEqual(got, ['7-1']);
  });

  it('no ack while the save has not landed, and none when a handler cannot take it yet', async () => {
    const { client, receive, acks } = await onlineClient();
    const st = store();
    st.landed = false;
    client.useOwedStore(st);
    let ready = false;
    let n = 0;
    client.owed('rook_you', () => { if (!ready) return false; n += 1; });
    client.owed('spice_got', () => { n += 10; });
    await receive({ t: 'rook_you', oid: 'rook_you:defeat-GA5-1', why: 'defeat_help' });
    assert.equal(n, 0);
    assert.equal(st.has('rook_you:defeat-GA5-1'), false, 'not taken: it comes again');
    await receive({ t: 'spice_got', oid: 'spice_got:GA5-0-1' });
    assert.equal(n, 10);
    assert.deepEqual(acks(), [], 'the save holding it never landed');
    // The next connect sends both again: the spice is not applied twice, the rook now is.
    st.landed = true;
    ready = true;
    await receive({ t: 'rook_you', oid: 'rook_you:defeat-GA5-1', why: 'defeat_help' });
    await receive({ t: 'spice_got', oid: 'spice_got:GA5-0-1' });
    assert.equal(n, 11);
    assert.deepEqual(acks(), ['rook_you:defeat-GA5-1', 'spice_got:GA5-0-1']);
  });

  it('the applied book survives a reload and forgets by age and count', () => {
    let now = 5_000_000;
    const book = createOwedBook({ now: () => now });
    book.add('key_got:GA5-1-9');
    book.add('not an oid');
    const again = createOwedBook({ now: () => now });
    again.restore(JSON.parse(JSON.stringify(book.save())));
    assert.equal(again.has('key_got:GA5-1-9'), true);
    assert.equal(again.size, 1);
    now += OWED_KEEP_MS + 1;
    again.restore(book.save());
    assert.equal(again.size, 0);
    const big = createOwedBook({ now: () => now });
    for (let i = 0; i <= OWED_MAX; i += 1) big.add(`spice_got:s-${i}`);
    assert.equal(big.size, OWED_MAX);
    assert.equal(big.has('spice_got:s-0'), false);
  });
});

/**
 * Auction sales paid twice: auctions-feature applies a whole answer in one loop, and the save kept
 * only the last 24 applied ids, so a batch of 30 left six unstamped at the site and the next sync paid
 * them again. Every receipt applied stays in the save write until one holding it lands.
 */
describe('ledger receipts: a burst larger than the applied list', () => {
  const engine = { mode: 'multiplayer' };
  beforeEach(() => tradeFeature.restore(undefined, engine));

  it('a receipt applied once is never applied again, however many came after it before a save', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `auc-${String(i).padStart(16, '0')}-p`);
    for (const id of ids) assert.equal(tradeFeature.ledgerReceipt(id), true, `${id} applies the first time`);
    const written = tradeFeature.save()?.applied || [];
    assert.deepEqual(ids.filter((id) => !written.includes(id)), [], 'every applied receipt is in the save write, so the site stamps it');
    assert.equal(tradeFeature.ledgerReceipt(ids[0]), false, 'the first sale is not paid again');
  });

  it('a reload before the write landed keeps them listed and known', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `auc-${String(i).padStart(16, '0')}-q`);
    for (const id of ids) tradeFeature.ledgerReceipt(id);
    const saved = JSON.parse(JSON.stringify(tradeFeature.save()));
    tradeFeature.restore(saved, engine);
    for (const id of ids) assert.equal(tradeFeature.ledgerReceipt(id), false, `${id} after a reload`);
    assert.deepEqual(ids.filter((id) => !tradeFeature.save().applied.includes(id)), []);
  });
});

// —— Greeter Twig ——

function fakeClient() {
  const listeners = new Map();
  const sent = [];
  return {
    state: 'online',
    me: { id: 7 },
    sent,
    on(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
      return () => listeners.get(type)?.delete(fn);
    },
    send(t, payload = {}) {
      if (this.state !== 'online') return false;
      sent.push({ t, ...payload });
      return true;
    },
    emit(type, msg) { for (const fn of listeners.get(type) || []) fn(msg); },
    frame(msg) { this.emit(`msg:${msg.t}`, msg); },
  };
}

function fakeEngine(inv = {}) {
  const calls = { prompts: [], dialogs: [], activity: [] };
  return {
    mode: 'multiplayer', started: true, inv, calls, streetTsid: 'GA5101HF7F429V5', player: { x: 300, y: -90 },
    prompt(opts) { calls.prompts.push(opts); return ''; },
    removePrompt() {}, toast() {}, pushActivity(t) { calls.activity.push(t); },
    scriptedDialogue(o) { calls.dialogs.push(o); }, setData() {}, save() {}, refreshPack() {},
    transientInstance: () => false, homeContext: () => ({ inHome: false }), query: () => null,
  };
}

const fakeSite = () => ({
  async greeterState() { return { opted: false, graduated: false, trainee: false, eligible: true, level: 2, need: 10 }; },
  async greet() { return { status: 'recorded' }; },
});

/** A new player's summons cut by a reload: the page that comes back asks, and the twig comes back. */
describe('Greeter Twig: a summons cut by a reload', () => {
  beforeEach(() => greetersFeature._reset());
  afterEach(() => greetersFeature._reset());

  it('asks after the summons when it comes back owing the twig, and gets it back when it ended', async () => {
    const engine = fakeEngine({ [TWIG]: 1 });
    const client = fakeClient();
    greetersFeature._session(engine, client, { account: fakeSite() });
    client.frame({ t: 'greeter_available', free: 2, here: false });
    engine.calls.prompts.at(-1).onChoice('ok');
    assert.ok(!(engine.inv[TWIG] > 0), 'the summons took the twig');
    const saved = greetersFeature.save();
    assert.equal(saved.twigOwed, true);

    greetersFeature._reset();
    greetersFeature.restore(saved);
    const engine2 = fakeEngine({ ...engine.inv });
    const client2 = fakeClient();
    greetersFeature._session(engine2, client2, { account: fakeSite() });
    client2.emit('state', { state: 'online' });
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(client2.sent.some((m) => m.t === 'greeter_sync'), 'asks the server what became of the summons');
    client2.frame({ t: 'greeter_summon_status', open: false, greeted: false });
    assert.ok(engine2.inv[TWIG] > 0, 'the twig is back');
    assert.equal(greetersFeature._slice().twigOwed, false);
  });
});

// —— Every owed kind has a handler ——

function jsFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...jsFiles(p));
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

describe('the server owed kinds and the page', () => {
  it('every kind the server owes has an owed handler, and every listener of one handles it owed', { skip: skipWithoutServer }, () => {
    const delivery = readFileSync(join(SERVER_DIR, 'delivery.go'), 'utf8');
    const owed = [...delivery.matchAll(/^\t"([a-z0-9_]+)":\s+\{deliverOwed,/gm)].map((m) => m[1]);
    assert.ok(owed.length >= 10, `owed kinds in delivery.go: ${owed}`);
    const files = jsFiles(join(root, 'public/js')).map((p) => [p.slice(root.length + 1), readFileSync(p, 'utf8')]);
    for (const kind of owed) {
      const handled = files.filter(([, src]) => src.includes(`.owed?.('${kind}'`) || src.includes(`.owed('${kind}'`));
      assert.ok(handled.length, `${kind} is owed by the server but no feature calls client.owed('${kind}', ...)`);
      // A message with an oid goes only to owed handlers: a plain listener alone would never hear it.
      for (const [rel, src] of files) {
        if (src.includes(`'msg:${kind}'`) || src.includes(`listen('${kind}'`)) {
          assert.ok(handled.some(([r]) => r === rel), `${rel} listens for ${kind} but has no owed handler for it`);
        }
      }
    }
  });
});

// —— Yard acts ——

describe('yard acts: the page waits as long as the site may take, and the owner drains what it applied', () => {
  it('a visitor gives up on an act no sooner than the server says an answer can take (never 8 s)', async () => {
    const { answerWaitMs, ANSWER_WAIT_FALLBACK_MS } = await import('../public/js/online-request.js?v=5fa7a635');
    assert.ok(ANSWER_WAIT_FALLBACK_MS >= 16000, `fallback ${ANSWER_WAIT_FALLBACK_MS}`);
    assert.ok(answerWaitMs({ answerWaitMs: 34400 }) >= 34400);
    const src = readFileSync(join(root, 'public/js/features/yard-verbs-mp-feature.js'), 'utf8');
    assert.match(src, /wall - a\.at > Math\.max\(ASK_MS, answerWaitMs\(client\)\)/);
  });

  it('once the save holding pushed acts has landed, the owner asks the site to drop them', () => {
    const src = readFileSync(join(root, 'public/js/features/yard-verbs-mp-feature.js'), 'utf8');
    const apply = src.slice(src.indexOf('function applyOwn('), src.indexOf('function dropLanded('));
    assert.match(apply, /dropLanded\(\)/);
    const drop = src.slice(src.indexOf('function dropLanded('), src.indexOf('function dropLanded(') + 600);
    assert.match(drop, /savedThrough\(saveStore\)\) await loadOwn\(\)/);
  });
});

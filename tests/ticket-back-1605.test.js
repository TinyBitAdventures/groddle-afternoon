/**
 * I1605: a race, a Great Hog Haul or a Game of Crowns that ends before GO through no doing of whoever
 * used the ticket gives it back. The server says so in the end message, to the ticket's holder alone
 * ({ refund: true, ticket }, owed: it can come again), and gives the site's ledger one credit; the page
 * puts exactly one ticket in the pack for it (races-mp.js ticketBack, races-feature and crowns-feature
 * mpTicketBack). The server's half: groddle-afternoon-server ticket_back_test.go.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MP_RACE_TEXT, ticketBack, ticketsBackList } from '../public/js/races-mp.js?v=cf62a9e8';
import { normalizeRaceRecord } from '../public/js/races.js?v=9f77d5be';
import { CROWNS_TICKET } from '../public/js/game-of-crowns.js?v=44ed32e6';
import { serverPath, skipWithoutServer } from '../tools/repos.mjs';

const ID = '00000000000000a1';
const TICKET = 'race_ticket_canyon_run';
const END = { t: 'race_end', match: ID, course: 'canyon_run', title: 'Canyon Run', winner: null, left: { id: 8, name: 'Bo' }, why: 'left', scores: [], refund: true, ticket: TICKET, oid: `race_end:${ID}` };
const LINE = `${MP_RACE_TEXT.calledOff('')} ${MP_RACE_TEXT.ticketBack}`;

let seq = 0;
const fresh = async (name) => (await import(`../public/js/features/${name}-feature.js?fresh=i1605-${(seq += 1)}`));

function client({ owed = true } = {}) {
  const on = new Map();
  const owes = new Map();
  const add = (m, k, fn) => m.set(k, [...(m.get(k) || []), fn]);
  const c = {
    state: 'online',
    street: 'GA5',
    me: { id: 7, name: 'Ada' },
    players: [{ id: 8, name: 'Bo', x: 0, y: 0 }],
    sent: [],
    on(type, fn) { add(on, type, fn); },
    send(kind, payload) { this.sent.push({ kind, ...payload }); return true; },
    emit(type, msg) { for (const fn of on.get(type) || []) fn(msg); },
    /** An owed message: each handler of its kind, or the plain one on a page that knows no owed results. */
    owe(msg) {
      const fns = owes.get(msg.t) || on.get(`msg:${msg.t}`) || [];
      for (const fn of fns) fn(structuredClone(msg));
    },
  };
  if (owed) c.owed = (kind, fn) => add(owes, kind, fn);
  return c;
}

function page(c, inv = {}) {
  const log = { toasts: [], activity: [], saves: 0 };
  return {
    log,
    mode: 'multiplayer',
    inv,
    pc: { currants: 0, xp: 0, imagination: 0 },
    player: { x: 100, y: 500 },
    streetTsid: 'GA5',
    started: false,
    query: (hook) => (hook === 'realtimeClient' ? c : null),
    toast: (t) => log.toasts.push(t),
    pushActivity: (t) => log.activity.push(t),
    save() { log.saves += 1; },
    updateHud() {}, refreshPack() {}, setData() {}, prompt: () => 'p1', removePrompt() {}, playSound() {}, achievement() {}, hideGameSplash() {}, questFlag() {},
    placement: () => [], transientInstance: () => false, homeContext: () => ({ inHome: false }), travelGate: () => null, param: () => null, inScene: () => false,
  };
}

describe('the ticket an end message gives back', () => {
  it('is read from a refund for a race ticket, once a match', () => {
    assert.deepEqual(ticketBack(END, []), { ticket: TICKET, done: [ID] });
    assert.equal(ticketBack(END, [ID]), null, 'the same match again');
    assert.deepEqual(ticketBack({ ...END, match: '00000000000000a2' }, [ID]).done, [ID, '00000000000000a2']);
  });

  it('is nothing in any other end: an older server\'s, a lost race, a wrong id or item', () => {
    const { refund, ticket, ...old } = END;
    assert.equal(ticketBack(old, []), null);
    assert.equal(ticketBack({ ...END, refund: 'true' }, []), null);
    assert.equal(ticketBack({ ...END, ticket: 'gold' }, []), null);
    assert.equal(ticketBack({ ...END, ticket: undefined }, []), null);
    assert.equal(ticketBack({ ...END, match: 'x' }, []), null);
    assert.equal(ticketBack(null, []), null);
  });

  it('keeps the last twenty matches, and only match ids', () => {
    const many = Array.from({ length: 30 }, (_, i) => i.toString(16).padStart(16, '0'));
    assert.deepEqual(ticketsBackList([...many, 'x', 4, null]), many.slice(-20));
    assert.equal(ticketBack({ ...END }, many).done.length, 20);
    assert.deepEqual(ticketsBackList(undefined), []);
    assert.deepEqual(normalizeRaceRecord({ ticketsBack: [ID, 'junk'] }).ticketsBack, [ID]);
    assert.equal('ticketsBack' in normalizeRaceRecord({}), false, 'a save with none is as it was');
  });
});

describe('races-feature puts one ticket back', () => {
  it('on a page that reloaded with the ticket still spent: one, however often it is told, and after another reload', async () => {
    const { racesFeature } = await fresh('races');
    const c = client();
    const engine = page(c);
    racesFeature.restore({ pendingTicket: TICKET });
    racesFeature.onStreetEnter({ tsid: 'GA5' }, engine);
    c.owe(END);
    assert.equal(engine.inv[TICKET], 1);
    assert.equal(racesFeature._state().record.pendingTicket, null, 'not given back a second time by asking');
    assert.ok(engine.log.toasts.includes(LINE), engine.log.toasts.join('|'));
    assert.ok(engine.log.saves > 0);
    c.owe(END);
    c.emit('msg:race_end', END);
    c.emit('msg:race_ticket', { t: 'race_ticket', refund: false });
    c.emit('msg:race_ticket', { t: 'race_ticket', refund: true });
    assert.equal(engine.inv[TICKET], 1);
    // The next page, from that save, told again.
    const slice = JSON.parse(JSON.stringify(racesFeature.save()));
    assert.deepEqual(slice.ticketsBack, [ID]);
    const { racesFeature: next } = await fresh('races');
    const c2 = client();
    const engine2 = page(c2, { ...engine.inv });
    next.restore(slice);
    next.onStreetEnter({ tsid: 'GA5' }, engine2);
    c2.owe(END);
    assert.equal(engine2.inv[TICKET], 1);
    assert.deepEqual(engine2.log.toasts, []);
  });

  it('leaves a newer challenge\'s ticket spent', async () => {
    const { racesFeature } = await fresh('races');
    const c = client();
    const engine = page(c, { [TICKET]: 1 });
    racesFeature.onStreetEnter({ tsid: 'GA5' }, engine);
    c.emit('msg:race_waiting', {}); // nothing open: ignored
    racesFeature.restore({ pendingTicket: 'race_ticket_rainbow_run' });
    c.owe(END);
    assert.equal(engine.inv[TICKET], 2);
    assert.equal(racesFeature._state().record.pendingTicket, 'race_ticket_rainbow_run');
  });

  it('gives a Race Ticket back as a Race Ticket, and the haul\'s as a haul ticket', async () => {
    const { racesFeature } = await fresh('races');
    const c = client();
    const engine = page(c);
    racesFeature.onStreetEnter({ tsid: 'GA5' }, engine);
    c.owe({ ...END, ticket: 'race_ticket' });
    c.owe({ ...END, match: '00000000000000a2', course: 'hogtie_piggy', ticket: 'race_ticket_hogtie_piggy' });
    assert.deepEqual(engine.inv, { race_ticket: 1, race_ticket_hogtie_piggy: 1 });
  });

  it('gives nothing for an end with no refund: after GO, the holder who left, the other racer, an older server', async () => {
    const { racesFeature } = await fresh('races');
    const c = client();
    const engine = page(c);
    racesFeature.onStreetEnter({ tsid: 'GA5' }, engine);
    const { refund, ticket, ...none } = END;
    c.owe(none);
    c.owe({ ...none, match: '00000000000000a2', left: { id: 7, name: 'Ada' } });
    c.owe({ ...none, match: '00000000000000a3', winner: { id: 8, name: 'Bo' }, why: 'won' });
    assert.deepEqual(engine.inv, {});
  });

  it('a page that knows no owed results takes the plain message once too', async () => {
    const { racesFeature } = await fresh('races');
    const c = client({ owed: false });
    const engine = page(c);
    racesFeature.onStreetEnter({ tsid: 'GA5' }, engine);
    c.owe(END);
    c.owe(END);
    assert.equal(engine.inv[TICKET], 1);
  });
});

describe('crowns-feature puts one ticket back', () => {
  const CROWN = { t: 'crown_end', match: ID, round: 0, winner: null, seconds: 0, played: false, why: 'short', refund: true, ticket: CROWNS_TICKET, oid: `crown_end:${ID}` };
  it('once a match, over a repeat and a reload, and none for a plain end', async () => {
    const { crownsFeature } = await fresh('crowns');
    const c = client();
    const engine = page(c);
    crownsFeature.restore({ wins: 2, pendingTicket: CROWNS_TICKET });
    crownsFeature.onStreetEnter({ tsid: 'GA5' }, engine);
    c.owe(CROWN);
    c.owe(CROWN);
    c.emit('msg:crown_end', CROWN);
    c.emit('msg:crown_ticket', { t: 'crown_ticket', refund: true });
    assert.equal(engine.inv[CROWNS_TICKET], 1);
    assert.ok(engine.log.toasts.includes(LINE));
    const slice = JSON.parse(JSON.stringify(crownsFeature.save()));
    assert.deepEqual([slice.wins, slice.pendingTicket, slice.ticketsBack], [2, null, [ID]]);
    const { crownsFeature: next } = await fresh('crowns');
    const c2 = client();
    const engine2 = page(c2, { ...engine.inv });
    next.restore(slice);
    next.onStreetEnter({ tsid: 'GA5' }, engine2);
    c2.owe(CROWN);
    assert.equal(engine2.inv[CROWNS_TICKET], 1);
    const { refund, ticket, ...plain } = CROWN;
    c2.emit('msg:crown_end', { ...plain, match: '00000000000000a2' });
    c2.owe({ ...CROWN, match: '00000000000000a3', ticket: TICKET });
    assert.deepEqual(engine2.inv, { [CROWNS_TICKET]: 1 }, 'only its own ticket');
  });
});

describe('the server says it in the same words', { skip: skipWithoutServer }, () => {
  it('refund and ticket, on the holder\'s own owed end', () => {
    for (const [file, kind] of [['races.go', 'race_end'], ['crowns.go', 'crown_end']]) {
      const go = readFileSync(serverPath(file), 'utf8');
      assert.match(go, /"refund"/, file);
      assert.match(go, new RegExp(`OweLocked\\([^\\n]*"${kind}"`), file);
    }
  });
});

describe('the called-off cards say so', () => {
  it('the haul\'s line, the race\'s card and the crowns\' prompt add the ticket', () => {
    const read = (f) => readFileSync(join(import.meta.dirname, '../public/js/features', f), 'utf8');
    assert.match(read('hog-haul-mp-feature.js'), /msg\.refund === true \? ` \$\{MP_RACE_TEXT\.ticketBack\}`/);
    assert.match(read('races-feature.js'), /\[data-race-ready-desc\]'\)\.textContent = calledOffLine\(\);/);
    assert.match(read('crowns-feature.js'), /msg\.refund === true \? ` \$\{MP_RACE_TEXT\.ticketBack\}`/);
    for (const s of Object.values(MP_RACE_TEXT).map((t) => (typeof t === 'function' ? t('Bo') : t))) assert.doesNotMatch(s, /[–—]/);
  });
});

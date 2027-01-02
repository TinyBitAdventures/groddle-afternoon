/**
 * I1381 (Austin 2026-12-31): Happy New Ur's party table at Unnu Slight. The rules, that the server's numbers and
 * words are the same, and the feature solo and online on a fake engine.
 * Run: node --test tests/new-ur-table-i1381.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import vm from 'node:vm';
import { page } from './social-fake-dom.js';
import {
  PARTY_TABLE_LINES as LINES, PARTY_TABLE_RULES as RULES, PARTY_TABLE_STREET, biteDish, bitesLeft, createPartyTable, eatenOn, kindsOn, layDish, partyClasses, setBites,
} from '../public/js/new-ur-table.js?v=2d6597a5';
import { seasonYearKey } from '../public/js/seasons.js?v=05dd1fae';

const GO = new URL('../../groddle-afternoon-server/new_ur_table.go', import.meta.url);

describe('the rules', () => {
  it('three bites a dish, eleven a day, a dish gone with its last bite', () => {
    const t = createPartyTable({}, 'new_ur:2026');
    assert.deepEqual(layDish(t, 'waffles', 'd1'), { ok: true, first: true });
    assert.deepEqual(layDish(t, 'waffles', 'd1'), { ok: true, first: false });
    for (let i = 0; i < 3; i += 1) assert.equal(biteDish(t, 'waffles', 'a').ok, true);
    assert.equal(t.rows.length, 1);
    assert.equal(bitesLeft(t.rows), 3);
    for (let i = 0; i < 3; i += 1) layDish(t, 'pi', 'd2');
    for (let i = 0; i < 8; i += 1) assert.equal(biteDish(t, i < 3 ? 'waffles' : 'pi', 'a').ok, true);
    assert.deepEqual(biteDish(t, 'pi', 'a'), { ok: false, msg: LINES.full });
    assert.equal(biteDish(t, 'pi', 'b').ok, true, 'the next day');
    assert.equal(eatenOn(t, 'b'), 1);
    assert.deepEqual(biteDish(t, 'waffles', 'b'), { ok: false, msg: LINES.gone });
  });

  it('a full table takes nothing, and drops nothing', () => {
    const t = createPartyTable({}, 'k');
    for (let i = 0; i < RULES.own; i += 1) assert.equal(layDish(t, 'pi', 'd').ok, true);
    assert.deepEqual(layDish(t, 'pi', 'd'), { ok: false, msg: LINES.ownFull });
    assert.equal(t.rows.length, RULES.own);
  });

  it('a save keeps its table through the year\'s turn and starts bare the next season', () => {
    const dec = seasonYearKey('new_ur', Date.UTC(2026, 11, 28, 20));
    const jan = seasonYearKey('new_ur', Date.UTC(2027, 0, 2, 20));
    const t = createPartyTable({}, dec);
    layDish(t, 'pi', 'd');
    biteDish(t, 'pi', 'a');
    const back = createPartyTable(JSON.parse(JSON.stringify(t)), jan);
    assert.deepEqual(back, t);
    assert.deepEqual(createPartyTable(t, seasonYearKey('new_ur', Date.UTC(2027, 11, 28, 20))).rows, []);
    assert.deepEqual(createPartyTable({ rows: [{ n: 1, c: 'pi', b: 9 }, { c: 4, b: 1 }, null] }).rows, [], 'a row that makes no sense');
  });

  it('the list groups a kind, with who brought it', () => {
    const rows = [{ n: 1, c: 'pi', b: 3, name: 'Ada' }, { n: 2, c: 'waffles', b: 2, name: 'Bo' }, { n: 3, c: 'pi', b: 1, name: 'Bo' }];
    assert.deepEqual(kindsOn(rows), [{ c: 'pi', bites: 4, names: ['Bo', 'Ada'] }, { c: 'waffles', bites: 2, names: ['Bo'] }]);
    setBites(rows, 3, 0);
    assert.equal(rows.length, 2);
  });

  it('the server has the same numbers, street and season', { skip: !existsSync(GO) }, () => {
    const go = readFileSync(GO, 'utf8');
    assert.match(go, new RegExp(`newUrTableKeep\\s*=\\s*${RULES.keep}\\b`));
    assert.match(go, new RegExp(`newUrTableOwn\\s*=\\s*${RULES.own}\\b`));
    assert.ok(go.includes(`"${PARTY_TABLE_STREET.slice(1)}"`));
    const feast = readFileSync(new URL('feast_day.go', GO), 'utf8');
    assert.match(feast, new RegExp(`feastDayCap\\s*=\\s*${RULES.cap}\\b`));
    assert.match(feast, new RegExp(`feastDayBites\\s*=\\s*${RULES.bites}\\b`));
    assert.match(go, /map\[string\]bool\{"bubbly": true\}/);
    assert.ok(partyClasses({}).has('bubbly'));
  });

  it('plain words: no long dashes', () => {
    for (const v of Object.values(LINES)) if (typeof v === 'string') assert.doesNotMatch(v, /[–—]/);
  });
});

/* The feature: the vendored Pixi (in a vm), a fake page and a fake engine, solo and online. */
const t = page();
t.doc.removeEventListener = () => {};
const make = t.doc.createElement;
t.doc.createElement = (tag) => Object.assign(make(tag), tag === 'canvas' ? { getContext: () => ({}) } : {});
globalThis.document = t.doc;
globalThis.Image = class { constructor() { this.naturalWidth = 40; this.naturalHeight = 40; } };
const g = { console, setTimeout, clearTimeout, navigator: { userAgent: 'node' }, performance };
g.window = g;
g.self = g;
g.globalThis = g;
vm.createContext(g);
vm.runInContext(readFileSync(new URL('../public/vendor/pixi/pixi-8.23.0.min.js', import.meta.url), 'utf8'), g);
const PIXI = g.PIXI;
globalThis.PIXI = PIXI;
const { installPixiFixes } = await import('../public/js/pixi-fixes.js?v=61fd7b8a');
installPixiFixes(PIXI);
const { newUrTableFeature: feature } = await import('../public/js/features/new-ur-table-feature.js?v=6d63d12a');

function rig({ mode = 'solo', date = '2026-12-31', street = PARTY_TABLE_STREET } = {}) {
  const heard = {};
  const client = { state: 'online', sent: [], on: (t, fn) => { heard[t] = fn; return () => { delete heard[t]; }; }, send(t, m) { this.sent.push([t, m.c]); return true; } };
  const e = {
    PIXI, mode, date, streetTsid: street, street: { bounds: { l: -1500, t: -1600, r: 1500, b: 0 } }, platforms: [], groundY: 1440,
    inv: {}, entityLayer: new PIXI.Container(), targets: [], toasts: [], eaten: [], receipts: true, data: {}, client,
    param(k) { return k === 'seasondate' ? this.date : ''; },
    query(k) { return k === 'realtimeClient' ? client : k === 'ledgerReceipt' ? this.receipts : null; },
    register(t) { this.targets.push(t); return t; },
    unregister(t) { this.targets.splice(this.targets.indexOf(t), 1); },
    setData(k, v) { this.data[k] = v; }, toast(m) { this.toasts.push(m); }, pushActivity() {}, playSound() {}, save() {}, refreshPack() {}, updateHud() {},
    stockVerb: (c) => (c === 'creamy_catsup' ? null : { label: c === 'bubbly' ? 'Drink' : 'Eat' }), eatGate: () => ({ ok: true }), eatFromStock(c) { this.eaten.push(c); return true; },
    hear: (t, m) => heard[`msg:${t}`]?.(m),
  };
  e.enter = () => {
    feature.init(e);
    feature.onStreetEnter(e.street, e);
  };
  return e;
}
describe('solo', () => {
  it('out with the season at Unnu Slight only, and away after it', () => {
    feature.restore({}, null);
    const e = rig();
    e.enter();
    assert.equal(e.targets.length, 1);
    assert.equal(e.targets[0].classId, 'new_ur_party_table');
    for (const over of [{ date: '2026-12-25' }, { date: '2027-01-04' }, { street: 'GLI2V0UN7RD1T2J' }]) {
      feature.onStreetClear(e);
      const o = rig(over);
      o.enter();
      assert.equal(o.targets.length, 0, JSON.stringify(over));
      feature.onStreetClear(o);
    }
    const next = rig({ date: '2027-12-29' });
    next.enter();
    assert.equal(next.targets.length, 1, 'and again next year');
    feature.onStreetClear(next);
  });

  it('a dish leaves the pack once, is eaten from the table, and is never in the pack again', () => {
    feature.restore({}, null);
    const e = rig();
    e.inv = { pumpkin_pie: 1, onion: 4, creamy_catsup: 1 };
    e.enter();
    const [t] = e.targets;
    assert.deepEqual(feature.pickerChoices(t, 'lay', e).map((c) => c.classTsid), ['pumpkin_pie'], 'no raw crops, and nothing with no way to eat it');
    assert.equal(feature.runVerb(t, 'lay:pumpkin_pie', e), true);
    assert.equal(e.inv.pumpkin_pie || 0, 0);
    feature.runVerb(t, 'lay:pumpkin_pie', e);
    assert.equal(feature.save().table.rows.length, 1, 'nothing left to lay');
    assert.deepEqual(feature.verbsFor(t, e).map((v) => [v.id, v.enabled]), [['help', true], ['lay', false]]);
    feature.onStreetClear(e);
  });
});

describe('online', () => {
  const on = (rows = [], ate = 0) => ({ street: PARTY_TABLE_STREET, on: true, rows, total: rows.length, ate, cap: 11 });
  it('no table until the server says so, and a server from before it is asked only a few times', () => {
    const e = rig({ mode: 'multiplayer' });
    e.enter();
    for (let s = 1; s <= 120; s += 1) feature.onTick(1000, Date.now() + s * 1000, e);
    assert.equal(e.targets.length, 0);
    assert.equal(e.client.sent.filter(([t]) => t === 'urtable_sync').length, 3);
    e.hear('urtable_state', on());
    assert.equal(e.targets.length, 1);
    e.hear('urtable_state', { ...on(), on: false });
    assert.equal(e.targets.length, 0, 'packed away while you stand there');
    feature.onStreetClear(e);
  });

  it('the dish leaves the pack on the server\'s word, once for one receipt', () => {
    const e = rig({ mode: 'multiplayer' });
    e.inv = { pumpkin_pie: 3 };
    e.enter();
    e.hear('urtable_state', on());
    const [t] = e.targets;
    feature.runVerb(t, 'lay:pumpkin_pie', e);
    feature.runVerb(t, 'lay:pumpkin_pie', e);
    assert.equal(e.client.sent.filter(([x]) => x === 'urtable_lay').length, 1, 'one at a time');
    assert.equal(e.inv.pumpkin_pie, 3, 'not before the answer');
    const row = { n: 1, c: 'pumpkin_pie', by: 7, name: 'Ada', b: 3 };
    e.hear('urtable_laid', { row, total: 1, mine: true, first: true, use: { op: 'x' } });
    assert.equal(e.inv.pumpkin_pie, 2);
    e.receipts = false; // the pack already counted this op
    e.hear('urtable_laid', { row, total: 1, mine: true, use: { op: 'x' } });
    assert.equal(e.inv.pumpkin_pie, 2);
    assert.equal(e.data.partyTableRows, 'pumpkin_pie:3', 'and is on the table once');
    e.hear('urtable_no', { act: 'lay', c: 'pumpkin_pie', code: 'full_table', message: LINES.fullTable });
    assert.equal(e.toasts.at(-1), LINES.fullTable);
    assert.equal(e.inv.pumpkin_pie, 2);
    feature.onStreetClear(e);
  });

  it('a bite is eaten on the server\'s word only', () => {
    const e = rig({ mode: 'multiplayer' });
    e.enter();
    e.hear('urtable_state', on([{ n: 4, c: 'potcorn', by: 2, name: 'Bo', b: 2 }], 3));
    assert.deepEqual(e.eaten, []);
    e.hear('urtable_ate', { n: 4, b: 1, c: 'potcorn', ate: 4 });
    assert.deepEqual(e.eaten, ['potcorn']);
    assert.equal(e.data.partyTableAte, '4');
    e.hear('urtable_bite', { n: 4, b: 0 });
    assert.equal(e.data.partyTableRows, 'none');
    assert.deepEqual(feature.save(), {}, 'the server\'s table is not in the save');
    feature.onStreetClear(e);
  });
});

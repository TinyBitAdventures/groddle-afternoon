/**
 * #1539 (flask: "I often want to turn out all of the lights in a room except one. would it be difficult to group
 * lights for control?"; Austin 2026-12-18 "Build 1 and 2"): Only this one in a light's Brightness picker
 * (js/home-lights.js onlyThisLight) and the Light Switch, wired to lamps in Decorate (js/home-light-switch.js).
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { LIGHT_TEXT, lightPickerRows, onlyThisLight, onlyThisWouldChange, pieceLightLevel } from '../public/js/home-lights.js?v=3a93a8d7';
import { FURNITURE_FIELDS } from '../public/js/home-arrange.js?v=670e127e';
import {
  LIGHT_SWITCH_ART, LIGHT_SWITCH_CLASS, LIGHT_SWITCH_ON_PATH, LIGHT_SWITCH_PLATES, LIGHT_SWITCH_TEXT, setSwitchPlate, switchPlateOf, MAX_WIRES,
  canWire, cleanWires, flipSwitch, isLightSwitch, switchIsOn, switchesReady, toggleWire, wiredLights,
} from '../public/js/home-light-switch.js?v=6d2f9747';
import { furnitureDef, listPlaceable, normalizeHomeDecorState, placeFurniture } from '../public/js/home-decor.js?v=61fa3d1f';
import { tradeRefusal } from '../public/js/tradeable.js?v=8d4b8b64';
import { canSellClass } from '../public/js/home-street-mp.js?v=d063f6b9';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const room = () => [
  { id: 1, classTsid: 'furniture_floorlamp', slot: 'floor', x: 300, y: 620 },
  { id: 2, classTsid: 'furniture_floorlamp', slot: 'floor', x: 500, y: 620, light: 0.5 },
  { id: 3, classTsid: 'furniture_ceilinglamp', slot: 'ceiling', x: 400, y: 207 },
  { id: 4, classTsid: 'furniture_fireplace', slot: 'floor', x: 700, y: 620 },
  { id: 5, classTsid: 'furniture_chair', slot: 'floor', x: 800, y: 620 },
  { id: 6, classTsid: LIGHT_SWITCH_CLASS, slot: 'wall', x: 150, y: 420 },
];
const byId = (rows, id) => rows.find((r) => r.id === id);

describe('#1539 Only this one', () => {
  it('turns every other light in the room off and keeps this one on at its own level', () => {
    const rows = room();
    assert.equal(onlyThisWouldChange(rows, byId(rows, 2)), true);
    assert.equal(onlyThisLight(rows, byId(rows, 2)), 2);
    assert.equal(pieceLightLevel(byId(rows, 1)), 0);
    assert.equal(pieceLightLevel(byId(rows, 3)), 0);
    assert.equal(pieceLightLevel(byId(rows, 2)), 0.5, 'its own level kept');
    assert.equal(byId(rows, 4).light, undefined, 'a fireplace is left alone, as by the room switch');
    assert.equal(onlyThisWouldChange(rows, byId(rows, 2)), false);
  });

  it('an Off light comes on at Full', () => {
    const rows = room();
    byId(rows, 1).light = 0;
    onlyThisLight(rows, byId(rows, 1));
    assert.equal(pieceLightLevel(byId(rows, 1)), 1);
    assert.equal(pieceLightLevel(byId(rows, 2)), 0);
  });

  it('the picker offers it first of the room rows, only when it would change something', () => {
    const rows = room();
    const ids = lightPickerRows(byId(rows, 1), rows).map((r) => r.id);
    assert.ok(ids.indexOf('room:only') > ids.indexOf('light:off'));
    assert.ok(ids.indexOf('room:only') < ids.indexOf('room:off'));
    onlyThisLight(rows, byId(rows, 1));
    assert.ok(!lightPickerRows(byId(rows, 1), rows).some((r) => r.id === 'room:only'));
    assert.equal(LIGHT_TEXT.onlyThis, 'Only this one');
  });
});

describe('#1539 the Light Switch rules', () => {
  it('wires lamps only: not a fireplace, a chair or another switch; toggles and caps', () => {
    const rows = room();
    const sw = byId(rows, 6);
    assert.equal(isLightSwitch(sw), true);
    assert.equal(canWire(byId(rows, 4)), false);
    assert.equal(canWire(byId(rows, 5)), false);
    assert.equal(canWire(sw), false);
    assert.deepEqual(toggleWire(sw, byId(rows, 1), rows), { ok: true, wired: true, count: 1 });
    assert.deepEqual(toggleWire(sw, byId(rows, 3), rows), { ok: true, wired: true, count: 2 });
    assert.equal(toggleWire(sw, byId(rows, 5), rows).msg, LIGHT_SWITCH_TEXT.notALamp);
    assert.deepEqual(sw.wires, [1, 3]);
    assert.deepEqual(toggleWire(sw, byId(rows, 1), rows), { ok: true, wired: false, count: 1 });
    assert.deepEqual(sw.wires, [3]);
    toggleWire(sw, byId(rows, 3), rows);
    assert.equal('wires' in sw, false, 'no wires, no field');
    assert.equal(cleanWires(Array.from({ length: 40 }, (_, i) => i + 1)).length, MAX_WIRES);
    assert.deepEqual(cleanWires([2, '2', -1, 0, 1.5, 'x', 3]), [2, 3]);
  });

  it('flips: any wired light on turns all off; all off turns all on at Full; the rest of the room untouched', () => {
    const rows = room();
    const sw = byId(rows, 6);
    assert.equal(flipSwitch(sw, rows).reason, 'unwired');
    sw.wires = [1, 2];
    assert.equal(switchIsOn(sw, rows), true);
    assert.deepEqual(flipSwitch(sw, rows), { ok: true, on: false, changed: 2 });
    assert.equal(switchIsOn(sw, rows), false);
    assert.equal(pieceLightLevel(byId(rows, 3)), 1, 'an unwired lamp stays on');
    assert.deepEqual(flipSwitch(sw, rows), { ok: true, on: true, changed: 2 });
    assert.equal(pieceLightLevel(byId(rows, 2)), 1);
  });

  it('a wire to a piece no longer in the room is dropped', () => {
    const rows = room();
    const sw = byId(rows, 6);
    sw.wires = [1, 99];
    assert.deepEqual(wiredLights(sw, rows).map((r) => r.id), [1]);
    toggleWire(sw, byId(rows, 2), rows);
    assert.deepEqual(sw.wires, [1, 2]);
  });
});

describe('#1539 the Light Switch in the home', () => {
  it('comes with every home: the tray always has one, placing needs no storage, and its wires are saved', () => {
    const decor = normalizeHomeDecorState({});
    assert.equal(switchesReady(0), 1);
    const tray = listPlaceable(decor, {}).find((r) => r.classTsid === LIGHT_SWITCH_CLASS);
    assert.equal(tray?.stored, 1);
    assert.equal(tray.slot, 'wall');
    const res = placeFurniture(decor, {}, LIGHT_SWITCH_CLASS, { x: 150, y: 420 });
    assert.equal(res.ok, true, res.msg);
    assert.equal(listPlaceable(decor, {}).find((r) => r.classTsid === LIGHT_SWITCH_CLASS)?.stored, 1, 'another is ready');
    res.item.wires = [7, '8', 'bad', 7];
    const again = normalizeHomeDecorState(JSON.parse(JSON.stringify(decor)));
    assert.deepEqual(again.placed.find((r) => r.classTsid === LIGHT_SWITCH_CLASS).wires, [7, 8]);
    const lamp = again.placed.find((r) => r.classTsid !== LIGHT_SWITCH_CLASS);
    if (lamp) assert.equal('wires' in lamp, false, 'only a switch keeps wires');
  });

  it('wears one of three plates, saved with the home, the front one by default (#1755)', () => {
    const decor = normalizeHomeDecorState({});
    const { item } = placeFurniture(decor, {}, LIGHT_SWITCH_CLASS, { x: 150, y: 420 });
    assert.equal(switchPlateOf(item).id, 'front');
    const seen = LIGHT_SWITCH_PLATES.map(() => setSwitchPlate(item).plate);
    assert.deepEqual(seen, ['apartment', 'fen', 'front'], 'each press the next, round again');
    assert.equal('plate' in item, false, 'the front plate leaves no field');
    assert.equal(setSwitchPlate(item, 'gold').ok, false);
    assert.equal(setSwitchPlate({ classTsid: 'furniture_chair' }, 'fen').ok, false);
    setSwitchPlate(item, 'fen');
    const back = () => normalizeHomeDecorState(JSON.parse(JSON.stringify(decor))).placed.find((r) => r.classTsid === LIGHT_SWITCH_CLASS);
    assert.equal(back().plate, 'fen');
    item.plate = '<b>x</b>';
    assert.equal('plate' in back(), false, 'an unknown plate is dropped');
    for (const p of LIGHT_SWITCH_PLATES) for (const f of [p.off, p.on].filter(Boolean)) assert.ok(existsSync(join(root, 'public', f)), f);
    assert.ok(FURNITURE_FIELDS.includes('plate'), 'Undo puts the look back');
  });

  it('never trades, sells, mails or goes for sale in the house', () => {
    assert.equal(tradeRefusal(LIGHT_SWITCH_CLASS), 'no_trade');
    assert.equal(canSellClass(LIGHT_SWITCH_CLASS), false);
    assert.equal(furnitureDef(LIGHT_SWITCH_CLASS).noTrade, true);
  });

  it("draws the apartment's switch seen straight on (#1662, made after Tiny Speck's), off and on the same size; its icon from it", () => {
    assert.match(LIGHT_SWITCH_ART.path, /^assets\/homes\/light-switch\/switch_front_off@3x\.webp$/);
    assert.match(LIGHT_SWITCH_ON_PATH, /^assets\/homes\/light-switch\/switch_front_on@3x\.webp$/);
    for (const path of [LIGHT_SWITCH_ART.path, LIGHT_SWITCH_ON_PATH]) assert.ok(existsSync(join(root, 'public', path)), path);
    const built = JSON.parse(readFileSync(join(root, 'tools/light-switch-art/built.json'), 'utf8'));
    assert.match(built.sources[0], /switch_front_on@3x\.webp \(the front plate made for Groddle after Tiny Speck apartment_room\.swf, CC0/);
    for (const rel of Object.keys(built.files)) assert.ok(existsSync(join(root, 'public', rel)), rel);
  });

  it('player words have no em-dashes', () => {
    const words = [...Object.values(LIGHT_SWITCH_TEXT).map((v) => (typeof v === 'function' ? v(2) : v)), LIGHT_TEXT.onlyThis, LIGHT_TEXT.onlyThisTip];
    for (const w of words) assert.ok(!w.includes('—'), w);
  });
});

// In the real game: the demo room's lamps, a switch by the door (QA &homelampdemo=1&switchdemo=1).
let chromium = null;
try { chromium = (await import('playwright')).chromium; } catch { /* no Playwright */ }

describe('in Chrome: Only this one and the Light Switch (#1539)', { skip: !chromium && 'no playwright' }, () => {
  const LOCK_WAIT_MS = 30 * 60_000;
  let server = null;
  let chrome = null;
  before(async () => {
    const { openBrowser } = await import('../tools/qa/browser.mjs');
    const { startServer } = await import('../tools/qa/serve.mjs');
    chrome = await openBrowser({ label: 'home-light-switch-1539 test', waitMs: LOCK_WAIT_MS });
    server = await startServer({ root: join(root, 'public') });
  }, { timeout: LOCK_WAIT_MS + 60_000 });
  after(async () => {
    await chrome?.close();
    await server?.stop();
  });

  it('wires a lamp by clicking in Decorate, flips the switch, and Only this one from the picker', { timeout: 120_000 }, async () => {
    const ctx = await chrome.browser.newContext({ viewport: { width: 1400, height: 820 } });
    const tab = await ctx.newPage();
    const errors = [];
    tab.on('pageerror', (e) => errors.push(e.message));
    await tab.goto(`http://127.0.0.1:${server.address().port}/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&seasonnotice=off&hstip=0&homedemo=decorate&homelampdemo=1&switchdemo=1`);
    await tab.waitForFunction(() => (window.groddleHomePieces?.list() || []).some((r) => r.classTsid === 'furniture_light_switch'), null, { timeout: 60_000 });
    await tab.waitForTimeout(1200);
    const hp = (fn, ...a) => tab.evaluate(([f, args]) => window.groddleHomePieces[f](...args), [fn, a]);
    const list = await hp('list');
    const sw = list.find((r) => r.classTsid === LIGHT_SWITCH_CLASS);
    const floorLamps = list.filter((r) => r.classTsid === 'furniture_floorlamp').map((r) => r.id);
    assert.deepEqual((await hp('wires', sw.id)).sort(), floorLamps.sort(), 'the demo wires the floor lamps');
    assert.equal(await tab.evaluate(() => document.querySelector('canvas').dataset.homeSwitchWires), String(floorLamps.length));

    // Pick the switch, Wire lights, click the wall lamp: it is wired; Escape finishes.
    const p = await hp('point', sw.id);
    await tab.mouse.click(p.x, p.y);
    await tab.click('[data-home-action="wire"]');
    assert.equal(await hp('wiring'), sw.id);
    const wall = list.find((r) => r.classTsid === 'furniture_walllamp');
    const wp = await hp('point', wall.id);
    await tab.mouse.click(wp.x, wp.y);
    assert.ok((await hp('wires', sw.id)).includes(wall.id));
    assert.equal(await hp('wiring'), sw.id, 'still wiring');
    await tab.keyboard.press('Escape');
    assert.equal(await hp('wiring'), null);
    assert.equal((await hp('selected'))?.id, sw.id, 'the switch stays picked');

    // Turn off from its card: every wired light off, the rest stay on.
    await tab.click('[data-home-action="switch-flip"]');
    const after1 = await hp('list');
    for (const id of [...floorLamps, wall.id]) assert.equal(after1.find((r) => r.id === id).light, 0);
    assert.ok(after1.filter((r) => r.classTsid === 'furniture_ceilinglamp').every((r) => r.light === 1));
    assert.equal(await hp('switchOn', sw.id), false);

    // Only this one, from a ceiling lamp's Brightness picker.
    const ceiling = after1.find((r) => r.classTsid === 'furniture_ceilinglamp');
    await hp('lightPicker', ceiling.id);
    await tab.click('#home-piece-menu [data-ctx-row="room:only"]');
    const after2 = await hp('list');
    const lit = after2.filter((r) => r.light > 0 && !['furniture_fireplace', LIGHT_SWITCH_CLASS].includes(r.classTsid));
    assert.deepEqual(lit.filter((r) => /lamp/.test(r.classTsid)).map((r) => r.id), [ceiling.id]);

    // The switch turns its lights back on.
    await hp('flip', sw.id);
    assert.equal(await hp('switchOn', sw.id), true);
    // #1755: the look, picked in Decorate.
    await tab.keyboard.press('Escape');
    if ((await hp('selected'))?.id !== sw.id) await tab.mouse.click(p.x, p.y);
    for (const plate of ['apartment', 'fen']) {
      await tab.locator('[data-home-action="plate"]').click();
      await tab.waitForFunction((p) => document.querySelector('[data-switch-plate]')?.dataset.switchPlate === p, plate, { timeout: 10_000 });
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  });
});

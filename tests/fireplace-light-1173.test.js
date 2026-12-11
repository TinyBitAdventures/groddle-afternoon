/**
 * Report #1173 (ours, Austin 2026-12-10, js/home-fireplace.js): light and put out a Fireplace, as a light
 * is turned on and off, so the fire no longer has to be set in the hearth by hand.
 *
 * - The verb: Light the fire while it is out, Put out the fire while it burns, on every Fireplace style.
 * - The state: the placed row's `lit`; no `lit` (every Fireplace placed before) is FIREPLACE_LIT_DEFAULT
 *   (out); lit or out is written either way, so a change of the default keeps an owner's choice.
 * - Save round trip: kept by the house's load (normalizeHomeDecorState) and a sold home bought back.
 * - A visitor can't toggle it: only the owner in their own home (or Decorate), on every way in.
 * - The glow only while lit: the night's light (markHomeLight's level) is 0 for a Fireplace that is out;
 *   the room's light switch puts fires out and lights them.
 * - Every style has a fire to draw: Tiny Speck's own lit fire (plain, 413) or the Tabletop Fire in its firebox.
 *
 * Run: systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=1G -- node --test tests/fireplace-light-1173.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

import {
  FIREPLACE_LIT_DEFAULT, FIREPLACE_TEXT, FIRE_SPOTS, fireSpot, fireVerb, fireplaceGlowLevel, fireplaceLit,
  mayTendFire, setFireplaceLit,
} from '../public/js/home-fireplace.js?v=d9ea6272';
import { FIREPLACE_FIRE } from '../public/js/fireplace-fire-data.js?v=5a1c203d';
import { pieceGivesLight, roomLightState, setRoomLights } from '../public/js/home-lights.js?v=c895ab33';
import { normalizeHomeDecorState } from '../public/js/home-decor.js?v=2dfc095f';
import { buybackRoom } from '../public/js/home-buyback.js?v=4e9854e9';
import { FURNITURE_UPGRADES } from '../public/js/furniture-upgrades-data.js?v=2441a970';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const STYLES = ['', ...Object.keys(FURNITURE_UPGRADES.furniture_fireplace.upgrades)];
const fp = (id, extra = {}) => ({ id, classTsid: 'furniture_fireplace', upgradeId: '', x: 300 + id * 200, y: 594, ...extra });

describe('#1173 the verb and the state', () => {
  it('a Fireplace starts lit (the one constant, Austin 2026-12-10), every one placed before too', () => {
    assert.equal(FIREPLACE_LIT_DEFAULT, true);
    assert.equal(fireplaceLit(fp(1)), true);
    assert.equal(fireplaceLit(fp(1), false), false, 'the default is the one line to change');
    assert.equal(fireplaceLit(fp(1, { lit: false })), false, 'one its owner put out stays out');
    assert.equal(fireplaceLit({ id: 2, classTsid: 'furniture_floorlamp', lit: true }), false, 'only a Fireplace has a fire');
  });

  it('Light the fire while out, Put out the fire while lit, on every style', () => {
    assert.deepEqual(STYLES.length, 12);
    for (const upgradeId of STYLES) {
      const row = fp(1, { upgradeId, lit: false });
      assert.equal(fireVerb(row).label, FIREPLACE_TEXT.light, upgradeId);
      assert.equal(fireVerb(row).on, true);
      assert.equal(setFireplaceLit(row, true), true);
      assert.equal(fireVerb(row).label, FIREPLACE_TEXT.putOut, upgradeId);
      assert.equal(fireVerb(row).on, false);
      assert.equal(setFireplaceLit(row, true), false, 'no change');
    }
    assert.equal(FIREPLACE_TEXT.light, 'Light the fire');
    assert.equal(FIREPLACE_TEXT.putOut, 'Put out the fire');
    assert.equal(fireVerb({ classTsid: 'furniture_chair' }), null);
  });

  it('out is written too, so a change of the default never relights a fire its owner put out', () => {
    const row = fp(1);
    setFireplaceLit(row, true);
    setFireplaceLit(row, false);
    assert.equal(row.lit, false);
    assert.equal(fireplaceLit(row, true), false);
  });
});

describe('#1173 the save round trip', () => {
  it('lit and out survive the save (JSON) and the load; an old row loads as the default', () => {
    const seed = { placed: [fp(1, { lit: true }), fp(2, { lit: false, upgradeId: '713' }), fp(3), { id: 4, classTsid: 'furniture_chair', x: 900, lit: true }] };
    const loaded = normalizeHomeDecorState(JSON.parse(JSON.stringify(seed)));
    const by = Object.fromEntries(loaded.placed.map((r) => [r.id, r]));
    assert.equal(by[1].lit, true);
    assert.equal(by[2].lit, false);
    assert.equal('lit' in by[3], false);
    assert.equal(fireplaceLit(by[3]), FIREPLACE_LIT_DEFAULT);
    assert.equal('lit' in by[4], false, 'a chair keeps no fire');
    const again = normalizeHomeDecorState(JSON.parse(JSON.stringify(loaded)));
    assert.deepEqual(again.placed.map((r) => [r.id, r.lit ?? null]), loaded.placed.map((r) => [r.id, r.lit ?? null]));
  });

  it('a sold home bought back keeps its fires as they were', () => {
    const snap = buybackRoom({ placed: [fp(1, { lit: true }), fp(2, { lit: false })] });
    assert.equal(snap.pieces[0].lit, true);
    assert.equal(snap.pieces[1].lit, false);
  });
});

describe('#1173 a visitor can\'t toggle it', () => {
  it('only the owner, in their own home', () => {
    assert.equal(mayTendFire({ inHome: true, owned: true }), true);
    assert.equal(mayTendFire({ inHome: true, owned: false }), false, 'someone else\'s home');
    assert.equal(mayTendFire({ inHome: false, owned: true }), false, 'a visit (visitorHomeScene\'s shim)');
    assert.equal(mayTendFire({ inHome: true, owned: true, visiting: true }), false);
    assert.equal(mayTendFire(null), false);
  });

  it('every way in (the piece menu, Decorate\'s card, the click target) goes through the owner check', () => {
    const homes = read('public/js/features/homes-feature.js');
    const fn = (start) => {
      const at = homes.indexOf(start);
      assert.ok(at >= 0, start);
      return homes.slice(at, homes.indexOf('\n}\n', at));
    };
    assert.match(fn('\nfunction toggleFireFor('), /mayTendLightsHere\(engine\)/);
    // The fire's row is in pieceLightRows, which returns nothing to a visitor.
    assert.match(fn('\nfunction pieceLightRows('), /if \(!item \|\| !mayTendLightsHere\(engine\)\) return \[\];[\s\S]*fireVerb\(item\)/);
    const feature = read('public/js/features/fireplace-feature.js');
    assert.match(feature, /function ownRoom\(engine\) \{\s*if \(!mayTendFire\(engine\?\.homeContext\?\.\(\)\)\) return null;/);
    assert.match(feature, /runVerb\(target, verbId, engine\) \{[\s\S]{0,200}if \(!ownRow\(engine, uid\)\) return false;/);
  });
});

describe('#1173 the glow only while lit', () => {
  it('the night\'s light level is 0 for a Fireplace that is out, its dimmer\'s when lit; other lights as ever', () => {
    assert.equal(fireplaceGlowLevel(fp(1, { lit: false }), 1), 0);
    assert.equal(fireplaceGlowLevel(fp(1), 1), 1, 'one placed before is lit');
    assert.equal(fireplaceGlowLevel(fp(1, { lit: true }), 0.5), 0.5);
    assert.equal(fireplaceGlowLevel({ classTsid: 'furniture_floorlamp' }, 0.75), 0.75);
    assert.equal(pieceGivesLight(fp(1, { lit: false })), false);
    assert.equal(pieceGivesLight(fp(1, { lit: true })), true);
    assert.equal(pieceGivesLight(fp(1, { lit: true, light: 0 })), false, 'lit, dimmer Off');
    // furnitureView hands markHomeLight that level.
    assert.match(read('public/js/features/homes-feature.js'), /markHomeLight\(PIXI, box, spr, item\.classTsid, upgradeId, \{ level: fireplaceGlowLevel\(item, lightLevel\), under(, outdoor: isYardPiece\(item\))? \}\)/);
  });

  it('the room\'s switch leaves fires alone (Austin 2026-12-10: a fire is lit at its own fireplace)', () => {
    const rows = [fp(1, { lit: true }), fp(2, { lit: false }), { id: 3, classTsid: 'furniture_floorlamp', x: 100, y: 594 }];
    assert.deepEqual(roomLightState(rows), { off: true, on: false }, 'only the lamp counts');
    assert.equal(setRoomLights(rows, false), 1);
    assert.deepEqual(rows.map((r) => [r.lit ?? null, r.light ?? null]), [[true, null], [false, null], [null, 0]]);
    assert.equal(setRoomLights(rows, true), 1);
    assert.deepEqual(rows.map((r) => [r.lit ?? null, r.light ?? null]), [[true, null], [false, null], [null, null]]);
  });
});

describe('#1173 every style has a fire to draw', () => {
  it('Tiny Speck\'s own lit fire for the plain and Solid Stone Fireplaces, the Tabletop Fire in the other ten', () => {
    assert.deepEqual(Object.keys(FIREPLACE_FIRE).sort(), ['', '413']);
    for (const [k, row] of Object.entries(FIREPLACE_FIRE)) {
      for (const p of [row.path, ...row.sheets.filter(Boolean)]) assert.ok(existsSync(join(ROOT, 'public', p)), `${k}: ${p}`);
      assert.equal(row.seq.length > 10, true);
    }
    for (const id of STYLES) {
      if (FIREPLACE_FIRE[id]) continue;
      const s = fireSpot(id);
      assert.ok(s, `style ${id || 'plain'} has a place for the fire`);
      const art = FURNITURE_UPGRADES.furniture_fireplace.upgrades[id].art;
      assert.ok(s.x > 0 && s.x < art.w && s.y > 0 && s.y <= art.h, `${id}: inside the art`);
      if (s.front) assert.ok(s.front[0] >= 0 && s.front[1] >= 0 && s.front[0] + s.front[2] <= art.w + 1, `${id}: front inside the art`);
    }
    assert.equal(Object.keys(FIRE_SPOTS).length + Object.keys(FIREPLACE_FIRE).length, 12);
  });

  it('the lit fires\' data is up to date with tools/fireplace-fire/fire.json (build.mjs --check)', () => {
    execFileSync(process.execPath, [join(ROOT, 'tools/fireplace-fire/build.mjs'), '--check'], { cwd: ROOT, stdio: 'pipe' });
  });
});

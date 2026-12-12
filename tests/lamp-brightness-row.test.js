/**
 * The lamp menu's dimmer row is called Brightness (Austin 2026-12-11). It was "Light" (#1152), which is our
 * own verb, not Glitch's, and sat next to a Fireplace's "Light the fire". Every piece that shows it (lamps,
 * Fireplaces, the Camp Fire Pit, a shelf with its under-shelf light) builds it from LIGHT_TEXT.verb in
 * homes-feature pieceLightRows, so one word changes them all. Its id (home_light) and its place in the menu
 * (after the fire's row, before the under-shelf switch) stay; the picker is titled Brightness too, and the
 * Encyclopedia's furnish guide says so.
 *
 * Run: node --test tests/lamp-brightness-row.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { LIGHT_TEXT } from '../public/js/home-lights.js?v=c1d62b31';

const ROOT = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

describe('the dimmer row is Brightness', () => {
  it('the row and its picker say Brightness', () => {
    assert.equal(LIGHT_TEXT.verb, 'Brightness');
    assert.equal(LIGHT_TEXT.pickerTitle, 'Brightness');
    assert.equal(LIGHT_TEXT.verbTip, 'Dim it or turn it off');
  });

  it('keeps its id and its place: the fire first, then Brightness, then the under-shelf switch', () => {
    const src = read('public/js/features/homes-feature.js');
    assert.match(src, /const LIGHT_VERB = 'home_light';/);
    const body = src.slice(src.indexOf('function pieceLightRows('), src.indexOf('function openLightPicker('));
    const fire = body.indexOf('rows.push({ id: FIRE_VERB');
    const light = body.indexOf('rows.push({ id: LIGHT_VERB, label: LIGHT_TEXT.verb');
    const under = body.indexOf('UNDER_LIGHT_VERB, label: LIGHT_TEXT.removeUnder');
    assert.ok(fire > 0 && light > fire && under > light, 'fire, Brightness, under-shelf');
    assert.match(src, /title: `\$\{LIGHT_TEXT\.pickerTitle\}: \$\{pieceLabel\(item/);
    // Every menu that offers the row takes it from pieceLightRows (no second "Light" label anywhere).
    assert.doesNotMatch(src, /label: 'Light'[,\s]/);
  });

  it('the furnish guide names Brightness', () => {
    const page = read('public/encyclopedia/how/furnish-and-decorate/index.html');
    assert.match(page, /choose Brightness, then pick Full, Bright, Soft, Low or Off\./);
    assert.doesNotMatch(page, /choose Light, then pick/);
  });
});

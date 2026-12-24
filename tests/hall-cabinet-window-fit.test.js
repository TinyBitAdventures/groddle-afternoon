/**
 * The Group Cabinet window (players in a group's Hall Room, 2026-12-09). Its 4 x 4 shelves filled only the left
 * half of a 720-830 px window (the long words under the title set its width), the title "Group Cabinet" wrapped
 * to two lines, the window sat over the minimap, and Decorate opened over it at the same spot.
 *
 * - The window is as wide as its picture and shelves (.hst-fit: the words wrap under a one-line title, never
 *   widening it) and steps left of the minimap, or under it, where the screen allows (clearOfCard).
 * - Decorate closes the cabinet's window, and the cabinet closes Decorate: the two never stack.
 * Run: node --test tests/hall-cabinet-window-fit.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clearOfCard } from '../public/js/ui/storage-windows.js?v=c77791d2';

const read = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), 'utf8');
const rect = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });

describe('the group cabinet fits its shelves', () => {
  it('the fit rules: one-line title, the words under it never widen the window', () => {
    const css = read('ui/storage-windows.js');
    assert.match(css, /\.hst-fit header \{ flex-wrap: wrap;/);
    assert.match(css, /\.hst-fit header h2 \{ white-space: nowrap; \}/);
    assert.match(css, /\.hst-fit header small \{ order: 2; flex-basis: 100%; contain: inline-size; \}/);
    assert.match(css, /if \(opts\.fitBody\) h\.root\.classList\.add\('hst-fit'\);/);
    assert.match(css, /if \(opts\.clearOf\) keepClearOf\(h, opts\.clearOf\);/);
  });

  it('the hall opens its cabinet fitted and clear of the minimap; a home cabinet is as it was', () => {
    const hall = read('features/group-hall-social-feature.js');
    const open = hall.slice(hall.indexOf('function openCabinet(engine)'), hall.indexOf('function cabinetMove('));
    assert.match(open, /fitBody: true,/);
    assert.match(open, /clearOf: '#street-minimap',/);
    assert.doesNotMatch(read('features/home-storage-feature.js'), /fitBody|clearOf/);
  });
});

describe('clear of the minimap', () => {
  it('1440x727: the fitted window (430 px, centred) touched the map; it steps left', () => {
    const win = rect(505, 65, 430, 430);
    const map = rect(932, 56, 192, 94);
    const at = clearOfCard(win, map, { vh: 727 });
    assert.equal(at.top, null);
    assert.ok(at.dx < 0 && win.right + at.dx <= map.left - 8, JSON.stringify(at));
  });

  it('too wide to step left: it goes under the map when the room is there, else it stays', () => {
    const map = rect(932, 56, 192, 94);
    assert.deepEqual(clearOfCard(rect(100, 65, 1000, 430), map, { vh: 727 }), { dx: 0, top: 158 });
    // A short screen: no room under the map either, so it stays.
    assert.deepEqual(clearOfCard(rect(100, 65, 1000, 300), map, { vh: 480 }), { dx: 0, top: null });
  });

  it('no map (a phone, or hidden) or no overlap: nothing moves', () => {
    assert.deepEqual(clearOfCard(rect(505, 65, 430, 430), null, { vh: 727 }), { dx: 0, top: null });
    assert.deepEqual(clearOfCard(rect(400, 65, 430, 430), rect(1200, 56, 192, 94), { vh: 891 }), { dx: 0, top: null });
  });
});

describe('the cabinet and Decorate never stack', () => {
  const hall = read('features/group-hall-social-feature.js');
  it('Decorate closes the storage window', () => {
    const deco = hall.slice(hall.indexOf('function openDecorate(engine)'), hall.indexOf('function renderDecorate('));
    assert.match(deco, /closeDecorate\([^)]*\);\n[^\n]*\n\s*closeStorageWindow\(\);/);
  });
  it('the cabinet closes Decorate', () => {
    const open = hall.slice(hall.indexOf('function openCabinet(engine)'), hall.indexOf('function cabinetMove('));
    assert.ok(open.indexOf('closeDecorate();') > 0 && open.indexOf('closeDecorate();') < open.indexOf('openCabinetWindow('));
  });
});

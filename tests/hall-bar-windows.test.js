/**
 * The hall bar and the windows (players in a group's Hall Room, 2026-12-09: "menus are messed up"). The bar
 * is fixed top-centre at 58 px; the Group Cabinet, Decorate and People windows open at about the same
 * height, so the bar sat half over their tops at 1660x891 and showed a clipped sliver above them at
 * 1440x727. It now steps aside while one of them is open.
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../public/js/${p}`, import.meta.url), 'utf8');

it('the hall bar hides while the cabinet, Decorate or a People window is open', () => {
  const hall = read('features/group-hall-social-feature.js');
  const rule = hall.match(/body:has\((.+?)\) \.hall-bar \{ visibility: hidden; \}/);
  assert.ok(rule, 'the rule is in the hall CSS');
  const covers = rule[1].split(',').map((s) => s.trim());
  assert.deepEqual(covers, ['.hst-win', '.hall-deco', '.sw-shade:not([hidden])']);
  // Each names the window's own root as its module draws it.
  assert.match(read('ui/storage-windows.js'), /class: `hst-win\$\{/);
  assert.match(hall, /class: 'hall-deco'|className = 'hall-deco'|'hall-deco'/);
  assert.match(read('ui/social-window.js'), /class: 'sw-shade /);
});

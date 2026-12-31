/** I1134: the trophy case's window is the case itself, open: trophies on show on its top, the private ones inside. */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { OPEN_CASE_ROWS, TROPHY_CASE_OPEN, openCaseSpare } from '../public/js/trophy-case-open.js?v=5fdec0e3';
import { MADE_CASE, TROPHY_CASE_STYLES, caseLookOf } from '../public/js/trophy-case-styles.js?v=e411193a';
import { OLD_TROPHY_CASES } from '../public/js/old-house-storage-data.js?v=fa3e6097';

const PUBLIC = new URL('../public/', import.meta.url);

it('every case has its open picture and its shelf, whatever look it was given', () => {
  assert.deepEqual(Object.keys(TROPHY_CASE_OPEN).sort(), Object.keys(OLD_TROPHY_CASES).sort());
  for (const cls of [MADE_CASE, ...Object.keys(OLD_TROPHY_CASES)]) for (const id of ['', ...TROPHY_CASE_STYLES.map((s) => s.id)]) assert.ok(TROPHY_CASE_OPEN[caseLookOf(cls, id)], `${cls} ${id}`);
  for (const look of Object.values(TROPHY_CASE_OPEN)) for (const f of [look.art, look.shelf]) assert.ok(existsSync(new URL(f, PUBLIC)), f);
});

it('the inside and the five places on top fit each case', () => {
  for (const [cls, look] of Object.entries(TROPHY_CASE_OPEN)) {
    assert.ok(look.in.x > 0 && look.in.x + look.in.w < look.w, `${cls} across`);
    assert.ok(look.in.y > look.stand && look.in.y + look.in.h < look.h, `${cls} down`);
    assert.ok(5 * 70 + 4 * 4 < look.w, `${cls} top`);
  }
});

it('dashed places fill the last row, and two rows always show', () => {
  assert.equal(OPEN_CASE_ROWS, 2);
  assert.deepEqual([openCaseSpare(0, 7), openCaseSpare(5, 7), openCaseSpare(14, 7), openCaseSpare(15, 7), openCaseSpare(9, 6), openCaseSpare(3, 0)], [14, 9, 0, 6, 3, 0]);
});

it('the window is given the look the case has, and keeps its clicks, drags and both kinds of place', () => {
  const feature = readFileSync(new URL('js/features/home-storage-feature.js', PUBLIC), 'utf8');
  assert.ok(/open: TROPHY_CASE_OPEN\[caseLookOf\(row\.classTsid, row\.upgradeId\)\] \|\| null/.test(feature));
  const win = readFileSync(new URL('js/ui/storage-windows.js', PUBLIC), 'utf8');
  const fn = win.slice(win.indexOf('export function openTrophyCaseWindow'), win.indexOf('export function openPriceDialog'));
  for (const s of ["answer(take(Number(b.dataset.hstCaseSlot)))", "answer(put(b.dataset.hstCaseStored, null))", 'answer(move(Number(from.slice(5)), to))', 'answer(put(from.slice(7), to))', 'answer(take(Number(from.slice(5))))']) assert.ok(fn.includes(s), s);
  assert.ok(/else body\.append\(priv, empty\)/.test(fn), 'the two rows stay for a case with no open picture');
});

/**
 * #1665 (The Catface): the hall shop's words over its boxes took her out of the game (three lines: the shop's name and
 * who stocks it), and each box's card said "Hall Shop" over "<Group>'s shop". Now the sign is the shop's name alone,
 * every card and the Buy window are headed with it, and an empty box's card says who stocks the boxes (#1223's words,
 * Austin's, unchanged). Checked in Chrome on the solo hall demo (halldemo=1&hallstart=lot&hallrole=member): the sign
 * reads "Zebra Club's shop"; the empty box's card "Zebra Club's shop / Members chosen to decorate stock these boxes;
 * anyone may buy."; a full box's "Zebra Club's shop / Cherry · 4 currants each · stocked by Tinker Pot".
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HALL_TEXT } from '../public/js/group-hall-social.js?v=93fd607a';

const f = readFileSync(join(import.meta.dirname, '../public/js/features/group-hall-social-feature.js'), 'utf8');

it('the sign over the boxes is the shop\'s name alone', () => {
  assert.match(f, /makeWorldLabel\(engine\.PIXI, \{ text: HALL_TEXT\.shopSign\(shop\.name\), style:/);
  assert.doesNotMatch(f, /\\n\$\{HALL_TEXT\.shopSignSub\}/);
});

it('a box\'s card and the Buy window have one heading, the shop\'s name', () => {
  assert.match(f, /label: HALL_TEXT\.shopSign\(shop\.name\), subtitle: card,/);
  assert.match(f, /title: HALL_TEXT\.shopSign\(shop\.name\),\n/);
  assert.equal(HALL_TEXT.shopBox, undefined, '"Hall Shop" is gone');
  assert.equal(HALL_TEXT.shopBoxSub, undefined);
});

it('only an empty box\'s card says who stocks the boxes', () => {
  assert.match(f, /const card = subtitle && b\.cls \? subtitle : \[HALL_TEXT\.shopSignSub, subtitle\]\.filter\(Boolean\)\.join\(' · '\);/);
  assert.equal(HALL_TEXT.shopSign('Zebra Club'), "Zebra Club's shop");
});

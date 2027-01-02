/**
 * #1926: pin the buddies you talk to most, so they stay at the top of a long list. The site keeps the
 * pin on your own row (groddle_buddies.pinned), so it holds on every device and goes when the buddy
 * does; nobody else is told. The drawer, the People window and Classic's strip share the one order.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeList, sortBuddies } from '../public/js/buddies.js?v=b2348885';
import { BUDDY_PIN_TEXT, BUDDY_PIN_VERBS, isPinned, pinVerbs } from '../public/js/buddy-pins.js?v=c29bd31b';
import { playerMenuRows } from '../public/js/ui/player-menu.js?v=1cac556d';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const list = normalizeList({
  buddies: [{ id: 1, name: 'zed', pinned: true }, { id: 2, name: 'Amy' }, { id: 3, name: 'bob', pinned: true }, { id: 4, name: 'Carl', pinned: 1 }],
  reverse: [{ id: 9, name: 'Ivy' }], ignoring: [],
});
const names = (rows) => rows.map((b) => b.name);

describe('pinned buddies (#1926)', () => {
  it('come first in either order, and among themselves keep that order', () => {
    const online = new Set([1, 4]);
    assert.deepEqual(names(sortBuddies(list.buddies, online)), ['zed', 'bob', 'Carl', 'Amy']);
    assert.deepEqual(names(sortBuddies(list.buddies, online, 'az')), ['bob', 'zed', 'Amy', 'Carl']);
  });

  it('only what the site calls pinned is; a site without pins gives an unpinned list', () => {
    assert.deepEqual([1, 2, 3, 4, 9].map((id) => isPinned(list, id)), [true, false, true, false, false]);
    assert.equal(normalizeList({ buddies: [{ id: 1, name: 'zed' }] }).buddies[0].pinned, false);
  });

  it('a buddy\'s menu has Pin to top or Unpin; somebody who is no buddy has neither', () => {
    const ids = (id) => pinVerbs(list, { id }).map((v) => v.id);
    assert.ok(ids(2).includes(BUDDY_PIN_VERBS.pin) && !ids(2).includes(BUDDY_PIN_VERBS.unpin));
    assert.ok(ids(1).includes(BUDDY_PIN_VERBS.unpin) && !ids(1).includes(BUDDY_PIN_VERBS.pin));
    assert.ok(!ids(9).includes(BUDDY_PIN_VERBS.pin) && !ids(9).includes(BUDDY_PIN_VERBS.unpin));
    for (const w of [BUDDY_PIN_TEXT.pinVerb, BUDDY_PIN_TEXT.pinTip, BUDDY_PIN_TEXT.unpinTip, BUDDY_PIN_TEXT.pinned('Amy'), BUDDY_PIN_TEXT.unpinned('Amy')]) assert.doesNotMatch(w, /[\u2013\u2014]/);
  });

  it('a row in the drawer opens the player\'s menu with the pin in it, wherever they are', () => {
    const rows = (id) => playerMenuRows(pinVerbs(list, { id })).map((r) => r.label);
    assert.deepEqual([rows(2), rows(1), rows(9)], [['Pin to top'], ['Unpin'], []]);
  });

  it('the window has a Pinned section over the rest, the drawer marks the row, and both can change it', () => {
    const feature = read('public/js/features/buddies-feature.js');
    assert.match(feature, /section\('pinned', BUDDY_PIN_TEXT\.section, pins\.map\(buddyRow\)/);
    assert.match(feature, /const mine = found\.filter\(\(b\) => !b\.pinned\);/, 'nobody is listed twice');
    assert.match(feature, /'data-buddy-pin'/);
    assert.match(feature, /verbId === BUDDY_PIN_VERBS\.unpin\) pin\(p, false\)/);
    assert.match(read('public/js/ui/social-drawer.js'), /if \(r\.pinned\) name\.append\(.*'aria-label': 'Pinned'/);
    assert.match(read('public/js/minn-account.js'), /`buddies\/\$\{Number\(id\)\}\/pin`, \{ method: 'PUT', body: \{ on: on === true \} \}/);
  });

  it('the site keeps it on the caller\'s own row, for a buddy they hold, and tells no one', { skip: skipWithoutSite }, () => {
    assert.ok(JSON.parse(readFileSync(sitePath('minn.json'), 'utf8')).tables.groddle_buddies.includes('pinned tinyint(1) unsigned NOT NULL DEFAULT 0'));
    const php = readFileSync(sitePath('src/Buddies.php'), 'utf8');
    const fn = php.slice(php.indexOf('public function pin('), php.indexOf('public function addBuddy('));
    assert.match(fn, /if \(!is_bool\(\$on\)\)/);
    assert.match(fn, /\$row = \[\$this->me\(\), \(int\) \$id\];/);
    assert.match(fn, /UPDATE \{\$buddies\} SET pinned = \? WHERE user_id = \? AND buddy_id = \?/);
    assert.doesNotMatch(fn, /RealtimeCall|sign\(/);
    const reverse = php.slice(php.indexOf("foreach ($reverse as $r)"), php.indexOf("foreach ($ignored as $r)"));
    assert.doesNotMatch(reverse, /pinned/, 'who added you never says whether they pinned you');
  });
});

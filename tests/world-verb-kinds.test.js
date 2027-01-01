/**
 * Every verb a world menu offers says which kind it is (js/action-timing.js): a verb it did not know
 * waited 800 ms, so a mailbox, a Notice Board, Read, Keys and a storage box opened late, where Glitch
 * sent the verb as its row was picked. The rows are read from the source (tests/world-verb-scan.js).
 *
 * A new verb failing here: give its row a durationMs (a real action's time), or put its id in
 * INSTANT_VERBS (it only opens, asks, shows or says something), WAY_VERBS (a door, a lift, a signpost's arm)
 * or DEFAULT_VERBS (it does something).
 *
 * Run: node --test tests/world-verb-kinds.test.js
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { ACTION_DURATION_MS, DEFAULT_ACTION_MS, DEFAULT_VERBS, INSTANT_VERBS, WAY_AGAIN_MS, WAY_VERBS, actionDurationFor, isWayVerb, wayMustWait } from '../public/js/action-timing.js?v=1168ef77';
import { worldVerbs } from './world-verb-scan.js';

const PUB = join(import.meta.dirname, '../public');
const rows = worldVerbs(PUB);

/** Rows whose time is set where they are used (the file that maps them), or that are no world menu's row. */
const ELSEWHERE = new Map(Object.entries({
  hall_buy: 'features/group-hall-social-feature.js', hall_collect: 'features/group-hall-social-feature.js', hall_free: 'features/group-hall-social-feature.js',
  hall_price: 'features/group-hall-social-feature.js', hall_release: 'features/group-hall-social-feature.js', hall_stock: 'features/group-hall-social-feature.js',
  hall_take: 'features/group-hall-social-feature.js',
  hall_shrine_look: 'features/group-hall-shrine-feature.js', hall_shrine_open: 'features/group-hall-shrine-feature.js', hall_shrine_vote: 'features/group-hall-shrine-feature.js',
  retrieve_messages: 'features/butler-feature.js', retrieve_packages: 'features/butler-feature.js', skin: 'features/pet-cat-feature.js',
  change_style: 'features/homes-feature.js', upgrade: 'features/homes-feature.js',
  'treepoison:antidote': 'features/tree-death-feature.js', 'treepoison:poison': 'features/tree-death-feature.js',
  // Buttons of a window: a Book's page, a light's picker, a project's Cancel; a pack row; a Feast's own serving; a shop's id.
  edit_page: '', lock_book: '', unlock_book: '', 'room:off': '', 'room:on': '', 'room:only': '', 'cancel-floor': '', machine_place: '',
  drink: '', eat: '', street_spirit_furniture: '',
  // Always greyed out, so never run.
  neighbour_noop: '',
}));
/** Rows whose id is another row's (`id: verb.id`): that row is in the scan by its own name. */
// js/model-home-rooms.js: a room's id and label, no verb.
// animal-husbandry-feature.js (#1986): a ground baby's own verb, named in BABY_ANIMALS as its pack row is.
// butler-rounds.js (I861): a list row's player id, no verb.
const COPIED = new Set(['content.js', 'js/butler-rounds.js', 'js/features/animal-husbandry-feature.js', 'js/model-home-rooms.js', 'js/features/patches-feature.js', 'js/features/feast-day-feature.js']);

const STORAGE = new Set(['js/home-storage.js', 'js/features/home-storage-feature.js']);
const listed = (id) => {
  const base = id.split(':')[0];
  return INSTANT_VERBS.has(base) || WAY_VERBS.has(base) || DEFAULT_VERBS.has(base) || Object.hasOwn(ACTION_DURATION_MS, base);
};

describe('world verbs and their time', () => {
  it('the scan reads the menus: known rows of every sort are found', () => {
    const ids = new Set(rows.map((r) => r.id));
    for (const id of ['pet', 'mine', 'view_inbox', 'read', 'donate_to', 'sdb_deposit', 'pole_read', 'ride:*', 'creature_*', 'house_keys', 'treepoison:poison']) assert.ok(ids.has(id), id);
    assert.ok(rows.length > 400, String(rows.length));
  });

  it('every row has its own durationMs or its id is on a list', () => {
    const lost = rows.filter((r) => !r.timed && !(r.id ? listed(r.id) || ELSEWHERE.has(r.id) || STORAGE.has(r.file) : COPIED.has(r.file)));
    assert.deepEqual(lost.map((r) => `${r.id || '(no id read)'} ${r.file}:${r.line}`), []);
  });

  it('no verb is on two lists, and none stays on one after its row is gone', () => {
    const ids = new Set(rows.map((r) => r.id.split(':')[0]));
    for (const id of WAY_VERBS) assert.ok(!DEFAULT_VERBS.has(id) && !INSTANT_VERBS.has(id) && !Object.hasOwn(ACTION_DURATION_MS, id) && ids.has(id), id);
    for (const id of INSTANT_VERBS) assert.ok(!DEFAULT_VERBS.has(id) && !Object.hasOwn(ACTION_DURATION_MS, id), id);
    for (const id of DEFAULT_VERBS) assert.ok(ids.has(id), `${id} is no row's`);
    for (const id of INSTANT_VERBS) assert.ok(ids.has(id) || ['buy', 'sell'].includes(id), `${id} is no row's`);
    for (const [id, file] of ELSEWHERE) if (file) assert.match(readFileSync(join(PUB, 'js', file), 'utf8'), /durationMs/, id);
  });

  it('what only opens, asks, shows or says something: no wait. What does something keeps its time', () => {
    for (const id of INSTANT_VERBS) assert.equal(actionDurationFor('any_thing', id), 0, id);
    for (const id of DEFAULT_VERBS) assert.equal(actionDurationFor('any_thing', id), DEFAULT_ACTION_MS, id);
    assert.equal(DEFAULT_ACTION_MS, 800);
    for (const [key, ms] of Object.entries(ACTION_DURATION_MS)) assert.ok(ms > 0, key);
  });

  it('a door, a lift and a signpost\'s arm go at once (Austin 2026-12-26)', () => {
    for (const id of WAY_VERBS) assert.equal(actionDurationFor('any_thing', id.replace('*', '3')), 0, id);
    assert.equal(actionDurationFor('mp_home_tower_elevator', 'ride:2'), 0);
    for (const id of ['pick_up', 'pickup', 'pet', 'creature_0', 'sign_edit', 'sign_go_', '']) assert.equal(isWayVerb(id), false, id);
    assert.equal(actionDurationFor('item', 'pick_up'), DEFAULT_ACTION_MS);
  });

  it('a double click or a held key takes one of them, not two', () => {
    assert.equal(wayMustWait(), false, 'the first');
    assert.equal(wayMustWait({ sinceMs: 200 }), true, 'a double click');
    assert.equal(wayMustWait({ sinceMs: WAY_AGAIN_MS }), false);
    assert.equal(wayMustWait({ sinceMs: 5000, moving: true }), true, 'on the loading card');
    const game = readFileSync(join(PUB, 'game.js'), 'utf8');
    const begin = game.slice(game.indexOf('\nfunction beginVerbAction('), game.indexOf('\n}\n', game.indexOf('\nfunction beginVerbAction(')));
    assert.match(begin, /if \(isWayVerb\(verb\.id\)\) \{\s*if \(wayMustWait\(\{ sinceMs: performance\.now\(\) - wayTakenAt, moving: streetMoving\(\) \}\)\) return true;\s*wayTakenAt = performance\.now\(\);/);
    assert.ok(begin.indexOf('isWayVerb(') < begin.indexOf('executeVerb('), 'asked before the verb runs');
  });

  const ITEMS = join(import.meta.dirname, '../../glitch-GameServerJS/items');
  it('Glitch had none: no such verb\'s handler runs a skill package or an overlay first', { skip: !existsSync(ITEMS) }, () => {
    const seen = new Set();
    for (const f of readdirSync(ITEMS).filter((x) => x.endsWith('.js'))) {
      for (const m of readFileSync(join(ITEMS, f), 'utf8').matchAll(/\nverbs\.(\w+)\s*=\s*\{([\s\S]*?)\n\};/g)) {
        // `open` is many unlike things there (a present's unwrapping, a newxp door), so it is not held to this.
        if (!INSTANT_VERBS.has(m[1]) || m[1] === 'open') continue;
        seen.add(m[1]);
        assert.doesNotMatch(m[2], /runSkillPackage|locking:\s*true/, `${f} ${m[1]}`);
      }
    }
    for (const id of ['read', 'write_on', 'view', 'add_note', 'view_inbox', 'donate_to', 'check_favor', 'name', 'rename', 'teach', 'visit', 'purchase', 'extend']) assert.ok(seen.has(id), id);
  });
});

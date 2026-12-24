/**
 * #1551 picks (Austin 2026-12-18, pick A each; ours): the map maker's Walk draws the player's own
 * look, and a shared map's maker can Propose it for Ur.
 *
 * - Walk (js/builder/walk-mode.js, walk-look.js): the look comes from the site's small read-only
 *   groddle/v1/me/look (site src/PlayerMaps.php look: the appearance entry and nothing else),
 *   signed out the solo look, else the default; painted with avatar-compositor's prepareLook.
 * - Propose for Ur (js/builder/editor-player.js urButton, api.js propose): the button's states.
 *
 * The site's half runs on a throwaway database in tests/map-propose-ur-site.test.js; the browser's
 * in tests/walk-own-look-1551-play.test.js.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lookFields, pickWalkLook, readWalkLook, SOLO_LOOK_KEY, WALK_SHEETS } from '../public/js/builder/walk-look.js?v=d9e64cda';
import { urButton } from '../public/js/builder/editor-player.js?v=bcdee5b5';
import { SAVE_KEYS } from '../public/js/save-store.js?v=7b513f32';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const LOOK = JSON.stringify({ bodyStyle: 'vector', v: 2, vector: { outfit: { hat: 'viking', coat: 'rain_coat' }, hairTint: 'd02020' } });

describe('#1551 Walk in your own look: which look walks', () => {
  it('the solo key is the solo save\'s look key', () => {
    assert.equal(SOLO_LOOK_KEY, SAVE_KEYS.appearance);
    assert.deepEqual([...WALK_SHEETS], ['base', 'jump', 'climb']);
  });

  it('lookFields reads a vector look and nothing else', () => {
    assert.deepEqual(lookFields(LOOK), { outfit: { hat: 'viking', coat: 'rain_coat' }, hairTint: 'd02020' });
    assert.equal(lookFields(''), null);
    assert.equal(lookFields('not json'), null);
    assert.equal(lookFields(JSON.stringify({ bodyStyle: 'glitch', vector: {} })), null, 'a retired body style walks as the default');
    assert.equal(lookFields(JSON.stringify({ vector: [1] })), null);
    assert.equal(lookFields(null), null);
  });

  it('signed in: the online look (with the hoodie when the site says so); no saved look is the default, never the solo one', () => {
    assert.deepEqual(pickWalkLook({ online: { signedIn: true, appearance: LOOK, patchHoodie: false }, solo: LOOK }).from, 'online');
    assert.deepEqual(pickWalkLook({ online: { signedIn: true, appearance: null, patchHoodie: false }, solo: LOOK }), { from: 'default', fields: null, patchHoodie: false });
    assert.deepEqual(pickWalkLook({ online: { signedIn: true, appearance: null, patchHoodie: true } }), { from: 'online', fields: {}, patchHoodie: true });
  });

  it('signed out (or no route): the solo look, else the default', () => {
    assert.equal(pickWalkLook({ online: { signedIn: false, appearance: null }, solo: LOOK }).from, 'solo');
    assert.equal(pickWalkLook({ online: null, solo: LOOK }).from, 'solo');
    assert.equal(pickWalkLook({ online: null, solo: null }).from, 'default');
    assert.equal(pickWalkLook().from, 'default');
  });

  it('readWalkLook only reads: the route once, the store only when signed out, and a failing route falls back', async () => {
    const asked = [];
    const storage = { getItem: (k) => { asked.push(['get', k]); return LOOK; }, setItem: () => assert.fail('never writes'), removeItem: () => assert.fail('never writes') };
    const online = await readWalkLook({ look: async () => ({ signedIn: true, appearance: LOOK }), storage });
    assert.equal(online.from, 'online');
    assert.deepEqual(asked, [], 'signed in: the solo store is not read');
    const out = await readWalkLook({ look: async () => { throw new Error('down'); }, storage });
    assert.equal(out.from, 'solo');
    assert.deepEqual(asked, [['get', SOLO_LOOK_KEY]]);
    assert.equal((await readWalkLook({ look: null, storage: { getItem: () => null } })).from, 'default');
  });

  it('walk mode paints it with prepareLook and bakeLook, loads it lazily, keeps the default meanwhile, and the editor hands in api.look', () => {
    const look = read('public/js/builder/walk-look.js');
    assert.match(look, /prepareLook\(look\)/);
    assert.match(look, /bakeLook\(prep, scale, \{ sheets: WALK_SHEETS/);
    assert.doesNotMatch(look, /setItem|removeItem|method: 'PUT'|method: 'POST'/, 'read only');
    const walk = read('public/js/builder/walk-mode.js');
    assert.match(walk, /import\('\.\/walk-look\.js(\?v=[0-9a-f]{8})?'\)/);
    assert.doesNotMatch(walk, /^import [^;]*walk-look/m, 'never a static import');
    assert.match(walk, /sprite\.texture = cellsOf\(f\.sheet\)\[f\.cell\] \|\| cellsOf\('base'\)\[14\];/);
    assert.match(read('public/js/builder/editor.js'), /look: typeof api\.look === 'function' \? \(\) => api\.look\(\) : null,/);
    const api = read('public/js/builder/api.js');
    assert.equal((api.match(/look: \(\) => call\('me\/look'\),/g) || []).length, 2, 'the admin and the maps clients');
  });
});

describe('#1551 Propose for Ur: the map maker\'s button', () => {
  const row = (shared, state = null) => ({ id: 'm7-abcdef', shared, ur: { state, proposedAt: state ? '2026-12-18T10:00:00Z' : null, decidedAt: null } });

  it('hidden with no map, and for a map not shared that was never proposed', () => {
    assert.equal(urButton(null).hidden, true);
    assert.equal(urButton(row(false)).hidden, true);
  });

  it('a shared map: Propose; proposed: withdraw; accepted: shown, off; declined: propose again (only while shared)', () => {
    assert.deepEqual(pickB(urButton(row(true))), ['Propose for Ur', 'propose', false, false]);
    assert.deepEqual(pickB(urButton(row(true, 'proposed'))), ['Proposed for Ur', 'withdraw', true, false]);
    assert.deepEqual(pickB(urButton(row(false, 'proposed'))), ['Proposed for Ur', 'withdraw', true, false]);
    assert.deepEqual(pickB(urButton(row(true, 'accepted'))), ['Accepted for Ur', null, true, true]);
    assert.deepEqual(pickB(urButton(row(true, 'declined'))), ['Declined for Ur', 'propose', false, false]);
    assert.deepEqual(pickB(urButton(row(false, 'declined'))), ['Declined for Ur', null, false, true]);
  });

  it('player words: no em or en dashes; the API posts propose or withdraw', () => {
    for (const st of [null, 'proposed', 'accepted', 'declined']) {
      const b = urButton(row(true, st));
      assert.doesNotMatch(`${b.label} ${b.title}`, /[—–]/);
    }
    const p = read('public/js/builder/editor-player.js');
    const part = p.slice(p.indexOf('export function urButton'), p.indexOf('export function mountPlayerMode'));
    assert.doesNotMatch(part, /[—–]/);
    assert.doesNotMatch(p.slice(p.indexOf('proposeBtn.addEventListener')), /innerHTML/);
    assert.match(read('public/js/builder/api.js'), /propose: \(id, on\) => call\(`\$\{draftPath\(id\)\}\/\$\{on \? 'propose' : 'withdraw'\}`, \{ method: 'POST' \}\),/);
  });
});

function pickB(b) {
  return [b.label, b.action, b.pressed, b.disabled];
}

/**
 * Report #888: on Marylpole Mount a player who lives on the 1200 block found the QUARTER signpost
 * taking them to the 1100 block every time ("link to 1200 block seems to be missing"), four trips in
 * three minutes, a reload between. The board is one board for every block (street-render.js
 * addQuarterBoard) and shows one key cap, "1", whenever the avatar stands at the post, which is where a
 * block's way out lands. A click and Enter open the blocks as a menu (game.js signMenuView), but the
 * number key took board 1, the 1100 block, at once (signpostArmKey), so the 1200 block was never
 * offered. Glitch opened the chooser for any use of a quarter signpost (TSFrontController.as
 * startInteractionWith 3586-3592: quarter_info -> LocationSelectorDialog.startWithSignpost).
 * Now a number key at a QUARTER board of several blocks opens the same menu, whose rows take 1 and 2.
 * Run: node --test tests/quarter-sign-key-888.test.js
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { QUARTER_PARENT_SIGN_ID, QUARTER_PARENT_TSID } from '../public/js/quarter.js?v=9277bcdc';
import { addQuarterBoard } from '../public/js/street-render.js?v=b39d2546';
import { fakePixi } from './fake-scene.js';

const root = join(import.meta.dirname, '..');
const game = readFileSync(join(root, 'public/game.js'), 'utf8');
const parent = JSON.parse(readFileSync(join(root, `public/assets/streets/${QUARTER_PARENT_TSID}.json`), 'utf8'));
const sign = parent.signposts.find((p) => p.id === QUARTER_PARENT_SIGN_ID);

/** game.js's signpostArmKey, run against stand-ins for what it calls. */
function armKey(deps) {
  const at = game.indexOf('function signpostArmKey(key)');
  const end = game.indexOf('\n}\n', at) + 2;
  const src = game.slice(at, end);
  // eslint-disable-next-line no-new-func
  return new Function('deps', `with (deps) { ${src}\n return signpostArmKey; }`)(deps);
}

/** Marylpole Mount's QUARTER board as the street draws it, and a post-at-hand stand-in. */
function quarterPost() {
  const view = new fakePixi.Container();
  view.signBoards = [];
  view.signHoverParts = { arms: [], labels: [], baseLabelFills: [] };
  view.signpost = sign;
  addQuarterBoard(fakePixi, view, new fakePixi.Container(), sign, 246, {});
  // A plain view (the fake Container answers any property, a lift's signDeco too).
  return { signpost: sign, signQuarter: view.signQuarter, signBoards: view.signBoards };
}

function run(view, key) {
  const log = { took: [], menus: [] };
  const fn = armKey({
    features: { query: () => false },
    engine: {},
    app: null,
    signpostArmFor: (k) => view.signBoards.map((board) => ({ view, board })).find(({ board }) => board.key === String(k)) || null,
    signBoardLabel: (b) => b?.connection?.label || '',
    takeSignBoard: (hit) => { log.took.push(hit.board.connection.label); return true; },
    openSignpostArmsMenu: (hit, at, opts) => { log.menus.push({ view: hit.view, keys: Boolean(opts?.keys) }); return true; },
    liftMenuPoint: () => ({ x: 0, y: 0 }),
    signMenuView: (v) => Boolean(v?.signDeco || v?.signQuarter?.blocks > 1),
  });
  return { handled: fn(key), ...log };
}

describe('#888: the QUARTER board\'s number key opens its blocks', () => {
  it('Marylpole Mount\'s board is one board of three blocks, its key cap 1', () => {
    const view = quarterPost();
    assert.equal(view.signQuarter.blocks, 3);
    assert.deepEqual(view.signBoards.map((b) => b.key), ['1', '2', '3']);
    assert.ok(view.signBoards[0].keyCap && !view.signBoards[1].keyCap && !view.signBoards[2].keyCap, 'the one key cap the player sees is 1');
  });

  it('1 opens the blocks as a menu (keys on), never the 1100 block at once', () => {
    const view = quarterPost();
    const r = run(view, '1');
    assert.equal(r.handled, true, 'the key is used (no emote)');
    assert.deepEqual(r.took, [], 'no block taken by the key itself');
    assert.equal(r.menus.length, 1);
    assert.equal(r.menus[0].view, view);
    assert.equal(r.menus[0].keys, true, 'the menu takes 1 and 2 for its rows');
  });

  it('a one-block quarter (Mien Evoke\'s) and an ordinary post still go at once', () => {
    const one = quarterPost();
    one.signQuarter = { ...one.signQuarter, blocks: 1 };
    one.signBoards = one.signBoards.slice(0, 1);
    assert.deepEqual(run(one, '1').took, ['Marylpole Mount Quarter, 1100 block']);
    const plain = { signBoards: [{ key: '1', connection: { label: 'Archimedes Acres' } }, { key: '2', connection: { label: 'Estevan Hummock' } }] };
    assert.deepEqual(run(plain, '2').took, ['Estevan Hummock']);
    assert.deepEqual(run(plain, '2').menus, []);
  });
});

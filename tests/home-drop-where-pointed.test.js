/**
 * At home everything dragged out of the pack lands where it is let go: tools, home machines, the Machine Stand and
 * the Magic Sticks too. Glitch set any stack but furniture down on the line under the pointer in a house or Tower,
 * decorating or not (HandOfDecorator.as 1639-1690, LocationInputHandler.as 761-765, takeable.js 164-171). Ours left
 * 45 tools and the machines out of it ("Drop at your feet"), and the Stand and the Sticks showed a preview at the
 * pointer and landed at your feet.
 *
 * Run: node --test tests/home-drop-where-pointed.test.js
 */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createFeatureHost } from '../public/js/feature-host.js?v=b970334f';
import { dropsMpFeature } from '../public/js/features/drops-mp-feature.js?fresh=droppointed';
import { packToSharedFloor } from '../public/js/home-floor-share.js?v=191b4d43';
import { createToolConditionState, getToolCondition, toolCopies } from '../public/js/tools.js?v=485be1b4';
import { draggedStack } from '../public/js/drag-stack.js?v=39ccec1c';
import { pickRanks } from '../public/js/copy-picks.js?v=c7d6404b';

const root = join(import.meta.dirname, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const homes = read('public/js/features/homes-feature.js');
const settle = () => new Promise((r) => setTimeout(r, 30));

describe('the drag', () => {
  const part = (from, to) => homes.slice(homes.indexOf(from), homes.indexOf(to, homes.indexOf(from)));
  const deco = part('const decorateTarget = (engine) => ({', '// --- #470:');
  const place = part('const placeTarget = (engine) => ({', 'function packDropOpts(');

  it('takes a tool in and out of Decoration Mode', () => {
    assert.doesNotMatch(deco, /st\.tool/);
    assert.doesNotMatch(place, /st\.tool/);
    for (const t of [deco, place]) assert.match(t, /\.\.\.landsHow\(engine, st\)/);
  });

  it('a machine goes by its own rules both ways, never as a loose stack', () => {
    for (const t of [deco, place]) assert.match(t, /if \(was\.machine\) \{[\s\S]{0,60}dropMachineAtPointer\(engine, was, /);
    const drop = part('function dropMachineAtPointer(', '\n}\n');
    assert.match(drop, /\{ pointer: true, copy: was\.copy \}/, 'the dragged one, with its fuel');
    // Where the 200 px is measured from is marked while it is carried, and gone with it.
    assert.match(place, /if \(placeDrag\.machine\) drawStandMarker\(engine, true\);/);
    assert.match(part('function endPlaceDrag(', '\n}\n'), /drawStandMarker\(engine, false\)/);
  });

  it('what a feature stands up itself is told where, and which copy was dragged', () => {
    const opts = part('function packDropOpts(', '\n}\n');
    assert.match(opts, /pointer: true,/);
    assert.match(opts, /copy: draggedCopy\(engine, was\),/);
  });

  it('a public street is as it was: at your feet', () => {
    const world = read('public/js/features/world-drop-feature.js');
    assert.match(world, /export const WORLD_DROP_FEET = 'Drop at your feet';/);
    assert.match(world, /engine\.dropDraggedAtFeet\(st\);/);
    // The home targets answer only in your own rooms.
    assert.match(place, /if \(!placeDrag \|\| !boxDropHere\(engine\)\) return null;/);
  });
});

describe('online: the dragged tool goes down with its own wear', () => {
  const sent = [];
  const handlers = {};
  const client = {
    state: 'online',
    street: 'HOUSE_7',
    on(ev, fn) { (handlers[ev] ||= []).push(fn); return () => {}; },
    send(kind, payload) { sent.push([kind, payload]); return true; },
  };
  const applied = new Set();
  const inv = { hoe: 3 };
  const toolState = createToolConditionState({});
  let host;
  const engine = {
    mode: 'multiplayer',
    started: true,
    streetTsid: 'RH_HOME_INT',
    dropTsid: 'RH_HOME_INT',
    inv,
    toolState,
    player: { x: 1000, y: 620 },
    droppedItems: { streets: {} },
    query(hook, ...args) {
      if (hook === 'realtimeClient') return client;
      if (hook === 'homeDropOrigin') return { owner: 7, room: 'interior', floor: 0, houseX: 750, own: true };
      if (hook === 'ledgerReceipt') {
        if (applied.has(args[0])) return false;
        applied.add(args[0]);
        return true;
      }
      return host.query(hook, ...args);
    },
    collect: () => [],
    redrawDroppedStacks() {}, setData() {}, toast() {}, pushActivity() {}, playSound() {}, floatText() {}, refreshPack() {}, save() {},
    dropWorldStack: () => ({ ok: true }),
  };
  const wears = () => toolCopies(toolState, 'hoe').map((c) => c.remaining);

  before(async () => {
    globalThis.document = { baseURI: 'https://groddle.localhost/' };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    const TABLE = { items: { hoe: { max: 1, pts: 50 } }, untradeable: {} };
    globalThis.fetch = async (url) => {
      const body = String(url).includes('trade-items.json') ? TABLE : { drops: [] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) };
    };
    const { bindToolInventory, placeToolCopies } = await import('../public/js/tools.js?v=485be1b4');
    bindToolInventory(toolState, inv);
    getToolCondition(toolState, 'hoe');
    placeToolCopies(toolState, 'hoe', [0, 1, 2], [50, 12, 31]);
    host = createFeatureHost([dropsMpFeature]);
    dropsMpFeature.init(engine);
    dropsMpFeature.onTick(16, 0, engine);
    await settle();
    for (const fn of handlers['msg:ground_state'] || []) fn({ street: 'HOUSE_7', stacks: [] });
  });
  after(() => {
    delete globalThis.document;
    delete globalThis.GRODDLE_MP_BOOT;
    delete globalThis.fetch;
    delete globalThis.groddleDrops;
  });

  it('the server hears that hoe\'s wear, where it was let go, and that hoe is the one that leaves', async () => {
    assert.deepEqual(wears(), [50, 12, 31]);
    const ds = draggedStack(engine, { from: 'pack', cls: 'hoe', count: 1, container: 'pack', index: 1, copy: 1, tool: true });
    const copy = pickRanks(toolState, 'hoe', ds.pick)[0];
    assert.equal(copy, 1);
    assert.equal(packToSharedFloor(host, engine, { classTsid: 'hoe', count: 1, x: 1300, y: 620, floor: true, merge: false, copy }), true);
    await settle();
    const drop = sent.filter(([k]) => k === 'ground_drop').at(-1)[1];
    assert.deepEqual(drop.item, { c: 'hoe', n: 1, r: 12 }, 'its 12 of 50, not the last one\'s 31 nor a new one\'s 50');
    assert.deepEqual([drop.x, drop.y, drop.ox], [1300, 620, 750]);
    assert.equal(inv.hoe, 3, 'the pack gives it up on the answer');
    const op = 'drop-00000000000000f1';
    const answer = { op, status: 'settled', stack: { id: op, c: 'hoe', n: 1, r: 12, x: 550, y: 620, by: { id: 7, name: 'Ada' }, at: 1 } };
    for (const fn of handlers['msg:ground_dropped']) fn(answer);
    assert.equal(inv.hoe, 2);
    assert.deepEqual(wears(), [50, 31], 'the others keep theirs');
    for (const fn of handlers['msg:ground_dropped']) fn(answer);
    assert.equal(inv.hoe, 2, 'the same answer twice takes nothing more');
  });

  it('game.js hands the copy on', () => {
    assert.match(read('public/game.js'), /packToSharedFloor\(features, engine, \{ classTsid, count: n, x, y, floor, into, merge, copy \}\)/);
  });
});

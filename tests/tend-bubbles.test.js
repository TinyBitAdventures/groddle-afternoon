/**
 * Tend-verb bubbles (systems audit 2026-11-29, C-client-ui.md "Tend-verb status bubbles"):
 * js/tend-status.js (GSJS onStatus per class, glitch-client AIVManager.as one bubble, warning red)
 * and features/tend-bubbles-feature.js (drawn over the thing the mouse is on).
 *
 * The reproduction: a thirsty tree and a hungry Piggy show the right bubble, urgent ones red, a
 * tended one shows none, from the same menus the player gets (content.js getVerbsFor) and, online,
 * from the server's tree and Piggy state (js/street-objects.js applyTreeState, applyPigState).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  NO_STATUS_BUBBLE_STREETS,
  TEND_ACTION_ICONS,
  TEND_BUBBLE,
  TEND_STATUS_CLASSES,
  pickTendBubble,
  streetShowsTendBubbles,
  tendBubbleFor,
  tendBubbleShown,
  tendBubbleText,
  tendBubbleWidth,
  tendVerbStates,
  nearestTendPerClass,
  touchTendMode,
  tendTouchBox,
  TEND_TOUCH,
  TEND_WHOLE_VERBS,
} from '../public/js/tend-status.js?v=5adb0533';
import { machineTank, normalizeWaitingClass, roomMachineVerbs, waitingClassFor } from '../public/js/machine-rooms.js?v=e66c576d';
import { ART_HEIGHT_CLASS } from '../public/js/speech-placement.js?v=8f66f47b';
import { getVerbsFor } from '../public/content.js?v=a1a1613f';
import { applyPigState, applyTreeState } from '../public/js/street-objects.js?v=966bc792';
import { PIGGY_LINES } from '../public/js/animal-mood.js?v=c8cc8797';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const pub = join(root, 'public');

const pc = () => ({ energy: 80, mood: 50, imagination: 0 });
const canInv = () => ({ watering_can: 1 });
const menu = (target, inv = {}, learned = []) => getVerbsFor(target, { pc: pc(), inv, learned, tools: {}, skills: { learned } });

function tree(state = {}) {
  return { classId: 'trant_bean', state: { classTsid: 'trant_bean', maturity: 7, health: 6, petted: false, watered: false, ...state } };
}
function piggy(state = {}) {
  return { classId: 'npc_piggy', state: { mood: 1, hunger: 0, petUsesToday: 0, moodVersion: 1, hungerAt: Date.now() + 3_600_000, ...state } };
}

describe('tend bubbles: the reproduction', () => {
  it('a thirsty tree shows Water, a tree wanting both shows Pet first (by name), a tended one none', () => {
    const thirsty = tree({ petted: true, watered: false });
    const b = tendBubbleFor(thirsty, menu(thirsty, canInv()));
    assert.equal(b?.verb, 'water');
    assert.equal(b.warning, false);
    assert.equal(b.icon, 'action');
    assert.equal(b.text, 'Water?');

    const both = tree();
    assert.equal(tendBubbleFor(both, menu(both, canInv()))?.verb, 'pet', 'AIVManager sorts the verbs and draws the first');

    const tended = tree({ petted: true, watered: true });
    assert.equal(tendBubbleFor(tended, menu(tended, canInv())), null);
  });

  it('a tree at health 1 is urgent (red), and Water needs a working can (wantsWater)', () => {
    const sick = tree({ petted: true, health: 1 });
    assert.equal(tendBubbleFor(sick, menu(sick, canInv()))?.warning, true);
    assert.equal(tendBubbleFor(sick, menu(sick, {})), null, 'no can: the tree does not ask you for water');
  });

  it('a hungry Piggy shows Feed (above hunger 8), red at 10, whether or not you carry food', () => {
    const hungry = piggy({ hunger: 9 });
    const b = tendBubbleFor(hungry, menu(hungry));
    assert.equal(b?.verb, 'feed');
    assert.equal(b.warning, false);
    const starving = piggy({ hunger: 10 });
    assert.equal(tendBubbleFor(starving, menu(starving, { cherry: 3 }))?.warning, true);
  });

  it('a Piggy not petted today shows Pet; petted and full shows Nibble with Meat; petted and fed shows none', () => {
    const p = piggy({ hunger: 4 });
    assert.equal(tendBubbleFor(p, menu(p))?.verb, 'pet');
    const petted = piggy({ hunger: 1, petUsesToday: 1, petted: true });
    const nib = tendBubbleFor(petted, menu(petted));
    assert.equal(nib?.verb, 'nibble');
    assert.equal(nib.itemClass, 'meat');
    assert.equal(nib.icon, 'item');
    const tended = piggy({ hunger: 5, petUsesToday: 1, petted: true });
    assert.equal(tendBubbleFor(tended, menu(tended)), null);
  });

  it('a sad Piggy shows nothing (onStatus returns before any verb)', () => {
    const verbs = [{ id: 'feed', enabled: false, reason: PIGGY_LINES.sad }, { id: 'pet', enabled: false, reason: PIGGY_LINES.sad }];
    assert.equal(tendBubbleFor(piggy({ hunger: 10 }), verbs, { sadLines: new Set([PIGGY_LINES.sad]) }), null);
  });

  it('a tired player still sees what the tree wants (onStatus never asked about energy)', () => {
    const t = tree({ petted: true });
    const verbs = [{ id: 'water', enabled: false, reason: "You're too tired to do that." }];
    assert.equal(tendBubbleFor(t, verbs)?.verb, 'water');
  });

  it('online: the server\'s tree and Piggy state drive the bubble (applyTreeState, applyPigState)', () => {
    const t = tree();
    applyTreeState(t.state, { id: 'tree:0', fruit: 3, cap: 10, health: 1, maturity: 7, petted: true, watered: false });
    const b = tendBubbleFor(t, menu(t, canInv()));
    assert.equal(b?.verb, 'water');
    assert.equal(b.warning, true);
    applyTreeState(t.state, { id: 'tree:0', fruit: 3, cap: 10, health: 2, maturity: 7, petted: true, watered: true });
    assert.equal(tendBubbleFor(t, menu(t, canInv())), null, 'another player watered it: the bubble goes');

    const p = piggy();
    applyPigState(p.state, { id: 'pig:0', mood: 1, hunger: 10, petted: false, daily: true, croak: true, in: 60000 });
    assert.equal(tendBubbleFor(p, menu(p))?.warning, true);
  });
});

describe('tend bubbles: the other classes', () => {
  it('Butterfly: Massage (lotion icon) first, Milk (milk icon) once massaged today', () => {
    const verbs = [{ id: 'massage', enabled: true }, { id: 'milk', enabled: false, reason: 'needs massage' }];
    assert.deepEqual(tendBubbleFor({ classId: 'npc_butterfly', state: { massageUsesToday: 0 } }, verbs), {
      verb: 'massage', warning: false, itemClass: 'butterfly_lotion', icon: 'action', text: 'Massage?',
    });
    const milked = [{ id: 'milk', enabled: true }, { id: 'massage', enabled: true }];
    assert.equal(tendBubbleFor({ classId: 'npc_butterfly', state: { massageUsesToday: 1 } }, milked)?.itemClass, 'milk_butterfly');
    assert.equal(tendBubbleFor({ classId: 'npc_butterfly', state: { massageUsesToday: 0 } }, milked, { akRank: 6 })?.verb, 'milk');
  });

  it('Chicken: Squeeze with Grain, not while incubating or flying (no squeeze in the menu)', () => {
    assert.equal(tendBubbleFor({ classId: 'npc_chicken', state: {} }, [{ id: 'squeeze', enabled: true }])?.itemClass, 'grain');
    assert.equal(tendBubbleFor({ classId: 'npc_chicken', state: { incubatingEgg: 'egg_plain' } }, [{ id: 'squeeze', enabled: true }]), null);
    assert.equal(tendBubbleFor({ classId: 'npc_chicken', state: {} }, [{ id: 'talk_to', enabled: true }]), null);
  });

  it('Batterfly: Feed once its food counter reaches 10', () => {
    const verbs = [{ id: 'feed', enabled: true }];
    assert.equal(tendBubbleFor({ classId: 'npc_batterfly', state: { foodCounter: 9 } }, verbs), null);
    assert.equal(tendBubbleFor({ classId: 'npc_batterfly', state: { foodCounter: 12 } }, verbs)?.verb, 'feed');
  });

  it('Seedling: Pet, red on the third (petted 2); Wood and Paper Trees: Pet then Water, never red', () => {
    const pet = [{ id: 'pet', enabled: true }];
    assert.equal(tendBubbleFor({ classId: 'patch_seedling' }, pet, { tendState: { petted: 2 } })?.warning, true);
    assert.equal(tendBubbleFor({ classId: 'patch_seedling' }, pet, { tendState: { petted: 1 } })?.warning, false);
    const both = [{ id: 'water', enabled: true }, { id: 'pet', enabled: true }];
    assert.equal(tendBubbleFor({ classId: 'wood_tree', state: {} }, both)?.verb, 'pet');
    assert.equal(tendBubbleFor({ classId: 'paper_tree', state: {} }, [{ id: 'water', enabled: true }])?.verb, 'water');
  });

  it('hug and kiss never show; anything else picks the first enabled verb by name', () => {
    assert.equal(pickTendBubble({ hug: { enabled: true, warning: true }, kiss: { enabled: true } }), null);
    assert.equal(pickTendBubble({ water: { enabled: true }, pet: { enabled: false }, hug: { enabled: true } })?.verb, 'water');
    assert.equal(tendBubbleText('feed'), 'Feed?');
  });

  it('every GSJS class with an onStatus (20, plus item.js broadcastStatus that sends them) is accounted for', () => {
    assert.equal(Object.keys(TEND_STATUS_CLASSES).length, 21);
    const gs = join(root, '..', 'glitch-GameServerJS', 'items');
    if (!existsSync(gs)) return;
    for (const [cls, row] of Object.entries(TEND_STATUS_CLASSES)) {
      const file = join(gs, `${cls}.js`);
      if (!existsSync(file)) continue;
      const want = cls === 'item' ? /function broadcastStatus\(\)\{\n\tif \(!this\.onStatus\) return;/ : /\nfunction onStatus\(/;
      assert.match(readFileSync(file, 'utf8'), want, `${cls} (${row.src})`);
    }
  });

  it('a rooked thing (the Rook verbs replace its menu) shows nothing', () => {
    assert.equal(tendVerbStates(tree(), [{ id: 'revive', enabled: true }]).pet, undefined);
  });
});

describe('I1658: a machine shows what is ready in it, or that it needs fuel', () => {
  const verbs = (fuel, { cells = 0, contents = null, job = null } = {}) => roomMachineVerbs('metalmaker', machineTank({ condition: { metalmaker: { remaining: fuel } } }, 'metalmaker'), { learned: ['smelting_1', 'metalworking_1'], fuelCells: cells, contents, job, now: 1000, user: 'me' });
  const bubble = (fuel, opts = {}, waitingClass = '') => tendBubbleFor({ classId: 'metalmaker', state: {} }, verbs(fuel, opts), { tendState: { fuel, waitingClass } });

  it('something of yours waiting: Collect with its picture, whatever the fuel; not known: the machine', () => {
    assert.deepEqual(bubble(4, { cells: 3, contents: { items: { metal_rod: 2 } } }, 'metal_rod'), { verb: 'collect', warning: false, itemClass: 'metal_rod', icon: 'item', text: 'Collect?' });
    assert.equal(bubble(100, { contents: { items: { output: 1 } } })?.itemClass, 'metalmaker');
  });

  it('10 fuel or less: a red Fuel Cell, only with one in the pack', () => {
    assert.deepEqual(bubble(10, { cells: 1 }), { verb: 'refuel', warning: true, itemClass: 'fuel_cell', icon: 'item', text: 'Refuel?' });
    assert.equal(bubble(0, { cells: 0 }), null);
    assert.equal(bubble(11, { cells: 1 }), null);
    assert.equal(bubble(200, { cells: 1 }), null);
  });

  it('part way apart (no such verbs), or with no state of its own: nothing', () => {
    assert.equal(tendBubbleFor({ classId: 'metalmaker' }, [{ id: 'machine_disassemble', enabled: true }], { tendState: { fuel: 0, waitingClass: '' } }), null);
    assert.equal(tendBubbleFor({ classId: 'metalmaker', state: {} }, verbs(0, { cells: 1 })), null);
  });

  it('what waits: the save\'s, the site\'s, or the recipe of a job whose time is up', () => {
    const recipes = { rod: { name: 'Metal Rod', tool: 'metalmaker', outputs: [{ classTsid: 'metal_rod', qty: 1 }] } };
    assert.equal(waitingClassFor({ contents: { you: { items: { metal_rod: 3 } } } }, 'you'), 'metal_rod');
    assert.equal(waitingClassFor({ waitingClass: { 9: 'board' } }, 9), 'board');
    assert.equal(waitingClassFor({ waitingClass: { 9: 'board' } }, 8), '', 'never another player\'s');
    assert.equal(waitingClassFor({ classTsid: 'metalmaker', job: { user: '9', name: 'Metal Rod' } }, 9, recipes), 'metal_rod');
    assert.deepEqual(normalizeWaitingClass({ 9: 'board', x: 'board', 8: '../a', 7: 5 }), { 9: 'board' });
    assert.deepEqual(normalizeWaitingClass([]), {});
  });

  it('draws them whole, on top of the machine, and a Refuel with room for more asks how many', () => {
    assert.deepEqual([...TEND_WHOLE_VERBS], ['collect', 'refuel']);
    for (const cls of ['blockmaker', 'fuelmaker', 'metalmaker', 'woodworker']) assert.ok(ART_HEIGHT_CLASS.test(cls), cls);
    const src = readFileSync(join(pub, 'js/features/tend-bubbles-feature.js'), 'utf8');
    assert.match(src, /openVerbCount\(target, verb\.id\)/);
  });
});

describe('tend bubbles: when they show', () => {
  it('only on mouse-over, never under its own speech bubble, a window, a card or a Rook attack', () => {
    assert.equal(tendBubbleShown({ hovered: true }), true);
    assert.equal(tendBubbleShown({ hovered: false }), false, 'LocationRenderer: proximity bubbles were turned off');
    assert.equal(tendBubbleShown({ hovered: true, speaking: true }), false);
    assert.equal(tendBubbleShown({ hovered: true, focused: false }), false);
    assert.equal(tendBubbleShown({ hovered: true, rooked: true }), false);
    assert.equal(tendBubbleShown({ hovered: true, off: true }), false);
    assert.equal(tendBubbleShown({ hovered: true, drawn: false }), false);
  });

  it('the tutorial streets with no_status_bubbles show none (checked against the archive)', () => {
    assert.equal(NO_STATUS_BUBBLE_STREETS.length, 38);
    assert.equal(streetShowsTendBubbles('GA614AEMKBD2UCC'), false);
    assert.equal(streetShowsTendBubbles('GCR10K3BPJK1U6F'), true);
    const dir = join(root, '..', 'streets', 'mnt', 'stos', 'location_data');
    if (!existsSync(dir)) return;
    for (const tsid of NO_STATUS_BUBBLE_STREETS) {
      const f = join(dir, `${tsid}.xml`);
      assert.ok(existsSync(f), tsid);
      assert.match(readFileSync(f, 'utf8'), /<bool id="no_status_bubbles">true<\/bool>/, tsid);
    }
  });

  it('draws at the client\'s size: a 26 px circle, opened to fit "Feed?"', () => {
    assert.equal(tendBubbleWidth(0, false), TEND_BUBBLE.radius * 2);
    assert.equal(tendBubbleWidth(30, true), 28 + 30 + 7);
  });
});

describe('tend bubbles: touch (the 2011 rule, Austin 2026-11-29)', () => {
  it('shows the nearest on-screen one of each class that has a bubble (LocationRenderer.as 1201-1227)', () => {
    const b = { verb: 'pet' };
    const rows = [
      { classId: 'trant_bean', x: 900, y: 0, bubble: b, id: 'far bean' },
      { classId: 'trant_bean', x: 120, y: 0, bubble: b, id: 'near bean' },
      { classId: 'trant_bean', x: 20, y: 0, bubble: null, id: 'nearest bean, tended' },
      { classId: 'npc_piggy', x: -300, y: 0, bubble: { verb: 'feed' }, id: 'piggy' },
      { classId: 'npc_piggy', x: 10, y: 0, bubble: { verb: 'feed' }, onScreen: false, id: 'piggy off screen' },
    ];
    assert.deepEqual(nearestTendPerClass(rows, { x: 0, y: 0 }).map((r) => r.id).sort(), ['near bean', 'piggy']);
  });

  it('touch is a phone or a screen that cannot hover; the mouse keeps the 2012 rule', () => {
    assert.equal(touchTendMode({ phone: true }), true);
    assert.equal(touchTendMode({ hoverNone: true }), true);
    assert.equal(touchTendMode({}), false);
    assert.equal(touchTendMode({ phone: true, forced: '0' }), false);
    assert.equal(touchTendMode({ forced: '1' }), true);
  });

  it('#2152: a finger may press 52 screen px round a bubble, at any zoom, and only a little under its point', () => {
    for (const px of [0.6, 0.8, 1, 1.4]) {
      const w = tendBubbleWidth();
      const h = TEND_BUBBLE.pointyY + TEND_BUBBLE.pointyWidth / 2;
      const b = tendTouchBox(w, h, px);
      assert.ok(b.w * px >= TEND_TOUCH.min - 0.01 && b.h * px >= TEND_TOUCH.min - 0.01, `${px}: ${b.w * px} x ${b.h * px}`);
      assert.ok(Math.abs(b.x + b.w / 2 - w / 2) < 0.01, 'centred on the bubble');
      assert.ok(Math.abs((b.y + b.h - h) * px - TEND_TOUCH.below) < 0.01, 'the animal under it can still be pressed');
    }
    const wide = tendTouchBox(80, 28, 1);
    assert.equal(wide.w, 80, 'an open pill is wide enough already');
    const src = readFileSync(join(root, 'public/js/features/tend-bubbles-feature.js'), 'utf8');
    assert.match(src, /touchArea\(engine, e, touch\)/);
  });

  it('is in the inventions register with its ruling', () => {
    const inv = JSON.parse(readFileSync(join(root, 'tools/inventions/inventions.json'), 'utf8'));
    const e = inv.entries.find((x) => x.id === 'tend-bubbles-touch');
    assert.equal(e?.ruling, 'Austin 2026-11-29');
  });
});

describe('tend bubbles: art and wiring', () => {
  it('ships the client\'s four action icons at their own size, listed with their source in the Classic art manifest', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'tools/classic-art/manifest.json'), 'utf8'));
    for (const [verb, icon] of Object.entries(TEND_ACTION_ICONS)) {
      assert.ok(existsSync(join(pub, icon.url)), `${verb}: ${icon.url}`);
      assert.ok(manifest.reuse.some((r) => r.path === icon.url && r.src === icon.src), `${verb} in classic-art reuse`);
    }
  });

  it('the feature is registered, and the engine tells it what the mouse is on and who is talking', () => {
    const index = readFileSync(join(pub, 'js/features/index.js'), 'utf8');
    assert.ok(/from '\.\/tend-bubbles-feature\.js(\?v=[0-9a-f]+)?'; FEATURES\.push\(tendBubblesFeature\)/.test(index));
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    assert.ok(game.includes('hoverInfo: () => ({ target: hoverTarget, pointer: hoverByPointer })'));
    assert.ok(game.includes('speakingOver: (target)'));
  });
});

describe('tend bubbles: every item icon a bubble draws exists', () => {
  // Austin 2026-11-30: a Chicken's Squeeze bubble drew empty; it asked for assets/sprites/icons/grain.png, and the
  // item icons are .webp (inventory.js itemIcon). Every item class a status row names must have its icon file.
  it('the feature takes the one icon path, and each named item icon is on disk', () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const feature = readFileSync(join(root, 'public/js/features/tend-bubbles-feature.js'), 'utf8');
    assert.match(feature, /return b\.itemClass \? itemIcon\(b\.itemClass\) : '';/);
    assert.doesNotMatch(feature, /icons\/\$\{b\.itemClass\}\.png/);
    const status = readFileSync(join(root, 'public/js/tend-status.js'), 'utf8');
    const named = [...status.matchAll(/row\((?:[^,()]+), '([a-z_0-9]+)'\)/g)].map((m) => m[1]);
    assert.ok(named.length >= 4, `item icons named: ${named.join(', ')}`);
    for (const cls of new Set(named)) assert.ok(existsSync(join(root, `public/assets/sprites/icons/${cls}.webp`)), `${cls}.webp`);
  });
});

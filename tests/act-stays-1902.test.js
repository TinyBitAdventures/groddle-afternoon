/**
 * #1902: online a verb is asked of the server and runs on its answer. Act / Enter pressed before the
 * answer must stay on the Piggy being petted, never go to the Dirt Pile behind it, and a late answer
 * must not take Act back from what was used since. Runs game.js's own functions (cut from the source)
 * against stubs. Run: node --test tests/act-stays-1902.test.js
 */
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PUB = join(import.meta.dirname, '../public');
const chooserMod = await import(`${PUB}/js/enter-chooser.js`);
const src = readFileSync(`${PUB}/game.js`, 'utf8');
const fn = (name) => { const at = src.indexOf(`\nfunction ${name}(`); assert.ok(at > 0, name); return src.slice(at, src.indexOf('\n}\n', at) + 3); };
// runVerbFinish: its real head (override, feature verb), then its real last step for a core verb.
const full = fn('runVerbFinish');
const cut = full.indexOf("  if (target?.classId === 'pc_local')");
assert.ok(cut > 0 && full.includes('if (!result.remove) rememberInteractionTarget(target);'));
const finish = `${full.slice(0, cut)}\n  rememberInteractionTarget(target);\n}\n`;

function world() {
  const w = { now: 1e6, opened: [], player: 0, waiting: [], granted: null };
  const make = new Function('w', 'C', `
    const Date = { now: () => w.now };
    const { buildEnterChoices, planEnter, onlyInspectOpen, nextRecentInspectAttempts, shouldYieldRecentToChooser } = C;
    const app = { canvas: { dataset: {} } }; const engine = {}; const ENTER_CHOOSER_OFF = false;
    let recentInteractionTarget = null, recentInteractionUntil = 0, recentInspectAttempts = 0, pendingInteractionVerbId = '', recentInteractionAt = 0, lastInteractionTarget = null;
    const isGardenThing = (t) => /^garden_/.test(t.classId);
    const interactionAskedAt = new WeakMap();
    let hoverTarget = null, currentAction = null, gardenTend = null;
    const legalizeRealTarget = () => null, handleLegalizeTarget = () => {}, playFeatureVerbSound = () => {};
    const streetMoving = () => false, enterHeldBy = () => null, setCanvasData = () => {}, toast = () => {};
    const isOneClickDoor = () => false, isModelHomeDoor = () => false, oneClickChoice = () => null, startGardenTend = () => false, enterSignpost = () => {};
    const clearHoverGlow = () => { hoverTarget = null; };
    // Online: a verb is asked first (yard-verbs-mp askYard / street-objects ask: true), and run again on the yes.
    const features = {
      query: (k, t, v) => (k === 'runVerbOverride' && w.online && w.granted !== t ? (w.waiting.push([t, v]), true) : undefined),
      runVerb: (t) => t.classId === 'dirt_pile',
    };
    const dist = (t) => Math.max(0, Math.abs(t.sprite.x - w.player) - t.half);
    const withinReach = (t, d) => dist(t) < d;
    const enterChoicesHere = () => buildEnterChoices({ near: w.things.filter((t) => dist(t) < 100).map((t) => ({ target: t, distance: dist(t) })) });
    const nearestInteractable = () => w.things[0];
    const menuVerbsFor = (t) => [{ id: 'talk_to', enabled: true }, { id: t.classId === 'dirt_pile' ? 'dig' : 'pet', enabled: true }];
    const openVerbMenu = (t) => w.opened.push(t.classId);
    const enterChooserUi = () => ({ open: (c, o) => { w.opened.push('chooser:' + c.map((x) => x.classId).join(',')); w.lit = c[C.chooserStartIndex(c, [], o)].classId; } });
    ${fn('recentTargetHere')} ${fn('rememberInteractionTarget')} ${finish} ${fn('openEnterChoice')} ${fn('openMenuOrDoor')} ${fn('tryOpenNearestMenu')} ${fn('forgetInteractionFocus')}
    return {
      act: () => { tryOpenNearestMenu(); return w.opened.at(-1); },
      pick: (t) => openEnterChoice({ kind: 'item', target: t, open: t, classId: t.classId }),
      verb: (t, v) => { hoverTarget = null; runVerbFinish(t, v); },
      answer: () => { const [t, v] = w.waiting.shift(); w.granted = t; runVerbFinish(t, v); w.granted = null; },
      walk: () => forgetInteractionFocus(),
      hover: (t) => { recentInteractionTarget = null; recentInteractionUntil = 0; hoverTarget = t; },
    };`);
  const thing = (classId, x, half) => ({ classId, label: classId, sprite: { x, destroyed: false }, half });
  w.pig = thing('npc_piggy', 20, 40); w.dirt = thing('dirt_pile', 10, 70);
  w.things = [w.pig, w.dirt];
  return Object.assign(w, make(w, chooserMod));
}

it('control: nibble answered, Act within 6 s and in reach opens the Piggy', () => {
  const w = world(); w.pick(w.pig); w.verb(w.pig, 'pet'); w.now += 3000;
  assert.equal(w.act(), 'npc_piggy');
});
it('control: the Piggy walks 150 px off, still in 160: Act keeps it', () => {
  const w = world(); w.verb(w.pig, 'pet'); w.pig.sprite.x += 150;
  assert.equal(w.act(), 'npc_piggy');
});
it('A: online, Act before the answer to Pet opens the Piggy (not the Dirt Pile dug before it)', () => {
  const w = world(); w.online = true;
  w.verb(w.dirt, 'dig'); w.answer();            // a dig, remembered
  w.now += 1500; w.pick(w.pig);                 // the Piggy tapped or chosen
  w.now += 900; w.verb(w.pig, 'pet');           // its bar ends: asked
  w.now += 200;
  assert.equal(w.act(), 'npc_piggy');
});
it('B: online, Act before the answer to Pet, nothing dug before', () => {
  const w = world(); w.online = true; w.pick(w.pig); w.verb(w.pig, 'pet'); w.now += 200;
  assert.equal(w.act(), 'npc_piggy');
});
it('C: a late dig answer does not take Act back from the Piggy used since', () => {
  const w = world(); w.online = true; w.verb(w.dirt, 'dig'); w.now += 300; w.pick(w.pig); w.verb(w.pig, 'pet'); w.now += 100;
  w.answer(); // the dig's
  assert.equal(w.act(), 'npc_piggy');
  w.answer(); // the pet's
  assert.equal(w.act(), 'npc_piggy');
});
it('D: used, answered, then the other thing used and answered: the last one is kept', () => {
  const w = world(); w.online = true; w.verb(w.pig, 'pet'); w.answer(); w.now += 500; w.verb(w.dirt, 'dig'); w.answer();
  assert.equal(w.act(), 'dirt_pile');
});

// I863 (Austin 2026-12-26): "Stay until you walk or tap something else. Picking it in the list counts too."
it('E: picked in the chooser, menu closed with no verb: Act opens the Piggy', () => {
  const w = world(); w.pick(w.pig); w.now += 500;
  assert.equal(w.act(), 'npc_piggy');
});
it('F: a minute after the verb, still standing in reach: Act opens the Piggy', () => {
  const w = world(); w.verb(w.pig, 'pet'); w.now += 60_000;
  assert.equal(w.act(), 'npc_piggy');
});
it('G: after a walk it asks again, with the Piggy lit even when the pile is first', () => {
  const w = world(); w.verb(w.pig, 'pet'); w.walk(); w.things.reverse(); w.pig.sprite.x += 60;
  assert.match(w.act(), /^chooser:/);
  assert.equal(w.lit, 'npc_piggy');
});
it('H: the Piggy gone from the street, or out of reach, is let go', () => {
  const w = world(); w.verb(w.pig, 'pet'); w.pig.sprite.parent = null;
  assert.match(w.act(), /^chooser:/);
  const v = world(); v.verb(v.pig, 'pet'); v.pig.sprite.x += 400; v.things.reverse();
  assert.equal(v.act() === 'npc_piggy', false);
});

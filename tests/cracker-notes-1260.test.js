/**
 * #1260: Glitchmas Cracker jokes and fun facts. Glitch: each is its own item (stackmax 1) whose words
 * its onCreate picks with choose_one (glitchmas_cracker_joke.js 212-226, _factoid.js 212-226); closing
 * its note uses it up for 10 XP (onNoteClose 251-263, 228-242). The remake keeps the words in
 * state.notes, but reading showed the class's first row every time (seasons-feature.js readNote), and a
 * copy with no saved words got one fixed joke for everyone (syncNotes, a fixed rng).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';


// The smallest DOM note-view.js needs; keeps every <h2> (the note's title) it is asked to draw.
const shown = [];
function fakeNode(tag) {
  const n = {
    tag, children: [], parentElement: null, classList: { contains: (c) => (n.className || '').split(' ').includes(c) },
    className: '', style: {}, _text: '',
    setAttribute() {}, addEventListener() {}, removeEventListener() {},
    appendChild(c) { c.parentElement = n; n.children.push(c); return c; },
    removeChild(c) { n.children = n.children.filter((x) => x !== c); c.parentElement = null; },
    set textContent(v) { n._text = v; if (tag === 'h2') shown.push(v); },
    get textContent() { return n._text; },
    set innerHTML(_v) { n.children = []; },
  };
  return n;
}
globalThis.document = {
  head: fakeNode('head'), body: fakeNode('body'),
  createElement: fakeNode, getElementById: () => null,
  addEventListener() {}, removeEventListener() {},
};
globalThis.requestAnimationFrame ||= () => 0;
// seasons-feature takes `const sleepyRng = Math.random` at import, so seed it before the import.
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const seeded = mulberry32(1213);
Math.random = seeded;

const { seasonsFeature } = await import('../public/js/features/seasons-feature.js?v=1856081d');
const { createInventory, addItem, countItem } = await import('../public/js/inventory.js?v=f2b875a0');
const { SEASON_DATA } = await import('../public/js/seasons-data.js?v=b5174bc9');
const { bindToolInventory, copyTags, createToolConditionState } = await import('../public/js/tools.js?v=0bf4588a');

function makeEngine() {
  const inv = createInventory();
  const params = { season: 'glitchmas', seasonautoplay: '1' };
  // R63: each joke's words are on its copy (the game's tool state, bound to the pack).
  const toolState = bindToolInventory(createToolConditionState(), inv);
  return {
    inv, toolState, started: true, param: (k) => params[k] ?? null,
    player: { x: 100, y: 100 },
    interactables: [{ classId: 'npc_piggy', label: 'Piggy', sprite: { x: 120, y: 100, visible: true } }],
    activity: [], pushActivity(l) { this.activity.push(l); }, say() {}, save() {}, setData() {}, achievement() {}, playSound() {},
  };
}

function pull(engine) {
  addItem(engine.inv, 'glitchmas_cracker', 1);
  seasonsFeature.runPackVerb('glitchmas_cracker', 'pull', engine, {}); // a Piggy stands by: grab at once
  seasonsFeature.onTick(16, Date.now() + 10_000, engine); // past popAt (seasonautoplay: 500 ms)
}

describe('#1260 Glitchmas cracker notes', () => {
  it('each joke a player pulls reads as its own joke, not the first one every time', () => {
    const engine = makeEngine();
    seasonsFeature._reset();
    seasonsFeature.restore({}, engine);
    // Pull crackers (seeded) until three jokes are in the pack, as a player would over a few days.
    for (let k = 0; k < 40 && countItem(engine.inv, 'glitchmas_cracker_joke') < 3; k++) pull(engine);
    assert.equal(countItem(engine.inv, 'glitchmas_cracker_joke'), 3, 'three jokes in the pack');
    const kept = copyTags(engine.toolState, 'glitchmas_cracker_joke').map((t) => t?.i);
    assert.equal(new Set(kept).size, 3, `three different jokes were drawn and kept on their copies: ${kept.join(' | ')}`);
    // Read each of the three (the pack passes the copy picked; Glitch read `this`).
    shown.length = 0;
    for (let copy = 0; copy < 3; copy++) seasonsFeature.runPackVerb('glitchmas_cracker_joke', 'read', engine, { copy });
    assert.equal(new Set(shown).size, 3, `reading the three jokes shows three jokes, got: ${shown.join(' | ')}`);
  });

  it('a joke with no saved text (given, traded, mailed, or a lost save row) is not the same fixed joke for everyone', () => {
    const titles = [];
    for (let player = 0; player < 2; player++) {
      const engine = makeEngine();
      seasonsFeature._reset();
      seasonsFeature.restore({}, engine);
      addItem(engine.inv, 'glitchmas_cracker_joke', 1);
      shown.length = 0;
      seasonsFeature.runPackVerb('glitchmas_cracker_joke', 'read', engine, {});
      titles.push(shown.at(-1));
    }
    const fixed = SEASON_DATA.crackerJokes[Math.floor(0.1 * SEASON_DATA.crackerJokes.length)].question;
    assert.notEqual(titles[0], fixed, `syncNotes picks crackerJokes[floor(0.1 * n)] every time: "${fixed}"`);
  });

  it('closing a joke uses it up for 10 XP, with the source\'s words (onNoteClose 251-263)', async () => {
    const { closeNoteView } = await import('../public/js/note-view.js?v=309ed2ae');
    const { CRACKER_READ } = await import('../public/js/seasons.js?v=f56d18d5');
    const engine = makeEngine();
    engine.pc = { xp: 0, imagination: 0 };
    seasonsFeature._reset();
    seasonsFeature.restore({}, engine);
    addItem(engine.inv, 'glitchmas_cracker_joke', 2);
    shown.length = 0;
    seasonsFeature.runPackVerb('glitchmas_cracker_joke', 'read', engine, {});
    const before = copyTags(engine.toolState, 'glitchmas_cracker_joke');
    assert.equal(shown.at(-1), SEASON_DATA.crackerJokes[before[0].i].question, 'the first copy read');
    assert.equal(countItem(engine.inv, 'glitchmas_cracker_joke'), 2, 'reading alone keeps it while its note is open');
    closeNoteView();
    assert.equal(countItem(engine.inv, 'glitchmas_cracker_joke'), 1, 'closing the note used it up');
    assert.equal(engine.pc.xp, 10);
    assert.equal(engine.activity.at(-1), 'The Joke was so funny, so hilarious, so gut-bustingly droll that it fell apart in your hand. Oh well. At least you enjoyed it. You received 10 XP.');
    const left = copyTags(engine.toolState, 'glitchmas_cracker_joke');
    assert.equal(left.length, 1);
    assert.deepEqual(left, [before[1]], 'the one read is the one gone');
    assert.equal(CRACKER_READ.glitchmas_cracker_factoid, 'That Fun Fact was so astonishingly mind-blowing that it disintegrated in your hand. Oh, well.  At least you learned something.');
    closeNoteView();
    assert.equal(engine.pc.xp, 10, 'a second close of nothing open gives nothing');
  });
  it('a fun fact falls apart too', async () => {
    const { closeNoteView } = await import('../public/js/note-view.js?v=309ed2ae');
    const engine = makeEngine();
    engine.pc = { xp: 5, imagination: 0 };
    seasonsFeature._reset();
    seasonsFeature.restore({}, engine);
    addItem(engine.inv, 'glitchmas_cracker_factoid', 1);
    seasonsFeature.runPackVerb('glitchmas_cracker_factoid', 'read', engine, {});
    closeNoteView();
    assert.equal(countItem(engine.inv, 'glitchmas_cracker_factoid'), 0);
    assert.equal(engine.pc.xp, 15);
    assert.match(engine.activity.at(-1), /^That Fun Fact was so astonishingly mind-blowing .* You received 10 XP\.$/);
  });
});


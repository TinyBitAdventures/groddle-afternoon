/**
 * Report #1861 (I842): on a Note Pole at home its owner could not write on the posted note, nor take it
 * off without posting another. Glitch's read opened the note_view writable for the owner (items/note_pole.js
 * readHelper 419-465, onInputBoxResponse 325-352: a working Quill, Penpersonship, words of your own), and
 * its flip (90-122, dev builds) turned the pole round (dir; LocationItemstackView.as _faceLeft). Taking the
 * note back into the pack and a row of its own for the writing are ours.
 *
 * The real session (home-street-mp-feature, homes-feature's street, street-furniture's notes) on a fake Pixi.
 * Run: node --test tests/note-pole-owner-1861.test.js
 */
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { ITEM_CATALOG, addItem, countItem } from '../public/js/inventory.js?v=f2b875a0';
import { bindToolInventory, copyTags, createToolConditionState, setCopyTag } from '../public/js/tools.js?v=0ee68ad3';
import { PACK_CAPACITY } from '../public/js/pack-slots.js?v=6fbee0de';
import { carriedFromPole, normalizeHomeStreetSlice, normalizePole, poleConfig, poleNoteFrom, poleVerbs } from '../public/js/home-street-mp.js?v=2f7dab34';
import { carriedNoteList, giveCarriedNote, streetFurnitureFeature } from '../public/js/features/street-furniture-feature.js?v=a6fae2a5';
import { homeStreetMpFeature } from '../public/js/features/home-street-mp-feature.js?v=2024f5e9';
import { homesFeature } from '../public/js/features/homes-feature.js?v=b7fa9577';
import { visitSceneTsid } from '../public/js/neighbours-mp.js?v=53e34a24';
import { sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';
import { Display, FakeEl, fakePixi } from './fake-scene.js';

const ME = { id: 1, name: 'Bo' };
const ADA = { id: 7, name: 'Ada' };
const SNAP = 'https://groddleafternoon.com/players/ada/snaps/12/';
const MINE = { title: 'Welcome <3', body: `I <3 you, and 2 > 1.\nLook: ${SNAP}`, lastEditor: 'player', lastEdited: 1700000000 };
const ADAS = { title: 'Map', body: 'Go left.', lastEditor: 'player:7', authorName: 'Ada', lastEdited: 1690000000 };
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
/** What a note is, without its place in the pack. */
const words = ({ title, body, lastEditor, authorName, lastEdited, copiedBy, copierName }) => ({ title, body, lastEditor, authorName, lastEdited, copiedBy, copierName });

describe('the rules (js/home-street-mp.js)', () => {
  it('a posted note goes back as it came: title, words, writer, time and copier', () => {
    const me = ME;
    for (const n of [
      MINE,
      ADAS,
      { ...ADAS, copiedBy: 'player' },
      { ...ADAS, copiedBy: 'player:9', copierName: 'Cy' },
      { title: '', body: 'No title, no writer.', lastEditor: null, lastEdited: 0 },
    ]) {
      const saved = JSON.parse(JSON.stringify({ poles: [{ id: 1, room: 'street', rx: 0, cfg: {}, note: poleNoteFrom(n, { me }) }] }));
      const back = carriedFromPole(normalizeHomeStreetSlice(saved).poles[0].note, ME.id);
      assert.deepEqual(words(back), words(n), n.title || 'no title');
    }
    assert.equal(poleNoteFrom({ title: ' ', body: '' }, { me }), null, 'no blank note on a pole');
    // A visitor's game reads the same words: they are drawn as text.
    assert.equal(normalizePole({ id: 1, rx: 0, note: { title: '<b>Hi</b>', body: 'I <3 <i>x</i>' } }).note.body, 'I <3 <i>x</i>');
  });

  it('flip is kept only while it is on, beside the other settings', () => {
    assert.deepEqual(poleConfig({ size: 'Short', pole: 2, sign: 3 }), { size: 'Short', pole: '2', sign: '3' });
    assert.deepEqual(poleConfig({ size: 'Short', pole: 2, sign: 3, flip: true }), { size: 'Short', pole: '2', sign: '3', flip: true });
    assert.equal('flip' in poleConfig({ flip: 'yes' }), false);
  });

  it('the owner gets edit, take and flip; a visitor none of them', () => {
    const own = poleVerbs({ owner: true, hasNote: true, notes: 1 });
    assert.deepEqual(own.map((v) => v.id), ['pole_read', 'pole_edit', 'pole_take', 'pole_post', 'pole_customize', 'pole_flip', 'pole_pickup']);
    assert.ok(own.every((v) => v.enabled));
    const off = poleVerbs({ owner: true, hasNote: true, noteFull: 'Your inventory is full!', editWhy: 'You need a working quill.' });
    assert.deepEqual(off.filter((v) => !v.enabled).map((v) => [v.id, v.reason]).slice(0, 2), [['pole_edit', 'You need a working quill.'], ['pole_take', 'Your inventory is full!']]);
    assert.deepEqual(poleVerbs({ owner: false, hasNote: true }).map((v) => v.id), ['pole_read']);
  });

  it('the site tells visitors a pole is flipped (HomeStreet::poles)', { skip: skipWithoutSite || phpSkip() }, () => {
    const code = `foreach (['Economy', 'LedgerMath', 'WordFilter', 'HomeSignpost', 'HomeStreet'] as $c) require ${JSON.stringify(sitePath('src'))} . "/$c.php";
      echo json_encode(array_column(\\Groddle\\Minn\\HomeStreet::poles(json_decode(json_encode(['systems' => ['features' => ['home-street-mp' => ['poles' => [
        ['id' => 1, 'rx' => 1, 'cfg' => ['flip' => true]], ['id' => 2, 'rx' => 1, 'cfg' => ['flip' => 'x']], ['id' => 3, 'rx' => 1]]]]]]))), 'cfg'));`;
    const got = JSON.parse(execFileSync(PHP, ['-r', code], { encoding: 'utf8' }));
    assert.deepEqual(got, [{ size: 'Tall', pole: '1', sign: '1', flip: true }, { size: 'Tall', pole: '1', sign: '1' }, { size: 'Tall', pole: '1', sign: '1' }]);
  });
});

describe('on the pole at home (features/home-street-mp-feature.js)', () => {
  const saved = {};
  let engine;
  let home;
  let session;
  let log;
  let body;
  let shade;

  const card = () => body.all().filter((e) => e.attrs.className === undefined);
  const find = (tag, text) => card().find((e) => e.tagName === tag && (text == null || e.textContent === text));
  const pole = () => session.slice.poles[0];
  const run = (id) => session.act('pole', id);
  const uses = () => engine.toolState.condition?.quill?.uses ?? 0;

  before(async () => {
    for (const k of ['document', 'fetch', 'groddleHomeStreet', 'GRODDLE_MP_BOOT', 'PIXI', 'requestAnimationFrame']) saved[k] = globalThis[k];
    body = new FakeEl('body');
    body.removeChild = (n) => { body.children = body.children.filter((c) => c !== n); };
    body.appendChild = (n) => { body.children.push(n); n.parentElement = body; return n; };
    globalThis.requestAnimationFrame = (fn) => { fn(); return 0; };
    globalThis.document = { baseURI: 'https://groddle.localhost/', createElement: (t) => new FakeEl(t), createTextNode: (t) => ({ text: t }), head: new FakeEl('head'), body, getElementById: () => null, querySelector: () => null, addEventListener() {}, removeEventListener() {} };
    globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
    globalThis.PIXI = fakePixi;
    globalThis.fetch = async (url) => {
      const path = String(url).replace('https://groddle.localhost/wp-json/groddle/v1/', '');
      let out = {};
      if (path === `homes/${ME.id}/street`) out = { signpost: [], poles: [], restores: [] };
      if (path === `homes/${ADA.id}/street`) out = { signpost: [], restores: [], sales: [], poles: [{ id: 4, room: 'street', rx: 10, cfg: { size: 'Tall', pole: '1', sign: '1', flip: true }, note: { title: 'Hi', body: 'There', by: ADA, at: 5 } }] };
      return { status: 200, ok: true, headers: { get: () => null }, json: async () => out };
    };
    const client = { state: 'online', me: ME, on: () => () => {}, sent: [], send(...a) { this.sent.push(a); return true; } };
    home = { inHome: false, room: 'street', style: 'meadow' };
    const entityLayer = new Display();
    engine = {
      mode: 'multiplayer', started: true, PIXI: fakePixi, entityLayer, streetTsid: 'GLI32N0F1UD114O', player: { x: 100, y: 870 },
      inv: {}, toolState: null, learnedSkills: ['penmanship_1'], pc: { name: ME.name }, interactables: [], saves: 0, client,
      query: (hook) => (hook === 'realtimeClient' ? client : null),
      param: () => null, homeContext: () => home, setData() {}, playSound() {}, refreshPack() {}, updateHud() {}, achievement() {},
      toast(t) { log.push(t); }, pushActivity(t) { log.push(typeof t === 'string' ? t : t?.base); },
      save() { this.saves += 1; },
      // game.js register and unregisterTarget: the sprite goes with its target.
      register(t) { this.interactables.push(t); return t; },
      unregister(t) { this.interactables = this.interactables.filter((x) => x !== t); if (!t.sprite.destroyed) t.sprite.destroy(); },
      clear() {
        for (const s of [...entityLayer.children]) entityLayer.removeChild(s);
        homesFeature.onStreetClear(engine);
        homeStreetMpFeature.onStreetClear(engine);
      },
    };
    log = [];
    homeStreetMpFeature.onTick(16, 1, engine);
    session = globalThis.groddleHomeStreet;
    shade = body.all().find((e) => 'data-hs-shade' in e.attrs);
    engine.clear();
    home = { inHome: true, room: 'street', style: 'meadow' };
    homesFeature.homeScene('street', engine).spawnTargets();
    engine.streetTsid = 'RH_HOME_EXT';
    homeStreetMpFeature.onTick(16, 1000, engine);
    await wait(5);
    homeStreetMpFeature.onTick(16, 2000, engine);
  });

  after(() => {
    streetFurnitureFeature.restore({});
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });

  beforeEach(() => {
    streetFurnitureFeature.restore({});
    log = [];
    engine.inv = {};
    engine.toolState = createToolConditionState();
    bindToolInventory(engine.toolState, engine.inv);
    addItem(engine.inv, 'quill', 1);
    addItem(engine.inv, 'note_pole', 1);
    session.slice.poles = [];
    body.children = [];
    session.placePole();
  });

  /** The real way up: a carried note, posted. */
  function post(note) {
    giveCarriedNote(engine, note);
    run('pole_post');
    assert.equal(countItem(engine.inv, 'note'), 0);
  }

  it('take note: the very note comes back, once, and the pole stays', () => {
    for (const n of [MINE, ADAS, { ...ADAS, copiedBy: 'player' }]) {
      post(n);
      run('pole_take');
      assert.equal(pole().note, null);
      assert.equal(countItem(engine.inv, 'note'), 1);
      const [back] = carriedNoteList(engine);
      assert.deepEqual(words(back), { authorName: undefined, copiedBy: undefined, copierName: undefined, ...n });
      run('pole_take');
      assert.equal(countItem(engine.inv, 'note'), 1, 'nothing more to take');
      assert.deepEqual(run(), ['pole_read!', 'pole_post', 'pole_customize', 'pole_flip', 'pole_pickup']);
      streetFurnitureFeature.restore({});
      engine.inv.note = 0;
    }
  });

  it('a full pack refuses the take and the note stays up', () => {
    post(MINE);
    const before = structuredClone(pole().note);
    const filler = Object.keys(ITEM_CATALOG).filter((c) => !['note', 'quill', 'note_pole'].includes(c) && !/^(bag_|furniture_)/.test(c));
    for (let i = 0; i < PACK_CAPACITY; i += 1) addItem(engine.inv, filler[i], 1);
    assert.ok(run().includes('pole_take!'), 'greyed');
    log = [];
    run('pole_take');
    assert.deepEqual(pole().note, before);
    assert.equal(countItem(engine.inv, 'note'), 0);
    assert.match(log[0], /full/);
  });

  it('picking the pole up brings the note back with its writer, never as mine', () => {
    post(ADAS);
    run('pole_pickup');
    assert.equal(session.slice.poles.length, 0);
    assert.equal(countItem(engine.inv, 'note_pole'), 1);
    assert.deepEqual(words(carriedNoteList(engine)[0]), { ...ADAS, copiedBy: undefined, copierName: undefined });
  });

  it('edit note: my words change on the pole, one use of the Quill, and nothing enters the pack', () => {
    post(MINE);
    const was = uses();
    run('pole_edit');
    const title = find('INPUT');
    const text = find('TEXTAREA');
    assert.equal(title.value, MINE.title);
    assert.equal(text.value, MINE.body);
    title.value = 'Welcome in';
    text.value = `Wipe your feet.\n${SNAP}`;
    find('FORM').fire('submit');
    assert.equal(pole().note.title, 'Welcome in');
    assert.equal(pole().note.body, `Wipe your feet.\n${SNAP}`);
    assert.deepEqual(pole().note.by, ME);
    assert.equal(uses(), was + 1);
    assert.equal(countItem(engine.inv, 'note'), 0);
    assert.ok(body.children.length === 0, 'the window closed');
  });

  it('a note left with no title and no words is refused, and the Quill is not used', () => {
    post(MINE);
    const was = uses();
    run('pole_edit');
    find('INPUT').value = ' ';
    find('TEXTAREA').value = '';
    find('FORM').fire('submit');
    assert.equal(pole().note.body, MINE.body);
    assert.equal(uses(), was);
    assert.ok(card().some((e) => e.textContent === 'Give the note a title or some words, or take it off the pole.'));
  });

  it('read opens it writable too, as Glitch did; somebody else\'s words are read only', () => {
    post(MINE);
    run('pole_read');
    assert.ok(find('BUTTON', 'Write on it'));
    body.children = [];
    run('pole_take');
    streetFurnitureFeature.restore({});
    engine.inv.note = 0;
    post(ADAS);
    assert.ok(run().includes('pole_edit!'));
    run('pole_read');
    assert.equal(find('BUTTON', 'Write on it'), undefined);
    run('pole_edit');
    assert.equal(log.at(-1), 'This is not your note.');
    assert.equal(find('FORM'), undefined);
  });

  // —— #1861: the look stays on the pole (instanceProps size, pole, sign and dir on the item) ——
  const LOOK = { size: 'Short', pole: '4', sign: '7', flip: true };
  const placeCopy = (copy) => homeStreetMpFeature.runPackVerb('note_pole', 'place_note_pole', engine, { copy });
  const looks = () => copyTags(engine.toolState, 'note_pole');

  it('a pole picked up and set down again looks as it did, and so does one saved in between', () => {
    pole().cfg = { ...LOOK };
    run('pole_pickup');
    assert.deepEqual(looks(), [LOOK]);
    assert.deepEqual(homeStreetMpFeature.itemDisplayName('note_pole', 0, engine), { label: 'Note Pole', kind: 'Short · Pole 4 · Sign 7 · Flipped', one: true });
    // The page saves and loads (js/tools.js condition, beside the pack's counts).
    engine.toolState = createToolConditionState(JSON.parse(JSON.stringify(engine.toolState)));
    bindToolInventory(engine.toolState, engine.inv);
    session.placePole();
    assert.deepEqual(pole().cfg, LOOK);
    assert.equal(countItem(engine.inv, 'note_pole'), 0);
    assert.deepEqual(looks(), []);
  });

  it('two poles with their own looks, and a plain one, stay three: the one picked is the one set down', () => {
    pole().cfg = { ...LOOK };
    run('pole_pickup');
    addItem(engine.inv, 'note_pole', 1);
    session.placePole(1);
    assert.deepEqual(pole().cfg, { size: 'Tall', pole: '1', sign: '1' }, 'a new pole has the look of a new pole');
    pole().cfg = { size: 'Medium', pole: '2', sign: '1' };
    run('pole_pickup');
    addItem(engine.inv, 'note_pole', 1);
    assert.deepEqual(looks(), [LOOK, { size: 'Medium', pole: '2', sign: '1' }, null]);
    assert.equal(homeStreetMpFeature.itemDisplayName('note_pole', 2, engine), null, 'a plain pole keeps its plain name');
    placeCopy(1);
    assert.equal(pole().cfg.size, 'Medium');
    assert.deepEqual(looks(), [LOOK, null]);
    placeCopy(0);
    assert.deepEqual(session.slice.poles[1].cfg, LOOK);
    assert.deepEqual(looks(), [null]);
  });

  it('an unknown look is a plain pole, never another thing; a pack from before looks has plain poles', () => {
    run('pole_pickup');
    setCopyTag(engine.toolState, 'note_pole', 0, { size: 'Huge', pole: '99', sign: { x: 1 }, flip: 'yes', cls: 'cubimal' });
    placeCopy(0);
    assert.deepEqual(pole().cfg, { size: 'Tall', pole: '10', sign: '1' });
    engine.toolState = createToolConditionState({});
    engine.inv.note_pole = 2;
    bindToolInventory(engine.toolState, engine.inv);
    assert.deepEqual(looks(), [null, null]);
    placeCopy(1);
    assert.deepEqual(session.slice.poles[1].cfg, { size: 'Tall', pole: '1', sign: '1' });
    assert.equal(countItem(engine.inv, 'note_pole'), 1);
  });

  it('flip turns the wood and the paper, keeps the note, survives customize and a reload, and turns back', () => {
    post(MINE);
    const sprite = () => engine.interactables.find((t) => t.classId === 'mp_note_pole').sprite;
    assert.equal(sprite().scale.x, 1);
    run('pole_flip');
    assert.equal(sprite().scale.x, -1);
    assert.equal(pole().note.body, MINE.body);
    const again = normalizeHomeStreetSlice(JSON.parse(JSON.stringify(homeStreetMpFeature.save())));
    assert.equal(again.poles[0].cfg.flip, true);
    assert.equal(again.poles[0].note.body, MINE.body, 'a "<3" survives the save');
    run('pole_customize');
    const [, , size] = shade.all().filter((e) => e.tagName === 'SELECT');
    size.value = 'Short';
    shade.all().find((e) => e.tagName === 'BUTTON' && e.textContent === 'Save').fire('click');
    assert.equal(pole().cfg.size, 'Short');
    assert.equal(pole().cfg.flip, true, 'Customize leaves the flip');
    run('pole_flip');
    assert.equal('flip' in pole().cfg, false);
    assert.equal(sprite().scale.x, 1);
  });

  it('#1581: a menu open on the pole keeps its target when the pole is drawn again', () => {
    post(MINE);
    const target = engine.interactables.find((t) => t.classId === 'mp_note_pole');
    run('pole_flip');
    assert.equal(target.sprite.destroyed, false);
    assert.ok(engine.interactables.includes(target));
    assert.equal(engine.interactables.filter((t) => t.classId === 'mp_note_pole').length, 1);
  });

  it('a visitor sees it flipped and can only read it', async () => {
    engine.clear();
    home = { inHome: false, room: 'street', style: 'meadow' };
    engine.streetTsid = visitSceneTsid(ADA.id, 'street');
    const view = { owner: ADA, home: { owned: true, style: 'meadow' }, homes: { decor: { placed: [] }, cult: { items: [] } }, key: false, pass: '', random: false, butler: null };
    homeStreetMpFeature.homeStreetVisit({ owner: ADA.id, name: ADA.name, room: 'street', key: false, view, spots: {} }, engine);
    await wait(5);
    assert.deepEqual(run(), ['pole_read']);
    assert.equal(engine.interactables.filter((t) => t.classId === 'mp_note_pole').at(-1).sprite.scale.x, -1);
    for (const v of ['pole_edit', 'pole_take', 'pole_flip']) run(v);
    assert.equal(countItem(engine.inv, 'note'), 0);
    run('pole_read');
    assert.equal(find('BUTTON', 'Write on it'), undefined);
    assert.equal(find('FORM'), undefined);
  });
});

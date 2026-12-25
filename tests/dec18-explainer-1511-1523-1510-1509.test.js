/**
 * Focused verification for Dec 18 explainer items:
 *  - #1511 Paid Furniture Style Unlocks Wording (Option A: per-piece ownership + clear copy)
 *  - #1523 Tester Lab Tier 1 & 2 Keepsake Descriptions (Option B: playful 2012 rock stand-in note)
 *  - #1510 Greying, Silver-Streaked & "Cinnamon Sugar" Hair Colors (Option A: curated dual-tone swatches)
 *  - #1509 Preloaded Party Hall Refreshments (Option A: festive spread + exploit-safe on-the-spot consumption)
 */
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  UPGRADE_TEXT,
  applyUpgrade,
  listUpgrades,
  pieceOwns,
} from '../public/js/furniture-upgrades.js?v=5b10dd31';
import {
  closeUpgradePicker,
  openUpgradePicker,
} from '../public/js/furniture-upgrade-picker.js?v=4d018311';
import { stylesSection } from '../tools/catalog/styles.mjs';
import { GUIDES } from '../tools/encyclopedia/guides.mjs';

import { TESTER_LAB_KEEPSAKE_META } from '../public/js/tester-lab.js?v=2c033b96';
import '../public/js/features/tester-lab-feature.js?v=42e3a469';
import { ITEM_CATALOG } from '../public/js/inventory.js?v=f2b875a0';
import { itemInfoCard } from '../public/js/item-info.js?v=a03b5522';

import {
  HAIR_AGE_ROWS,
  STREAKED_HAIR_PALETTE,
  colourDistance,
  expandCatalog,
  hairPaletteEntry,
  hairSwatchBackground,
  lookKey,
  normalizeVectorFields,
  randomVectorFields,
  resolveLook,
  slotColour,
} from '../public/js/avatar-looks.js?v=6dbb14ca';
import { lookMatrices } from '../public/js/avatar-rig.js?v=e0a74256';
import { normalizeAppearance } from '../public/js/character-builder.js?v=7ac27273';
import { applyFaceLook, extractFaceLook } from '../public/js/clothing-sets.js?v=2e44cc99';
import { tileJob } from '../public/js/avatar-tiles.js?v=fb7e4b62';

import {
  EVENT_HALL_TSID,
  EVENT_PIECES,
  EVENT_REFRESHMENT_MAX_SERVINGS,
  EVENT_STYLE_MAP,
  HOST_EVENT_TEXT,
  consumeEventRefreshment,
  isRefreshmentPiece,
  mayEnjoyRefreshment,
  normalizeEventDecor,
  validateEventPlan,
} from '../public/js/host-event.js?v=00122777';
import { hostEventFeature } from '../public/js/features/host-event-feature.js?v=3175d376';
import { page } from './social-fake-dom.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const read = (p) => readFileSync(join(root, p), 'utf8');
const DASH = /[—–]/;

function makeFakePixi() {
  class FakeObj {
    constructor() {
      this.children = [];
      this.parent = null;
      this.listeners = {};
      this.x = 0;
      this.y = 0;
      this.zIndex = 0;
      this.alpha = 1;
      this.visible = true;
      this.rotation = 0;
      this.width = 0;
      this.height = 0;
      this.anchor = { set() {} };
      this.scale = { set() {} };
    }
    addChild(...kids) {
      for (const k of kids) { k.parent = this; this.children.push(k); }
      return this;
    }
    addChildAt(k, i) { k.parent = this; this.children.splice(i, 0, k); return k; }
    removeChild(k) { this.children = this.children.filter((c) => c !== k); k.parent = null; }
    destroy() {}
    on(ev, fn) { (this.listeners[ev] ||= []).push(fn); }
    rect() { return this; }
    roundRect() { return this; }
    circle() { return this; }
    ellipse() { return this; }
    fill() { return this; }
    stroke() { return this; }
  }
  class FakeTexture {
    constructor(opts = {}) { Object.assign(this, opts); this.width = 64; this.height = 64; }
    on() {}
  }
  FakeTexture.EMPTY = new FakeTexture();
  FakeTexture.from = () => new FakeTexture();
  class FakeImageSource {
    constructor(opts = {}) { Object.assign(this, opts); }
    update() {}
  }
  return {
    Container: FakeObj,
    Graphics: FakeObj,
    Sprite: FakeObj,
    Text: FakeObj,
    Texture: FakeTexture,
    ImageSource: FakeImageSource,
    Rectangle: class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  };
}

describe('#1511 Paid Furniture Style Unlocks Wording (Option A)', () => {
  afterEach(() => {
    closeUpgradePicker(false);
    delete globalThis.document;
    delete globalThis.window;
  });

  it('keeps OG per-piece ownership via pieceOwns', () => {
    const chairA = { id: 1, classTsid: 'furniture_chair', upgradeId: '', upgradeHistory: [] };
    const chairB = { id: 2, classTsid: 'furniture_chair', upgradeId: '', upgradeHistory: [] };
    const res = applyUpgrade(chairA, '112', { currants: 30000, baseLabel: 'Chair' });
    assert.equal(res.ok, true);
    assert.equal(pieceOwns(chairA, '112'), true);
    assert.equal(pieceOwns(chairB, '112'), false);
    const listB = listUpgrades(chairB, 'Chair');
    const crabB = listB.find((row) => row.id === '112');
    assert.equal(crabB.owned, false);
    assert.equal(crabB.paid, true);
  });

  it('clarifies per-piece ownership across all encyclopedia & catalog generator sources', () => {
    const esc = (s) => String(s);
    const section = stylesSection('furniture_chair', { p: '../../', esc });
    assert.match(section, /stays yours on that piece\./);
    assert.doesNotMatch(section, DASH);

    assert.match(read('tools/encyclopedia/furniture.mjs'), /A style you buy stays yours on that piece\./);
    assert.match(read('tools/catalog/build.mjs'), /A style bought once stays yours on that piece\./);
    assert.match(read('tools/catalog/styles.mjs'), /A style bought once stays yours on that piece\./);

    const decorateGuide = GUIDES.find((g) => g.slug === 'furnish-and-decorate');
    assert.ok(decorateGuide, 'furnish-and-decorate guide exists');
    const stylesPart = decorateGuide.parts.find((p) => p.h === 'Styles');
    assert.ok(stylesPart.steps.some((s) => /unlocks it on that piece/i.test(s)));
    for (const fact of decorateGuide.facts) {
      assert.equal(fact.ok(), true, `guide fact holds: ${fact.say}`);
    }
  });

  it('shows the per-piece unlock note in the in-game style picker before buying', () => {
    assert.match(UPGRADE_TEXT.pieceNote, /this piece only/i);
    assert.doesNotMatch(UPGRADE_TEXT.pieceNote, DASH);

    const dom = page();
    globalThis.document = dom.doc;
    globalThis.window = { innerWidth: 1024, innerHeight: 768 };

    const chair = { id: 10, classTsid: 'furniture_chair', upgradeId: '', upgradeHistory: [] };
    openUpgradePicker({
      piece: chair,
      baseLabel: 'Chair',
      baseArt: 'assets/sprites/furniture/furniture_chair.webp',
      currants: () => 50000,
    });
    const scopeNote = dom.doc.querySelector('[data-upgrade-scope="1"]');
    assert.ok(scopeNote, 'renders per-piece unlock note when paid styles are listed');
    assert.equal(scopeNote.textContent, UPGRADE_TEXT.pieceNote);
    closeUpgradePicker(false);
  });
});

describe('#1523 Tester Lab Tier 1 & 2 Keepsake Descriptions (Option B)', () => {
  it('keeps rock stand-in art and adds playful 2012 Tiny Speck notes with no em/en-dashes', () => {
    const bp = TESTER_LAB_KEEPSAKE_META.artifact_roll_of_blueprints;
    const gog = TESTER_LAB_KEEPSAKE_META.artifact_goggles;

    assert.equal(bp.icon, 'assets/sprites/icons/artifact_roll_of_blueprints@3x.webp');
    assert.equal(gog.icon, 'assets/sprites/icons/artifact_goggles@3x.webp');

    for (const meta of [bp, gog]) {
      assert.match(meta.desc, /Tiny Speck/i);
      assert.match(meta.desc, /rock stand-in/i);
      assert.match(meta.desc, /2012/);
      assert.doesNotMatch(meta.desc, DASH);
    }

    // Registered in ITEM_CATALOG so pack tooltips & Get Info cards show the playful description.
    for (const id of ['artifact_roll_of_blueprints', 'artifact_goggles']) {
      const entry = ITEM_CATALOG[id];
      assert.ok(entry, `${id} registered in ITEM_CATALOG`);
      assert.equal(entry.desc, TESTER_LAB_KEEPSAKE_META[id].desc);
      assert.equal(entry.sellable, false);
      assert.equal(entry.donatable, false);
      assert.equal(entry.baseCost, 0);
      const card = itemInfoCard(id, { catalog: ITEM_CATALOG, desc: entry.desc, baseCost: entry.baseCost });
      assert.match(card.body, /Tiny Speck.*rock stand-in.*2012/i);
      assert.doesNotMatch(card.body, DASH);
    }

    // Encyclopedia uses.json also carries the 2012 rock stand-in note cleanly.
    const uses = JSON.parse(read('tools/catalog/uses.json'));
    for (const id of ['artifact_roll_of_blueprints', 'artifact_goggles']) {
      assert.match(uses[id].none, /Tiny Speck.*rock stand-in.*2012/i);
      assert.doesNotMatch(uses[id].none, DASH);
    }
  });
});

describe('#1510 Greying, Silver-Streaked & Cinnamon Sugar Hair Colors (Option A)', () => {
  const catalog = expandCatalog(JSON.parse(read('public/assets/avatar/catalog.json')));

  it('defines 6-8 curated dual-tone swatches using native color_1 and color_10 hair channels', () => {
    assert.ok(STREAKED_HAIR_PALETTE.length >= 6 && STREAKED_HAIR_PALETTE.length <= 8);
    const gsjsIds = new Set(catalog.palettes.hair.map((p) => p.id));
    const seen = new Set();

    for (const p of STREAKED_HAIR_PALETTE) {
      assert.ok(Number.isInteger(p.id) && p.id >= 1000, `${p.label} uses safe id >= 1000`);
      assert.ok(!gsjsIds.has(p.id), `${p.label} id does not collide with GSJS palette`);
      assert.ok(!seen.has(p.id), `${p.label} id is unique`);
      seen.add(p.id);
      assert.doesNotMatch(p.label, DASH);

      const c1 = slotColour(p.colors.color_1);
      const c10 = slotColour(p.colors.color_10);
      assert.ok(c1 && c10, `${p.label} resolves both color_1 and color_10`);
      assert.ok(colourDistance(c1, c10) >= 100, `${p.label} has clear base/highlight contrast`);
      assert.match(hairSwatchBackground(p), /^linear-gradient\(135deg,/);
    }

    assert.ok(STREAKED_HAIR_PALETTE.some((p) => /salt and pepper/i.test(p.label)));
    assert.ok(STREAKED_HAIR_PALETTE.some((p) => /cinnamon sugar/i.test(p.label)));
  });

  it('resolves identically through avatar-looks, avatar-rig, character-builder, clothing-sets, and tiles without breaking existing saves', () => {
    const cinnamon = STREAKED_HAIR_PALETTE.find((p) => /cinnamon sugar/i.test(p.label));
    assert.equal(hairPaletteEntry(catalog, cinnamon.id), cinnamon);
    assert.equal(hairPaletteEntry(catalog, 6).id, 6);

    const fields = normalizeVectorFields({ outfit: { hair: 'Buzzcut' }, hairColor: cinnamon.id }, catalog);
    assert.equal(fields.hairColor, cinnamon.id);

    const look = resolveLook(fields, catalog);
    assert.deepEqual(look.colors.hair.color_1, cinnamon.colors.color_1);
    assert.deepEqual(look.colors.hair.color_10, cinnamon.colors.color_10);

    const mats = lookMatrices(look);
    const hairGroups = mats.articles.get('Buzzcut');
    assert.ok(hairGroups?.color_1 && hairGroups?.color_10, 'avatar rig compiles both hair channels');

    const baseLook = resolveLook({ outfit: { hair: 'Buzzcut' }, hairColor: 6 }, catalog);
    assert.notEqual(lookKey(look), lookKey(baseLook));

    // Preserved across character-builder appearance normalization, saved face looks, and tile jobs.
    const app = normalizeAppearance({ bodyStyle: 'vector', vector: fields });
    assert.equal(app.vector.hairColor, cinnamon.id);
    const face = extractFaceLook(fields);
    assert.equal(face.hairColor, cinnamon.id);
    const applied = applyFaceLook({ outfit: { shirt: 'classic_undershirt' }, hairColor: 6 }, face);
    assert.equal(applied.hairColor, cinnamon.id);
    const job = tileJob(fields, 'hair', 'Buzzcut', 'Buzzcut', catalog, 64);
    assert.deepEqual(job.look.colors.hair.color_10, cinnamon.colors.color_10);
  });

  it('does not reshuffle seeded randomVectorFields (NPC looks stay GSJS-only)', () => {
    let s = 42;
    const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
    const gsjsIds = new Set(catalog.palettes.hair.map((p) => p.id));
    for (let i = 0; i < 40; i++) {
      const f = randomVectorFields(catalog, rng);
      assert.ok(gsjsIds.has(f.hairColor), 'randomVectorFields picks GSJS hair ids only');
    }
  });

  it('wires the curated dual-tone row into game.js Hair colour picker', () => {
    const src = read('public/game.js');
    assert.match(src, /HAIR_AGE_ROWS/, '#1637: the rows, each ending on its STREAKED_HAIR_PALETTE swatch');
    assert.match(src, /Greying & silver-streaked/);
    assert.match(src, /hairSwatchBackground/);
  });
});

describe('#1637 greying hair runs from a touch of grey to silver', () => {
  const catalog = expandCatalog(JSON.parse(read('public/assets/avatar/catalog.json')));
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const rgb = (h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));

  it('gives each of the eight swatches two earlier steps on new ids, so saved looks keep theirs', () => {
    assert.equal(HAIR_AGE_ROWS.length, STREAKED_HAIR_PALETTE.length);
    const gsjsIds = new Set(catalog.palettes.hair.map((p) => p.id));
    const ids = new Set();
    HAIR_AGE_ROWS.forEach((row, i) => {
      assert.equal(row.length, 3);
      assert.equal(row[2], STREAKED_HAIR_PALETTE[i], 'the silver end is the swatch players may already wear');
      for (const p of row) {
        assert.ok(!ids.has(p.id) && !gsjsIds.has(p.id) && p.id >= 1000, `${p.label}: ${p.id}`);
        ids.add(p.id);
        assert.doesNotMatch(p.label, DASH);
        assert.equal(hairPaletteEntry(catalog, p.id), p);
        assert.deepEqual(p.colors.color_1, row[2].colors.color_1, 'the same hair underneath');
      }
      assert.deepEqual(STREAKED_HAIR_PALETTE.slice(0, 8).map((p) => p.id), [1001, 1002, 1003, 1004, 1005, 1006, 1007, 1008]);
      // Greyer step by step: the highlight lightens toward the silver.
      const l = row.map((p) => lum(rgb(p.colors.color_10.tintColor)));
      assert.ok(l[0] < l[1] && l[1] < l[2], `${row[2].label}: ${l.map((x) => x.toFixed(0))}`);
    });
  });

  it('resolves an earlier step on the rig like any hair colour', () => {
    const touch = HAIR_AGE_ROWS[4][0];
    const look = resolveLook({ outfit: { hair: 'Buzzcut' }, hairColor: touch.id }, catalog);
    assert.deepEqual(look.colors.hair.color_10, touch.colors.color_10);
    assert.equal(normalizeVectorFields({ outfit: { hair: 'Buzzcut' }, hairColor: touch.id }, catalog).hairColor, touch.id);
  });
});

describe('#1509 Preloaded Party Hall Refreshments (Option A)', () => {
  afterEach(() => {
    hostEventFeature._reset();
    delete globalThis.PIXI;
  });

  it('preloads a festive refreshments spread on the Disco Party table with verified CC0 art and no em/en-dashes', () => {
    const disco = EVENT_STYLE_MAP.disco;
    assert.equal(disco.venue, 'party_hall');
    assert.doesNotMatch(disco.summary, DASH);

    const tables = disco.starterDecor.filter((r) => r.slot === 'table');
    const refreshments = disco.starterDecor.filter((r) => isRefreshmentPiece(r.piece));
    assert.ok(tables.some((r) => r.piece === 'snocone_counter'), 'preloads refreshments counter');
    assert.ok(refreshments.length >= 4, 'preloads at least 4 refreshments ready on the counter');

    for (const p of Object.values(EVENT_PIECES)) {
      assert.ok(existsSync(join(pub, p.art)), `piece art exists: ${p.art}`);
      assert.doesNotMatch(p.label, DASH);
      assert.doesNotMatch(p.desc, DASH);
      if (p.refreshment) {
        assert.doesNotMatch(p.refreshment.verb, DASH);
        assert.doesNotMatch(p.refreshment.line, DASH);
      }
    }

    const plan = validateEventPlan({ kind: 'dance', style: 'disco', title: "Flask's Disco" }).plan;
    assert.ok(plan.decor.pieces.filter((r) => isRefreshmentPiece(r.piece)).length >= 4);
    const norm = normalizeEventDecor(null, 'disco');
    assert.equal(norm.pieces.length, disco.starterDecor.length);
  });

  it('is exploit-safe: party-scoped on-the-spot consumption, zero inventory/currants/iMG grants, capped per dish and per event', () => {
    const disco = EVENT_STYLE_MAP.disco;
    const dishes = disco.starterDecor.map((row, idx) => ({ row, idx })).filter((x) => isRefreshmentPiece(x.row.piece));
    const evPrep = { id: 77, phase: 'prep', style: 'disco' };
    const evLive = { id: 77, phase: 'gathering', style: 'disco' };
    const taken = new Set();
    const pc = { energy: 50, energyMax: 100, mood: 60, moodMax: 100, currants: 500, img: 100 };

    // Refused during prep.
    assert.equal(mayEnjoyRefreshment(evPrep, dishes[0].row, dishes[0].idx, taken).why, 'prep');

    // First serving works in gathering (guests can eat/drink immediately on arrival).
    const first = consumeEventRefreshment(evLive, dishes[0].row, dishes[0].idx, taken, pc);
    assert.equal(first.ok, true);
    assert.equal(first.grantedItems, 0);
    assert.equal(pc.currants, 500);
    assert.equal(pc.img, 100);
    assert.ok(first.energyGain > 0 || first.moodGain > 0);

    // Same dish refused a second time (no infinite clicking).
    const dup = consumeEventRefreshment(evLive, dishes[0].row, dishes[0].idx, taken, pc);
    assert.equal(dup.ok, false);
    assert.equal(dup.why, 'taken');

    // Remaining servings capped at EVENT_REFRESHMENT_MAX_SERVINGS (3).
    for (let i = 1; i < EVENT_REFRESHMENT_MAX_SERVINGS; i++) {
      const r = consumeEventRefreshment(evLive, dishes[i].row, dishes[i].idx, taken, pc);
      assert.equal(r.ok, true);
      assert.equal(r.grantedItems, 0);
    }
    const over = consumeEventRefreshment(evLive, dishes[EVENT_REFRESHMENT_MAX_SERVINGS].row, dishes[EVENT_REFRESHMENT_MAX_SERVINGS].idx, taken, pc);
    assert.equal(over.ok, false);
    assert.equal(over.why, 'full');
    assert.equal(pc.currants, 500);
    assert.equal(pc.img, 100);
    assert.ok(pc.energy <= pc.energyMax && pc.mood <= pc.moodMax);
  });

  it('registers interactive refreshment targets in host-event-feature and consumes without touching inventory', () => {
    const PIXI = makeFakePixi();
    globalThis.PIXI = PIXI;
    const registered = [];
    const toasts = [];
    const sounds = [];
    const inv = {};
    const engine = {
      PIXI,
      mode: 'solo',
      streetTsid: EVENT_HALL_TSID,
      entityLayer: new PIXI.Container(),
      inv,
      pc: { energy: 40, energyMax: 100, mood: 50, moodMax: 100, currants: 1000 },
      register(entry) { registered.push(entry); return entry; },
      unregister(entry) { const i = registered.indexOf(entry); if (i >= 0) registered.splice(i, 1); },
      toast(msg) { toasts.push(msg); },
      pushActivity() {},
      playSound(id) { sounds.push(id); },
      refreshHud() {},
      query() { return null; },
    };

    hostEventFeature._setActive({
      id: 901,
      code: 'DISCO1',
      style: 'disco',
      venue: 'party_hall',
      phase: 'running',
      title: 'Disco Night',
      hostId: 1,
      solo: true,
    });
    hostEventFeature.onStreetEnter({ tsid: EVENT_HALL_TSID }, engine);

    const targets = registered.filter((t) => t.classId === 'host_event_refreshment');
    assert.ok(targets.length >= 4, 'draws clickable refreshment targets on the Party Hall table');

    const verbsBefore = hostEventFeature.verbsFor(targets[0]);
    assert.equal(verbsBefore[0].enabled, true);
    assert.equal(hostEventFeature.runVerb(targets[0], 'enjoy', engine), true);
    assert.deepEqual(inv, {}, 'never adds refreshments to inventory');
    assert.equal(engine.pc.currants, 1000);
    assert.ok(engine.pc.energy > 40 || engine.pc.mood > 50);
    assert.equal(targets[0].subtitle, HOST_EVENT_TEXT.refreshmentEnjoyed);
    assert.ok(sounds.length === 1);
    assert.ok(toasts.length === 1);

    // Second click on same dish is disabled and grants nothing.
    const verbsAfter = hostEventFeature.verbsFor(targets[0]);
    assert.equal(verbsAfter[0].enabled, false);
    const eNow = engine.pc.energy;
    const mNow = engine.pc.mood;
    hostEventFeature.runVerb(targets[0], 'enjoy', engine);
    assert.equal(engine.pc.energy, eNow);
    assert.equal(engine.pc.mood, mNow);
    assert.deepEqual(inv, {});
  });
});

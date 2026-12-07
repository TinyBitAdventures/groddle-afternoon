/**
 * #897 (Austin's call, idea I331; register G332): the Snap Frame, a wall piece that shows one of your
 * public Snaps at home. Glitch's furniture_snap_frame was never finished (items/furniture_snap_frame.js
 * getExtraConfig 382-407 always drew one test photo, no verb chose a snap, catalog_furniture.js
 * 7430-7431 is empty, base cost 0, never sold); the client could draw it (HandleSpecialConfigsCmd.as
 * 213-260, 144 x 70).
 *
 * - The art is the SWF's own (tools/snap-frame/build.mjs): its two shapes' colours, the script's
 *   frame_w and matte_w, the server's 144 x 70.
 * - The piece is furniture you can have: in the catalog, sold by the Furniture Store (ours, 350).
 * - The frame keeps its Snap's id with the house; a visit names the owner on it.
 * - Public Snaps only: the chooser greys a private one ("Make it public to frame it"); the picture
 *   comes from the site only while the Snap is public (src/Snaps.php framed, on a throwaway database).
 * - Solo: an empty frame, and Choose a Snap says Snaps need an online character.
 * - Report and Hide (Austin 2026-12-02, before the frame ships): a visitor's Report on a frame's
 *   Snap (a ticket of the player-report kind with its id, caption, owner and picture; the site's
 *   src/SnapModeration.php); the console's Hide leaves every frame empty, its owner told why
 *   (tests/fixtures/snaps/snap-moderation-route.php on a throwaway database).
 *
 * Run: node --test tests/snap-frame.test.js (GRODDLE_SITE_DIR for a site worktree; MariaDB as
 * tests/g1240-snaps-full.test.js finds it).
 */
import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, it } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  SNAP_FRAME, SNAP_FRAME_CLASS, SNAP_FRAME_OFFER, SNAP_FRAME_TEXT,
  canFrame, cleanSnapId, coverScale, forgetFramedSnaps, frameReportState, framedAnswer, framedSnapId, framedSnapPicture, reportAnswerText, setFramedSnapSource, snapFrameChoices,
} from '../public/js/snap-frame.js?v=3afa9ae2';
import { isSnapUrl, snapStanding, viewerActions } from '../public/js/snaps.js?v=1b4695d7';
import { FURNITURE_CATALOG, FURNITURE_STORE } from '../public/js/homes-catalog.js?v=021ff424';
import { createHomeDecorState, normalizeHomeDecorState, placeFurniture, pickUpFurniture } from '../public/js/home-decor.js?v=5f817fa7';
import { furnitureStoreProfile, homesFeature, stampFrameOwner, visitorHomeState } from '../public/js/features/homes-feature.js?v=0253fb85';
import { snapFrameFeature, CLASS_SNAP_FRAME_TARGET } from '../public/js/features/snap-frame-feature.js?v=34a9d5b0';
import { FEATURES } from '../public/js/features/index.js?v=ad6eea46';
import { SNAP_FRAME_ART_H, SNAP_FRAME_ART_W, SNAP_FRAME_SOURCE, artColour, renderSnapFrame } from '../tools/snap-frame/build.mjs';
import { imageSize } from '../tools/image-size.mjs';
import { inflateSwf } from '../tools/avatar-compositor/swf.mjs';
import { GAME_DIR, SITE_DIR } from '../tools/repos.mjs';
import { HAS_PHP, PHP, phpSkip } from './php.js';

const AUDIT = join(GAME_DIR, '..');
const GSJS_ITEM = join(AUDIT, 'glitch-GameServerJS/items/furniture_snap_frame.js');
const SWF = join(AUDIT, SNAP_FRAME_SOURCE.swf);
const AS = join(AUDIT, SNAP_FRAME_SOURCE.as);
const HAS_SITE = existsSync(join(SITE_DIR, 'src/Snaps.php'));

/* ------------------------------------------------------------------ */
/* The reproduction: no Snap Frame on base                              */
/* ------------------------------------------------------------------ */

describe('#897: a Snap Frame you can buy, hang and fill', () => {
  it('is furniture with the SWF\'s art, sold at the Furniture Store', () => {
    const def = FURNITURE_CATALOG[SNAP_FRAME_CLASS];
    assert.ok(def, 'furniture_snap_frame is in the furniture catalog');
    assert.equal(def.label, 'Snap Frame');
    assert.equal(def.slot, 'wall', 'placement_set wall (furniture_snap_frame.js classProps)');
    assert.deepEqual([def.art.w, def.art.h], [174, 100]);
    assert.ok(existsSync(join(GAME_DIR, 'public', def.art.path)), def.art.path);
    assert.ok(existsSync(join(GAME_DIR, 'public/assets/sprites/icons', `${SNAP_FRAME_CLASS}.webp`)), 'its OGA iconic stays its pack icon');
    const offer = furnitureStoreProfile().offers.find((o) => o.classTsid === SNAP_FRAME_CLASS);
    assert.ok(offer, 'the Furniture Store sells it');
    assert.equal(offer.buyPrice, SNAP_FRAME_OFFER.cost);
    assert.equal(offer.sellPrice, Math.floor(SNAP_FRAME_OFFER.cost * FURNITURE_STORE.buyMultiplier));
    assert.equal(FURNITURE_STORE.offers.some((o) => o.classTsid === SNAP_FRAME_CLASS), false, 'store 23 itself stays the source\'s four');
  });

  it('keeps its Snap\'s id with the house, and only on a frame', () => {
    const st = createHomeDecorState({ storage: { [SNAP_FRAME_CLASS]: 1, furniture_walldeco: 1 } });
    const placed = placeFurniture(st, {}, SNAP_FRAME_CLASS, { x: 600, y: 300 });
    assert.equal(placed.ok, true, placed.reason);
    const other = placeFurniture(st, {}, 'furniture_walldeco', { x: 900, y: 300 });
    assert.equal(other.ok, true);
    st.placed.find((r) => r.classTsid === SNAP_FRAME_CLASS).snap = 42;
    st.placed.find((r) => r.classTsid === 'furniture_walldeco').snap = 43;
    const back = normalizeHomeDecorState(JSON.parse(JSON.stringify(st)));
    const frame = back.placed.find((r) => r.classTsid === SNAP_FRAME_CLASS);
    assert.equal(frame.snap, 42, 'the frame keeps its Snap across a save');
    assert.equal(framedSnapId(frame), 42);
    assert.equal('snap' in back.placed.find((r) => r.classTsid === 'furniture_walldeco'), false, 'no other piece keeps one');
    for (const bad of [0, -3, 1.5, 'x', null, 1e13]) {
      const s = normalizeHomeDecorState({ placed: [{ id: 1, classTsid: SNAP_FRAME_CLASS, x: 600, y: 300, snap: bad }] });
      assert.equal('snap' in s.placed[0], false, `snap ${bad} is dropped`);
    }
    // Picked up, it goes back empty (furniture_pickup keeps only a piece's style).
    assert.equal(pickUpFurniture(back, frame.id).ok, true);
    const again = placeFurniture(back, {}, SNAP_FRAME_CLASS, { x: 600, y: 300 });
    assert.equal(framedSnapId(again.item || back.placed.find((r) => r.classTsid === SNAP_FRAME_CLASS)), 0);
  });
});

/* ------------------------------------------------------------------ */
/* The art: the SWF's own                                               */
/* ------------------------------------------------------------------ */

describe('the frame\'s art is the SWF\'s two shapes at the server\'s 144 x 70', () => {
  it('the numbers come from the source', { skip: !existsSync(GSJS_ITEM) && 'no glitch-GameServerJS beside the game' }, () => {
    const src = readFileSync(GSJS_ITEM, 'utf8');
    assert.match(src, /ret\.snap_w = 144;/);
    assert.match(src, /ret\.snap_h = 70;/);
    assert.match(src, /snap_sd\.delta_y = -\(\(ret\.snap_h\/2\)\+15\);/, 'the picture 50 px over the point');
    assert.match(src, /if \(true\) \{\s*snap_sd\.img_url = 'http:\\?\/\\?\/c6\.glitch\.bz/, 'Glitch only ever showed its test photo');
    assert.equal(SNAP_FRAME.pictureDy, -(70 / 2 + 15));
    assert.deepEqual([SNAP_FRAME.snapW, SNAP_FRAME.snapH], [SNAP_FRAME_SOURCE.snapW, SNAP_FRAME_SOURCE.snapH]);
    assert.deepEqual([SNAP_FRAME.artW, SNAP_FRAME.artH], [SNAP_FRAME_ART_W, SNAP_FRAME_ART_H]);
  });

  it('colours and borders are the SWF\'s and its script\'s', { skip: !existsSync(SWF) && 'no glitch-items beside the game' }, () => {
    const as = readFileSync(AS, 'utf8');
    assert.match(as, /var frame_w:int = 5;/);
    assert.match(as, /var matte_w:int = 10;/);
    assert.equal(SNAP_FRAME_SOURCE.frameW, 5);
    assert.equal(SNAP_FRAME_SOURCE.matteW, 10);
    // DefineShape 1's fill styles (one: solid #000033) and DefineShape 3's matte fill #fff9f5.
    const swf = inflateSwf(readFileSync(SWF));
    assert.ok(swf.includes(Buffer.from([0x01, 0x00, ...SNAP_FRAME_SOURCE.frameColor])), 'frame fill #000033');
    assert.ok(swf.includes(Buffer.from([0x00, ...SNAP_FRAME_SOURCE.matteColor])), 'matte fill #fff9f5');
    // The matte's inner DropShadowFilter: black, alpha 1, blur 2 x 2, 90 degrees, distance 1, strength 1, inner, 2 passes.
    assert.ok(swf.includes(Buffer.from([0x01, 0x00, 0x00, 0x00, 0x00, 0xff, 0x00, 0x00, 0x02, 0x00, 0x00, 0x00, 0x02, 0x00, 0x1f, 0x92, 0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x01, 0xa2])), 'the inner shadow');
  });

  it('draws a navy frame round a cream matte, darker under its top edge', () => {
    const img = renderSnapFrame();
    assert.deepEqual([img.w, img.h], [174, 100]);
    const at = (x, y) => [...img.px.subarray((y * img.w + x) * 4, (y * img.w + x) * 4 + 3)];
    assert.deepEqual(at(1, 1), [0, 0, 0x33]);
    assert.deepEqual(at(87, 50), [0xff, 0xf9, 0xf5]);
    assert.ok(at(87, 5)[0] < at(5, 50)[0], 'the shadow falls from the top (angle 90)');
    assert.ok(at(5, 50)[0] < 0xff, 'a little at the sides');
    assert.deepEqual(artColour(-1, -1), [0, 0, 0x33]);
    const shipped = imageSize(join(GAME_DIR, 'public/assets/sprites/furniture/furniture_snap_frame.webp'));
    assert.deepEqual([shipped.w, shipped.h], [174, 100]);
  });

  it('the shipped picture is the builder\'s (--check)', { skip: spawnSync('cwebp', ['-version']).status !== 0 && 'no cwebp' }, () => {
    const r = spawnSync(process.execPath, [join(GAME_DIR, 'tools/snap-frame/build.mjs'), '--check'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr || r.stdout);
  });
});

/* ------------------------------------------------------------------ */
/* Pure rules                                                           */
/* ------------------------------------------------------------------ */

describe('the rules', () => {
  const album = [
    { id: 9, url: '/players/5/snaps/9/picture', small: '/players/5/snaps/9/small', caption: 'Mine, public', public: true },
    { id: 8, url: '/players/5/snaps/8/picture', small: '/players/5/snaps/8/small', caption: 'Mine, private', public: false },
  ];

  it('the chooser lists every Snap; a private one is greyed with why', () => {
    const rows = snapFrameChoices(album, 9);
    assert.deepEqual(rows.map((r) => [r.id, r.enabled, r.reason, r.current]), [[9, true, '', true], [8, false, 'Make it public to frame it', false]]);
    assert.equal(rows[0].picture, '/players/5/snaps/9/small');
    assert.deepEqual(snapFrameChoices(null), []);
  });

  it('only a public Snap of the album may go in', () => {
    assert.deepEqual(canFrame(album, 9), { ok: true });
    assert.equal(canFrame(album, 8).reason, 'private');
    assert.equal(canFrame(album, 8).msg, SNAP_FRAME_TEXT.makePublic);
    assert.equal(canFrame(album, 7).reason, 'missing');
  });

  it('ids, the picture\'s fit and the site\'s answer', () => {
    assert.equal(framedSnapId({ classTsid: SNAP_FRAME_CLASS, snap: 4 }), 4);
    assert.equal(framedSnapId({ classTsid: 'furniture_walldeco', snap: 4 }), 0);
    assert.equal(cleanSnapId('12'), 12);
    assert.equal(cleanSnapId(0), undefined);
    assert.equal(coverScale(960, 540), 70 / 540 > 144 / 960 ? 70 / 540 : 144 / 960, 'covers 144 x 70, shape kept');
    assert.equal(coverScale(0, 10), 1);
    assert.deepEqual(framedAnswer({ snap: { id: 3, url: '/players/5/snaps/3/picture', small: '/players/5/snaps/3/small', caption: 'c' } }, isSnapUrl), { id: 3, picture: '/players/5/snaps/3/small', caption: 'c' });
    assert.equal(framedAnswer({ snap: { id: 3, url: 'https://elsewhere.example/x.jpg' } }, isSnapUrl), null, 'only the site\'s own picture routes');
    assert.equal(framedAnswer({ snap: null }, isSnapUrl), null);
  });
});

/* ------------------------------------------------------------------ */
/* Where the picture comes from                                         */
/* ------------------------------------------------------------------ */

describe('a frame\'s picture', () => {
  afterEach(() => setFramedSnapSource(null));

  it('solo (no source): none, so the frame is empty', async () => {
    setFramedSnapSource(null);
    assert.equal(await framedSnapPicture(0, 5), null);
  });

  it('online: asks the site for the owner\'s Snap, keeps the answer a while, forgets it on a change', async () => {
    const asked = [];
    setFramedSnapSource(async (owner, id) => { asked.push([owner, id]); return { id, picture: `/players/7/snaps/${id}/small` }; });
    assert.deepEqual(await framedSnapPicture(7, 5, 1000), { id: 5, picture: '/players/7/snaps/5/small' });
    await framedSnapPicture(7, 5, 2000);
    assert.deepEqual(asked, [[7, 5]], 'kept');
    await framedSnapPicture(7, 5, 1000 + 31_000);
    assert.equal(asked.length, 2, 'asked again after FRAMED_KEEP_MS');
    forgetFramedSnaps();
    await framedSnapPicture(7, 5, 1000 + 31_001);
    assert.equal(asked.length, 3);
    setFramedSnapSource(async () => { throw new Error('offline'); });
    assert.equal(await framedSnapPicture(7, 6), null, 'an error is an empty frame');
    assert.equal(await framedSnapPicture(7, 0), null);
  });

  it('a visit names the house\'s owner on each frame (never on the owner\'s own save)', () => {
    const frame = { id: 3, classTsid: SNAP_FRAME_CLASS, x: 500, y: 300, snap: 11 };
    const view = { owner: { id: 77, name: 'Zz' }, home: { style: 'meadow' }, homes: { decor: { placed: [frame, { id: 4, classTsid: 'furniture_walldeco', x: 800, y: 300 }] } } };
    const v = visitorHomeState(view);
    const row = v.decor.placed.find((r) => r.classTsid === SNAP_FRAME_CLASS);
    assert.deepEqual([row.snap, row.frameOwner], [11, 77]);
    assert.equal(v.decor.placed.find((r) => r.classTsid === 'furniture_walldeco').frameOwner, undefined);
    assert.equal(frame.frameOwner, undefined, 'the site\'s answer itself is untouched');
    assert.equal(stampFrameOwner([{ placed: [{ classTsid: SNAP_FRAME_CLASS }] }], 0), 0, 'no owner, no stamp');
    // normalize drops it again: frameOwner never reaches a save.
    assert.equal('frameOwner' in normalizeHomeDecorState(v.decor).placed.find((r) => r.classTsid === SNAP_FRAME_CLASS), false);
  });
});

/* ------------------------------------------------------------------ */
/* Choose a Snap (the feature, on a fake page)                          */
/* ------------------------------------------------------------------ */

class FakeEl {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
    this.listeners = {};
    this.parent = null;
    this.hidden = false;
    this.textContent = '';
    if (tag === 'button') this.disabled = false;
  }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); }
  append(...kids) { for (const k of kids) if (k && typeof k === 'object') { k.parent = this; this.children.push(k); } }
  replaceChildren(...kids) { this.children = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type, e = {}) { for (const fn of this.listeners[type] || []) fn({ target: this, stopPropagation() {}, preventDefault() {}, ...e }); }
  click() { if (!this.disabled) this.fire('click'); }
  focus() {}
  querySelector(sel) { return this.all().find((n) => matches(n, sel)) || null; }
  querySelectorAll(sel) { return this.all().filter((n) => matches(n, sel)); }
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
  get text() { return [this.textContent, ...this.children.map((c) => c.text)].join(' '); }
}
function matches(n, sel) {
  const [k, v] = sel.slice(1, -1).split('=');
  return Object.hasOwn(n.attrs, k) && (v === undefined || n.attrs[k] === v.replace(/^"|"$/g, ''));
}

function fakePage(album) {
  const body = new FakeEl('body');
  const head = new FakeEl('head');
  const calls = [];
  globalThis.document = {
    baseURI: 'https://groddle.localhost/',
    body,
    head,
    createElement: (tag) => new FakeEl(tag),
    getElementById: (id) => [body, head, ...body.all(), ...head.all()].find((n) => n.id === id) || null,
  };
  globalThis.GRODDLE_MP_BOOT = { nonce: 'abcdef0123' };
  globalThis.fetch = async (url, init = {}) => {
    const path = new URL(url).pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
    calls.push(path);
    const body2 = path === 'snaps' ? { snaps: album, max: 60 } : { code: 'nope', message: 'nope' };
    const status = path === 'snaps' ? 200 : 404;
    return { status, ok: status < 300, headers: { get: () => null }, json: async () => body2, text: async () => '' };
  };
  return { body, calls, done() { for (const k of ['document', 'GRODDLE_MP_BOOT', 'fetch', 'groddleSnapFrame']) delete globalThis[k]; } };
}

const flush = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };

describe('Choose a Snap on your own frame', () => {
  let saved = 0;
  let toasts = [];
  let keep;
  let row;
  const engine = (mode) => ({
    mode,
    started: true,
    streetTsid: 'HOME_INTERIOR',
    homeContext: () => ({ inHome: true, owned: true }),
    save: () => { saved += 1; },
    toast: (m) => toasts.push(m),
    setData: () => {},
    register: (t) => t,
    unregister: () => {},
  });
  beforeEach(() => {
    saved = 0;
    toasts = [];
    row = { id: 5, classTsid: SNAP_FRAME_CLASS, x: 600, y: 300, facingRight: true };
    keep = { _state: homesFeature._state, refreshFurniture: homesFeature.refreshFurniture };
    homesFeature._state = () => ({ scene: { room: 'interior', furnitureViews: new Map() }, decor: { placed: [row] }, mode: null });
    homesFeature.refreshFurniture = () => {};
  });
  afterEach(() => {
    Object.assign(homesFeature, keep);
    setFramedSnapSource(null);
  });

  it('is registered with the other features', () => {
    assert.ok(FEATURES.includes(snapFrameFeature));
  });

  it('solo: off, and says Snaps need an online character', () => {
    const e = engine('solo');
    snapFrameFeature.init(e);
    const [verb] = snapFrameFeature.verbsFor({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, e);
    assert.equal(verb.label, 'Choose a Snap');
    assert.equal(verb.enabled, false);
    assert.equal(verb.reason, 'Snaps need an online character.');
    assert.equal(snapFrameFeature.runVerb({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, verb.id, e), true);
    assert.deepEqual(toasts, ['Snaps need an online character.']);
    assert.equal(row.snap, undefined);
  });

  it('a visitor (not your house) has no verb', () => {
    const e = { ...engine('multiplayer'), homeContext: () => ({ inHome: false }) };
    assert.deepEqual(snapFrameFeature.verbsFor({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, e), []);
  });

  it('online: your Snaps, a private one greyed; a public pick goes in the frame and is saved', async () => {
    const album = [
      { id: 9, url: '/players/5/snaps/9/picture', small: '/players/5/snaps/9/small', caption: 'Public one', public: true },
      { id: 8, url: '/players/5/snaps/8/picture', small: '/players/5/snaps/8/small', caption: 'Private one', public: false },
    ];
    const page = fakePage(album);
    try {
      const e = engine('multiplayer');
      snapFrameFeature.init(e);
      const [verb] = snapFrameFeature.verbsFor({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, e);
      assert.equal(verb.enabled, true);
      snapFrameFeature.runVerb({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, verb.id, e);
      await flush();
      assert.deepEqual(page.calls, ['snaps']);
      const win = page.body.querySelector('[data-snap-frame-window]');
      assert.ok(win, 'the chooser is open');
      const pub = win.querySelector('[data-snap-frame-pick="9"]');
      const priv = win.querySelector('[data-snap-frame-pick="8"]');
      assert.equal(pub.disabled, false);
      assert.equal(priv.disabled, true);
      assert.match(priv.text, /Make it public to frame it/);
      priv.fire('click');
      assert.equal(row.snap, undefined, 'a private Snap never goes in');
      pub.click();
      assert.equal(row.snap, 9);
      assert.equal(saved, 1, 'the house is saved');
      assert.equal(page.body.querySelector('[data-snap-frame-window]'), null, 'and the chooser closes');
      // Open again: Leave the frame empty takes it out.
      snapFrameFeature.runVerb({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, verb.id, e);
      await flush();
      const empty = page.body.querySelector('[data-snap-frame-empty]');
      assert.equal(empty.hidden, false);
      empty.click();
      assert.equal(row.snap, undefined);
      assert.equal(saved, 2);
    } finally {
      page.done();
    }
  });

  it('no Snaps yet: says how to take one', async () => {
    const page = fakePage([]);
    try {
      const e = engine('multiplayer');
      snapFrameFeature.init(e);
      snapFrameFeature.runVerb({ classId: CLASS_SNAP_FRAME_TARGET, state: { uid: 5 } }, 'snap_frame_choose', e);
      await flush();
      assert.match(page.body.querySelector('[data-snap-frame-none]').textContent, /no Snaps yet/);
    } finally {
      page.done();
    }
  });
});

/* ------------------------------------------------------------------ */
/* Report and Hide (Austin 2026-12-02, before the Snap Frame ships)     */
/* ------------------------------------------------------------------ */

describe('a Snap hidden by moderators', () => {
  it('the site tells only the owner, and the frame stays empty', () => {
    assert.deepEqual(framedAnswer({ snap: null, hidden: true }, isSnapUrl), { id: 0, picture: '', caption: '', hidden: true });
    assert.equal(framedAnswer({ snap: null }, isSnapUrl), null);
  });

  it('the chooser greys it and never frames it', () => {
    const album = [{ id: 4, url: '/players/5/snaps/4/picture', public: true, hidden: true }, { id: 5, url: '/players/5/snaps/5/picture', public: true }];
    const [hid, ok] = snapFrameChoices(album);
    assert.deepEqual([hid.enabled, hid.reason, hid.hidden], [false, 'Hidden by moderators', true]);
    assert.equal(ok.enabled, true);
    assert.deepEqual(canFrame(album, 4), { ok: false, reason: 'hidden', msg: 'Hidden by moderators' });
  });

  it('your album marks it hidden, before public, with no link to share', () => {
    const snap = { id: 4, public: true, hidden: true, page: '/players/zz/snaps/4/', download: '/players/5/snaps/4/download' };
    assert.equal(snapStanding(snap).badge, 'Hidden');
    assert.match(snapStanding(snap).note, /^Hidden by moderators: only you can see it\./);
    assert.equal(viewerActions(snap).includes('copy'), false);
    assert.equal(viewerActions({ ...snap, hidden: false }).includes('copy'), true);
    assert.equal(snapStanding({ public: true }).badge, 'Public');
    assert.equal(snapStanding({}).badge, '');
  });
});

describe('Report on a Snap Frame in a house you visit', () => {
  const OWNER = 77;
  const shown = { id: 9, picture: `/players/${OWNER}/snaps/9/small`, caption: 'Our garden' };
  const pieces = () => [
    { item: { id: 3, classTsid: SNAP_FRAME_CLASS, x: 500, y: 300, snap: 9, frameOwner: OWNER }, box: { x: 500, y: 300, parent: { x: 100 }, snapPicture: { snapShown: shown } } },
    // A frame whose Snap the site did not give (private, hidden or deleted since): empty.
    { item: { id: 4, classTsid: SNAP_FRAME_CLASS, x: 800, y: 300, snap: 10, frameOwner: OWNER }, box: { x: 800, y: 300, parent: { x: 100 }, snapPicture: {} } },
    { item: { id: 5, classTsid: 'furniture_walldeco', x: 900, y: 300 }, box: { x: 900, y: 300 } },
  ];
  let toasts;
  const engine = (mode = 'multiplayer') => ({
    mode,
    started: true,
    streetTsid: `MPH_${OWNER}_IN`,
    homeContext: () => ({ inHome: false }),
    toast: (m) => toasts.push(m),
    setData: () => {},
    register: (t) => t,
    unregister: () => {},
  });
  const target = (uid) => ({ classId: CLASS_SNAP_FRAME_TARGET, state: { visitUid: uid, owner: OWNER } });
  let page;
  let posts;
  beforeEach(() => {
    toasts = [];
    posts = [];
    page = fakePage([]);
    globalThis.fetch = async (url, init = {}) => {
      const path = new URL(url).pathname.replace(/^\/wp-json\/groddle\/v1\//, '');
      posts.push({ path, method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
      const already = posts.filter((p) => p.path === path).length > 1;
      const data = already ? { status: 'already' } : { status: 'reported', ticket: 41 };
      return { status: already ? 200 : 201, ok: true, headers: { get: () => null }, json: async () => data, text: async () => '' };
    };
  });
  afterEach(() => {
    page.done();
    setFramedSnapSource(null);
  });

  it('a frame showing a Snap has Report; an empty one says so; never Choose a Snap there', () => {
    const e = engine();
    snapFrameFeature.init(e);
    snapFrameFeature.snapFrameVisit({ owner: OWNER, name: 'Zz Owner', room: 'interior', floor: 0, spots: { pieces: pieces(), roomX: 100 } }, e);
    const [report] = snapFrameFeature.verbsFor(target(3), e);
    assert.deepEqual([report.id, report.label, report.enabled], ['snap_frame_report', 'Report', true]);
    const [empty] = snapFrameFeature.verbsFor(target(4), e);
    assert.deepEqual([empty.enabled, empty.reason], [false, 'This frame is empty.']);
    assert.ok(snapFrameFeature.verbsFor(target(3), e).every((v) => v.id !== 'snap_frame_choose'));
    assert.deepEqual(snapFrameFeature.verbsFor(target(5), e), [], 'only Snap Frames');
    // Another scene (left the visit): nothing here.
    assert.deepEqual(snapFrameFeature.verbsFor(target(3), { ...e, streetTsid: 'GLI32G3NUTD100I' }), []);
  });

  it('solo: Report is off', () => {
    const e = engine('solo');
    snapFrameFeature.init(e);
    snapFrameFeature.snapFrameVisit({ owner: OWNER, spots: { pieces: pieces() } }, e);
    assert.equal(snapFrameFeature._visit(), null, 'no visit is kept offline');
    assert.deepEqual(frameReportState({ online: false, shown }), { enabled: false, reason: 'Snaps need an online character.' });
  });

  it('Send reports the Snap the frame shows (owner and id) with the words, as a ticket; once is enough', async () => {
    const e = engine();
    snapFrameFeature.init(e);
    snapFrameFeature.snapFrameVisit({ owner: OWNER, name: 'Zz Owner', room: 'interior', spots: { pieces: pieces() } }, e);
    const opts = snapFrameFeature._reportOptions(3, e);
    assert.deepEqual([opts.owner, opts.snapId, opts.title, opts.kicker], [OWNER, 9, 'Report this Snap?', "Snap Frame · Zz Owner's home"]);
    assert.match(opts.hint, /picture and caption/);
    const out = await opts.onSend('Not a nice picture');
    assert.deepEqual(out, { ok: true, text: 'Thanks. The administrators will look at that Snap.' });
    assert.deepEqual(posts.at(-1), { path: `snaps/${OWNER}/9/report`, method: 'POST', body: { why: 'Not a nice picture' } });
    assert.equal((await opts.onSend('')).text, 'You have already reported that Snap.');
    assert.deepEqual(toasts.slice(-2), ['Thanks. The administrators will look at that Snap.', 'You have already reported that Snap.']);
    assert.ok(snapFrameFeature._reportOptions(4, e).gate, 'an empty frame has nothing to report');
    assert.deepEqual(reportAnswerText({ status: 'already' }).text, 'You have already reported that Snap.');
  });
});

/* ------------------------------------------------------------------ */
/* The site: public Snaps only                                          */
/* ------------------------------------------------------------------ */

function mysql() {
  const env = String(process.env.GRODDLE_TEST_MYSQL || '').trim();
  if (env) {
    const [host, user, ...pass] = env.split(/\s+/);
    return { host, user, pass: pass.join(' ') };
  }
  const cfg = join(homedir(), 'Cove/Sites/groddle.localhost/public/wp-config.php');
  if (!existsSync(cfg)) return null;
  const text = readFileSync(cfg, 'utf8');
  const def = (k) => text.match(new RegExp(`define\\(\\s*'${k}',\\s*'([^']*)'`))?.[1];
  const host = def('DB_HOST');
  const user = def('DB_USER');
  return host && user ? { host, user, pass: def('DB_PASSWORD') || '' } : null;
}
const engineDir = process.env.MINN_ENGINE_DIR || join(homedir(), 'Cove/Sites/minn-engine.localhost/public/minn');
const db = mysql();
const reachable = db && HAS_PHP && spawnSync(PHP, ['-r', 'mysqli_report(MYSQLI_REPORT_OFF); $m = @new mysqli($argv[1], $argv[2], $argv[3]); exit($m->connect_errno ? 1 : 0);', db.host, db.user, db.pass]).status === 0;
const skipDb = (!HAS_SITE && 'no site repo')
  || phpSkip('mysqli')
  || (!existsSync(join(engineDir, 'src/Minn/Autoloader.php')) && 'Minn Engine not found (set MINN_ENGINE_DIR)')
  || (!reachable && 'no MariaDB to make a throwaway database on (set GRODDLE_TEST_MYSQL)');

describe('the site\'s Snap Frame route on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/snaps/snap-frame-route.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a public Snap shows to its owner (0: your own house) and to a visitor, through the site\'s picture routes', () => {
    const f = r.framed;
    for (const k of ['ownerPublic', 'ownerPublicById', 'visitorPublic']) {
      assert.equal(f[k].snap?.id, r.ids.adaPublic, k);
      assert.ok(isSnapUrl(f[k].snap.small) && isSnapUrl(f[k].snap.url), k);
      assert.deepEqual(Object.keys(f[k].snap).sort(), ['caption', 'id', 'small', 'url']);
    }
  });

  it('never a private Snap, to its owner either; never another player\'s, a missing one, or across a block', () => {
    const f = r.framed;
    for (const k of ['ownerPrivate', 'visitorPrivate', 'visitorWrongOwner', 'visitorBlocked', 'visitorMissing', 'unlistedOwner']) {
      assert.deepEqual([f[k].status, f[k].snap], [200, null], k);
    }
    assert.equal(f.signedOutCharacterless.status, 403);
  });

  it('made private or deleted after it was framed: the frame goes empty', () => {
    assert.deepEqual([r.afterPrivate.visitor.snap, r.afterPrivate.owner.snap], [null, null]);
    assert.deepEqual([r.afterDelete.visitor.snap, r.afterDelete.owner.snap], [null, null]);
  });

  it('the route is declared signed in, with the public-only rule in one place', () => {
    const src = readFileSync(join(SITE_DIR, 'src/Snaps.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/snaps\/framed\/\{owner:\\d\+\}\/\{id:\\d\+\}', policy: new Policy\(Access::SignedIn\)\)\]/);
    assert.match(src, /public static function framable\(/);
  });
});

describe('the site\'s Snap Report and Hide on a throwaway database', { skip: skipDb }, () => {
  let r;
  before(() => {
    r = JSON.parse(execFileSync(PHP, [join(GAME_DIR, 'tests/fixtures/snaps/snap-moderation-route.php'), engineDir, SITE_DIR, join(GAME_DIR, 'public'), db.host, db.user, db.pass], { timeout: 90000 }).toString());
  });

  it('ran on its own database and dropped it', () => {
    assert.equal(r.error, undefined, r.error);
    assert.equal(r.dropped, true);
  });

  it('a public Snap shows everywhere before anything happens, with Report on its page for a visitor only', () => {
    const b = r.before;
    assert.equal(b.framedVisitor.snap?.id, r.ids.adaPublic);
    assert.equal(b.random, r.ids.adaPublic);
    assert.deepEqual(b.publicOf, [r.ids.adaPublic]);
    assert.equal(b.album.hidden, false);
    assert.deepEqual([b.pageVisitor.status, b.pageVisitor.report, b.pageVisitor.reportScript], [200, true, true]);
    assert.equal(b.pageOwner.report, false, 'never on your own Snap');
    assert.equal(r.adminPrivatePicture.status, 404, 'an administrator never opens a private Snap nobody reported');
  });

  it('Report makes a ticket of the player-report kind with the Snap\'s id, caption, owner and picture', () => {
    const rep = r.report;
    assert.deepEqual([rep.first.status, rep.first.body.status], [201, 'reported']);
    assert.equal(rep.ticket.subject, 'Reporting a snap by Zz Mod Ada');
    assert.match(rep.message, /Caption: Ada on the wall/);
    assert.match(rep.message, /Taken by: Zz Mod Ada \(#931\)/);
    assert.match(rep.message, new RegExp(`Snap: ${r.ids.adaPublic} \\(/players/zz-mod-ada/snaps/${r.ids.adaPublic}/\\)`));
    assert.match(rep.message, /Why: Not a nice picture/);
    assert.equal(rep.ticket.context.page, `snap-report:931:${r.ids.adaPublic}`);
    assert.deepEqual(rep.picture, { same: true, width: 960, height: 540 }, 'the Snap\'s own picture is the report\'s');
    assert.deepEqual([rep.kind.linesStatus, rep.kind.reported, rep.kind.lines, rep.kind.snap.id], ['snap', { id: 931, name: 'Zz Mod Ada' }, [], r.ids.adaPublic]);
    assert.deepEqual(rep.listed, { id: 931, name: 'Zz Mod Ada' }, 'the Reports list marks it a player report');
    assert.equal(rep.rows, 1);
    assert.equal(rep.again.body.status, 'already', 'once a login a Snap');
    assert.deepEqual([rep.own.status, rep.own.code], [400, 'groddle_snap_report_self']);
    for (const k of ['private', 'blocked', 'missing']) assert.deepEqual([rep[k].status, rep[k].code], [404, 'groddle_snap_missing'], k);
    assert.deepEqual([rep.admin.status, rep.admin.code], [403, 'groddle_snap_none'], 'players report snaps; the site\'s own people have no character');
  });

  it('the console lists it reported, hides it, and records it', () => {
    assert.deepEqual(r.listReported.body.snaps.map((x) => [x.id, x.reports, x.hidden]), [[r.ids.adaPublic, 1, false]]);
    assert.deepEqual([r.hide.status, r.hide.body.hidden], [200, true]);
    assert.match(r.hide.body.text, /hidden/);
    assert.deepEqual([r.hideMissing.status, r.hideMissing.code], [404, 'groddle_admin_no_snap']);
    assert.deepEqual(r.listHidden.body.snaps.map((x) => x.id), [r.ids.adaPublic]);
    assert.deepEqual(r.listPublic.body.snaps, [], 'off the public list');
    assert.equal(r.threadAfterHide.snap.hidden, true);
    assert.deepEqual(r.actions.map((a) => [a.admin_user_id, a.player_user_id, a.kind, a.delivery]), [[930, 931, 'snap_hide', 'stored'], [930, 931, 'snap_unhide', 'stored']]);
  });

  it('a hidden Snap is never served: frames empty for everyone (the owner told why), no Camera, profile, page or picture', () => {
    const h = r.hidden;
    assert.deepEqual([h.framedVisitor.snap, h.framedVisitor.hidden], [null, null], 'a visitor sees an empty frame, no reason');
    assert.deepEqual([h.framedOwner.snap, h.framedOwner.hidden], [null, true], 'its owner sees an empty frame and why');
    assert.equal(h.random, null);
    assert.deepEqual(h.publicOf, []);
    assert.deepEqual([h.album.hidden, h.album.page], [true, null], 'the owner\'s album marks it hidden, with no page to share');
    assert.equal(h.pictureVisitor.status, 404);
    assert.equal(h.pictureSignedOut.status, 404);
    assert.deepEqual([h.pictureOwner.status, h.pictureOwner.cache], [200, 'private, no-store']);
    assert.deepEqual([h.pictureAdmin.status, h.pictureAdmin.cache], [200, 'private, no-store']);
    assert.equal(h.pageVisitor.status, 404);
    assert.deepEqual([h.pageOwner.status, h.pageOwner.hiddenNote, h.pageOwner.noindex, h.pageOwner.ogImage], [200, true, true, false]);
    assert.deepEqual([r.reportHidden.status, r.reportHidden.code], [404, 'groddle_snap_missing']);
    assert.equal(r.stillHidden.snap, null, 'made private and public again by its owner: still hidden');
  });

  it('Show again puts it back as it was', () => {
    assert.deepEqual([r.unhide.status, r.unhide.body.hidden], [200, false]);
    assert.equal(r.shown.framedVisitor.snap?.id, r.ids.adaPublic);
    assert.equal(r.shown.random, r.ids.adaPublic);
    assert.equal(r.shown.album.hidden, false);
    assert.equal(r.shown.pictureVisitor.status, 200);
  });

  it('the routes: Report signed in, the console\'s for administrators only', () => {
    const src = readFileSync(join(SITE_DIR, 'src/SnapModeration.php'), 'utf8');
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/snaps\/\{owner:\[1-9\]\[0-9\]\{0,18\}\}\/\{id:\[1-9\]\[0-9\]\{0,18\}\}\/report', policy: new Policy\(Access::SignedIn\)\)\]/);
    assert.match(src, /#\[Route\(Method::Get, '\/groddle\/v1\/admin\/snaps', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /#\[Route\(Method::Post, '\/groddle\/v1\/admin\/snap_hide', policy: new Policy\(Access::Cap, self::ADMIN\)\)\]/);
    assert.match(src, /private const ADMIN = 'manage_options';/);
    assert.match(readFileSync(join(SITE_DIR, 'src/Extension.php'), 'utf8'), /new SnapModeration\(\$minn\)/);
  });
});

describe('the console\'s Snaps (console/console.js, src/AdminConsolePage.php)', { skip: !HAS_SITE && 'no site repo' }, async () => {
  const mod = HAS_SITE ? await import(pathToFileURL(join(SITE_DIR, 'console/console.js')).href) : {};

  it('words a Snap\'s state, its Hide or Show again, a Snap report and the activity log line', () => {
    assert.equal(mod.snapStatus({ public: true }), 'Public');
    assert.equal(mod.snapStatus({ public: true, hidden: true }), 'Hidden by moderators');
    assert.equal(mod.snapStatus({ public: false }), 'Private');
    assert.equal(mod.snapStatus({ gone: true }), 'Deleted by its owner');
    assert.deepEqual(mod.snapAction({ hidden: false }), { hidden: true, label: 'Hide' });
    assert.deepEqual(mod.snapAction({ hidden: true }), { hidden: false, label: 'Show again' });
    assert.equal(mod.snapAction({ gone: true }), null);
    assert.match(mod.playerReportNote({ linesStatus: 'snap', reported: { name: 'Ada' } }), /^A report of one of Ada's snaps\. No chat goes with it/);
    const street = { tsid: 'LLI32G3NUTD100I', label: 'Gregarious Grange' };
    assert.equal(mod.logWords({ kind: 'snap_hide', detail: { caption: 'Hi', street, by: 'Ada' }, delivery: 'stored', player: { id: 7, name: 'Ada' } }), 'hid Ada\'s snap “Hi” taken on Gregarious Grange');
    assert.equal(mod.logWords({ kind: 'snap_unhide', detail: { caption: 'Hi', by: 'Ada' }, delivery: 'stored', player: { id: 7, name: 'Ada' } }), 'showed Ada\'s snap “Hi” again');
    for (const w of [mod.COPY.snapHideConfirm('Ada'), mod.COPY.snapHideNote('Ada'), mod.COPY.snapShowConfirm('Ada'), mod.COPY.snapShowNote, mod.PICTURE_HINT.snap, ...Object.values(mod.COPY.snapNone)]) assert.ok(!/[—–]|Glitch/.test(w), w);
  });

  it('the page: a Snaps panel under the board notes, with its filter; Hide only from a confirm step', () => {
    const page = readFileSync(join(SITE_DIR, 'src/AdminConsolePage.php'), 'utf8');
    assert.match(page, /public const ASSET_KEY = 'skin-(2[2-9]|[3-9]\d)';/);
    const boards = page.slice(page.indexOf('data-console-tabpanel="boards"'), page.indexOf('data-console-tabpanel="community"'));
    assert.match(boards, /<ul class="console-snaplist" data-console-snaps hidden><\/ul>/);
    for (const show of ['reported', 'public', 'hidden']) assert.match(boards, new RegExp(`data-show="${show}"`));
    assert.match(page, /data-console-player-report-snap hidden/);
    const src = readFileSync(join(SITE_DIR, 'console/console.js'), 'utf8');
    const set = src.slice(src.indexOf('function setSnapHidden('), src.indexOf("$('[data-console-snap-filter]')"));
    assert.match(set, /dialog\(hidden \? COPY\.snapHideConfirm/);
    assert.match(set, /api\.call\('admin\/snap_hide', \{ method: 'POST', body: \{ id: s\.id, hidden \} \}\)/);
    assert.doesNotMatch(src.slice(src.indexOf('function renderSnaps('), src.indexOf('async function loadSnaps(')), /innerHTML/);
  });
});

/**
 * Regression tests for #1467 (Faereluth, 103 Froughtful Villa Apartments):
 * 1. Twin-Pod divider gap + multi-pod seam polish:
 *    - `twin`'s left pod frame (`room_frame1a`) renders in `bogApartmentHoleForeground` (`zIndex = 85`, above avatar)
 *      with NO duplicate in `podsBack`, masked cleanly so its right edge overlaps `room_frame4a` (`x = 535..576`)
 *      without covering the right pod's interior (`bgR` starts at `x = 585`).
 *    - Foreground pod-divider threshold lips seal the curved underside corner gap on `twin`, `loft`, and `grand`.
 * 2. Door placement (`twin`, `stacked`, `grand`):
 *    - Symmetrical front-facing `door_asset_bottletree_exit` replaces 3/4 side-angled `door_asset_interior1`.
 *    - Seated on the actual back-wall-to-floor seam (`twin` 444, `stacked` 570, `grand` 266) with wallSwitch raised beside it.
 *    - `_worldHitW` / `_worldHitH` / `_worldHitBelow` keep both the raised door arch AND the floor walk line clickable
 *      and Enter-reachable, and `bogAllPodBounds` keeps doorway exclusion spanning from door arch down to pod floor.
 * 3. Open Loft (`loft`) ceiling exit ladder + visual affordance:
 *    - `bog-loft-ladder` `yTop = 256` keeps avatar feet inside the pod and head cleanly under the `y = 150` ceiling hatch.
 *    - Ceiling hatch renders warm backlit glow, rim sprite, and crisp upward-arrow + "Exit" world-label plaque
 *      (marked with `markWorldLabel` so Snaps hide it cleanly).
 *    - Registered `apartment_door` target sets `state.ceilingExit = true` for `loft` (and omits it on standard doors).
 *    - Ceiling hatch hit box covers hatch + Exit plaque + top rungs (`y = 102..266`) so hover/click/Enter work at `y = 256`
 *      and `y = 300`, without accidentally triggering from the main floor (`y = 496`).
 *    - Owner & visitor parity verified across all 3 fixes.
 *
 * Run: node --test tests/bog-apartment-1467.test.js
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

import { Display, FakeEl, chain, fakePixi } from './fake-scene.js';

class FakeSource { constructor() { this.destroyed = false; } emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); this.label = o.label || ''; this.destroyed = false; } }
FakeTexture.EMPTY = new FakeTexture();
FakeTexture.from = () => new FakeTexture();
class FakeTexSprite extends Display { constructor(texture) { super(); this.texture = texture; } }
class FakeContainer extends Display { constructor() { super(); delete this.anchor; } }
class FakeText extends Display {
  constructor(opts = {}) {
    super();
    this.text = opts.text ?? '';
    this.style = opts.style ?? {};
  }
}
class RecordingGraphics extends Display {
  constructor() {
    super();
    this.rects = [];
    this.roundRects = [];
    this.polys = [];
    this.ellipses = [];
    this.fills = [];
  }
  rect(x, y, w, h) { this.rects.push({ x, y, w, h }); return this; }
  roundRect(x, y, w, h, r) { this.roundRects.push({ x, y, w, h, r }); return this; }
  poly(pts) { this.polys.push(pts); return this; }
  ellipse(x, y, rx, ry) { this.ellipses.push({ x, y, rx, ry }); return this; }
  fill(v) { this.fills.push(v); return this; }
  stroke() { return this; }
}

const testPixi = new Proxy(
  {
    Container: FakeContainer,
    Graphics: RecordingGraphics,
    Text: FakeText,
    ImageSource: FakeSource,
    Texture: FakeTexture,
    Sprite: FakeTexSprite,
    Rectangle: class { constructor(x, y, w, h) { Object.assign(this, { x, y, w, h }); } },
  },
  { get: (t, k) => (k in t ? t[k] : fakePixi[k]) },
);
globalThis.PIXI = testPixi;
globalThis.Image ??= class { set src(_) {} };
const docBefore = globalThis.document;
globalThis.document = {
  baseURI: 'https://groddle.localhost/',
  createElement: (t) => new FakeEl(t),
  createTextNode: (t) => ({ text: t }),
  head: new FakeEl('head'),
  body: new FakeEl('body'),
  getElementById: () => null,
  querySelector: () => null,
};

const { FROUGHTFUL_VILLA_TSID } = await import('../public/js/bog-apartments.js?v=6451e660');
const { setBogApartment } = await import('../public/js/apartment.js?v=cce37148');
const {
  BOG_APARTMENT,
  BOG_APARTMENT_STYLES,
  BOG_APARTMENT_TEXT,
  BOG_DECO_SPRITES,
  BOG_STYLE_META,
  bogAllPodBounds,
  bogApartmentClimbWalls,
  bogApartmentDoorSprite,
  bogApartmentHoleForeground,
  bogApartmentSwitchSprite,
  bogStyleSpec,
  setActiveBogStyle,
} = await import('../public/js/bog-apartment.js?v=6e44e7be');
const { spriteWorldHitBox, pointInHitBox } = await import('../public/js/pick.js?v=2ce6fadc');
const { avatarHitBox, boxesTouch } = await import('../public/js/reach.js?v=1cb48301');
const { WORLD_LABEL_FLAG, shownWorldLabels, withoutWorldLabels } = await import('../public/js/world-text.js?v=965e337a');
const { homesFeature, visitorHomeScene } = await import('../public/js/features/homes-feature.js?v=4d6ad394');

const ROOT = join(import.meta.dirname, '..');

after(() => {
  setBogApartment(false);
  setActiveBogStyle('twin');
  if (docBefore === undefined) delete globalThis.document;
  else globalThis.document = docBefore;
});

function collectNodes(node, out = []) {
  if (!node) return out;
  out.push(node);
  for (const c of node.children || []) collectNodes(c, out);
  return out;
}

const TEX_DEPS = {
  textureFromUrl: (url) => new FakeTexture({ label: url }),
  decoUrl: (s) => `/assets/decos/groddle/${s}.webp`,
  anchorBottomCentre: (spr) => { spr.anchor.set(0.5, 1); },
  isLoaded: () => true,
  onLoaded: () => {},
};

function homeEngine() {
  const registered = [];
  const data = {};
  const base = {
    PIXI: testPixi,
    entityLayer: new Display(),
    fxLayer: new Display(),
    param: () => null,
    save() {},
    refreshHomeScene() {},
    setData: (k, v) => { data[k] = v; },
    toast() {},
    playSound() {},
    pushActivity() {},
    inv: {},
    pc: { level: 60, imagination: 1_000_000 },
    player: { x: BOG_APARTMENT.arriveX, y: BOG_APARTMENT.floorY },
    homeContext: () => ({ inHome: true, owned: true, room: 'interior', style: 'firebog' }),
    homeOwned: () => true,
    register(t) { registered.push(t); return t; },
    unregister() {},
    spawnGarden(opts) { return { sprite: new Display(), state: { garden: opts.garden || {} } }; },
    query: () => null,
    streetSlot: () => ({}),
    homeTravel: () => Promise.resolve({ ok: true }),
    registered,
    data,
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : typeof k === 'symbol' ? undefined : chain) });
}

describe('#1467 (1): Twin-Pod foreground left frame + multi-pod underside divider lips', () => {
  it('mounts twin left pod frame in bogApartmentHoleForeground masked cleanly over room_frame4a without covering bgR (x=585), with zero duplicate in podsBack', () => {
    const eng = homeEngine();
    homesFeature.restore(
      {
        apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 103, label: '103 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
        apartment: { place: 'apartment', bogLayout: 'twin', starterKit: true },
      },
      eng,
    );
    const built = homesFeature.homeScene('interior', eng);
    built.spawnTargets();
    built.enter();

    // Zero duplicate pod frames in podsBack / background.
    const bgFrames = collectNodes(built.background).filter((n) => String(n.label || '').startsWith('bog-pod-frame-'));
    assert.deepEqual(bgFrames.map((n) => n.label), [], 'no pod frames left behind avatar in podsBack');

    const fg = eng.entityLayer.children.find((n) => n.label === 'bog-ladder-hole-foreground');
    assert.ok(fg);
    assert.equal(fg.zIndex, 85);

    const leftFrame = fg.children.find((n) => n.label === 'bog-pod-frame-left');
    const rightFrame = fg.children.find((n) => n.label === 'bog-pod-frame-right');
    assert.ok(leftFrame, 'twin left pod frame mounted in foreground above avatar');
    assert.ok(rightFrame, 'twin right pod frame mounted in foreground above avatar');
    assert.equal(leftFrame.zIndex, 0);
    assert.equal(rightFrame.zIndex, 0);
    assert.ok(fg.children.indexOf(leftFrame) < fg.children.indexOf(rightFrame), 'left frame drawn behind right frame in foreground');

    // Left frame mask overlaps room_frame4a (x >= 535) while stopping strictly before right pod bgR (x = 585).
    assert.ok(leftFrame.mask, 'twin left pod frame carries a clip mask');
    assert.equal(leftFrame.mask.label, 'bog-twin-left-frame-mask');
    assert.equal(leftFrame.mask.rects.length, 1);
    const mr = leftFrame.mask.rects[0];
    assert.equal(mr.x, 140);
    assert.equal(mr.y, 95);
    assert.equal(mr.h, 355);
    const maskRight = mr.x + mr.w;
    assert.ok(maskRight >= 555 && maskRight < 585, `twin left frame mask right edge ${maskRight} overlaps room_frame4a (535..585) without covering bgR (585)`);

    // Visitor parity for twin foreground frames & mask.
    const visEng = homeEngine();
    const visBuilt = visitorHomeScene(
      visEng,
      {
        owner: { id: 103, name: 'Faereluth' },
        home: { owned: true, style: 'firebog' },
        homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { bogLayout: 'twin', placed: [] } },
        key: true,
        insideApartment: true,
      },
      'apartment',
      { apartmentStreet: FROUGHTFUL_VILLA_TSID, lot: 103 },
    );
    visBuilt.populate(visEng);
    const visBgFrames = collectNodes(visBuilt.background).filter((n) => String(n.label || '').startsWith('bog-pod-frame-'));
    assert.deepEqual(visBgFrames, [], 'visitor twin has zero pod frames in podsBack');
    const visFg = visEng.entityLayer.children.find((n) => n.label === 'bog-ladder-hole-foreground');
    const visLeft = visFg.children.find((n) => n.label === 'bog-pod-frame-left');
    assert.ok(visLeft && visLeft.mask, 'visitor twin left pod frame is in foreground with clip mask');
  });

  it('adds foreground pod-divider threshold lips sealing underside corner gaps on twin, loft, and grand (and none on stacked)', () => {
    const expected = {
      twin: [{ id: 'left-right', x: 480, y: 398, w: 68, h: 50 }],
      loft: [{ id: 'left-right', x: 708, y: 506, w: 30, h: 34 }],
      grand: [{ id: 'upper-seam', x: 626, y: 304, w: 48, h: 36 }],
      stacked: [],
    };
    for (const [style, expLips] of Object.entries(expected)) {
      const fg = bogApartmentHoleForeground({ PIXI: testPixi }, TEX_DEPS, style);
      const lips = fg.children.filter((n) => String(n.label || '').startsWith('bog-pod-divider-lip-'));
      assert.equal(lips.length, expLips.length, `${style}: expected ${expLips.length} divider lip(s)`);
      for (let i = 0; i < expLips.length; i += 1) {
        const lip = lips[i];
        const exp = expLips[i];
        assert.equal(lip.label, `bog-pod-divider-lip-${exp.id}`);
        assert.equal(lip.zIndex, 2, `${style}: divider lip sits above pod frames (0) and below hole aprons (5)`);
        assert.equal(lip.roundRects.length, 1);
        assert.deepEqual(
          { x: lip.roundRects[0].x, y: lip.roundRects[0].y, w: lip.roundRects[0].w, h: lip.roundRects[0].h },
          { x: exp.x, y: exp.y, w: exp.w, h: exp.h },
          `${style}: divider lip bounds match`,
        );
        assert.equal(lip.rects.length, 1, `${style}: divider lip has bottom POD_FRAME_EDGE trim`);
      }
    }
  });
});

describe('#1467 (2): Front-facing Bottletree exit doors seated on back-wall seam (twin, stacked, grand)', () => {
  it('replaces door_asset_interior1 with door_asset_bottletree_exit (aspect ~0.845) on twin, stacked, and grand', () => {
    assert.equal(BOG_DECO_SPRITES.includes('door_asset_bottletree_exit'), true);
    assert.equal(BOG_DECO_SPRITES.includes('door_asset_interior1'), false);
    assert.equal(existsSync(join(ROOT, 'public/assets/decos/groddle/door_asset_bottletree_exit.webp')), true);

    const cases = [
      { style: 'twin', podId: 'right', doorY: 444, floorY: 496 },
      { style: 'stacked', podId: 'lower', doorY: 570, floorY: 612 },
      { style: 'grand', podId: 'upperRight', doorY: 266, floorY: 304 },
    ];
    for (const c of cases) {
      const spec = bogStyleSpec(c.style);
      const pod = spec.pods.find((p) => p.id === c.podId);
      assert.equal(spec.door.sprite, 'door_asset_bottletree_exit', `${c.style}: uses symmetrical Bottletree exit door`);
      assert.equal(spec.door.y, c.doorY, `${c.style}: door seated on back-wall-to-floor seam`);
      const seamY = pod.y + 0.71 * pod.h;
      const lip = spec.door.y - seamY;
      assert.ok(lip >= 8 && lip <= 12, `${c.style}: threshold lip ${lip.toFixed(1)}px sits 8..12px onto floor`);
      const aspect = spec.door.w / spec.door.h;
      assert.ok(Math.abs(aspect - 382 / 452) < 0.03, `${c.style}: door aspect ${aspect.toFixed(3)} matches 382x452 natural ratio`);
      assert.ok(spec.door.y - spec.door.h > pod.inner.y, `${c.style}: door top clears pod ceiling`);

      // Twin door sits cleanly below wall_shelf1 (y = 286).
      if (c.style === 'twin') {
        const shelf = pod.decor.find((d) => d.sprite === 'wall_shelf1');
        assert.ok(spec.door.y - spec.door.h > shelf.y, 'twin door top stays below wall_shelf1');
      }

      // Door hit box spans from door arch top all the way down to floorY walk line!
      const doorSpr = bogApartmentDoorSprite({ PIXI: testPixi }, TEX_DEPS, c.style);
      const box = spriteWorldHitBox(doorSpr, 0);
      assert.equal(box.top, spec.door.y - spec.door.h, `${c.style}: hit box top covers door arch`);
      assert.equal(box.bottom, c.floorY, `${c.style}: hit box bottom reaches floorY walk line`);
      assert.equal(pointInHitBox(box, spec.door.x, spec.door.y - spec.door.h / 2), true, `${c.style}: clicking door art hits`);
      assert.equal(pointInHitBox(box, spec.door.x, c.floorY - 2), true, `${c.style}: clicking floor doorway mat hits`);
      assert.equal(boxesTouch(avatarHitBox(spec.door.x, c.floorY), box), true, `${c.style}: avatar on floorY touches door for Enter`);

      // Wall switch sits nicely beside the raised door and remains within Enter reach from floorY.
      const swSpr = bogApartmentSwitchSprite({ PIXI: testPixi }, c.style);
      const swBox = spriteWorldHitBox(swSpr, 0);
      assert.ok(spec.wallSwitch.y < spec.door.y && spec.wallSwitch.y > spec.door.y - spec.door.h, `${c.style}: wallSwitch vertically beside door`);
      assert.equal(boxesTouch(avatarHitBox(spec.wallSwitch.x, c.floorY), swBox), true, `${c.style}: avatar on floorY reaches wallSwitch`);

      // bogAllPodBounds doorway exclusion spans from raised door arch top down to pod floor!
      const podBounds = bogAllPodBounds(c.style).find((p) => p.podId === c.podId);
      assert.ok(podBounds.door, `${c.style}: entrance pod exports door bounds`);
      assert.equal(podBounds.door.top, Math.round(spec.door.y - spec.door.h - spec.y0));
      assert.equal(podBounds.door.bottom, Math.round(c.floorY - spec.y0));
    }
  });
});

describe('#1467 (3): Open Loft (loft) ceiling ladder yTop=256, visual Exit affordance, target state, and reachability', () => {
  it('raises bog-loft-ladder yTop to 256 so feet stay inside pod and head sits cleanly under y=150 ceiling hatch', () => {
    const ladders = bogApartmentClimbWalls('loft');
    assert.equal(ladders.length, 1);
    assert.equal(ladders[0].id, 'bog-loft-ladder');
    assert.equal(ladders[0].x, 1240);
    assert.equal(ladders[0].yTop, 256);
    assert.equal(ladders[0].yBot, 855);

    const avTop = avatarHitBox(1240, 256);
    assert.ok(avTop.top >= 140 && avTop.top <= 156, `avatar head (${avTop.top}) tucks cleanly under y=150 ceiling hatch`);
    assert.equal(avTop.bottom, 266, 'avatar feet stay safely inside pod');
  });

  it('renders backlit glow + upward-arrow Exit sign plaque (worldLabel-hygienic) and reliable click/Enter hitbox on loft hatch', () => {
    const doorSpr = bogApartmentDoorSprite({ PIXI: testPixi }, TEX_DEPS, 'loft');
    assert.equal(doorSpr.label, 'bog-apartment-door');
    assert.equal(doorSpr._ceilingExit, true);
    assert.equal(doorSpr._worldHitW, 120);
    assert.equal(doorSpr._worldHitH, 164);
    assert.equal(doorSpr._worldHitBelow, 110);

    const nodes = collectNodes(doorSpr);
    const glow = nodes.find((n) => n.label === 'bog-ceiling-exit-glow');
    const rim = nodes.find((n) => n.label === 'bog-ceiling-exit-rim');
    const sign = nodes.find((n) => n.label === 'bog-ceiling-exit-sign');
    const plaque = nodes.find((n) => n.label === 'bog-ceiling-exit-plaque');
    const lbl = nodes.find((n) => n.label === 'bog-ceiling-exit-label');
    assert.ok(glow && glow.ellipses.length >= 2 && glow.polys.length >= 1, 'warm backlit hatch glow mounted');
    assert.ok(rim, 'hatch rim sprite mounted for hover/reach rim tracing');
    assert.ok(sign && sign[WORLD_LABEL_FLAG] === true, 'Exit sign container flagged as worldLabel');
    assert.ok(plaque && plaque.roundRects.length >= 1 && plaque.polys.length >= 1, 'Exit sign plaque + upward arrow mounted');
    assert.ok(lbl && lbl.text === 'Exit' && lbl[WORLD_LABEL_FLAG] === true, 'Exit world label mounted');

    // Snaps hide the Exit sign world label cleanly and restore it afterward.
    assert.ok(shownWorldLabels(doorSpr).includes(sign));
    withoutWorldLabels(doorSpr, () => {
      assert.equal(sign.visible, false, 'Exit sign hidden during Snap');
    });
    assert.equal(sign.visible, true, 'Exit sign restored after Snap');

    // Hit box covers ceiling hatch (y=102..156), Exit sign (164..188), and top rungs down to y=266.
    const box = spriteWorldHitBox(doorSpr, 0);
    assert.equal(box.left, 1180);
    assert.equal(box.right, 1300);
    assert.equal(box.top, 102);
    assert.equal(box.bottom, 266);
    assert.equal(pointInHitBox(box, 1240, 130), true, 'clicking hatch opening hits');
    assert.equal(pointInHitBox(box, 1240, 176), true, 'clicking Exit sign plaque hits');
    assert.equal(pointInHitBox(box, 1240, 256), true, 'clicking top of ladder hits');

    assert.equal(boxesTouch(avatarHitBox(1240, 256), box), true, 'Enter/touch works at top of climb (y=256)');
    assert.equal(boxesTouch(avatarHitBox(1240, 300), box), true, 'Enter/touch works on upper rungs (y=300)');
    assert.equal(boxesTouch(avatarHitBox(1240, 496), box), false, 'standing on main floor (y=496) does not trigger ceiling exit');
  });

  it('registers state.ceilingExit = true in bogApartmentScene for loft (and omits it for standard styles) and matches visitor sprite', () => {
    for (const style of BOG_APARTMENT_STYLES) {
      const eng = homeEngine();
      homesFeature.restore(
        {
          apartmentAt: { street: FROUGHTFUL_VILLA_TSID, lot: 103, label: '103 Froughtful Villa Apartments', hall: 'Froughtful Villa Apartments' },
          apartment: { place: 'apartment', bogLayout: style, starterKit: true },
        },
        eng,
      );
      const built = homesFeature.homeScene('interior', eng);
      built.spawnTargets();
      built.enter();

      const doorTarget = eng.registered.find((t) => t.classId === 'apartment_door');
      assert.ok(doorTarget, `${style}: apartment_door registered`);
      if (style === 'loft') {
        assert.equal(doorTarget.state.ceilingExit, true, 'loft door target sets state.ceilingExit = true');
        assert.ok(collectNodes(doorTarget.sprite).some((n) => n.label === 'bog-ceiling-exit-label'), 'owner loft hatch has Exit sign');
      } else {
        assert.equal(doorTarget.state.ceilingExit, undefined, `${style}: standard door omits ceilingExit`);
      }
    }

    // Visitor parity for loft ceiling exit sprite & visual affordance.
    const visEng = homeEngine();
    const visBuilt = visitorHomeScene(
      visEng,
      {
        owner: { id: 103, name: 'Faereluth' },
        home: { owned: true, style: 'firebog' },
        homes: { decor: { placed: [] }, cult: { items: [] }, apartment: { bogLayout: 'loft', placed: [] } },
        key: true,
        insideApartment: true,
      },
      'apartment',
      { apartmentStreet: FROUGHTFUL_VILLA_TSID, lot: 103 },
    );
    const spots = visBuilt.populate(visEng);
    assert.equal(spots.exit._ceilingExit, true, 'visitor loft exit sprite marks _ceilingExit');
    assert.ok(collectNodes(spots.exit).some((n) => n.label === 'bog-ceiling-exit-label'), 'visitor loft exit renders Exit sign');
    assert.equal(spots.exit._worldHitW, 120);
    assert.equal(spots.exit._worldHitH, 164);
    assert.equal(spots.exit._worldHitBelow, 110);

    // No em-dashes or en-dashes in any player-facing Bog Apartment copy.
    const copy = [
      ...Object.values(BOG_STYLE_META).flatMap((m) => [m.name, m.shortName, m.desc]),
      BOG_APARTMENT_TEXT.switchLabel,
      BOG_APARTMENT_TEXT.switchOffTip,
      BOG_APARTMENT_TEXT.switchOnTip,
      BOG_APARTMENT_TEXT.decorateNote,
      BOG_APARTMENT_TEXT.styleTip,
      BOG_APARTMENT_TEXT.layoutNote,
    ];
    for (const s of copy) {
      assert.equal(/[—–]/.test(s), false, `no em/en-dashes in: ${s}`);
    }
  });
});

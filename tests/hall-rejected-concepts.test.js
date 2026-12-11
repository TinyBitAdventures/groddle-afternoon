/**
 * The Hall of Rejected Concepts (G73): js/hall-rejected-concepts.js (layout
 * and room), its street JSON (tools/build-tower-rooms.mjs), the exhibit art
 * (tools/hall-concepts-art/build.py -> js/hall-concepts-art.js), the Wall
 * Buttons in features/mid-tower-feature.js, and (G86) the widget by the first
 * window (tools/hall-concepts-art/widget.py) and the wall tint.
 * Run: node --test tests/hall-rejected-concepts.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertStreetGeometry } from '../public/js/street-model.js?v=b305b14d';
import {
  CLICK_ANYWHERE,
  HALL,
  HALL_ART,
  HALL_ART_ROOT,
  HALL_BUTTON_CLASS,
  HALL_EXHIBITS,
  HALL_TSID,
  HALL_WIDGET,
  STAND,
  WALL_BUTTON,
  hallLayout,
} from '../public/js/hall-rejected-concepts.js?v=621b1b76';
import { MEZZ, MEZZANINE_TSID, midTowerRoomByTsid } from '../public/js/tower-mid-rooms.js?v=a79baf7a';

const spike = join(dirname(fileURLToPath(import.meta.url)), '..');
const gsjs = join(spike, '../glitch-GameServerJS');
const streets = join(spike, 'public/assets/streets');
const street = (tsid) => JSON.parse(readFileSync(join(streets, `${tsid}.json`), 'utf8'));
const index = JSON.parse(readFileSync(join(streets, 'index.json'), 'utf8')).streets;
const hall = midTowerRoomByTsid(HALL_TSID);
const client = join(spike, '../glitch-client');

/** WebP canvas size from its RIFF header (VP8 / VP8L / VP8X). */
function webpSize(file) {
  const b = readFileSync(file);
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
  }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

describe('Hall of Rejected Concepts: the room', () => {
  it('is written and indexed under hub 96 with the source name', () => {
    const json = street(HALL_TSID);
    assert.equal(json.label, 'Hall of Rejected Concepts');
    assert.equal(json.reconstructed, true);
    assertStreetGeometry(json);
    assert.equal(index[HALL_TSID].hubId, '96');
    assert.equal(index[HALL_TSID].hubName, 'Jethimadh Tower: Mid');
    assert.equal(hall.sourceTsid, 'LA9L33D5CNE3I0J');
  });

  it('keeps the maps name (inc_data_maps_prod.js hub 96)', { skip: !existsSync(gsjs) && 'GSJS checkout not beside this worktree' }, () => {
    const maps = readFileSync(join(gsjs, 'inc_data_maps_prod.js'), 'utf8');
    assert.match(maps, /"LA9L33D5CNE3I0J"\s*:\s*"Hall of Rejected Concepts"/);
  });

  it('joins the Mezzanine both ways: the lobby\'s Hall door to the arrival door, and back', () => {
    const mz = street(MEZZANINE_TSID);
    const h = street(HALL_TSID);
    const into = mz.doors.find((d) => d.id === 'door_mz_hall');
    const back = h.doors.find((d) => d.id === 'door_hall_mezzanine');
    assert.equal(into.connect.street, HALL_TSID);
    assert.equal(back.connect.street, MEZZANINE_TSID);
    assert.deepEqual(into.connect.arrive, { x: back.x, y: back.y });
    assert.deepEqual(back.connect.arrive, { x: into.x, y: into.y });
    assert.equal(into.connect.arrive.x, HALL.doorX - HALL.bounds.l);
    assert.equal(back.connect.arrive.x, MEZZ.hallDoorX - midTowerRoomByTsid(MEZZANINE_TSID).bounds.l);
  });

  it('labels the doors with plaques (V: "Mezzanine" over the arrival door, "Hall of Rejected Concepts" in the lobby)', () => {
    const signs = (room) => room.decos.filter((d) => d.signText).map((d) => d.signText);
    assert.ok(signs(hall).includes('Mezzanine'));
    assert.ok(signs(hall).includes('Exhibits'));
    assert.ok(signs(midTowerRoomByTsid(MEZZANINE_TSID)).includes('Hall of Rejected\nConcepts'));
  });

  it('uses only decos on disk and keeps 300 px of world under its floor', () => {
    const decos = join(spike, 'public/assets/decos/groddle');
    for (const d of [...hall.decos, ...hall.doors]) assert.ok(existsSync(join(decos, `${d.sprite}.webp`)), d.sprite);
    assert.ok(hall.bounds.b - HALL.floor >= 300);
  });
});

describe('Hall of Rejected Concepts: the exhibits', () => {
  it('stand in the recorded order, left to right, inside the walls', () => {
    assert.deepEqual(HALL_EXHIBITS.map((e) => e.id), [
      'rube', 'fox', 'craftybot', 'butler', 'deimaginators', 'street_spirits', 'bunny', 'dragons',
      'vendors', 'wish_dolly', 'playerator', 'tools', 'stactus', 'avatars',
    ]);
    const xs = HALL_EXHIBITS.map((e) => e.x);
    assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
    assert.ok(xs[0] > HALL.arrowX && xs.at(-1) < HALL.bounds.r - 200);
  });

  it('do not overlap their neighbours (pieces and plinths)', () => {
    const spans = hallLayout().map((ex) => {
      const parts = [...ex.pieces.map((p) => [p.x - p.w / 2, p.x + p.w / 2])];
      if (ex.plinth) parts.push([ex.x - ex.plinth.box / 2, ex.x + ex.plinth.box / 2]);
      return [Math.min(...parts.map((p) => p[0])), Math.max(...parts.map((p) => p[1]))];
    });
    for (let i = 1; i < spans.length; i += 1) assert.ok(spans[i][0] > spans[i - 1][1], `${HALL_EXHIBITS[i].id} overlaps ${HALL_EXHIBITS[i - 1].id}`);
  });

  it('use only the CC0 museum_* renders, at their SWF stage size (@3x files)', () => {
    const used = new Set(['museum_stand_1', ...HALL_EXHIBITS.flatMap((e) => e.pieces.map(([art]) => art))]);
    assert.deepEqual([...used].sort(), Object.keys(HALL_ART).sort());
    for (const [name, art] of Object.entries(HALL_ART)) {
      const file = join(spike, 'public', HALL_ART_ROOT, art.file);
      assert.ok(existsSync(file), name);
      assert.match(art.file, /^museum_\w+@3x\.webp$/);
      assert.deepEqual(webpSize(file), [art.w * 3, art.h * 3], name);
      assert.ok(art.w <= art.stage[0] && art.h <= art.stage[1], name);
    }
  });

  it('rest on their plinths, or on the floor at the back line', () => {
    for (const ex of hallLayout()) {
      for (const p of ex.pieces) {
        if (ex.plinth) assert.equal(p.y, HALL.back - STAND.h + STAND.rest, ex.id);
        else assert.ok(p.y <= HALL.back, ex.id);
      }
      assert.ok(ex.button.y < HALL.floor && ex.button.y > HALL.floor - 200, `${ex.id} button within reach`);
    }
  });

  it('raise the recorded captions (V, approved 2026-10-23), one per exhibit, and keep short names', () => {
    for (const ex of HALL_EXHIBITS) {
      assert.ok(ex.label.length < 40, ex.id);
      assert.ok(ex.caption && ex.caption.length > 20, ex.id);
    }
    const byId = Object.fromEntries(HALL_EXHIBITS.map((ex) => [ex.id, ex.caption]));
    assert.equal(byId.bunny, 'A bunny. Why? Because bunny.');
    // V and the Tribute Blog's displays post both spell it with a capital I.
    assert.equal(byId.deimaginators, 'Various concepts for the DeImaginators');
    assert.match(byId.stactus, /^The Stactus was a jenga-like building game/);
    assert.equal(new Set(Object.values(byId)).size, HALL_EXHIBITS.length);
  });
});

describe('Hall of Rejected Concepts: the Tribute Blog displays post (johnexploresur.tumblr.com/post/58190004351)', () => {
  // The blog's transcript of every display, in walking order (reference only; checked against V).
  const BLOG = [
    'The original idea for the Rube called for a Spongebobbian country rube character.',
    'The Fox, before being injected with a dose of Quagmirian creepyness',
    'The original Craftybot had a slightly more modern look. The style was later used for the Play Cube item',
    'The original idea for the Butler was to be a re-animated corpse of a dead Glitch',
    'Various concepts for the DeImaginators',
    'Early concepts for the Groddle Street Spirits',
    'A bunny. Why? Because bunny.',
    'An idea for evolving pet Dragons',
    'Original concepts for the Food and Gardening Vendors.',
    'Bluto\'s Wish Dolly idea. The doll was to grant the owner a wish a day.',
    'The Playerator was a precursor to the Play Cube',
    'A multitude of additional premium tools were designed but yet to be implemented.',
    'The Stactus was a jenga-like building game where multiple players collect and stack balls to make structures.',
    'Early concepts for the Avatar',
  ];

  it('shows every display the blog lists, in its order, with its words', () => {
    assert.deepEqual(HALL_EXHIBITS.map((ex) => ex.caption), BLOG);
  });

  it('leaves out the three museum renders no display shows (Abbasid, flying kitties, wood tree)', () => {
    const used = HALL_EXHIBITS.flatMap((ex) => ex.pieces.map(([art]) => art));
    for (const art of ['museum_abbasidss_1', 'museum_flyingkitties_1', 'museum_woodtree_1']) assert.ok(!used.includes(art), art);
  });
});

describe('Hall of Rejected Concepts: the widget by the first window (G86)', () => {
  it('is npc_widget.swf widgetWood, its idle loop as rendered by widget.py', () => {
    const plan = JSON.parse(readFileSync(join(spike, 'tools/hall-concepts-art/widget.json'), 'utf8'));
    assert.equal(plan.variant, HALL_WIDGET.variant);
    assert.equal(`${HALL_ART_ROOT}${plan.file}`, HALL_WIDGET.sheet);
    for (const k of ['frames', 'fps', 'cols', 'frameW', 'frameH']) assert.equal(HALL_WIDGET[k], plan[k], k);
    // npc_widget.swf: idle 1-24 (24 repeats 1), 24 fps.
    assert.deepEqual([HALL_WIDGET.frames, HALL_WIDGET.fps], [23, 24]);
    const rows = Math.ceil(HALL_WIDGET.frames / HALL_WIDGET.cols);
    assert.deepEqual(webpSize(join(spike, 'public', HALL_WIDGET.sheet)), [HALL_WIDGET.frameW * HALL_WIDGET.cols * 3, HALL_WIDGET.frameH * rows * 3]);
  });

  it('hovers just right of the first window, clear of the arrow and the Rube', () => {
    const first = HALL.windows[0];
    assert.ok(HALL_WIDGET.x > first + 30 && HALL_WIDGET.x < first + 90);
    assert.ok(HALL_WIDGET.x - HALL_WIDGET.frameW / 2 > HALL.arrowX + 70);
    assert.ok(HALL_WIDGET.x + HALL_WIDGET.frameW / 2 < HALL_EXHIBITS[0].x - 100);
    assert.ok(HALL_WIDGET.y < HALL.floor && HALL_WIDGET.y > HALL.windowSize.bottom);
    assert.equal(hall.widget, HALL_WIDGET);
  });

  it('follows items/npc_widget.js: its label, the variant list, and no player verbs outside tower_quest', { skip: !existsSync(gsjs) && 'GSJS checkout not beside this worktree' }, () => {
    const js = readFileSync(join(gsjs, 'items/npc_widget.js'), 'utf8');
    assert.match(js, new RegExp(`var label = "${HALL_WIDGET.label}";`));
    assert.match(js, /variant : \["widgetGreen","widgetWhite","widgetPink","widgetTin","widgetWood"\]/);
    assert.match(js, /verbs\.talk_to = [\s\S]*?if \(!config\.is_dev\) return \{state:null\};/);
  });

  it('growls the client\'s empty-menu line', { skip: !existsSync(client) && 'glitch-client not beside this worktree' }, () => {
    const as = readFileSync(join(client, 'com/tinyspeck/engine/view/ui/InteractionMenu.as'), 'utf8');
    assert.ok(as.includes(`if (imm.choices.length == 0) {\n\t\t\t\tmodel.activityModel.growl_message = '${HALL_WIDGET.growl}';`));
  });

  it('game.js turns an empty menu with emptyMenuGrowl into that growl', () => {
    const game = readFileSync(join(spike, 'public/game.js'), 'utf8');
    assert.match(game, /if \(!verbs\.length && target\.emptyMenuGrowl\) \{\s*menuTarget = null;\s*toast\(target\.emptyMenuGrowl\);\s*return;/);
  });
});

describe('Hall of Rejected Concepts: the wall (G86)', () => {
  it('names its wall tiles so the feature can tint them olive-gold', () => {
    const tiles = hall.decos.filter((d) => d.sprite === 'jethimadh_int_bg_center');
    assert.ok(tiles.length >= 7);
    assert.deepEqual(tiles.map((d) => d.id), tiles.map((_, i) => `hall_wall_${i}`));
    const mg = street(HALL_TSID).layers.find((l) => l.id === 'middleground');
    assert.equal(mg.decos.filter((d) => /^hall_wall_\d+$/.test(d.id || '')).length, tiles.length);
    // Less red than green and blue (orange -> olive-gold), a little darker overall.
    const [r, g, b] = [HALL.wallTint >> 16, (HALL.wallTint >> 8) & 0xff, HALL.wallTint & 0xff];
    assert.ok(r < b && b < g && g < 0xff);
  });
});

describe('Hall of Rejected Concepts: the floor and the light shafts (G1158)', () => {
  // room_background3a_floor.webp: 3464 x 1240, its slab rows 363..877; rookhall_spotlight.webp: 1260 rows,
  // the shaft brightest near row 160 and gone by row 1000.
  const slabTop = (d) => d.y - d.h + (363 / 1240) * d.h;
  const slabBottom = (d) => d.y - d.h + (877 / 1240) * d.h;

  it('lays a deep dark floor: its back edge ~110 px behind the feet, the plinths at its back, the avatar ~80 px in front', () => {
    assert.ok(HALL.floor - HALL.edge >= 90 && HALL.floor - HALL.edge <= 130, `edge ${HALL.edge}`);
    assert.ok(HALL.back - HALL.edge >= 15 && HALL.back - HALL.edge <= 40, 'plinth feet just in front of the back edge');
    assert.ok(HALL.floor - HALL.back >= 60, 'the avatar walks well in front of the exhibits');
    for (const ex of hallLayout()) if (ex.plinth) assert.equal(ex.plinth.y, HALL.back + STAND.foot, ex.id);
  });

  it('the firebog floor slab covers the hall wall to wall from the edge to past the feet, over the wall tiles', () => {
    const slabs = hall.decos.filter((d) => d.sprite === 'room_background3a_floor').sort((a, b) => a.x - b.x);
    assert.ok(slabs.length >= 3);
    for (const d of slabs) {
      assert.ok(Math.abs(slabTop(d) - HALL.edge) <= 1, `slab top ${slabTop(d)}`);
      assert.ok(slabBottom(d) >= HALL.floor + 100, 'runs well past the walking line');
    }
    // The flat middle 60 % of each slab overlaps the next one's, so their rounded ends never show.
    const flat = slabs.map((d) => [d.x - d.w * 0.3, d.x + d.w * 0.3]);
    assert.ok(flat[0][0] <= HALL.bounds.l + 40 && flat.at(-1)[1] >= HALL.bounds.r - 40);
    for (let i = 1; i < flat.length; i += 1) assert.ok(flat[i][0] <= flat[i - 1][1], `gap before slab ${i}`);
    const walls = hall.decos.filter((d) => d.sprite === 'jethimadh_int_bg_center');
    for (const w of walls) assert.ok(w.y > HALL.edge && w.y <= HALL.edge + 60 && w.z < slabs[0].z, 'wall ends under the slab');
    const json = street(HALL_TSID).layers.find((l) => l.id === 'middleground').decos;
    assert.equal(json.filter((d) => d.sprite === 'room_background3a_floor').length, slabs.length);
  });

  it('hangs two light shafts over each exhibit, bright under the ceiling and fading out over the wall', () => {
    const shafts = hall.decos.filter((d) => d.sprite === 'rookhall_spotlight');
    assert.equal(shafts.length, HALL_EXHIBITS.length * 2);
    for (const ex of HALL_EXHIBITS) assert.equal(shafts.filter((d) => d.x === ex.x).length, 2, ex.id);
    for (const d of shafts) {
      const top = d.y - d.h;
      const bright = top + (160 / 1260) * d.h;
      const gone = top + (1000 / 1260) * d.h;
      // The bright part sits on the wall where the view shows it (it fell 600+ px over the feet before).
      assert.ok(bright > HALL.edge - 400 && bright < HALL.edge - 250, `bright at ${bright}`);
      assert.ok(gone < HALL.edge && gone > HALL.edge - 150, `fades out at ${gone}`);
    }
  });

  it('keeps the window sills ~110 px over the floor\'s back edge and the sign on the wall', () => {
    assert.ok(Math.abs(HALL.edge - HALL.windowSize.bottom - 110) <= 15);
    const sign = hall.decos.find((d) => d.signText === 'Exhibits');
    assert.ok(sign.y < HALL.edge);
  });
});

describe('Hall of Rejected Concepts: the Wall Buttons', () => {
  it('follow items/wall_button.js', { skip: !existsSync(gsjs) && 'GSJS checkout not beside this worktree' }, () => {
    const js = readFileSync(join(gsjs, 'items/wall_button.js'), 'utf8');
    assert.match(js, /var label = "Wall Button";/);
    assert.match(js, /this\.instanceProps\.reset_timer = "1000";/);
    assert.match(js, /this\.instanceProps\.distance = "1000";/);
    assert.match(js, /this\.instanceProps\.switch_mode = "resetting";/);
    assert.match(js, /"id"\s*:\s*"press"/);
    assert.match(js, /return "Press";/);
    assert.match(js, /apiSetTimer\('setAndBroadcastState', 500/);
    assert.deepEqual([WALL_BUTTON.label, WALL_BUTTON.verb, WALL_BUTTON.tooltip, WALL_BUTTON.resetMs, WALL_BUTTON.distance, WALL_BUTTON.lockMs], ['Wall Button', 'press', 'Press', 1000, 1000, 500]);
    for (const f of [WALL_BUTTON.artOut, WALL_BUTTON.artIn]) assert.ok(existsSync(join(spike, 'public', f)), f);
  });

  it('raise the client\'s in-window announcement label', { skip: !existsSync(join(spike, '../glitch-client')) && 'glitch-client not beside this worktree' }, () => {
    const as = readFileSync(join(spike, '../glitch-client/com/tinyspeck/engine/view/gameoverlay/InWindowAnnouncementOverlay.as'), 'utf8');
    assert.ok(as.includes(`'${CLICK_ANYWHERE}'`));
  });

  describe('in the feature', () => {
    const saved = {};
    let feature;
    before(async () => {
      for (const k of ['PIXI', 'Image', 'document']) saved[k] = globalThis[k];
      class Obj {
        constructor() {
          this.anchor = { set() {} };
          this.children = [];
          this.visible = true;
          this.destroyed = false;
        }
        addChild(c) { this.children.push(c); return c; }
        removeChild() {}
        destroy() { this.destroyed = true; }
      }
      class Source { constructor() { this.width = 1; this.height = 1; } on() {} emit() {} resize() { return true; } update() {} }
      class Anim extends Obj { constructor(frames) { super(); this.textures = frames; this.playing = false; } play() { this.playing = true; } }
      class Rectangle { constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); } }
      globalThis.PIXI = { Sprite: Obj, Container: Obj, AnimatedSprite: Anim, Rectangle, ImageSource: Source, Texture: class { constructor(o) { Object.assign(this, o); } } };
      globalThis.Image = class { set src(_u) {} decode() { return new Promise(() => {}); } };
      globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) };
      ({ midTowerFeature: feature } = await import('../public/js/features/mid-tower-feature.js?v=b934dae4'));
    });
    after(() => {
      for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
    });

    function engineAt(x) {
      const layer = new globalThis.PIXI.Container();
      const calls = { data: {}, activity: [], registered: [] };
      const s = street(HALL_TSID);
      const decoViews = new Map(s.layers.flatMap((l) => l.decos).filter((d) => d.id).map((d) => [d.id, { tint: 0xffffff, destroyed: false }]));
      return {
        calls,
        street: s,
        decoViews,
        PIXI: globalThis.PIXI,
        entityLayer: layer,
        player: { x: x - s.bounds.l, y: HALL.floor - s.bounds.t },
        questState: { active: {}, completed: [] },
        setData: (k, v) => { calls.data[k] = v; },
        param: () => null,
        // #1186: the announcement's line goes to the log alone (notify.log), no notice card.
        notify: { log: (t) => calls.activity.push(t) },
        pushActivity: (t) => calls.activity.push(`card:${t}`),
        register: (t) => { calls.registered.push(t); return t; },
        unregister() {},
      };
    }

    it('registers one Wall Button per exhibit, verb Press', () => {
      const engine = engineAt(1000);
      feature.onStreetEnter(engine.street, engine);
      const buttons = engine.calls.registered.filter((t) => t.classId === HALL_BUTTON_CLASS);
      assert.equal(buttons.length, HALL_EXHIBITS.length);
      assert.equal(engine.calls.data.hallExhibits, HALL_EXHIBITS.length);
      assert.deepEqual(feature.verbsFor(buttons[0]).map((v) => [v.id, v.label, v.tooltip]), [['press', 'Press', 'Press']]);
      feature.onStreetClear(engine);
    });

    it('draws the widget playing its idle loop, with no verbs and the growl, and tints the wall', () => {
      const engine = engineAt(700);
      feature.onStreetEnter(engine.street, engine);
      const widget = engine.calls.registered.find((t) => t.classId === HALL_WIDGET.classId);
      assert.ok(widget);
      assert.equal(widget.label, 'Greeterbot Sentry G-42');
      assert.equal(widget.emptyMenuGrowl, 'I have nothing for you!');
      assert.equal(widget.sprite.textures.length, HALL_WIDGET.frames);
      assert.equal(widget.sprite.playing, true);
      assert.deepEqual([widget.sprite.x, widget.sprite.y], [HALL_WIDGET.x - engine.street.bounds.l, HALL_WIDGET.y - engine.street.bounds.t]);
      const last = widget.sprite.textures.at(-1).frame;
      assert.deepEqual([last.x, last.y], [((HALL_WIDGET.frames - 1) % HALL_WIDGET.cols) * HALL_WIDGET.frameW, Math.floor((HALL_WIDGET.frames - 1) / HALL_WIDGET.cols) * HALL_WIDGET.frameH]);
      assert.deepEqual(feature.verbsFor(widget), []);
      assert.equal(feature.runVerb(widget, 'talk_to', engine), true);
      assert.equal(engine.calls.data.hallWidget, 'widgetWood');
      const walls = [...engine.decoViews].filter(([id]) => id.startsWith('hall_wall_'));
      assert.ok(walls.length && walls.every(([, v]) => v.tint === HALL.wallTint));
      assert.equal(engine.calls.data.hallWallTint, HALL.wallTint.toString(16));
      feature.onStreetClear(engine);
      assert.equal(feature._state().widget, null);
    });

    it('a press goes in, raises its caption, and pops out after reset_timer', async () => {
      const engine = engineAt(4560);
      feature.onStreetEnter(engine.street, engine);
      const doc = globalThis.document;
      delete globalThis.document; // no DOM: the announcement goes to the activity log only
      try {
        const stactus = engine.calls.registered.find((t) => t.hallExhibit === 'stactus');
        assert.equal(feature.runVerb(stactus, 'press', engine), true);
        assert.equal(engine.calls.data.hallButton, 'stactus');
        assert.deepEqual(engine.calls.activity, [HALL_EXHIBITS.find((ex) => ex.id === 'stactus').caption]);
        assert.equal(feature._state().hall.find((b) => b.id === 'stactus').pressed, true);
        await new Promise((r) => setTimeout(r, WALL_BUTTON.resetMs + 50));
        assert.equal(feature._state().hall.find((b) => b.id === 'stactus').pressed, false);
        // Out of range (distance 1000): nothing happens, as wall_switch's handler.
        const rube = engine.calls.registered.find((t) => t.hallExhibit === 'rube');
        feature.runVerb(rube, 'press', engine);
        assert.equal(engine.calls.data.midTowerLast, 'hall_far:rube');
        assert.deepEqual(engine.calls.activity, [HALL_EXHIBITS.find((ex) => ex.id === 'stactus').caption]);
      } finally {
        globalThis.document = doc;
        feature.onStreetClear(engine);
      }
    });
  });
});

/**
 * #1006 (a player, 384x748 Brave on a phone): creatures blinked out between animations. Phones
 * run lite mode (G663, since v0.82), where a feature's sheets load on their first draw. The sheet
 * loader handed out a lazy sheet as ready on its 1x1 placeholder, so a clip switch (a Chicken taking
 * off, a crab turning, a spirit's next pose) put the creature on blank frames until the picture came.
 * Now a lazy sheet is ready only once loaded; `clip` (a switch on a creature already shown) gives no
 * frames until then and starts the load, so the clip before holds; `want` loads ahead where the next
 * clip is predictable (a player near a Chicken, a street spirit's paces, a Batterfly being fed).
 * Memory (R59/G663): nothing loads before a creature is drawn or a switch asks for it.
 * Run: node --test tests/lazy-clip-1006.test.js
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

class Emitter {
  constructor() { this.handlers = new Map(); }
  on(ev, fn, ctx) { (this.handlers.get(ev) || this.handlers.set(ev, []).get(ev)).push([fn, ctx]); return this; }
  emit(ev, ...a) { for (const [fn, ctx] of this.handlers.get(ev) || []) fn.apply(ctx, a); return this; }
}
class ImageSource extends Emitter {
  constructor({ resource, label, resolution = 1 }) {
    super();
    Object.assign(this, { resource, label, resolution, width: 1 / resolution, height: 1 / resolution, pixelWidth: 1, pixelHeight: 1 });
  }
  resize(w, h, res) {
    const pw = Math.round(w * res);
    const ph = Math.round(h * res);
    const changed = pw !== this.pixelWidth || ph !== this.pixelHeight;
    Object.assign(this, { width: w, height: h, resolution: res, pixelWidth: pw, pixelHeight: ph });
    return changed;
  }
  update() {}
  unload() {}
}
class Texture {
  constructor({ source, frame, label }) { Object.assign(this, { source, frame, label }); }
}
class Rectangle {
  constructor(x, y, w, h) { Object.assign(this, { x, y, width: w, height: h }); }
}
const requested = [];
class FakeImage {
  set src(url) {
    this._src = url;
    requested.push(url);
    setTimeout(() => {
      this.naturalWidth = 64;
      this.naturalHeight = 32;
      this.onload?.();
    }, 1);
  }
  get src() { return this._src; }
  decode() { return Promise.resolve(); }
}

let T;
let SS;
const saved = {};
before(async () => {
  for (const k of ['PIXI', 'Image', 'document']) saved[k] = globalThis[k];
  globalThis.PIXI = { ImageSource, Texture, Rectangle };
  globalThis.Image = FakeImage;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {} }) }) };
  T = await import('../public/js/textures.js?v=11bd5173');
  SS = await import('../public/js/sprite-sheets.js?v=c1e7c6b1');
});
after(() => {
  for (const [k, v] of Object.entries(saved)) globalThis[k] = v;
});
const tick = () => new Promise((r) => setTimeout(r, 15));
const asked = (name) => requested.filter((u) => u.includes(name)).length;

describe('#1006: a phone never switches a creature to a clip whose sheet has not landed', () => {
  it('lite mode: the chicken scare flying sheet is not offered for a switch before its picture has loaded', async () => {
    SS.setLazySheets(true);
    try {
      const loader = SS.createSheetLoader(globalThis.PIXI);
      // js/chicken-scare.js CHICKEN_SCARE_SHEETS.flying
      const def = { path: 'assets/sprites/animals/npc_chicken_flying.webp', fw: 148, fh: 110, cols: 6, frames: 42 };
      const base = await loader.load(def);
      assert.equal(asked('npc_chicken_flying'), 0, 'registered, not loaded (G663)');
      assert.equal(loader.has(def), true);
      assert.equal(loader.ready(def), false, 'a lazy sheet on its placeholder is not ready');
      // setClip (chicken-scare-feature.js) switches as soon as it has frames: none yet, the walk holds.
      assert.deepEqual(loader.clip(def), [], 'frames handed out off a 1x1 placeholder: the bird vanishes until the sheet lands');
      assert.equal(asked('npc_chicken_flying'), 1, 'asking for the switch starts the load');
      await tick();
      assert.equal(T.isLoaded(base), true);
      assert.equal(loader.ready(def), true);
      const frames = loader.clip(def);
      assert.equal(frames.length, 42);
      assert.equal(frames[0], loader.frames(def)[0], 'the same cached frames');
      assert.equal(asked('npc_chicken_flying'), 1, 'loaded once');
    } finally {
      SS.setLazySheets(false);
    }
  });
  it('want loads ahead and resolves with the picture there; frames still serve a sprite being made', async () => {
    SS.setLazySheets(true);
    try {
      const loader = SS.createSheetLoader(globalThis.PIXI);
      const def = { path: 'assets/sprites/animals/npc_chicken_land.webp', fw: 148, fh: 110, cols: 5, frames: 25 };
      await loader.load(def);
      assert.equal(loader.frames(def).length, 25, 'a new sprite may start on the placeholder (it shows nothing before)');
      const base = await loader.want(def);
      assert.equal(T.isLoaded(base), true);
      assert.equal(loader.ready(def), true);
    } finally {
      SS.setLazySheets(false);
    }
  });
  it('desktop (not lazy): ready once loaded, clip at once', async () => {
    const loader = SS.createSheetLoader(globalThis.PIXI);
    const def = { path: 'assets/sprites/animals/npc_chicken_flying_no_feathers.webp', fw: 148, fh: 110, cols: 6, frames: 42 };
    assert.equal(loader.ready(def), false);
    await loader.load(def);
    assert.equal(loader.ready(def), true);
    assert.equal(loader.clip(def).length, 42);
  });
});

describe('#1006: every clip switch goes through clip(); spawn gates do not wait on a draw that never comes', () => {
  const switches = {
    'public/js/features/chicken-scare-feature.js': /function clipFrames\(name\) \{\s*return loader \? loader\.clip\(/,
    'public/js/features/foxes-feature.js': /function setClip\([^)]*\) \{\s*const frames = loader\.clip\(def\)/,
    'public/js/features/crabs-feature.js': /const frames = def \? loader\.clip\(def\) : \[\]/,
    'public/js/features/heli-kitties-feature.js': /const frames = loader\.clip\(KITTY_SHEETS\[clip\]/,
    // #1276: the street's and the home's Mailboxes switch through js/mailbox-art.js showMailboxClip.
    'public/js/mailbox-art.js': /frames = loader\.clip\(MAILBOX_SHEETS\[clip\]/,
    'public/js/features/street-furniture-feature.js': /showMailboxClip\(entity\.sprite, clip, loader\)/,
    'public/js/features/vendor-npcs-feature.js': /npc\.clip \? loader\.clip\(def\) : loader\.frames\(def\)/,
    'public/js/features/street-spirits-feature.js': /s\.clip \? loader\.clip\(def\) : loader\.frames\(def\)/,
    'public/js/features/animal-mood-feature.js': /return loader \? loader\.clip\(def\) : \[\]/,
    'public/js/features/supply-feature.js': /const frames = sheets\.clip\(def\)/,
  };
  for (const [file, re] of Object.entries(switches)) {
    it(file.replace('public/js/features/', ''), () => assert.match(read(file), re));
  }
  it('rook attack: the rooked pose, the head and the halo wait for their sheets and are asked again', () => {
    const src = read('public/js/features/rook-attack-feature.js');
    assert.match(src, /const frames = def \? loader\.clip\(def\) : \[\];\s*if \(!frames\.length\) return;\s*const loop = ROOKED_LOOPERS/);
    assert.match(src, /if \(!row\.clip\) setRookedClip\(row, -1\);\s*if \(!row\.halo\) addHalo\(engine, row\);/);
    assert.doesNotMatch(src, /head\.textures = loader\.frames\(def\)/);
  });
  it('no switch site is left on frames() of a creature already shown', () => {
    assert.doesNotMatch(read('public/js/features/animal-husbandry-feature.js'), /spr\.textures = loader\.frames\(BATTERFLY_SHEETS\.profile\)/);
    assert.doesNotMatch(read('public/js/features/animal-husbandry-feature.js'), /loader\.frames\(BATTERFLY_SHEETS\.chew\)/);
  });
  it('spawn gates: the Batterflies on has(), the spirit and cubimal figures on want()', () => {
    assert.match(read('public/js/features/animal-husbandry-feature.js'), /if \(!loader\.has\(BATTERFLY_SHEETS\.profile\)\) return;/);
    assert.match(read('public/js/features/street-spirits-feature.js'), /Promise\.all\(\[\.\.\.sheets, \.\.\.\(april \? \[april\.sheet\] : \[\]\)\]\.map\(\(def\) => loader\.want\(def\)\)\)/);
    assert.match(read('public/js/features/cubimal-race-feature.js'), /loader\.want\(def\)\.then/);
    assert.match(read('public/js/features/cubimal-battle-feature.js'), /loader\.want\(def\)\.then/);
  });
  it('the chicken scare holds and retries its clip, and loads its flight when a player comes near', () => {
    const src = read('public/js/features/chicken-scare-feature.js');
    assert.match(src, /rec\.pending = frames\.length \? null : \{ name, loop, onComplete \}/);
    assert.match(src, /function retryClip\(spr, rec\)/);
    assert.match(src, /warmScare\(engine, p\);/);
  });
});

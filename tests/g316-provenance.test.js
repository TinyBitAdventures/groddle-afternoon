/**
 * G316/G317: no file that is neither Tiny Speck's nor our own comes back (untraced
 * art, the CDN loading strips, the licensed stock new_day_fanfare.mp3), and
 * nothing still points at a file that was taken out.
 *
 * 2026-10-29: the six butterfly 3x renders ship again. Their SWF was thought to be
 * a Wayback-only copy, but tinyspeck/glitch-items has the same file
 * (misc/npc/npc_butterfly/npc_butterfly.swf, commit 9a64021, sha1 63bafbd0...).
 * tools/provenance/non-cc0-removed.json lists the removed paths and their bytes.
 *
 * 2026-10-28 (Austin: use all of the original sound): Tiny Speck's own
 * recordings that G317 had also taken out ship again as the originals. They are
 * listed by path and git blob under `restored`, and each may appear only at its
 * own path with its own bytes (research/coverage/g312-provenance.md "Original
 * sounds, 2026-10-28").
 *
 * 2026-10-31 (level builder P6, docs/level-builder/spec.md 10, 11): new art may ship, own work or
 * AI-generated, dedicated CC0 1.0, when a published zone uses it and its provenance is recorded:
 * every gz_ deco file is listed in tools/provenance/new-art.json with the sha256 of its bytes and a
 * licence the publish policy allows, and nothing else new comes in.
 *
 * 2026-11-14 (Austin: "For the before images, I want to use the originals we have from screenshots, not our
 * before AI generations"; lane mapsbefore): Tiny Speck's 2012 Encyclopedia region maps (c1.glitch.bz
 * img/maps_encyclopedia, saved from the Wayback Machine) ship as Tiny Speck's own originals, the "before" of
 * each region on the Maps page, on the footing of the 2026-10-28 call on the original recordings. They are
 * allowed by path and sha256 only: tools/provenance/encyclopedia-maps.json lists each one's saved copy and
 * sha256 and the shipped WebP's path and sha256. Player snaps, videos and anything else from research/ stay out.
 *
 * 2026-11-16 (lane art01, Austin: player snaps may be attached to the prompts, output ships CC0 with
 * provenance): made decos may also be quest-room props (`rooms` and the `code` that draws them, in place of
 * `streets`), and their inputs may name the attached snaps as `ref:` (reference only, never in the repo).
 *
 * 2026-11-17 (lane vviolet, G964): a made deco may belong to a scene outside the quest-room catalog
 * (`scene` and the `code` that draws it), as Le Voyage Violet's stump and spiral stone do.
 *
 * 2026-11-22 (lane corak, G223): a made deco may belong to home street styles (`homeStyles`, the style
 * keys, and the `code` that composes them): each style's built look in js/home-styles-data.js draws it.
 *
 * 2026-11-23 (lane paradk, G1160): a made deco's `scene` may be a Ticket to Paradise course (Cloud Rings'
 * cloud hoop, named in js/paradise-flight.js).
 *
 * 2026-11-17 (lane art45, G922): a made deco may come without a @1.5x copy when its drop holds less than
 * 3 px a unit (Winter Haven's trees, the Outer Mind's head), and a chat may have been given four files.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public');
const REMOVED = JSON.parse(readFileSync(join(root, 'tools/provenance/non-cc0-removed.json'), 'utf8'));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const gitBlob = (buf) => createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');

describe('non-CC0 files stay out (G316/G317)', () => {
  it('no shipped or source file carries the bytes of a removed one', () => {
    const blobs = new Set(Object.keys(REMOVED.blobs));
    assert.ok(blobs.size >= 92);
    // The stock trumpet (Sounddogs, rights withheld) stays out.
    assert.match(Object.values(REMOVED.blobs).join('\n'), /licensed stock audio/);
    assert.ok(REMOVED.paths.includes('public/assets/audio/new_day_fanfare.mp3'));
    const hits = [];
    for (const dir of [join(pub, 'assets'), join(root, 'assets-src')]) {
      for (const f of walk(dir)) {
        if (!/\.(png|jpe?g|webp|gif|svg|mp3|ogg|wav)$/i.test(f)) continue;
        if (blobs.has(gitBlob(readFileSync(f)))) hits.push(relative(root, f));
      }
    }
    assert.deepEqual(hits, []);
  });

  it('the restored Tiny Speck originals sit only at their own paths, byte for byte (2026-10-28)', () => {
    const restored = Object.entries(REMOVED.restored);
    // 40 since report #966: BUTTERFLY_LOTION's unused take gave way to the server's Massage_Butterfly_4.3.
    assert.equal(restored.length, 40);
    const byBlob = new Map(restored);
    for (const [blob, row] of restored) {
      assert.ok(!REMOVED.blobs[blob], `${row.path} is both removed and restored`);
      assert.ok(!REMOVED.paths.includes(row.path), row.path);
      assert.match(row.path, /^public\/assets\/audio\//);
      assert.match(row.source, /^(c2\.glitch\.bz via the Wayback CDX|archive\.org glitch-mmo-tiny-speck-unused-sfx|glitchthegame\.com downloads page)/);
      assert.ok(existsSync(join(root, row.path)), row.path);
      assert.equal(gitBlob(readFileSync(join(root, row.path))), blob, `${row.path}: not the original bytes`);
    }
    const misplaced = [];
    for (const dir of [join(pub, 'assets'), join(root, 'assets-src')]) {
      for (const f of walk(dir)) {
        if (!/\.(mp3|ogg|wav)$/i.test(f)) continue;
        const row = byBlob.get(gitBlob(readFileSync(f)));
        if (row && relative(root, f) !== row.path) misplaced.push(relative(root, f));
      }
    }
    assert.deepEqual(misplaced, []);
  });

  it('no removed path is back, and no code or data names one', () => {
    for (const p of REMOVED.paths) assert.ok(!existsSync(join(root, p)), p);
    // Paths as the game writes them (from assets/), minus files that were replaced in place.
    const gone = REMOVED.paths.filter((p) => p.startsWith('public/') && !existsSync(join(root, p))).map((p) => p.slice('public/'.length));
    const texts = walk(pub).filter((f) => ['.js', '.json', '.html', '.css', '.mjs'].includes(extname(f)) && !f.includes(`${join('assets', 'streets')}`));
    const named = [];
    for (const f of texts) {
      const text = readFileSync(f, 'utf8');
      if (!text.includes('assets/')) continue;
      for (const g of gone) if (text.includes(g)) named.push(`${relative(root, f)} -> ${g}`);
    }
    assert.deepEqual(named, []);
  });
});

describe('Tiny Speck\'s 2012 Encyclopedia maps (2026-11-14)', () => {
  it('ship only from the list, at their own paths byte for byte, under restoration/maps/2012/, and nothing else from research/', () => {
    const list = JSON.parse(readFileSync(join(root, 'tools/provenance/encyclopedia-maps.json'), 'utf8')).regions;
    const rows = Object.values(list);
    assert.ok(rows.length >= 50 && rows.length <= 51, `${rows.length} regions`);
    const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
    const shipped = new Map();
    const saved = new Map();
    for (const e of rows) {
      assert.match(e.source, /^http:\/\/c1\.glitch\.bz\/img\/maps_encyclopedia\/[a-z_]+_\d+\.jpg$/, e.region);
      assert.match(e.local, /^research\/(wayback\/raw\/c1-img\/maps_encyclopedia|coverage\/hunt-maps-2026-11-04\/encyclopedia-760)\/[a-z_]+_\d+\.jpg$/, e.region);
      assert.match(e.shipped.file, /^restoration\/maps\/2012\/[a-z]+\.webp$/, e.region);
      assert.equal(sha(join(pub, e.shipped.file)), e.shipped.sha256, `${e.shipped.file}: not the bytes the list names`);
      shipped.set(e.shipped.sha256, e.shipped.file);
      saved.set(e.sha256, e.local);
    }
    const dir = join(pub, 'restoration/maps');
    assert.deepEqual(walk(dir).map((f) => relative(pub, f)).sort(), rows.map((e) => e.shipped.file).sort(), 'only the listed maps under restoration/maps/');
    // No saved 2012 JPEG anywhere, and no 2012 map anywhere but its own path (compared by size first, then sha256).
    const savedBytes = new Set(rows.map((e) => e.bytes));
    const shippedBytes = new Set(rows.map((e) => e.shipped.bytes));
    const hits = [];
    for (const d of [pub, join(root, 'assets-src')]) {
      for (const f of walk(d)) {
        if (!/\.(png|jpe?g|webp|gif)$/i.test(f)) continue;
        const size = statSync(f).size;
        if (!savedBytes.has(size) && !shippedBytes.has(size)) continue;
        const h = sha(f);
        if (saved.has(h)) hits.push(`${relative(root, f)} is the saved ${saved.get(h)}`);
        if (shipped.has(h) && relative(pub, f) !== shipped.get(h)) hits.push(`${relative(root, f)} is ${shipped.get(h)} out of place`);
      }
    }
    assert.deepEqual(hits, []);
    // The game never draws them: its region maps are the CC0 paintings (repainted-maps.json). The content-key map
    // (js/data-versions.js) only keys their URLs for the Maps page.
    const code = [join(pub, 'game.js'), ...walk(join(pub, 'js')).filter((f) => f.endsWith('.js') && !f.endsWith(join('js', 'data-versions.js')))];
    assert.deepEqual(code.filter((f) => readFileSync(f, 'utf8').includes('restoration/maps/2012')).map((f) => relative(root, f)), []);
  });
});

describe('new art from published zones (level builder P6) and made decos', async () => {
  const homeStylesData = await import('../public/js/home-styles-data.js?v=3059a358');
  it('every gz_ file is listed in tools/provenance/new-art.json or made-decos.json with its bytes, maker and a CC0 1.0 dedication', () => {
    const file = join(root, 'tools/provenance/new-art.json');
    const art = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).art : {};
    const policy = JSON.parse(readFileSync(join(root, 'tools/builder/licence-policy.json'), 'utf8'));
    const sha = (buf) => createHash('sha256').update(buf).digest('hex');
    const decos = join(pub, 'assets/decos/groddle');
    // Groddle's own rebuilt streets' new art (not a zone's) is recorded by hand: made-decos.json.
    const made = JSON.parse(readFileSync(join(root, 'tools/provenance/made-decos.json'), 'utf8')).art;
    for (const f of readdirSync(decos).filter((n) => n.startsWith('gz_'))) {
      const name = f.replace(/(@1\.5x)?\.webp$/, '');
      const row = art[name] || made[name];
      assert.ok(row, `${f}: no provenance row`);
      assert.equal(sha(readFileSync(join(decos, f))), f.includes('@1.5x') ? row.sha256_3 : row.sha256, `${f}: not the bytes its provenance names`);
    }
    for (const [name, row] of Object.entries(art)) {
      assert.equal(policy.licences[row.licence]?.origin, 'new', `${name}: ${row.licence}`);
      assert.ok(row.author && (row.licence !== 'ai-generated' || (row.tool && row.prompt)), `${name}: maker`);
      assert.ok(row.inputs.every((i) => /^(deco:|own:)/.test(i)), `${name}: inputs`);
      assert.ok(existsSync(join(root, row.file)), row.file);
      assert.ok(row.zones.length > 0, `${name}: no zone uses it`);
    }
    // The made decos: AI-generated, each with its model, prompt, inputs and the streets (or quest rooms) that draw it.
    const index = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8')).streets;
    for (const [name, row] of Object.entries(made)) {
      assert.match(name, new RegExp(policy.licences[row.licence].prefix ? `^${policy.licences[row.licence].prefix}` : '^gz_'), name);
      assert.ok(!art[name], `${name}: both a zone's and a made deco`);
      assert.equal(policy.licences[row.licence]?.origin, 'new', `${name}: ${row.licence}`);
      for (const k of policy.licences[row.licence].requires) assert.ok(row[k], `${name}: ${k}`);
      // cc0: Tiny Speck art the game ships outside the deco library (the Outer Mind's style sheet: the Inner Mind's arbito1.swf pieces).
      // swf: a Tiny Speck CC0 source SWF (tinyspeck/glitch-locations) rendered for the prompt, not shipped.
      assert.ok(row.inputs.every((i) => /^(deco:|own:|ref:|cc0:|swf:)/.test(i)), `${name}: inputs`);
      assert.ok(row.inputs.filter((i) => i.startsWith('cc0:')).every((i) => existsSync(join(root, i.slice(4).split(' ')[0]))), `${name}: cc0 inputs ship`);
      assert.ok(row.inputs.filter((i) => i.startsWith('deco:')).every((i) => existsSync(join(decos, `${i.slice(5)}.webp`))), `${name}: library inputs`);
      // Five files given per chat (room 04's tree edits gave four: the CC0 tree and three pictures), numbered in order.
      assert.ok([4, 5].includes(row.inputFiles.length), `${name}: the files given`);
      assert.deepEqual(row.inputFiles.map((f) => f.n), row.inputFiles.map((_, i) => i + 1), `${name}: files in order`);
      // The @1.5x copy only where the drop holds 3 px a unit (G922: no upscaled copies).
      for (const f of [row.file, row.file3].filter(Boolean)) assert.ok(existsSync(join(root, f)), f);
      if (!row.file3) assert.match(row.size, /no @1\.5x copy/, `${name}: says why it has no @1.5x copy`);
      if (row.rooms) {
        // A quest-room prop: the rooms exist and the code that draws them names the deco.
        const roomSrc = readdirSync(join(pub, 'js/quest-rooms')).map((f) => readFileSync(join(pub, 'js/quest-rooms', f), 'utf8')).join('\n');
        assert.ok(row.rooms.length > 0 && row.rooms.every((r) => roomSrc.includes(`id: '${r}'`) || roomSrc.includes(`ROOM_ID = '${r}'`)), `${name}: rooms`);
        // A retired prop (2026-12-19: the light rooms' dish, replaced by Tiny Speck's own) is kept as a record and drawn nowhere.
        if (row.retired) assert.ok(!readFileSync(join(root, row.code), 'utf8').includes(`'${name}'`), `${name}: retired, so ${row.code} no longer draws it`);
        else assert.ok(readFileSync(join(root, row.code), 'utf8').includes(`'${name}'`), `${name}: ${row.code} draws it`);
        assert.ok(row.inputFiles.filter((f) => /^ref:/.test(row.inputs.find((i) => i.includes(f.file)) || '')).every((f) => /reference only/.test(f.source)), `${name}: snaps are reference only`);
        continue;
      }
      if (row.homeStyles) {
        // Home street styles (G223: Coral Caves, tools/home-styles/recipes.mjs): every named style is built and its look draws the deco.
        // A retired prop (2026-12-19: the light rooms' dish, replaced by Tiny Speck's own) is kept as a record and drawn nowhere.
        if (row.retired) assert.ok(!readFileSync(join(root, row.code), 'utf8').includes(`'${name}'`), `${name}: retired, so ${row.code} no longer draws it`);
        else assert.ok(readFileSync(join(root, row.code), 'utf8').includes(`'${name}'`), `${name}: ${row.code} draws it`);
        const { EXTERIOR_STYLES, INTERIOR_STYLES } = homeStylesData;
        for (const key of row.homeStyles) {
          const style = [...EXTERIOR_STYLES, ...INTERIOR_STYLES].find((r) => r.key === key);
          assert.ok(style?.built && style.look, `${name}: ${key} is a built style`);
          assert.ok(JSON.stringify(style.look).includes(`"s":"${name}"`), `${name}: ${key} draws it`);
        }
        assert.ok(row.inputFiles.filter((f) => /^ref:/.test(row.inputs.find((i) => i.includes(f.file)) || '')).every((f) => /reference only/.test(f.source)), `${name}: references are reference only`);
        continue;
      }
      if (row.scene) {
        // A scene built outside the quest-room catalog (G964: Le Voyage Violet, js/purple-journey-scene.js): its code names the deco.
        // A retired prop (2026-12-19: the light rooms' dish, replaced by Tiny Speck's own) is kept as a record and drawn nowhere.
        if (row.retired) assert.ok(!readFileSync(join(root, row.code), 'utf8').includes(`'${name}'`), `${name}: retired, so ${row.code} no longer draws it`);
        else assert.ok(readFileSync(join(root, row.code), 'utf8').includes(`'${name}'`), `${name}: ${row.code} draws it`);
        assert.ok(row.inputFiles.filter((f) => /^ref:/.test(row.inputs.find((i) => i.includes(f.file)) || '')).every((f) => /reference only/.test(f.source)), `${name}: snaps are reference only`);
        continue;
      }
      assert.ok(row.streets.length > 0 && row.streets.every((t) => index[t]), `${name}: streets`);
      // A stand-in for a lost Tiny Speck class (The Greedy Street Spirit's story screens): the street places the
      // class, which has no library art, and street-render.js DECO_TWINS draws the made deco in its place.
      const placedAs = row.standsFor || name;
      if (row.standsFor) {
        assert.ok(!JSON.parse(readFileSync(join(pub, 'assets/decos/manifest.json'), 'utf8')).includes(row.standsFor), `${name}: ${row.standsFor} has library art now`);
        assert.ok(readFileSync(join(pub, 'js/street-render.js'), 'utf8').includes(`${row.standsFor}: '${name}'`), `${name}: DECO_TWINS draws it for ${row.standsFor}`);
        assert.ok(row.inputFiles.filter((f) => /^ref:/.test(row.inputs.find((i) => i.includes(f.file)) || '')).every((f) => /reference only/.test(f.source)), `${name}: snaps are reference only`);
      }
      for (const t of row.streets) {
        const street = JSON.parse(readFileSync(join(pub, index[t].file), 'utf8'));
        // Retired (2026-12-29: the Winter rooms' trees and plants, replaced by Tiny Speck's own): a record, drawn nowhere.
        assert.equal(street.layers.some((l) => l.decos.some((d) => d.sprite === placedAs)), !row.retired, `${name}: ${t} ${row.retired ? 'no longer ' : ''}draws it`);
      }
    }
    // Only gz_ names are new art, and the library manifest stays Tiny Speck's.
    assert.ok([...Object.keys(art), ...Object.keys(made)].every((n) => /^gz_[a-z0-9_]+$/.test(n)));
    assert.ok(!JSON.parse(readFileSync(join(pub, 'assets/decos/manifest.json'), 'utf8')).some((n) => n.startsWith('gz_')));
  });
});

describe('loading-card strips are our own renders (G316)', () => {
  it('every card key points at a strip drawn from the street\'s CC0 layers', async () => {
    const map = JSON.parse(readFileSync(join(pub, 'assets/content/loading-images.json'), 'utf8'));
    const { stripMap, STRIP_DIR } = await import('../tools/loading-strips/build.mjs');
    assert.deepEqual(map, stripMap());
    const streets = JSON.parse(readFileSync(join(pub, 'assets/streets/index.json'), 'utf8')).streets;
    for (const [key, row] of Object.entries(map)) {
      assert.ok(row.local.startsWith(`${STRIP_DIR}/`), key);
      assert.ok(existsSync(join(pub, row.local)), row.local);
      assert.ok(streets[row.tsid], `${key}: ${row.tsid} is a street the renderer can draw`);
    }
    assert.equal(existsSync(join(pub, 'assets/loading')), false, 'the CDN strips are gone');
  });

  it('a street with no strip, or a strip that fails to load, gets the card without a picture', () => {
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    // resolveLoadingStrip answers only from the map, else null; the card then drops the box.
    // cardimg1203: the box (snapBox) calls noPicture when the picture fails to load.
    assert.match(game, /function resolveLoadingStrip\(tsid\) \{[\s\S]*?return null;\n\}/);
    const fx = readFileSync(join(pub, 'js/screen-fx.js'), 'utf8');
    assert.match(fx, /if \(opts\.loadingImg\) \{[\s\S]*?box\.show\(opts\.loadingImg, noPicture\);[\s\S]*?\} else \{\n\s+noPicture\(\);/);
    assert.match(fx, /el\.dataset\.stSnap = 'none';/);
  });
});

describe('sprites, decos and garden art (G316)', () => {
  it('every 3x sprite file exists; the butterfly sheets render the CC0 glitch-items SWF', async () => {
    const { HIRES_SPRITES } = await import('../public/js/sprite-hires.js?v=96f7e608');
    for (const [lo, hi] of HIRES_SPRITES) {
      assert.ok(existsSync(join(pub, lo.split('?')[0])), lo);
      assert.ok(existsSync(join(pub, hi)), hi);
    }
    for (const lo of ['assets/sprites/npc_butterfly__x1_fly-side_png_1354829525.webp', 'assets/sprites/rooks/butterfly-fly-rooked.webp',
      'assets/sprites/quest-rooms/gwendolyn/swoonerfly_fall.webp']) {
      assert.ok(HIRES_SPRITES.has(lo), lo);
      assert.ok(existsSync(join(pub, lo)), `${lo}: the CC0 1x sheet stays`);
    }
    for (const name of ['animals.json', 'characters.json']) {
      const m = JSON.parse(readFileSync(join(root, 'tools/vector-sprites', name), 'utf8'));
      for (const job of m.jobs) assert.ok(!/wayback/i.test(job.swf), `${job.name}: ${job.swf}`);
    }
  });

  it('every manifest deco has its file; renamed twins draw their CC0 SWF render', async () => {
    const names = JSON.parse(readFileSync(join(pub, 'assets/decos/manifest.json'), 'utf8'));
    for (const n of names) assert.ok(existsSync(join(pub, 'assets/decos/groddle', `${n}.webp`)), n);
    const { DECO_TWINS } = await import('../public/js/street-render.js?v=db42dee3');
    // A twin is a library deco, or a made deco standing in for a lost class (made-decos.json standsFor).
    const made = JSON.parse(readFileSync(join(root, 'tools/provenance/made-decos.json'), 'utf8')).art;
    for (const [alias, twin] of Object.entries(DECO_TWINS)) {
      assert.ok(!names.includes(alias), alias);
      assert.ok(names.includes(twin) || made[twin]?.standsFor === alias, twin);
    }
    for (const n of ['patch_grass_2', 'patch_grass_4', 'patch_grass_6']) assert.ok(!names.includes(n), n);
  });

  it('the fruit tree and garden art come from CC0 cells or SWFs', () => {
    const game = readFileSync(join(pub, 'game.js'), 'utf8');
    assert.match(game, /treeFruit: \{ url: 'assets\/sprites\/trants\/frames\/trant_fruit_m7\.webp', whole: true \}/);
    assert.ok(existsSync(join(pub, 'assets/sprites/trants/frames/trant_fruit_m7.webp')));
    // 2026-10-31: the gardens are Tiny Speck's garden_new.swf (CC0 glitch-items), rendered by
    // tools/garden-art/build.mjs; the drawn G316 stand-ins (plot_dry/wet/dirty, bed_frame_wood) retired.
    const art = JSON.parse(readFileSync(join(root, 'tools/garden-art/garden.json'), 'utf8'));
    assert.equal(art.source.repo, 'tinyspeck/glitch-items');
    assert.equal(art.source.path, 'harvestable_resources/garden/garden_new.swf');
    assert.equal(art.source.licence, 'CC0 1.0');
    assert.match(art.source.blob, /^[0-9a-f]{40}$/);
    const sha = (f) => createHash('sha256').update(readFileSync(join(pub, f))).digest('hex');
    for (const [file, row] of Object.entries(art.files)) {
      assert.equal(sha(file), row.sha256, file);
      assert.equal(sha(row.hires), row.sha256_3, row.hires);
    }
    const others = new Set(['bean_garden__x1_1_x1_2_x1_3_x1_4_png_1354836553.webp', 'bean_garden__x1_iconic_png_1354836553.webp', 'garden_new__x1_1_png_1354833270.webp']);
    const listed = new Set(Object.entries(art.files).flatMap(([f, r]) => [f, r.hires].map((p) => p.split('/').pop())));
    for (const f of readdirSync(join(pub, 'assets/sprites/garden'))) assert.ok(listed.has(f) || others.has(f), f);
    for (const f of ['plot_dry.png', 'plot_wet.png', 'plot_dirty.png', 'bed_frame_wood.png']) {
      assert.ok(!existsSync(join(pub, 'assets/sprites/garden', f)), f);
      assert.ok(!game.includes(`assets/sprites/garden/${f}`), f);
    }
    assert.ok(!existsSync(join(root, 'tools/garden-art/build.py')));
  });
});

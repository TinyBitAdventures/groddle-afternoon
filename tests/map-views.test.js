/**
 * The Map's other views (G471): GO buttons in the colour of the region they lead to (MapHubButton.as;
 * GSJS location.js get_map 2996), the world map (glitch-overlays/world_map.fla, HubMapDialog.as) and
 * the subway map (config_prod.js transit_instances map_pos, MapTransit.as), switched from the Map's
 * head. tools/map-views/build.mjs writes js/map-views-data.js and the world map's art from the sources.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HUB_COLOURS, WORLD_MAP } from '../public/js/map-views-data.js?v=07734585';
import { buildHubMapView, goColour, GO_FALLBACK_COLOUR, PUBLIC_HUBS, renderHubMapSvg } from '../public/js/map-graph.js?v=87333d2a';
import { CARD_PICTURE, CARD_PICTURE_MAX, CARDS_MANIFEST, FLA, hubColours, overStop, readWorldMap } from '../tools/map-views/build.mjs';
import { loadFla } from '../tools/overlay-art/xfl-svg.mjs';
import { STATIONS } from '../public/js/subway.js?v=132d381e';
import {
  MAP_VIEW_TITLES,
  SUBWAY_PAPER,
  cubicAt,
  mapViewSubtitle,
  nearestStation,
  renderSubwayMapSvg,
  renderWorldMapSvg,
  subwayPaper,
  subwayPoints,
  subwaySegments,
  worldCharts,
  worldRegionList,
} from '../public/js/map-views.js?v=f79a9580';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const hub = (id) => JSON.parse(read(`public/assets/maps/hubs/hub-${id}.json`));
const INDEX = JSON.parse(read('public/assets/maps/index.json'));

describe('map views builder', () => {
  it('its outputs are up to date with the FLA and GSJS (--check)', () => {
    execFileSync(process.execPath, [join(root, 'tools/map-views/build.mjs'), '--check'], { stdio: 'pipe' });
  });
});

describe('world map (world_map.fla)', () => {
  const ids = Object.keys(WORLD_MAP.regions);

  it('holds the FLA\'s 47 region clips, every one a public region, each inside the 760 x 460 frame', () => {
    assert.equal(ids.length, 47);
    for (const id of ids) {
      assert.ok(PUBLIC_HUBS.has(id), `region_${id} is a public hub`);
      const r = WORLD_MAP.regions[id];
      for (const [x, y] of r.quad) assert.ok(x >= 0 && x <= 760 && y >= 0 && y <= 460, `region_${id} ${x},${y}`);
      assert.ok(existsSync(join(root, 'public', r.card.href)), r.card.href);
    }
    // Groddle Isle as the FLA places it (DOMDocument FlashAICB: region_56 at 443.6, 269.5).
    assert.deepEqual(WORLD_MAP.regions['56'].centre, [479.67, 295.7]);
  });

  it('the charts are the FLA\'s two 760 x 460 JPEGs and the frames one vector file', () => {
    for (const rel of [WORLD_MAP.locked, WORLD_MAP.unlocked]) {
      const buf = readFileSync(join(root, 'public', rel));
      assert.equal(buf.readUInt16BE(0), 0xffd8, `${rel} is a JPEG`);
    }
    const frames = read(`public/${WORLD_MAP.frames}`);
    assert.match(frames, /^<svg [^>]*viewBox="0 0 760 460"/);
    assert.equal((frames.match(/<use /g) || []).length, 47 + 119, 'one frame a region (outlines) and the 119 locked tiles');
    assert.ok(frames.length < 80_000, `${frames.length} bytes`);
  });

  it('the quiet line says how to use it, and the title is the client\'s', () => {
    assert.match(mapViewSubtitle('world', { regions: worldRegionList(INDEX, PUBLIC_HUBS), touch: true }), /^47 regions · tap a region to see it, tap again to open its map/);
    assert.match(mapViewSubtitle('world', { regions: worldRegionList(INDEX, PUBLIC_HUBS) }), /^47 regions · click a region to open its map · red star = you$/);
    assert.equal(MAP_VIEW_TITLES.world, 'World Map');
  });

  it('every region is open (a public region with streets), named from the map index', () => {
    const regions = worldRegionList(INDEX, PUBLIC_HUBS);
    assert.equal(regions.length, 47);
    assert.equal(regions.filter((r) => r.open).length, 47);
    assert.equal(regions.find((r) => r.hubId === '58').name, 'Groddle Meadow');
    assert.equal(worldRegionList(INDEX, new Set()).filter((r) => r.open).length, 0);
  });

  it('draws the locked chart, the painted one through a mask round the open regions, the frames, and you', () => {
    const regions = worldRegionList(INDEX, PUBLIC_HUBS);
    const svg = renderWorldMapSvg(regions, { youHubId: '56' });
    assert.match(svg, /^<svg viewBox="0 0 760 460"/);
    assert.match(svg, /class="world-chart world-chart-locked" href="assets\/maps\/art\/world\/world_map_locked.jpg"/);
    assert.match(svg, /class="world-chart world-chart-open" href="assets\/maps\/art\/world\/world_map_unlocked.jpg"[^>]*mask="url\(#world-reveal\)"/);
    const mask = svg.match(/<mask id="world-reveal"[\s\S]*?<\/mask>/)[0];
    assert.equal((mask.match(/<polygon /g) || []).length, 47);
    assert.equal((svg.match(/class="world-region is-open/g) || []).length, 47);
    assert.match(svg, /<g class="world-region is-open is-you" data-hub="56" data-label="Groddle Forest" tabindex="0" role="button"/);
    assert.match(svg, /<polygon class="map-you world-you" points="479.7,281.7 /);
    // A region the world map does not draw (The Seams, under the ground) has no star (showYouOnWorld).
    assert.doesNotMatch(renderWorldMapSvg(regions, { youHubId: '66' }), /world-you/);
  });

  it('draws the charts\' Retina twins on a Retina screen; a 1x screen gets the 760 files with the twins as data-hi; nothing else moves', () => {
    const regions = worldRegionList(INDEX, PUBLIC_HUBS);
    const lo = renderWorldMapSvg(regions, { youHubId: '56', charts: worldCharts({ dpr: 1 }) });
    assert.match(lo, /class="world-chart world-chart-locked" href="assets\/maps\/art\/world\/world_map_locked\.jpg" data-hi="assets\/maps\/art\/world\/world_map_locked@2x\.webp" width="760" height="460"/);
    assert.match(lo, /class="world-chart world-chart-open" href="assets\/maps\/art\/world\/world_map_unlocked\.jpg" data-hi="assets\/maps\/art\/world\/world_map_unlocked@2x\.webp" width="760" height="460" preserveAspectRatio="none" mask="url\(#world-reveal\)"/);
    const hi = renderWorldMapSvg(regions, { youHubId: '56', charts: worldCharts({ dpr: 2 }) });
    assert.match(hi, /class="world-chart world-chart-locked" href="assets\/maps\/art\/world\/world_map_locked@2x\.webp" width="760" height="460"/);
    assert.match(hi, /class="world-chart world-chart-open" href="assets\/maps\/art\/world\/world_map_unlocked@2x\.webp" width="760" height="460"/);
    assert.doesNotMatch(hi, /data-hi=/, 'already the Retina pair: nothing to swap');
    assert.equal(worldCharts({ dpr: 1, hi: true }).locked, WORLD_MAP.lockedHi, 'a 1x Map drawn past 760 x 460');
    // The frames, hover regions, mask and star are in map units: the same SVG but for the two hrefs.
    const strip = (svg) => svg.replace(/ href="[^"]*world_map_[^"]*"( data-hi="[^"]*")?/g, '');
    assert.equal(strip(hi), strip(lo));
    assert.equal(strip(lo), strip(renderWorldMapSvg(regions, { youHubId: '56' })));
    // Keyed like the subway paper (js/data-urls.js), the twin too.
    const had = globalThis.groddleDataUrl;
    globalThis.groddleDataUrl = (u) => `${u}?v=k4`;
    try {
      assert.match(renderWorldMapSvg(regions, { charts: worldCharts({ dpr: 1 }) }), /href="assets\/maps\/art\/world\/world_map_locked\.jpg\?v=k4" data-hi="[^"]*world_map_locked@2x\.webp\?v=k4"/);
    } finally {
      if (had) globalThis.groddleDataUrl = had;
      else delete globalThis.groddleDataUrl;
    }
  });

  it('the Retina twins are the files their provenance names: sharpened copies of Tiny Speck\'s CC0 charts, CC0 1.0', () => {
    const prov = JSON.parse(read('tools/provenance/world-map-2x.json'));
    const policy = JSON.parse(read('tools/builder/licence-policy.json'));
    assert.equal(prov.format, 'groddle-world-map-2x/1');
    const sha = (buf) => createHash('sha256').update(buf).digest('hex');
    const webpSize = (buf) => {
      assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
      if (chunk === 'VP8X') return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
      const b = buf.readUInt32LE(21);
      return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1];
    };
    const jpegSize = (buf) => {
      for (let i = 2; i + 9 < buf.length;) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const m = buf[i + 1];
        if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
        i += 2 + buf.readUInt16BE(i + 2);
      }
      return null;
    };
    assert.deepEqual(Object.keys(prov.charts).sort(), ['locked', 'unlocked']);
    for (const chart of ['locked', 'unlocked']) {
      const c = prov.charts[chart];
      // The originals stay, byte for byte the FLA's (tools/map-views/build.mjs).
      assert.equal(c.original.file, WORLD_MAP[chart], `${chart}: the 760 x 460 original the game draws`);
      assert.equal(c.x2.file, WORLD_MAP[`${chart}Hi`], `${chart}: the game draws the twin the provenance names`);
      for (const [r, size, dims] of [[c.original, [760, 460], jpegSize], [c.x2, [1520, 920], webpSize]]) {
        assert.deepEqual([r.w, r.h], size, r.file);
        const buf = readFileSync(join(root, 'public', r.file));
        assert.deepEqual(dims(buf), size, r.file);
        assert.equal(buf.length, r.bytes, r.file);
        assert.equal(sha(buf), r.sha256, `${r.file} is the file its provenance names`);
      }
      assert.ok(c.x2.bytes < 450 * 1024, `${c.x2.file} stays under 450 KB`);
      assert.match(c.raw.sha256, /^[0-9a-f]{64}$/);
      assert.deepEqual([c.raw.w, c.raw.h], [2048, 1152]);
      for (const k of ['r', 'g', 'b']) assert.ok(c.gain[k] > 1 && c.gain[k] < 1.2, `${chart} gain ${k}`);
    }
    assert.equal(prov.licence, 'ai-generated');
    for (const k of policy.licences[prov.licence].requires.filter((k) => k !== 'sha256')) assert.ok(prov[k], k);
    for (const k of ['model', 'made', 'madeBy', 'inputs', 'source', 'settings', 'processing', 'knownDifferences']) assert.ok(prov[k], k);
    assert.equal(prov.model, 'GPT Image 2.6 Sunburst');
    assert.equal(prov.tool, 'GPT Image 2.6 Sunburst in T3 Chat canvas');
    assert.equal(prov.madeBy, 'Grok Bot, for Austin Ginder, who directed it');
    assert.equal(prov.settings.startsWith('16:9, High 2K, opaque, 1 image'), true);
    assert.equal(prov.made, '2026-11-13');
    assert.match(prov.source, /^Tiny Speck, CC0: glitch-overlays\/world_map\.fla LIBRARY\/zz_background\/world_map_unlocked\.jpg and world_map_locked\.jpg/);
    assert.ok(/^This is a restoration job, not an illustration job\. Sharpen the attached picture\./.test(prov.prompt) && prov.prompt.length > 1300, 'the prompt in full');
    assert.equal(prov.inputs.length, 2, 'one input a chart, one chat each');
    for (const i of prov.inputs) {
      assert.ok(i.file && i.what && i.chart, `input ${i.n}`);
      assert.match(i.sha256, /^[0-9a-f]{64}$/, `input ${i.n}`);
      assert.match(i.source, /^Tiny Speck, CC0: glitch-overlays\/world_map\.fla/, `input ${i.n}`);
    }
    assert.ok(prov.notes.some((n) => /^Round 1 .*rejected/.test(n)), 'the rejected first round is recorded');
    assert.match(read('public/assets/maps/SOURCE.txt'), /World map charts at 2x \(G471, 2026-11-13\)/);
  });

  describe('hover cards at 2x: each region\'s painting in the thumbnail\'s box', () => {
    const manifest = JSON.parse(read(CARDS_MANIFEST));
    const bg = JSON.parse(read('public/assets/maps/art/bg/backgrounds.json')).regions;
    const sha = (buf) => createHash('sha256').update(buf).digest('hex');
    const card = (id) => read(`public/${WORLD_MAP.regions[id].card.href}`);
    const pictures = (svg) => [...svg.matchAll(/href="data:(image\/[a-z]+);base64,([A-Za-z0-9+/=]+)"/g)].map((m) => ({ type: m[1], buf: Buffer.from(m[2], 'base64') }));
    const webpSize = (buf) => {
      assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
      if (chunk === 'VP8X') return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
      const b = buf.readUInt32LE(21);
      return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1];
    };

    it('every card embeds one WebP of 750 x 455 made from its own region\'s painting, and no thumbnail', () => {
      const ids = Object.keys(WORLD_MAP.regions);
      assert.deepEqual(Object.keys(manifest.cards).sort(), [...ids].sort(), 'one manifest row a card');
      assert.deepEqual(CARD_PICTURE, [750, 455]);
      assert.deepEqual(manifest.picture, CARD_PICTURE);
      for (const id of ids) {
        const row = manifest.cards[id];
        // Every region on the world map has a painting today; a card without one would keep its thumbnail.
        assert.ok(row.painting, `card ${id} carries a painting`);
        assert.equal(row.painting.file, bg[id].x2, `card ${id}: its own region's @2x painting`);
        assert.equal(row.painting.sha256, bg[id].x2Sha256, `card ${id}: the painting its region map shows`);
        assert.equal(sha(readFileSync(join(root, 'public', row.painting.file))), row.painting.sha256);
        assert.equal(row.painting.provenance, bg[id].repainted ? 'tools/provenance/repainted-maps.json' : 'assets/maps/art/bg/backgrounds.json');
        const pics = pictures(card(id));
        assert.equal(pics.length, 1, `card ${id} embeds one picture`);
        assert.equal(pics[0].type, 'image/webp', `card ${id}: the thumbnail (a JPEG) ships nowhere`);
        assert.deepEqual(webpSize(pics[0].buf), CARD_PICTURE, `card ${id} picture size`);
        assert.equal(pics[0].buf.length, row.picture.bytes);
        assert.equal(sha(pics[0].buf), row.picture.sha256, `card ${id}: the picture the manifest names`);
      }
    });

    it('each picture is its painting scaled whole (grey-level match against the painting, ImageMagick)', (t) => {
      try {
        execFileSync('magick', ['-version'], { stdio: 'ignore' });
      } catch {
        t.skip('no ImageMagick');
        return;
      }
      // A stuck ImageMagick once held the whole suite for an hour: give it a time limit and close its input.
      const grey = (src, input) => execFileSync('magick', [src, '-resize', '75x46!', '-colorspace', 'Gray', '-depth', '8', 'gray:-'], { input: input ?? '', timeout: 60_000, maxBuffer: 16 * 1024 * 1024 });
      const ncc = (a, b) => {
        const n = a.length;
        let ma = 0;
        let mb = 0;
        for (let i = 0; i < n; i++) { ma += a[i] / n; mb += b[i] / n; }
        let num = 0;
        let da = 0;
        let db = 0;
        for (let i = 0; i < n; i++) { num += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
        return num / Math.sqrt(da * db);
      };
      const painting = (id) => grey(join(root, 'public', bg[id].x2));
      // Groddle Forest, Groddle Heights, Baqala (whose FLA card drew Zhambu), Haoma, Drifa (a smaller card).
      for (const [id, other] of [['56', '58'], ['64', '58'], ['86', '91'], ['131', '133'], ['141', '64']]) {
        const pic = grey('webp:-', pictures(card(id))[0].buf);
        const own = ncc(pic, painting(id));
        assert.ok(own > 0.98, `card ${id}: ${own.toFixed(3)} against its painting`);
        assert.ok(ncc(pic, painting(other)) < own - 0.2, `card ${id} is not hub ${other}'s painting`);
      }
    });

    it('draws exactly as Tiny Speck\'s card: the same SVG as with the thumbnail but for the picture, in its 150 x 91 box', () => {
      const tiny = readWorldMap();
      const strip = (svg) => svg.replace(/href="data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+"/g, 'href=""');
      for (const id of Object.keys(WORLD_MAP.regions)) {
        const now = card(id);
        assert.equal(strip(now), strip(tiny.cards.get(id)), `card ${id}: frame, lettering and placement unchanged`);
        assert.match(now, /<image id="b\d+" width="150" height="91" preserveAspectRatio="none" href="data:image\/webp;/);
      }
    });

    // The total was 2.5 MB while every card showed a painting made from its thumbnail; a region restored from its 2012
    // map carries far more detail (Folivoria, Haraiva and Ix took it to 2.6 MB at 20 restored, lane maps4), so the total
    // leaves room for every region restored. Each card's own limits are the ones a player feels: one loads per hover.
    it('stays light: a picture under 80 KB, a card under 120 KB, all 47 under 4.5 MB (a card loads only when its region is hovered)', () => {
      let total = 0;
      for (const [id, row] of Object.entries(manifest.cards)) {
        const bytes = Buffer.byteLength(card(id));
        total += bytes;
        assert.ok(row.picture.bytes < 80 * 1024, `card ${id} picture ${row.picture.bytes} bytes`);
        assert.ok(bytes < 120 * 1024, `card ${id} ${bytes} bytes`);
      }
      assert.ok(total < 4.5 * 1024 * 1024, `${total} bytes`);
    });

    it('a picture CARD_RECIPE leaves over 80 KB is encoded again at a lower quality, and its row says which (Haoma, lane maps5)', () => {
      assert.equal(CARD_PICTURE_MAX, 80 * 1024);
      const lowered = Object.entries(manifest.cards).filter(([, row]) => row.picture?.quality);
      assert.ok(lowered.some(([id]) => id === '131'), 'Haoma\'s restored painting came to 81,992 bytes at quality 75');
      for (const [id, row] of lowered) {
        assert.ok(row.picture.quality < 75 && row.picture.quality % 5 === 0, `card ${id} quality ${row.picture.quality}`);
        assert.ok(row.picture.bytes < CARD_PICTURE_MAX, `card ${id}`);
      }
    });

    it('Baqala\'s card drew Zhambu\'s thumbnail in the FLA; it now carries Baqala\'s own painting', () => {
      assert.equal(manifest.cards['86'].thumb, 'z_hub_maps_small/sm_zhambu.jpg');
      assert.equal(manifest.cards['86'].thumbOf, '91');
      assert.equal(manifest.cards['86'].painting.file, 'assets/maps/art/bg/baqala@2x.webp');
      assert.equal(manifest.cards['91'].painting.file, 'assets/maps/art/bg/zhambu@2x.webp');
      const others = Object.entries(manifest.cards).filter(([id, r]) => id !== '86' && r.thumbOf);
      assert.deepEqual(others, [], 'every other card drew its own region\'s thumbnail');
    });

    it('Naraka, shown only to the dead, is on no card: the world map never drew it', () => {
      assert.equal(WORLD_MAP.regions['40'], undefined);
      assert.equal(manifest.cards['40'], undefined);
      const naraka = bg['40'].x2Sha256;
      assert.ok(Object.values(manifest.cards).every((r) => r.painting?.sha256 !== naraka));
    });
  });
});

describe('subway map (map_pos, MapTransit.as)', () => {
  it('the line runs through the 12 stations at their map_pos, closed, in Red Line order', () => {
    const pts = subwayPoints();
    assert.equal(pts.length, 12);
    assert.deepEqual(pts[0], [475, 270], 'Groddle Forest Junction');
    const segs = subwaySegments(pts);
    assert.equal(segs.length, 12);
    for (let i = 0; i < segs.length; i++) {
      assert.deepEqual(segs[i][0], pts[i]);
      assert.deepEqual(segs[i][3], pts[(i + 1) % 12]);
    }
    const mid = cubicAt(segs[0], 0.5);
    assert.ok(mid.x < 475 && mid.x > 409 && mid.y < 270 && mid.y > 205, 'GFJ to Tallish Crest bows between them');
  });

  it('marks the station you are at, else your region\'s, else the nearest region\'s on the world map', () => {
    assert.deepEqual(nearestStation({ tsid: 'GLI32G3NUTD100I', hubId: '58' }), { station: STATIONS.find((s) => s.id === 3), how: 'here' });
    assert.equal(nearestStation({ tsid: 'GNOPE', hubId: '64' }).station.name, 'Tallish Crest');
    assert.equal(nearestStation({ tsid: 'GNOPE', hubId: '64' }).how, 'region');
    // Lida (105) has no station: the station whose region's centre lies nearest Lida's on the world map.
    const lida = nearestStation({ tsid: '', hubId: '105' });
    assert.equal(lida.how, 'near');
    const c = WORLD_MAP.regions['105'].centre;
    const d = (s) => Math.hypot(WORLD_MAP.regions[s.surfaceHubId].centre[0] - c[0], WORLD_MAP.regions[s.surfaceHubId].centre[1] - c[1]);
    assert.equal(lida.station, STATIONS.reduce((a, b) => (d(b) < d(a) ? b : a)));
    assert.equal(nearestStation({ tsid: '', hubId: '40' }), null, 'Naraka is on no world map');
  });

  it('draws 12 stops, the marker on yours, the two line buttons, arrows the way the line runs', () => {
    const here = nearestStation({ tsid: 'GLI3272LOTD1B1F', hubId: '56' });
    const red = renderSubwayMapSvg({ direction: 'forwards', here });
    assert.match(red, /^<svg viewBox="0 0 760 460"/);
    assert.equal((red.match(/<g class="subway-stop[ "]/g) || []).length, 12);
    assert.match(red, /<g class="subway-stop is-here" data-station="1" data-tsid="GLI3272LOTD1B1F" data-hub="56"/);
    assert.match(red, /class="map-you subway-you" href="assets\/sprites\/subway\/subway_map_current_station_red@4x.webp" x="460" y="255.5"/);
    assert.match(red, /<g class="subway-line-btn is-on" data-dir="forwards" tabindex="0" role="button" aria-pressed="true"/);
    assert.equal((red.match(/class="subway-arrow"/g) || []).length, 12);
    const blue = renderSubwayMapSvg({ direction: 'backwards', here });
    assert.match(blue, /subway_map_current_station_blue/);
    const ang = (svg) => Number(svg.match(/class="subway-arrow" d="[^"]*" transform="translate\([^)]*\) rotate\(([-\d.]+)\)/)[1]);
    assert.equal(Math.round(Math.abs(ang(blue) - ang(red))), 180);
    assert.doesNotMatch(renderSubwayMapSvg({ here: null }), /subway-you/);
  });

  it('draws the recreated paper over the sage and under the track, 760 x 460, never in the way of a click', () => {
    const svg = renderSubwayMapSvg({ here: null, paper: { href: SUBWAY_PAPER.x1, hi: SUBWAY_PAPER.x2, wait: false } });
    const img = svg.match(/<image class="subway-paper-art map-bg-soft"[^>]*\/>/)?.[0];
    assert.ok(img, 'the paper is drawn');
    assert.match(img, /href="assets\/maps\/art\/subway\/subway-map-paper\.webp" data-hi="assets\/maps\/art\/subway\/subway-map-paper@2x\.webp" x="0" y="0" width="760" height="460" preserveAspectRatio="none" pointer-events="none"/);
    // The sage rect stays under it (its colour while it loads), the track and every name over it.
    assert.ok(svg.indexOf('class="subway-paper"') < svg.indexOf(img));
    assert.ok(svg.indexOf(img) < svg.indexOf('class="subway-track"'));
    // Not ready: it starts hidden and fades in (js/map-bg-preload.js watchMapBg); a Retina file has no twin to swap in.
    const waiting = renderSubwayMapSvg({ paper: { href: SUBWAY_PAPER.x2, hi: SUBWAY_PAPER.x2, wait: true } });
    assert.match(waiting, /<image class="subway-paper-art map-bg-soft is-waiting" href="assets\/maps\/art\/subway\/subway-map-paper@2x\.webp" x="0"/);
    // The paper is keyed like the game's other art (js/data-urls.js does not see an SVG href in a string).
    const had = globalThis.groddleDataUrl;
    globalThis.groddleDataUrl = (u) => `${u}?v=k3`;
    try {
      assert.match(renderSubwayMapSvg({ paper: subwayPaper({ dpr: 1 }) }), /href="assets\/maps\/art\/subway\/subway-map-paper\.webp\?v=k3" data-hi="[^"]*@2x\.webp\?v=k3"/);
    } finally {
      if (had) globalThis.groddleDataUrl = had;
      else delete globalThis.groddleDataUrl;
    }
    // Its default: the Retina file on a Retina screen, as js/map-graph.js picks a region's painting.
    assert.deepEqual(subwayPaper({ dpr: 1 }), { href: SUBWAY_PAPER.x1, hi: SUBWAY_PAPER.x2, wait: false });
    assert.equal(subwayPaper({ dpr: 2 }).href, SUBWAY_PAPER.x2);
    assert.doesNotMatch(renderSubwayMapSvg({ paper: null }), /subway-paper-art/);
  });

  it('the paper is the file its provenance names: sizes, bytes, sha256, CC0 1.0 with its maker, prompt and inputs', () => {
    const prov = JSON.parse(read('tools/provenance/subway-map-paper.json'));
    const policy = JSON.parse(read('tools/builder/licence-policy.json'));
    assert.equal(prov.format, 'groddle-subway-map-paper/1');
    assert.equal(prov.replaces.name, 'subway_map_bg_59215.jpg');
    assert.match(read('public/js/subway-line.js'), /map_background_url: "http:\/\/c1\.glitch\.bz\/img\/maps\/subway_map_bg_59215\.jpg"/);
    const sha = (buf) => createHash('sha256').update(buf).digest('hex');
    const webpSize = (buf) => {
      assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
      if (chunk === 'VP8X') return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
      const b = buf.readUInt32LE(21);
      return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1];
    };
    for (const [d, size] of [['x1', [760, 460]], ['x2', [1520, 920]]]) {
      const r = prov[d];
      assert.equal(r.file, SUBWAY_PAPER[d], `${d}: the game draws the file the provenance names`);
      assert.deepEqual([r.w, r.h], size);
      const buf = readFileSync(join(root, 'public', r.file));
      assert.deepEqual(webpSize(buf), size, r.file);
      assert.equal(buf.length, r.bytes, r.file);
      assert.equal(sha(buf), r.sha256, `${r.file} is the file its provenance names`);
      assert.ok(buf.length < 120 * 1024, `${r.file} stays light`);
    }
    assert.deepEqual([SUBWAY_PAPER.w, SUBWAY_PAPER.h], [760, 460]);
    assert.equal(prov.licence, 'ai-generated');
    for (const k of policy.licences[prov.licence].requires.filter((k) => k !== 'sha256')) assert.ok(prov[k], k);
    for (const k of ['model', 'made', 'madeBy', 'inputs', 'source']) assert.ok(prov[k], k);
    assert.match(prov.tool, /GPT Image 2\.6 Sunburst in T3 Chat canvas/);
    assert.match(prov.madeBy, /Grok Bot, for Austin Ginder, who directed it/);
    assert.equal(prov.made, '2026-11-13');
    assert.ok(prov.prompt.length > 1500 && /^Recreate the paper background of the Subway System map/.test(prov.prompt), 'the prompt in full');
    assert.equal(prov.inputs.length, 5);
    for (const i of prov.inputs) {
      assert.ok(i.file && i.what && i.source, `input ${i.n}`);
      assert.match(i.sha256, /^[0-9a-f]{64}$/, `input ${i.n}`);
    }
    // 1 and 2 are our own layout drawings; 3 to 5 Tiny Speck's CC0 art, by source file.
    for (const i of prov.inputs.slice(0, 2)) assert.match(i.source, /^our own layout drawing/);
    for (const i of prov.inputs.slice(2)) assert.match(i.source, /^Tiny Speck, CC0: /);
    assert.match(prov.inputs[3].source, /world_map\.fla/);
    // The 2012 picture of the window is named as reference only, never as an input.
    for (const ref of prov.references) assert.match(ref, /reference only/);
    assert.match(prov.source.warp, /warp\.mjs/);
    assert.match(read('public/assets/maps/SOURCE.txt'), /Subway map paper \(G471, 2026-11-13\)/);
  });

  it('the quiet line says where you are and how to use it', () => {
    const here = nearestStation({ tsid: 'GNOPE', hubId: '64' });
    assert.match(mapViewSubtitle('subway', { here }), /^12 stations · Red Line · Nearest station: Tallish Crest \(Groddle Heights\) · click a station/);
    assert.match(mapViewSubtitle('world', { regions: worldRegionList(INDEX, PUBLIC_HUBS), touch: true }), /^47 regions · tap a region to see it, tap again to open its map/);
    assert.deepEqual(MAP_VIEW_TITLES, { world: 'World Map', subway: 'Subway System' });
  });
});

describe('the Map window offers the three views (HubMapDialog.as)', () => {
  const html = read('public/play/index.html');
  const game = read('public/game.js');

  it('its head holds the view buttons, in both pages', () => {
    for (const page of [html, read('public/play/online/index.html')]) {
      for (const v of ['world', 'subway']) assert.match(page, new RegExp(`class="map-view-btn" data-map-view="${v}"`));
      // #739: Go to my location is the recenter button, an action beside the two views.
      assert.match(page, /class="map-view-btn map-recenter" data-map-view="hub"/);
    }
  });

  it('openMap takes a view, a redraw keeps the one on show, and closing goes back to the region', () => {
    assert.match(game, /async function openMap\(hubId, \{ find = '', focus = '', view: pickedView = '' \} = \{\}\)/);
    assert.match(game, /const mapView = pickedView \|\| \(!hubId && !find && isMapOpen\(\) \? mapPanelView : 'hub'\);/);
    assert.match(game, /function closeMap\(\) \{[\s\S]*?mapPanelView = 'hub';/);
    // A station opens the street menu of its street above ground, a region opens its map.
    assert.match(game, /onStop: \(e, st\) => \{[\s\S]*?openMapStreetMenu\(canvas, e, street/);
    assert.match(game, /bindWorldMap\(canvas, \{ touch, onOpen: \(id\) => openMap\(id\), onPreview: /);
  });

  it('Classic draws them as the 2012 window\'s small grey buttons, in its own lane block', () => {
    const classic = read('public/css/classic.css');
    const block = classic.slice(classic.indexOf('/* === maps (lane) === */'), classic.indexOf('/* === end maps === */'));
    assert.ok(block.length > 100);
    assert.ok(classic.indexOf('/* === end maps === */') < classic.indexOf('/* == TICKETS =='));
    assert.match(block, /\.map-head \.map-views \{ order: -1;/);
  });
});

describe('GO buttons in the colour of the region they lead to (G471)', () => {
  it('HUB_COLOURS is GSJS maps_get_maps() colour per hub, with the "#" put back', () => {
    assert.deepEqual(HUB_COLOURS, hubColours());
    assert.equal(HUB_COLOURS['56'], '#5f721d', 'Groddle Forest');
    assert.equal(HUB_COLOURS['58'], '#1d3a80', 'Groddle Meadow');
    assert.equal(HUB_COLOURS['110'], '#a77e00', 'Massadoe ("a77e00" in the data)');
  });

  it('goColour: the exit\'s own colour, else the target hub\'s, else the client\'s #cc0000', () => {
    assert.equal(goColour({ hub_id: '58' }), '#1d3a80');
    assert.equal(goColour({ hubId: '114' }), '#954f18');
    assert.equal(goColour({ hub_id: '58', color: '00ff00' }), '#00ff00');
    assert.equal(goColour({ hub_id: 'nope' }), GO_FALLBACK_COLOUR);
  });

  it('every GO button on a public region map has its target\'s colour from the data', () => {
    let n = 0;
    for (const id of PUBLIC_HUBS) {
      let data;
      try { data = hub(id); } catch { continue; }
      for (const h of buildHubMapView(data, '', {}).hubs) {
        assert.equal(h.color, HUB_COLOURS[h.hubId], `${data.hubName} -> ${h.hubName}`);
        n++;
      }
    }
    assert.ok(n > 150, `${n} GO buttons`);
  });

  it('the drawn GO carries its colour, and the ring and its words take it (style.css)', () => {
    const view = buildHubMapView(hub('56'), '', {});
    const svg = renderHubMapSvg(view);
    assert.match(svg, /<g class="map-hub-go" data-hub="58" data-label="To: Groddle Meadow" style="--go-c: #1d3a80">/);
    assert.match(svg, /<g class="map-hub-go" data-hub="63" data-label="To: Shimla Mirch" style="--go-c: #545454">/);
    const style = read('public/style.css');
    assert.match(style, /\n\.map-go-ring \{\n  fill: var\(--go-c, var\(--c-green-58\)\);/);
    assert.match(style, /\n\.map-go-sub \{[^}]*fill: color-mix\(in srgb, var\(--go-c/);
  });
});

describe('World charts on phones (G663)', () => {
  it('a phone does not fetch the Retina charts on every Map open, only when the World view draws them', async () => {
    const { readFileSync } = await import('node:fs');
    const game = readFileSync(new URL('../public/game.js', import.meta.url), 'utf8');
    const calls = game.match(/^\s*(if \(DEVICE\.warmMaps\) )?warmWorldCharts\(\);/gm) || [];
    assert.equal(calls.length, 2);
    for (const c of calls) assert.match(c, /if \(DEVICE\.warmMaps\) warmWorldCharts\(\);/);
  });
});

/**
 * G949: five cards (Pollokoo, Callopee, Massadoe, Folivoria, Nottis) came out as a bare picture: their
 * clips stop "over" three frames later than the rest, and the builder measured every card's box on
 * frame 10, where those five draw only the small click frame. Read from the card files alone (not the
 * builder), every card must show the sketched frame round its picture and the lettered name under it,
 * all inside the box the World view draws it in.
 */
describe('every World map card is whole: the sketched frame, the picture and the lettered name (G949)', () => {
  const nums = (s) => (String(s).match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const rect = (pts) => ({ x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) });
  /** A card file's viewBox, picture rectangle and each drawn path's bounds (map units, the card's own space). */
  const parts = (svg) => {
    const [vx, vy, vw, vh] = nums(svg.match(/viewBox="([^"]+)"/)[1]);
    const img = svg.match(/<image id="(b\d+)" width="([\d.]+)" height="([\d.]+)"/);
    const use = svg.match(new RegExp(`<use href="#${img[1]}" transform="matrix\\(([^)]+)\\)"`));
    const um = nums(use[1]);
    const [iw, ih] = [Number(img[2]), Number(img[3])];
    const picture = rect([[0, 0], [iw, 0], [0, ih], [iw, ih]].map(([x, y]) => apply(um, x, y)));
    const paths = [...svg.matchAll(/<path ([^>]*)\/>/g)].map((m) => m[1]).filter((a) => !/fill-opacity="0"/.test(a)).map((a) => {
      const pm = a.match(/transform="matrix\(([^)]+)\)"/);
      const mm = pm ? nums(pm[1]) : [1, 0, 0, 1, 0, 0];
      const n = nums(a.match(/ d="([^"]+)"/)[1]);
      const pts = [];
      for (let i = 0; i + 1 < n.length; i += 2) pts.push(apply(mm, n[i], n[i + 1]));
      return rect(pts);
    });
    return { box: { x0: vx, y0: vy, x1: vx + vw, y1: vy + vh, w: vw, h: vh }, picture, paths };
  };
  const inside = (r, b, tol = 0.5) => r.x0 >= b.x0 - tol && r.y0 >= b.y0 - tol && r.x1 <= b.x1 + tol && r.y1 <= b.y1 + tol;
  const ids = Object.keys(WORLD_MAP.regions);
  const card = (id) => read(`public/${WORLD_MAP.regions[id].card.href}`);

  it('all 47 card files show the frame round the picture and the name under it, nothing cut off by the box', () => {
    assert.equal(ids.length, 47);
    for (const id of ids) {
      const { box, picture, paths } = parts(card(id));
      const pw = picture.x1 - picture.x0;
      // Drifa's is Tiny Speck's smallest card (110 units, its frame drawn at 1.7 where the rest are 2.4); the bare pictures were 52 to 57.
      assert.ok(box.w >= 100 && box.h >= 80, `card ${id}: ${box.w} x ${box.h} is a whole card, not a bare picture`);
      assert.ok(inside(picture, box), `card ${id}: the picture lies inside the card's box`);
      const frame = paths.filter((r) => r.x0 <= picture.x0 + 1 && r.y0 <= picture.y0 + 1 && r.x1 >= picture.x1 - 1 && r.y1 >= picture.y1 - 1);
      assert.ok(frame.length >= 1, `card ${id}: a sketched frame round the picture`);
      const name = paths.filter((r) => !frame.includes(r) && (r.y0 + r.y1) / 2 > picture.y1);
      assert.ok(name.length >= 1, `card ${id}: the lettered name under the picture`);
      const nameBox = rect(name.flatMap((r) => [[r.x0, r.y0], [r.x1, r.y1]]));
      assert.ok(nameBox.x1 - nameBox.x0 >= pw * 0.15, `card ${id}: the name is a word wide (${(nameBox.x1 - nameBox.x0).toFixed(1)} units)`);
      for (const r of paths) assert.ok(inside(r, box), `card ${id}: a drawn part runs out of the card's box (${JSON.stringify(r)} in ${JSON.stringify(box)})`);
    }
  });

  it('the World view draws each card over the box its file was cut to', () => {
    for (const id of ids) {
      const { box } = parts(card(id));
      assert.deepEqual(WORLD_MAP.regions[id].card.box, [box.x0, box.y0, box.w, box.h].map((v) => Math.round(v * 100) / 100), `card ${id}`);
    }
  });

  it('each card is cut where its clip holds "over": frame 10, frame 13 for the five longer clips', () => {
    const fla = loadFla(join(root, '..', FLA));
    const at = Object.fromEntries(ids.map((id) => [id, overStop(fla, [...fla.symbols.keys()].find((k) => k.endsWith(`/region_${id}`))).index]));
    assert.deepEqual(Object.keys(at).filter((id) => at[id] === 12).sort(), ['106', '107', '110', '119', '137']);
    assert.ok(Object.values(at).every((i) => i === 9 || i === 12));
  });
});

describe('World map hover cards are fetched fresh when they change', () => {
  it('a card loads under its content key, as the charts do, so a rebuilt card is never served stale', () => {
    const src = readFileSync(new URL('../public/js/map-views.js', import.meta.url), 'utf8');
    assert.match(src, /<image class="world-card" href="\$\{esc\(keyedArt\(card\.href\)\)\}"/);
  });
});

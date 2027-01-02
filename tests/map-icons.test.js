/**
 * The hub map's street icons (Austin 2026-10-31: "The old map used to show which street had
 * which group"): the vendor, shrine and subway station icons the 2012 client drew beside each
 * street line (glitch-client MapHub.as drawStreet), their data on the hub map files
 * (tools/build-map-icons.mjs), their placement and render (js/map-graph.js), and their tips on
 * hover and keyboard focus in both skins (js/ui/map-icon-tips.js).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { iconFields, VENDOR_OVERRIDES } from '../tools/build-map-icons.mjs';
import {
  boxQuad,
  buildHubMapView,
  goLabelY,
  goSignX,
  labelQuad,
  layoutStreetIcons,
  layoutStreetLabels,
  layoutHubMapMarks,
  mapIconTip,
  MAP_ICON_ART,
  MAP_ICON_GLOW,
  MAP_ICON_INK,
  mapIconSymbol,
  PUBLIC_HUBS,
  quadsOverlap,
  renderHubMapSvg,
  rotatedQuad,
  segmentHitsQuad,
  SUBWAY_ICON_NUDGE,
  youBox,
} from '../public/js/map-graph.js?v=7f2bc442';
import { mapIconStep, mapIconTipPlace } from '../public/js/ui/map-icon-tips.js?v=6b3eb3f9';
import { selectVendorProfile } from '../public/js/vendor.js?v=bbd0153d';
import { CLASSIC_ART } from '../public/js/classic/classic-art.js?v=37201593';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GSJS = join(root, '..', 'glitch-GameServerJS');
const read = (p) => readFileSync(join(root, p), 'utf8');
const hubDir = join(root, 'public/assets/maps/hubs');
const HUBS = readdirSync(hubDir).filter((f) => /^hub-\d+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(join(hubDir, f), 'utf8')));
const hub = (id) => HUBS.find((h) => String(h.hubId) === String(id));
const STREETS = JSON.parse(read('public/assets/streets/index.json')).streets;

describe('map icon data (tools/build-map-icons.mjs)', () => {
  it('the hub files are current (node tools/build-map-icons.mjs --check)', { skip: !existsSync(join(GSJS, 'inc_data_mapextras_prod.js')) && 'no glitch-GameServerJS beside the game' }, () => {
    execFileSync(process.execPath, [join(root, 'tools/build-map-icons.mjs'), '--check'], { stdio: 'pipe' });
  });

  it('every hub with the data has its icons: 942 vendors, 861 shrines, 12 subway stations', () => {
    const n = { store: 0, shrine: 0, has_subway: 0 };
    for (const h of HUBS) for (const s of h.streets || []) for (const k of Object.keys(n)) if (s[k]) n[k] += 1;
    // #784: 891 since the vendor NPCs' streets count (the Tool Vendor, Meal Vendor, Helga, scarecrows).
    // I655: and 51 fox preserves, for their Rangers.
    assert.deepEqual(n, { store: 942, shrine: 861, has_subway: 12 });
    const withIcons = HUBS.filter((h) => (h.streets || []).some((s) => s.store || s.shrine || s.has_subway));
    assert.ok(withIcons.length >= 39, `${withIcons.length} hubs`);
    // The legacy Groddle Forest copy matches its hub file.
    assert.deepEqual(JSON.parse(read('public/assets/maps/hub-56-groddle-forest.json')), hub(56));
  });

  it('the fields are the client\'s (Street.as store, shrine, has_subway) on the right streets', () => {
    const find = (h, name) => hub(h).streets.find((s) => s.name === name);
    assert.deepEqual(
      (({ store, shrine, has_subway: sub }) => ({ store, shrine, sub }))(find(56, 'Groddle Forest Junction')),
      { store: 'Hardware', shrine: 'friendly', sub: true },
    );
    assert.equal(find(56, 'Hechey Track').store, 'Groceries', 'the remake vendor there sells Groceries');
    assert.equal(find(56, 'Hechey Track').shrine, 'mab');
    assert.equal(find(93, 'Thiruvan Thrive').has_subway, true);
    // The two shrines map_shrines leaves out but the remake builds (location XML "Shrine to Zille").
    assert.equal(find(28, 'Chad Gallows').shrine, 'zille');
    assert.equal(find(78, 'Ajaya Bliss').shrine, 'zille');
  });

  it('what the remake has decides: its shrine Giant, a vendor only where one stands', () => {
    const subway = new Set(['LSUB']);
    const ecology = {
      GAAA: { counts: { street_spirit: 1 }, giantId: 'cosma' },
      GBBB: { counts: { garden: 4 }, giantId: 'ti' },
    };
    const stores = { LAAA: 'Hardware', LBBB: 'Gardening Goods', LCCC: 'Toys' };
    assert.deepEqual(iconFields('LAAA', { stores, ecology, subway }), { store: 'Hardware', shrine: 'cosma' });
    assert.deepEqual(iconFields('LBBB', { stores, ecology, subway }), { shrine: 'ti' }, 'no street spirit, no vendor icon');
    assert.deepEqual(iconFields('LCCC', { stores, ecology, subway }), {}, 'no ecology row: the remake builds nothing there');
    assert.deepEqual(iconFields('LSUB', { stores, ecology, subway }), { has_subway: true });
  });

  it('I655: a fox preserve shows its Ranger, unless a named vendor stands there', () => {
    const wildlife = { GFOX: { npc_fox_ranger: 1 }, GNONE: { npc_fox_ranger: 0 } };
    const src = { stores: {}, ecology: {}, subway: new Set(), wildlife };
    assert.deepEqual(iconFields('LFOX', src), { store: 'Fox Ranger' });
    assert.deepEqual(iconFields('LNONE', src), {});
    assert.deepEqual(iconFields('LFOX', { ...src, stores: { LFOX: 'Toys' }, vendors: new Map([['GFOX', []]]) }), { store: 'Toys' });
    const { wildlife: real } = JSON.parse(read('public/assets/content/street-ecology.json'));
    const rangers = Object.keys(real).filter((t) => real[t].npc_fox_ranger > 0).map((t) => `L${t.slice(1)}`).sort();
    const shown = HUBS.flatMap((h) => h.streets || []).filter((s) => s.store === 'Fox Ranger').map((s) => s.tsid).sort();
    assert.deepEqual(shown, rangers, 'every Ranger, and only them');
  });

  it('the vendor overrides agree with js/vendor.js', () => {
    for (const [tsid, store] of Object.entries(VENDOR_OVERRIDES)) {
      assert.equal(selectVendorProfile(`G${tsid.slice(1)}`).label, `${store} Vendor`);
    }
  });

  it('the art is drawn from Tiny Speck\'s, listed in tools/classic-art/manifest.json, at its size', () => {
    const manifest = JSON.parse(read('tools/classic-art/manifest.json'));
    for (const [kind, name] of [['store', 'map_icon_shop'], ['shrine', 'map_icon_shrine'], ['subway', 'map_icon_subway']]) {
      const row = manifest.copy.find((e) => e.name === name);
      assert.ok(row, name);
      assert.equal(row.src, `graphics/${name}.png`);
      assert.ok(existsSync(join(root, 'public', CLASSIC_ART[name].url)));
      // The vector keeps the bitmap's box, so placement, hit boxes and the focus ring stay put (G584).
      assert.deepEqual([MAP_ICON_ART[kind].w, MAP_ICON_ART[kind].h], [CLASSIC_ART[name].w, CLASSIC_ART[name].h], kind);
    }
    assert.deepEqual([MAP_ICON_ART.store.w, MAP_ICON_ART.store.h], [14, 14]);
    assert.deepEqual([MAP_ICON_ART.subway.w, MAP_ICON_ART.subway.h], [24, 23]);
    assert.match(read('public/js/map-graph.js'), /drawn from\n \* Tiny Speck's CC0 map icons \(glitch-client TSEngineAssets graphics\/map_icon_shop, _shrine and\n \* _subway\.png/);
  });
});

describe('map icon placement and render (js/map-graph.js)', () => {
  it('tips read as the client\'s', () => {
    assert.equal(mapIconTip('store', 'Hardware'), 'Hardware Vendor');
    assert.equal(mapIconTip('store', 'animal Goods'), 'Animal Goods Vendor');
    assert.equal(mapIconTip('store', 'Fox Ranger'), 'Fox Ranger', 'I655: its own name');
    assert.equal(mapIconTip('shrine', 'cosma'), 'Shrine to Cosma');
    assert.equal(mapIconTip('shrine', 'ti'), 'Shrine to Tii', 'Street.as: ti -> tii');
    assert.equal(mapIconTip('subway'), 'Subway Station');
  });

  it('sit where MapHub.as put them, turned with the street', () => {
    const street = { tsid: 'LX', name: 'X', x1: 100, y1: 100, x2: 200, y2: 100, mx: 150, my: 100, store: 'Toys', shrine: 'mab', hasSubway: true };
    const by = (icons) => Object.fromEntries(icons.map((i) => [i.kind, i]));
    const { store, shrine, subway } = by(layoutStreetIcons([street]));
    assert.deepEqual([store.lx, store.ly, store.rot], [2, 10, 0], 'vendor: right of the midpoint, below the line');
    assert.deepEqual([shrine.lx, shrine.ly], [-16, 10], 'shrine: left of it');
    assert.deepEqual([subway.lx, subway.ly], [-12, -30], 'subway: above, centred');
    assert.ok(![store, shrine, subway].some((i) => i.moved));
    assert.deepEqual(store.box, { x0: 152, y0: 110, x1: 166, y1: 124 });
    assert.ok(quadsOverlap(store.quad, boxQuad({ x0: 160, y0: 115, x1: 170, y1: 130 })));
    assert.ok(!quadsOverlap(store.quad, shrine.quad));
    const steep = by(layoutStreetIcons([{ ...street, x2: 100, y2: 200, mx: 100, my: 150 }]));
    assert.equal(Math.round(steep.store.rot), 90);
    assert.ok(steep.store.box.x1 < 100, 'below the line is to the left of a line going down');
    const nudged = layoutStreetIcons([{ ...street, tsid: 'LLI3272LOTD1B1F', store: '', shrine: '' }]);
    assert.equal(nudged[0].lx, -12 + SUBWAY_ICON_NUDGE.LLI3272LOTD1B1F);
    // A label in the way: the icon slides along its street, the label stays.
    const label = { name: 'Y', x: 165, y: 125, rot: 0, w: 30, h: 13, cls: 'map-label loaded' };
    const slid = by(layoutStreetIcons([street], { labels: [label] })).store;
    assert.ok(slid.moved);
    assert.equal(slid.ly, 10);
    assert.ok(!quadsOverlap(slid.quad, labelQuad(label.x, label.y, label.w, label.h, 0)));
  });

  it('never cover the you-are-here star, a label, a GO button or each other, on any hub', () => {
    let views = 0;
    let moved = 0;
    let total = 0;
    const clashes = [];
    for (const h of HUBS) {
      const here = (h.streets || []).filter((x) => x.store || x.shrine || x.has_subway).slice(0, 3);
      for (const at of ['', ...here.map((s) => `G${s.tsid.slice(1)}`)]) {
        const view = buildHubMapView(h, at, STREETS);
        const { labels, icons } = layoutHubMapMarks(view);
        views += 1;
        if (!at) { total += icons.length; moved += icons.filter((i) => i.moved).length; }
        const you = view.streets.find((x) => x.current);
        const star = you && boxQuad(youBox(you.mx, you.my));
        icons.forEach((ic, i) => {
          const where = `${h.hubName}${at ? ` at ${at}` : ''}: ${ic.streetName}'s ${ic.kind}`;
          if (star && quadsOverlap(ic.quad, star)) clashes.push(`${where} / star`);
          for (const l of labels) if (quadsOverlap(ic.quad, labelQuad(l.x, l.y, l.w, l.h, l.rot))) clashes.push(`${where} / ${l.name}`);
          for (const g of view.hubs) if (quadsOverlap(ic.quad, boxQuad({ x0: g.x - 22, y0: g.y - 22, x1: g.x + 22, y1: g.y + 22 }))) clashes.push(`${where} / GO`);
          for (const other of icons.slice(i + 1)) if (quadsOverlap(ic.quad, other.quad)) clashes.push(`${where} / ${other.streetName}`);
        });
      }
    }
    assert.ok(views > 150, `${views} views`);
    // One crowded corner of Jethimadh (seen from Boan Stravenue) is the only one left.
    assert.ok(clashes.length <= 1, clashes.join('\n'));
    // #1437: icons also move off neighboring 7px street strokes, GO "To:" signs, and travel as
    // cohesive vendor+shrine pairs, raising moved share from ~24% to ~37% while keeping clean defaults put.
    assert.ok(moved < total * 0.42, `${moved} of ${total} moved`);
  });

  it('#1437: cohesive vendor+shrine pairs, clear of GO signs and other street strokes across all 38 public hubs and Shimla Mirch', () => {
    const distPtSeg = (px, py, x1, y1, x2, y2) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len2 = dx * dx + dy * dy;
      if (len2 <= 1e-9) return Math.hypot(px - x1, py - y1);
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
    };
    const goSignQuad = (g, mapW, mapH) => {
      const half = String(g.label || '').length * 2.9 + 4;
      const sx = goSignX(g, mapW);
      const ly = goLabelY(g, mapH);
      return boxQuad({ x0: sx - half - 1, y0: ly - 10, x1: sx + half + 1, y1: ly + 4 });
    };
    const pubHubs = HUBS.filter(
      (h) => PUBLIC_HUBS.has(String(h.hubId)) && (h.streets || []).some((s) => s.store || s.shrine || s.has_subway),
    );
    assert.equal(pubHubs.length, 38);

    let iconIcon = 0;
    let iconLabel = 0;
    let splitPairs = 0;
    let otherStroke = 0;
    let goSign = 0;
    for (const h of pubHubs) {
      const view = buildHubMapView(h, '', STREETS);
      const { labels, icons } = layoutHubMapMarks(view);
      const w = view.mapW || 760;
      const hh = view.mapH || 460;
      const shown = view.streets.filter((s) => !s.hidden);
      const byStreet = new Map();
      icons.forEach((ic, i) => {
        if (!byStreet.has(ic.tsid)) byStreet.set(ic.tsid, []);
        byStreet.get(ic.tsid).push(ic);
        for (const other of icons.slice(i + 1)) if (quadsOverlap(ic.quad, other.quad)) iconIcon += 1;
        for (const l of labels) if (quadsOverlap(ic.quad, labelQuad(l.x, l.y, l.w, l.h, l.rot))) iconLabel += 1;
        for (const g of view.hubs) if (quadsOverlap(ic.quad, goSignQuad(g, w, hh))) goSign += 1;
        const s = shown.find((st) => (st.loadedTsid || st.tsid) === ic.tsid);
        const padQuad = rotatedQuad(ic.mx, ic.my, ic.rot, ic.lx - 3.5, ic.ly - 3.5, ic.w + 7, ic.h + 7);
        if (shown.some((o) => o !== s && segmentHitsQuad(o.x1, o.y1, o.x2, o.y2, padQuad))) otherStroke += 1;
      });
      for (const list of byStreet.values()) {
        const st = list.find((x) => x.kind === 'store');
        const sh = list.find((x) => x.kind === 'shrine');
        if (st && sh && (st.ly !== sh.ly || Math.abs(st.lx - sh.lx - 18) > 2)) splitPairs += 1;
      }
    }
    assert.equal(iconIcon, 0, `${iconIcon} hard icon-icon overlaps`);
    assert.equal(iconLabel, 0, `${iconLabel} hard icon-label overlaps`);
    assert.ok(splitPairs <= 10, `${splitPairs} split vendor+shrine pairs across 38 public hubs`);
    assert.ok(otherStroke <= 20, `${otherStroke} icons hitting other street 7px strokes across 38 public hubs`);
    assert.ok(goSign <= 2, `${goSign} icons hitting GO signs across 38 public hubs`);

    // Shimla Mirch (hub-63) MapQuest #1437 annotated streets check.
    const shimla = buildHubMapView(hub(63), '', STREETS);
    const { icons: smIcons } = layoutHubMapMarks(shimla);
    const smShown = shimla.streets.filter((s) => !s.hidden);
    const smByStreet = new Map();
    const annotated = new Set([
      'Metch Morass',
      'Clam Calumny',
      'Lowland Slough',
      'Somewhat Sump',
      'Tlemcen',
      'Heckes',
      'Harbinger Heath',
      'Wettish Walk',
      'Palsa Mosch',
      "Squatter's Quag",
    ]);
    for (const ic of smIcons) {
      if (!smByStreet.has(ic.streetName)) smByStreet.set(ic.streetName, []);
      smByStreet.get(ic.streetName).push(ic);
      for (const g of shimla.hubs) {
        assert.ok(!quadsOverlap(ic.quad, goSignQuad(g, shimla.mapW, shimla.mapH)), `${ic.streetName} ${ic.kind} hits ${g.label}`);
      }
      if (annotated.has(ic.streetName)) {
        const s = smShown.find((st) => (st.loadedTsid || st.tsid) === ic.tsid);
        const padQuad = rotatedQuad(ic.mx, ic.my, ic.rot, ic.lx - 3.5, ic.ly - 3.5, ic.w + 7, ic.h + 7);
        const hit = smShown.find((o) => o !== s && segmentHitsQuad(o.x1, o.y1, o.x2, o.y2, padQuad));
        assert.equal(hit, undefined, `${ic.streetName} ${ic.kind} hits ${hit?.name}`);
        const cx = (ic.quad[0][0] + ic.quad[2][0]) / 2;
        const cy = (ic.quad[0][1] + ic.quad[2][1]) / 2;
        const dOwn = distPtSeg(cx, cy, s.x1, s.y1, s.x2, s.y2);
        const closer = smShown.find((o) => o !== s && distPtSeg(cx, cy, o.x1, o.y1, o.x2, o.y2) < dOwn);
        assert.equal(closer, undefined, `${ic.streetName} ${ic.kind} closer to ${closer?.name}`);
      }
    }
    for (const [name, list] of smByStreet) {
      const st = list.find((x) => x.kind === 'store');
      const sh = list.find((x) => x.kind === 'shrine');
      if (st && sh) {
        assert.equal(st.ly, sh.ly, `${name} pair split across rows`);
        assert.equal(st.lx - sh.lx, 18, `${name} pair split horizontally`);
      }
    }

    // youAt override in layoutHubMapMarks keeps icons clear of the live player star position.
    const customStreet = {
      tsid: 'LY',
      name: 'Y',
      x1: 100,
      y1: 200,
      x2: 260,
      y2: 200,
      mx: 180,
      my: 200,
      current: true,
      loaded: true,
      store: 'Toys',
      shrine: 'mab',
    };
    const { icons: youIcons } = layoutHubMapMarks({ mapW: 760, mapH: 460, streets: [customStreet], hubs: [], youAt: { x: 189, y: 215 } });
    const starAt = boxQuad(youBox(189, 215));
    for (const ic of youIcons) assert.ok(!quadsOverlap(ic.quad, starAt), `${ic.kind} overlaps youAt star`);
  });

  it('street names keep off each other and off other streets (player report 2026-11-01)', () => {
    let over = 0;
    let crossing = 0;
    for (const h of HUBS) {
      const view = buildHubMapView(h, '', STREETS);
      const { labels } = layoutHubMapMarks(view);
      const q = (l) => labelQuad(l.x, l.y, l.w, l.h, l.rot);
      labels.forEach((a, i) => { for (const b of labels.slice(i + 1)) if (quadsOverlap(q(a), q(b))) over += 1; });
      for (const a of labels) for (const s of view.streets) if (!s.hidden && s.name !== a.name && segmentHitsQuad(s.x1, s.y1, s.x2, s.y2, q(a))) crossing += 1;
    }
    // Across every hub (1,368 labels): 137 overlaps and 347 crossings before.
    assert.ok(over <= 30, `${over} labels over labels`);
    assert.ok(crossing <= 135, `${crossing} labels over streets`);
  });

  it('a GO button at the edge is drawn whole, its sign over it where the map ends below', () => {
    const view = buildHubMapView(hub(56), 'GLI2V0UN7RD1T2J', STREETS);
    const svg = renderHubMapSvg(view);
    const [x, y, w, hh] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
    for (const g of view.hubs) {
      assert.ok(g.x - 22 >= x && g.x + 22 <= x + w && g.y - 22 >= y && g.y + 22 <= y + hh, g.label);
      const ly = goLabelY(g, view.mapH);
      assert.ok(ly <= y + hh - 2 && ly >= y + 8, `${g.label} sign at ${ly}`);
    }
    assert.equal(goLabelY({ y: 455 }, 460), 425);
    assert.equal(goLabelY({ y: 300 }, 460), 334);
  });

  it('the labels stay where they were (the icons find room around them)', () => {
    for (const [id, at] of [[56, 'GLI2V0UN7RD1T2J'], [93, 'GIFI9G70SV72H3C']]) {
      const view = buildHubMapView(hub(id), at, STREETS);
      const { labels } = layoutHubMapMarks(view);
      // Every street the map draws (not Salatu's Start streets, tools/build-map-hidden.mjs).
      assert.equal(labels.length, view.streets.filter((s) => !s.hidden).length, 'every street keeps its label');
      const svg = renderHubMapSvg(view);
      for (const l of labels) assert.ok(svg.includes(`x="${l.x.toFixed(1)}" y="${l.y.toFixed(1)}"`), l.name);
    }
  });

  it('render with their art, tips and one tab stop', () => {
    const view = buildHubMapView(hub(56), 'GLI2V0UN7RD1T2J', STREETS);
    const svg = renderHubMapSvg(view);
    const icons = svg.match(/<g class="map-icon map-icon-[a-z]+"[^>]*>/g) || [];
    assert.equal(icons.length, layoutStreetIcons(view.streets, { labels: layoutHubMapMarks(view).labels, hubs: view.hubs }).length);
    assert.ok(icons.length > 20);
    assert.equal(icons.filter((g) => /tabindex="0"/.test(g)).length, 1);
    assert.match(svg, /role="group" aria-label="Groddle Forest street map"/);
    assert.match(svg, /data-tip="Groceries Vendor"[^>]*data-kind="store"/);
    assert.match(svg, /aria-label="Shrine to Mab, Hechey Track"/);
    assert.match(svg, /data-tip="Subway Station"/);
    assert.match(svg, /<use href="#mapIconSubway" x="-?[\d.]+" y="-?[\d.]+" width="24" height="23"\/>/);
    assert.match(svg, /<use href="#mapIconShrine"[^>]* width="14" height="14" filter="url\(#mapIconGlow\)"\/>/);
    assert.match(svg, /<filter id="mapIconGlow"/);
    // The icons draw over the streets and labels, under the star.
    assert.ok(svg.indexOf('class="map-icons"') > svg.lastIndexOf('class="map-label'));
    assert.ok(svg.indexOf('class="map-icons"') < svg.indexOf('class="map-you"'));
    // A hub with no data draws none and stays one image.
    const bare = renderHubMapSvg(buildHubMapView({ hubId: '1', hubName: 'Bare', streets: [{ tsid: 'LQ', name: 'Q', x1: 0, y1: 0, x2: 10, y2: 0 }] }, '', STREETS));
    assert.doesNotMatch(bare, /map-icon/);
    assert.match(bare, /role="img"/);
  });

  it('draw as vectors, sharp at any scale, with the vendor and shrine ink nearly opaque (G584)', () => {
    const view = buildHubMapView(hub(56), 'GLI2V0UN7RD1T2J', STREETS);
    const svg = renderHubMapSvg(view);
    const group = svg.slice(svg.indexOf('<g class="map-icons">'));
    // No bitmap: each icon uses its kind's <symbol>, written once.
    assert.doesNotMatch(group.slice(0, group.indexOf('class="map-you"')), /<image/);
    assert.doesNotMatch(svg, /map_icon_s(hop|hrine|ubway)/);
    for (const kind of ['store', 'shrine', 'subway']) {
      const { id, w, h } = MAP_ICON_ART[kind];
      assert.equal(svg.split(`<symbol id="${id}"`).length, 2, kind);
      assert.ok(svg.includes(mapIconSymbol(kind)), kind);
      assert.ok(svg.includes(`<use href="#${id}"`), kind);
      const sym = mapIconSymbol(kind);
      assert.match(sym, new RegExp(`viewBox="0 0 ${w} ${h}"`));
      assert.match(sym, /<path /);
      assert.doesNotMatch(sym, /<image|href=/);
      // The clear box keeps the symbol's bounds to the icon's box (the focus ring's scale origin).
      assert.match(sym, new RegExp(`<rect width="${w}" height="${h}" fill="none"/>`));
    }
    // The symbols sit before the icons that use them.
    assert.ok(svg.indexOf('<symbol id="mapIconSubway"') < svg.indexOf('<use href="#mapIconSubway"'));
    // Ink: black, nearly opaque (Tiny Speck's was 40%), with a light halo round it.
    assert.ok(MAP_ICON_INK >= 0.85 && MAP_ICON_INK <= 1);
    for (const kind of ['store', 'shrine']) assert.ok(MAP_ICON_ART[kind].body.includes(`opacity="${MAP_ICON_INK}"`), kind);
    assert.ok(MAP_ICON_GLOW.haloOpacity > 0 && MAP_ICON_GLOW.haloOpacity < 1);
    assert.doesNotMatch(svg, /feFuncA type="linear" slope="1\.75"/);
    // The subway keeps its blue and red halves, train and cream rim.
    const sub = MAP_ICON_ART.subway.body;
    for (const colour of ['#4a7dce', '#bc603a', '#fdf8e3']) assert.ok(sub.includes(colour), colour);
    // One symbol for each kind the map shows, in a fixed order.
    const ids = [...svg.matchAll(/<symbol id="(\w+)"/g)].map((m) => m[1]);
    assert.deepEqual(ids, ['mapIconStore', 'mapIconShrine', 'mapIconSubway']);
  });
});

describe('map icon tips (js/ui/map-icon-tips.js)', () => {
  it('arrow keys, Home and End move between the icons', () => {
    assert.equal(mapIconStep('ArrowRight', 0, 3), 1);
    assert.equal(mapIconStep('ArrowDown', 2, 3), 0);
    assert.equal(mapIconStep('ArrowLeft', 0, 3), 2);
    assert.equal(mapIconStep('Home', 2, 3), 0);
    assert.equal(mapIconStep('End', 0, 3), 2);
    assert.equal(mapIconStep('Enter', 0, 3), -1);
    assert.equal(mapIconStep('ArrowRight', 0, 0), -1);
  });

  it('the tip sits above the icon inside the map, or under it at the top', () => {
    const canvas = { left: 100, top: 100, width: 600, height: 400 };
    const tip = { width: 120, height: 24 };
    assert.deepEqual(mapIconTipPlace({ left: 400, top: 300, width: 14, height: 14 }, canvas, tip), { left: 247, top: 170, below: false });
    assert.deepEqual(mapIconTipPlace({ left: 400, top: 110, width: 14, height: 14 }, canvas, tip), { left: 247, top: 30, below: true });
    assert.equal(mapIconTipPlace({ left: 102, top: 300, width: 14, height: 14 }, canvas, tip).left, 4);
    assert.equal(mapIconTipPlace({ left: 690, top: 300, width: 14, height: 14 }, canvas, tip).left, 476);
  });

  it('the Map wires them after each render, styled in both skins', () => {
    const game = read('public/game.js');
    assert.match(game, /canvas\.innerHTML = renderHubMapSvg\(view\);\n(?:[^\n]*\n){1,4}\s*bindMapIconTips\(canvas\);/);
    assert.match(read('public/style.css'), /\.map-icon-tip \{[\s\S]*?background: var\(--surface-card\)/);
    assert.match(read('public/style.css'), /\.map-icon:focus-visible \.map-icon-ring \{ stroke: var\(--focus\)/);
    assert.match(read('public/css/classic.css'), /#map-panel \.map-icon-tip \{[\s\S]*?background: var\(--c-classic-tip\)/);
    const tips = read('public/js/ui/map-icon-tips.js');
    for (const ev of ['pointerenter', 'pointerleave', 'focus', 'blur', 'keydown']) assert.match(tips, new RegExp(`'${ev}'`));
    assert.doesNotMatch(tips, /—/, 'no em dashes');
  });
});

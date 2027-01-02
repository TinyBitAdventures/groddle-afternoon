/**
 * I441: the model homes (js/model-home.js MODEL_HOMES, tools/model-home, features/model-home-feature.js). Every check
 * below runs on every home in the registry: a new one needs a layout and a row, and nothing here.
 *
 * - The street file is what the builder writes from the measured layout, and says it is a rebuild.
 * - Every floor, by the game's own avatar step: walked end to end both ways, no hole, no way out of the world, and
 *   from every floor you can still reach the way out.
 * - Stairs lead to each other, the front door and the signpost's arm lead both ways, and the post is on an open road.
 * - The furniture is scenery: seats you can reach and sit on, nothing in front of a door, nothing of anybody's.
 * - Nothing spawns, no snow falls indoors, and no Completist counts it (Glitch's maps never listed one).
 * - A row of cottages (js/cottages.js) leads on from door to door and back out, with a sign in each yard. The two for the
 *   Testers' Lab only are checked here as homes, and tests/i441-lab-cottages.test.js holds who gets in.
 *
 * Run: node --test tests/i441-model-home.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JUMP_SPEED, NORMAL_BUFF, avatarGround, jumpApex, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=69c3b8bb';
import { assertStreetGeometry, barriersScreen, platformsScreen } from '../public/js/street-model.js?v=f049b36b';
import { arrivalInTarget } from '../public/js/location-navigation.js?v=68e6d462';
import { checkDoorEntry, doorAt, doorDestination } from '../public/js/doors.js?v=c68aff30';
import { exemptForEveryone } from '../public/js/open-roads.js?v=47e24943';
import { populationForStreet } from '../public/js/street-ecology.js?v=70b96171';
import { isNonCountingStreet } from '../public/js/exploration.js?v=9cc05946';
import { DECO_SEAT_FACES, decoSeatLabel, streetDecoSeats } from '../public/js/deco-seats.js?v=d0717f8a';
import { hasSeat, seatFor, seatVerbs } from '../public/js/sit-lie.js?v=728ec68b';
import { LAB_HOMES, MODEL_HOMES, MODEL_HOME_TEXT, MODEL_STREET, homeRow, isModelHome, leadsRow, modelHome, modelHomeCard, modelHomeEcology, modelHomeSnow, nextHome } from '../public/js/model-home.js?v=1c3fabc7';
import { SNOW_ROOFS } from '../public/js/snow-homes.js?v=2b7b128e';
import { buildModelHomes, readLayout } from '../tools/model-home/build.mjs';
import { ENTER_REACH, arriveSpot, doorId, doorSpot, floorAt, frontDoor } from '../tools/model-home/street.mjs';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'public/assets/streets');
const read = (tsid) => JSON.parse(readFileSync(join(dir, `${tsid}.json`), 'utf8'));
const built = buildModelHomes();
const EVERY_HOME = [...MODEL_HOMES, ...LAB_HOMES];

/** A foot past a line's end still holds (js/avatar-step.js avatarGround, 8 px and a step); a ledge ends that far inside its drawn corner. */
const LEDGE_END = 10;
/** A home's ledges (layout `ledges`), named apart from its floors. */
/** A snow home's roofs are said by house (js/snow-homes.js SNOW_ROOFS; tests/snow-home-roofs-w464.test.js walks them): ledges too, to whoever comes down on one. */
const layoutOf = (home) => {
  const layout = readLayout(home);
  const roofs = home.house && SNOW_ROOFS[home.house];
  const more = Object.fromEntries((roofs?.more || []).map((pts, i) => [`roof ${i}`, pts]));
  return roofs ? { ...layout, roofs: true, ledges: { ...layout.ledges, low: roofs.low, up: roofs.up, ...more } } : layout;
};
const ledgesOf = (layout) => Object.fromEntries(Object.entries(layout.ledges || {}).map(([k, v]) => [`ledge ${k}`, v]));

/** The game's own walking on one home: drive a body, settle, name the floor the feet are on. */
function walker(street, layout) {
  const [W, H] = layout.size;
  const platforms = platformsScreen(street);
  const barriers = barriersScreen(street);
  const ground = (x, y, vy) => avatarGround(platforms, x, y, vy, { bottom: H });
  /** Drive from (x, y): `keys(body, frame)` gives { dir, jump }; stops when `until` says. Never leaves the world. */
  const drive = (x, y, keys, frames, until = () => false) => {
    const body = { x, y, vx: 0, vy: 0, onGround: true };
    for (let i = 0; i < frames; i += 1) {
      const k = keys(body, i);
      steerBody(body, k.dir || 0, NORMAL_BUFF);
      if (k.jump && body.onGround) {
        body.vy = JUMP_SPEED * (k.high || 1);
        body.tripleJumping = Boolean(k.high);
        body.onGround = false;
      }
      stepAvatar(body, { platforms, barriers, worldW: W, worldH: H, ground });
      assert.ok(body.x >= 24 && body.x <= W - 24 && body.y >= 0 && body.y <= H, `out of the world at ${body.x}, ${body.y}`);
      if (until(body)) return { ...body, done: true };
    }
    return { ...body, done: false };
  };
  const lines = { ...layout.floors, ...ledgesOf(layout) };
  const floorOf = (b) => Object.keys(lines).find((name) => {
    const p = lines[name];
    const x = Math.max(p[0][0], Math.min(p.at(-1)[0], b.x));
    return b.onGround && Math.abs(x - b.x) < (name.startsWith('ledge ') ? LEDGE_END : 2) && Math.abs(floorAt(p, x) - b.y) < 3;
  }) || null;
  /** Walk one way until stopped: where it ended, the floors it was on, and how far it got on the first. */
  const walk = (x, y, way) => {
    const floors = new Set();
    let still = 0;
    let last = x;
    let far = x;
    const start = floorOf({ x, y, onGround: true });
    const end = drive(x, y, () => ({ dir: way }), 3500, (b) => {
      const f = b.onGround ? floorOf(b) : null;
      if (b.onGround) floors.add(f);
      if (f === start) far = way > 0 ? Math.max(far, b.x) : Math.min(far, b.x);
      still = Math.abs(b.x - last) < 0.01 ? still + 1 : 0;
      last = b.x;
      return still > 30;
    });
    return { ...end, floors: [...floors], far };
  };
  return { W, H, drive, floorOf, walk, settle: (x, y) => drive(x, y, () => ({ dir: 0 }), 400) };
}

/** How far over the floor a door's foot may be and still be in reach (played in Chrome: the Medium's yard stairs, 70). */
const DOOR_PAD = 75;

/** Px a body's middle keeps from where the drawn floor ends (a shoe's toe is about this far out), but at the street's own ends. */
const FOOT = 24;
/** Where a body may come to rest on a floor: inside its drawn ends (layout `drawn`), a foot in, or at the street's end. */
const restBounds = (layout, name) => {
  const ledge = ledgesOf(layout)[name];
  if (ledge) return [ledge[0][0] - LEDGE_END, ledge.at(-1)[0] + LEDGE_END];
  const [l, r] = layout.drawn[name];
  return [l <= 0 ? 24 : l + FOOT, r >= layout.size[0] ? layout.size[0] - 24 : r - FOOT];
};
/** The jump that rises `px`: a triple jump's 500, a spinach jump's 720 (js/hidden-floors.js). */
const jumpFor = (px) => {
  let m = 1;
  while (jumpApex(m, NORMAL_BUFF, { triple: true }) < px) m += 0.02;
  return m;
};
/**
 * The Aranna homes are the one exception to "the sign stands on a road open to everyone" (Austin 2026-12-25): Aranna has no
 * subway and all 26 of its streets are street projects'. Every one is done on the live server, so there the way in is open;
 * in a new or a solo world the homes open with Vaaka Kala's road, as everything else in Aranna does. No road is exempted.
 */
const WAY_OPENS_WITH_ITS_ROAD = new Set(['GA5BHS0TKEB2L5R', 'GA5D0U360NB2LJB']);
const HIGH_JUMPS = [500, 720].map(jumpFor);

describe('I441: the registry', () => {
  it('names each home once, with an id of its own and a layout, and leaves no layout over', () => {
    assert.equal(new Set(EVERY_HOME.map((h) => h.tsid)).size, EVERY_HOME.length);
    assert.equal(new Set(EVERY_HOME.map((h) => h.label)).size, EVERY_HOME.length);
    const layouts = readdirSync(join(root, 'tools/model-home/layouts')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
    assert.deepEqual(layouts, [...new Set(EVERY_HOME.map((h) => h.layout))].sort()); // a size of cottage is one shell
    const styles = Object.keys(JSON.parse(readFileSync(join(root, 'tools/model-home/cottage-styles.json'), 'utf8')));
    assert.deepEqual(styles.sort(), EVERY_HOME.filter((h) => h.style).map((h) => h.style).sort());
    for (const h of EVERY_HOME) {
      assert.match(h.tsid, /^G[A-Z0-9]{12,15}$/);
      assert.equal(h.source.slice(1), h.tsid.slice(1));
      assert.equal(modelHome(h.source), h);
      assert.doesNotMatch([h.label, ...Object.values(h.words), ...Object.values(MODEL_HOME_TEXT)].join(' '), /[\u2013\u2014]|Glitch/);
    }
    assert.equal(isModelHome(MODEL_HOMES[0].way.tsid), false);
    assert.equal(modelHomeSnow({ tsid: MODEL_HOMES[0].way.tsid }), null);
    assert.equal(modelHomeEcology(MODEL_HOMES[0].way.tsid), null);
  });

  it('the Map card names every home of the region on show, and drops the button of the one you are in', () => {
    assert.equal(modelHomeCard({ hubId: 'none' }), null);
    for (const hubId of new Set(MODEL_HOMES.filter((h) => !h.street).map((h) => h.hubId))) {
      const here = MODEL_HOMES.filter((h) => h.hubId === hubId && leadsRow(h)); // a row of cottages is one line
      const card = modelHomeCard({ hubId: Number(hubId), streetTsid: here[0].way.tsid });
      assert.equal(card.title, here.length === 1 ? here[0].label : MODEL_HOME_TEXT.several);
      assert.deepEqual(card.homes.map((r) => [r.tsid, r.text, r.go]), here.map((h) => [h.tsid, h.words.way, true]));
      if (here.length > 1) assert.deepEqual(card.homes.map((r) => r.name), here.map((h) => h.row || h.label));
      for (const h of here) assert.deepEqual(modelHomeCard({ hubId, streetTsid: h.tsid }).homes.filter((r) => !r.go).map((r) => [r.tsid, r.text]), [[h.tsid, h.words.here]]);
    }
  });

  it('a street of model homes is one line, for the street, wherever on it you are', () => {
    const line = (streetTsid) => modelHomeCard({ hubId: MODEL_STREET.hubId, streetTsid }).homes.map((r) => [r.tsid, r.name, r.text, r.go]);
    assert.deepEqual(line(MODEL_STREET.way.tsid), [[MODEL_STREET.tsid, MODEL_STREET.name, MODEL_STREET.words.way, true]]);
    assert.deepEqual(line(MODEL_STREET.source), [[MODEL_STREET.tsid, MODEL_STREET.name, MODEL_STREET.words.here, false]]);
    for (const h of MODEL_HOMES.filter((r) => r.street)) assert.deepEqual(line(h.tsid), [[MODEL_STREET.tsid, MODEL_STREET.name, h.words.here, false]]);
  });

  it('the thirteen cottages are three short lines of Groddle Meadow\'s card, and stay so wherever in a row you are', () => {
    const names = ['Small', 'Medium', 'Large'].map((z) => `${z} Cottage Model Homes`);
    assert.deepEqual(modelHomeCard({ hubId: '58' }).homes.map((r) => r.name), names);
    const second = MODEL_HOMES.filter((h) => h.row && h.hubId === '58')[1];
    const card = modelHomeCard({ hubId: '58', streetTsid: second.tsid });
    assert.deepEqual(card.homes.map((r) => [r.name, r.go]), names.map((n, i) => [n, i > 0]));
    assert.equal(card.homes[0].text, second.words.here);
  });

  it('Alakol has both of the ones Glitch named, the Large and the Medium', () => {
    const homes = MODEL_HOMES.filter((h) => h.hubId === '76');
    assert.deepEqual(homes.map((h) => h.tsid), ['GHV38BSD7G32CMQ', 'GHV3O6D3AG32NTH']);
    assert.deepEqual(modelHomeCard({ hubId: '76' }).homes.map((r) => r.tsid), homes.filter((h) => leadsRow(h)).map((h) => h.tsid));
  });
});

for (const home of EVERY_HOME) {
  const street = read(home.tsid);
  const layout = layoutOf(home);
  const way = read(home.way.tsid);
  const post = home.lab ? null : way.signposts.find((s) => s.id === home.way.post);
  const { W, H, drive, floorOf, walk, settle } = walker(street, layout);
  const doorOf = (key) => street.doors.find((d) => d.id === doorId(key));
  const front = frontDoor(layout);

  describe(`I441: ${home.label}, the street file`, () => {
    it('is what the builder writes, marked as a rebuild, with its evidence and what is guessed', () => {
      assert.deepEqual(street, built.homes.find((h) => h.home === home).street);
      if (!home.lab) assert.deepEqual(way, JSON.parse(built.files[`${home.way.tsid}.json`]));
      assert.deepEqual(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')).streets[home.tsid], built.homes.find((h) => h.home === home).row);
      assert.equal(street.reconstructed, true);
      for (const k of ['street', 'bounds', 'floors', 'guessed']) assert.ok(street.why[k], k);
      assert.doesNotThrow(() => assertStreetGeometry(street));
      assert.equal(street.signposts.length, home.row || home.street ? 1 : 0);
      assert.equal(street.layers.flatMap((l) => l.decos).length, street.stats.decoCount);
    });

    it('draws only art the game has', () => {
      const have = new Set(JSON.parse(readFileSync(join(root, 'public/assets/decos/manifest.json'), 'utf8')));
      for (const d of street.layers.flatMap((l) => l.decos)) assert.ok(d.src ? existsSync(join(root, 'public', d.src)) : have.has(d.sprite), d.sprite);
      for (const d of street.doors) assert.ok(d.src ? existsSync(join(root, 'public', d.src)) : have.has(d.sprite), d.sprite);
    });

    it('nothing spawns there: no plots, trees, animals or quoins, and no Completist counts it', () => {
      const eco = modelHomeEcology(home.tsid);
      assert.deepEqual([eco.exact, eco.counts, eco.quoins, eco.companions], [true, {}, 0, false]);
      const pop = populationForStreet({ ...street, ecology: eco }, eco);
      if (Array.isArray(pop)) assert.equal(pop.length, 0);
      assert.equal(isNonCountingStreet(home.tsid), true);
    });
  });

  describe(`I441: ${home.label}, every floor by the game's own step`, () => {
    /** Nobody rests off a drawn floor: on a floor's line, and inside where that floor is drawn at the line's own depth. */
    const rests = (b, from) => {
      const name = floorOf(b);
      assert.ok(name, `${from}: at rest on nothing at ${b.x}, ${b.y}`);
      const [l, r] = restBounds(layout, name);
      assert.ok(b.x >= l - 1 && b.x <= r + 1, `${from}: at rest at ${b.x} on ${name}, drawn from ${layout.drawn[name] || 'its ledge'}`);
    };

    it('each line keeps inside its drawn floor (a floor drawn in perspective ends sooner at the back than at the front)', () => {
      assert.deepEqual(Object.keys(layout.drawn).sort(), Object.keys(layout.floors).sort());
      for (const [name, pts] of Object.entries(layout.floors)) {
        const [l, r] = layout.drawn[name];
        if (l > 0) assert.ok(pts[0][0] >= l + FOOT, `${name} starts at ${pts[0][0]}, drawn from ${l}`);
        if (r < W) assert.ok(pts.at(-1)[0] <= r - FOOT, `${name} ends at ${pts.at(-1)[0]}, drawn to ${r}`);
      }
    });

    for (const [name, pts] of Object.entries(layout.floors)) {
      it(`${name}: walked end to end both ways, with no hole, and the last step at each end is on the drawn floor`, () => {
        const x = Math.max(30, Math.min(W - 30, (pts[0][0] + pts.at(-1)[0]) / 2));
        const [l, r] = restBounds(layout, name);
        for (const d of [-1, 1]) {
          const w = walk(x, floorAt(pts, x), d);
          assert.ok(!w.floors.includes(null), `stood on no floor: ${w.floors}`);
          assert.ok(d < 0 ? w.far <= l + 30 : w.far >= r - 30, `going ${d}: got only to ${w.far} of ${layout.drawn[name]}`);
          rests(w, `${name}, walking ${d}`);
          rests({ ...w, x: w.floors.length === 1 ? w.far : w.x }, `${name}, walking ${d}`);
          // And back the whole way, where it stayed on this floor.
          if (w.floors.length === 1) assert.ok((walk(w.x, w.y, -d).far - x) * -d > 0);
        }
      });
    }

    for (const w of (layout.walls || []).filter((q) => q.jump)) {
      it(`${w.id}: stops a walk, and an ordinary jump goes over it and down (Austin 2026-12-25: "I should still be able to jump off")`, () => {
        const [name, pts] = Object.entries(layout.floors).find(([, q]) => Math.abs(q[0][0] - w.x) < 3 || Math.abs(q.at(-1)[0] - w.x) < 3);
        const d = Math.abs(pts[0][0] - w.x) < 3 ? -1 : 1;
        const x = w.x - d * 60;
        assert.ok((walk(x, floorAt(pts, x), d).far - w.x) * d <= 1, 'a walk stops at it');
        const off = drive(x, floorAt(pts, x), (_, i) => ({ dir: d, jump: i === 0 }), 900, (b) => floorOf(b) === w.jump); // by way of the ledge, where there is one
        assert.ok(off.done, `never got over ${w.id} from ${name}: ${off.x}, ${off.y}`);
        assert.ok(Math.abs(floorAt(layout.floors[w.jump], off.x) - off.y) < 3, `landed at ${off.x}, ${off.y}, not on the ${w.jump}`);
      });
    }

    for (const q of layout.slabs || []) {
      it(`the ${q.id}: nothing to stand on over it, so nobody's head goes up through it`, () => {
        for (const [name, pts] of Object.entries(layout.floors).filter(([, p]) => p.some(([, y]) => y > q.y))) {
          const [l, r] = [Math.max(30, pts[0][0] + 2, q.x1 + 4), Math.min(W - 30, pts.at(-1)[0] - 2, q.x2 - 4)];
          for (let x = l; x < r; x += 90) for (const high of [0, ...HIGH_JUMPS]) {
            let top = Infinity;
            drive(x, floorAt(pts, x), (_, i) => ({ dir: 0, jump: i === 0, ...(high ? { high } : {}) }), 600, (o) => { top = Math.min(top, o.y); return o.onGround; });
            assert.ok(top > q.y, `${name} ${x}: feet up at ${top}`);
          }
        }
      });
    }

    /** A ledge no floor starts beside is a low roof, over the floor this gives: a triple jump reaches it, where a balcony's rim takes a plain one. */
    const lowRoof = (pts) => !Object.values(layout.floors).some((f) => f[0][0] > pts[0][0] && f[0][0] < pts.at(-1)[0]) && Object.values(layout.floors).find((f) => f[0][0] <= pts[0][0] && f.at(-1)[0] >= pts.at(-1)[0] && f[0][1] > pts[0][1]);
    for (const [name, pts] of Object.entries(layout.roofs ? {} : layout.ledges || {}).filter(([n, q]) => n !== 'roof_path' && lowRoof(q))) {
      it(`the ${name}, a low roof: a triple jump up onto it, along it both ways, and off its end to the floor under it (Austin 2026-12-25)`, () => {
        const id = `ledge ${name}`;
        const floor = lowRoof(pts);
        const [x1, x2] = [pts[0][0], Math.min(pts.at(-1)[0], W - 24)];
        const x = (x1 + x2) / 2;
        const on = drive(x, floorAt(floor, x), (_, i) => ({ dir: 0, jump: i === 0, high: HIGH_JUMPS[0] }), 900, (b) => b.onGround);
        assert.equal(floorOf(on), id, `came down at ${on.x}, ${on.y}`);
        const far = walk(on.x, on.y, 1);
        assert.ok(floorOf(far) === id && far.x > x2 - 12, `walked it only to ${far.x}`);
        const off = drive(on.x, on.y, () => ({ dir: -1 }), 900, (b) => Boolean(layout.floors[floorOf(b)]));
        assert.ok(off.done && off.x < x1 + 12, `came down at ${off.x}, ${off.y}`);
      });
    }
    if (layout.ledges?.roof_path) {
      it('the path between the roof beds: a plain jump onto it, up it and down it, off either end to the roof, and walking past never lifts you (I1352, Austin 2026-12-31)', () => {
        const pts = layout.ledges.roof_path;
        const [x1, x2] = [pts[0][0], pts[1][0]];
        const { top } = layout.floors;
        for (const dir of [1, -1]) {
          const from = dir > 0 ? x1 - 60 : x2 + 60;
          const seen = [];
          const past = drive(from, floorAt(top, from), () => ({ dir }), 900, (b) => { if (floorOf(b)) seen.push(floorOf(b)); return dir > 0 ? b.x > x2 + 40 : b.x < x1 - 40; });
          assert.ok(past.done && seen.every((f) => f === 'top'), `walking past ${dir}: ${[...new Set(seen)]}`);
        }
        const x = x1 + 25;
        const on = drive(x, floorAt(top, x), (_, i) => ({ dir: 0, jump: i === 0 }), 300, (b) => b.onGround);
        assert.equal(floorOf(on), 'ledge roof_path', `came down at ${on.x}, ${on.y}`);
        for (const dir of [1, -1]) {
          const seen = [];
          const off = drive(on.x, on.y, () => ({ dir }), 900, (b) => { if (floorOf(b) === 'ledge roof_path') seen.push(b.x); return floorOf(b) === 'top'; });
          assert.ok(off.done, `never came back to the roof: ${off.x}, ${off.y}`);
          assert.ok(dir > 0 ? Math.max(...seen) > x2 - 12 : Math.min(...seen) < x1 + 12, `walked it only to ${seen.at(-1)}`);
        }
      });
    }
    for (const [name, pts] of Object.entries(layout.roofs ? {} : layout.ledges || {}).filter(([n, q]) => !lowRoof(q) && !(n === 'balcony' && layout.ledges.handrail))) {
      it(`the ${name} ledge, as the apartment's: a plain jump up onto it, along it both ways, and off its end (Austin 2026-12-25)`, () => {
        const id = `ledge ${name}`;
        const [x1, x2] = [pts[0][0], pts.at(-1)[0]];
        const beside = Object.keys(layout.floors).filter((f) => layout.floors[f][0][0] > x1 && layout.floors[f][0][0] < x2);
        const [from] = beside.sort((a, c) => Math.abs(layout.floors[a][0][1] - pts[0][1]) - Math.abs(layout.floors[c][0][1] - pts[0][1]));
        assert.ok(from, 'no floor beside it');
        // A floor that runs out to its rim (the Large roofs, 2026-12-28) meets it there: further in, the rim stands clear of it.
        const start = layout.floors[from][0];
        const x = start[0] + (Math.abs(floorAt(pts, start[0]) - start[1]) < 2 ? 150 : 30);
        const on = drive(x, floorAt(layout.floors[from], x), (_, i) => ({ dir: 0, jump: i === 0 }), 300, (b) => b.onGround);
        assert.equal(floorOf(on), id, `came down at ${on.x}, ${on.y}`);
        // Down to the outer corner, and a step past it is a fall to the ground, never air to stand on.
        const seen = [];
        const off = drive(on.x, on.y, () => ({ dir: -1 }), 900, (b) => { if (floorOf(b) === id) seen.push(b.x); return Boolean(layout.floors[floorOf(b)]) && floorOf(b) !== from; });
        assert.ok(off.done && Math.min(...seen) < x1 + 12, `walked it only to ${Math.min(...seen)}`);
        assert.ok(off.y > pts[0][1] + 100, `came down at ${off.x}, ${off.y}`);
        // And up to the back, where it ends over the floor.
        const up = [];
        drive(on.x, on.y, () => ({ dir: 1 }), 900, (b) => { if (floorOf(b) === id) up.push(b.x); return floorOf(b) === from; });
        assert.ok(Math.max(...up) > x2 - 12, `walked it only to ${Math.max(...up)}`);
      });
    }

    if (layout.ledges?.handrail) {
      it('the top of the balcony\'s glass is the walk, and the floor behind it ends at the glass (Austin 2026-12-25: "walk up/down the top of the glass wall")', () => {
        const foot = layout.ledges.balcony;
        const glass = layout.walls.find((w) => w.id === 'balcony_glass');
        for (const t of [0.1, 0.5, 0.9]) {
          const x = foot[0][0] + (foot.at(-1)[0] - foot[0][0]) * t;
          const at = walk(x, floorAt(foot, x), -1);
          assert.ok(floorOf(at) === 'ledge balcony' && at.x >= glass.x - 1, `went through the glass to ${at.x}, ${at.y}`);
          const up = drive(x, floorAt(foot, x), (_, i) => ({ dir: 0, jump: i === 0 }), 300, (b) => b.onGround);
          assert.equal(floorOf(up), 'ledge handrail', `from ${x}: ${up.x}, ${up.y}`);
        }
      });

      it('a triple jump takes you up a level: from the yard onto the ledge, from beside the house or under it, and on up to the roof (Austin 2026-12-25)', () => {
        const triple = HIGH_JUMPS[0];
        const levels = Object.entries(layout.floors).sort((a, c) => c[1][0][1] - a[1][0][1]);
        for (let k = 1; k < levels.length; k += 1) {
          const [low, high] = [levels[k - 1], levels[k]];
          const x = high[1][0][0] + 160;
          const up = drive(x, floorAt(low[1], x), (_, i) => ({ dir: 0, jump: i === 0, high: triple }), 900, (b) => b.onGround);
          assert.equal(floorOf(up), high[0], `from ${low[0]}: ${up.x}, ${up.y}`);
        }
        const [corner] = layout.ledges.handrail;
        const start = corner[0] - 120;
        const beside = drive(start, floorAt(levels[0][1], start), (b, i) => ({ dir: i > 8 && b.x < corner[0] + 60 ? 1 : 0, jump: i === 0, high: triple }), 900, (b) => b.onGround);
        assert.equal(floorOf(beside), 'ledge handrail', `from beside: ${beside.x}, ${beside.y}`);
      });
    }

    it('no jump, however high, comes to rest off a drawn floor or leaves the world', () => {
      for (const [name, pts] of Object.entries(layout.floors)) {
        const [l, r] = [Math.max(30, pts[0][0] + 2), Math.min(W - 30, pts.at(-1)[0] - 2)];
        for (let x = l; x < r; x += 90) {
          for (const d of [-1, 0, 1]) rests(drive(x, floorAt(pts, x), (_, i) => ({ dir: i < 60 ? d : 0, jump: i === 0 }), 400), `${name} ${x} ${d}`);
        }
        // Triple jumps and spinach jumps at each end, held toward it all the way, and let go in the air.
        for (const high of HIGH_JUMPS) {
          for (const [end, d] of [[l, -1], [r, 1]]) {
            for (const back of [0, 60, 150, 300, 500]) {
              const x = Math.max(l, Math.min(r, end - d * back));
              for (const held of [30, 70, 700]) rests(drive(x, floorAt(pts, x), (_, i) => ({ dir: i < held ? d : 0, jump: i === 0, high }), 900), `${name} ${x} ${d}, ${high.toFixed(1)} high, held ${held}`);
            }
          }
        }
      }
    });
  });

  describe(`I441: ${home.label}, the ways in, up, down and out`, () => {
    /** Every door you can take from (x, y): walking either way, whatever floor that ends on, standing at each as you pass. */
    const reach = (x, y) => {
      const out = new Set();
      for (const d of [-1, 1]) {
        drive(x, y, () => ({ dir: d }), 2800, (b) => {
          const door = b.onGround ? doorAt(street.doors, b.x, b.y, DOOR_PAD) : null;
          if (door) out.add(door.id);
          return false;
        });
      }
      return out;
    };

    it('stairs come out in front of the one they must meet, and back', () => {
      for (const [key, d] of Object.entries(layout.doors)) {
        const own = doorSpot(layout, key);
        assert.equal(doorAt(street.doors, own.x, own.y, DOOR_PAD)?.id, doorId(key), `${key} cannot be taken from its floor`);
        if (!d.to) continue;
        const dest = doorDestination(doorOf(key));
        assert.equal(dest.street, home.tsid);
        assert.equal(checkDoorEntry(doorOf(key), { destination: dest }).ok, true);
        const at = arrivalInTarget(street, doorOf(key).connect.x, doorOf(key).connect.y);
        assert.deepEqual({ x: at.x, y: at.y }, dest.arrive);
        assert.equal(floorOf(settle(dest.arrive.x, dest.arrive.y)), layout.doors[d.to].floor);
        assert.equal(layout.doors[d.to].to, key);
      }
    });

    it('from any floor you can walk and take stairs to the front door', () => {
      for (const [name, pts] of Object.entries(layout.floors)) {
        const x = Math.max(30, Math.min(W - 30, pts[0][0] + 20));
        const seen = new Set();
        const todo = [{ x, y: floorAt(pts, x) }];
        while (todo.length) {
          const at = todo.shift();
          for (const id of reach(at.x, at.y)) {
            if (seen.has(id)) continue;
            seen.add(id);
            const door = street.doors.find((q) => q.id === id);
            if (door.connect.street === home.tsid) todo.push(door.connect.arrive);
          }
        }
        // A ladder's floors are climbed to, not walked: a home with ladders is tried in Chrome too.
        if (!street.ladders.length) assert.ok(seen.has(doorId(front)), `${name}: no way out`);
      }
    });

    if (home.lab) {
      it('its only way out is back to the Lab, and nothing in the game\'s streets leads in', () => {
        assert.deepEqual(street.doors.map((d) => doorDestination(d).street), [home.way.tsid]);
        assert.deepEqual(doorDestination(street.doors[0]).arrive, arrivalInTarget(way, street.doors[0].connect.x, street.doors[0].connect.y) && street.doors[0].connect.arrive);
        assert.equal(floorOf(settle(home.arrive.x, home.arrive.y)), layout.doors[front].floor);
        assert.deepEqual(home.arrive, layout.arrive);
      });
      return;
    }

    if (home.street) {
      it('stands on a street of them: a door there leads in, its front door back out in front of its house, and no post has an arm for it', () => {
        assert.equal(home.street, MODEL_STREET.tsid);
        assert.deepEqual(way.signposts.flatMap((p) => p.connects).filter((c) => c.tsid === home.source), []);
        const [into, ...more] = way.doors.filter((d) => d.connect.tsid === home.source);
        assert.equal(more.length, 0);
        const at = doorDestination(into);
        assert.deepEqual([at.street, at.arrive], [home.tsid, layout.arrive]);
        assert.equal(floorOf(settle(at.arrive.x, at.arrive.y)), layout.doors[front].floor);
        const out = doorDestination(doorOf(front));
        assert.equal(out.street, home.street);
        assert.equal(doorAt(way.doors, out.arrive.x, out.arrive.y)?.id, into.id);
      });
      return;
    }

    if (home.row) {
      it('stands in its row: the door leads on to the next yard, the last one\'s out, and its sign to every other and out', () => {
        const row = homeRow(home);
        const next = nextHome(home);
        const out = doorDestination(doorOf(front));
        assert.equal(out.street, next ? row[row.indexOf(home) + 1].tsid : home.onward?.tsid || home.way.tsid);
        const [sign] = street.signposts;
        assert.ok(sign.connects.length <= 5, 'a post holds five arms');
        assert.deepEqual(sign.connects.map((c) => `G${c.tsid.slice(1)}`), [home.way.tsid, ...row.filter((h) => h !== home).map((h) => h.tsid)]);
        for (const { street: to, arrive } of [out, ...sign.connects.map((c) => ({ street: `G${c.tsid.slice(1)}`, arrive: c.arrive }))]) {
          if (to === home.onward?.tsid) continue; // a street of homes for sale (tests/model-quarter.test.js)
          if (to === home.way.tsid) assert.deepEqual(arrive, (({ x, y }) => ({ x, y }))(arrivalInTarget(way, post.x, post.y)));
          else assert.deepEqual(arrive, arriveSpot(readLayout(modelHome(to))));
        }
        const at = arriveSpot(layout);
        const landed = floorOf(settle(at.x, at.y));
        assert.ok(landed === layout.doors[front].floor || landed === 'yard', landed); // the stairs from any floor are checked above
        assert.ok(Math.abs(at.x - layout.sign.x) < 40, 'you come in beside the sign');
        assert.equal(doorAt(street.doors, at.x, at.y), null);
        assert.equal(post.connects.filter((c) => c.tsid === home.source).length, leadsRow(home) ? 1 : 0);
      });
      if (!leadsRow(home)) return;
    }

    it(`${home.way.label}'s post leads in by the front door, and it leads back beside the post${WAY_OPENS_WITH_ITS_ROAD.has(home.tsid) ? '' : ', on a road open to everyone'}`, () => {
      const arm = post.connects.filter((c) => c.tsid === home.source);
      assert.equal(arm.length, 1);
      assert.equal(arm[0].label, home.row || home.label);
      assert.ok(post.connects.length <= 5, 'a post holds five arms');
      if (!home.row) assert.equal(floorOf(settle(arm[0].arrive.x, arm[0].arrive.y)), layout.doors[front].floor);
      if (!home.row) assert.equal(doorAt(street.doors, arm[0].arrive.x, arm[0].arrive.y, DOOR_PAD)?.id, doorId(front));
      // Its road is open to everyone from the start, so nobody is shut in or out.
      const jobs = JSON.parse(readFileSync(join(dir, '../content/street-jobs.json'), 'utf8')).jobs;
      // Aranna has no street like that: every one is a project's (WAY_OPENS_WITH_ITS_ROAD).
      if (WAY_OPENS_WITH_ITS_ROAD.has(home.tsid)) assert.equal(read(home.way.tsid).hubId, home.hubId);
      else for (const job of Object.values(jobs).filter((j) => j.kind === 'street' && j.street === home.way.tsid)) assert.ok(exemptForEveryone(job));
      const out = doorDestination(read(homeRow(home).at(-1).tsid).doors.find((d) => d.id === doorId(front)));
      if (home.onward) return assert.equal(out.street, home.onward.tsid);
      assert.equal(out.street, home.way.tsid);
      const at = arrivalInTarget(way, post.x, post.y);
      assert.ok(at.snapped);
      assert.deepEqual(out.arrive, { x: at.x, y: at.y });
    });
  });

  describe(`I441: ${home.label}, furnished like a show house`, () => {
    const seats = streetDecoSeats(street);
    const staged = street.layers.find((l) => l.id === 'middleground').decos.filter((d) => d.src || d.seat);

    it('has somewhere to sit, several side by side and lying down on at least one', () => {
      assert.ok(seats.length >= 3, `${seats.length} seats`);
      const couch = seats.find((s) => s.row.classTsid === 'map_couch');
      assert.deepEqual(seatVerbs(couch.row.classTsid).map((v) => v.id), ['seat_sit', 'seat_lie']);
      // Every seat the layout asks for is one (mapSeat drops a seat whose numbers make no sense).
      assert.equal(seats.filter((s) => s.deco.seat).length, staged.filter((d) => d.seat).length + (street.seats || []).length);
    });

    it('every seat is over a floor you can stand on, near enough to get onto and back off', () => {
      for (const { row, deco } of seats) {
        const label = decoSeatLabel(deco);
        assert.ok(hasSeat(row), label);
        const [x1, y, x2] = row.lines[0];
        for (const x of [x1 + 18, x2 - 18]) {
          const under = Object.values(layout.floors).filter((p) => x >= p[0][0] && x <= p.at(-1)[0]).map((p) => floorAt(p, x)).filter((f) => f > y - 30);
          const floor = Math.min(...under);
          // A seat's front is behind or on the walk line: its line 25 to 150 px over it, its foot no more than 20 in front.
          assert.ok(floor - y > 25 && floor - y < 150, `${label} at ${x}: ${Math.round(floor - y)} px over the floor`);
          assert.ok(row.y - floor < 20, `${label} stands ${Math.round(row.y - floor)} px in front of the walk line`);
          assert.equal(floorOf(settle(x, floor)) !== null, true);
        }
        const sit = seatFor(row, 'seat_sit', { fromX: x1, fromY: row.y, facing: 1 });
        assert.ok(sit.x >= x1 && sit.x <= x2 && Math.abs(sit.y - y) <= 1, label);
        if (row.classTsid !== 'map_couch') continue;
        assert.ok(seatFor(row, 'seat_lie', { fromX: x1, fromY: row.y, facing: 1 }), `${label} is too short to lie on`);
        assert.ok(seatFor(row, 'seat_sit', { fromX: x1, fromY: row.y, facing: 1, others: [sit] }), `${label} seats one`);
      }
    });

    it('Enter at a door takes the door: no seat is in its reach there, but one that is only clicked', () => {
      const spots = [...Object.values(layout.doors), ...(layout.sign ? [{ x: layout.sign.x, floor: layout.doors[front].floor }] : [])];
      for (const { x, floor } of spots) {
        const y = floorAt(layout.floors[floor], x);
        const here = seats.filter((s) => Math.abs(s.row.y - y) < 150); // on this floor, not the one over or under it
        for (const { row, deco } of here) assert.ok(deco.byDoor || Math.abs(row.x - x) - row.w / 2 > ENTER_REACH, `${decoSeatLabel(deco)} is in reach at ${x}`);
      }
      assert.ok(seats.filter((s) => !s.deco.byDoor).length >= 2);
    });

    it('a chair drawn from the side seats you the way it faces', () => {
      for (const { row, deco } of seats) {
        const face = Object.keys(DECO_SEAT_FACES).find((k) => deco.sprite === k || deco.sprite?.startsWith(`${k}_`));
        if (!face) continue;
        const want = DECO_SEAT_FACES[face] * (deco.flip ? -1 : 1);
        assert.equal(seatFor(row, 'seat_sit', { fromX: row.x, fromY: row.y, facing: -want }).facing, want, deco.sprite);
      }
    });

    it('stands clear of the doors and inside the street, and is nobody\'s: scenery with no item in it', () => {
      for (const f of layout.furniture) {
        const d = staged.find((q) => q.sprite === f.n.replace('/', '_')) || street.layers.flatMap((l) => l.decos).find((q) => q.sprite === f.n);
        assert.ok(d, f.n);
        assert.ok(f.x - d.w / 2 >= 0 && f.x + d.w / 2 <= W && f.b <= H, `${f.n} is off the street`);
        if (/rug/.test(f.n)) continue;
        for (const [key, door] of Object.entries(layout.doors)) {
          const over = Math.min(f.x + d.w / 2, door.x + door.w / 2) - Math.max(f.x - d.w / 2, door.x - door.w / 2);
          const up = Math.min(f.b, door.b) - Math.max(f.b - d.h, door.b - door.h);
          assert.ok(over < 12 || up < 0, `${f.n} stands in front of ${key}`);
        }
      }
      for (const d of street.layers.flatMap((l) => l.decos)) for (const k of ['item', 'classTsid', 'id', 'verbs', 'npc']) assert.equal(k in d, false, `${d.sprite} has ${k}`);
    });

    it('Glitchmas snow falls outside, never in a room', () => {
      const { rects } = modelHomeSnow({ tsid: home.tsid });
      const wet = (x, y) => rects.some(([l, t, w, h]) => x >= l && x < l + w && y >= t && y < t + h);
      assert.ok(layout.indoors.length && layout.outdoors.length);
      for (const [x, y] of layout.indoors) assert.equal(wet(x, y), false, `snow indoors at ${x}, ${y}`);
      for (const [x, y] of layout.outdoors) assert.equal(wet(x, y), true, `no snow outdoors at ${x}, ${y}`);
    });
  });
}

describe('I441: the Alakol balconies stop at the drawn edge, and the Large one\'s roof garden is walked off', () => {
  it('not at the slab\'s front corner, where you stood on air (Austin 2026-12-25)', () => {
    for (const [tsid, floor, corner, edge] of [['GHV38BSD7G32CMQ', 'main', 1866, 1979], ['GHV3O6D3AG32NTH', 'main', 1750, 1852]]) {
      const home = modelHome(tsid);
      const layout = readLayout(home);
      const pts = layout.floors[floor];
      const x = pts[0][0] + 200;
      const w = walker(read(tsid), layout).walk(x, floorAt(pts, x), -1);
      assert.ok(w.x > edge + FOOT && w.x < edge + 60 && w.x > corner + 80, `${home.label} ${floor}: stopped at ${w.x}`);
    }
  });

  it('the roof garden: walk on, over the painted rim and down to the yard, no jump and never on air (Austin 2026-12-28)', () => {
    for (const tsid of ['GHV38BSD7G32CMQ', 'GHV3O6D3AG32NTH', 'GIF1737DK0526F5', 'GIFCH1JF8K42GUU']) {
      const layout = readLayout(modelHome(tsid));
      if (!layout.ledges?.roof_rim) continue;
      const street = read(tsid);
      const rim = layout.ledges.roof_rim;
      const top = layout.floors.top;
      assert.ok(Math.abs(floorAt(rim, top[0][0]) - top[0][1]) < 1, 'the floor ends where it meets the rim');
      const step = walker(street, layout);
      const seen = [];
      const off = step.drive(top[0][0] + 200, top[0][1], () => ({ dir: -1 }), 900, (b) => { seen.push([b.x, b.y, step.floorOf(b), b.onGround]); return step.floorOf(b) === 'yard'; });
      assert.ok(off.done, `stopped at ${off.x}, ${off.y}`);
      for (const [x, y, on, ground] of seen) if (ground && on !== 'yard') assert.ok(x >= rim[0][0] - LEDGE_END - 1, `stood on air at ${x}, ${y}`);
      assert.ok(seen.some(([, , on]) => on === 'ledge roof_rim'), 'over the rim');
      const back = step.drive(rim[0][0] + 20, floorAt(rim, rim[0][0] + 20), () => ({ dir: 1 }), 900, (b) => b.x > top[0][0] + 250);
      assert.ok(back.done, `could not walk back in: ${back.x}, ${back.y}`);
    }
  });
});

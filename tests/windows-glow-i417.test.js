/**
 * I417 (ours): a house's windows glow at night while a lamp is on inside. The game answers that for your own rooms
 * (js/house-lamps.js) and the site for everyone else's (groddle-afternoon-site src/HouseLamps.php), as one true or
 * false; the glass of every house picture is js/house-windows-data.js (tools/house-windows).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { anyLampOn, lampIsOn } from '../public/js/house-lamps.js?v=fad944f4';
import { HOME_NIGHT_LIGHTS } from '../public/js/home-night-lights-data.js?v=1d43bfd4';
import { HOUSE_WINDOWS, HOUSE_WINDOWS_LIKE } from '../public/js/house-windows-data.js?v=9cc1f3ba';
import { panesOf, windowBoxes } from '../public/js/house-windows.js?v=aa89cddf';
import { HOUSE_ART } from '../public/js/home-house-art.js?v=404470df';
import { visitorHomeState } from '../public/js/features/homes-feature.js?v=4d6ad394';
import { HAS_PHP, PHP } from './php.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = process.env.GRODDLE_SITE_DIR || join(root, '../groddle-afternoon-site');
const read = (p) => readFileSync(join(root, p), 'utf8');
const skip = (!HAS_PHP && 'no php') || (!existsSync(join(SITE, 'src/HouseLamps.php')) && 'no site checkout');

const php = (code, input) => JSON.parse(execFileSync(PHP, ['-r', `foreach (['HouseLamps', 'Neighbours'] as $c) require ${JSON.stringify(SITE)} . "/src/$c.php"; $in = json_decode(stream_get_contents(STDIN)); ${code}`], { input: JSON.stringify(input), encoding: 'utf8' }));

/** Every class and style the game has a light for, and a few it has not, each lit, dimmed, off, in the yard. */
function everyPiece() {
  const rows = [];
  const kinds = Object.keys(HOME_NIGHT_LIGHTS).map((k) => k.split('/')).map(([cls, id = '']) => [cls, id]);
  for (const cls of ['furniture_shelf', 'bag_furniture_sdb', 'furniture_chair', 'furniture_fireplace', 'furniture_window']) kinds.push([cls, '']);
  for (const [classTsid, upgradeId] of kinds) {
    for (const more of [{}, { light: 0.25 }, { light: 0 }, { yard: true }, { lit: false }, { lit: true }, { underLight: true }, { underLight: true, light: 0 }]) {
      rows.push({ id: rows.length + 1, classTsid, ...(upgradeId ? { upgradeId } : {}), ...more });
    }
  }
  return rows;
}

describe('a lamp is on', () => {
  it('lamps, candles, a lit fire and under-shelf lights; not a screen, a glow, nor one that is off or in the yard', () => {
    assert.equal(lampIsOn({ classTsid: 'furniture_floorlamp' }), true);
    assert.equal(lampIsOn({ classTsid: 'furniture_floorlamp', light: 0.25 }), true);
    assert.equal(lampIsOn({ classTsid: 'furniture_floorlamp', light: 0 }), false);
    assert.equal(lampIsOn({ classTsid: 'furniture_floorlamp', yard: true }), false);
    assert.equal(lampIsOn({ classTsid: 'furniture_fireplace' }), true);
    assert.equal(lampIsOn({ classTsid: 'furniture_fireplace', lit: false }), false);
    assert.equal(lampIsOn({ classTsid: 'furniture_shelf' }), false);
    assert.equal(lampIsOn({ classTsid: 'furniture_shelf', underLight: true }), true);
    assert.equal(lampIsOn({ classTsid: 'furniture_window' }), false);
    assert.equal(anyLampOn([null, { placed: [{ classTsid: 'furniture_chair' }] }]), false);
    assert.equal(anyLampOn([{ placed: [] }, { placed: [{ classTsid: 'furniture_tablelamp' }] }]), true);
  });

  it('the site says the same of every piece there is', { skip }, () => {
    const rows = everyPiece();
    assert.ok(rows.length > 300);
    const theirs = php('echo json_encode(array_map(fn ($r) => Groddle\\Minn\\HouseLamps::room((object) ["placed" => [$r]]), $in));', rows);
    const ours = rows.map(lampIsOn);
    assert.deepEqual(rows.filter((r, i) => ours[i] !== theirs[i]), []);
    assert.ok(ours.some(Boolean) && ours.some((x) => !x));
  });

  it('the site looks in the house and its upper floors, or the one treehouse asked about', { skip }, () => {
    const lamp = { placed: [{ classTsid: 'furniture_floorlamp' }] };
    const dark = { placed: [{ classTsid: 'furniture_chair' }] };
    const homes = [
      { decor: lamp }, { decor: dark, floors: { upper: [dark, lamp] } }, { decor: dark }, {},
      { decor: dark, treehouse: lamp }, { apartment: lamp }, { towerDecor: [lamp] }, { decor: 'x', floors: { upper: 'y' } },
    ];
    const state = (h) => ({ systems: { features: { homes: h } } });
    assert.deepEqual(php('echo json_encode(array_map(fn ($s) => Groddle\\Minn\\Neighbours::lampOn($s), $in));', homes.map(state)), [true, true, false, false, false, false, false, false]);
    assert.deepEqual(php('echo json_encode([Groddle\\Minn\\Neighbours::lampOn($in, 0), Groddle\\Minn\\Neighbours::lampOn($in, 2), Groddle\\Minn\\Neighbours::lampOn($in, 3)]);', state({ decor: lamp, treehouse: dark, treehouseRooms: { 2: lamp } })), [false, true, false]);
  });

  it('one word leaves the site, and only when it is so', { skip }, () => {
    const neighbours = readFileSync(join(SITE, 'src/Neighbours.php'), 'utf8');
    const quarter = readFileSync(join(SITE, 'src/Quarter.php'), 'utf8');
    assert.match(neighbours, /if \(self::lampOn\(\$theirs\)\) \{\s+\$homes = clone \$homes;\s+\$homes->lampOn = true;/);
    assert.match(quarter, /\$kind !== self::KIND_APARTMENT && Neighbours::lampOn\([^;]+\{\s+\$front\['lampOn'\] = true;/);
    // Someone outside keeps the word and still gets none of the rooms.
    const seen = php('echo json_encode(Groddle\\Minn\\Neighbours::forVisitor(["homes" => $in], false));', { lampOn: true, decor: { placed: [] }, floors: { upper: [] } });
    assert.deepEqual(seen.homes, { lampOn: true });
  });

  it('a visitor\'s house reads it', () => {
    const view = (homes) => visitorHomeState({ owner: { id: 7, name: 'A' }, home: { owned: true, style: 'meadow' }, homes });
    assert.equal(view({ lampOn: true }).lampOn, true);
    assert.equal(view({ lampOn: 'yes' }).lampOn, false);
    assert.equal(view({}).lampOn, false);
    assert.equal(view({}).owner, 7);
  });
});

describe('the glass', () => {
  it('lies inside its picture', () => {
    const size = {};
    for (const h of Object.values(HOUSE_ART)) for (const l of h.layers) for (const a of l.part ? l.art : [l.art]) if (a) size[a[0]?.replace?.('.webp', '')] = a.slice(3, 5);
    let checked = 0;
    for (const [name, panes] of Object.entries(HOUSE_WINDOWS)) {
      if (!name.startsWith('door_asset_')) assert.ok(size[name], name);
      for (const p of panes) {
        assert.ok(p.length >= 6 && p.length % 2 === 0, name);
        if (!size[name]) continue;
        checked += 1;
        for (let i = 0; i < p.length; i += 2) assert.ok(p[i] >= -1 && p[i] <= size[name][0] + 1 && p[i + 1] >= -1 && p[i + 1] <= size[name][1] + 1, `${name} ${p[i]},${p[i + 1]}`);
      }
    }
    assert.ok(checked > 100);
    for (const [name, like] of Object.entries(HOUSE_WINDOWS_LIKE)) {
      assert.ok(size[name] && HOUSE_WINDOWS[like], name);
      assert.ok(Math.abs(size[name][0] - size[like][0]) <= 1 && Math.abs(size[name][1] - size[like][1]) <= 1, name);
      assert.equal(panesOf(name), HOUSE_WINDOWS[like]);
    }
    assert.equal(panesOf('cottage_chimney_1'), null);
  });

  it('panes side by side are one window with one halo', () => {
    const pane = (x) => [x, 0, x + 10, 0, x + 10, 20, x, 20];
    assert.deepEqual(windowBoxes([pane(0), pane(14), pane(90)]), [{ l: 0, t: 0, r: 24, b: 20 }, { l: 90, t: 0, r: 100, b: 20 }]);
  });
});

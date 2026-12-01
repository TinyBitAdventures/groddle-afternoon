/**
 * #864 (desktop 1536x897): the half-forgotten Glitch of Notice the Unnoticeable could not be found on
 * Vekke Vets (GDO8HM0S8DD240C). The street has no Glitch spot on record, so tools/phantom-spots/build.py
 * chose one from its art, but its cover test only counted the middleground and street-sized layers
 * over an 80 x 120 box. Vekke Vets' 4400 px foreground (on a 4000 px street) slides against the
 * ground, and a pillar of it stood over the ghost at [930, -240] as the player came up to it; and the
 * street's middleground is one rock mass, so no floor of it showed the ghost under the decos at all
 * (the builder fell back to a hidden spot without saying so). Now the builder measures the ghost's
 * own shape, every layer in front of the middleground while the camera walks up to the spot
 * (street-render.js parallaxLayerOffset), and the trees, Street Spirit, shrine and rocks the street
 * plans in front of it (tools/phantom-spots/planned.mjs); where no floor shows it under the decos,
 * it stands over them ('over', Glitch's at_bottom overlay place).
 *
 * The art is measured here on its own, at full size: each deco (rotated about its feet, as
 * street-render.js draws them) over the echo's last appear frame at 0.62, standing on its foot.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { python311 } from './python311.js';
import { PHANTOM_SPOTS } from '../public/js/phantom-spots-data.js?v=2e931fdf';
import { phantomSpotFor } from '../public/js/ghost-quest.js?v=a76793ee';
import { applyStreetIndex, loadStreetDataFromFs, setZoneStreetsShown } from '../public/js/street-loader.js?v=b8ea30df';
import { setStreetEcologyCatalog } from '../public/js/street-ecology.js?v=f15a4db3';
import { setCreatureEcology } from '../tools/build-realtime-objects.mjs';
import { plannedCovers } from '../tools/phantom-spots/planned.mjs';

const root = join(import.meta.dirname, '..');
const python = python311;

const FRONT_LIMIT = 0.25; // sliding front art, on average while walking up to it
const UNDER_LIMIT = 0.75; // everything drawn over it at an under-the-decos spot
const THINGS_LIMIT = 0.25; // a planned tree, Street Spirit, shrine or rock

const measure = String.raw`
import json, os, sys
import numpy as np
from PIL import Image
PUB = sys.argv[1]
rows = json.loads(sys.argv[2])
_a = {}
def alpha(name):
    if name not in _a:
        _a[name] = None
        for ext in ('.webp', '.png'):
            p = os.path.join(PUB, 'assets', 'decos', 'groddle', name + ext)
            if os.path.exists(p):
                _a[name] = Image.open(p).convert('RGBA').getchannel('A')
                break
    return _a[name]
# The echo's body: phantomAppear's last frame (46 frames, 6 a row, 147 x 214), at 0.62, on its foot (85.5, 193).
cell = Image.open(os.path.join(PUB, 'assets', 'sprites', 'quests', 'phantom-appear.webp')).getchannel('A')
cell = cell.crop((3 * 147, 7 * 214, 4 * 147, 8 * 214)).point(lambda v: v if v >= 40 else 0)  # its body, not the glow
l, t, r, b = cell.getbbox()
ghost = cell.crop((l, t, r, b))
ghost = np.asarray(ghost.resize((round((r - l) * 0.62), round((b - t) * 0.62))), np.float32) / 255
weights = ghost / ghost.sum()
GH, GW = weights.shape
OX, OY = (l - 85.5) * 0.62, (t - 193) * 0.62
VIEWS = ((1000, 600), (1400, 820), (1800, 1040))
def paint(dst, decos, lx, ly, gx, gy):
    """Max each deco's alpha into dst, the ghost's window with its top-left at street-local (gx+OX, gy+OY)."""
    bx0, by0 = gx + OX, gy + OY
    for d in decos:
        w, h = max(1, int(d['w'])), max(1, int(d['h']))
        fx, fy = lx + d['x'], ly + d['y']
        reach = (w * w + h * h) ** 0.5 if d.get('r') else 0
        if fx + max(w / 2, reach) < bx0 or fx - max(w / 2, reach) > bx0 + GW or fy - max(h, reach) > by0 + GH or fy + reach < by0:
            continue
        a = alpha(d.get('sprite', ''))
        if a is None:
            continue
        im = a.resize((w, h))
        if d.get('flip'):
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
        if d.get('r'):
            big = Image.new('L', (w * 3, h * 3), 0)
            big.paste(im, (w, h))
            im = big.rotate(-d['r'], center=(w * 1.5, h * 2))
            x0, y0 = fx - w * 1.5, fy - h * 2
        else:
            x0, y0 = fx - w / 2, fy - h
        ox0, oy0 = max(x0, bx0), max(y0, by0)
        ox1, oy1 = min(x0 + im.width, bx0 + GW), min(y0 + im.height, by0 + GH)
        if ox1 <= ox0 or oy1 <= oy0:
            continue
        arr = np.asarray(im, np.float32) / 255
        sub = arr[int(oy0 - y0):int(oy1 - y0), int(ox0 - x0):int(ox1 - x0)]
        tgt = dst[int(oy0 - by0):int(oy0 - by0) + sub.shape[0], int(ox0 - bx0):int(ox0 - bx0) + sub.shape[1]]
        np.maximum(tgt, sub[:tgt.shape[0], :tgt.shape[1]], out=tgt)
out = {}
for tsid, sx, sy, cams in rows:
    s = json.load(open(os.path.join(PUB, 'assets', 'streets', tsid + '.json')))
    b = s['bounds']; W = b['r'] - b['l']; H = b['b'] - b['t']
    gx, gy = sx - b['l'], sy - b['t']
    mz = next((l.get('z') or 0 for l in s['layers'] if l.get('name') == 'middleground'), 0)
    sized = lambda l: abs((l.get('w') or W) - W) <= 2 and abs((l.get('h') or H) - H) <= 2
    mid = np.zeros((GH, GW), np.float32)
    fronts = []
    for layer in s.get('layers', []):
        if layer.get('name') == 'middleground':
            paint(mid, layer.get('decos', []), -b['l'], -b['t'], gx, gy)
        elif sized(layer) and (layer.get('z') or 0) >= 0:
            paint(mid, layer.get('decos', []), 0, 0, gx, gy)
        elif (layer.get('z') or 0) > mz and not sized(layer):
            fronts.append(layer)
    worst, worst_win = 0.0, np.zeros((GH, GW), np.float32)
    for vw, vh in VIEWS:
        wins = []
        for cam in cams:
            win = np.zeros((GH, GW), np.float32)
            for layer in fronts:
                lw, lh = layer.get('w') or W, layer.get('h') or H
                mx, my = W - vw, H - vh
                cx = min(mx, max(0, gx + cam - vw / 2)) if mx > 0 else 0
                cy = min(my, max(0, gy - vh * 0.75)) if my > 0 else 0
                lx = cx + cx / mx * (vw - lw) if mx > 0 else (W - lw) / 2
                ly = cy + cy / my * (vh - lh) if my > 0 else H - lh
                paint(win, layer.get('decos', []), lx, ly, gx, gy)
            wins.append(win)
        win = np.mean(wins, axis=0)
        c = float((win * weights).sum())
        if c >= worst:
            worst, worst_win = c, win
    out[tsid + ':' + str(sx)] = {
        'front': round(worst, 3),
        'under': round(float((np.maximum(mid, worst_win) * weights).sum()), 3),
    }
print(json.dumps(out))
`;

const hasPython = existsSync(python) && (() => {
  try {
    execFileSync(python, ['-I', '-c', 'import numpy, PIL'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
const skip = !hasPython && 'needs python3.11 with numpy and Pillow';

const APPROACH = [-400, -300, -200, -100, 0, 100, 200, 300, 400];

/** rows: [tsid, x, y, camera offsets from the spot] -> { 'tsid:x': { front, under } }. */
function cover(rows) {
  return JSON.parse(execFileSync(python, ['-I', '-c', measure, join(root, 'public'), JSON.stringify(rows)], {
    encoding: 'utf8', timeout: 600000, maxBuffer: 1 << 24,
  }));
}

const index = JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')).streets;
const chosen = Object.entries(PHANTOM_SPOTS)
  .filter(([tsid, r]) => r[2] === 'chosen' && existsSync(join(root, 'public/assets/streets', `${tsid}.json`)));

describe('#864 the half-forgotten Glitch on Vekke Vets', () => {
  it('stood where the front pillar and the rock hid it; now it shows', { skip }, () => {
    // The report: the player 105 px left of the old spot, the pillar over the ghost.
    const old = cover([['GDO8HM0S8DD240C', 930, -240, [-105]]])['GDO8HM0S8DD240C:930'];
    assert.ok(old.front >= 0.6, `the pillar over the old spot: ${old.front}`);
    assert.ok(old.under >= 0.95, `the rock over the old spot: ${old.under}`);
    const spot = phantomSpotFor('GDO8HM0S8DD240C');
    assert.ok(spot && !spot.glitch);
    // No floor of Vekke Vets shows it under the middleground's rock, so it stands over it.
    assert.equal(spot.overDecos, true);
    const now = cover([['GDO8HM0S8DD240C', spot.x, spot.y, APPROACH]])[`GDO8HM0S8DD240C:${spot.x}`];
    assert.ok(now.front <= FRONT_LIMIT, `front art over the new spot: ${now.front}`);
  });
});

describe('#864 no chosen spot is hidden', () => {
  it('by sliding front layers while the player walks up to it, or by the decos over it', { skip }, () => {
    assert.ok(chosen.length > 250, `${chosen.length} chosen spots`);
    const got = cover(chosen.map(([tsid, r]) => [tsid, r[0], r[1], APPROACH]));
    const bad = [];
    for (const [tsid, r] of chosen) {
      const c = got[`${tsid}:${r[0]}`];
      const label = index[tsid]?.label || tsid;
      if (c.front > FRONT_LIMIT) bad.push(`${label}: front ${c.front}`);
      if (r[3] !== 'over' && c.under > UNDER_LIMIT) bad.push(`${label}: under the decos ${c.under}`);
    }
    assert.deepEqual(bad, []);
  });

  it('by a planned tree, Street Spirit, shrine or rock', async () => {
    setZoneStreetsShown(false);
    applyStreetIndex(JSON.parse(readFileSync(join(root, 'public/assets/streets/index.json'), 'utf8')));
    const ecology = JSON.parse(readFileSync(join(root, 'public/assets/content/street-ecology.json'), 'utf8'));
    setStreetEcologyCatalog(ecology);
    setCreatureEcology(ecology);
    const bad = [];
    for (const [tsid, [x, y]] of chosen) {
      const data = await loadStreetDataFromFs(tsid, join(root, 'public/assets/streets'));
      // The echo's body: 34 x 84 px, 19 px left and 15 right of its feet (phantomAppear frame 45 at 0.62).
      for (const [tx, ty, w, h, what] of plannedCovers(data)) {
        const ox = Math.max(0, Math.min(x + 15, tx + w / 2) - Math.max(x - 19, tx - w / 2));
        const oy = Math.max(0, Math.min(y, ty) - Math.max(y - 84, ty - h));
        if ((ox * oy) / (34 * 84) > THINGS_LIMIT) bad.push(`${data.label || tsid}: ${what} at ${tx}, ${ty}`);
      }
    }
    assert.deepEqual(bad, []);
  });

  it('a hunt reads the spot from the data each time, so a saved haunt finds the moved spot', () => {
    // The save keeps only street ids (haunts, foundStreets); game.js phantomSpotHere asks
    // phantomSpotFor on every spawn, so a player mid-hunt meets the ghost at its new spot.
    const game = readFileSync(join(root, 'public/game.js'), 'utf8');
    const here = game.slice(game.indexOf('function phantomSpotHere('), game.indexOf('function spawnPhantomQuestEncounter('));
    assert.match(here, /phantomSpotFor\(currentStreetTsid\)/);
    const quest = readFileSync(join(root, 'public/js/ghost-quest.js'), 'utf8');
    assert.doesNotMatch(quest, /spotX|spot_x|savedSpot/);
  });
});

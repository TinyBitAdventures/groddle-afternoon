#!/usr/bin/env python3.11
"""Where the words go on a Quarter house's plaque (the Staff plaque, Austin 2026-12-04).

Every one of Tiny Speck's Quarter house decos (pol_ext_meadow's fifteen door_asset_house_*, pol_ext_alakol's
five door_asset_alakol_*, CC0) places a `plate` MovieClip on its root timeline: the oval enamel plaque, the
wooden board or the metal plate beside the door. The client gave a numbered house its number there:
DoorView.as 233-235 calls the deco's showNumber(house_number), and the deco's own code
(door_asset_*_fla.MainTimeline.showNumber) lays one digit symbol a character in a row and adds the row to
the plate: each digit `digit_y` down, `digit_padd` px after the one before, the row's x
plate_padd_l + round((plate.width - plate_padd_r - plate_padd_l - row.width) / 2), the four numbers set per
deco in its frame1. A static render shows the plaque blank, as the remake draws it (no lot is numbered on
its plaque yet).

The remake writes "Staff" on an administrator's house plaque (js/staff-plaque.js; ours, inventions
staff-house-plaque) in the place showNumber would have put the number. This tool reads, per deco, the
plate's placement (its matrix: translate and scale), its own bounds, frame1's four numbers and the digits'
height and ink (their darkest fill) from the SWF (FFDec -swf2xml and -export script, data only, never run),
and writes the text box in the deco's stage px to house-plaques.json and js/house-plaque-art.js.

The home street's house (a chassis, Glitch's ten house styles) has no plaque of its own. The remake gives
each one a small plaque by its door (Austin 2026-12-04; ours, the placement in js/staff-plaque.js
homePlaqueAt): the oval enamel plaque of HOME_PLATE_FROM, Tiny Speck's own `plate` sprite exported from its
SWF (FFDec -export sprite, 4x), shipped as assets/sprites/house-plaque/plaque_oval.webp, with its word row
as shares of the plate (`frac`) and its digits' ink, as HOME_PLAQUE.

Usage (python3.11; FFDec needs Java 21):
  python3.11 -I tools/deco-pipeline/house-plaques.py --work <scratch dir>
  python3.11 -I tools/deco-pipeline/house-plaques.py --check     (no FFDec; exit 1 when the JS is stale)
"""
import argparse, importlib.util, json, os, re, shutil, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True  # no __pycache__ in tools/
sys.path.insert(0, HERE)
import build  # noqa: E402  (paths, FFDec)
audit = build.audit
swfinfo = build.swfinfo

_spec = importlib.util.spec_from_file_location('door_plates', os.path.join(HERE, 'door-plates.py'))
door_plates = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(door_plates)

PLAN = os.path.join(HERE, 'house-plaques.json')
# door-signs.json: per deco the shipped art's 2x size and the offset that moves the SWF's 2x render onto it
# (several decos ship their kept PNG, which sits a few px off the SWF stage).
SIGNS = os.path.join(HERE, 'door-signs.json')
JS = os.path.join(build.PUBLIC, 'js', 'house-plaque-art.js')
VERSION = 1
# The home street's plaque: this deco's plate (the oval enamel plaque with its scroll bracket).
HOME_PLATE_FROM = 'door_asset_house_large_01'
HOME_PLATE_ZOOM = 4
HOME_PLATE_FILE = 'assets/sprites/house-plaque/plaque_oval.webp'
TWIPS = 20
HOUSE = re.compile(r'^door_asset_(house_(large|medium|small)_0[1-5]|alakol_[1-5])$')
PARAMS = ('digit_y', 'digit_padd', 'plate_padd_l', 'plate_padd_r')


def house_decos(work):
    """{deco: SWF path} for the Quarter house decos whose root places a `plate`."""
    plan = build.read_plan()['decos']
    index = audit.bundle_index()
    out = {}
    for n in sorted(plan):
        row = plan[n]
        # Decos kept as their PNG (mode png) still name the SWF they came from: its plate is theirs.
        if not HOUSE.match(n) or not row.get('swf'):
            continue
        swf = audit.swf_path(row['swf'], work, index)
        if swf and os.path.exists(swf) and 'plate' in swfinfo.root_names(swf):
            out[n] = swf
    return out


def frame1_params(as_text):
    """frame1's numbers (the last assignment of each wins, as the frame script runs top to bottom)."""
    body = as_text[as_text.find('function frame1'):]
    out = {}
    for name, value in re.findall(r'(?:this\.)?(digit_y|digit_padd|plate_padd_l|plate_padd_r)\s*=\s*(-?\d+)\s*;', body):
        out[name] = int(value)
    missing = [p for p in PARAMS if p not in out]
    if missing:
        raise SystemExit(f'frame1 lacks {missing}')
    return out


def shape_colours(defs, cid):
    el = defs.get(cid)
    if el is None:
        return []
    if el.get('type', '').startswith('DefineShape'):
        return [(int(c.get('red')), int(c.get('green')), int(c.get('blue'))) for c in el.iter() if c.get('red') is not None]
    out = []
    sub = el.find('subTags')
    for p in sub if sub is not None else []:
        if p.get('characterId'):
            out += shape_colours(defs, p.get('characterId'))
    return out


def scale_of(place):
    m = place.find('matrix')
    if m is None or m.get('hasScale') != 'true':
        return 1.0, 1.0
    return float(m.get('scaleX')), float(m.get('scaleY'))


def geometry(xml_path, as_text, stage):
    _tree, _root, tags, defs, classes = door_plates.read_swf_xml(xml_path)
    plate = next((p for p in tags if p.get('type', '').startswith('PlaceObject') and p.get('name') == 'plate'), None)
    if plate is None or any(f'digit_{n}' not in classes for n in range(10)):
        return None
    tx, ty = door_plates.translate(plate)
    sx, sy = scale_of(plate)
    pb = door_plates.bounds_of(defs, plate.get('characterId'))
    p = frame1_params(as_text)
    # AS3 plate.width: the plate's bounds as its parent sees them (scaled), used by showNumber as a length in the plate's own space.
    width = (pb[2] - pb[0]) / TWIPS * sx
    digit_h = max((lambda b: b[3] - b[1])(door_plates.bounds_of(defs, classes[f'digit_{n}'])) for n in range(10)) / TWIPS
    # The row's room in the plate's own space, then in the deco's stage px.
    x0, x1 = p['plate_padd_l'], width - p['plate_padd_r']
    y0, y1 = p['digit_y'], p['digit_y'] + digit_h
    ox, oy = tx / TWIPS, ty / TWIPS
    box = [ox + sx * x0, oy + sy * y0, sx * (x1 - x0), sy * (y1 - y0)]
    ink = min((c for n in range(10) for c in shape_colours(defs, classes[f'digit_{n}'])), key=lambda c: 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2])
    plate_box = [ox + sx * pb[0] / TWIPS, oy + sy * pb[1] / TWIPS, sx * (pb[2] - pb[0]) / TWIPS, sy * (pb[3] - pb[1]) / TWIPS]
    r = lambda v: round(v, 2)
    return {
        'stage': stage,
        # The words' room (showNumber's row): [x, y, w, h], stage px.
        'box': [r(v) for v in box],
        # The whole plate as placed (its art and the clip round it), stage px.
        'plate': [r(v) for v in plate_box],
        'ink': '#%02x%02x%02x' % ink,
        'params': p,
    }


def on_art(geo, sign):
    """The words' room as shares of the shipped art ([x, y, w, h], 0..1 of its width and height): the SWF's
    stage px at 2x, moved by door-signs' offset onto the shipped 2x art (size2)."""
    if not sign or not sign.get('size2'):
        raise SystemExit('no door-signs row (size2, offset): run door-signs.py first')
    (w2, h2), (dx, dy) = sign['size2'], sign.get('offset') or [0, 0]
    x, y, w, h = geo['box']
    r = lambda v: round(v, 4)
    return {'art': [w2, h2], 'offset': [dx, dy], 'frac': [r((2 * x + dx) / w2), r((2 * y + dy) / h2), r(2 * w / w2), r(2 * h / h2)]}


def home_plaque(geo):
    """The home street's plaque from HOME_PLATE_FROM's plate: the file, its size as placed on that house (stage
    px), and its word row as shares of the plate."""
    (px, py, pw, ph), (bx, by, bw, bh) = geo['plate'], geo['box']
    r = lambda v: round(v, 4)
    return {'url': HOME_PLATE_FILE, 'from': HOME_PLATE_FROM, 'w': round(pw, 2), 'h': round(ph, 2),
            'frac': [r((bx - px) / pw), r((by - py) / ph), r(bw / pw), r(bh / ph)], 'ink': geo['ink']}


def js_text(plan):
    geo = {d: {k: r[k] for k in ('frac', 'ink')} for d, r in sorted(plan['decos'].items())}
    home = plan.get('home')
    lines = [
        '/**',
        ' * Generated by tools/deco-pipeline/house-plaques.py: each Quarter house deco\'s plaque (its `plate`,',
        ' * pol_ext_meadow and pol_ext_alakol, CC0): `frac` [x, y, w, h] the room its showNumber gave a number',
        ' * on it, as shares of the deco\'s art as drawn (0..1 of its width and height, from the top left),',
        ' * and `ink` the digits\' darkest fill. Do not edit.',
        ' */',
        f'export const HOUSE_PLAQUES = Object.freeze({json.dumps(geo, separators=(",", ":"))});',
    ]
    if home:
        keep = {k: home[k] for k in ('url', 'from', 'w', 'h', 'frac', 'ink')}
        lines += [
            '',
            '/** The home street house\'s plaque (ours: the placement; the art is `from`\'s own plate, CC0): its file, its',
            ' * size in world px, its word row as shares of the plate, the digits\' ink. */',
            f'export const HOME_PLAQUE = Object.freeze({json.dumps(keep, separators=(",", ":"))});',
        ]
    return '\n'.join(lines + [''])


def ship_home_plate(png, geo):
    """The plate's render as the shipped WebP, and its row in the plan."""
    dest = os.path.join(build.PUBLIC, HOME_PLATE_FILE)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    subprocess.run(['magick', png, '-strip', '-quality', '92', '-define', 'webp:alpha-quality=100', dest], check=True)
    return {**home_plaque(geo), 'zoom': HOME_PLATE_ZOOM, 'sha': build.sha(dest)[:16]}


def export_home_plate(work, swf, xml, geo):
    """HOME_PLATE_FROM's plate sprite (its root's `plate` placement), FFDec's HOME_PLATE_ZOOM render."""
    _tree, _root, tags, _defs, _classes = door_plates.read_swf_xml(xml)
    cid = next(p.get('characterId') for p in tags if p.get('type', '').startswith('PlaceObject') and p.get('name') == 'plate')
    out = os.path.join(work, 'house-plaques', 'home-plate')
    shutil.rmtree(out, ignore_errors=True)
    build.ffdec('-zoom', str(HOME_PLATE_ZOOM), '-selectid', cid, '-format', 'sprite:png', '-export', 'sprite', out, swf, heap='1g')
    pngs = sorted(os.path.join(d, f) for d, _, fs in os.walk(out) for f in fs if f.endswith('.png'))
    if not pngs:
        raise SystemExit('FFDec gave no plate render')
    home = ship_home_plate(pngs[0], geo)
    shutil.rmtree(out, ignore_errors=True)
    return home


def read_plan():
    if os.path.exists(PLAN):
        return json.load(open(PLAN))
    return {'version': VERSION, 'decos': {}}


def write_plan(plan):
    with open(PLAN, 'w') as f:
        json.dump(plan, f, indent=1, sort_keys=True)
        f.write('\n')
    with open(JS, 'w') as f:
        f.write(js_text(plan))


def cmd_build(args):
    work = os.path.abspath(args.work)
    os.makedirs(work, exist_ok=True)
    deco_plan = build.read_plan()['decos']
    signs = json.load(open(SIGNS))['decos']
    plan = {'version': VERSION, 'decos': {}}
    for deco, swf in house_decos(work).items():
        d = os.path.join(work, 'house-plaques', deco)
        shutil.rmtree(d, ignore_errors=True)
        os.makedirs(d)
        xml = os.path.join(d, 'full.xml')
        build.ffdec('-swf2xml', swf, xml, heap='1g')
        build.ffdec('-export', 'script', os.path.join(d, 'as'), swf, heap='1g')
        main = os.path.join(d, 'as', 'scripts', f'{deco}_fla', 'MainTimeline.as')
        if not os.path.exists(xml) or not os.path.exists(main):
            raise SystemExit(f'{deco}: FFDec gave no XML or no MainTimeline.as')
        geo = geometry(xml, open(main).read(), deco_plan[deco]['stage'])
        if not geo:
            print(f'{deco}: a plate but no digits; skipped')
            continue
        geo.update(on_art(geo, signs.get(deco)))
        plan['decos'][deco] = {**geo, 'swf': deco_plan[deco]['swf'], 'swf_sha': build.sha(swf)[:16]}
        print(f'{deco}: box {geo["box"]} ink {geo["ink"]}')
        if deco == HOME_PLATE_FROM:
            plan['home'] = export_home_plate(work, swf, xml, geo)
        shutil.rmtree(d, ignore_errors=True)
    write_plan(plan)
    print(f'{len(plan["decos"])} house decos with a plaque')
    return 0


def cmd_check(_args):
    plan = read_plan()
    bad = []
    houses = [n for n in build.read_plan()['decos'] if HOUSE.match(n)]
    for n in houses:
        if n not in plan['decos']:
            bad.append(f'{n}: no plaque in {PLAN}')
    home = plan.get('home')
    dest = os.path.join(build.PUBLIC, HOME_PLATE_FILE)
    if not home:
        bad.append(f'no home plaque in {PLAN}')
    elif not os.path.exists(dest) or build.sha(dest)[:16] != home.get('sha'):
        bad.append(f'{dest}: missing or not the plan\'s (run --work)')
    if not os.path.exists(JS) or open(JS).read() != js_text(plan):
        bad.append(f'{JS}: stale (run --work)')
    for b in bad:
        print(b)
    print('house-plaques check:', 'ok' if not bad else f'{len(bad)} problem(s)')
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--work')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    if a.check:
        return cmd_check(a)
    if not a.work:
        ap.error('--work <scratch dir> or --check')
    return cmd_build(a)


if __name__ == '__main__':
    sys.exit(main())

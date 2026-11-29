#!/usr/bin/env python3.11
"""House numbers on door plates, drawn with the door's own digits (apartments, Austin 2026-11-29).

Some of Tiny Speck's door decos (door_asset_apartment_pol, CC0) carry a `plate` MovieClip on their
root timeline and ten digit symbols in their library, `digit_0`..`digit_9`. The client gave a numbered
door its number: DoorView.as 233-235 calls the deco's showNumber(house_number), and the deco's own
code (door_asset_apartment_pol_fla.MainTimeline.showNumber) adds one digit symbol per character to
the plate, each `digit_y` (0) down, 2 px after the one before, the row centred on the plate
(x = round((plate.width - row.width) / 2)). A static render shows the plate empty.

This tool renders each such deco's ten digits on their own (FFDec -swf2xml, the root timeline
replaced by one placement of digit_N with its bounds at 0, 0, the stage its bounds; -xml2swf; frame 1
at zoom 3), writes public/assets/decos/door-plates/<deco>__digit<N>@3x.webp, and records the plate's
rectangle, the gap and each digit's bounds (stage px) in door-plates.json and js/door-plate-art.js,
whose doorPlateDigits(deco, number) lays a number out as showNumber did. The game places the digits
over the door as their own decos (tools/build-tower-floors.mjs, js/quarter.js apartmentDoorDecos).

Usage (python3.11 has numpy + Pillow; FFDec needs Java 21; cwebp 1.6):
  python3.11 -I tools/deco-pipeline/door-plates.py --work <scratch dir> [--force]
  python3.11 -I tools/deco-pipeline/door-plates.py --check     (no rendering; exit 1 on any problem)
"""
import argparse, json, os, shutil, sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True  # no __pycache__ in tools/
sys.path.insert(0, HERE)
import build  # noqa: E402  (paths, FFDec, encode)
audit = build.audit
swfinfo = build.swfinfo

OUT = os.path.join(build.PUBLIC, 'assets', 'decos', 'door-plates')
PLAN = os.path.join(HERE, 'door-plates.json')
JS = os.path.join(build.PUBLIC, 'js', 'door-plate-art.js')
VERSION = 1
ZOOM = 3
GAP = 2       # showNumber: _loc7_ = 2
DIGIT_Y = 0   # frame1: this.digit_y = 0
TWIPS = 20
# The decos the game numbers. The meadow houses and the lift (signpost_asset_elevator) have a plate and
# digits too; they are left out until something numbers them.
NUMBERED = ('door_asset_apartment_pol',)


def file_name(deco, n):
    return f'{deco}__digit{n}@{ZOOM}x.webp'


def plate_decos(work):
    """{deco: SWF path} for manifest decos rendered from a SWF whose root places a `plate`."""
    plan = build.read_plan()['decos']
    out = {}
    for n in json.load(open(build.MANIFEST)):
        row = plan.get(n) or {}
        if n not in NUMBERED:
            continue
        if row.get('mode') != 'swf' or not row.get('swf'):
            continue
        swf = audit.swf_path(row['swf'], work)
        if swf and os.path.exists(swf) and 'plate' in swfinfo.root_names(swf):
            out[n] = swf
    return out


def rect(el):
    return [int(el.get(k)) for k in ('Xmin', 'Ymin', 'Xmax', 'Ymax')]


def translate(place):
    m = place.find('matrix')
    return (int(m.get('translateX') or 0), int(m.get('translateY') or 0)) if m is not None else (0, 0)


def bounds_of(defs, cid, dx=0, dy=0):
    """The twips bounds of character `cid` (a shape, or a sprite of placed shapes/sprites), offset."""
    el = defs.get(cid)
    if el is None:
        return None
    if el.get('type', '').startswith('DefineShape'):
        b = rect(el.find('shapeBounds'))
        return [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy]
    if el.get('type') == 'DefineSpriteTag':
        out = None
        for p in el.find('subTags'):
            if not p.get('type', '').startswith('PlaceObject') or not p.get('characterId'):
                continue
            tx, ty = translate(p)
            b = bounds_of(defs, p.get('characterId'), dx + tx, dy + ty)
            if b:
                out = b if out is None else [min(out[0], b[0]), min(out[1], b[1]), max(out[2], b[2]), max(out[3], b[3])]
        return out
    return None


def read_swf_xml(path):
    tree = ET.parse(path)
    root = tree.getroot()
    tags = root.find('tags')
    defs = {}
    for el in tags:
        cid = el.get('shapeId') or el.get('spriteId')
        if cid:
            defs[cid] = el
    classes = {}
    for el in tags:
        if el.get('type') == 'SymbolClassTag':
            ids = [i.text for i in el.find('tags')]
            names = [i.text for i in el.find('names')]
            classes.update(dict(zip(names, ids)))
    return tree, root, tags, defs, classes


def geometry(defs, tags, classes, stage):
    """The plate's rectangle and each digit's bounds, stage px; None when the deco lacks them."""
    plate = next((p for p in tags if p.get('type', '').startswith('PlaceObject') and p.get('name') == 'plate'), None)
    if plate is None or any(f'digit_{n}' not in classes for n in range(10)):
        return None
    tx, ty = translate(plate)
    pb = bounds_of(defs, plate.get('characterId'), tx, ty)
    digits = {}
    for n in range(10):
        b = bounds_of(defs, classes[f'digit_{n}'])
        digits[str(n)] = [round(v / TWIPS, 2) for v in (b[0], b[1], b[2] - b[0], b[3] - b[1])]
    return {
        'stage': stage,
        # The plate's own origin (where showNumber's row starts) and its width (what the row is centred in).
        'plate': [round(tx / TWIPS, 2), round(ty / TWIPS, 2), round((pb[2] - pb[0]) / TWIPS, 2), round((pb[3] - pb[1]) / TWIPS, 2)],
        'plateBounds': [round(v / TWIPS, 2) for v in (pb[0] - tx, pb[1] - ty)],
        'gap': GAP,
        'digitY': DIGIT_Y,
        # Per digit: [x, y, w, h] of its bounds from its own origin.
        'digits': digits,
    }


def digit_xml(tree, root, tags, classes, defs, n, dst):
    """The SWF XML with the root timeline one placement of digit_n, its bounds at 0, 0 and the stage its size."""
    cid = classes[f'digit_{n}']
    b = bounds_of(defs, cid)
    for el in list(tags):
        if el.get('type', '').startswith(('PlaceObject', 'RemoveObject')):
            tags.remove(el)
    show = next(i for i, el in enumerate(tags) if el.get('type') == 'ShowFrameTag')
    place = ET.Element('item', {'type': 'PlaceObject2Tag', 'characterId': cid, 'depth': '1', 'forceWriteAsLong': 'false',
                                'placeFlagHasCharacter': 'true', 'placeFlagHasClipActions': 'false', 'placeFlagHasClipDepth': 'false',
                                'placeFlagHasColorTransform': 'false', 'placeFlagHasMatrix': 'true', 'placeFlagHasName': 'false',
                                'placeFlagHasRatio': 'false', 'placeFlagMove': 'false'})
    ET.SubElement(place, 'matrix', {'type': 'MATRIX', 'hasRotate': 'false', 'hasScale': 'false', 'nRotateBits': '0', 'nScaleBits': '0',
                                    'nTranslateBits': '16', 'translateX': str(-b[0]), 'translateY': str(-b[1])})
    tags.insert(show, place)
    dr = root.find('displayRect')
    dr.set('Xmin', '0')
    dr.set('Ymin', '0')
    dr.set('Xmax', str(b[2] - b[0]))
    dr.set('Ymax', str(b[3] - b[1]))
    dr.set('nbits', '16')
    tree.write(dst, encoding='utf-8', xml_declaration=True)


def js_text(plan):
    geo = {d: {k: r[k] for k in ('stage', 'plate', 'plateBounds', 'gap', 'digitY', 'digits')} for d, r in sorted(plan['decos'].items())}
    return '\n'.join([
        '/**',
        " * Generated by tools/deco-pipeline/door-plates.py: door decos with a number plate and their own",
        " * digits (door_asset_apartment_pol: `plate`, digit_0..digit_9), in stage px. Do not edit.",
        ' */',
        f'export const DOOR_PLATES = Object.freeze({json.dumps(geo, separators=(",", ":"))});',
        '',
        '/**',
        " * A number on `deco`'s plate as the deco's showNumber laid it out (DoorView.as 233-235): one digit",
        ' * symbol a character, `gap` px apart, `digitY` down, the row centred on the plate; at most four.',
        ' * [{ digit, file, x, y, w, h }] in the deco\'s stage px (its top-left 0, 0), or [] (no plate, no number).',
        ' */',
        'export function doorPlateDigits(deco, number) {',
        '  const g = DOOR_PLATES[deco];',
        "  const s = String(number ?? '').replace(/[^0-9]/g, '').slice(0, 4);",
        '  if (!g || !s) return [];',
        '  const [px, py, pw] = g.plate;',
        '  const [bx] = g.plateBounds;',
        '  const row = [];',
        '  let x = 0;',
        '  for (const ch of s) {',
        '    const [dx, dy, w, h] = g.digits[ch];',
        '    row.push({ digit: ch, x: x + dx, y: g.digitY + dy, w, h, file: `assets/decos/door-plates/${deco}__digit${ch}@' + str(ZOOM) + 'x.webp` });',
        '    x += w + g.gap;',
        '  }',
        '  const left = Math.min(...row.map((d) => d.x));',
        '  const right = Math.max(...row.map((d) => d.x + d.w));',
        '  // plate.width with the row in it (the plate\'s own art, and the row at x 0).',
        '  const width = Math.max(bx + pw, right) - Math.min(bx, left);',
        '  const cx = Math.round((width - (right - left)) / 2);',
        '  return row.map((d) => ({ ...d, x: Math.round((px + cx + d.x) * 100) / 100, y: Math.round((py + d.y) * 100) / 100 }));',
        '}',
        '',
    ])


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
    os.makedirs(OUT, exist_ok=True)
    deco_plan = build.read_plan()['decos']
    plan = read_plan()
    plan['version'] = VERSION
    done = {}
    for deco, swf in plate_decos(work).items():
        swf_sha = build.sha(swf)[:16]
        prev = plan['decos'].get(deco) or {}
        files = [file_name(deco, n) for n in range(10)]
        if (not args.force and prev.get('swf_sha') == swf_sha
                and all(os.path.exists(os.path.join(OUT, f)) for f in files)):
            done[deco] = prev
            continue
        d = os.path.join(work, 'door-plates', deco)
        shutil.rmtree(d, ignore_errors=True)
        os.makedirs(d)
        full = os.path.join(d, 'full.xml')
        build.ffdec('-swf2xml', swf, full)
        tree, root, tags, defs, classes = read_swf_xml(full)
        geo = geometry(defs, tags, classes, deco_plan[deco]['stage'])
        if not geo:
            print(f'{deco}: a plate but no digit_0..digit_9; skipped')
            continue
        items = []
        for n in range(10):
            x = os.path.join(d, f'd{n}.xml')
            digit_xml(*read_swf_xml(full)[:3], classes, defs, n, x)
            s = os.path.join(d, f'{deco}__digit{n}.swf')
            build.ffdec('-xml2swf', x, s)
            if os.path.exists(s):
                items.append((f'{deco}__digit{n}', s))
        renders, _src, _out = audit.export_frames(d, 'r', items, ZOOM)
        shas = {}
        for n in range(10):
            key = f'{deco}__digit{n}'
            if key not in renders:
                raise SystemExit(f'{deco}: FFDec rendered no digit {n}')
            img = build.load(renders[key])
            w, h = geo['digits'][str(n)][2:]
            img = img.resize((max(1, round(w * ZOOM)), max(1, round(h * ZOOM))), build.Image.LANCZOS) if img.size != (round(w * ZOOM), round(h * ZOOM)) else img
            dst = os.path.join(OUT, file_name(deco, n))
            # Small hard-edged glyphs: lossless.
            img.save(os.path.join(d, 'g.png'))
            build.cwebp(os.path.join(d, 'g.png'), dst, lossless=True)
            shas[str(n)] = build.sha(dst)[:16]
        done[deco] = {**geo, 'swf': deco_plan[deco]['swf'], 'swf_sha': swf_sha, 'files': shas}
        print(f'{deco}: plate {geo["plate"]}, ten digits')
        shutil.rmtree(d, ignore_errors=True)
    keep = {file_name(d, n) for d in done for n in range(10)}
    for f in os.listdir(OUT):
        if f not in keep:
            os.remove(os.path.join(OUT, f))
    plan['decos'] = done
    write_plan(plan)
    print(f'{len(done)} door decos with a number plate')
    return 0


def cmd_check(_args):
    plan = read_plan()
    bad = []
    for deco, r in plan['decos'].items():
        for n in range(10):
            p = os.path.join(OUT, file_name(deco, n))
            if not os.path.exists(p):
                bad.append(f'{p}: missing')
            elif build.sha(p)[:16] != r['files'][str(n)]:
                bad.append(f'{p}: changed since the build')
    if not os.path.exists(JS) or open(JS).read() != js_text(plan):
        bad.append(f'{JS}: stale (run --work)')
    for b in bad:
        print(b)
    print('door-plates check:', 'ok' if not bad else f'{len(bad)} problem(s)')
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--work')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()
    if a.check:
        return cmd_check(a)
    if not a.work:
        ap.error('--work <scratch dir> or --check')
    return cmd_build(a)


if __name__ == '__main__':
    sys.exit(main())

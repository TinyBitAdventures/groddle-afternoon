"""Measure the 2011 trophy cases' and cabinets' feet from their SWFs (glitch-items, CC0).

    python3 -I tools/old-house-storage/feet.py OUT.json CLASS [CLASS ...]

Run by tools/old-house-storage/build.mjs when it writes (never by --check). Each class's SWF,
glitch-items/furniture/<class>/<class>.swf, is measured the way tools/furniture-upgrades/render.py
--base measures the 2012 pieces: the stage padded by its own size on every side
(swfinfo.rewrite), frame 1 exported by FFDec at zoom 1 with no background, trimmed. `foot` is the
SWF stage's bottom centre (the point the original stood a piece by, LocationItemstackView.as
_positionViewDO 853-854) less the art's bottom: negative when the art reaches under that point (a
cabinet's legs and front edge, drawn in front of the plat it stands on). `w` and `h` are the
trimmed render's size (build.mjs checks them against the OGA frame it draws), `sha` the SWF's.
Writes {class: {swf, sha, w, h, foot, cx}} to OUT.json.
"""
import json, os, shutil, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SPIKE = os.path.normpath(os.path.join(HERE, '../..'))
sys.path.insert(0, os.path.join(SPIKE, 'tools/furniture-upgrades'))
sys.path.insert(0, os.path.join(SPIKE, 'tools/icon-hires'))
sys.path.insert(0, os.path.join(SPIKE, 'tools'))
import render  # noqa: E402  (foot_of, cx_of, trim_box, sha, FFDEC)
from java_path import JAVA  # noqa: E402  (the tools' one Java: GRODDLE_JAVA, else tools/java.json)
import swfinfo  # noqa: E402

FURNITURE = os.environ.get('GLITCH_ITEMS_FURNITURE') or os.path.expanduser('~/Documents/glitch-audit/glitch-items/furniture')


def swf_of(cls):
    return os.path.join(FURNITURE, cls, cls + '.swf')


def main(out, classes):
    work = tempfile.mkdtemp(prefix='old-storage-feet-', dir=os.environ.get('TMPDIR') or None)
    src_dir, out_dir = os.path.join(work, 'src'), os.path.join(work, 'out')
    os.makedirs(src_dir)
    infos = {}
    for cls in classes:
        src = swf_of(cls)
        if not os.path.exists(src):
            sys.exit(f'no SWF for {cls}: {src}')
        infos[cls] = (src, swfinfo.read(src))
        swfinfo.rewrite(src, os.path.join(src_dir, cls + '.swf'), pad=1.0)
    ran = subprocess.run([JAVA, '-Djava.awt.headless=true', '-jar', render.FFDEC, '-zoom', '1', '-ignorebackground',
                          '-select', '1', '-format', 'frame:png', '-export', 'frame', out_dir, src_dir],
                         capture_output=True, text=True)
    rows = {}
    for cls, (src, info) in infos.items():
        png = os.path.join(out_dir, cls + '.swf', '1.png')
        if not os.path.exists(png):
            sys.exit(f'FFDec drew nothing for {cls} (Java {JAVA}; set GRODDLE_JAVA): {ran.stderr.strip()[-400:]}')
        w, h, x, y = render.trim_box(png)
        rows[cls] = {'swf': src.replace(os.path.expanduser('~'), '~'), 'sha': render.sha(src), 'w': w, 'h': h,
                     'foot': render.foot_of(info, y, h, 1), 'cx': render.cx_of(info, x, w, 1)}
    shutil.rmtree(work, ignore_errors=True)
    json.dump(rows, open(out, 'w'), indent=1)


if __name__ == '__main__':
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2:])

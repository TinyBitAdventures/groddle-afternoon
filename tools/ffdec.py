"""One way to run FFDec (JPEXS) for every art tool (Python side of tools/ffdec.mjs; both read tools/ffdec.json).

FFDec's MSAA export renderer is on (grid 4) by default: the plain Java2D export anti-aliases each
shape on its own, so a seam of partial alpha shows wherever two shapes meet (issue #3; measured by
tools/art-aa/audit.py). GRODDLE_FFDEC_MSAA=0 (or off) brings the old renderer back for one run, 8
sets grid 8; GRODDLE_FFDEC_SUPERSAMPLE=k renders at k x the zoom and shrinks every PNG the run wrote
(reference renders for trials only); GRODDLE_FFDEC names the jar; GRODDLE_JAVA the Java.

A tool in a subfolder imports it with:

    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    import ffdec  # noqa: E402
    ffdec.run(['-zoom', 3, '-format', 'frame:png', '-export', 'frame', out, swf], capture_output=True)

ffdec.TAG names the setting ('msaa4', 'aa') for cache keys and fingerprints.
`python3 tools/ffdec.py` prints the setting.
"""
import json
import os
import subprocess

from java_path import JAVA  # noqa: F401  (re-exported for the tools)

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = json.load(open(os.path.join(HERE, 'ffdec.json')))


def find_ffdec(env=None, exists=os.path.exists):
    env = os.environ if env is None else env
    chosen = str(env.get('GRODDLE_FFDEC') or '').strip()
    if chosen:
        return chosen
    beside = os.path.normpath(os.path.join(HERE, '..', '..', 'tools', 'ffdec', 'ffdec.jar'))
    if exists(beside):
        return beside
    home = env.get('HOME') or os.path.expanduser('~')
    return os.path.join(home, 'Documents/glitch-audit/tools/ffdec/ffdec.jar')


def render_setting(env=None, config=CONFIG):
    """{'msaa': grid or 0, 'supersample': k} from the environment."""
    env = os.environ if env is None else env
    raw = str(env.get('GRODDLE_FFDEC_MSAA') or '').strip().lower()
    msaa = config['msaaGrid']
    if raw in ('0', 'off', 'false', 'no'):
        msaa = 0
    elif raw.isdigit():
        msaa = int(raw)
    elif raw:
        raise ValueError(f'GRODDLE_FFDEC_MSAA={raw}: a grid size (4, 8) or 0/off')
    ss_raw = str(env.get('GRODDLE_FFDEC_SUPERSAMPLE') or '').strip() or '1'
    if not ss_raw.isdigit() or int(ss_raw) < 1:
        raise ValueError(f'GRODDLE_FFDEC_SUPERSAMPLE={ss_raw}: a whole number, 1 or more')
    return {'msaa': msaa, 'supersample': int(ss_raw)}


def config_args(setting=None):
    setting = SETTING if setting is None else setting
    return ['-config', f"useMsaaForExport=true,msaaGridForExport={setting['msaa']}"] if setting['msaa'] > 0 else []


def setting_tag(setting=None):
    setting = SETTING if setting is None else setting
    tag = f"msaa{setting['msaa']}" if setting['msaa'] > 0 else 'aa'
    return tag + (f"-ss{setting['supersample']}" if setting['supersample'] > 1 else '')


def ffdec_args(args, setting=None):
    """FFDec's own arguments with the setting applied (-config first, -zoom scaled by supersample)."""
    setting = SETTING if setting is None else setting
    out = [str(a) for a in args]
    if setting['supersample'] > 1:
        if '-zoom' not in out:
            raise ValueError('GRODDLE_FFDEC_SUPERSAMPLE needs a run with -zoom')
        z = out.index('-zoom')
        out[z + 1] = repr(float(out[z + 1]) * setting['supersample']).rstrip('0').rstrip('.')
    return config_args(setting) + out


def argv(args, heap=None, setting=None, jar=None):
    """The full command: java, JVM flags, -jar, then ffdec_args. `heap` is -Xmx (e.g. '2g')."""
    return [JAVA, '-Djava.awt.headless=true', *([f'-Xmx{heap}'] if heap else []), '-jar', jar or FFDEC,
            *ffdec_args(args, setting)]


SETTING = render_setting()
FFDEC = find_ffdec()
TAG = setting_tag(SETTING)


def shrink_supersampled(dirs, since, k):
    """Shrink the PNGs a supersampled run wrote back to the asked zoom (Lanczos, size rounded)."""
    for d in dirs:
        paths = [d] if os.path.isfile(d) else [os.path.join(r, n) for r, _, ns in os.walk(d) for n in ns]
        for p in paths:
            if not p.endswith('.png') or os.path.getmtime(p) < since - 1:
                continue
            w, h = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', p], capture_output=True,
                                           text=True, check=True).stdout.split())
            size = f'{max(1, round(w / k))}x{max(1, round(h / k))}!'
            subprocess.run(['magick', p, '-filter', 'Lanczos', '-resize', size, p], check=True)


def run(args, heap=None, **kw):
    """subprocess.run on FFDec with the setting; kw go to subprocess.run (capture_output, text, check, timeout, cwd)."""
    import time
    since = time.time()
    r = subprocess.run(argv(args, heap), **kw)
    if SETTING['supersample'] > 1:
        a = [str(x) for x in args]
        if '-export' in a:
            out = a[a.index('-export') + 2]
            shrink_supersampled([out if os.path.isabs(out) else os.path.join(kw.get('cwd') or os.getcwd(), out)],
                                since, SETTING['supersample'])
    return r


if __name__ == '__main__':
    print(json.dumps({'java': JAVA, 'ffdec': FFDEC, **SETTING, 'tag': TAG, 'config': config_args()}))

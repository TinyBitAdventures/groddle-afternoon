#!/usr/bin/env python3
"""
Find where a 900 x 600 Glitch picture (the client at 1:1) sits on one of our streets, to read a
spot off it (tools/phantom-spots/glitch-spots.json, report #801).

The street's 1:1 layers (the middleground and layers the street's own size) are composited at
scale S from public/assets, and the picture is matched against them by normalized cross-correlation
of edges. Prints the best camera positions (the picture's top-left corner in street coordinates)
and their scores. Check a weak match against a signpost in the picture or the minimap's mark.

  python3 -I tools/phantom-spots/match.py <street G tsid> <picture.png> [out.png]
      BOX=x0,x1,y0,y1   only cameras in that range (street coordinates)
      out.png           the picture over the best match's composite, for a look
Needs Pillow and numpy.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

S = 0.5
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', '..', 'public', 'assets')


def composite(street):
    b = street['bounds']
    W, H = b['r'] - b['l'], b['b'] - b['t']
    canvas = Image.new('RGBA', (int(W * S), int(H * S)), (0, 0, 0, 255))
    for layer in sorted(street['layers'], key=lambda l: l.get('z', 0)):
        mg = layer['name'] == 'middleground'
        if not mg and (abs(layer.get('w', 0) - W) > 2 or abs(layer.get('h', 0) - H) > 2):
            continue
        for d in sorted(layer.get('decos', []), key=lambda x: x.get('z', 0)):
            path = next((p for p in (os.path.join(ASSETS, 'decos', 'groddle', d['sprite'] + e) for e in ('.webp', '.png'))
                         if os.path.exists(p)), None)
            if not path:
                continue
            w, h = max(1, int(d['w'] * S)), max(1, int(d['h'] * S))
            im = Image.open(path).convert('RGBA').resize((w, h))
            if d.get('flip'):
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
            x = d['x'] - (b['l'] if mg else 0)
            y = d['y'] - (b['t'] if mg else 0)
            px, py = int(x * S - w / 2), int(y * S - h)
            if d.get('r'):
                big = Image.new('RGBA', (w * 3, h * 3), (0, 0, 0, 0))
                big.paste(im, (w, h), im)
                im = big.rotate(-d['r'], center=(w * 1.5, h * 2), resample=Image.BICUBIC)
                px, py = px - w, py - h
            if -px >= im.width or -py >= im.height or px >= canvas.width or py >= canvas.height:
                continue
            canvas.alpha_composite(im, (max(0, px), max(0, py)), (max(0, -px), max(0, -py)))
    return canvas


def edges(im):
    g = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(1)), dtype=np.float32)
    gx = np.zeros_like(g)
    gy = np.zeros_like(g)
    gx[:, 1:-1] = g[:, 2:] - g[:, :-2]
    gy[1:-1, :] = g[2:, :] - g[:-2, :]
    return np.hypot(gx, gy)


def main():
    tsid, shot = sys.argv[1], sys.argv[2]
    out = sys.argv[3] if len(sys.argv) > 3 else None
    street = json.load(open(os.path.join(ASSETS, 'streets', tsid + '.json')))
    b = street['bounds']
    canvas = composite(street)
    A = edges(canvas)
    pic = Image.open(shot).convert('RGB')
    T = edges(pic.resize((int(900 * S), int(600 * S))))
    th, tw = T.shape
    ah, aw = A.shape
    F = np.zeros((ah + th, aw + tw), np.float32)
    F[:ah, :aw] = A
    Tz = T - T.mean()
    Tz /= np.linalg.norm(Tz) + 1e-6
    K = np.zeros_like(F)
    K[:th, :tw] = Tz
    ones = np.zeros_like(F)
    ones[:th, :tw] = 1
    fF = np.fft.fft2(F)
    corr = np.real(np.fft.ifft2(fF * np.conj(np.fft.fft2(K))))
    s1 = np.real(np.fft.ifft2(fF * np.conj(np.fft.fft2(ones))))
    s2 = np.real(np.fft.ifft2(np.fft.fft2(F * F) * np.conj(np.fft.fft2(ones))))
    ncc = corr / np.sqrt(np.maximum(s2 - s1 * s1 / (th * tw), 1e-3))
    ncc[ah - th + 1:, :] = -1
    ncc[:, aw - tw + 1:] = -1
    if os.environ.get('BOX'):
        x0, x1, y0, y1 = [float(v) for v in os.environ['BOX'].split(',')]
        keep = np.full_like(ncc, -1.0)
        X0, X1 = max(0, int((x0 - b['l']) * S)), int((x1 - b['l']) * S)
        Y0, Y1 = max(0, int((y0 - b['t']) * S)), int((y1 - b['t']) * S)
        keep[Y0:Y1 + 1, X0:X1 + 1] = ncc[Y0:Y1 + 1, X0:X1 + 1]
        ncc = keep
    peaks = []
    left = ncc.copy()
    for _ in range(5):
        jy, jx = np.unravel_index(np.argmax(left), left.shape)
        peaks.append({'cam': [round(jx / S + b['l']), round(jy / S + b['t'])], 'score': round(float(left[jy, jx]), 3)})
        left[max(0, jy - 40):jy + 40, max(0, jx - 60):jx + 60] = -1
    print(json.dumps({'tsid': tsid, 'peaks': peaks}))
    if out:
        cx, cy = int((peaks[0]['cam'][0] - b['l']) * S), int((peaks[0]['cam'][1] - b['t']) * S)
        crop = canvas.crop((cx, cy, cx + tw, cy + th)).convert('RGB').resize((900, 600))
        both = Image.new('RGB', (900, 1200))
        both.paste(pic, (0, 0))
        both.paste(crop, (0, 600))
        both.save(out)


if __name__ == '__main__':
    main()

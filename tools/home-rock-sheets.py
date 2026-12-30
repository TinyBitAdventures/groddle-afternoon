#!/usr/bin/env python3
"""I1125: the home Magic Rock's sheets, from Tiny Speck's own (CC0, OGA extracted_newxp magic_rock_book_orangeBook).

Each 75 x 348 cell is cut to the band the rock and its open book fill (y 262 to 348), so the hover box hugs it and the
sheet stays small. Trailing blank cells are left out (js/home-rock-moods.js HOME_ROCK_SHEETS has the counts).
The sharp 3x copies: node tools/vector-sprites/build.mjs --manifest tools/vector-sprites/characters.json --only magic-rock-home

  python3 tools/home-rock-sheets.py
"""
import glob
import subprocess
import tempfile
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT.parent / 'opengameart/extracted_newxp/glitch-assets/magic_rock_book_orangeBook'
OUT = ROOT / 'public/assets/sprites/newxp'
W, H, TOP = 75, 348, 262
SHEETS = {  # file: (Glitch's state, columns)
    'rock_home_break': ('readBreak', 8), 'rock_home_booktalk': ('readTalk', 13), 'rock_home_resume': ('readResume', 9),
    'rock_home_end': ('readEnd', 13), 'rock_home_react': ('react', 9), 'rock_home_talk': ('talk', 13), 'rock_home_start': ('readStart', 8),
}
for name, (state, cols) in SHEETS.items():
    im = Image.open(glob.glob(str(SRC / f'*_x1_{state}_png_*.png'))[0]).convert('RGBA')
    sc = im.width // W
    cells = [im.crop((i % sc * W, i // sc * H + TOP, i % sc * W + W, i // sc * H + H)) for i in range(sc * (im.height // H))]
    while not cells[-1].getbbox():
        cells.pop()
    out = Image.new('RGBA', (cols * W, -(-len(cells) // cols) * (H - TOP)))
    for i, c in enumerate(cells):
        out.paste(c, (i % cols * W, i // cols * (H - TOP)))
    with tempfile.NamedTemporaryFile(suffix='.png') as t:
        out.save(t.name)
        subprocess.run(['cwebp', '-quiet', '-q', '88', '-alpha_q', '100', '-exact', t.name, '-o', str(OUT / f'{name}.webp')], check=True)
    print(name, state, len(cells), out.size, (OUT / f'{name}.webp').stat().st_size)

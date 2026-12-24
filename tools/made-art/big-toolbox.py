#!/usr/bin/env python3
"""The Big Toolbox's icon and street picture (ours, I699), from Tiny Speck's Red Toolbox (CC0).

Glitch had red, green and chrome toolboxes, all three in the game, so the big one is the same box in blue: every
red pixel keeps its light and shade and takes a blue hue; the steel handle and latch stay as they are. On the
ground it is drawn a fifth larger than the others.
  public/assets/sprites/icons/bag_toolbox_big{,@3x}.webp     (49 x 37, 147 x 111, the toolboxes' own frame)
  public/assets/sprites/world/bag_toolbox_big/1@3x.webp      (78 x 38 at 1x)
Usage (from the game repo root): python3 tools/made-art/big-toolbox.py
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image

SPIKE = Path(__file__).resolve().parents[2]
PUB = SPIKE / 'public/assets'
sys.path.insert(0, str(SPIKE / 'tools'))
import webp_lossless  # noqa: E402

HUE = 0.585  # a workshop blue, apart from the green and chrome boxes and from the blue bags


def blue(img: Image.Image) -> Image.Image:
    rgba = np.asarray(img.convert('RGBA')).copy()
    hsv = np.asarray(Image.fromarray(rgba[..., :3], 'RGB').convert('HSV')).astype(np.float64)
    h, s = hsv[..., 0] / 255.0, hsv[..., 1] / 255.0
    # Red paint: a red hue with real colour in it. The steel is nearly grey; the edge between them blends.
    red = np.minimum(1.0, np.maximum(0.0, (s - 0.22) / 0.2)) * ((h < 0.14) | (h > 0.9))
    out = hsv.copy()
    out[..., 0] = HUE * 255.0
    out[..., 1] = np.clip(hsv[..., 1] * 0.92, 0, 255)
    out[..., 2] = np.clip(hsv[..., 2] * 0.96, 0, 255)
    tinted = np.asarray(Image.fromarray(out.round().astype(np.uint8), 'HSV').convert('RGB')).astype(np.float64)
    rgb = rgba[..., :3] * (1 - red[..., None]) + tinted * red[..., None]
    rgba[..., :3] = rgb.round().astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA')


def save(img: Image.Image, rel: str) -> None:
    out = PUB / rel
    out.parent.mkdir(parents=True, exist_ok=True)
    webp_lossless.save(img, str(out))
    print(rel, img.size)


def main() -> None:
    big = blue(Image.open(PUB / 'page-art/sprites/icons/bag_toolbox_red@9x.webp'))
    three = big.resize((147, 111), Image.LANCZOS)
    save(three, 'sprites/icons/bag_toolbox_big@3x.webp')
    save(big.resize((49, 37), Image.LANCZOS), 'sprites/icons/bag_toolbox_big.webp')
    world = blue(Image.open(PUB / 'sprites/world/bag_toolbox_red/1@3x.webp'))
    save(world.resize((round(world.width * 1.2), round(world.height * 1.2)), Image.LANCZOS), 'sprites/world/bag_toolbox_big/1@3x.webp')


if __name__ == '__main__':
    main()

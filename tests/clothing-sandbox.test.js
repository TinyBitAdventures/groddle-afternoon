import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { isBoot, slotAssignments } from '../public/js/avatar-rig.js?v=c3559f28';
import {
  SANDBOX_PACK_FORMAT,
  SANDBOX_PACK_KIND,
  SANDBOX_SLOTS,
  SANDBOX_TOTAL_FRAMES,
  applyCustomArticlesToLook,
  buildAiDesignPrompt,
  buildCustomArticle,
  cleanImagePixels,
  isSafeImageDataUrl,
  parseDesignPack,
  partBitmapShape,
  sandboxSlot,
  sanitizePastedSvg,
  serializeDesignPack,
} from '../public/js/clothing-sandbox.js?v=2864f780';
import { TESTER_LAB_PROTOTYPES } from '../public/js/tester-lab.js?v=01482d9d';

const ROOT = join(import.meta.dirname, '..');

describe('clothing-sandbox pure engine (I598 / #1683)', () => {
  it('defines every garment slot with valid empirical rig bounds', () => {
    const ids = SANDBOX_SLOTS.map((s) => s.id);
    assert.deepEqual(ids, ['dress', 'shirt', 'skirt', 'coat', 'hat', 'glasses', 'bracelet', 'shoes']);
    for (const slot of SANDBOX_SLOTS) {
      assert.ok(slot.sideParts.length >= 1, slot.id);
      assert.ok(slot.backParts.length >= 1, slot.id);
      for (const p of [...slot.sideParts, ...slot.backParts]) {
        assert.equal(p.bounds.length, 4);
        assert.ok(p.bounds[2] > p.bounds[0], `${slot.id}.${p.part} width`);
        assert.ok(p.bounds[3] > p.bounds[1], `${slot.id}.${p.part} height`);
      }
    }
  });

  it('builds clean AI design prompts with zero em-dashes or en-dashes', () => {
    for (const slot of SANDBOX_SLOTS) {
      for (const mode of ['image', 'svg']) {
        for (const bgColor of ['white', 'magenta', 'transparent']) {
          const text = buildAiDesignPrompt({ slot: slot.id, idea: 'velvet starlight cloak', mode, bgColor });
          assert.ok(text.includes(slot.label), `${slot.id} ${mode}`);
          assert.ok(text.includes('velvet starlight cloak'));
          assert.ok(!/[—–]/.test(text), `prompt must not contain em/en dashes: ${text}`);
        }
      }
    }
    const svgPrompt = buildAiDesignPrompt({ slot: 'dress', idea: 'cocktail dress', mode: 'svg' });
    assert.match(svgPrompt, /<svg/);
    const magentaPrompt = buildAiDesignPrompt({ slot: 'hat', idea: 'beret', mode: 'image', bgColor: 'magenta' });
    assert.match(magentaPrompt, /#FF00FF/);
  });

  it('sanitizes pasted SVG from markdown fences and strips scripts/handlers', () => {
    const raw = 'Here is your dress:\n```svg\n<svg viewBox="0 0 100 100" onload="alert(1)"><script>evil()</script><rect width="100" height="100" fill="purple" onclick="x()"/></svg>\n```';
    const clean = sanitizePastedSvg(raw);
    assert.ok(clean);
    assert.match(clean, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.ok(!clean.includes('<script'));
    assert.ok(!clean.includes('onload'));
    assert.ok(!clean.includes('onclick'));
    assert.equal(sanitizePastedSvg('no svg here'), null);
  });

  it('flood-fills solid white border background without punching interior white highlights and auto-trims', () => {
    // 10x10 image: solid white border (255,255,255), dark purple 6x6 box at x=2..7, y=2..7,
    // with a white 2x2 highlight inside at x=4..5, y=4..5.
    const w = 10;
    const h = 10;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const inBox = x >= 2 && x <= 7 && y >= 2 && y <= 7;
        const inHighlight = x >= 4 && x <= 5 && y >= 4 && y <= 5;
        if (inBox && !inHighlight) {
          rgba[i] = 60; rgba[i + 1] = 20; rgba[i + 2] = 110; rgba[i + 3] = 255;
        } else {
          rgba[i] = 255; rgba[i + 1] = 255; rgba[i + 2] = 255; rgba[i + 3] = 255;
        }
      }
    }

    const res = cleanImagePixels(rgba, w, h, { removeBg: true, tolerance: 30, trim: true });
    assert.ok(res.removedPixels > 0, 'outer white background removed');
    // 6x6 object + 2px transparent pad on each side = 10x10
    assert.equal(res.width, 10);
    assert.equal(res.height, 10);
    // Corner pixel is transparent
    assert.equal(res.data[3], 0);
    // Interior white highlight pixel at (4,4) stays fully opaque!
    assert.equal(res.data[(4 * res.width + 4) * 4 + 3], 255);
  });

  it('preserves already-transparent PNGs and trims empty margins', () => {
    const w = 12;
    const h = 12;
    const rgba = new Uint8ClampedArray(w * h * 4);
    // Opaque 4x4 square in the center (x=4..7, y=4..7)
    for (let y = 4; y <= 7; y++) {
      for (let x = 4; x <= 7; x++) {
        const i = (y * w + x) * 4;
        rgba[i] = 200; rgba[i + 1] = 50; rgba[i + 2] = 90; rgba[i + 3] = 255;
      }
    }
    const res = cleanImagePixels(rgba, w, h, { removeBg: true, tolerance: 36, trim: true });
    assert.equal(res.removedPixels, 0);
    assert.equal(res.trimmed, true);
    // 4x4 + 2px pad each side = 8x8
    assert.equal(res.width, 8);
    assert.equal(res.height, 8);
  });

  it('computes accurate affine bitmap shapes with offset, scale, rotation, and flip', () => {
    const base = partBitmapShape({ imgW: 100, imgH: 200, bounds: [-10, -20, 10, 20], fit: { dx: 0, dy: 0, scale: 1, rotDeg: 0, flipX: false }, bitmapId: 1 });
    assert.deepEqual(base.b, [-10, -20, 10, 20]);
    assert.equal(base.p[0].f.t, 'b');
    assert.equal(base.p[0].f.repeat, false);

    const moved = partBitmapShape({ imgW: 100, imgH: 200, bounds: [-10, -20, 10, 20], fit: { dx: 5, dy: -4, scale: 1.5, rotDeg: 90, flipX: true }, bitmapId: 1 });
    // Center shifted to (5, -4); 90deg rotation swaps width/height (30x60 -> 60x30)
    assert.equal(moved.b[0], -25);
    assert.equal(moved.b[2], 35);
    assert.equal(moved.b[1], -19);
    assert.equal(moved.b[3], 11);
  });

  it('builds valid compositor articles for every slot and keeps shoes out of boot containers', () => {
    for (const slot of SANDBOX_SLOTS) {
      const art = buildCustomArticle({
        id: `test_boot_ball_${slot.id}`,
        slot: slot.id,
        sideImage: { width: 200, height: 300 },
        fit: { dx: 1, dy: -2, scale: 1.1, rotDeg: 0, flipX: false, allowsHair: true },
      });
      assert.equal(art.type, slot.id);
      assert.equal(art.data.custom, true);
      assert.equal(art.data.idleMerged, true);
      assert.equal(isBoot(art.name), false, `${slot.id} name must never trigger isBoot()`);
      assert.equal(art.source.bitmaps.size, 1);
      // Glasses have a back only when one is drawn (#1758).
      for (const spec of [...slot.sideParts, ...(slot.backOnlyWhenDrawn ? [] : slot.backParts)]) {
        assert.ok(art.data.parts[spec.part], `${slot.id} missing part ${spec.part}`);
        assert.equal(art.data.parts[spec.part].frames.length, SANDBOX_TOTAL_FRAMES);
      }
    }
  });

  it('overlays multiple custom slots cleanly and clears conflicting base catalog slots', () => {
    const baseLook = {
      outfit: {
        hair: { name: 'bob', colors: {} },
        shirt: { name: 'tee', colors: {} },
        pants: { name: 'jeans', colors: {} },
        skirt: { name: 'pleated', colors: {} },
      },
      colors: { skin: {}, hair: {} },
      face: {},
    };
    const dress = buildCustomArticle({ id: 'd1', slot: 'dress', sideImage: { width: 100, height: 150 } });
    const hat = buildCustomArticle({ id: 'h1', slot: 'hat', sideImage: { width: 120, height: 100 }, fit: { allowsHair: true } });
    const { look, customArticles } = applyCustomArticlesToLook(baseLook, [dress, hat], { clearConflicts: true });

    assert.equal(customArticles.size, 2);
    assert.equal(look.outfit.dress.name, dress.name);
    assert.equal(look.outfit.hat.name, hat.name);
    assert.equal(look.outfit.hat.allowsHair, true);
    assert.equal(look.outfit.shirt, undefined);
    assert.equal(look.outfit.skirt, undefined);
    assert.equal(look.outfit.pants, undefined);

    // slotAssignments keeps hair when custom hat sets allowsHair: true
    const assigned = slotAssignments(look.outfit, { hatAllowsHair: (h) => h.allowsHair === true });
    assert.equal(assigned.hatAndHair, true);
  });

  it('round-trips design packs and rejects unsafe or malformed payloads', () => {
    const sampleUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
    const pack = serializeDesignPack([
      { id: 'x1', name: 'Star Dress', slot: 'dress', sideDataUrl: sampleUrl, fit: { dx: 999, dy: -999, scale: 99, rotDeg: 300 }, worn: true },
      { id: 'bad', name: 'XSS', slot: 'dress', sideDataUrl: 'javascript:alert(1)' },
    ]);
    assert.equal(pack.kind, SANDBOX_PACK_KIND);
    assert.equal(pack.format, SANDBOX_PACK_FORMAT);
    assert.equal(pack.items.length, 1);
    assert.equal(pack.items[0].fit.dx, 60);
    assert.equal(pack.items[0].fit.dy, -60);
    assert.equal(pack.items[0].fit.scale, 3);
    assert.equal(pack.items[0].fit.rotDeg, 180);

    const parsed = parseDesignPack(JSON.stringify(pack));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.items.length, 1);
    assert.equal(parsed.items[0].name, 'Star Dress');

    assert.equal(parseDesignPack('{bad json').ok, false);
    assert.equal(parseDesignPack({ kind: 'wrong', items: [] }).ok, false);
    assert.equal(isSafeImageDataUrl('data:text/html,<script>1</script>'), false);
  });

  it('keeps Clothing Sandbox held back from Testing Lab Prototype Teleporter while in development and keeps page copy dash-free', () => {
    const proto = TESTER_LAB_PROTOTYPES.find((p) => p.id === 'clothing-sandbox');
    assert.equal(proto, undefined, 'clothing-sandbox held back from TESTER_LAB_PROTOTYPES until ready to share');

    const html = readFileSync(join(ROOT, 'public', 'clothing-maker', 'index.html'), 'utf8');
    assert.ok(!/[—–]/.test(html), 'clothing-maker/index.html must not contain em/en dashes');
    assert.match(html, /<nav class="site-nav"/);
    assert.match(html, /<button class="site-nav-theme" type="button" aria-label="Colour theme"><\/button>/);
  });
});

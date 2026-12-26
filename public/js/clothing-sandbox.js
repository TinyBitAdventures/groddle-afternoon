/**
 * Zero-Setup Clothing Sandbox (I598, report #1683): pure engine for turning
 * player-created or AI-generated PNG/SVG/WebP garment artwork into live,
 * animated Glitch avatar articles for js/avatar-compositor.js.
 *
 * Pure JS (no DOM, no network):
 *  - Empirically measured Glitch rig slot bounds for dress, shirt, skirt, coat, hat, shoes, bracelet (I325), and our glasses (#1758)
 *  - Copy-paste BYO-AI prompts (image-gen PNG or zero-file SVG paste)
 *  - Edge flood-fill background remover + transparent-margin auto-trimmer
 *  - Live affine-rigged custom article builder ({ data, source }) for prepareLook()
 *  - Self-contained .json design pack serialization/validation
 *  - The one-click samples are real pieces now (js/clothing-reskin.js RESKIN_SAMPLES, #1683)
 */

import { CORE_FRAMES, IDLE_FRAMES } from './avatar-anims.js?v=88190182';
import { normalizeDrawnRecord } from './outfit-svg.js?v=3b68e7cd';
import { normalizeReskinRecord } from './clothing-reskin.js?v=a8b707a0';

export const SANDBOX_PACK_KIND = 'groddle-clothing-sandbox-pack';
export const SANDBOX_PACK_FORMAT = 1;
export const SANDBOX_STORAGE_KEY = 'groddle_clothing_sandbox_closet_v1';

/** Total frame slots expected by avatar-rig.js (core + idle merged). */
export const SANDBOX_TOTAL_FRAMES = CORE_FRAMES.length + IDLE_FRAMES.length;

/** Default garment fitting parameters. */
export const DEFAULT_FIT = Object.freeze({
  dx: 0,
  dy: 0,
  scale: 1,
  rotDeg: 0,
  flipX: false,
  allowsHair: true,
});

/** Default image cleanup options. */
export const DEFAULT_CLEAN = Object.freeze({
  removeBg: true,
  tolerance: 36,
  trim: true,
});

/**
 * Empirically measured Glitch rig bounding boxes (1x rig units, median across
 * real articles in assets/avatar/articles/<slot>/*.json).
 */
export const SANDBOX_SLOTS = Object.freeze([
  Object.freeze({
    id: 'dress',
    label: 'Dress',
    shortLabel: 'Dress',
    recommendedSize: '512 x 700 px',
    guideViewBox: Object.freeze([-17, -33, 17, 14]),
    sideParts: Object.freeze([
      Object.freeze({ part: 'dress', bounds: Object.freeze([-17, -33, 17, 14]) }),
    ]),
    backParts: Object.freeze([
      Object.freeze({ part: 'backDress', bounds: Object.freeze([-26, -27, 17, 19]) }),
    ]),
    clearsSlots: Object.freeze(['skirt', 'shirt', 'pants']),
    promptHint: 'A full dress covering the torso down to mid-shin, with a clean neckline and flared or fitted hem, no sleeves or tiny cap sleeves.',
    example: 'Women_Plain_Dress',
    sideAngle: 'The neckline and any buttons, bows or pockets are on the right half (the chest); the back of the dress is on the left. Sleeveless: the game draws the arms itself. The hem is wider than the shoulders.',
    backAngle: 'The back of the dress, from the shoulders down to the hem, sleeveless.',
  }),
  Object.freeze({
    id: 'shirt',
    label: 'Shirt / Top',
    shortLabel: 'Shirt',
    recommendedSize: '512 x 640 px',
    guideViewBox: Object.freeze([-10, -33, 12, -4]),
    sideParts: Object.freeze([
      Object.freeze({ part: 'shirtTorso', bounds: Object.freeze([-10, -33, 12, -4]) }),
    ]),
    backParts: Object.freeze([
      Object.freeze({ part: 'backShirtTorso', bounds: Object.freeze([-12, -27, 11, -3]) }),
    ]),
    clearsSlots: Object.freeze(['dress']),
    promptHint: 'A torso shirt, tunic, or sweater vest (sleeveless or short cap sleeves) ending neatly at the waist.',
    example: 'plain_tee_light',
    sideAngle: 'The chest and any front details are on the right half; the back of the shirt is on the left. Sleeveless: the game draws the arms itself. It ends at the waist.',
    backAngle: 'The back of the shirt, from the shoulders down to the waist, sleeveless.',
  }),
  Object.freeze({
    id: 'skirt',
    label: 'Skirt',
    shortLabel: 'Skirt',
    recommendedSize: '640 x 480 px',
    guideViewBox: Object.freeze([-15, -10, 15, 11]),
    sideParts: Object.freeze([
      Object.freeze({ part: 'skirt', bounds: Object.freeze([-15, -10, 15, 11]) }),
    ]),
    backParts: Object.freeze([
      Object.freeze({ part: 'backSkirt', bounds: Object.freeze([-21, -9, 15, 12]) }),
    ]),
    clearsSlots: Object.freeze(['dress']),
    promptHint: 'A standalone skirt starting at a neat waistband and flaring smoothly toward knee length.',
    example: 'plain_skirt_with_trim',
    sideAngle: 'The waistband runs along the top. The front of the skirt is on the right and the back on the left, and it flares a little wider toward the hem.',
    backAngle: 'The back of the skirt, from the waistband down to the hem.',
  }),
  Object.freeze({
    id: 'coat',
    label: 'Coat / Jacket',
    shortLabel: 'Coat',
    recommendedSize: '512 x 700 px',
    guideViewBox: Object.freeze([-16, -35, 13, 7]),
    sideParts: Object.freeze([
      Object.freeze({ part: 'coatClose', bounds: Object.freeze([-16, -35, 13, 7]) }),
    ]),
    backParts: Object.freeze([
      Object.freeze({ part: 'backCoat', bounds: Object.freeze([-15, -28, 15, 4]) }),
    ]),
    clearsSlots: Object.freeze([]),
    promptHint: 'An outer coat, vest, poncho, or cardigan worn over the torso with crisp lapels, buttons, or trim.',
    example: 'plain_cardigan',
    sideAngle: 'The coat\'s opening, collar and buttons run down its right edge (the front); its back is on the left. Sleeveless, like a vest: the game draws the arms itself.',
    backAngle: 'The back of the coat, closed, from the collar down to the hem, sleeveless.',
  }),
  Object.freeze({
    id: 'hat',
    label: 'Hat / Headpiece',
    shortLabel: 'Hat',
    recommendedSize: '600 x 600 px',
    guideViewBox: Object.freeze([-23, -30, 39, 31]),
    sideParts: Object.freeze([
      Object.freeze({ part: 'sideHat', bounds: Object.freeze([-23, -30, 39, 31]) }),
    ]),
    backParts: Object.freeze([
      Object.freeze({ part: 'backHat', bounds: Object.freeze([-30, -58, 29, 1]) }),
    ]),
    clearsSlots: Object.freeze([]),
    promptHint: 'A whimsical hat, beret, crown, or headpiece seen in 3/4 side profile facing right, shaped to sit atop a round head.',
    example: 'cap',
    sideAngle: 'The hat sits on a very big, round head (about as wide as it is tall) and covers its top and back. Its front (brim, visor, badge, any face opening) points right and its back is on the left. A helmet or mask has its face opening on the right, with the eye holes near the right edge. Keep it wider than it is tall, open at the bottom where the head goes in.',
    backAngle: 'The back of the hat covering the back of a big round head, open at the bottom where the head goes in.',
  }),
  // Ours (#1758, I750): the glasses slot of #1741, measured on our own pairs (tools/glasses). Drawn over the eyes,
  // under the hair and the near ear. Nothing shows from behind unless a back picture is given.
  Object.freeze({
    id: 'glasses',
    label: 'Glasses',
    shortLabel: 'Glasses',
    recommendedSize: '900 x 380 px',
    guideViewBox: Object.freeze([-17, -29, 33, -8]),
    sideParts: Object.freeze([
      Object.freeze({ part: 'sideGlasses', bounds: Object.freeze([-17, -29, 33, -8]) }),
    ]),
    backParts: Object.freeze([
      Object.freeze({ part: 'backGlasses', bounds: Object.freeze([-27, -22, 27, -8]) }),
    ]),
    backOnlyWhenDrawn: true,
    clearHoles: true,
    clearsSlots: Object.freeze([]),
    promptHint: 'A pair of glasses seen turned three quarters to the right: two lenses, the bridge between them and one arm running back to the left.',
    example: 'glasses_round',
    sideAngle: 'Both lenses show. The near lens is the wide one, in the middle; the far lens is on the right, narrower (about two thirds as wide) because it is turned away. One arm runs from the near lens to the left edge, where the ear is. Thick frames read best, because the game shows them small.',
    backAngle: 'Only what shows on the back of the head, such as a strap or the two ends of the arms, with nothing between them. Most glasses need no back picture.',
    extra: 'Lenses: if they are clear, fill them with exactly the same colour as the background, so they cut out and the eyes show through. Tinted or dark lenses are fine as they are.',
    extraSvg: 'Lenses: if they are clear, fill them with white at 0.25 opacity, so the eyes show through. Tinted or dark lenses are fine as they are.',
  }),
  // I325: Glitch's own bracelet container, measured on its fuzzy bracelet. The forearm of the back view is turned
  // on its bone, so a picture made for the side is turned to match (`rotDeg`).
  Object.freeze({
    id: 'bracelet',
    label: 'Bracelet',
    shortLabel: 'Bracelet',
    recommendedSize: '640 x 400 px',
    guideViewBox: Object.freeze([-7.6, 7.3, 4.6, 15]),
    sideParts: Object.freeze([
      Object.freeze({ part: 'braceletClose', bounds: Object.freeze([-7.6, 7.3, 4.6, 15]) }),
    ]),
    backParts: Object.freeze([
      Object.freeze({ part: 'backBraceletRight', bounds: Object.freeze([-1.8, -9.85, 10.4, -2.15]), rotDeg: -150 }),
    ]),
    clearsSlots: Object.freeze([]),
    promptHint: 'One chunky bracelet worn around a wrist, seen from the side.',
    example: 'fuzzy_bracelet',
    sideAngle: 'One bracelet only, as it looks around a wrist that hangs straight down: a band that runs across the picture from left to right, curving a little downward in the middle like a smile. Only its near half shows, because the arm hides the rest. Do not draw a ring with a hole in it. Thick and simple reads best, because the game shows it very small.',
    backAngle: 'The same band seen from the other side of the wrist, running across the picture.',
  }),
  Object.freeze({
    id: 'shoes',
    label: 'Shoes',
    shortLabel: 'Shoes',
    recommendedSize: '640 x 400 px',
    guideViewBox: Object.freeze([-5, 2, 15, 13]),
    sideParts: Object.freeze([
      Object.freeze({ part: 'shoeClose', bounds: Object.freeze([-5, 2, 15, 13]) }),
      Object.freeze({ part: 'shoeOffside', bounds: Object.freeze([-7, -1, 13, 11]) }),
    ]),
    backParts: Object.freeze([
      Object.freeze({ part: 'backShoeRight', bounds: Object.freeze([-5, -3, 8, 12]) }),
      Object.freeze({ part: 'backShoeLeft', bounds: Object.freeze([-7, -3, 5, 11]) }),
    ]),
    clearsSlots: Object.freeze([]),
    promptHint: 'A single chunky cute shoe seen in side profile facing right, with a flat sole along the bottom edge.',
    example: 'converse',
    sideAngle: 'One shoe only, seen from its left side: toe pointing right, heel on the left, a flat sole along the bottom.',
    backAngle: 'One shoe seen from behind: the heel, with a flat sole along the bottom.',
  }),
]);

export const SANDBOX_SLOT_BY_ID = Object.freeze(
  Object.fromEntries(SANDBOX_SLOTS.map((s) => [s.id, s])),
);

export function sandboxSlot(slotId) {
  return SANDBOX_SLOT_BY_ID[String(slotId || '').toLowerCase()] || SANDBOX_SLOTS[0];
}

export function clampNum(v, min, max, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeFit(raw = {}) {
  return {
    dx: Math.round(clampNum(raw?.dx, -60, 60, DEFAULT_FIT.dx) * 2) / 2,
    dy: Math.round(clampNum(raw?.dy, -60, 60, DEFAULT_FIT.dy) * 2) / 2,
    scale: Math.round(clampNum(raw?.scale, 0.25, 3.0, DEFAULT_FIT.scale) * 100) / 100,
    rotDeg: Math.round(clampNum(raw?.rotDeg, -180, 180, DEFAULT_FIT.rotDeg)),
    flipX: Boolean(raw?.flipX),
    allowsHair: raw?.allowsHair === undefined ? DEFAULT_FIT.allowsHair : Boolean(raw.allowsHair),
  };
}

export function normalizeClean(raw = {}) {
  return {
    removeBg: raw?.removeBg === undefined ? DEFAULT_CLEAN.removeBg : Boolean(raw.removeBg),
    tolerance: Math.round(clampNum(raw?.tolerance, 4, 120, DEFAULT_CLEAN.tolerance)),
    trim: raw?.trim === undefined ? DEFAULT_CLEAN.trim : Boolean(raw.trim),
  };
}

/**
 * Copy-paste prompt for players using their own AI (ChatGPT, Gemini, Claude, etc.).
 * mode: 'image' (PNG/WebP image generation) | 'svg' (copy-paste SVG code from any text chat).
 * Plain prose, zero em-dashes or en-dashes.
 */
/**
 * The angle every piece is drawn at (#1683 follow-up, Austin 2026-12-21: an AI drew a hat facing the viewer
 * like a sticker). Glitch avatars stand turned three quarters to the right, and the back view is only seen
 * while climbing; the prompt says so in plain words, slot by slot.
 */
export const SANDBOX_PROMPT_VIEWS = Object.freeze(['side', 'back']);

export function buildAiDesignPrompt({ slot = 'dress', idea = '', mode = 'image', bgColor = 'white', view = 'side' } = {}) {
  const s = sandboxSlot(slot);
  const what = s.shortLabel.toLowerCase();
  const a = s.id === 'glasses' ? 'a pair of' : 'a';
  const back = view === 'back';
  const desc = String(idea || '').trim() || `${a} whimsical ${what} with playful colour-blocked details`;
  const angle = back
    ? [
      `Angle: the BACK view, which the game shows while the character climbs a ladder. Draw the ${what} exactly as it looks from directly behind the character: symmetrical left to right, showing only its back (no face openings, buttons or front details).`,
      s.backAngle,
    ]
    : [
      `Angle (this matters most): Glitch characters stand turned three quarters to the right. Their nose, chest and toes point to the RIGHT edge of the picture, and we mostly see their left side. Draw the ${what} exactly as it looks worn by a character standing that way: its front points right and its back is on the left. Do not draw it facing the viewer, and do not draw it flat from the front.`,
      s.sideAngle,
    ];
  const style = `Style: Tiny Speck's Glitch. Soft, rounded cartoon shapes, gentle shading (a little lighter on top, a little darker underneath and in the folds) and thin edges only slightly darker than the fill colour. Not a sticker, icon or emoji: no thick black outline and no white border around the shape.`;
  const guide = `If you can attach a picture, attach the Groddle guide picture: it shows ${s.id === 'glasses' ? 'a pair of the game\'s own glasses' : `a real Glitch ${what}`} worn from the side and from the back. Match its angle, and make yours about the size of the dashed box.`;
  const original = 'Make it an original design: no logos, brand names or copies of famous characters\' costumes.';
  const only = `Draw ONLY the ${what} by itself, filling most of the frame. No character, head, hair, body, arms or legs, no text and no watermark.`;
  if (mode === 'svg') {
    return [
      `Design one piece of clothing for a 2D cartoon game as a clean, self-contained SVG (<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">).`,
      `Piece: ${s.label}${back ? ', back view' : ''}.`,
      `Design: ${desc}.`,
      ...angle,
      style,
      ...(s.extraSvg && !back ? [s.extraSvg] : []),
      original,
      only,
      'Transparent background (no background rectangle). Return ONLY the raw <svg>...</svg> markup so it can be pasted straight into the Groddle Clothing Sandbox.',
    ].join('\n');
  }
  const bgLine = bgColor === 'magenta'
    ? 'Background: completely flat, solid bright magenta (#FF00FF), with no shadows or gradients, so it cuts out cleanly.'
    : bgColor === 'transparent'
      ? 'Background: transparent PNG, with no drop shadow.'
      : 'Background: completely flat, solid pure white (#FFFFFF), with no floor shadow or scenery, so it cuts out cleanly.';
  return [
    `Make one picture of a piece of clothing for a 2D cartoon game.`,
    `Piece: ${s.label}${back ? ', back view' : ''} (proportions about ${s.recommendedSize}).`,
    `Design: ${desc}.`,
    ...angle,
    style,
    guide,
    original,
    only,
    ...(s.extra && !back ? [bgColor === 'transparent' ? 'Lenses: if they are clear, leave them transparent, so the eyes show through. Tinted or dark lenses are fine as they are.' : s.extra] : []),
    bgLine,
  ].join('\n');
}

/**
 * Extract raw <svg>...</svg> markup from pasted text (handles markdown ```svg fences).
 * Strips <script> tags and inline on* event handlers for safe rendering.
 */
export function sanitizePastedSvg(raw) {
  const text = String(raw || '').trim();
  const match = text.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let svg = match[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
  if (!/\sxmlns=/.test(svg)) {
    svg = svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return svg;
}

/**
 * Pure RGBA pixel cleanup:
 *  1. Optional edge flood-fill background removal (samples opaque corners, flood-fills
 *     from image borders only so interior white highlights or dark fabric never get punched out,
 *     plus 1px soft alpha feathering along the cutout edge). `clearHoles` (glasses) also clears
 *     background-coloured patches the drawing closes off, the clear lenses.
 *  2. Optional transparent-margin auto-trim with a small transparent pad so Canvas2D pattern
 *     sampling stays crisp at every zoom level.
 */
export function cleanImagePixels(rgba, width, height, opts = {}) {
  const cfg = normalizeClean(opts);
  const w = Math.max(1, Math.floor(Number(width) || 0));
  const h = Math.max(1, Math.floor(Number(height) || 0));
  const out = new Uint8ClampedArray(rgba);
  let removedPixels = 0;
  let bgDetected = null;

  if (cfg.removeBg && w >= 2 && h >= 2) {
    const cornerCoords = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
    const opaqueCorners = [];
    for (const [cx, cy] of cornerCoords) {
      const idx = (cy * w + cx) * 4;
      if (out[idx + 3] >= 200) {
        opaqueCorners.push([out[idx], out[idx + 1], out[idx + 2]]);
      }
    }
    if (opaqueCorners.length > 0) {
      // Pick the largest matching cluster among opaque corners so one cropped corner never breaks cutout.
      let bestCluster = [opaqueCorners[0]];
      for (let i = 0; i < opaqueCorners.length; i++) {
        const c = opaqueCorners[i];
        const cluster = opaqueCorners.filter((o) => colorDist(c, o) <= 42);
        if (cluster.length > bestCluster.length) bestCluster = cluster;
      }
      const bg = [
        Math.round(bestCluster.reduce((s, c) => s + c[0], 0) / bestCluster.length),
        Math.round(bestCluster.reduce((s, c) => s + c[1], 0) / bestCluster.length),
        Math.round(bestCluster.reduce((s, c) => s + c[2], 0) / bestCluster.length),
      ];
      bgDetected = bg;

      const visited = new Uint8Array(w * h);
      const cleared = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;
      const tol = cfg.tolerance;

      const trySeed = (x, y) => {
        const p = y * w + x;
        if (visited[p]) return;
        const idx = p * 4;
        if (out[idx + 3] === 0 || colorDist([out[idx], out[idx + 1], out[idx + 2]], bg) <= tol) {
          visited[p] = 1;
          queue[tail++] = p;
        }
      };

      for (let x = 0; x < w; x++) { trySeed(x, 0); trySeed(x, h - 1); }
      for (let y = 1; y < h - 1; y++) { trySeed(0, y); trySeed(w - 1, y); }

      while (head < tail) {
        const p = queue[head++];
        const idx = p * 4;
        if (out[idx + 3] > 0) {
          out[idx + 3] = 0;
          cleared[p] = 1;
          removedPixels++;
        }
        const x = p % w;
        const y = (p - x) / w;
        if (x > 0) trySeed(x - 1, y);
        if (x + 1 < w) trySeed(x + 1, y);
        if (y > 0) trySeed(x, y - 1);
        if (y + 1 < h) trySeed(x, y + 1);
      }

      // Glasses (#1758): the clear lenses are background too, but the frame closes them off from the edges. Any
      // patch of background colour at least 0.4% of the picture goes; a glint or a stud stays.
      if (opts?.clearHoles) {
        const least = Math.max(12, Math.round(w * h * 0.004));
        for (let start = 0; start < w * h; start++) {
          if (visited[start]) continue;
          const from = tail;
          trySeed(start % w, Math.floor(start / w));
          if (tail === from) continue;
          for (let at = from; at < tail; at++) {
            const p = queue[at];
            const x = p % w;
            const y = (p - x) / w;
            if (x > 0) trySeed(x - 1, y);
            if (x + 1 < w) trySeed(x + 1, y);
            if (y > 0) trySeed(x, y - 1);
            if (y + 1 < h) trySeed(x, y + 1);
          }
          if (tail - from < least) continue;
          for (let at = from; at < tail; at++) {
            const p = queue[at];
            if (out[p * 4 + 3] === 0) continue;
            out[p * 4 + 3] = 0;
            cleared[p] = 1;
            removedPixels++;
          }
        }
      }

      // 1-pixel anti-alias edge feathering on pixels adjacent to the cleared background.
      const featherMax = tol * 1.65;
      if (removedPixels > 0 && featherMax > tol) {
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const p = y * w + x;
            if (cleared[p]) continue;
            const idx = p * 4;
            if (out[idx + 3] === 0) continue;
            const nearCleared = (x > 0 && cleared[p - 1])
              || (x + 1 < w && cleared[p + 1])
              || (y > 0 && cleared[p - w])
              || (y + 1 < h && cleared[p + w]);
            if (!nearCleared) continue;
            const d = colorDist([out[idx], out[idx + 1], out[idx + 2]], bg);
            if (d < featherMax) {
              const factor = Math.max(0, Math.min(1, (d - tol) / (featherMax - tol)));
              out[idx + 3] = Math.round(out[idx + 3] * factor);
            }
          }
        }
      }
    }
  }

  if (!cfg.trim) {
    return { data: out, width: w, height: h, removedPixels, trimmed: false, bgDetected };
  }

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (out[(y * w + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { data: out, width: w, height: h, removedPixels, trimmed: false, bgDetected };
  }

  const pad = 2;
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const newW = cropW + pad * 2;
  const newH = cropH + pad * 2;
  const trimmedData = new Uint8ClampedArray(newW * newH * 4);
  for (let y = 0; y < cropH; y++) {
    const srcStart = ((minY + y) * w + minX) * 4;
    const dstStart = ((y + pad) * newW + pad) * 4;
    trimmedData.set(out.subarray(srcStart, srcStart + cropW * 4), dstStart);
  }
  return {
    data: trimmedData,
    width: newW,
    height: newH,
    removedPixels,
    trimmed: newW !== w || newH !== h,
    bgDetected,
  };
}

function colorDist(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Compute bitmap-fill affine matrix + transformed quad shape for fitting an image
 * of size (imgW, imgH) into a rig bounding box [x0, y0, x1, y1] with user fit controls.
 */
export function partBitmapShape({ imgW, imgH, bounds, fit, bitmapId }) {
  const w = Math.max(1, Number(imgW) || 1);
  const h = Math.max(1, Number(imgH) || 1);
  const [x0, y0, x1, y1] = bounds;
  const bw = Math.max(1, x1 - x0);
  const bh = Math.max(1, y1 - y0);
  const f = normalizeFit(fit);

  const baseScale = Math.min(bw / w, bh / h) * f.scale;
  const sx = f.flipX ? -baseScale : baseScale;
  const sy = baseScale;
  const rad = (f.rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const cx = (x0 + x1) / 2 + f.dx;
  const cy = (y0 + y1) / 2 + f.dy;

  const a = cos * sx;
  const b = sin * sx;
  const c = -sin * sy;
  const d = cos * sy;
  const e = cx - (a * (w / 2) + c * (h / 2));
  const ty = cy - (b * (w / 2) + d * (h / 2));
  const m = [a, b, c, d, e, ty].map((v) => Math.round(v * 10000) / 10000);

  const pt = (u, v) => [
    Math.round((m[0] * u + m[2] * v + m[4]) * 100) / 100,
    Math.round((m[1] * u + m[3] * v + m[5]) * 100) / 100,
  ];
  const p0 = pt(0, 0);
  const p1 = pt(w, 0);
  const p2 = pt(w, h);
  const p3 = pt(0, h);
  const xs = [p0[0], p1[0], p2[0], p3[0]];
  const ys = [p0[1], p1[1], p2[1], p3[1]];

  return {
    b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    p: [
      {
        d: `M ${p0[0]} ${p0[1]} L ${p1[0]} ${p1[1]} L ${p2[0]} ${p2[1]} L ${p3[0]} ${p3[1]} Z`,
        f: { t: 'b', id: bitmapId, m, repeat: false },
      },
    ],
  };
}

/** A fit on a part whose bone is turned `deg` from the side view's: its moves and its angle turn with it. */
function turnedFit(fit, deg) {
  const r = (deg * Math.PI) / 180;
  return {
    ...fit,
    dx: Math.cos(r) * fit.dx - Math.sin(r) * fit.dy,
    dy: Math.sin(r) * fit.dx + Math.cos(r) * fit.dy,
    rotDeg: ((((fit.rotDeg + deg + 180) % 360) + 360) % 360) - 180,
  };
}

/**
 * Build a custom compositor article ({ name, type, data, source, outfitEntry })
 * ready to pass to avatar-compositor.js prepareLook(look, dir, { customArticles }).
 *
 * `sideImage` and optional `backImage` can be any CanvasImageSource (HTMLCanvasElement,
 * HTMLImageElement, ImageBitmap) or a plain { width, height } descriptor in unit tests.
 */
export function buildCustomArticle({
  id = 'sandbox_item',
  slot = 'dress',
  sideImage,
  backImage = null,
  fit = DEFAULT_FIT,
  totalFrames = SANDBOX_TOTAL_FRAMES,
} = {}) {
  const s = sandboxSlot(slot);
  if (!sideImage || !(Number(sideImage.width) > 0) || !(Number(sideImage.height) > 0)) {
    throw new Error('buildCustomArticle requires a sideImage with positive width and height');
  }
  const f = normalizeFit(fit);
  // Safe unique name (avoid "boot"/"ball" so shoes always stay in shoe containers).
  const safeId = String(id || 'item').replace(/[^a-z0-9_-]/gi, '_').replace(/boot|ball/gi, 'shoe');
  const name = `sandbox_${s.id}_${safeId}`;

  const frames = new Array(Math.max(1, Math.floor(Number(totalFrames) || SANDBOX_TOTAL_FRAMES))).fill(0);
  const parts = {};
  const shapes = {};
  const bitmaps = new Map();

  bitmaps.set(1, sideImage);
  const hasBack = Boolean(backImage && Number(backImage.width) > 0 && Number(backImage.height) > 0);
  if (hasBack) bitmaps.set(2, backImage);

  let nextShapeId = 1;
  for (const spec of s.sideParts) {
    const sid = String(nextShapeId++);
    shapes[sid] = partBitmapShape({
      imgW: sideImage.width,
      imgH: sideImage.height,
      bounds: spec.bounds,
      fit: f,
      bitmapId: 1,
    });
    parts[spec.part] = {
      frames,
      variants: [[{ s: Number(sid), m: [1, 0, 0, 1, 0, 0] }]],
    };
  }

  const backSource = hasBack ? backImage : sideImage;
  const backBitmapId = hasBack ? 2 : 1;
  const backFit = hasBack ? f : { ...f, dx: -f.dx, flipX: !f.flipX };
  for (const spec of s.backOnlyWhenDrawn && !hasBack ? [] : s.backParts) {
    const sid = String(nextShapeId++);
    shapes[sid] = partBitmapShape({
      imgW: backSource.width,
      imgH: backSource.height,
      bounds: spec.bounds,
      fit: spec.rotDeg ? turnedFit(backFit, spec.rotDeg) : backFit,
      bitmapId: backBitmapId,
    });
    parts[spec.part] = {
      frames,
      variants: [[{ s: Number(sid), m: [1, 0, 0, 1, 0, 0] }]],
    };
  }

  const data = {
    name,
    type: s.id,
    custom: true,
    idleMerged: true,
    parts,
    shapes,
    bitmaps: {},
  };

  const source = { shapes, bitmaps };
  const outfitEntry = {
    name,
    colors: {},
    ...(s.id === 'hat' ? { allowsHair: f.allowsHair } : {}),
  };

  return { name, type: s.id, data, source, outfitEntry };
}

/**
 * Overlay active custom articles onto a resolved look (immutable copy).
 * Optionally clears conflicting base slots (e.g. wearing a custom dress clears skirt/shirt/pants).
 */
export function applyCustomArticlesToLook(baseLook, customEntries = [], { clearConflicts = true } = {}) {
  const outfit = { ...(baseLook?.outfit || {}) };
  const customArticles = new Map();

  for (const entry of customEntries || []) {
    if (!entry?.type || !entry?.name || !entry?.data || !entry?.source) continue;
    const clears = Array.isArray(entry.clears) ? entry.clears : sandboxSlot(entry.type).clearsSlots;
    if (clearConflicts) {
      for (const conflict of clears) {
        // Only clear base catalog items, never another custom piece worn simultaneously.
        const current = outfit[conflict];
        if (current && !String(current.name || '').startsWith('sandbox_')) {
          delete outfit[conflict];
        }
      }
    }
    outfit[entry.type] = entry.outfitEntry || { name: entry.name, colors: {} };
    customArticles.set(entry.name, { data: entry.data, source: entry.source });
  }

  return {
    look: {
      outfit,
      colors: baseLook?.colors || { skin: {}, hair: {} },
      face: baseLook?.face || {},
    },
    customArticles,
  };
}

const ALLOWED_DATA_URL = /^data:image\/(?:png|webp|jpeg|jpg|svg\+xml);/i;

export function isSafeImageDataUrl(url) {
  return typeof url === 'string' && url.length > 0 && url.length <= 2_500_000 && ALLOWED_DATA_URL.test(url);
}

/** Serialize closet items into a portable .json design pack. */
export function serializeDesignPack(items = []) {
  const cleanItems = [];
  for (const raw of items || []) {
    // #1683: designs on a real piece (colours and a picture, no garment image).
    const reskin = normalizeReskinRecord(raw);
    if (reskin) { cleanItems.push(reskin); continue; }
    // A piece of an outfit drawing (js/outfit-svg.js).
    const drawn = normalizeDrawnRecord(raw);
    if (drawn) { cleanItems.push(drawn); continue; }
    if (!raw || !SANDBOX_SLOT_BY_ID[raw.slot] || !isSafeImageDataUrl(raw.sideDataUrl)) continue;
    cleanItems.push({
      id: String(raw.id || `item_${cleanItems.length + 1}`).slice(0, 48),
      name: String(raw.name || `Custom ${sandboxSlot(raw.slot).shortLabel}`).trim().slice(0, 64),
      slot: raw.slot,
      sideDataUrl: raw.sideDataUrl,
      backDataUrl: isSafeImageDataUrl(raw.backDataUrl) ? raw.backDataUrl : null,
      fit: normalizeFit(raw.fit),
      clean: normalizeClean(raw.clean),
      worn: Boolean(raw.worn),
      createdAt: Number(raw.createdAt) || Date.now(),
    });
  }
  return {
    kind: SANDBOX_PACK_KIND,
    format: SANDBOX_PACK_FORMAT,
    savedAt: new Date().toISOString(),
    items: cleanItems,
  };
}

/** Parse and validate a .json design pack string or object. */
export function parseDesignPack(input) {
  let obj = input;
  if (typeof input === 'string') {
    try {
      obj = JSON.parse(input);
    } catch {
      return { ok: false, error: 'That file is not valid JSON.' };
    }
  }
  if (!obj || typeof obj !== 'object' || obj.kind !== SANDBOX_PACK_KIND) {
    return { ok: false, error: 'That file is not a Groddle Clothing Sandbox pack.' };
  }
  if (!Array.isArray(obj.items)) {
    return { ok: false, error: 'The design pack has no items list.' };
  }
  const items = [];
  for (const raw of obj.items.slice(0, 60)) {
    const reskin = normalizeReskinRecord(raw);
    if (reskin) { items.push(reskin); continue; }
    const drawn = normalizeDrawnRecord(raw);
    if (drawn) { items.push(drawn); continue; }
    if (!raw || !SANDBOX_SLOT_BY_ID[raw.slot] || !isSafeImageDataUrl(raw.sideDataUrl)) continue;
    items.push({
      id: String(raw.id || `pack_${items.length + 1}`).slice(0, 48),
      name: String(raw.name || `Custom ${sandboxSlot(raw.slot).shortLabel}`).trim().slice(0, 64),
      slot: raw.slot,
      sideDataUrl: raw.sideDataUrl,
      backDataUrl: isSafeImageDataUrl(raw.backDataUrl) ? raw.backDataUrl : null,
      fit: normalizeFit(raw.fit),
      clean: normalizeClean(raw.clean),
      worn: Boolean(raw.worn),
      createdAt: Number(raw.createdAt) || Date.now(),
    });
  }
  if (!items.length) {
    return { ok: false, error: 'No valid garment images were found in that pack.' };
  }
  return { ok: true, items };
}


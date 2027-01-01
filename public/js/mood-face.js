/**
 * I1085: the Classic portrait's expression. Glitch stopped the avatar on a different frame for each
 * mood (PlayerFaceUI.as 46-54 ava_swf_frame_nums, setAvatarDisplayState 319-351): eyes shut and
 * laughing at 90% and up, an open grin from 80, the plain face from 70, a frown from 20, crying
 * under 20. (Its sixth, the dead face, is not drawn here.)
 *
 * A face is painted once for a look and a mood band and kept: at most four, as the plain one is the
 * still the game already has (game.js ownerPortraitUrl), and the same size and pose as that one.
 * js/classic/classic-topbar.js shows them.
 */
import { loadCatalog, paintPreview, prepareLook } from './avatar-compositor.js?v=55f39a94';
import { lookKey, resolveLook } from './avatar-looks.js?v=7acfdd8b';
import { madeLook, ownMade } from './made-for-you.js?v=e58aa93b';
import { POL_OWNER_SIZE } from './screen-fx.js?v=e8bda5e1';

/** The swf frame for each of classic-topbar.js moodState's bands. */
export const MOOD_FACE_FRAMES = Object.freeze({ sun: 415, glow: 473, fair: 801, meh: 690, low: 688 });
const PLAIN = MOOD_FACE_FRAMES.fair;

let lookOf = null;
/** Who the face is: a function giving the look's fields (features/stat-burst-feature.js, from the engine). */
export function setFaceLook(fn) {
  lookOf = typeof fn === 'function' ? fn : null;
}

async function paintFace(look, frame, doc) {
  const prep = await prepareLook(look);
  const scale = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1));
  const canvas = doc.createElement('canvas');
  canvas.width = Math.round(POL_OWNER_SIZE.w * scale);
  canvas.height = Math.round(POL_OWNER_SIZE.h * scale);
  // Framed as the plain face, so the head keeps its place in the circle whatever the mood.
  const url = paintPreview(prep, canvas, frame, { pad: Math.round(6 * scale), flip: true, boundsFrame: PLAIN }).toDataURL('image/png');
  canvas.width = 0;
  canvas.height = 0;
  return url;
}

/** PURE but for `paint`: the kept faces of one look; another look drops them, a failed one is asked again. */
export function createFaceCache(paint) {
  let of = '';
  const kept = new Map();
  return (key, band, ...args) => {
    if (key !== of) {
      of = key;
      kept.clear();
    }
    if (!kept.has(band)) {
      const made = Promise.resolve().then(() => paint(band, ...args)).catch(() => null).then((url) => {
        if (!url && kept.get(band) === made) kept.delete(band);
        return url;
      });
      kept.set(band, made);
    }
    return kept.get(band);
  };
}

const faces = createFaceCache((band, look, doc) => paintFace(look, MOOD_FACE_FRAMES[band], doc));

/** The face for a mood band as a picture, or '' where the game's own still is the one to show. */
export async function moodFaceUrl(band, doc = globalThis.document) {
  const frame = MOOD_FACE_FRAMES[band];
  if (!frame || frame === PLAIN || !lookOf) return '';
  const catalog = await loadCatalog();
  const fields = lookOf();
  const look = madeLook(resolveLook(fields && typeof fields === 'object' ? fields : {}, catalog), ownMade());
  return (await faces(lookKey(look), band, look, doc)) || '';
}

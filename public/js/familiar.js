/**
 * The Magic Rock familiar, final 2012 form (G211, G218, G219, G220).
 *
 * The final client had no rock in the HUD (research/wayback/G210-G211.md:
 * the header rock left between November 2011 and June 2012). The familiar
 * lives inside its dialogs, and this module holds what they share:
 *
 * - the `pet_rock` art: the CC0 OGA sheets
 *   (opengameart/extracted_instances/being_watched/glitch-assets/pet_rock/,
 *   idle = 193 frames of 81 x 102 at 30 fps, 12 per row), drawn the way the
 *   client's ItemIconView('pet_rock', wh) fits the rock into a wh box;
 * - the rays, drawn as vector from the source FLAs (not exported art):
 *   Rays.SCENE_THICK_SLOW at scale 0.3 behind urgent quest offers
 *   (QuestConversationUI.as 41, 71-72, 147-153; glitch-client
 *   TSEngineAssets/level_up_rays.fla, LIBRARY/raysThickSlowAnim.xml and
 *   raysThickSlow.xml) and the pet_rock_rays overlay of the tutorial voice
 *   (glitch-overlays/pet_rock_rays.fla, LIBRARY/lightRayAnim.xml,
 *   lightRays.xml, Pet_Rock.xml). Both are six 30 degree wedges (0-30,
 *   60-90, ... clockwise from 3 o'clock) filled with a white radial gradient,
 *   turning 60 degrees per loop, so the loop is seamless;
 * - the quest card look picker, the learned-skill panel model and the
 *   easeOutBounce the achievement drop uses.
 *
 * Pure helpers are exported for tests; the DOM helpers check for `document`.
 */

/** Flash frame rate of the familiar art and both ray FLAs (DOMDocument frameRate="30"). */
/** An art URL with its content key (js/data-urls.js groddleDataUrl); as it is in Node and on a page without the map. */
const keyedArt = (url) => (typeof globalThis.groddleDataUrl === 'function' ? globalThis.groddleDataUrl(url) : url);

export const FAMILIAR_FPS = 30;

/**
 * pet_rock sheets (pet_rock__x1_<state>_png_*.png). `bbox` is the union of
 * every frame's opaque pixels inside its cell, so a fitted rock never moves
 * between frames. The idle cells are the OGA 81 x 102 cells cropped to
 * 58 x 57 at (12, 15) (no pixel lost; wide enough that the square box the
 * rock is fitted into never shows a neighbour cell), and `hires` is the
 * same sheet at 3x from pet_rock.swf (tools/vector-sprites/familiar.json):
 * the rock is always drawn larger than its art (68 to 100+ px for 51 px), so
 * the 1x sheet read soft. Sizes here stay in 1x units (G402).
 */
export const PET_ROCK_SHEETS = Object.freeze({
  idle: Object.freeze({
    src: 'assets/sprites/pet-rock/pet_rock_idle_fit.webp',
    hires: 'assets/sprites/pet-rock/pet_rock_idle_fit@3x.webp',
    cols: 12,
    frames: 193,
    cellW: 58,
    cellH: 57,
    sheetW: 696,
    sheetH: 969,
    bbox: Object.freeze({ x: 11, y: 3, w: 36, h: 51 }),
  }),
});

/** QuestConversationUI.as 34: ROCK_WH = 80 (the card rock). */
export const QUEST_ROCK_WH = 80;
/** QuestConversationUI.as 35: BUBBLE_W = 462. */
export const QUEST_BUBBLE_W = 462;
/** QuestsDialog.as 335-360: an emergency offer sits centred, 80 px under the header. */
export const QUEST_CARD_TOP = 80;
/** AchievementView.as 48: FAMILIAR_WH = 68. */
export const ACHIEVEMENT_ROCK_WH = 68;
/** FamiliarDialog.as 500-509: centred, header bottom + 30. */
export const FAMILIAR_DIALOG_TOP = 30;

/**
 * One frame of a pet_rock sheet fitted into a `size` x `size` box (ItemIconView keeps the aspect and
 * centres the art): the whole cell to take from the sheet (`sx`, `sy`, `sw`, `sh`, 1x sheet px) and where
 * it goes in the box (`dx`, `dy`, `dw`, `dh`, CSS px), which is the same for every frame (#2340).
 */
export function petRockFrame(frame = 0, size = QUEST_ROCK_WH, state = 'idle') {
  const sheet = PET_ROCK_SHEETS[state] || PET_ROCK_SHEETS.idle;
  const i = ((Math.floor(Number(frame) || 0) % sheet.frames) + sheet.frames) % sheet.frames;
  const scale = size / Math.max(sheet.bbox.w, sheet.bbox.h);
  return {
    frame: i,
    scale,
    sx: (i % sheet.cols) * sheet.cellW,
    sy: Math.floor(i / sheet.cols) * sheet.cellH,
    sw: sheet.cellW,
    sh: sheet.cellH,
    dx: (size - sheet.bbox.w * scale) / 2 - sheet.bbox.x * scale,
    dy: (size - sheet.bbox.h * scale) / 2 - sheet.bbox.y * scale,
    dw: sheet.cellW * scale,
    dh: sheet.cellH * scale,
  };
}

/** Source ray sets, read from the FLA XML (twips / 20 = px). */
export const RAY_SETS = Object.freeze({
  // level_up_rays.fla raysThickSlowAnim: radius 5425 twips (271 px), gradient
  // matrix a=0.3344 (274 px), stops 0.66 / 0.32 at 0.31 / 0; raysThickSlow
  // turns it 59.5 degrees over 178 frames. QuestConversationUI scales it 0.3.
  quest: Object.freeze({
    radius: 271.25 * 0.3,
    stops: Object.freeze([[0, 0.66], [0.31, 0.32], [1, 0]]),
    loopFrames: 179,
  }),
  // pet_rock_rays.fla lightRayAnim: radius 1408 twips (70.4 px) in a
  // 145 x 141 document, stops 0.66 / 0; lightRays (the Pet_Rock layer)
  // turns it 59.5 degrees over 95 frames.
  vog: Object.freeze({
    radius: 70.4,
    stops: Object.freeze([[0, 0.66], [1, 0]]),
    loopFrames: 96,
  }),
});

/** pet_rock_rays.fla DOMDocument: 145 x 141, the rock and rays centred. */
export const VOG_ART_W = 145;

/** Seconds for one seamless 60 degree turn of a ray set. */
export function raySpinSeconds(kind = 'quest') {
  const set = RAY_SETS[kind] || RAY_SETS.quest;
  return Math.round((set.loopFrames / FAMILIAR_FPS) * 1000) / 1000;
}

/** The six wedge paths of a ray set, centred on (r, r) in an SVG of side 2r. */
export function rayWedgePaths(radius = 100) {
  const r = Number(radius) || 100;
  const pt = (deg) => {
    const a = (deg * Math.PI) / 180;
    return `${Math.round((r + r * Math.cos(a)) * 100) / 100} ${Math.round((r + r * Math.sin(a)) * 100) / 100}`;
  };
  const out = [];
  for (let k = 0; k < 6; k += 1) {
    const a0 = k * 60;
    out.push(`M${r} ${r}L${pt(a0)}A${r} ${r} 0 0 1 ${pt(a0 + 30)}Z`);
  }
  return out;
}

/** Inline SVG markup for a ray set at `radius` px (white radial fill). */
export function raysSvg(kind = 'quest', radius = RAY_SETS[kind]?.radius || 80, id = `fam-rays-${kind}`) {
  const set = RAY_SETS[kind] || RAY_SETS.quest;
  const r = Math.round(radius * 100) / 100;
  const stops = set.stops
    .map(([at, alpha]) => `<stop offset="${at}" stop-color="#fff" stop-opacity="${alpha}"/>`)
    .join('');
  const paths = rayWedgePaths(r).map((d) => `<path d="${d}"/>`).join('');
  return `<svg class="fam-rays-svg" viewBox="0 0 ${2 * r} ${2 * r}" width="${2 * r}" height="${2 * r}" aria-hidden="true">` +
    `<defs><radialGradient id="${id}" cx="${r}" cy="${r}" r="${r}" gradientUnits="userSpaceOnUse">${stops}</radialGradient></defs>` +
    `<g fill="url(#${id})">${paths}</g></svg>`;
}

/** LayoutModel.as 37: familiar_dialog_min_w (the CONVERSATION panel's width floor). */
export const FAMILIAR_DIALOG_MIN_W = 330;

/**
 * Which look the shared quest card takes.
 * `familiar`: a Magic Rock quest offer (its own offers, story offers from the
 *   quest log): QuestConversationUI, the rock beside a dark bubble.
 * `conversation`: any other Magic Rock line (familiar_send_alert, a quest
 *   room's familiar talk, instances_exit_familiar): the FamiliarDialog
 *   CONVERSATION panel, ChoicesDialog FAM_CONVERSATION (G225). No rock: the
 *   2012 familiar talks from a dark panel grown out of the header.
 * `vog`: a tutorial voice-of-rock overlay (inc_announcements.js bubble_familiar).
 * Anything else keeps the plain card (prompts_add lines say look: 'plain').
 */
export function familiarLook({ look = '', kicker = '', mode = '', offer = false } = {}) {
  if (['vog', 'familiar', 'plain', 'conversation'].includes(look)) return look;
  if (mode === 'offer' || offer === true) return 'familiar';
  if (String(kicker).trim() === 'Magic Rock') return 'conversation';
  return 'plain';
}

/**
 * The location viewport inside the game root (TSMainView: loc_vp_w excludes
 * the right-hand rail, loc_vp_h the pack; the header sits above the root).
 * `railLeft` is where a visible right rail starts, 0 or less for none.
 */
export function locationViewport({ rootW = 0, rootH = 0, packH = 0, railLeft = 0 } = {}) {
  const w = Math.max(1, Math.round(railLeft > 0 && railLeft < rootW ? railLeft : rootW));
  const h = Math.max(1, Math.round(rootH - Math.max(0, packH)));
  return { x: 0, y: 0, w, h };
}

/**
 * Measure the location viewport in a modal's own box (the modal lies over the
 * game root; a .glitch-modal already stops above the pack).
 */
export function measureLocationViewport(modal) {
  const box = modal?.getBoundingClientRect?.();
  if (typeof document === 'undefined' || !box || !box.width) {
    return locationViewport({ rootW: modal?.clientWidth || 800, rootH: modal?.clientHeight || 600 });
  }
  const pack = document.getElementById('pack-bar');
  const rail = document.getElementById('play-context');
  const packRect = pack && pack.offsetParent !== null ? pack.getBoundingClientRect() : null;
  const railRect = rail && rail.offsetParent !== null ? rail.getBoundingClientRect() : null;
  return locationViewport({
    rootW: box.width,
    rootH: box.height,
    packH: packRect ? box.bottom - packRect.top : 0,
    railLeft: railRect ? railRect.left - box.left : 0,
  });
}

/** QuestConversationUI.as 86: the header of an offer card. kicker: null is a prompt with no speaker
 * (engine.prompt, a summons confirm, Set free): no heading, never the Magic Rock's. */
export function familiarCardHeading({ offer = false, kicker = '' } = {}) {
  if (offer) return 'New Quest';
  return kicker === null ? '' : String(kicker || 'Magic Rock');
}

/** Robert Penner easeOutBounce (TSTweener 'easeOutBounce'), t in [0, 1]. */
export function easeOutBounce(t) {
  const x = Math.max(0, Math.min(1, Number(t) || 0));
  const n = 7.5625;
  const d = 2.75;
  if (x < 1 / d) return n * x * x;
  if (x < 2 / d) {
    const y = x - 1.5 / d;
    return n * y * y + 0.75;
  }
  if (x < 2.5 / d) {
    const y = x - 2.25 / d;
    return n * y * y + 0.9375;
  }
  const y = x - 2.625 / d;
  return n * y * y + 0.984375;
}

/** AchievementView.as 466-480, 552: the drop timings and the bubble text. */
export const ACHIEVEMENT_DROP = Object.freeze({ delayMs: 1000, durationMs: 1000, bubbleAfterMs: 400 });

export function achievementBubbleText({ status = '', name = '' } = {}) {
  // inc_achievements.js 310-311: status_text, or 'You got the <name> badge!'.
  const line = String(status || '').trim() || (name ? `You got the ${name} badge!` : '');
  return { head: 'New Achievement!', line };
}

/**
 * FamiliarDialog SKILL_LEARNED model (FamiliarDialog.as 139-205, 353-439):
 * 2 columns, 3 past 8 skills (BREAK_COUNT), labels cut at 15 characters in 3
 * columns (StringUtil.truncate: 12 characters and '...').
 */
export const SKILL_BREAK_COUNT = 8;
export const SKILL_LABEL_MAX = 15;

export function skillLearnedModel({ classTsid = '', name = '', learned = '', next = [], paused = [] } = {}) {
  const usable = (rows) => (Array.isArray(rows) ? rows : []).filter((s) => s && s.classTsid && s.classTsid !== classTsid);
  // Austin 2026-11-01: skills started and paused come first, under their own heading, then
  // the usual list (without them). The client listed learnable skills only.
  const resumeRows = usable(paused);
  const resumeIds = new Set(resumeRows.map((s) => s.classTsid));
  const list = usable(next).filter((s) => !resumeIds.has(s.classTsid));
  const colsFor = (rows) => (rows.length > SKILL_BREAK_COUNT ? 3 : 2);
  const rowsFor = (rows, cols) => rows.map((s) => ({
    classTsid: s.classTsid,
    name: String(s.name || s.classTsid),
    label: cols === 3 ? truncateLabel(s.name || s.classTsid, SKILL_LABEL_MAX) : String(s.name || s.classTsid),
    ...(s.left ? { left: String(s.left) } : {}),
  }));
  const cols = colsFor(list);
  const resumeCols = colsFor(resumeRows);
  return {
    classTsid,
    header: 'Woohoo! New skill learned...',
    name: String(name || classTsid),
    learned: String(learned || ''),
    resumeLabel: 'Pick up where you left off',
    resumeCols,
    resume: rowsFor(resumeRows, resumeCols),
    chooseLabel: 'Choose a Skill to Learn Next',
    // The client's link opened the web skill tree in a new window; here it
    // opens the Skills panel, so the "(opens in new window)" note is dropped.
    treeLabel: 'View Full Skill Tree',
    cols,
    skills: rowsFor(list, cols),
  };
}

/** StringUtil.truncate: past `max`, the first max - 3 characters and '...'. */
export function truncateLabel(text, max = SKILL_LABEL_MAX) {
  const s = String(text || '');
  return s.length > max ? `${s.slice(0, max - 3)}...` : s;
}

/** CC0 skill picture for a skill class (imagination card art layers). */
export function skillArtFor(classTsid, layers = []) {
  const family = String(classTsid || '').replace(/_\d+$/, '').replace(/_/g, '');
  const name = `art_skill_${family}`;
  return layers.includes(name) ? `assets/imagination/cards/${name}.svg` : 'assets/imagination/cards/art_brain.svg';
}

/** Activity line for a finished skill (inc_skills.js 1442-1444). */
export function skillLearnedActivity(name, learned = '', { offline = false } = {}) {
  const lead = offline ? `While you were away, you finished learning ${name}.` : `You finished learning ${name}.`;
  return learned ? `${lead} ${learned}` : lead;
}

/* ------------------------------------------------------------------ DOM */

const rocks = new Set();
let rockTimer = 0;

function tickRocks() {
  for (const rock of rocks) {
    if (!rock.el.isConnected) {
      rocks.delete(rock);
      continue;
    }
    // Only advance rocks that are on screen (hidden dialogs keep their frame).
    // Check hidden ancestors before offsetParent to avoid forcing synchronous layout at 30 Hz.
    if (rock.el.hidden || rock.el.closest?.('[hidden]') || rock.el.offsetParent === null) continue;
    rock.frame = (rock.frame + 1) % (PET_ROCK_SHEETS[rock.state] || PET_ROCK_SHEETS.idle).frames;
    paintRock(rock);
  }
  if (!rocks.size) {
    clearInterval(rockTimer);
    rockTimer = 0;
  }
}

/**
 * Draw the rock's frame on its canvas, one canvas px a screen px. #2340: it was a CSS background moved a
 * cell at a time, and a cell is 90.98 px wide in the 80 px rock: Firefox rounds such a step to whole
 * screen px, so at most zoom levels the rock shook a pixel sideways a few times a second.
 */
function paintRock(rock) {
  const { canvas, size } = rock;
  const img = sheetImage(rock.state);
  const g = canvas.getContext?.('2d');
  if (!g || !img?.complete || !img.naturalWidth) return;
  const px = Math.max(1, Math.round(size * (globalThis.devicePixelRatio || 1)));
  if (canvas.width !== px) canvas.width = canvas.height = px;
  const f = petRockFrame(rock.frame, size, rock.state);
  const from = img.naturalWidth / (PET_ROCK_SHEETS[rock.state] || PET_ROCK_SHEETS.idle).sheetW;
  const to = px / size;
  g.imageSmoothingQuality = 'high';
  g.clearRect(0, 0, px, px);
  g.drawImage(img, f.sx * from, f.sy * from, f.sw * from, f.sh * from, f.dx * to, f.dy * to, f.dw * to, f.dh * to);
}

/**
 * Turn `el` into an animated pet_rock (idle by default) fitted in `size` px.
 * Calling it again resizes the same rock. Returns the element.
 */
export function mountPetRock(el, { size = QUEST_ROCK_WH, state = 'idle' } = {}) {
  if (!el) return el;
  let rock = [...rocks].find((r) => r.el === el);
  if (!rock) {
    const canvas = el.querySelector(':scope > canvas') || document.createElement('canvas');
    canvas.style.cssText = 'display:block;width:100%;height:100%';
    el.append(canvas);
    rock = { el, canvas, frame: 0, size, state };
    rocks.add(rock);
  }
  rock.size = size;
  rock.state = state;
  el.classList.add('pet-rock');
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  paintRock(rock);
  decodePetRockSheet(state).then(() => paintRock(rock));
  if (!rockTimer && typeof setInterval === 'function') rockTimer = setInterval(tickRocks, 1000 / FAMILIAR_FPS);
  return el;
}

/** One Image per sheet, kept so a later decode() is a quick check. */
const sheetImages = new Map();

function sheetImage(state) {
  if (typeof Image !== 'function') return null;
  const sheet = PET_ROCK_SHEETS[state] || PET_ROCK_SHEETS.idle;
  const url = keyedArt(sheet.hires || sheet.src);
  let img = sheetImages.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    sheetImages.set(url, img);
  }
  return img;
}

/**
 * Decode the rock's sheet (the 3x one is 2088 x 2907) before it is drawn:
 * Chrome paints a card first and the big sheet (and the glow around it)
 * a beat later otherwise. Asked again on each card, as the browser drops
 * decoded pictures that are off screen. Resolves when ready (never rejects).
 */
export function decodePetRockSheet(state = 'idle') {
  const img = sheetImage(state);
  return typeof img?.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
}

/** The longest a rock card waits for its sheet before it shows anyway. */
export const ROCK_SHEET_WAIT_MS = 600;
const rockHolds = new WeakMap();

/**
 * Keep a card that is opening out of sight (data-rock-wait, opacity 0, so
 * focus and clicks still work) until the rock's sheet is decoded, so the
 * rock and its glow arrive with the card. `decode` and `setTimer` are for tests.
 */
export function holdForRockSheet(modal, { decode = decodePetRockSheet, setTimer = setTimeout, maxMs = ROCK_SHEET_WAIT_MS } = {}) {
  if (!modal?.dataset) return;
  const token = (rockHolds.get(modal) || 0) + 1;
  rockHolds.set(modal, token);
  modal.dataset.rockWait = 'true';
  const release = () => {
    if (rockHolds.get(modal) === token) delete modal.dataset.rockWait;
  };
  Promise.resolve(decode()).then(release, release);
  if (typeof setTimer === 'function') setTimer(release, maxMs);
}

/**
 * The rock (with optional rays) as one block: `.fam-rock` > `.fam-rays` +
 * `.pet-rock`. Built once per host; `rays` toggles the ray set.
 */
export function ensureFamiliarRock(host, { size = QUEST_ROCK_WH, rays = 'quest', raysRadius } = {}) {
  if (!host || typeof document === 'undefined') return null;
  let wrap = host.querySelector(':scope > .fam-rock');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.className = 'fam-rock';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<div class="fam-rays"></div><div class="fam-rock-art"></div>';
    host.prepend(wrap);
  }
  const art = wrap.querySelector('.fam-rock-art');
  mountPetRock(art, { size });
  wrap.style.setProperty('--fam-rock-size', `${size}px`);
  const raysEl = wrap.querySelector('.fam-rays');
  const kind = rays === 'vog' ? 'vog' : 'quest';
  const radius = raysRadius || RAY_SETS[kind].radius;
  const key = `${kind}:${Math.round(radius)}`;
  if (raysEl.dataset.key !== key) {
    raysEl.innerHTML = raysSvg(kind, radius, `fam-rays-${kind}-${Math.round(radius)}`);
    raysEl.dataset.key = key;
    raysEl.style.setProperty('--fam-ray-spin', `${raySpinSeconds(kind)}s`);
    raysEl.style.width = raysEl.style.height = `${Math.round(radius * 2)}px`;
  }
  return wrap;
}

/**
 * Voice-of-rock geometry in a location viewport (inc_announcements.js 189-218:
 * the art at x 50%, y 15%, sized 40% of the smaller side; the bubble at top_y
 * 25% under an 18 x 12 px pointer). Coordinates are in the viewport's parent.
 */
export function vogLayout(vp = { x: 0, y: 0, w: 800, h: 600 }) {
  const box = 0.4 * Math.min(vp.w, vp.h);
  const scale = box / VOG_ART_W;
  const top = Math.round(vp.y + 0.25 * vp.h + 12);
  return {
    scale,
    rockSize: Math.round(PET_ROCK_SHEETS.idle.bbox.h * scale),
    raysRadius: RAY_SETS.vog.radius * scale,
    centerX: Math.round(vp.x + vp.w / 2),
    top,
    // The rock's centre (15%) relative to the card's top.
    rockDy: Math.round(vp.y + 0.15 * vp.h) - top,
    maxW: Math.max(120, Math.round(vp.w - 24)),
  };
}

/**
 * PURE (#778, Android 360x629): where an offer card opened in the Quests sheet stands on a phone, and
 * how tall it may be. Glitch put it at the list's top + 10 (QuestsDialog.as 231-233), in a dialog at
 * least 400 px tall; a phone's sheet is shorter, and the card ran past the screen with its accept
 * button out of reach. `top` the spot's top, `height` the card's whole height, `roomTop` and
 * `roomBottom` the room it keeps to (all in the modal's px). The card rises until its foot fits, but
 * not above the room's top (nor above the spot, when the spot is higher); what still does not fit
 * scrolls (style.css: the words scroll, the heading and the buttons stay). Returns { top, maxH }.
 */
export function logCardFit({ top, height, roomTop, roomBottom }) {
  const t0 = Number(top) || 0;
  const bottom = Number(roomBottom) || 0;
  const highest = Math.min(Number(roomTop) || 0, t0);
  const t = Math.round(Math.max(highest, Math.min(t0, bottom - (Number(height) || 0))));
  return { top: t, maxH: Math.max(0, Math.round(bottom - t)) };
}

/**
 * Dress a `.quest-dialogue` modal for a look: sets data-look / data-urgent,
 * builds the rock (and its rays) when the look needs one, places the voice
 * overlay and the conversation panel in the location viewport, and grows the
 * conversation panel out of the header centre when it opens (`grow`).
 * `at` ({ x, y } in the modal) pins an offer card inside the Quests dialog
 * (QuestsDialog.as onToastStarted 229-231: x 10, list top + 10), with no rays.
 */
export function applyFamiliarLook(modal, { look = 'plain', urgent = false, width = 0, grow = false, at = null } = {}) {
  if (!modal) return;
  const was = modal.dataset.look;
  modal.dataset.look = look;
  modal.dataset.urgent = urgent && !at ? 'true' : 'false';
  modal.dataset.inLog = at ? 'true' : 'false';
  const card = modal.querySelector('.quest-dialogue-card');
  if (!card) return;
  // Austin 2026-11-13: the rock's glow popped in after the card; an opening rock card waits for the sheet.
  if ((look === 'familiar' || look === 'vog') && (grow || was !== look)) holdForRockSheet(modal);
  if (look === 'familiar') {
    ensureFamiliarRock(card, { size: QUEST_ROCK_WH, rays: 'quest' });
    if (at) {
      card.style.setProperty('--fam-log-x', `${Math.round(at.x)}px`);
      card.style.setProperty('--fam-log-y', `${Math.round(at.y)}px`);
    }
  } else if (look === 'vog') {
    const lay = vogLayout(measureLocationViewport(modal));
    ensureFamiliarRock(card, { size: lay.rockSize, rays: 'vog', raysRadius: lay.raysRadius });
    card.style.setProperty('--vog-w', `${width || 500}px`);
    card.style.setProperty('--vog-x', `${lay.centerX}px`);
    card.style.setProperty('--vog-top', `${lay.top}px`);
    card.style.setProperty('--vog-max-w', `${lay.maxW}px`);
    card.style.setProperty('--vog-dy', `${lay.rockDy}px`);
  } else if (look === 'conversation') {
    // FamiliarDialog._place 500-509: centred in the location viewport, header + 30.
    const vp = measureLocationViewport(modal);
    card.style.setProperty('--fam-vp-cx', `${Math.round(vp.x + vp.w / 2)}px`);
    card.style.setProperty('--fam-vp-w', `${vp.w}px`);
    if (grow || was !== 'conversation') {
      // FamiliarDialog.start 330-343: scale 0.02 at the header centre, 0.3 s easeInCubic.
      card.classList.remove('fam-grow');
      void card.offsetWidth;
      card.classList.add('fam-grow');
    }
  }
}

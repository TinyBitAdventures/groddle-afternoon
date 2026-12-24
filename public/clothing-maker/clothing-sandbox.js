/**
 * Clothing Sandbox interactive studio controller (public/clothing-maker/).
 * Loads the real Glitch vector avatar compositor (../js/avatar-compositor.js),
 * lets players copy BYO-AI prompts, upload PNG/SVG/WebP or paste raw SVG,
 * clean solid backgrounds, live-fit on an animated Glitchen, and save/export packs.
 */

import { ANIMS } from '../js/avatar-anims.js?v=88190182';
import { drawListFor, loadCatalog, paintItems, paintPreview, prepareIdle, prepareLook } from '../js/avatar-compositor.js?v=ce07d837';
import { createClaudePanel } from './claude-panel.js?v=9c76c9c0';
import { OUTFIT_SLOTS } from '../js/outfit-svg.js?v=e56e86aa';
import { createReskinPanel } from './reskin-panel.js?v=c9b87d9f';
import { defaultVectorFields, randomVectorFields, resolveLook } from '../js/avatar-looks.js?v=6dbb14ca';
import { drawListBounds, sleeveHidesBracelet } from '../js/avatar-rig.js?v=e0a74256';
import { createMinnAccountCore } from '../js/minn-account-core.js?v=f02cf547';
import {
  DEFAULT_CLEAN,
  DEFAULT_FIT,
  SANDBOX_SLOTS,
  SANDBOX_STORAGE_KEY,
  applyCustomArticlesToLook,
  buildAiDesignPrompt,
  buildCustomArticle,
  cleanImagePixels,
  isSafeImageDataUrl,
  normalizeClean,
  normalizeFit,
  parseDesignPack,
  sandboxSlot,
  sanitizePastedSvg,
  serializeDesignPack,
} from '../js/clothing-sandbox.js?v=a0254305';

const AVATAR_DIR = '../assets/avatar/';
const SOLO_APPEARANCE_KEY = 'groddle.avatar.appearance.v1';

const ANIM_SEQUENCES = Object.freeze({
  idle4: ANIMS.idle4,
  walk2x: ANIMS.walk2x,
  jump: [...ANIMS.jumpOver_lift, ...ANIMS.jumpOver_fall, ...ANIMS.jumpOver_land],
  climb: ANIMS.climb,
  sit_chair: ANIMS.sit_chair,
  happy: ANIMS.happy,
  surprise: ANIMS.surprise,
  angry: ANIMS.angry,
});

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

const state = {
  catalog: null,
  myFields: null,
  myLabel: 'Default Glitchen',
  activeFields: null,
  activePrep: null,
  prepSeq: 0,
  articleRev: 0,

  // Stage controls
  anim: 'idle4',
  animIndex: 0,
  lastFrameTs: 0,
  playing: true,
  flipAvatar: false,
  zoom: 1.0,
  backdrop: 'meadow',
  clearUnder: true,
  showGuide: false,

  // Prompt controls
  slot: 'dress',
  idea: '',
  promptMode: 'image',
  promptView: 'side',
  promptBg: 'white',

  // Active editor garment
  editingId: null,
  garmentName: '',
  sideRawDataUrl: null,
  backRawDataUrl: null,
  sideCanvas: null,
  backCanvas: null,
  fit: { ...DEFAULT_FIT },
  clean: { ...DEFAULT_CLEAN },

  // Closet items persisted in localStorage
  closet: [],
  // Map<closetId, { sideCanvas, backCanvas }>
  closetCanvases: new Map(),

  // #1683: which editor drew last ('real' piece or 'draw'), for the slot both may fill
  lastEdited: 'real',
};

let reskin = null;
let claude = null;

/* ------------------------------------------------------------------ */
/* Image & SVG helpers                                                */
/* ------------------------------------------------------------------ */

function loadDataUrlImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = dataUrl;
  });
}

function svgToDataUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function processRawDataUrl(dataUrl, cleanOpts, slotId) {
  if (!dataUrl) return null;
  const img = await loadDataUrlImage(dataUrl);
  const maxDim = 512;
  const natW = Math.max(1, img.naturalWidth || img.width || 512);
  const natH = Math.max(1, img.naturalHeight || img.height || 512);
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  sctx.clearRect(0, 0, w, h);
  sctx.drawImage(img, 0, 0, w, h);

  const imgData = sctx.getImageData(0, 0, w, h);
  const cleaned = cleanImagePixels(imgData.data, w, h, { ...cleanOpts, clearHoles: sandboxSlot(slotId).clearHoles === true });

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cleaned.width;
  outCanvas.height = cleaned.height;
  const octx = outCanvas.getContext('2d', { willReadFrequently: true });
  octx.putImageData(new ImageData(cleaned.data, cleaned.width, cleaned.height), 0, 0);
  return outCanvas;
}

/**
 * AI image tools hand back big files (Gemini: a 2048 x 2048 PNG, over the 2.5 MB a design may keep, #1683
 * follow-up 2026-12-21). A picture is drawn at most 512 px here, so anything larger than PICTURE_KEEP_PX is
 * shrunk to that before it is checked and kept: PNG, or WebP when a PNG would still be too big.
 */
const PICTURE_KEEP_PX = 1024;
const PICTURE_KEEP_BYTES = 2_400_000;
async function fitPictureDataUrl(dataUrl) {
  if (!/^data:image\/(?:png|webp|jpeg|jpg);/i.test(dataUrl)) return dataUrl;
  let img;
  try {
    img = await loadDataUrlImage(dataUrl);
  } catch {
    return dataUrl;
  }
  const w0 = img.naturalWidth || img.width;
  const h0 = img.naturalHeight || img.height;
  if (Math.max(w0, h0) <= PICTURE_KEEP_PX && dataUrl.length <= PICTURE_KEEP_BYTES) return dataUrl;
  const k = Math.min(1, PICTURE_KEEP_PX / Math.max(1, w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * k));
  c.height = Math.max(1, Math.round(h0 * k));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  const png = c.toDataURL('image/png');
  return png.length <= PICTURE_KEEP_BYTES ? png : c.toDataURL('image/webp', 0.92);
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

/* ------------------------------------------------------------------ */
/* Base Glitchen Look Loading (read-only online peek -> solo -> default) */
/* ------------------------------------------------------------------ */

function extractVectorFields(raw) {
  if (!raw) return null;
  let obj = raw;
  if (typeof obj === 'string') {
    try { obj = JSON.parse(obj); } catch { return null; }
  }
  if (obj?.vector && typeof obj.vector === 'object') return obj.vector;
  if (obj?.outfit && typeof obj.outfit === 'object') return obj;
  return null;
}

async function detectPlayerLook(catalog) {
  const pill = $('#glitchen-source-pill');
  // 1. Try read-only peek of signed-in online character
  try {
    const account = createMinnAccountCore({ baseUri: new URL('../', document.baseURI).href });
    const sess = await account.session();
    if (sess?.minn && sess?.signedIn) {
      const save = await account.multiplayerSave({ peek: true }).catch(() => null);
      const rawApp = save?.data?.entries?.appearance ?? save?.data?.appearance;
      const fields = extractVectorFields(rawApp);
      const name = sess.player?.name || 'Online Player';
      if (fields) {
        state.myFields = fields;
        state.myLabel = `Online Glitchen: ${name}`;
        if (pill) pill.textContent = state.myLabel;
        return;
      }
      state.myLabel = `Signed in as ${name} (Default Glitchen)`;
    }
  } catch {
    // Plain static server or offline: fall through cleanly.
  }

  // 2. Try local solo appearance in browser storage (read-only)
  try {
    const soloRaw = localStorage.getItem(SOLO_APPEARANCE_KEY);
    const fields = extractVectorFields(soloRaw);
    if (fields) {
      state.myFields = fields;
      state.myLabel = 'Local Solo Glitchen';
      if (pill) pill.textContent = state.myLabel;
      return;
    }
  } catch {
    // Ignore storage access errors.
  }

  // 3. Fallback to catalog default Glitchen
  state.myFields = defaultVectorFields(catalog);
  if (pill) pill.textContent = state.myLabel;
}

/* ------------------------------------------------------------------ */
/* Live Compositor Rebuild & Animation Loop                           */
/* ------------------------------------------------------------------ */

function collectWornCustomEntries() {
  const bySlot = new Map();

  // First add worn closet items
  for (const item of state.closet) {
    if (!item.worn) continue;
    if (item.kind === 'reskin') {
      const entry = reskin?.entryFor(item);
      if (entry) bySlot.set(item.slot, { label: item.name, article: entry.article });
      continue;
    }
    if (item.kind === 'drawn') {
      if (claude) bySlot.set(item.slot, claude.entryFor(item));
      continue;
    }
    const canvases = state.closetCanvases.get(item.id);
    if (!canvases?.sideCanvas) continue;
    const rev = ++state.articleRev;
    bySlot.set(item.slot, {
      label: item.name,
      article: buildCustomArticle({
        id: `${item.id}_r${rev}`,
        slot: item.slot,
        sideImage: canvases.sideCanvas,
        backImage: canvases.backCanvas || null,
        fit: item.fit,
      }),
    });
  }

  // #1683: the real-piece design being made overrides its slot (unless the picture editor was used last)
  const realDraft = reskin?.draftEntry();
  if (realDraft && state.lastEdited === 'real') bySlot.set(realDraft.article.type, realDraft);

  // Active editor garment overrides its slot live
  if (state.sideCanvas && !(realDraft && state.lastEdited === 'real' && state.slot === realDraft.article.type)) {
    const rev = ++state.articleRev;
    const slotMeta = sandboxSlot(state.slot);
    bySlot.set(state.slot, {
      label: state.garmentName.trim() || `Draft ${slotMeta.shortLabel}`,
      article: buildCustomArticle({
        id: `live_r${rev}`,
        slot: state.slot,
        sideImage: state.sideCanvas,
        backImage: state.backCanvas || null,
        fit: state.fit,
      }),
    });
  }

  return Array.from(bySlot.values());
}

async function rebuildAvatar() {
  if (!state.catalog || !state.activeFields) return;
  const seq = ++state.prepSeq;
  setStageStatus('Updating...');

  const baseLook = resolveLook(state.activeFields, state.catalog);
  await reskin?.ensure([...state.closet.filter((c) => c.worn && c.kind === 'reskin'), reskin.draftRecord()]);
  if (seq !== state.prepSeq) return;
  const wornEntries = collectWornCustomEntries();
  const { look, customArticles } = applyCustomArticlesToLook(
    baseLook,
    wornEntries.map((w) => w.article),
    { clearConflicts: state.clearUnder },
  );

  try {
    const prep = await prepareLook(look, AVATAR_DIR, { customArticles });
    await prepareIdle(prep);
    if (seq !== state.prepSeq) return;
    state.activePrep = prep;
    renderWornPills(wornEntries);
    setStageStatus(sleeveHidesBracelet(prep.look) ? 'Your sleeves cover the bracelet' : wornEntries.length ? `Wearing ${wornEntries.length} custom` : 'Base Glitchen');
    drawCurrentFrame();
  } catch (err) {
    if (seq !== state.prepSeq) return;
    setStageStatus(`Error: ${err?.message || 'Could not render'}`);
  }
}

function setStageStatus(text) {
  const el = $('#stage-status');
  if (el) el.textContent = text;
}

function renderWornPills(wornEntries) {
  const bar = $('#stage-worn-bar');
  if (!bar) return;
  bar.textContent = '';
  for (const w of wornEntries) {
    const pill = document.createElement('span');
    pill.className = 'worn-pill';
    const slotLabel = OUTFIT_SLOTS[w.article.type]?.label || sandboxSlot(w.article.type).shortLabel;
    pill.textContent = `${slotLabel}: ${w.label}`;
    bar.appendChild(pill);
  }
}

function currentSwfFrame() {
  const seq = ANIM_SEQUENCES[state.anim] || ANIM_SEQUENCES.idle4;
  return seq[state.animIndex % seq.length] ?? 801;
}

function drawAvatarToCanvas(canvas, prep, swfFrame, { zoom = 1.0, flip = false, showGuideSlot = null, fillBackdrop = null } = {}) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);

  if (fillBackdrop) {
    ctx.fillStyle = fillBackdrop;
    ctx.fillRect(0, 0, w, h);
  }

  const standItems = drawListFor(prep, 801);
  const standBounds = drawListBounds(standItems, prep.shapeOf) || [-42, -125, 42, 4];
  const baseW = Math.max(40, standBounds[2] - standBounds[0]);
  const baseH = Math.max(60, standBounds[3] - standBounds[1]);
  const pad = Math.round(Math.min(w, h) * 0.14);
  const fitScale = Math.min((w - pad * 2) / baseW, (h - pad * 2) / baseH);
  const s = fitScale * zoom;

  const midX = (standBounds[0] + standBounds[2]) / 2;
  const tx = w / 2 - midX * s * (flip ? -1 : 1);
  const ty = h - Math.round(h * 0.16) - standBounds[3] * s;

  // Soft ground shadow under feet
  if (!fillBackdrop || fillBackdrop !== 'none') {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.beginPath();
    ctx.ellipse(w / 2, h - Math.round(h * 0.16) + 2, Math.max(18, 28 * s), Math.max(5, 6 * s), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const items = drawListFor(prep, swfFrame);
  paintItems(ctx, items, prep.sources, [flip ? -s : s, 0, 0, s, tx, ty]);

  // Optional dashed guide box for current slot
  if (showGuideSlot) {
    const slot = sandboxSlot(showGuideSlot);
    const [gx0, gy0, gx1, gy1] = slot.guideViewBox;
    // Approximate anchor offset for hat/torso/shoes in standing pose 801
    const yShift = slot.id === 'hat' ? -68 : slot.id === 'shoes' ? -6 : slot.id === 'bracelet' ? 10 : -26;
    const xShift = slot.id === 'bracelet' ? -12 : 0;
    const x0 = tx + (flip ? -gx1 - xShift : gx0 + xShift) * s;
    const x1 = tx + (flip ? -gx0 - xShift : gx1 + xShift) * s;
    const y0 = ty + (gy0 + yShift) * s;
    const y1 = ty + (gy1 + yShift) * s;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.strokeStyle = '#ff3b7f';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(Math.min(x0, x1), y0, Math.abs(x1 - x0), y1 - y0);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 59, 127, 0.88)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText(`${slot.shortLabel} guide`, Math.min(x0, x1), Math.max(16, y0 - 6));
    ctx.restore();
  }
}

function drawCurrentFrame() {
  const canvas = $('#stage-canvas');
  if (!canvas || !state.activePrep) return;
  drawAvatarToCanvas(canvas, state.activePrep, currentSwfFrame(), {
    zoom: state.zoom,
    flip: state.flipAvatar,
    showGuideSlot: state.showGuide ? state.slot : null,
  });
}

function tickAnimation(ts) {
  if (state.playing && state.activePrep) {
    if (!state.lastFrameTs) state.lastFrameTs = ts;
    const elapsed = ts - state.lastFrameTs;
    if (elapsed >= 33) {
      const steps = Math.max(1, Math.floor(elapsed / 33));
      state.animIndex = (state.animIndex + steps) % (ANIM_SEQUENCES[state.anim]?.length || 1);
      state.lastFrameTs = ts;
      drawCurrentFrame();
    }
  } else {
    state.lastFrameTs = ts;
  }
  requestAnimationFrame(tickAnimation);
}

/* ------------------------------------------------------------------ */
/* Prompt & Silhouette Guide PNG                                      */
/* ------------------------------------------------------------------ */

function refreshPromptUi() {
  const slot = sandboxSlot(state.slot);
  const sizeHint = $('#slot-size-hint');
  if (sizeHint) sizeHint.textContent = `Recommended: ${slot.recommendedSize}`;

  const activeLabel = $('#active-slot-label');
  if (activeLabel) activeLabel.textContent = slot.label;

  const backNote = $('#back-view-note');
  if (backNote) backNote.textContent = slot.backOnlyWhenDrawn ? 'Used when climbing; only for a strap or anything else behind the head' : 'Used when climbing; mirrors Side if empty';

  const hairWrap = $('#wrap-allows-hair');
  if (hairWrap) hairWrap.hidden = slot.id !== 'hat';

  const bgGroup = $('#prompt-bg-group');
  if (bgGroup) bgGroup.hidden = state.promptMode === 'svg';

  const out = $('#prompt-output');
  if (out) {
    out.value = buildAiDesignPrompt({
      slot: state.slot,
      idea: state.idea,
      mode: state.promptMode,
      bgColor: state.promptBg,
      view: state.promptView,
    });
  }

  for (const btn of $$('.slot-btn')) {
    btn.classList.toggle('is-active', btn.dataset.slot === state.slot);
  }
}

/** Every drawn shape of a draw list, groups and masks opened up (for one article's bounds). */
function leafItems(items, out = []) {
  for (const it of items || []) {
    if (it.items) leafItems(it.items, out);
    else if (it.src !== undefined) out.push(it);
  }
  return out;
}

/**
 * The guide picture for AI tools (#1683 follow-up, Austin 2026-12-21: "explain the different angles"): the
 * Glitchen wearing a real Glitch piece of the slot from the side (as players see it) and from the back (as
 * it climbs), with a dashed box around where that piece really is, so the AI can copy angle and size.
 */
async function downloadSilhouetteGuidePng() {
  if (!state.catalog || !state.activeFields) return;
  const slot = sandboxSlot(state.slot);
  const example = slot.example;
  const fields = { ...state.activeFields, outfit: { ...(state.activeFields.outfit || {}), [slot.id]: example } };
  if (slot.id === 'dress') Object.assign(fields.outfit, { shirt: 'none', pants: 'none', skirt: 'none' });
  if (slot.id === 'skirt') fields.outfit.dress = 'none';
  if (slot.id === 'bracelet') Object.assign(fields.outfit, { coat: 'none', shirt: 'classic_undershirt', dress: 'none' }); // no sleeve over it
  const look = resolveLook(fields, state.catalog);
  const prep = await prepareLook(look, AVATAR_DIR);
  await prepareIdle(prep);
  const label = state.catalog.types?.[slot.id]?.find((i) => i.name === example)?.label || example;

  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 600;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  const stand = drawListBounds(drawListFor(prep, 801), prep.shapeOf) || [-42, -125, 42, 4];
  const scale = 430 / (stand[3] - stand[1]);
  const panels = [
    { frame: 801, x: 256, title: 'Side view: the front points RIGHT' },
    { frame: ANIM_SEQUENCES.climb[0], x: 768, title: 'Back view: seen from behind (climbing)' },
  ];
  for (const p of panels) {
    const items = drawListFor(prep, p.frame);
    const b = drawListBounds(items, prep.shapeOf) || stand;
    const tx = p.x - ((b[0] + b[2]) / 2) * scale;
    const ty = 560 - b[3] * scale;
    paintItems(ctx, items, prep.sources, [scale, 0, 0, scale, tx, ty]);
    const own = drawListBounds(leafItems(items).filter((it) => it.src === example), prep.shapeOf);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (own) {
      ctx.strokeStyle = '#ff2d95';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.strokeRect(tx + own[0] * scale - 6, ty + own[1] * scale - 6, (own[2] - own[0]) * scale + 12, (own[3] - own[1]) * scale + 12);
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.title, p.x, 82);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`Groddle guide: ${slot.id === 'glasses' ? "the game's own glasses" : `a real Glitch ${slot.shortLabel.toLowerCase()}`} (${label}) in the pink box`, 24, 38);
  ctx.strokeStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(512, 100);
  ctx.lineTo(512, 580);
  ctx.stroke();

  const a = document.createElement('a');
  a.href = c.toDataURL('image/png');
  a.download = `groddle-guide-${slot.id}.png`;
  a.click();
}

function snapStagePng() {
  if (!state.activePrep) return;
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 768;
  drawAvatarToCanvas(c, state.activePrep, currentSwfFrame(), {
    zoom: state.zoom,
    flip: state.flipAvatar,
    showGuideSlot: null,
  });
  const a = document.createElement('a');
  a.href = c.toDataURL('image/png');
  a.download = `groddle-custom-outfit-${state.slot}.png`;
  a.click();
}

/* ------------------------------------------------------------------ */
/* Upload, Paste SVG & Live Re-cleaning                               */
/* ------------------------------------------------------------------ */

function updateDropzonePreview(id, canvas, placeholder) {
  const box = $(id);
  if (!box) return;
  box.textContent = '';
  if (!canvas) {
    box.textContent = placeholder;
    return;
  }
  const img = document.createElement('img');
  img.src = canvas.toDataURL('image/png');
  img.alt = 'Garment preview';
  box.appendChild(img);
}

async function reprocessActiveImages() {
  try {
    state.sideCanvas = state.sideRawDataUrl
      ? await processRawDataUrl(state.sideRawDataUrl, state.clean, state.slot)
      : null;
    state.backCanvas = state.backRawDataUrl
      ? await processRawDataUrl(state.backRawDataUrl, state.clean, state.slot)
      : null;
    updateDropzonePreview('#preview-side', state.sideCanvas, 'Side');
    updateDropzonePreview('#preview-back', state.backCanvas, 'Back');
    await rebuildAvatar();
  } catch (err) {
    setFitFeedback(err?.message || 'Could not process image.');
  }
}

async function loadImageIntoSlot(dataUrl, target = 'side') {
  if (!isSafeImageDataUrl(dataUrl)) {
    setFitFeedback('Please choose a PNG, SVG, WebP, or JPG image under 2.5 MB.');
    return;
  }
  if (target === 'back') state.backRawDataUrl = dataUrl;
  else state.sideRawDataUrl = dataUrl;
  state.lastEdited = 'draw';
  setFitFeedback(target === 'back' ? 'Back view loaded! Try Climb animation to inspect.' : 'Garment loaded! Adjust fit sliders below.');
  await reprocessActiveImages();
}

function setFitFeedback(msg) {
  const el = $('#fit-feedback');
  if (el) el.textContent = msg;
}

function setClosetFeedback(msg) {
  const el = $('#closet-feedback');
  if (el) el.textContent = msg;
}

function syncFitControlsToState() {
  $('#rng-dx').value = String(state.fit.dx);
  $('#val-dx').textContent = String(state.fit.dx);
  $('#rng-dy').value = String(state.fit.dy);
  $('#val-dy').textContent = String(state.fit.dy);
  $('#rng-scale').value = String(state.fit.scale);
  $('#val-scale').textContent = `${state.fit.scale.toFixed(2)}x`;
  $('#rng-rot').value = String(state.fit.rotDeg);
  $('#val-rot').textContent = `${state.fit.rotDeg}\u00B0`;
  $('#chk-flip-x').checked = Boolean(state.fit.flipX);
  $('#chk-allows-hair').checked = Boolean(state.fit.allowsHair);
  $('#chk-remove-bg').checked = Boolean(state.clean.removeBg);
  $('#chk-trim-edges').checked = Boolean(state.clean.trim);
  $('#rng-tolerance').value = String(state.clean.tolerance);
  $('#val-tolerance').textContent = String(state.clean.tolerance);
  $('#garment-name-input').value = state.garmentName;
}

/* ------------------------------------------------------------------ */
/* Local Browser Closet & .json Pack Export / Import                  */
/* ------------------------------------------------------------------ */

function persistCloset() {
  try {
    const pack = serializeDesignPack(state.closet);
    localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(pack));
  } catch {
    setClosetFeedback('Browser storage is full. Export a .json pack or remove an older draft.');
  }
}

async function hydrateClosetFromStorage() {
  try {
    const raw = localStorage.getItem(SANDBOX_STORAGE_KEY);
    if (!raw) return;
    const parsed = parseDesignPack(raw);
    if (!parsed.ok) return;
    state.closet = parsed.items;
    await rebuildClosetCanvases();
  } catch {
    // Ignore invalid storage
  }
}

async function rebuildClosetCanvases() {
  state.closetCanvases.clear();
  for (const item of state.closet) {
    if (item.kind === 'reskin' || item.kind === 'drawn') continue;
    try {
      const sideCanvas = await processRawDataUrl(item.sideDataUrl, item.clean, item.slot);
      const backCanvas = item.backDataUrl ? await processRawDataUrl(item.backDataUrl, item.clean, item.slot) : null;
      state.closetCanvases.set(item.id, { sideCanvas, backCanvas });
    } catch {
      // Skip corrupted item
    }
  }
  renderClosetList();
}

function renderClosetList() {
  const count = $('#closet-count');
  if (count) count.textContent = String(state.closet.length);

  const list = $('#closet-list');
  if (!list) return;
  list.textContent = '';

  if (!state.closet.length) {
    const empty = document.createElement('div');
    empty.className = 'closet-empty';
    empty.textContent = 'No saved garments yet. Try a sample or upload your own design in Step 2, then click Save to My Closet.';
    list.appendChild(empty);
    return;
  }

  for (const item of state.closet) {
    const row = document.createElement('div');
    row.className = `closet-item${item.worn ? ' is-worn' : ''}`;

    const img = document.createElement('img');
    img.className = 'closet-thumb';
    if (item.kind === 'reskin' || item.kind === 'drawn') {
      img.alt = item.name;
      reskinThumb(item).then((url) => { if (url) img.src = url; });
    } else {
      const cv = state.closetCanvases.get(item.id)?.sideCanvas;
      img.src = cv ? cv.toDataURL('image/png') : item.sideDataUrl;
      img.alt = item.name;
    }

    const meta = document.createElement('div');
    meta.className = 'closet-meta';
    const title = document.createElement('strong');
    title.textContent = item.name;
    const sub = document.createElement('span');
    const kindLabel = item.kind === 'drawn' ? `${OUTFIT_SLOTS[item.slot].label}${item.outfit ? `, ${item.outfit}` : ''}` : item.kind === 'reskin' ? `Real ${item.base.replace(/_/g, ' ')}` : sandboxSlot(item.slot).label;
    sub.textContent = `${kindLabel}${item.worn ? ' · Wearing' : ''}`;
    meta.append(title, sub);

    const actions = document.createElement('div');
    actions.className = 'closet-actions';

    const wearBtn = document.createElement('button');
    wearBtn.type = 'button';
    wearBtn.className = `sb-btn sm${item.worn ? ' primary' : ''}`;
    wearBtn.textContent = item.worn ? 'Take Off' : 'Wear';
    wearBtn.addEventListener('click', () => {
      const next = !item.worn;
      // Only one saved item per slot worn at a time
      if (next) {
        for (const other of state.closet) {
          if (other.slot === item.slot) other.worn = false;
        }
      }
      item.worn = next;
      if (next) reskin?.clearDraft(item.slot);
      // If active editor is currently showing a draft in the same slot, clear draft so closet toggle is visible
      if (state.slot === item.slot && state.sideCanvas) {
        state.sideRawDataUrl = null;
        state.backRawDataUrl = null;
        state.sideCanvas = null;
        state.backCanvas = null;
        updateDropzonePreview('#preview-side', null, 'Side');
        updateDropzonePreview('#preview-back', null, 'Back');
      }
      persistCloset();
      renderClosetList();
      rebuildAvatar();
    });

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'sb-btn sm';
    editBtn.textContent = item.kind === 'reskin' ? 'Edit' : 'Edit Fit';
    editBtn.addEventListener('click', async () => {
      if (item.kind === 'reskin') {
        state.lastEdited = 'real';
        reskin?.loadRecord(item);
        return;
      }
      state.editingId = item.id;
      state.slot = item.slot;
      state.garmentName = item.name;
      state.sideRawDataUrl = item.sideDataUrl;
      state.backRawDataUrl = item.backDataUrl || null;
      state.fit = normalizeFit(item.fit);
      state.clean = normalizeClean(item.clean);
      state.lastEdited = 'draw';
      refreshPromptUi();
      syncFitControlsToState();
      switchTab('fit');
      await reprocessActiveImages();
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'sb-btn sm danger';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => {
      state.closet = state.closet.filter((c) => c.id !== item.id);
      state.closetCanvases.delete(item.id);
      persistCloset();
      renderClosetList();
      rebuildAvatar();
    });

    // A drawing is changed by asking for it again, not with the fit sliders.
    if (item.kind === 'drawn') actions.append(wearBtn, delBtn);
    else actions.append(wearBtn, editBtn, delBtn);
    row.append(img, meta, actions);
    list.appendChild(row);
  }
}

async function saveCurrentToCloset() {
  if (!state.sideRawDataUrl || !state.sideCanvas) {
    setFitFeedback('Upload an image or try a sample first before saving.');
    return;
  }
  const slotMeta = sandboxSlot(state.slot);
  const name = ($('#garment-name-input').value || '').trim() || `Custom ${slotMeta.shortLabel}`;
  const id = state.editingId || `g_${Date.now().toString(36)}`;

  // Clear other worn items in same slot so the newly saved piece stays worn cleanly
  for (const other of state.closet) {
    if (other.slot === state.slot) other.worn = false;
  }

  const record = {
    id,
    name,
    slot: state.slot,
    sideDataUrl: state.sideRawDataUrl,
    backDataUrl: state.backRawDataUrl || null,
    fit: normalizeFit(state.fit),
    clean: normalizeClean(state.clean),
    worn: true,
    createdAt: Date.now(),
  };

  const existingIdx = state.closet.findIndex((c) => c.id === id);
  if (existingIdx >= 0) state.closet[existingIdx] = record;
  else state.closet.unshift(record);

  state.closetCanvases.set(id, {
    sideCanvas: state.sideCanvas,
    backCanvas: state.backCanvas,
  });
  state.editingId = id;
  state.garmentName = name;

  persistCloset();
  renderClosetList();
  setFitFeedback(`Saved "${name}" to your local browser closet.`);
  await rebuildAvatar();
}

/* ------------------------------------------------------------------ */
/* Tabs & Event Wiring                                                */
/* ------------------------------------------------------------------ */

function switchTab(tabId) {
  for (const btn of $$('.wb-tab')) {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  }
  for (const pane of $$('.wb-pane')) {
    pane.classList.toggle('is-active', pane.id === `pane-${tabId}`);
  }
}

function wireDropzone(zoneSel, inputSel, target) {
  const zone = $(zoneSel);
  const input = $(inputSel);
  if (!zone || !input) return;

  const handleFile = async (file) => {
    if (!file) return;
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
      const text = await file.text();
      const safe = sanitizePastedSvg(text);
      if (!safe) {
        setFitFeedback('That SVG file did not contain a valid <svg> element.');
        return;
      }
      await loadImageIntoSlot(svgToDataUrl(safe), target);
      return;
    }
    const url = await fitPictureDataUrl(await readFileAsDataUrl(file));
    await loadImageIntoSlot(url, target);
  };

  input.addEventListener('change', () => {
    handleFile(input.files?.[0]);
    input.value = '';
  });

  zone.addEventListener('dragover', (e) => {
    e.preventDefault();
    zone.classList.add('is-dragover');
  });
  zone.addEventListener('dragleave', () => zone.classList.remove('is-dragover'));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('is-dragover');
    handleFile(e.dataTransfer?.files?.[0]);
  });
}

function renderSlotButtons() {
  const grid = $('#slot-grid');
  if (!grid) return;
  grid.textContent = '';
  for (const slot of SANDBOX_SLOTS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `slot-btn${slot.id === state.slot ? ' is-active' : ''}`;
    btn.dataset.slot = slot.id;
    btn.textContent = slot.label;
    btn.addEventListener('click', () => {
      state.slot = slot.id;
      refreshPromptUi();
      // From the picture itself: glasses cut their clear lenses out too (#1758).
      if (state.sideRawDataUrl) reprocessActiveImages();
      else drawCurrentFrame();
    });
    grid.appendChild(btn);
  }
}

function wireEvents() {
  // Workbench tabs
  for (const tab of $$('.wb-tab')) {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  }

  // Stage animation selector
  for (const chip of $$('.anim-chip')) {
    chip.addEventListener('click', () => {
      state.anim = chip.dataset.anim;
      state.animIndex = 0;
      for (const c of $$('.anim-chip')) c.classList.toggle('is-active', c === chip);
      drawCurrentFrame();
    });
  }

  // Stage backdrop selector
  for (const btn of $$('[data-backdrop]')) {
    btn.addEventListener('click', () => {
      state.backdrop = btn.dataset.backdrop;
      for (const b of $$('[data-backdrop]')) b.classList.toggle('is-active', b === btn);
      const wrap = $('#stage-canvas-wrap');
      wrap.className = `stage-canvas-wrap backdrop-${state.backdrop}`;
    });
  }

  $('#btn-flip-avatar').addEventListener('click', () => {
    state.flipAvatar = !state.flipAvatar;
    drawCurrentFrame();
  });

  $('#btn-play-pause').addEventListener('click', (e) => {
    state.playing = !state.playing;
    e.currentTarget.textContent = state.playing ? 'Pause' : 'Play';
  });

  $('#btn-snap-png').addEventListener('click', snapStagePng);

  $('#stage-zoom').addEventListener('input', (e) => {
    state.zoom = Number(e.target.value) || 1;
    $('#stage-zoom-val').textContent = `${state.zoom.toFixed(2)}x`;
    drawCurrentFrame();
  });

  $('#btn-randomize-glitchen').addEventListener('click', () => {
    if (!state.catalog) return;
    state.activeFields = randomVectorFields(state.catalog, Math.random, { glasses: true, bracelet: true });
    rebuildAvatar();
  });

  $('#btn-reset-glitchen').addEventListener('click', () => {
    if (!state.myFields) return;
    state.activeFields = state.myFields;
    rebuildAvatar();
  });

  $('#chk-clear-under').addEventListener('change', (e) => {
    state.clearUnder = e.target.checked;
    rebuildAvatar();
  });

  $('#chk-show-guide').addEventListener('change', (e) => {
    state.showGuide = e.target.checked;
    drawCurrentFrame();
  });

  // Prompt controls
  $('#idea-input').addEventListener('input', (e) => {
    state.idea = e.target.value;
    refreshPromptUi();
  });

  for (const btn of $$('[data-prompt-view]')) {
    btn.addEventListener('click', () => {
      state.promptView = btn.dataset.promptView;
      for (const b of $$('[data-prompt-view]')) {
        b.classList.toggle('is-active', b === btn);
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      }
      refreshPromptUi();
    });
  }

  for (const btn of $$('[data-prompt-mode]')) {
    btn.addEventListener('click', () => {
      state.promptMode = btn.dataset.promptMode;
      for (const b of $$('[data-prompt-mode]')) b.classList.toggle('is-active', b === btn);
      refreshPromptUi();
    });
  }

  for (const btn of $$('[data-prompt-bg]')) {
    btn.addEventListener('click', () => {
      state.promptBg = btn.dataset.promptBg;
      for (const b of $$('[data-prompt-bg]')) b.classList.toggle('is-active', b === btn);
      refreshPromptUi();
    });
  }

  $('#btn-copy-prompt').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const text = $('#prompt-output').value;
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = 'Copied Prompt!';
      setTimeout(() => { btn.textContent = 'Copy AI Prompt'; }, 1800);
    } catch {
      $('#prompt-output').select();
      document.execCommand?.('copy');
      btn.textContent = 'Prompt Selected';
      setTimeout(() => { btn.textContent = 'Copy AI Prompt'; }, 1800);
    }
  });

  $('#btn-download-guide').addEventListener('click', downloadSilhouetteGuidePng);
  $('#btn-go-upload').addEventListener('click', () => switchTab('fit'));

  // Dropzones & SVG paste
  wireDropzone('#dropzone-side', '#file-side', 'side');
  wireDropzone('#dropzone-back', '#file-back', 'back');

  $('#btn-apply-svg-side').addEventListener('click', async () => {
    const safe = sanitizePastedSvg($('#svg-paste-input').value);
    if (!safe) {
      setFitFeedback('Paste valid <svg>...</svg> markup first.');
      return;
    }
    state.clean.removeBg = false;
    $('#chk-remove-bg').checked = false;
    await loadImageIntoSlot(svgToDataUrl(safe), 'side');
  });

  $('#btn-apply-svg-back').addEventListener('click', async () => {
    const safe = sanitizePastedSvg($('#svg-paste-input').value);
    if (!safe) {
      setFitFeedback('Paste valid <svg>...</svg> markup first.');
      return;
    }
    await loadImageIntoSlot(svgToDataUrl(safe), 'back');
  });

  $('#btn-clear-current').addEventListener('click', () => {
    state.editingId = null;
    state.garmentName = '';
    state.sideRawDataUrl = null;
    state.backRawDataUrl = null;
    state.sideCanvas = null;
    state.backCanvas = null;
    $('#garment-name-input').value = '';
    updateDropzonePreview('#preview-side', null, 'Side');
    updateDropzonePreview('#preview-back', null, 'Back');
    setFitFeedback('Cleared current draft.');
    rebuildAvatar();
  });

  // Cleanup options
  $('#chk-remove-bg').addEventListener('change', (e) => {
    state.clean.removeBg = e.target.checked;
    reprocessActiveImages();
  });
  $('#chk-trim-edges').addEventListener('change', (e) => {
    state.clean.trim = e.target.checked;
    reprocessActiveImages();
  });
  $('#rng-tolerance').addEventListener('input', (e) => {
    state.clean.tolerance = Number(e.target.value) || 36;
    $('#val-tolerance').textContent = String(state.clean.tolerance);
  });
  $('#rng-tolerance').addEventListener('change', () => reprocessActiveImages());

  // Live Fit controls
  const bindFitSlider = (id, key, fmt) => {
    $(id).addEventListener('input', (e) => {
      state.fit[key] = Number(e.target.value);
      $(`#val-${key === 'rotDeg' ? 'rot' : key}`).textContent = fmt(state.fit[key]);
      if (state.sideCanvas) rebuildAvatar();
    });
  };
  bindFitSlider('#rng-dx', 'dx', (v) => String(v));
  bindFitSlider('#rng-dy', 'dy', (v) => String(v));
  bindFitSlider('#rng-scale', 'scale', (v) => `${v.toFixed(2)}x`);
  bindFitSlider('#rng-rot', 'rotDeg', (v) => `${v}\u00B0`);

  $('#chk-flip-x').addEventListener('change', (e) => {
    state.fit.flipX = e.target.checked;
    if (state.sideCanvas) rebuildAvatar();
  });

  $('#chk-allows-hair').addEventListener('change', (e) => {
    state.fit.allowsHair = e.target.checked;
    if (state.sideCanvas) rebuildAvatar();
  });

  $('#btn-reset-fit').addEventListener('click', () => {
    state.fit = { ...DEFAULT_FIT };
    syncFitControlsToState();
    if (state.sideCanvas) rebuildAvatar();
  });

  $('#garment-name-input').addEventListener('input', (e) => {
    state.garmentName = e.target.value;
  });

  $('#btn-save-closet').addEventListener('click', saveCurrentToCloset);

  // Closet export / import / clear worn
  $('#btn-export-pack').addEventListener('click', () => {
    const pack = serializeDesignPack(state.closet);
    if (!pack.items.length) {
      setClosetFeedback('Save at least one garment to your closet before exporting.');
      return;
    }
    const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'groddle-clothing-sandbox-pack.json';
    a.click();
    URL.revokeObjectURL(url);
    setClosetFeedback(`Exported ${pack.items.length} garment${pack.items.length === 1 ? '' : 's'} to JSON.`);
  });

  $('#file-import-pack').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = parseDesignPack(text);
    if (!parsed.ok) {
      setClosetFeedback(parsed.error);
      return;
    }
    const existingIds = new Set(state.closet.map((c) => c.id));
    let added = 0;
    for (const item of parsed.items) {
      const id = existingIds.has(item.id) ? `${item.id}_${Date.now().toString(36)}` : item.id;
      existingIds.add(id);
      state.closet.unshift({ ...item, id, worn: false });
      added++;
    }
    persistCloset();
    await rebuildClosetCanvases();
    setClosetFeedback(`Imported ${added} garment${added === 1 ? '' : 's'} into your browser closet.`);
  });

  $('#btn-clear-worn').addEventListener('click', () => {
    for (const item of state.closet) item.worn = false;
    state.sideRawDataUrl = null;
    state.backRawDataUrl = null;
    state.sideCanvas = null;
    state.backCanvas = null;
    updateDropzonePreview('#preview-side', null, 'Side');
    updateDropzonePreview('#preview-back', null, 'Back');
    persistCloset();
    renderClosetList();
    rebuildAvatar();
    setClosetFeedback('Took off all custom garments.');
  });
}

/* ------------------------------------------------------------------ */
/* Boot                                                               */
/* ------------------------------------------------------------------ */

/** A closet thumbnail for a real-piece design or a drawn one: the Glitchen wearing it. */
async function reskinThumb(item) {
  try {
    if (item.kind === 'reskin') await reskin.ensure([item]);
    const entry = item.kind === 'drawn' ? claude.entryFor(item) : reskin.entryFor(item);
    if (!entry || !state.activeFields) return null;
    const { look, customArticles } = applyCustomArticlesToLook(resolveLook(state.activeFields, state.catalog), [entry.article], { clearConflicts: state.clearUnder });
    const prep = await prepareLook(look, AVATAR_DIR, { customArticles });
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 120;
    paintPreview(prep, c, 801, { pad: 4 });
    return c.toDataURL('image/png');
  } catch {
    return null;
  }
}

async function init() {
  renderSlotButtons();
  updateDropzonePreview('#preview-side', null, 'Side');
  updateDropzonePreview('#preview-back', null, 'Back');
  refreshPromptUi();
  syncFitControlsToState();
  wireEvents();

  setStageStatus('Loading avatar rig...');
  state.catalog = await loadCatalog(AVATAR_DIR);
  await detectPlayerLook(state.catalog);
  state.activeFields = state.myFields || defaultVectorFields(state.catalog);
  reskin = createReskinPanel({
    state,
    catalog: () => state.catalog,
    rebuild: rebuildAvatar,
    persist: persistCloset,
    renderCloset: renderClosetList,
    switchTab,
    feedback: (msg) => { const f = $('#real-feedback'); if (f) f.textContent = msg; },
  });
  reskin.init();
  claude = createClaudePanel({
    state,
    rebuild: rebuildAvatar,
    persist: persistCloset,
    renderCloset: renderClosetList,
    clearDrafts(slots) {
      // slots null: every draft.
      for (const slot of slots || Object.keys(OUTFIT_SLOTS)) reskin?.clearDraft(slot);
      if (state.sideCanvas && (!slots || slots.includes(state.slot))) { state.sideRawDataUrl = null; state.backRawDataUrl = null; state.sideCanvas = null; state.backCanvas = null; }
    },
  });
  await hydrateClosetFromStorage();
  await rebuildAvatar();
  claude.init();
  requestAnimationFrame(tickAnimation);
}

init().catch((err) => {
  setStageStatus(`Init error: ${err?.message || err}`);
});

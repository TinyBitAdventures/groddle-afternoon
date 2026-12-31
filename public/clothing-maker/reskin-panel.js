/**
 * The Clothing Sandbox's "Start from a real piece" tab (#1683, Austin's pick 1, 2026-12-21): pick a real Glitch
 * garment, change its colours group by group, and optionally make one group out of your own picture. The rules
 * are in js/clothing-reskin.js; this file is the tab, the assets it loads and the closet's real-piece entries.
 */

import { loadArticleCopy } from '../js/avatar-compositor.js?v=86ded78d';
import { offeredArticles } from '../js/avatar-looks.js?v=7acfdd8b';
import {
  HIGHLIGHT_HEX,
  PATTERN_SCALE_MAX,
  PATTERN_SCALE_MIN,
  RESKIN_SAMPLES,
  RESKIN_SLOTS,
  averageRgb,
  buildPatternPrompt,
  buildReskinArticle,
  normalizeReskinRecord,
  patternDrawSize,
  reskinSlot,
  reskinSwatches,
  shadeRgb,
} from '../js/clothing-reskin.js?v=a8b707a0';
import { sanitizePastedSvg } from '../js/clothing-sandbox.js?v=a82d53d4';

const AVATAR_DIR = '../assets/avatar/';

const svgDataUrl = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('That picture could not be read.'));
    img.src = src;
  });
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('That file could not be read.'));
    r.readAsDataURL(file);
  });
}

/** A picture as a PNG data URL no bigger than the kept size (SVGs become PNGs here). */
async function pictureToPngDataUrl(src) {
  const img = await loadImage(src);
  const w = img.naturalWidth || img.width || 256;
  const h = img.naturalHeight || img.height || 256;
  const size = patternDrawSize(w, h, 'stretch');
  const c = document.createElement('canvas');
  c.width = size.w;
  c.height = size.h;
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, size.w, size.h);
  return c.toDataURL('image/png');
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

/**
 * ctx: { state, catalog: () => catalog, rebuild: () => Promise, persist: () => void, renderCloset: () => void,
 *        switchTab: (id) => void, feedback: (msg) => void }
 */
export function createReskinPanel(ctx) {
  const bases = new Map(); // `${type}/${name}` -> Promise<{ data, bitmaps }>
  const pictures = new Map(); // dataUrl+mode -> Promise<{ canvas, avg, tones }>
  const ready = new Map(); // same keys, resolved values (sync use while building)
  let rev = 0;

  const draft = {
    slot: 'dress',
    base: null,
    variant: 0,
    colors: {},
    pattern: null, // { dataUrl, group, mode, scale }
    highlight: null,
    name: '',
    editingId: null,
    query: '',
  };
  ctx.state.reskin = draft;

  const baseKey = (type, name) => `${type}/${name}`;
  function loadBase(type, name) {
    const key = baseKey(type, name);
    if (!bases.has(key)) {
      const p = loadArticleCopy(type, name, AVATAR_DIR).then((v) => { ready.set(key, v); return v; });
      p.catch(() => bases.delete(key));
      bases.set(key, p);
    }
    return bases.get(key);
  }

  const picKey = (p) => `${p.mode}|${p.dataUrl.length}|${p.dataUrl.slice(-48)}`;
  function loadPicture(p) {
    const key = picKey(p);
    if (!pictures.has(key)) {
      const job = loadImage(p.dataUrl).then((img) => {
        const size = patternDrawSize(img.naturalWidth || img.width, img.naturalHeight || img.height, p.mode);
        const canvas = document.createElement('canvas');
        canvas.width = size.w;
        canvas.height = size.h;
        const g = canvas.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, size.w, size.h);
        const px = g.getImageData(0, 0, size.w, size.h);
        const avg = averageRgb(px.data);
        const toneCache = new Map();
        const tones = (k, v0) => {
          const tk = `${k}|${v0}`;
          if (toneCache.has(tk)) return toneCache.get(tk);
          const c = document.createElement('canvas');
          c.width = size.w;
          c.height = size.h;
          const out = new ImageData(new Uint8ClampedArray(px.data), size.w, size.h);
          const d = out.data;
          for (let i = 0; i < d.length; i += 4) {
            const s = shadeRgb([d[i], d[i + 1], d[i + 2]], k, v0);
            d[i] = s[0]; d[i + 1] = s[1]; d[i + 2] = s[2];
          }
          c.getContext('2d', { willReadFrequently: true }).putImageData(out, 0, 0);
          toneCache.set(tk, c);
          return c;
        };
        const v = { canvas, avg, tones, rev: ++rev };
        ready.set(key, v);
        return v;
      });
      job.catch(() => pictures.delete(key));
      pictures.set(key, job);
    }
    return pictures.get(key);
  }

  /** Load what a set of designs needs (before a stage rebuild). */
  async function ensure(records) {
    await Promise.all(records.filter(Boolean).map(async (r) => {
      if (!r.base || !reskinSlot(r.slot)) return;
      await loadBase(r.slot, r.base).catch(() => null);
      if (r.pattern?.dataUrl) await loadPicture(r.pattern).catch(() => null);
    }));
  }

  /** A design as a worn entry ({ label, article }), or null until its assets are loaded. */
  function entryFor(r, { highlight = null } = {}) {
    if (!r?.base) return null;
    const base = ready.get(baseKey(r.slot, r.base));
    if (!base) return null;
    const item = ctx.catalog()?.types?.[r.slot]?.find((i) => i.name === r.base);
    const colorway = item?.variants?.[r.variant || 0]?.colors || item?.variants?.[0]?.colors || {};
    let pattern = null;
    if (r.pattern?.dataUrl) {
      const pic = ready.get(picKey(r.pattern));
      if (pic) pattern = { group: r.pattern.group, mode: r.pattern.mode, scale: r.pattern.scale, rev: pic.rev, canvas: pic.canvas, tones: pic.tones, avg: pic.avg };
    }
    try {
      return {
        label: r.name || item?.label || r.base,
        article: buildReskinArticle({ base: { type: r.slot, name: r.base, data: base.data, bitmaps: base.bitmaps, colorway }, colors: r.colors, pattern, highlight }),
      };
    } catch {
      return null;
    }
  }

  const draftRecord = () => (draft.base ? { kind: 'reskin', slot: draft.slot, base: draft.base, variant: draft.variant, colors: draft.colors, pattern: draft.pattern, name: draft.name } : null);
  const draftEntry = () => entryFor(draftRecord(), { highlight: draft.highlight });

  /* ---------------------------------------------------------------- */
  /* The tab                                                           */
  /* ---------------------------------------------------------------- */

  const $ = (sel) => document.querySelector(sel);
  let rebuildQueued = false;
  function queueRebuild() {
    if (rebuildQueued) return;
    rebuildQueued = true;
    requestAnimationFrame(async () => {
      rebuildQueued = false;
      await ensure([draftRecord()]);
      await ctx.rebuild();
    });
  }

  function renderSlots() {
    const grid = $('#real-slot-grid');
    grid.textContent = '';
    for (const s of RESKIN_SLOTS) {
      const b = el('button', `slot-btn${s.id === draft.slot ? ' is-active' : ''}`, s.label);
      b.type = 'button';
      b.dataset.realSlot = s.id;
      b.setAttribute('aria-pressed', s.id === draft.slot ? 'true' : 'false');
      b.addEventListener('click', () => {
        if (draft.slot === s.id) return;
        draft.slot = s.id;
        draft.base = null;
        draft.colors = {};
        draft.pattern = null;
        draft.editingId = null;
        renderAll();
        queueRebuild();
      });
      grid.append(b);
    }
  }

  function renderList() {
    const list = $('#real-list');
    const items = offeredArticles(draft.slot, ctx.catalog()?.types?.[draft.slot], draft.base);
    const q = draft.query.trim().toLowerCase();
    const shown = items.filter((i) => !q || (i.label || i.name).toLowerCase().includes(q) || i.name.toLowerCase().includes(q));
    $('#real-count').textContent = `${shown.length} of ${items.length}`;
    list.textContent = '';
    for (const i of shown) {
      const b = el('button', `real-piece${i.name === draft.base ? ' is-active' : ''}`, i.label || i.name);
      b.type = 'button';
      b.dataset.realPiece = i.name;
      b.setAttribute('aria-pressed', i.name === draft.base ? 'true' : 'false');
      b.addEventListener('click', () => pickBase(i.name));
      list.append(b);
      if (i.name === draft.base) queueMicrotask(() => b.scrollIntoView?.({ block: 'nearest' }));
    }
  }

  async function pickBase(name, { keep = false } = {}) {
    draft.base = name;
    if (!keep) {
      draft.variant = 0;
      draft.colors = {};
      draft.pattern = null;
      draft.editingId = null;
      draft.name = '';
      $('#real-name').value = '';
    }
    ctx.state.lastEdited = 'real';
    renderList();
    const status = $('#real-colors');
    status.textContent = 'Loading the piece...';
    try {
      await loadBase(draft.slot, name);
    } catch {
      status.textContent = 'That piece could not be loaded.';
      return;
    }
    renderColors();
    renderPattern();
    queueRebuild();
  }

  function swatches() {
    const base = draft.base ? ready.get(baseKey(draft.slot, draft.base)) : null;
    if (!base) return [];
    const item = ctx.catalog()?.types?.[draft.slot]?.find((i) => i.name === draft.base);
    return reskinSwatches(base.data, item?.variants?.[draft.variant]?.colors || {});
  }

  function renderColors() {
    const box = $('#real-colors');
    box.textContent = '';
    const rows = swatches();
    if (!draft.base) {
      box.append(el('p', 'wb-note', 'Pick a piece first.'));
      return;
    }
    if (!rows.length) {
      box.append(el('p', 'wb-note', 'This piece has no colours to change.'));
      return;
    }
    const item = ctx.catalog()?.types?.[draft.slot]?.find((i) => i.name === draft.base);
    if ((item?.variants?.length || 0) > 1) {
      const wrap = el('label', 'real-variant');
      wrap.append(el('span', '', 'Start from colourway '));
      const sel = el('select', 'sb-input');
      sel.id = 'real-variant';
      item.variants.forEach((v, i) => {
        const o = el('option', '', String(i + 1));
        o.value = String(i);
        if (i === draft.variant) o.selected = true;
        sel.append(o);
      });
      sel.addEventListener('change', () => {
        draft.variant = Number(sel.value) || 0;
        renderColors();
        queueRebuild();
      });
      wrap.append(sel);
      box.append(wrap);
    }
    for (const row of rows) {
      const line = el('label', `real-color${draft.colors[row.group] ? ' is-changed' : ''}`);
      line.dataset.realGroup = row.group;
      const input = el('input');
      input.type = 'color';
      input.value = `#${draft.colors[row.group] || row.hex}`;
      input.dataset.realColor = row.group;
      const text = el('span', 'real-color-label', row.label);
      const isPat = draft.pattern?.group === row.group;
      const hint = el('span', 'real-color-hint', isPat ? 'Has your picture' : draft.colors[row.group] ? 'Changed' : 'Original');
      input.addEventListener('input', () => {
        draft.colors = { ...draft.colors, [row.group]: input.value.slice(1) };
        hint.textContent = 'Changed';
        line.classList.add('is-changed');
        queueRebuild();
      });
      const show = () => { if (draft.highlight !== row.group) { draft.highlight = row.group; queueRebuild(); } };
      const hide = () => { if (draft.highlight === row.group) { draft.highlight = null; queueRebuild(); } };
      line.addEventListener('pointerenter', show);
      line.addEventListener('pointerleave', hide);
      input.addEventListener('focus', show);
      input.addEventListener('blur', hide);
      line.title = `Point here to see this colour in pink (#${HIGHLIGHT_HEX}) on the Glitchen`;
      line.append(input, text, hint);
      box.append(line);
    }
    renderPatternGroups(rows);
  }

  function renderPatternGroups(rows = swatches()) {
    const sel = $('#real-pattern-group');
    sel.textContent = '';
    for (const r of rows) {
      const o = el('option', '', r.label);
      o.value = r.group;
      if ((draft.pattern?.group || rows[0]?.group) === r.group) o.selected = true;
      sel.append(o);
    }
  }

  function renderPattern() {
    const has = Boolean(draft.pattern?.dataUrl);
    const prev = $('#real-pattern-preview');
    prev.textContent = '';
    if (has) {
      const img = el('img');
      img.src = draft.pattern.dataUrl;
      img.alt = 'Your fabric picture';
      prev.append(img);
    } else prev.append(el('span', 'dropzone-placeholder', 'Picture'));
    $('#real-clear-pattern').disabled = !has;
    $('#real-pattern-settings').hidden = !has;
    for (const b of document.querySelectorAll('[data-pattern-mode]')) {
      const on = (draft.pattern?.mode || 'repeat') === b.dataset.patternMode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    const scale = $('#real-pattern-scale');
    scale.value = String(draft.pattern?.scale ?? 1);
    $('#real-pattern-scale-val').textContent = `${Number(scale.value).toFixed(2)}x`;
  }

  async function usePicture(src) {
    if (!draft.base) {
      ctx.feedback('Pick a piece first, then add your picture.');
      return;
    }
    try {
      const dataUrl = await pictureToPngDataUrl(src);
      const group = $('#real-pattern-group').value || swatches()[0]?.group;
      draft.pattern = { dataUrl, group, mode: draft.pattern?.mode || 'repeat', scale: draft.pattern?.scale ?? 1 };
      ctx.state.lastEdited = 'real';
      renderPattern();
      renderColors();
      queueRebuild();
    } catch (err) {
      ctx.feedback(err?.message || 'That picture could not be used.');
    }
  }

  function loadRecord(r) {
    const rec = normalizeReskinRecord(r);
    if (!rec) return;
    draft.slot = rec.slot;
    draft.query = '';
    $('#real-search').value = '';
    draft.variant = rec.variant;
    draft.colors = { ...rec.colors };
    draft.pattern = rec.pattern ? { ...rec.pattern } : null;
    draft.name = rec.name;
    draft.editingId = r.editingId ?? null;
    $('#real-name').value = rec.name;
    renderSlots();
    pickBase(rec.base, { keep: true });
  }

  async function loadSample(sample) {
    const pattern = sample.pattern
      ? { dataUrl: await pictureToPngDataUrl(svgDataUrl(sample.pattern.svg)), group: sample.pattern.group, mode: sample.pattern.mode, scale: sample.pattern.scale }
      : null;
    loadRecord({ ...sample, pattern });
    const label = ctx.catalog()?.types?.[sample.slot]?.find((i) => i.name === sample.base)?.label || sample.base.replace(/_/g, ' ');
    ctx.feedback(`Loaded "${sample.name}": Glitch's own ${label.toLowerCase()} in new colours. Change anything below.`);
  }

  function renderSamples() {
    const row = $('#sample-row');
    row.textContent = '';
    for (const sample of RESKIN_SAMPLES) {
      const b = el('button', 'sample-btn');
      b.type = 'button';
      b.dataset.sampleId = sample.id;
      const chips = el('span', 'sample-chips');
      chips.setAttribute('aria-hidden', 'true');
      for (const hex of Object.values(sample.colors).slice(0, 3)) {
        const c = el('span', 'sample-chip');
        c.style.background = `#${hex}`;
        chips.append(c);
      }
      const meta = el('div', 'sample-meta');
      meta.append(el('strong', '', sample.name), el('span', '', `${reskinSlot(sample.slot).label} · ${sample.pattern ? 'colours and a fabric picture' : 'colours'}`));
      b.append(chips, meta);
      b.addEventListener('click', () => loadSample(sample));
      row.append(b);
    }
  }

  function save() {
    const rec = draftRecord();
    if (!rec) {
      ctx.feedback('Pick a piece first.');
      return;
    }
    const item = ctx.catalog()?.types?.[draft.slot]?.find((i) => i.name === draft.base);
    const name = ($('#real-name').value || '').trim() || `My ${item?.label || draft.base}`;
    const id = draft.editingId || `r_${Date.now().toString(36)}`;
    for (const other of ctx.state.closet) if (other.slot === draft.slot) other.worn = false;
    const record = normalizeReskinRecord({ ...rec, id, name, worn: true, createdAt: Date.now() });
    const at = ctx.state.closet.findIndex((c) => c.id === id);
    if (at >= 0) ctx.state.closet[at] = record;
    else ctx.state.closet.unshift(record);
    draft.editingId = id;
    draft.name = name;
    ctx.persist();
    ctx.renderCloset();
    ctx.feedback(`Saved "${name}" to your closet in this browser.`);
    queueRebuild();
  }

  function wire() {
    $('#real-search').addEventListener('input', (e) => {
      draft.query = e.target.value;
      renderList();
    });
    $('#real-reset-colors').addEventListener('click', () => {
      draft.colors = {};
      renderColors();
      queueRebuild();
    });
    $('#real-clear-pattern').addEventListener('click', () => {
      draft.pattern = null;
      renderPattern();
      renderColors();
      queueRebuild();
    });
    $('#real-pattern-group').addEventListener('change', (e) => {
      if (draft.pattern) {
        draft.pattern = { ...draft.pattern, group: e.target.value };
        renderColors();
        queueRebuild();
      }
    });
    for (const b of document.querySelectorAll('[data-pattern-mode]')) {
      b.addEventListener('click', () => {
        if (!draft.pattern) return;
        draft.pattern = { ...draft.pattern, mode: b.dataset.patternMode };
        renderPattern();
        queueRebuild();
      });
    }
    $('#real-pattern-scale').addEventListener('input', (e) => {
      if (!draft.pattern) return;
      const v = Math.max(PATTERN_SCALE_MIN, Math.min(PATTERN_SCALE_MAX, Number(e.target.value) || 1));
      draft.pattern = { ...draft.pattern, scale: v };
      $('#real-pattern-scale-val').textContent = `${v.toFixed(2)}x`;
      queueRebuild();
    });
    const input = $('#real-file');
    const zone = $('#real-drop');
    const take = async (file) => {
      if (!file) return;
      if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
        const safe = sanitizePastedSvg(await file.text());
        if (!safe) { ctx.feedback('That SVG file has no <svg> picture in it.'); return; }
        await usePicture(svgDataUrl(safe));
        return;
      }
      await usePicture(await readFile(file));
    };
    input.addEventListener('change', () => { take(input.files?.[0]); input.value = ''; });
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('is-dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-dragover'));
    zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('is-dragover'); take(e.dataTransfer?.files?.[0]); });
    $('#real-apply-svg').addEventListener('click', async () => {
      const safe = sanitizePastedSvg($('#real-svg').value);
      if (!safe) { ctx.feedback('Paste a whole <svg> ... </svg> picture.'); return; }
      await usePicture(svgDataUrl(safe));
    });
    const prompt = $('#real-prompt');
    const refreshPrompt = () => { prompt.value = buildPatternPrompt($('#real-idea').value); };
    $('#real-idea').addEventListener('input', refreshPrompt);
    refreshPrompt();
    $('#real-copy-prompt').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(prompt.value);
        ctx.feedback('Copied. Paste it into your AI image tool, then drop the picture above.');
      } catch {
        prompt.select();
        ctx.feedback('Select the prompt and copy it.');
      }
    });
    $('#real-save').addEventListener('click', save);
    $('#real-name').addEventListener('input', (e) => { draft.name = e.target.value; });
  }

  function renderAll() {
    renderSlots();
    renderList();
    renderColors();
    renderPattern();
  }

  return {
    init() {
      renderSamples();
      wire();
      renderAll();
    },
    ensure,
    entryFor,
    draftEntry,
    draftRecord,
    loadRecord: (r) => { loadRecord({ ...r, editingId: r.id }); ctx.switchTab('real'); },
    /** Forget the draft (wearing a saved piece in the same slot). */
    clearDraft(slot) {
      if (draft.slot !== slot || !draft.base) return;
      draft.base = null;
      draft.colors = {};
      draft.pattern = null;
      draft.editingId = null;
      renderAll();
    },
  };
}

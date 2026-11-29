/**
 * COMMUNITY MAPS phase A+ (scratchpad maps-art-share): the map maker's Upload art panel, a player's
 * own art into their map. The rules are js/builder/player-art.js; the editor (js/builder/editor.js)
 * mounts this in player mode only, and the deco picker's "Upload art" button opens it
 * (editor-picker.js ctx.openUpload). The admin builder keeps its own intake form.
 *
 * - One PNG or WebP with transparency, drawn at half its size in the street (the 2x file, as Tiny
 *   Speck's decos are), a name (shown without the gz_u<id>_ the site adds), an optional tool and
 *   prompt (AI tools are allowed and named), the layer it is meant for, and the required CC0 tick.
 * - A preview of the file on a checkerboard, with its size and its size in the street.
 * - The intake's report: what it found when it took the art, or why it refused it (each check's
 *   words, as the admin builder shows them).
 * - The quota: pieces and MB of the map's own art against PLAYER_LIMITS.artPieces and artMB; also a
 *   compact meter beside the picker's button (meter()).
 *
 * mountPlayerArt(ctx) -> { dialog, open(), refresh(), meter }
 * ctx: { el, btn, field, say, session(): DraftSession|null, editable(): boolean,
 *        upload(body): Promise<{report, asset, op, usage?}>, limits(): object|null,
 *        art(id): Promise<{usage}> (GET maps/drafts/{id}/art, the site's count), onUploaded(answer) }
 */
import { ROLES } from './deco-search.js?v=b4e73dd8';
import { CC0_TICK, maxUploadBytes, artQuota, artQuotaWords, mapArtUsage, partMax, partName, shownArtName, uploadBody, uploadRefusal } from './player-art.js?v=f7426e2d';

const ROLE_WORDS = Object.freeze({ sky: 'Sky', bg: 'Back layers', middleground: 'Middleground (where you walk)', middleplus: 'Near (in front of the walk line)', foreground: 'Foreground' });
const SEVERITY_WORDS = Object.freeze({ refuse: 'Refused', warn: 'Warning', info: 'Note' });

/** PURE: a file's bytes as base64 (no data: prefix). */
export function base64Of(bytes) {
  let s = '';
  const a = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000));
  return btoa(s);
}

/** PURE: the owner's user id from a player's draft id (m<user id>-<hex>), or 0. */
export function ownerOfDraft(id) {
  return Number(/^m(\d+)-/.exec(String(id || ''))?.[1]) || 0;
}

/** PURE: the report's lines: [{ severity, words, message }], refusals first. */
export function reportLines(report) {
  const order = { refuse: 0, warn: 1, info: 2 };
  return (Array.isArray(report?.findings) ? report.findings : [])
    .map((f) => ({ severity: String(f?.severity || 'info'), words: SEVERITY_WORDS[f?.severity] || 'Note', message: String(f?.message || '') }))
    .filter((f) => f.message)
    .sort((a, b) => (order[a.severity] ?? 3) - (order[b.severity] ?? 3));
}

function meterOf(el, label, attr) {
  const fill = el('span', { class: 'builder-quota-fill' });
  const words = el('span', { class: 'builder-quota-words' });
  const node = el('span', { class: 'builder-quota', role: 'meter', 'aria-label': label, 'aria-valuemin': '0', [attr]: '' },
    el('span', { class: 'builder-quota-track', 'aria-hidden': 'true' }, fill), words);
  return {
    node,
    set(used, max, text) {
      words.textContent = text;
      fill.style.width = `${Math.round(Math.min(1, max ? used / max : 0) * 100)}%`;
      node.setAttribute('aria-valuenow', String(Math.round(used * 10) / 10));
      node.setAttribute('aria-valuemax', String(max));
      node.dataset.full = used >= max ? '1' : '';
    },
  };
}

export function mountPlayerArt(ctx) {
  const { el, btn, field } = ctx;
  let hint = null; // { id, usage }: the site's count for a map (GET .../art, or an upload's answer)
  let preview = '';

  const usage = () => mapArtUsage(ctx.session()?.zone, hint && hint.id === ctx.session()?.id ? hint.usage : null);
  /** The site's count for the open map (2x and 3x kept bytes), then the meters again. */
  async function loadUsage() {
    const id = ctx.session()?.id;
    if (!id || !ctx.art) return;
    try {
      const r = await ctx.art(id);
      if (r?.usage && ctx.session()?.id === id) hint = { id, usage: r.usage };
    } catch { /* the zone's own count stands */ }
    refresh();
  }
  const ownerId = () => ownerOfDraft(ctx.session()?.id);

  // —— The quota: two meters, in the dialog and (compact) beside the picker's button ——
  const pieces = meterOf(el, 'Pieces of your own art in this map', 'data-builder-art-pieces');
  const mb = meterOf(el, 'Size of your own art in this map', 'data-builder-art-mb');
  const small = meterOf(el, 'Your own art in this map', 'data-builder-art-quota');
  small.node.title = 'Pieces of your own art in this map';

  // —— The form ——
  const file = el('input', { type: 'file', name: 'art-file', accept: 'image/png,image/webp', required: true, 'data-builder-art-file': '' });
  const name = el('input', { type: 'text', name: 'art-name', required: true, maxlength: '80', autocomplete: 'off', spellcheck: 'false', placeholder: 'mossy_stone', 'data-builder-art-name': '' });
  const tool = el('input', { type: 'text', name: 'art-tool', maxlength: '120', autocomplete: 'off', placeholder: 'A drawing app, or the AI tool and model', 'data-builder-art-tool': '' });
  const prompt = el('textarea', { name: 'art-prompt', rows: '2', maxlength: '4000', placeholder: 'If an AI tool made it: what you asked it for', 'data-builder-art-prompt': '' });
  const role = el('select', { name: 'art-role', 'aria-label': 'Meant for the layer' },
    el('option', { value: '' }, 'Not sure'), ...ROLES.map((r) => el('option', { value: r }, ROLE_WORDS[r])));
  const tick = el('input', { type: 'checkbox', name: 'art-cc0', required: true, 'data-builder-art-cc0': '' });
  const img = el('img', { class: 'builder-art-preview-img', alt: '', hidden: true, 'data-builder-art-preview': '' });
  const size = el('p', { class: 'builder-sub', 'data-builder-art-size': '' }, 'Choose a picture to see it here.');
  const previewBox = el('div', { class: 'builder-art-preview', 'data-checker': '1' }, img);
  const report = el('div', { class: 'builder-report', role: 'status', 'aria-live': 'polite', 'data-builder-art-report': '' });
  const submit = el('button', { type: 'submit', class: 'builder-btn builder-primary', 'data-builder-art-send': '' }, 'Upload');
  // novalidate: the panel says what is missing in its own words (the tick, the name, the file), in the report.
  const form = el('form', { class: 'builder-form builder-art-form', novalidate: true },
    el('p', { class: 'builder-sub', text: 'A PNG or WebP with a transparent background, drawn at twice its size in the street (a 400 px wide file stands 200 px wide). At most 5 MB and 4,096 px a side.' }),
    field('Picture', file),
    el('div', { class: 'builder-art-split' }, previewBox, el('div', { class: 'builder-art-side' }, size,
      el('div', { class: 'builder-art-quota' }, pieces.node, mb.node))),
    field('Name', name),
    field('Meant for', role),
    field('Made with (optional)', tool),
    field('Prompt (optional)', prompt),
    el('label', { class: 'builder-check builder-art-tick' }, tick, el('span', { text: CC0_TICK })),
    report,
    el('div', { class: 'builder-row' }, submit, el('button', { type: 'button', class: 'builder-btn', text: 'Close', onclick: () => dialog.close() })));
  const dialog = el('dialog', { class: 'builder-dialog builder-art-dialog', 'aria-labelledby': 'builder-upload-title', 'data-builder-upload-dialog': '' },
    el('h2', { id: 'builder-upload-title', text: 'Upload art' }), form);
  dialog.addEventListener('close', () => { if (preview) URL.revokeObjectURL(preview); preview = ''; });

  function refresh() {
    const q = artQuota(usage(), ctx.limits?.() || undefined);
    const w = artQuotaWords(q);
    pieces.set(q.pieces, q.maxPieces, w.pieces);
    mb.set(q.mb, q.maxMB, w.mb);
    small.set(q.pieces, q.maxPieces, `${w.pieces}, ${w.mb}`);
    small.node.hidden = !ctx.session();
    return q;
  }

  file.addEventListener('change', () => {
    const f = file.files?.[0];
    if (preview) URL.revokeObjectURL(preview);
    preview = '';
    img.hidden = true;
    report.replaceChildren();
    if (!f) { size.textContent = 'Choose a picture to see it here.'; return; }
    if (!name.dataset.touched || !name.value) name.value = partName(f.name, partMax(ownerId()));
    preview = URL.createObjectURL(f);
    img.onload = () => {
      size.textContent = `${img.naturalWidth} by ${img.naturalHeight} px; it stands ${Math.round(img.naturalWidth / 2)} by ${Math.round(img.naturalHeight / 2)} px in the street.`;
    };
    img.onerror = () => { size.textContent = 'That file does not open as a picture here. The checks will say why.'; };
    img.src = preview;
    img.hidden = false;
    if (f.size > maxUploadBytes()) size.textContent = `That file is ${(f.size / 1048576).toFixed(1)} MB; at most ${(maxUploadBytes() / 1048576).toFixed(1)} MB a piece.`;
  });
  name.addEventListener('input', () => { name.dataset.touched = '1'; });

  function showReport(r, err) {
    const lines = reportLines(r);
    report.replaceChildren(
      el('p', { class: err ? 'builder-warn' : 'builder-sub', 'data-builder-art-outcome': err ? 'refused' : 'taken', text: err || `Taken as ${shownArtName(r?.name || '')}. It is at the top of the deco picker.` }),
      ...(lines.length ? [el('ul', { class: 'builder-report-list' }, ...lines.map((x) => el('li', { 'data-severity': x.severity }, el('b', { text: `${x.words}: ` }), el('span', { text: x.message }))))] : []));
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!ctx.editable()) { showReport(null, 'Open one of your maps first: art belongs to a map.'); return; }
    const f = file.files?.[0];
    const part = partName(name.value, partMax(ownerId())) || '';
    const why = uploadRefusal({ tick: tick.checked, part, size: f?.size || 0, usage: usage(), limits: ctx.limits?.() || undefined, userId: ownerId() });
    if (why) { showReport(null, why); return; }
    name.value = part;
    submit.disabled = true;
    report.replaceChildren(el('p', { class: 'builder-sub', text: 'Checking the art...' }));
    try {
      const body = uploadBody({ part, file2: base64Of(new Uint8Array(await f.arrayBuffer())), tick: tick.checked, tool: tool.value, prompt: prompt.value, role: role.value });
      const r = await ctx.upload(body);
      if (r?.usage) hint = { id: ctx.session()?.id, usage: r.usage };
      showReport(r?.report || { name: r?.asset?.name || r?.name });
      ctx.say(`${shownArtName(r?.report?.name || r?.name || part)} is in this map's art. Find it at the top of the deco picker.`);
      ctx.onUploaded?.(r);
      file.value = '';
      delete name.dataset.touched;
    } catch (err) {
      if (err?.data?.usage) hint = { id: ctx.session()?.id, usage: err.data.usage };
      showReport(err?.data?.report || null, err?.message || 'That art was not taken.');
    } finally {
      submit.disabled = false;
      refresh();
    }
  });

  function open() {
    if (!ctx.editable()) { ctx.say('Open one of your maps first: art belongs to a map.', 'bad'); return; }
    report.replaceChildren();
    refresh();
    dialog.showModal();
    file.focus();
    loadUsage();
  }
  refresh();
  return { dialog, open, refresh, loadUsage, meter: small.node };
}

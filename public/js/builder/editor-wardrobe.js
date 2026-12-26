/**
 * The map maker's Wardrobe window (Austin 2026-12-22; js/map-wardrobe.js): the outfits a map lends its visitors.
 * Each is an outfit drawing, as clothing-maker/claude.md has any Claude draw one: from the player's own
 * Clothing Sandbox in this browser, pasted, or a file. A creature or prop offers one (its inspector's "Lends").
 * A drawing is read by js/outfit-svg.js; its picture here is an <img>, so nothing in it can run.
 */
import { readOutfit } from '../outfit-svg.js?v=3b68e7cd';
import { outfitId, outfitRefusal, WARDROBE_LIMITS } from '../outfit-rules.js?v=4cd223b2';

/** Where the Clothing Sandbox keeps the drawings made in this browser (clothing-maker/claude-panel.js). */
export const DRAWINGS_KEY = 'groddle_clothing_sandbox_drawings_v1';

/** PURE: the kept drawings in a stored text: [{ name, svg }], what cannot be read left out. */
export function keptDrawings(text) {
  try {
    const list = JSON.parse(text || '[]');
    return (Array.isArray(list) ? list : []).filter((d) => typeof d?.name === 'string' && typeof d?.svg === 'string').map((d) => ({ name: d.name.slice(0, WARDROBE_LIMITS.name), svg: d.svg }));
  } catch {
    return [];
  }
}

/** PURE: the op that puts a drawing in a wardrobe, or { why }: { op, name, notes }. */
export function wardrobeOp(svg, wardrobe = [], { name = '', id = '' } = {}) {
  const text = String(svg || '').match(/<svg[\s\S]*<\/svg>/i)?.[0] || '';
  const got = readOutfit(text);
  if (!got.ok) return { why: got.problems[0] || 'That could not be read.' };
  const why = outfitRefusal(text);
  if (why) return { why };
  const called = (name || got.name).trim().slice(0, WARDROBE_LIMITS.name);
  if (!id && wardrobe.length >= WARDROBE_LIMITS.outfits) return { why: `A map lends at most ${WARDROBE_LIMITS.outfits} outfits. Take one out first.` };
  return { op: { op: 'wardrobe.set', id: id || outfitId(called, wardrobe.map((o) => o.id)), outfit: { name: called, svg: text } }, name: called, notes: [...got.problems, ...got.notes] };
}

/** ctx: { el, btn, field, root, say, session(), commit(ops, label), store? }. */
export function wardrobeDialog(ctx) {
  const { el, btn, field } = ctx;
  const list = el('ul', { class: 'builder-wardrobe', 'aria-label': 'Outfits this map lends' });
  const mine = el('div', { class: 'builder-row builder-wrap' });
  const mineHead = el('h3', { class: 'builder-h3', text: 'From my Clothing maker' });
  const box = el('textarea', { name: 'wardrobe-svg', rows: '4', spellcheck: 'false', placeholder: 'Paste the <svg ...> here' });
  const file = el('input', { type: 'file', name: 'wardrobe-file', accept: 'image/svg+xml,.svg' });
  const words = el('p', { class: 'builder-sub', role: 'status', 'aria-live': 'polite' });
  const add = btn('Put it in the wardrobe', { class: 'builder-btn builder-primary', 'data-builder-wardrobe-add': '' });
  const dialog = el('dialog', { class: 'builder-dialog builder-dialog-wide', 'aria-labelledby': 'builder-wardrobe-title', 'data-builder-wardrobe-dialog': '' },
    el('h2', { id: 'builder-wardrobe-title', text: 'Wardrobe' }),
    el('p', { class: 'builder-sub', text: 'Outfits your map lends its visitors. They wear one while they are on your map and it comes off when they leave. Pick what offers it: select a creature or prop and choose the outfit under "Lends". Ask your own Claude to draw them in the ' }, el('a', { href: '/clothing-maker/', target: '_blank', rel: 'noopener', text: 'Clothing Sandbox' }), '.'),
    list, mineHead, mine,
    el('h3', { class: 'builder-h3', text: 'Or paste a drawing' }), field('The outfit\'s SVG', box), el('div', { class: 'builder-row builder-wrap' }, add, file), words,
    el('form', { method: 'dialog', class: 'builder-row' }, el('button', { class: 'builder-btn', text: 'Close' })));
  ctx.root.append(dialog);

  const wardrobe = () => ctx.session()?.zone.wardrobe || [];
  function put(svg, opts) {
    const r = wardrobeOp(svg, wardrobe(), opts);
    if (r.why) { words.textContent = r.why; return false; }
    ctx.commit([r.op], 'wardrobe');
    if (!wardrobe().some((o) => o.id === r.op.id && o.svg === r.op.outfit.svg && o.name === r.op.outfit.name)) { words.textContent = 'That name cannot be used, or the map is full. Try another name.'; return false; }
    words.textContent = `${r.name} is in the wardrobe.${r.notes.length ? ` ${r.notes.join(' ')}` : ''}`;
    render();
    return true;
  }
  function render() {
    const has = wardrobe();
    list.replaceChildren(...(has.length ? has.map((o) => {
      const name = el('input', { type: 'text', value: o.name, maxlength: String(WARDROBE_LIMITS.name), 'aria-label': `Name of ${o.name}` });
      name.addEventListener('change', () => { if (name.value.trim()) put(o.svg, { id: o.id, name: name.value }); });
      return el('li', { 'data-outfit': o.id },
        el('img', { alt: '', src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(o.svg)}` }), name,
        btn('Take out', { class: 'builder-mini', 'aria-label': `Take out ${o.name}`, onclick: () => { ctx.commit([{ op: 'wardrobe.set', id: o.id, outfit: null }], 'wardrobe'); render(); } }));
    }) : [el('li', { class: 'builder-sub', text: 'Nothing yet.' })]));
    let kept = [];
    try { kept = keptDrawings((ctx.store || globalThis.localStorage).getItem(DRAWINGS_KEY)); } catch { /* a private window */ }
    kept = kept.filter((d) => !has.some((o) => o.svg === d.svg));
    mineHead.hidden = !kept.length;
    mine.replaceChildren(...kept.map((d) => btn(d.name, { class: 'builder-mini', onclick: () => put(d.svg, { name: d.name }) })));
  }
  add.addEventListener('click', () => { if (put(box.value)) box.value = ''; });
  file.addEventListener('change', async () => { const f = file.files?.[0]; if (f) put(await f.text()); file.value = ''; });
  return { dialog, open() { if (!ctx.session()) return; words.textContent = ''; render(); dialog.showModal(); } };
}

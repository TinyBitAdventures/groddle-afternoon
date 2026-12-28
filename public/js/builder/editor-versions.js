/**
 * The map maker's Versions window (Austin 2026-12-22; js/map-versions.js, site src/MapVersions.php): what players
 * see now, "Keep as a new version" (called the next whole number unless its maker says 2.1), and the versions
 * kept, each to play, note, make the main one, carry on from or remove. While a map has none, players get the
 * map as it stands; once it has one, only kept versions.
 */
import { VERSION_NAME, versionName, versionTag } from '../map-versions.js?v=f079bbb6';

/** A note's longest (site MapVersions::NOTE_MAX). */
export const NOTE_MAX = 120;

/** PURE: the window's two lines for a versions answer: what players get, and how the draft stands to it. */
export function versionWords(state, { shared = true } = {}) {
  const list = Array.isArray(state?.versions) ? state.versions : [];
  if (!list.length) {
    return { now: shared ? 'Players see this map as it is right now, with every change as you save it.' : 'This map has no versions yet, and it is not shared.', draft: 'Keep a version and players see that one, while you carry on in private.' };
  }
  const main = list.find((v) => v.main) || list[0];
  return {
    now: `${shared ? 'Players see' : 'Once you share it, players see'} ${list.length > 1 ? versionName(main) : versionTag(main)}${list.length > 1 ? ', and can pick the others' : ''}.`,
    draft: state.changed ? 'What you have changed since stays private until you keep a new version.' : `Your map is the same as ${versionTag(list[0])}. Changes you make stay private until you keep a new version.`,
  };
}

/** PURE: why a new version cannot be kept now, or ''. */
export function keepRefusal(state) {
  const list = Array.isArray(state?.versions) ? state.versions : [];
  if (list.length && state.changed === false) return `Nothing has changed since ${versionTag(list[0])}.`;
  if (list.length >= (Number(state?.max) || 5)) return `A map keeps up to ${Number(state?.max) || 5} versions. Remove one to make room.`;
  return '';
}

/** PURE: why a new version cannot be called that, or ''. Blank is fine: it is the next whole number. */
export function nameRefusal(state, name) {
  const t = String(name || '').trim();
  if (!t) return '';
  if (!VERSION_NAME.test(t)) return 'Call it a number, like 3 or 2.1.';
  return (state?.versions || []).some((v) => String(v.name || v.n) === t) ? `This map has a v${t} already. Pick another number.` : '';
}

/** ctx: { el, btn, field, root, api, session(), shared(), saveNow(), refresh(), reload(id) }. */
export function versionsDialog(ctx) {
  const { el, btn, field } = ctx;
  let state = null;
  let busy = false;
  const now = el('p', { class: 'builder-versions-now', 'data-builder-versions-now': '' });
  const draft = el('p', { class: 'builder-sub' });
  const note = el('input', { type: 'text', name: 'version-note', maxlength: String(NOTE_MAX), autocomplete: 'off', placeholder: 'Calmer streets and fewer signs' });
  const call = el('input', { type: 'text', name: 'version-name', maxlength: '5', inputmode: 'decimal', autocomplete: 'off', size: '5' });
  const keep = el('button', { type: 'submit', class: 'builder-btn builder-primary', text: 'Keep as a new version', 'data-builder-version-keep': '' });
  const why = el('span', { class: 'builder-sub' });
  const form = el('form', { class: 'builder-form' }, el('div', { class: 'builder-version-new' }, field('Call it v', call), field('What is new in it? Players read this. You can leave it empty.', note)), el('div', { class: 'builder-row builder-wrap' }, keep, why));
  const list = el('ul', { class: 'builder-versions', 'aria-label': 'Versions of this map' });
  const said = el('p', { class: 'builder-sub', role: 'status', 'aria-live': 'polite', 'data-builder-versions-said': '' });
  const dialog = el('dialog', { class: 'builder-dialog', 'aria-labelledby': 'builder-versions-title', 'data-builder-versions-dialog': '' },
    el('h2', { id: 'builder-versions-title', text: 'Versions' }), now, draft, form, list, said,
    el('form', { method: 'dialog', class: 'builder-row' }, el('button', { class: 'builder-btn', text: 'Close' })));
  ctx.root.append(dialog);

  const day = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
  function render() {
    const w = versionWords(state, { shared: ctx.shared() });
    now.textContent = w.now;
    draft.textContent = w.draft;
    why.textContent = keepRefusal(state);
    keep.disabled = busy || !state || Boolean(why.textContent);
    note.disabled = keep.disabled;
    call.disabled = keep.disabled;
    if (!call.value) call.value = state?.next || '';
    const id = ctx.session()?.id || '';
    list.replaceChildren(...(state?.versions || []).map((v) => {
      const words = el('input', { type: 'text', value: v.note, maxlength: String(NOTE_MAX), 'aria-label': `Note for ${versionTag(v)}`, placeholder: 'No note', autocomplete: 'off' });
      words.addEventListener('change', () => run(() => ctx.api.changeVersion(id, v.n, 'note', { note: words.value }), `The note for ${versionTag(v)} is changed.`));
      const off = busy ? { disabled: true } : {};
      return el('li', { 'data-version': String(v.n) },
        el('div', { class: 'builder-version-head' }, el('b', { text: versionTag(v) }), v.main ? el('span', { class: 'builder-version-main', text: 'Main: what Play opens' }) : null, el('span', { class: 'builder-sub', text: day(v.at) })),
        words,
        el('div', { class: 'builder-row builder-wrap builder-version-acts' },
          el('a', { class: 'builder-mini', href: `/play/?mapdraft=${encodeURIComponent(id)}&v=${encodeURIComponent(v.name || v.n)}`, target: '_blank', rel: 'noopener', 'aria-label': `Play ${versionTag(v)}` }, 'Play'),
          v.main ? null : btn('Make this the main one', { class: 'builder-mini', ...off, 'data-version-main': '', onclick: () => run(() => ctx.api.changeVersion(id, v.n, 'main'), `Play opens ${versionTag(v)} now.`) }),
          btn('Carry on from this', { class: 'builder-mini', ...off, 'data-version-draft': '', title: 'Put this version back in the editor', onclick: () => carryOn(v) }),
          state.versions.length > 1 ? btn('Remove', { class: 'builder-mini', ...off, 'data-version-remove': '', 'aria-label': `Remove ${versionTag(v)}`, onclick: () => remove(v) }) : null));
    }));
  }
  /** One change: the site's answer is the new list; a refusal is said and the list read again. */
  async function run(change, words) {
    if (busy) return false;
    busy = true;
    render();
    let ok = false;
    try {
      state = await change();
      said.textContent = words;
      ok = true;
    } catch (err) {
      said.textContent = err?.message || 'That did not work. Try again in a moment.';
      state = await ctx.api.versions(ctx.session()?.id).catch(() => state);
    }
    busy = false;
    render();
    if (ok) await ctx.refresh();
    return ok;
  }
  /** The open map's saved rev, once everything in hand is saved; null when it will not save. */
  async function savedRev() {
    await ctx.saveNow();
    const s = ctx.session();
    if (s && !s.pending.length && !s.error) return s.rev;
    said.textContent = 'Save first: the map has changes that are not saved yet.';
    return null;
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const no = nameRefusal(state, call.value);
    if (no) { said.textContent = no; call.focus(); return; }
    const rev = await savedRev();
    if (rev == null) return;
    const id = ctx.session().id;
    if (await run(() => ctx.api.keepVersion(id, { note: note.value, name: call.value.trim(), rev }), '')) {
      note.value = '';
      call.value = state.next || '';
      const made = state.versions.find((v) => v.n === state.made);
      const main = state.versions.find((v) => v.main);
      said.textContent = main === made ? `${versionTag(made)} is kept, and it is what players see.` : `${versionTag(made)} is kept. Play still opens ${versionTag(main)}, the main one you chose.`;
    }
  });
  function remove(v) {
    if (!globalThis.confirm(`Remove ${versionTag(v)} for good? Links to it stop working. Your map in the editor stays as it is.`)) return;
    run(() => ctx.api.changeVersion(ctx.session().id, v.n, 'remove'), `${versionTag(v)} is removed.`);
  }
  async function carryOn(v) {
    const rev = await savedRev();
    if (rev == null) return;
    if (state.changed && !globalThis.confirm(`Put ${versionTag(v)} back in the editor? What you have there now is not a version, so it is replaced. Keep it as a version first if you want it.`)) return;
    const id = ctx.session().id;
    if (await run(() => ctx.api.changeVersion(id, v.n, 'draft', { rev }), `${versionTag(v)} is back in the editor. Players see no change.`)) await ctx.reload(id);
  }

  return {
    dialog,
    async open() {
      const s = ctx.session();
      if (!s) return;
      state = null;
      said.textContent = '';
      note.value = '';
      call.value = '';
      render();
      now.textContent = 'Looking...';
      draft.textContent = '';
      dialog.showModal();
      await ctx.saveNow();
      try { state = await ctx.api.versions(s.id); } catch (err) { now.textContent = err?.message || 'The versions did not load.'; return; }
      render();
    },
  };
}

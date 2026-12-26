/**
 * COMMUNITY MAPS, phase A: the editor's player-mode chrome at /maps/make/ (js/builder/editor.js
 * mounts it when js/builder/player-mode.js isPlayerMode is true). The rules are in player-mode.js;
 * this file draws what players get instead of the admin pieces:
 *
 * - the quota bar ("2 of 5 maps", from maps/me) in the top bar;
 * - Save (the idle autosave at once), Rename (zone.set title; the site renames the hub to match)
 *   and Archive map;
 * - New map and "Start from a street": a map's name, then a template street (added here with
 *   street.add, the New street dialog) or a copy of one of Tiny Speck's streets (from
 *   assets/streets/index.json), which the site makes: POST maps/drafts {title, fork} copies the
 *   street (MapFork) and keeps basedOn. A client-side fork is refused for players;
 * - the admin pieces hidden: New draft (new hubs), the console link;
 * - phase A+ (scratchpad maps-art-share): "Shared with testers" (a switch for the open map: on, any
 *   player the maps gate allows may play it, never edit it) and Shared maps (the maps testers
 *   shared: title, by <author>, Play), a list in a dialog from the bar, also drawn into the site
 *   shell's [data-maps-shared] when the page has one.
 * - Propose for Ur (#1551, Austin 2026-12-18 pick A; ours: Glitch had no player maps): beside
 *   "Shared with testers", for a shared map, its maker proposes it for the world (and may withdraw
 *   it while it waits); the button then says where it stands: proposed, accepted or declined
 *   (maps/me's drafts carry `ur`). The site checks it is the player's own, shared map and keeps the
 *   pace (PlayerMaps propose, withdraw); the decision is the administrators', and linking a map into
 *   the world stays theirs too.
 * - Versions (js/builder/editor-versions.js): keep the map as v1, v2 ..., what players then get.
 * - Play as <character> (scratchpad maps-visit, Austin 2026-11-29: visit only): the bar's Play and
 *   each shared map's Play open the map as the signed-in player's online character
 *   (&as=online, js/map-visit.js: nothing there saves back), with "Fresh character" beside them for
 *   a fresh practice copy. The name comes from groddle/v1/me; with none, Play stays a fresh copy.
 *
 * ctx: { el, btn, field, root, bar, api, say, failed, searchStreets, streetGroups, session(), drafts(), setDrafts(list),
 *   openDraft(id, key), reloadDraft(id), commitZone(ops, label), closeDraft(), newStreet(), saveNow(), hide: [elements],
 *   playBtn, playTest({ fresh }) }.
 */
import { TITLE_MAX, draftCount, quotaFull, quotaWords, titleRefusal } from './player-mode.js?v=003f93e0';
import { sharedMapRows, sharedPlayUrl } from './shared-maps.js?v=55c66404';
import { versionsDialog } from './editor-versions.js?v=ccdb2b6e';

/** PURE: the quota bar's fill, 0 to 1. */
export function quotaShare(me) {
  const max = Number(me?.maxDrafts);
  if (!Number.isInteger(max) || max <= 0) return 0;
  return Math.min(1, Math.max(0, draftCount(me) / max));
}

/**
 * PURE: the Propose for Ur button for a draft row (maps/me's, with `ur`): { hidden, label, title,
 * pressed, disabled, action: 'propose' | 'withdraw' | null }. Hidden for no map, and for a map not
 * shared that was never proposed (it must be shared first).
 */
export function urButton(row) {
  const state = row?.ur?.state || null;
  if (!row || (!row.shared && !state)) return { hidden: true, label: 'Propose for Ur', title: '', pressed: false, disabled: true, action: null };
  if (state === 'proposed') return { hidden: false, label: 'Proposed for Ur', title: 'Waiting for review. Press to withdraw the proposal.', pressed: true, disabled: false, action: 'withdraw' };
  if (state === 'accepted') return { hidden: false, label: 'Accepted for Ur', title: 'This map was accepted for Ur.', pressed: true, disabled: true, action: null };
  if (state === 'declined') {
    return row.shared
      ? { hidden: false, label: 'Declined for Ur', title: 'This map was declined for Ur. Press to propose it again.', pressed: false, disabled: false, action: 'propose' }
      : { hidden: false, label: 'Declined for Ur', title: 'This map was declined for Ur. Share it to propose it again.', pressed: false, disabled: true, action: null };
  }
  return { hidden: false, label: 'Propose for Ur', title: 'Ask for this map to be considered for the world. It stays yours, and it stays shared.', pressed: false, disabled: false, action: 'propose' };
}

export function mountPlayerMode(ctx) {
  const { el, btn, field, root, api, say, failed } = ctx;
  for (const n of ctx.hide || []) if (n) n.hidden = true;
  ctx.bar.querySelector('.builder-back')?.setAttribute('hidden', '');
  let me = null;

  // —— The quota bar ——
  const fill = el('span', { class: 'builder-quota-fill' });
  const words = el('span', { class: 'builder-quota-words', 'data-builder-quota-words': '' });
  const quota = el('span', { class: 'builder-quota', role: 'meter', 'aria-label': 'Your maps', 'aria-valuemin': '0', 'data-builder-quota': '', title: 'Maps you have. Archive one to make room for another.' },
    el('span', { class: 'builder-quota-track', 'aria-hidden': 'true' }, fill), words);
  function drawQuota() {
    words.textContent = quotaWords(me);
    quota.hidden = !words.textContent;
    fill.style.width = `${Math.round(quotaShare(me) * 100)}%`;
    quota.setAttribute('aria-valuemax', String(me?.maxDrafts || 0));
    quota.setAttribute('aria-valuenow', String(draftCount(me)));
    quota.dataset.full = quotaFull(me) ? '1' : '';
  }
  async function refresh() {
    try {
      me = await api.me();
      // maps/me carries the player's maps; maps/drafts only when it did not.
      ctx.setDrafts(Array.isArray(me?.drafts) ? me.drafts : await api.drafts());
    } catch (err) { failed(err); }
    drawQuota();
    return me;
  }

  // —— Save, Archive, New map ——
  const newMapBtn = btn('New map', { class: 'builder-btn builder-primary', 'data-builder-new-map': '', 'aria-haspopup': 'dialog', title: 'A new map from a template street, or a copy of one of the game\'s streets' });
  const saveBtn = btn('Save', { 'data-builder-save': '', 'aria-keyshortcuts': 'Control+S Meta+S', title: 'Your map saves by itself 10 seconds after a change. Save sends it now.' });
  const renameBtn = btn('Details', { 'data-builder-rename': '', hidden: true, 'aria-haspopup': 'dialog', title: 'This map\'s name, and what it would take to bring it to Ur' });
  const archiveBtn = btn('Archive map', { 'data-builder-archive': '', hidden: true, title: 'Put this map away. It no longer counts toward your maps.' });
  const shareBtn = btn('Shared with testers', { class: 'builder-btn builder-share', 'data-builder-share': '', hidden: true, 'aria-pressed': 'false', title: 'When this is on, the other testers can play this map (never change it). Archiving a map stops sharing it.' });
  const proposeBtn = btn('Propose for Ur', { class: 'builder-btn builder-share builder-propose', 'data-builder-propose': '', hidden: true, 'aria-pressed': 'false' });
  const versionsBtn = btn('Versions', { 'data-builder-versions': '', hidden: true, 'aria-haspopup': 'dialog', title: 'Keep this map as it is now for players, and carry on in private' });
  const sharedBtn = btn('Shared maps', { 'data-builder-shared-open': '', 'aria-haspopup': 'dialog', title: 'Maps the testers shared: play them' });
  saveBtn.addEventListener('click', async () => {
    if (!ctx.session()) return say('Open one of your maps first.');
    await ctx.saveNow();
    const s = ctx.session();
    if (s && !s.pending.length && !s.error) say('Saved.');
  });
  archiveBtn.addEventListener('click', async () => {
    const s = ctx.session();
    if (!s) return;
    if (!globalThis.confirm(`Archive ${s.zone.title || 'this map'}? It leaves your list of maps.`)) return;
    try {
      await ctx.saveNow();
      await api.archive(s.id);
      ctx.closeDraft();
      await refresh();
      say(`${s.zone.title || 'The map'} is archived.`);
    } catch (err) { failed(err); }
  });
  const first = ctx.bar.querySelector('.builder-bar-group');
  first?.prepend(newMapBtn);
  first?.append(quota, sharedBtn);
  ctx.bar.querySelectorAll('.builder-bar-group')[1]?.append(saveBtn, renameBtn, shareBtn, versionsBtn, proposeBtn, archiveBtn);

  // —— Play as your character (a visit) or with a fresh one ——
  let character = '';
  const freshBtn = btn('Fresh character', { 'data-builder-play-fresh': '', disabled: true, title: 'Play-test the saved map with a fresh character, in a new tab' });
  if (ctx.playBtn) {
    ctx.playBtn.after(freshBtn);
    freshBtn.addEventListener('click', () => ctx.playTest?.({ fresh: true }));
    // Fresh character is open exactly when Play is.
    const mirror = () => { freshBtn.disabled = ctx.playBtn.disabled; };
    mirror();
    if (typeof MutationObserver === 'function') new MutationObserver(mirror).observe(ctx.playBtn, { attributes: true, attributeFilter: ['disabled'] });
  }
  async function loadCharacter() {
    try {
      const r = await api.call('me');
      character = r?.signedIn === true ? String(r.player?.name || '').trim() : '';
    } catch { character = ''; }
    if (character && ctx.playBtn) {
      ctx.playBtn.textContent = `Play as ${character}`;
      ctx.playBtn.title = `Play-test the saved map as ${character}, in a new tab. Nothing there is saved to your character.`;
      ctx.playBtn.dataset.builderPlayAs = character;
    }
    if (sharedCache) {
      drawShared(sharedCache, sharedList, sharedNote);
      if (shellList) drawShellList(sharedCache);
    }
  }

  // —— Shared with testers (the open map) ——
  const draftRow = () => (ctx.drafts?.() || []).find((d) => d.id === ctx.session()?.id) || null;
  // —— Versions (the open map) ——
  const versions = versionsDialog({ el, btn, field, root, api, session: ctx.session, shared: () => Boolean(draftRow()?.shared), saveNow: ctx.saveNow, refresh, reload: ctx.reloadDraft });
  versionsBtn.addEventListener('click', () => versions.open());
  function drawShare() {
    const on = Boolean(draftRow()?.shared);
    shareBtn.setAttribute('aria-pressed', String(on));
    shareBtn.dataset.on = on ? '1' : '';
    drawPropose();
  }
  function drawPropose() {
    const b = urButton(ctx.session() ? draftRow() : null);
    proposeBtn.hidden = b.hidden;
    proposeBtn.textContent = b.label;
    proposeBtn.title = b.title;
    proposeBtn.setAttribute('aria-pressed', String(b.pressed));
    proposeBtn.disabled = b.disabled;
    proposeBtn.dataset.action = b.action || '';
    proposeBtn.dataset.state = draftRow()?.ur?.state || '';
  }
  proposeBtn.addEventListener('click', async () => {
    const s = ctx.session();
    const action = proposeBtn.dataset.action;
    if (!s || !action || typeof api.propose !== 'function') return;
    const name = s.zone.title || 'This map';
    if (action === 'withdraw' && !globalThis.confirm(`Withdraw ${name} from Ur? You can propose it again later.`)) return;
    proposeBtn.disabled = true;
    try {
      await api.propose(s.id, action === 'propose');
      await refresh();
      say(action === 'propose' ? `${name} is proposed for Ur. This button shows when it has been reviewed.` : `${name} is no longer proposed for Ur.`);
    } catch (err) { failed(err); }
    drawPropose();
  });
  shareBtn.addEventListener('click', async () => {
    const s = ctx.session();
    if (!s) return;
    const on = !draftRow()?.shared;
    shareBtn.disabled = true;
    try {
      await ctx.saveNow();
      await api.share(s.id, on);
      await refresh();
      say(on ? `${s.zone.title || 'This map'} is shared: the other testers can play it from Shared maps.` : `${s.zone.title || 'This map'} is no longer shared.`);
    } catch (err) { failed(err); }
    shareBtn.disabled = false;
    drawShare();
    if (sharedDialog.open || shellList) loadShared();
  });

  // —— Shared maps: a dialog from the bar, and the site shell's list when it has one ——
  const sharedList = el('ul', { class: 'builder-shared', 'aria-label': 'Shared maps', 'data-builder-shared': '' });
  const sharedNote = el('p', { class: 'builder-sub', role: 'status', 'aria-live': 'polite', 'data-builder-shared-note': '' });
  const sharedDialog = el('dialog', { class: 'builder-dialog', 'aria-labelledby': 'builder-shared-title', 'data-builder-shared-dialog': '' },
    el('h2', { id: 'builder-shared-title', text: 'Shared maps' }),
    el('p', { class: 'builder-sub', text: 'Maps the testers shared. Playing one is a visit: nothing you collect there is kept, whether you play as your character or a fresh one.' }),
    sharedNote, sharedList,
    el('div', { class: 'builder-row' }, el('span'), el('button', { type: 'button', class: 'builder-btn', text: 'Close', onclick: () => sharedDialog.close() })));
  root.append(sharedDialog);
  const shellList = globalThis.document?.querySelector?.('[data-maps-shared]') || null;
  function drawShared(list, into, note) {
    // "by you" for the player's own: their maps' owner id (maps/me's drafts, or the m<user id>- of a map's id).
    const mine = (ctx.drafts?.() || [])[0];
    const meId = Number(mine?.owner) || Number(/^m(\d+)-/.exec(String(mine?.id || ctx.session()?.id || ''))?.[1]) || null;
    const rows = sharedMapRows(list, { me: meId });
    into.replaceChildren(...rows.map((r) => el('li', { class: 'builder-shared-row', 'data-map': r.id },
      el('span', { class: 'builder-shared-what' },
        el('b', { class: 'builder-shared-title', text: r.title }),
        el('span', { class: 'builder-sub', text: r.byline })),
      character
        ? el('span', { class: 'builder-shared-plays' },
          el('a', { class: 'builder-btn builder-primary builder-shared-play', href: sharedPlayUrl(r.id, { as: 'online' }), target: '_blank', rel: 'noopener', 'data-builder-shared-play': r.id, 'data-play-as': 'online', 'aria-label': `Play ${r.title} ${r.byline}, as ${character}` }, `Play as ${character}`),
          el('a', { class: 'builder-btn builder-shared-fresh', href: sharedPlayUrl(r.id), target: '_blank', rel: 'noopener', 'data-builder-shared-fresh': r.id, 'aria-label': `Play ${r.title} ${r.byline}, with a fresh character` }, 'Fresh character'))
        : el('a', { class: 'builder-btn builder-primary builder-shared-play', href: sharedPlayUrl(r.id), target: '_blank', rel: 'noopener', 'data-builder-shared-play': r.id, 'aria-label': `Play ${r.title} ${r.byline}` }, 'Play'))));
    if (note) note.textContent = rows.length ? '' : 'No maps are shared yet. Share one of yours with the switch beside Archive map.';
    return rows;
  }
  let sharedCache = null;
  async function loadShared() {
    sharedNote.textContent = 'Looking for shared maps...';
    try { sharedCache = await api.shared(); } catch (err) { sharedNote.textContent = err?.message || 'The shared maps did not load.'; return []; }
    const rows = drawShared(sharedCache, sharedList, sharedNote);
    if (shellList) drawShellList(sharedCache);
    return rows;
  }
  function drawShellList(list) {
    let ul = shellList.querySelector('[data-builder-shared]');
    if (!ul) {
      ul = el('ul', { class: 'builder-shared', 'aria-label': 'Shared maps', 'data-builder-shared': '' });
      shellList.append(ul);
    }
    let note = shellList.querySelector('[data-builder-shared-note]');
    if (!note) { note = el('p', { class: 'builder-sub', 'data-builder-shared-note': '' }); ul.before(note); }
    drawShared(list, ul, note);
  }
  sharedBtn.addEventListener('click', () => {
    sharedDialog.showModal();
    loadShared();
  });
  if (shellList) loadShared();

  // —— Rename ——
  const newName = el('input', { type: 'text', name: 'map-rename', maxlength: String(TITLE_MAX), required: true, autocomplete: 'off' });
  const idea = el('textarea', { name: 'map-proposal', rows: '7', maxlength: '4000', placeholder: 'Where it would open, who may go, what it would change.' });
  const renameNote = el('p', { class: 'builder-sub', role: 'status', 'aria-live': 'polite' });
  const renameForm = el('form', { class: 'builder-form' }, field('Map name', newName), field('If it came to Ur (optional)', idea),
    el('p', { class: 'builder-sub', text: 'What it would take to bring this map into the game. Anybody can read it on the map\'s own page.' }), renameNote,
    el('div', { class: 'builder-row' }, el('button', { type: 'submit', class: 'builder-btn builder-primary', text: 'Save' }), el('button', { type: 'button', class: 'builder-btn', text: 'Cancel', onclick: () => renameDialog.close() })));
  const renameDialog = el('dialog', { class: 'builder-dialog', 'aria-labelledby': 'builder-rename-title', 'data-builder-rename-dialog': '' }, el('h2', { id: 'builder-rename-title', text: 'About this map' }), renameForm);
  root.append(renameDialog);
  renameBtn.addEventListener('click', () => {
    const s = ctx.session();
    if (!s) return;
    newName.value = s.zone.title || '';
    idea.value = s.zone.proposal || '';
    renameNote.textContent = '';
    renameDialog.showModal();
    newName.select();
  });
  renameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const s = ctx.session();
    const t = newName.value.trim();
    const why = titleRefusal(t);
    if (why) { renameNote.textContent = why; return; }
    if (s && t !== s.zone.title) ctx.commitZone([{ op: 'zone.set', set: { title: t } }], 'rename');
    const said = idea.value.trim();
    if (s && said !== (s.zone.proposal || '')) ctx.commitZone([said ? { op: 'zone.set', set: { proposal: said } } : { op: 'zone.set', set: {}, unset: ['proposal'] }], 'note for Ur');
    renameDialog.close();
  });

  // —— The New map dialog (also "Start from this street") ——
  const title = el('input', { type: 'text', name: 'map-title', maxlength: String(TITLE_MAX), required: true, autocomplete: 'off', placeholder: 'Mossy Hollow' });
  const fromTemplate = el('input', { type: 'radio', name: 'map-start', value: 'template', checked: true });
  const fromStreet = el('input', { type: 'radio', name: 'map-start', value: 'street' });
  const search = el('input', { type: 'search', name: 'map-street-search', 'aria-label': 'A street from the game', placeholder: 'Find a street', autocomplete: 'off', spellcheck: 'false' });
  const results = el('div', { class: 'builder-results builder-regions', 'aria-label': 'Streets from the game', 'data-builder-map-streets': '' });
  const chosen = el('p', { class: 'builder-sub', 'data-builder-map-chosen': '' });
  const note = el('p', { class: 'builder-sub', role: 'status', 'aria-live': 'polite' });
  const streetPart = el('div', { class: 'builder-form', hidden: true }, search, results, chosen,
    el('p', { class: 'builder-sub', text: 'A copy is yours to change: the game\'s own street stays as it is.' }));
  const form = el('form', { class: 'builder-form' },
    field('Map name', title),
    el('fieldset', { class: 'builder-fieldset' }, el('legend', { text: 'Start from' }),
      el('label', { class: 'builder-check' }, fromTemplate, ' A template street (meadow, forest, cave and more)'),
      el('label', { class: 'builder-check' }, fromStreet, ' A copy of one of the game\'s streets')),
    streetPart,
    note,
    el('div', { class: 'builder-row' }, el('button', { type: 'submit', class: 'builder-btn builder-primary', text: 'Make it' }), el('button', { type: 'button', class: 'builder-btn', text: 'Cancel', onclick: () => dialog.close() })));
  const dialog = el('dialog', { class: 'builder-dialog', 'aria-labelledby': 'builder-map-title', 'data-builder-new-map-dialog': '' }, el('h2', { id: 'builder-map-title', text: 'New map' }), form);
  root.append(dialog);
  let pick = null; // { tsid, label }
  let streetsList = null;
  async function fillStreets() {
    if (!streetsList) {
      try { streetsList = await api.streets(); } catch (err) { failed(err); streetsList = []; }
    }
    // #968: every street, by region (folding groups, the search on top); a search opens its groups.
    const query = search.value.trim();
    const found = ctx.searchStreets(streetsList, query, Infinity);
    results.replaceChildren(...(found.length ? ctx.streetGroups(el, found, (s) => el('button', {
      type: 'button',
      class: 'builder-result',
      'data-tsid': s.tsid,
      'aria-pressed': String(pick?.tsid === s.tsid),
      onclick: () => choose(s),
    }, el('b', { text: s.label })), { open: Boolean(query) }) : [el('p', { class: 'builder-sub', text: 'No street by that name.' })]));
  }
  function choose(s) {
    pick = s ? { tsid: s.tsid, label: s.label } : null;
    chosen.textContent = pick ? `Copying ${pick.label}.` : 'Pick a street.';
    if (pick && !title.dataset.touched) title.value = `${pick.label} Remix`.slice(0, TITLE_MAX);
    for (const b of results.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.tsid === pick?.tsid));
  }
  const showPart = () => { streetPart.hidden = !fromStreet.checked; if (fromStreet.checked) fillStreets(); };
  fromTemplate.addEventListener('change', showPart);
  fromStreet.addEventListener('change', showPart);
  search.addEventListener('input', fillStreets);
  title.addEventListener('input', () => { title.dataset.touched = '1'; });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    note.textContent = '';
    const street = fromStreet.checked;
    if (street && !pick) { note.textContent = 'Pick a street to copy.'; return; }
    if (quotaFull(me)) { note.textContent = `You have ${quotaWords(me)}. Archive one to make another.`; return; }
    const name = title.value.trim();
    const why = titleRefusal(name);
    if (why) { note.textContent = why; return; }
    try {
      // The site makes the map (its id, hub 899 named after it) and, from a street, the copy.
      const zone = await api.create(street ? { title: name, fork: pick.tsid } : { title: name });
      if (!zone?.id) throw new Error('The map was not made. Try again in a moment.');
      dialog.close();
      await refresh();
      await ctx.openDraft(zone.id, zone.streets?.[0]?.key || '');
      if (street) say(`${name} is made from a copy of ${pick.label}. It saves as you go.`);
      else { say(`${name} is made. Pick a template for its first street.`); ctx.newStreet(); }
    } catch (err) { note.textContent = err?.message || 'That did not work.'; }
  });

  function open({ tsid = '', label = '' } = {}) {
    title.value = '';
    delete title.dataset.touched;
    search.value = '';
    note.textContent = quotaFull(me) ? `You have ${quotaWords(me)}. Archive one to make another.` : '';
    fromStreet.checked = Boolean(tsid);
    fromTemplate.checked = !tsid;
    choose(tsid ? { tsid, label } : null);
    showPart();
    dialog.showModal();
    title.focus();
  }
  newMapBtn.addEventListener('click', () => open());

  /** The draft on screen changed: Archive shows for an open map. */
  function onDraft() {
    archiveBtn.hidden = !ctx.session();
    renameBtn.hidden = !ctx.session();
    shareBtn.hidden = !ctx.session();
    versionsBtn.hidden = !ctx.session();
    drawShare();
  }
  drawQuota();
  loadCharacter();
  return {
    refresh,
    onDraft,
    open,
    me: () => me,
    /** The signed-in character's name the maps play as ('' plays a fresh copy). */
    playAs: () => character,
    dialog,
    sharedDialog,
    loadShared,
  };
}

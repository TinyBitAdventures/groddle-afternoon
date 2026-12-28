/**
 * COMMUNITY MAPS: versions (Austin 2026-12-22: "continue to see the current created map as v1 next to a finely
 * retuned and reworked v2. With ways for users to try out any version they'd like"). Ours: Glitch had no player
 * maps. The site keeps them (src/MapVersions.php); a play opens the main one, or ?v=<name>. A version has a
 * place in the order kept (n) and a name players see ("2", "2.1"; the site's MapVersions::NAME).
 *
 * This is the player's half: what the play bundle says of a map's versions, the address of each, and the switch in
 * the banner over the game (js/builder/draft-play.js). Switching is a new page, so each version starts from its
 * own fresh practice copy (js/practice-mode.js) and nothing done on one follows the player into another.
 */
export const VERSION_COPY = Object.freeze({
  gone: 'That version of this map is not here',
  goneWhy: 'Its maker may have taken it down. You can still play the map as it is now.',
  main: 'Play the map',
  maps: 'Community creations',
  open: (n) => `Version ${n}. Try another version of this map`,
  title: 'Versions of this map',
  here: 'You are here',
  fresh: 'Each version starts from the beginning.',
});

/** What a version may be called (the site's MapVersions::NAME). */
export const VERSION_NAME = /^(?:[1-9]\d?|0(?=\.))(?:\.[1-9]\d?)?$/;

/** PURE: the version an address asks for: its name, 'draft' (its maker's own), '' (the main one), or 'bad'. */
export function versionParam(search) {
  const p = search instanceof URLSearchParams ? search : new URLSearchParams(String(search || ''));
  if (!p.has('v')) return '';
  const v = String(p.get('v') || '');
  return v === 'draft' || VERSION_NAME.test(v) ? v : 'bad';
}

/** PURE: the bundle's versions, newest first, anything odd left out: [{ n, name, note, main, newest }]. */
export function versionsFrom(draft) {
  return (Array.isArray(draft?.versions) ? draft.versions : [])
    .filter((v) => Number.isInteger(v?.n) && v.n > 0)
    .map((v) => ({ n: v.n, name: VERSION_NAME.test(String(v.name ?? '')) ? String(v.name) : String(v.n), note: String(v.note || '').trim().slice(0, 200), main: v.main === true, newest: v.newest === true }))
    .sort((a, b) => b.n - a.n);
}

/** PURE: a version as players read it: "v2.1" (one without a name goes by its number). */
export const versionTag = (v) => `v${v.name || v.n}`;

/** PURE: a version's name in a list: "v2, newest". */
export const versionName = (v) => `${versionTag(v)}${v.newest ? ', newest' : ''}`;

/**
 * PURE: this page's address for another version of its map: the visit (as=), the way back (gate=) and the rest stay;
 * where the player stood does not, since streets move between versions. The main version is the plain address.
 */
export function versionHref(href, version = null) {
  const url = new URL(String(href));
  for (const k of ['v', 'street', 'streetx', 'streety']) url.searchParams.delete(k);
  if (version && !version.main) url.searchParams.set('v', String(version.name || version.n));
  return `${url.pathname}${url.search}`;
}

/** The banner's version switch, or null for a map with fewer than two versions. */
export function versionSwitch(doc, { version = null, versions = [], href = doc?.location?.href } = {}) {
  if (!doc?.createElement || versions.length < 2 || !href) return null;
  const el = (tag, css, text = '') => {
    const n = doc.createElement(tag);
    if (css) n.style.cssText = css;
    if (text) n.textContent = text;
    return n;
  };
  const wrap = el('span', 'position:relative;display:inline-flex');
  wrap.dataset.mapVersions = String(versions.length);
  const mine = versions.find((v) => v.n === version) || null;
  const btn = el('button', 'font:inherit;color:inherit;background:rgba(251,250,242,0.14);border:1px solid rgba(251,250,242,0.45);border-radius:999px;padding:1px 9px;min-height:24px;cursor:pointer;white-space:nowrap');
  btn.type = 'button';
  btn.textContent = `${mine ? versionTag(mine) : 'Your draft'} ▾`;
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');
  btn.setAttribute('aria-label', mine ? VERSION_COPY.open(mine.name || mine.n) : VERSION_COPY.title);
  btn.dataset.mapVersionSwitch = '';
  const pop = el('div', 'position:absolute;left:0;bottom:calc(100% + 12px);width:min(290px,calc(100vw - 24px));max-height:min(60vh,360px);overflow:auto;box-sizing:border-box;padding:12px 14px;border-radius:14px;background:#fbfaf2;color:#2f3a2b;box-shadow:0 6px 24px rgba(0,0,0,.32);white-space:normal;font-size:13px');
  pop.hidden = true;
  pop.setAttribute('role', 'group');
  pop.setAttribute('aria-label', VERSION_COPY.title);
  pop.append(el('b', 'display:block;font-size:14px', VERSION_COPY.title));
  const list = el('ul', 'list-style:none;margin:6px 0;padding:0');
  for (const v of versions) {
    const li = el('li', 'padding:6px 0;border-top:1px solid rgba(47,58,43,.14)');
    const here = v.n === version;
    const name = here ? el('b', '', versionName(v)) : el('a', 'color:#2f6130;font-weight:700;text-decoration:underline;display:inline-block;padding:3px 0', versionName(v));
    if (here) li.append(name, el('span', 'color:#5d6857;font-weight:600', ` · ${VERSION_COPY.here}`));
    else {
      name.href = versionHref(href, v);
      name.dataset.mapVersion = String(v.name || v.n);
      li.append(name);
    }
    if (v.note) li.append(el('span', 'display:block;font-weight:500;color:#4a5545', v.note));
    list.append(li);
  }
  pop.append(list, el('span', 'display:block;font-weight:500;color:#5d6857;font-size:12px', VERSION_COPY.fresh));
  const show = (on) => {
    pop.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    // Over the pills beside the banner while it is open.
    if (wrap.parentElement) wrap.parentElement.style.zIndex = on ? '10000' : '9999';
    if (!on) return;
    // Kept inside the window whatever the banner's width (a phone's wraps).
    pop.style.left = '0px';
    const r = pop.getBoundingClientRect?.();
    const over = r ? r.right - ((doc.defaultView?.innerWidth || 0) - 12) : 0;
    if (over > 0) pop.style.left = `${-Math.min(over, r.left - 12)}px`;
  };
  btn.addEventListener('click', () => show(pop.hidden));
  // The game's own keys and clicks never see what happens in here.
  for (const t of ['keydown', 'keyup', 'pointerdown', 'mousedown', 'touchstart']) {
    wrap.addEventListener(t, (e) => {
      if (t === 'keydown' && e.key === 'Escape' && !pop.hidden) { show(false); btn.focus(); }
      e.stopPropagation();
    });
  }
  doc.addEventListener('pointerdown', (e) => { if (!wrap.contains(e.target)) show(false); }, true);
  wrap.append(btn, pop);
  return wrap;
}

/**
 * The card for a version that is not there: said plainly, with the map as it is now and the list. Never resolves,
 * so the game never starts somewhere the player did not ask for (as a refused visit, js/map-visit.js).
 */
export function versionGone(doc, { href = doc?.location?.href } = {}) {
  const el = (tag, css, text = '') => {
    const n = doc.createElement(tag);
    n.style.cssText = css;
    if (text) n.textContent = text;
    return n;
  };
  const card = el('div', 'position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:16px;visibility:visible;background:rgba(30,38,28,0.72);font:15px/1.45 Nunito,"Trebuchet MS",system-ui,sans-serif');
  card.id = 'map-version-gone';
  card.setAttribute('role', 'alertdialog');
  card.setAttribute('aria-labelledby', 'map-version-gone-title');
  const box = el('div', 'max-width:420px;width:100%;box-sizing:border-box;padding:20px 22px;border-radius:14px;background:#fbfaf2;color:#2f3a2b;box-shadow:0 8px 30px rgba(0,0,0,.35)');
  const title = el('h2', 'margin:0 0 8px;font-size:19px', VERSION_COPY.gone);
  title.id = 'map-version-gone-title';
  const row = el('div', 'display:flex;flex-wrap:wrap;gap:14px;align-items:center');
  const play = el('a', 'padding:8px 14px;border-radius:999px;background:#3c6b35;color:#fbfaf2;font-weight:700;text-decoration:none', VERSION_COPY.main);
  play.href = versionHref(href);
  const maps = el('a', 'color:#3c6b35;font-weight:700', VERSION_COPY.maps);
  maps.href = '/creations/';
  row.append(play, maps);
  box.append(title, el('p', 'margin:0 0 16px', VERSION_COPY.goneWhy), row);
  card.append(box);
  doc.body.append(card);
  return new Promise(() => {});
}

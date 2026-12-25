/**
 * What a demo's screen is made of, taken inside the game's page (record.mjs evaluates these: each must stand alone).
 */

/** The page's HTML as it looks now: what shows and what holds it, no scripts, the street as a still picture. */
export function freeze(bg) {
  const seen = (globalThis.gdSeen ||= new Set());
  const street = document.querySelector('#game-root canvas');
  const shows = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getClientRects().length > 0;
  const kept = new Set();
  for (const e of document.body.querySelectorAll('*')) {
    if (!shows(e)) continue;
    // A list's rows far under what shows are left out.
    if (e.getBoundingClientRect().top > innerHeight * 2) continue;
    for (let x = e; x && x !== document.body && !kept.has(x); x = x.parentElement) kept.add(x);
  }
  const NEVER = /^(SCRIPT|STYLE|LINK|TEMPLATE|IFRAME|VIDEO|AUDIO|NOSCRIPT|META)$/;
  const attrs = (e) => Object.fromEntries([...e.attributes].filter((a) => !/^on/i.test(a.name)).map((a) => [a.name, a.value]));
  const picture = (c) => {
    const img = document.createElement('img');
    for (const a of c.attributes) if (!/^(width|height)$/.test(a.name)) img.setAttribute(a.name, a.value);
    const r = getComputedStyle(c);
    if (c === street) { img.setAttribute('data-gd-street', bg); img.style.cssText = 'position:absolute;left:0;top:0;width:100vw;height:100vh;'; return img; }
    img.style.width = r.width; img.style.height = r.height;
    try { img.src = c.toDataURL('image/webp', 0.9); } catch { /* a tainted canvas stays empty */ }
    return img;
  };
  const copy = (e) => {
    if (NEVER.test(e.tagName)) return null;
    if (!kept.has(e)) {
      // An empty shell, out of sight as it was: first-child and nth-child rules still count it, and one that held room holds it.
      const shell = e.cloneNode(false);
      for (const a of ['src', 'srcset', 'poster']) shell.removeAttribute(a);
      const s = getComputedStyle(e);
      const r = e.getClientRects().length ? e.getBoundingClientRect() : null;
      if (!r || s.position === 'fixed' || s.position === 'absolute') shell.style.setProperty('display', 'none', 'important');
      else { shell.style.setProperty('visibility', 'hidden', 'important'); for (const [k, v] of [['box-sizing', 'border-box'], ['width', `${e.offsetWidth ?? r.width}px`], ['height', `${e.offsetHeight ?? r.height}px`]]) shell.style.setProperty(k, v, 'important'); }
      return shell;
    }
    seen.add(e);
    if (e.tagName === 'CANVAS') return picture(e);
    const out = e.cloneNode(false);
    for (const a of [...out.attributes]) if (/^on/i.test(a.name)) out.removeAttribute(a.name);
    if (e.tagName === 'INPUT') { out.setAttribute('value', e.value); if (e.checked) out.setAttribute('checked', ''); else out.removeAttribute('checked'); }
    if (e.tagName === 'IMG' && e.src.startsWith('blob:')) {
      const c = document.createElement('canvas'); c.width = e.naturalWidth; c.height = e.naturalHeight;
      try { c.getContext('2d').drawImage(e, 0, 0); out.src = c.toDataURL('image/webp', 0.9); } catch { /* left out */ }
    }
    if (e.scrollTop || e.scrollLeft) out.setAttribute('data-gd-scroll', `${e.scrollTop},${e.scrollLeft}`);
    if (e.tagName === 'TEXTAREA') { out.textContent = e.value; return out; }
    for (const n of e.childNodes) {
      if (n.nodeType === 3) out.append(n.data);
      else if (n.nodeType === 1) { const c = copy(n); if (c) out.append(c); }
    }
    return out;
  };
  const body = document.createElement('div');
  for (const n of document.body.children) { const c = copy(n); if (c) body.append(c); }
  // The rules this screen uses, noted now: a window that closes takes its elements with it.
  const used = (globalThis.gdRules ||= new Set());
  const bare = (s) => s.replace(/::[\w-]+(\([^)]*\))?/g, '').replace(/:(hover|active|focus-visible|focus-within|focus|visited|before|after|placeholder-shown)\b/g, '') || '*';
  const all = [document.documentElement, document.body, ...kept];
  const walk = (rules) => {
    for (const r of rules) {
      if (r.selectorText !== undefined) {
        if (used.has(r)) continue;
        let hit = true;
        try { hit = [...document.querySelectorAll(bare(r.selectorText).replace(/(^|,|\s|>)\s*(?=,|$)/g, '$1*'))].some((e) => kept.has(e) || e === all[0] || e === all[1]); } catch { hit = true; }
        if (hit) used.add(r);
      } else if (r.cssRules) walk(r.cssRules);
    }
  };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch { /* not readable */ } }
  return { html: body.innerHTML, root: attrs(document.documentElement), body: attrs(document.body) };
}

/** Every rule the screens used, in the page's own order, with addresses from the site's root. */
export function usedCss(base) {
  const used = globalThis.gdRules || new Set();
  const local = (text, href) => text.replace(/url\((['"]?)([^'")]+)\1\)/g, (m, q, u) => (/^(data:|#)/.test(u) ? m : `url("${new URL(u, href || base).href.replace(base, '')}")`));
  const out = [];
  const walk = (rules, href) => {
    const got = [];
    for (const r of rules) {
      if (r.selectorText !== undefined) { if (used.has(r)) got.push(local(r.cssText, href)); }
      else if (r instanceof CSSFontFaceRule) got.push(local(r.cssText, href));
      else if (r instanceof CSSKeyframesRule) continue;
      else if (r.cssRules) { const inner = walk(r.cssRules, href); if (inner.length) got.push(`${r.cssText.slice(0, r.cssText.indexOf('{'))}{${inner.join('\n')}}`); }
    }
    return got;
  };
  for (const s of document.styleSheets) { try { out.push(...walk(s.cssRules, s.href)); } catch { /* not readable */ } }
  let css = out.join('\n');
  // The tokens nothing uses go (the game has over a thousand): again and again, as one token names another.
  for (let i = 0; i < 6; i += 1) {
    const named = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    const next = css.replace(/(^|[{;])\s*(--[\w-]+)\s*:[^;{}]*;/g, (m, a, name) => (named.has(name) ? m : a));
    if (next === css) break;
    css = next;
  }
  return css;
}

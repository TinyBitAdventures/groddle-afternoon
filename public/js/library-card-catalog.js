/**
 * Local Group Library Card Catalog (#1385 / I509 / I470, Testers' Lab Beta):
 * Pure rules: Lab-only feature flag, local Group Library book index builder (title, author,
 * short blurb / first line, bay & shelf location), and multi-token search + bay filtering.
 * No Pixi, no DOM.
 */

import { testerLabAllowed } from './tester-lab.js?v=24e6b2ea';
import { LIBRARY_ROW_SHARES, LIBRARY_TEXT, bookBay } from './group-hall-library.js?v=170a4761';

export const CARD_CATALOG_FEATURE_ID = 'library-card-catalog';
export const CARD_CATALOG_FLAG_KEY = 'groddle_lab_card_catalog_flag';
export const CARD_CATALOG_BLURB_MAX = 120;

export const CARD_CATALOG_TEXT = Object.freeze({
  kicker: 'Group Library · Lab Beta',
  title: (group) => (group ? `${group}'s Card Catalog` : 'Library Card Catalog'),
  label: 'Card Catalog',
  subtitle: 'Search every book shelved in this Library',
  verb: 'Search catalog',
  verbTip: 'Search every book shelved in this Group Library',
  searchPlaceholder: 'Search by title, author, text, or bay...',
  allBays: 'All bays',
  emptyLibrary: 'No books are shelved in this Group Library yet. Bind a written note into a book and shelve it in any bay.',
  noMatches: (q) => `No books in this Library match "${q}".`,
  noMatchesInBay: (bayLabel) => `No books are shelved in ${bayLabel} yet.`,
  clearSearch: 'Clear search',
  read: 'Read',
  inspectBay: 'Open bay',
  shelfAt: (bayLabel, shelf) => `${bayLabel} · Shelf ${shelf}`,
  countAll: (total) => `${total} ${total === 1 ? 'book' : 'books'} indexed in this Library`,
  countShown: (shown, total) => `Showing ${shown} of ${total} ${total === 1 ? 'book' : 'books'}`,
  enabledToast: 'Group Library Card Catalog enabled! Visit any Group Library and click its Card Catalog.',
  disabledToast: 'Group Library Card Catalog disabled.',
  flagOnLabel: 'Feature Flag: ON (Disable)',
  flagOffLabel: 'Enable Card Catalog Flag',
});

/* ------------------------------------------------------------------ */
/* Lab-only Feature Flag (mirrors finder.js)                          */
/* ------------------------------------------------------------------ */

export function cardCatalogFlagOn() {
  try {
    return globalThis.localStorage?.getItem(CARD_CATALOG_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

export function setCardCatalogFlag(on) {
  try {
    if (on) globalThis.localStorage?.setItem(CARD_CATALOG_FLAG_KEY, '1');
    else globalThis.localStorage?.removeItem(CARD_CATALOG_FLAG_KEY);
  } catch { /* ignore storage errors */ }
  return Boolean(on);
}

/**
 * Group Library Card Catalog is strictly gated behind its Lab feature flag AND Testers' Lab
 * eligibility (>25 report points or admin online; or ?qa=testerlab / ?cardcatalog=1 in solo QA).
 */
export function cardCatalogEnabled(engine) {
  if (!engine) return false;
  if (engine.mode !== 'multiplayer' && String(engine.param?.('cardcatalog') || '') === '1') {
    return true;
  }
  if (!testerLabAllowed(engine)) return false;
  return cardCatalogFlagOn();
}

/* ------------------------------------------------------------------ */
/* Book blurb, shelf slot, index & search (pure)                      */
/* ------------------------------------------------------------------ */

/**
 * PURE: short blurb / first line from a book's pages list or raw blurb string,
 * collapsed to plain single-line text capped at `maxChars`.
 */
export function bookBlurb(pagesOrText, maxChars = CARD_CATALOG_BLURB_MAX) {
  const cap = Math.max(20, Math.floor(Number(maxChars) || CARD_CATALOG_BLURB_MAX));
  let raw = '';
  if (typeof pagesOrText === 'string') {
    raw = pagesOrText;
  } else if (Array.isArray(pagesOrText)) {
    for (const p of pagesOrText) {
      const body = String(p?.body ?? '').trim();
      if (body) {
        raw = body;
        break;
      }
    }
    if (!raw && pagesOrText[0]?.title) raw = String(pagesOrText[0].title);
  }
  const firstLine = String(raw || '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim())
    .find(Boolean) || '';
  const chars = Array.from(firstLine);
  if (chars.length <= cap) return firstLine;
  return `${chars.slice(0, cap - 3).join('').trimEnd()}...`;
}

/**
 * PURE: 1-based shelf number (Shelf 1 = bottom sill .. Shelf 5 = top arch) for the `index`-th
 * book in a bay, matching `libraryShelfSpots` (bottom-up order of LIBRARY_ROW_SHARES).
 */
export function shelfRowForIndex(index) {
  const idx = Math.max(0, Math.floor(Number(index) || 0));
  const shares = [...LIBRARY_ROW_SHARES].reverse();
  let seen = 0;
  for (let i = 0; i < shares.length; i += 1) {
    seen += shares[i];
    if (idx < seen) return i + 1;
  }
  return shares.length;
}

/**
 * PURE: build the searchable index for every book currently shelved in a Group Library.
 * `rows`: normalized `libraryRows(data)` ({ books, ... }); `bays`: `libraryBays(data)` ([{ bay, name, label, count }]).
 */
export function buildCardCatalogIndex(rows = {}, bays = []) {
  const books = Array.isArray(rows?.books) ? rows.books : Array.isArray(rows) ? rows : [];
  const bayMap = new Map((Array.isArray(bays) ? bays : []).map((b) => [Number(b.bay), String(b.label || LIBRARY_TEXT.bay(b.bay))]));
  const perBayIndex = new Map();
  return books.map((b) => {
    const bay = bookBay(b);
    const slot = perBayIndex.get(bay) || 0;
    perBayIndex.set(bay, slot + 1);
    const bayLabel = bayMap.get(bay) || LIBRARY_TEXT.bay(bay);
    const shelf = shelfRowForIndex(slot);
    const title = String(b.title || '').trim();
    const by = String(b.by || '').trim();
    const rawPages = Array.isArray(b.pageTexts) ? b.pageTexts : Array.isArray(b.pages) ? b.pages : [];
    const pageTexts = rawPages.map((p, i) => ({
      page: i + 1,
      title: String(p?.title || ''),
      body: String(p?.body || ''),
    }));
    const blurb = bookBlurb(b.blurb || (pageTexts.length ? pageTexts : b.pages) || '');
    const pageCount = Array.isArray(b.pages)
      ? b.pages.length
      : Math.max(0, Math.floor(Number(b.pages) || pageTexts.length || 0));
    const shelvedBy = String(b.shelvedBy?.name || '').trim();
    return {
      key: String(b.key || ''),
      title,
      by,
      blurb,
      pageTexts,
      pages: pageCount,
      cover: String(b.cover || 'blue'),
      bay,
      bayLabel,
      shelf,
      shelvedBy,
      location: CARD_CATALOG_TEXT.shelfAt(bayLabel, shelf),
    };
  });
}

function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanLine(s) {
  return String(s || '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenPattern(t) {
  return Array.from(t).map((ch) => escapeRe(ch)).join("['’`]?");
}

function findMatchOffset(text, tokens) {
  if (tokens.length > 1) {
    const phraseRe = new RegExp(tokens.map(tokenPattern).join('[^a-z0-9]+'), 'i');
    const m = phraseRe.exec(text);
    if (m) return m.index;
  }
  let best = -1;
  for (const t of tokens) {
    const m = new RegExp(tokenPattern(t), 'i').exec(text);
    if (m && (best < 0 || m.index < best)) best = m.index;
  }
  return best >= 0 ? best : 0;
}

function trimSnippet(raw, tokens, maxChars = CARD_CATALOG_BLURB_MAX) {
  const cap = Math.max(20, Math.floor(Number(maxChars) || CARD_CATALOG_BLURB_MAX));
  const clean = cleanLine(raw);
  const chars = Array.from(clean);
  if (chars.length <= cap) return clean;
  const matchUtf16 = findMatchOffset(clean, tokens);
  const matchCp = Array.from(clean.slice(0, matchUtf16)).length;
  if (matchCp <= Math.floor(cap * 0.4)) {
    return `${chars.slice(0, cap - 3).join('').trimEnd()}...`;
  }
  let start = Math.max(0, matchCp - Math.floor((cap - 6) * 0.3));
  if (start > 0 && chars[start - 1] !== ' ') {
    const nextSpace = chars.indexOf(' ', start);
    if (nextSpace > start && nextSpace < matchCp && nextSpace - start <= 12) {
      start = nextSpace + 1;
    }
  }
  const prefix = start > 0 ? '...' : '';
  const remain = cap - prefix.length;
  if (chars.length - start <= remain) {
    return `${prefix}${chars.slice(start).join('').trimStart()}`;
  }
  return `${prefix}${chars.slice(start, start + remain - 3).join('').trim()}...`;
}

/**
 * PURE (#1422): find the best matching page heading or body snippet for `query` in `entry`.
 * Checks page headings first, then page bodies (exact normalized phrase, then all tokens,
 * then first matching token). Returns `{ text, page }` (1-based page) or `null`.
 */
export function matchSnippet(entry, query, maxChars = CARD_CATALOG_BLURB_MAX) {
  const q = norm(query);
  if (!q) return null;
  const tokens = q.split(' ').filter(Boolean);
  if (!tokens.length) return null;
  const rawPages = Array.isArray(entry?.pageTexts)
    ? entry.pageTexts
    : Array.isArray(entry?.pages)
      ? entry.pages
      : [];
  if (!rawPages.length) return null;
  const pages = rawPages.map((p, i) => {
    const page = Math.max(1, Math.floor(Number(p?.page) || (i + 1)));
    const title = cleanLine(p?.title || '');
    const bodyRaw = String(p?.body || '');
    const lines = bodyRaw.replace(/\r\n?/g, '\n').split('\n').map(cleanLine).filter(Boolean);
    const body = lines.join(' ');
    return {
      page,
      title,
      titleN: norm(title),
      lines,
      linesN: lines.map(norm),
      body,
      bodyN: norm(body),
    };
  });

  const hit = (raw, page) => ({ text: trimSnippet(raw, tokens, maxChars), page });

  // 1. Page headings: exact normalized phrase, then all tokens.
  for (const p of pages) {
    if (p.titleN && p.titleN.includes(q)) return hit(p.title, p.page);
  }
  for (const p of pages) {
    if (p.titleN && tokens.every((t) => p.titleN.includes(t))) return hit(p.title, p.page);
  }

  // 2. Page bodies: exact normalized phrase (line first, then full body), then all tokens.
  for (const p of pages) {
    const idx = p.linesN.findIndex((ln) => ln.includes(q));
    if (idx >= 0) return hit(p.lines[idx], p.page);
    if (p.bodyN && p.bodyN.includes(q)) return hit(p.body, p.page);
  }
  for (const p of pages) {
    const idx = p.linesN.findIndex((ln) => tokens.every((t) => ln.includes(t)));
    if (idx >= 0) return hit(p.lines[idx], p.page);
    if (p.bodyN && tokens.every((t) => p.bodyN.includes(t))) return hit(p.body, p.page);
  }

  // 3. Same page (heading + body combined) has all tokens.
  for (const p of pages) {
    const combinedN = `${p.titleN} ${p.bodyN}`.trim();
    if (combinedN && tokens.every((t) => combinedN.includes(t))) {
      const matchLine = p.lines.find((_, i) => tokens.some((t) => p.linesN[i].includes(t))) || p.body;
      const text = p.title && matchLine ? `${p.title}: ${matchLine}` : (p.title || matchLine);
      return hit(text, p.page);
    }
  }

  // 4. First matching token: headings first, then body lines.
  for (const p of pages) {
    if (p.titleN && tokens.some((t) => p.titleN.includes(t))) return hit(p.title, p.page);
  }
  for (const p of pages) {
    const idx = p.linesN.findIndex((ln) => tokens.some((t) => ln.includes(t)));
    if (idx >= 0) return hit(p.lines[idx], p.page);
  }

  return null;
}

/**
 * PURE: filter & rank indexed Card Catalog entries by multi-token `query` and optional `bayFilter` (0 = all, 1..3 = bay).
 */
export function searchCardCatalog(entries = [], query = '', bayFilter = 0) {
  const list = Array.isArray(entries) ? entries : [];
  const bay = Math.floor(Number(bayFilter) || 0);
  const scoped = bay >= 1 && bay <= 3 ? list.filter((e) => e.bay === bay) : list;
  const q = norm(query);
  if (!q) return [...scoped];
  const tokens = q.split(' ').filter(Boolean);
  const scored = [];
  for (const entry of scoped) {
    const titleN = norm(entry.title);
    const byN = norm(entry.by);
    const blurbN = norm(entry.blurb);
    const bayN = norm(entry.bayLabel);
    const shelvedN = norm(entry.shelvedBy);
    const rawPages = Array.isArray(entry.pageTexts)
      ? entry.pageTexts
      : Array.isArray(entry.pages)
        ? entry.pages
        : [];
    const pageNorms = rawPages.map((p) => ({
      titleN: norm(p?.title),
      bodyN: norm(p?.body),
    }));
    const pagesHay = pageNorms.map((p) => `${p.titleN} ${p.bodyN}`).join(' ');
    const hay = `${titleN} ${byN} ${blurbN} ${pagesHay} ${bayN} shelf ${entry.shelf} bay ${entry.bay} ${shelvedN}`;
    if (!tokens.every((t) => hay.includes(t))) continue;

    const pageHeadingMatch = pageNorms.some((p) => p.titleN && (p.titleN.includes(q) || tokens.every((t) => p.titleN.includes(t))));
    const pageBodyMatch = pageNorms.some((p) => {
      if (p.bodyN && (p.bodyN.includes(q) || tokens.every((t) => p.bodyN.includes(t)))) return true;
      const both = `${p.titleN} ${p.bodyN}`.trim();
      return Boolean(both && (both.includes(q) || tokens.every((t) => both.includes(t))));
    }) || Boolean(blurbN && (blurbN.includes(q) || tokens.every((t) => blurbN.includes(t))));

    let rank = 6;
    if (titleN === q) rank = 0;
    else if (titleN.startsWith(q)) rank = 1;
    else if (titleN.includes(q)) rank = 2;
    else if (byN.includes(q)) rank = 3;
    else if (pageHeadingMatch) rank = 4;
    else if (pageBodyMatch) rank = 5;

    let out = entry;
    if (rank >= 4 || pageHeadingMatch || pageBodyMatch) {
      const m = matchSnippet(entry, query);
      if (m) out = { ...entry, matchSnippet: m.text, matchPage: m.page };
    }
    scored.push({ entry: out, rank });
  }
  scored.sort((a, b) => a.rank - b.rank || a.entry.title.localeCompare(b.entry.title));
  return scored.map((s) => s.entry);
}

/**
 * What is left of the Notes blog, which Early beginnings took the place of (Austin 2026-12-30: /early-beginnings/, the
 * site's beginnings/page.html; every old address leads there). posts.json keeps the notes' own words, which the theme's
 * note blocks and their icons are made from (minn-blocks.mjs), and the built pages take their header from here.
 * public/changelog/ holds only changelog.css, the stylesheet the encyclopedia, the guide and the site share.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const POSTS_FILE = join(dirname(fileURLToPath(import.meta.url)), 'posts.json');

export function loadPosts(file = POSTS_FILE) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  // Newest first; posts on the same day keep their order in the file.
  data.posts = [...data.posts].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return data;
}

/** The site header, identical on every page apart from the path prefix (tests/site-nav.test.js). */
export const siteNav = (p, current) => `  <nav class="site-nav" aria-label="Site">
    <div class="wrap site-nav-row">
      <a class="wordmark" href="${p}"><img src="${p}favicon.svg?v=arch" alt="" width="28" height="28" /><span>Groddle Afternoon</span></a>
      <div class="site-nav-links">
        <a href="${p}restoration/">Restoration</a>
        <a href="${p}compare/">Compare</a>
        <a href="${p}encyclopedia/items/"${current === 'items' ? ' aria-current="page"' : ''}>Items</a>
        <a href="${p}early-beginnings/">Early beginnings</a>
        <a class="site-nav-play" href="${p}play/">Play</a>
      </div>
      <button class="site-nav-theme" type="button" aria-label="Colour theme"></button>
    </div>
  </nav>`;

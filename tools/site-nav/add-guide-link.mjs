#!/usr/bin/env node
/**
 * Puts the Guide (/guide/) in the header menu (Austin 2026-12-25): a top-level link just before Encyclopedia.
 * Idempotent: a menu that already links to /guide/ is left alone, and a menu without a top-level Encyclopedia
 * is refused with nothing written. Every other byte of the menu is kept.
 *
 *   node tools/site-nav/add-guide-link.mjs --menu=<file>                 print the changed markup
 *   node tools/site-nav/add-guide-link.mjs --site=<webroot> [--write]    the local site, through WP-CLI
 *   node tools/site-nav/add-guide-link.mjs --live [--write]              the live site over SSH, once the page is there
 *
 * After writing, run tools/site-nav/apply.mjs (or the next deploy), which copies the menu into the built pages.
 */
import { readFileSync } from 'node:fs';
import { blocks, runner } from './add-gaps-link.mjs';

export const GUIDE = { label: 'Guide', url: '/guide/' };

/** The menu with the change made: { markup, changed, note }. */
export function addGuideLink(markup) {
  markup = String(markup);
  const all = blocks(markup);
  const walk = (list) => list.flatMap((n) => [n, ...walk(n.inner)]);
  if (walk(all).some((n) => String(n.attrs.url || '').replace(/\/?$/, '/') === GUIDE.url)) return { markup, changed: false, note: 'the menu already links to the Guide' };
  const enc = all.find((n) => /^core\/navigation-(link|submenu)$/.test(n.name) && n.attrs.url === '/encyclopedia/');
  if (!enc) throw new Error('no top-level Encyclopedia link to put the Guide beside');
  const line = `<!-- wp:navigation-link ${JSON.stringify({ label: GUIDE.label, url: GUIDE.url, kind: 'custom', isTopLevelLink: true })} /-->`;
  return { markup: `${markup.slice(0, enc.start)}${line}\n\n${markup.slice(enc.start)}`, changed: true, note: 'added Guide before Encyclopedia' };
}

function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
  if (args.menu) { process.stdout.write(addGuideLink(readFileSync(args.menu, 'utf8')).markup); return; }
  if (!args.site && !args.live) throw new Error('usage: (--menu=<file> | --site=<webroot> | --live) [--write]');
  const wp = runner(args);
  const menus = JSON.parse(wp(['post', 'list', '--post_type=wp_navigation', '--post_status=publish', '--fields=ID,post_date', '--format=json']) || '[]');
  menus.sort((a, b) => (a.post_date === b.post_date ? Number(b.ID) - Number(a.ID) : (a.post_date < b.post_date ? 1 : -1)));
  if (!menus.length) throw new Error('no published Navigation menu');
  const id = String(menus[0].ID);
  const read = () => wp(['post', 'get', id, '--field=post_content']).replace(/\n$/, '');
  const out = addGuideLink(read());
  console.log(`menu ${id}: ${out.note}`);
  if (!out.changed) return;
  if (!args.write) { console.log(out.markup.slice(0, 400)); return; }
  wp(['post', 'update', id, '-'], out.markup);
  if (read() !== out.markup) throw new Error(`menu ${id} reads back different from what was written: check it in Minn Admin`);
  console.log(`menu ${id} written and read back`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (err) { console.error(`add-guide-link: ${err.message}`); process.exit(1); }
}

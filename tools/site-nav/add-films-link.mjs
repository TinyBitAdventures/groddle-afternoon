#!/usr/bin/env node
/**
 * Puts the films (/films/, the site's src/FilmsPage.php) in the header menu, after Early beginnings under Project
 * (Austin 2026-12-30). Every other byte of the menu is kept, and a menu that has the link is left alone. On live only
 * once the films' files are in uploads/films/: until then the page is not there (the site's films/README.md).
 *
 *   node tools/site-nav/add-films-link.mjs --site=<webroot> [--write]   the local site, through WP-CLI
 *   node tools/site-nav/add-films-link.mjs --live [--write]             groddleafternoon.com over SSH
 */
import { blocks, runner } from './add-gaps-link.mjs';

/** { markup, changed }: the menu with Films after Early beginnings. Throws when there is no one place for it. */
export function addFilmsLink(markup) {
  markup = String(markup);
  const walk = (list) => list.flatMap((n) => [n, ...walk(n.inner)]);
  const all = walk(blocks(markup));
  if (all.some((n) => n.attrs.url === '/films/')) return { markup, changed: false };
  const at = all.filter((n) => n.name === 'core/navigation-link' && n.attrs.url === '/early-beginnings/');
  if (at.length !== 1) throw new Error(`expected one Early beginnings link, found ${at.length}`);
  const line = `<!-- wp:navigation-link ${JSON.stringify({ label: 'Films', url: '/films/', kind: 'custom', description: 'Short comic book films' })} /-->`;
  return { markup: `${markup.slice(0, at[0].end)}\n\n${line}${markup.slice(at[0].end)}`, changed: true };
}

function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
  if (!args.site && !args.live) throw new Error('usage: (--site=<webroot> | --live) [--write]');
  const wp = runner(args);
  const menus = JSON.parse(wp(['post', 'list', '--post_type=wp_navigation', '--post_status=publish', '--fields=ID,post_date', '--format=json']) || '[]')
    .sort((a, b) => (a.post_date === b.post_date ? Number(b.ID) - Number(a.ID) : (a.post_date < b.post_date ? 1 : -1)));
  if (!menus.length) throw new Error('no published Navigation menu');
  const id = String(menus[0].ID);
  const read = () => wp(['post', 'get', id, '--field=post_content']).replace(/\n$/, '');
  const out = addFilmsLink(read());
  console.log(`menu ${id}: ${out.changed ? 'Films goes after Early beginnings' : 'Films is there already'}`);
  if (!out.changed || !args.write) return;
  wp(['post', 'update', id, '-'], out.markup);
  if (read() !== out.markup) throw new Error(`menu ${id} reads back different from what was written: check it in Minn Admin`);
  console.log(`menu ${id} written and read back`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (err) { console.error(`add-films-link: ${err.message}`); process.exit(1); }
}

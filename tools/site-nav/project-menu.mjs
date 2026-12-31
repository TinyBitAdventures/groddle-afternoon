#!/usr/bin/env node
/**
 * Lays the Project menu out as The Game's (Austin 2026-12-30): each link a larger row with a description and its drawing
 * (tools/site-nav/icons.mjs), and Restoration's own pages in a column beside them. Restoration, a submenu with an address,
 * becomes a row of its own and a headed column without one (SiteNav::panel). Its links keep their markup and order, a link of
 * another address is left alone, and a second run changes only a link added since (Films, once it is there).
 *
 *   node tools/site-nav/project-menu.mjs --menu=<file>                   print the changed markup
 *   node tools/site-nav/project-menu.mjs --site=<webroot> [--write]      the local site, through WP-CLI
 *   node tools/site-nav/project-menu.mjs --live [--write]                groddleafternoon.com over SSH
 *
 * Without --write it only says what it would do.
 */
import { readFileSync } from 'node:fs';
import { blocks, runner } from './add-gaps-link.mjs';

export const WORDS = {
  '/restoration/': 'How much of the original is back',
  '/early-beginnings/': 'How it all got started',
  '/team/': 'The people behind it',
  '/films/': 'Short comic book films',
  '/numbers/': 'The game month by month',
  '/code/': 'How it is built, and the source',
  '/contribute/': 'Ways to help out',
};
/** The heading over Restoration's pages. */
export const COLUMN = 'Look closer';
const LINK = 'core/navigation-link';
const at = (n) => String(n.attrs.url || '').replace(/\/?$/, '/');
const row = (attrs, url) => `<!-- wp:navigation-link ${JSON.stringify({ ...attrs, description: WORDS[url] })} /-->`;

export function projectMenu(markup) {
  markup = String(markup);
  const menus = blocks(markup).filter((n) => n.name === 'core/navigation-submenu' && n.attrs.label === 'Project');
  if (menus.length !== 1) throw new Error(`expected one top-level Project submenu, found ${menus.length}`);
  const edits = [];
  for (const n of menus[0].inner) {
    if (n.name === LINK && WORDS[at(n)] && !n.attrs.description) edits.push({ n, end: n.end, text: row(n.attrs, at(n)) });
    else if (n.name === 'core/navigation-submenu' && at(n) === '/restoration/') {
      edits.push({ n, end: n.openEnd, text: `${row(n.attrs, '/restoration/')}\n\n<!-- wp:navigation-submenu ${JSON.stringify({ label: COLUMN, kind: 'custom' })} -->` });
    }
  }
  if (!edits.length) return { markup, changed: false, note: 'the Project menu has its rows' };
  let out = markup;
  for (const e of [...edits].reverse()) out = out.slice(0, e.n.start) + e.text + out.slice(e.end);
  blocks(out); // still closes
  return { markup: out, changed: true, note: `rows for ${edits.map((e) => e.n.attrs.label).join(', ')}` };
}

function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
  if (args.menu) { process.stdout.write(projectMenu(readFileSync(args.menu, 'utf8')).markup); return; }
  if (!args.site && !args.live) throw new Error('usage: (--menu=<file> | --site=<webroot> | --live) [--write]');
  const wp = runner(args);
  const menus = JSON.parse(wp(['post', 'list', '--post_type=wp_navigation', '--post_status=publish', '--fields=ID,post_date', '--format=json']) || '[]');
  menus.sort((a, b) => (a.post_date === b.post_date ? Number(b.ID) - Number(a.ID) : (a.post_date < b.post_date ? 1 : -1)));
  if (!menus.length) throw new Error('no published Navigation menu');
  const id = String(menus[0].ID);
  const read = () => wp(['post', 'get', id, '--field=post_content']).replace(/\n$/, '');
  const out = projectMenu(read());
  console.log(`menu ${id}: ${out.note}`);
  if (!out.changed || !args.write) return;
  wp(['post', 'update', id, '-'], out.markup);
  if (read() !== out.markup) throw new Error(`menu ${id} reads back different from what was written: check it in Minn Admin`);
  console.log(`menu ${id} written and read back`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (err) { console.error(`project-menu: ${err.message}`); process.exit(1); }
}

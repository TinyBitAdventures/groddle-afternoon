#!/usr/bin/env node
/**
 * Groups What's New, the Guide and the Encyclopedia under one menu, The Game (Austin 2026-12-29: "I don't like so
 * many top level menus"). The top-level Encyclopedia submenu becomes The Game, led by the three as links with a
 * description (SiteNav::panel draws those as larger rows); its headed groups and its search link stay as they are.
 * The top-level Guide link, any What's New link and the panel's All sections link (the Encyclopedia row is that
 * link now) go. Every other byte is kept, and a menu that already has The Game is left alone.
 *
 *   node tools/site-nav/the-game-menu.mjs --menu=<file>                   print the changed markup
 *   node tools/site-nav/the-game-menu.mjs --site=<webroot> [--write]      the local site, through WP-CLI
 *   node tools/site-nav/the-game-menu.mjs --live [--write]                groddleafternoon.com over SSH
 *
 * On live only once the site release with the /whats-new/ page and this menu's drawing is up, and before the
 * game's deploy, which writes the menu into the built pages. Without --write it only says what it would do.
 */
import { readFileSync } from 'node:fs';
import { blocks, runner } from './add-gaps-link.mjs';

export const ROWS = [
  { label: "What's New", url: '/whats-new/', description: 'Every change, by day or version' },
  { label: 'Guide', url: '/guide/', description: 'How everything on the screen works' },
  { label: 'Encyclopedia', url: '/encyclopedia/', description: 'Every item, street, skill and quest' },
];
const LINK = 'core/navigation-link';
const SUBMENU = 'core/navigation-submenu';
const at = (n, url) => String(n.attrs.url || '').replace(/\/?$/, '/') === url;
const row = ({ label, url, description }) => `<!-- wp:navigation-link ${JSON.stringify({ label, url, kind: 'custom', description })} /-->`;

export function theGameMenu(markup) {
  markup = String(markup);
  const all = blocks(markup);
  if (all.some((n) => n.name === SUBMENU && n.attrs.label === 'The Game')) return { markup, changed: false, note: 'the menu already has The Game' };
  const enc = all.filter((n) => n.name === SUBMENU && n.attrs.label === 'Encyclopedia' && at(n, '/encyclopedia/'));
  if (enc.length !== 1) throw new Error(`expected one top-level Encyclopedia submenu, found ${enc.length}`);
  if (!enc[0].inner.some((n) => n.name === SUBMENU && !n.attrs.url)) throw new Error('the Encyclopedia submenu has no headed groups');
  const walk = (list) => list.flatMap((n) => [n, ...walk(n.inner)]);
  const gone = [
    ...all.filter((n) => n.name === LINK && at(n, '/guide/')),
    ...walk(all).filter((n) => n.name === LINK && at(n, '/whats-new/')),
    ...enc[0].inner.filter((n) => n.name === LINK && n.attrs.url === '/encyclopedia/'),
  ];
  const edits = gone.map((n) => {
    const after = markup.slice(n.end).match(/^\s*/)[0].length;
    return { start: n.start, end: n.end + after, text: '' };
  });
  edits.push({ start: enc[0].start, end: enc[0].openEnd, text: `<!-- wp:navigation-submenu ${JSON.stringify({ label: 'The Game', url: '/whats-new/', kind: 'custom' })} -->\n${ROWS.map(row).join('\n\n')}\n` });
  let out = markup;
  for (const e of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  blocks(out); // still closes
  return { markup: out, changed: true, note: "grouped What's New, Guide and Encyclopedia under The Game" };
}

function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
  if (args.menu) { process.stdout.write(theGameMenu(readFileSync(args.menu, 'utf8')).markup); return; }
  if (!args.site && !args.live) throw new Error('usage: (--menu=<file> | --site=<webroot> | --live) [--write]');
  const wp = runner(args);
  const menus = JSON.parse(wp(['post', 'list', '--post_type=wp_navigation', '--post_status=publish', '--fields=ID,post_date', '--format=json']) || '[]');
  menus.sort((a, b) => (a.post_date === b.post_date ? Number(b.ID) - Number(a.ID) : (a.post_date < b.post_date ? 1 : -1)));
  if (!menus.length) throw new Error('no published Navigation menu');
  const id = String(menus[0].ID);
  const read = () => wp(['post', 'get', id, '--field=post_content']).replace(/\n$/, '');
  const out = theGameMenu(read());
  console.log(`menu ${id}: ${out.note}`);
  if (!out.changed) return;
  if (!args.write) { console.log(blocks(out.markup).map((n) => n.attrs.label).join(', ')); return; }
  wp(['post', 'update', id, '-'], out.markup);
  if (read() !== out.markup) throw new Error(`menu ${id} reads back different from what was written: check it in Minn Admin`);
  console.log(`menu ${id} written and read back`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (err) { console.error(`the-game-menu: ${err.message}`); process.exit(1); }
}

#!/usr/bin/env node
/**
 * Gives the links under Multiplayer a description each (Austin 2026-12-30), so the site draws them as larger rows with
 * their drawings (SiteNav::panel, tools/site-nav/icons.mjs), as The Game's three. Only a link without one gets it; every
 * other byte is kept, and a link of another address is left alone. A site from before the rows ignores the descriptions.
 *
 *   node tools/site-nav/multiplayer-menu.mjs --menu=<file>                   print the changed markup
 *   node tools/site-nav/multiplayer-menu.mjs --site=<webroot> [--write]      the local site, through WP-CLI
 *   node tools/site-nav/multiplayer-menu.mjs --live [--write]                groddleafternoon.com over SSH
 *
 * Without --write it only says what it would do.
 */
import { readFileSync } from 'node:fs';
import { blocks, runner } from './add-gaps-link.mjs';

export const WORDS = {
  '/players/': 'Everyone in the game, in their own look',
  '/snaps/': 'Pictures players took and shared',
  '/homes/': 'Every address, claimed or for sale',
  '/chat/': 'Chat, questions and ideas',
  '/creations/': 'Maps and clothes players made',
};
const LINK = 'core/navigation-link';
const at = (n) => String(n.attrs.url || '').replace(/\/?$/, '/');

export function multiplayerMenu(markup) {
  markup = String(markup);
  const menus = blocks(markup).filter((n) => n.name === 'core/navigation-submenu' && n.attrs.label === 'Multiplayer');
  if (menus.length !== 1) throw new Error(`expected one top-level Multiplayer submenu, found ${menus.length}`);
  const todo = menus[0].inner.filter((n) => n.name === LINK && WORDS[at(n)] && !n.attrs.description);
  if (!todo.length) return { markup, changed: false, note: 'every link under Multiplayer has its description' };
  let out = markup;
  for (const n of [...todo].sort((a, b) => b.start - a.start)) out = `${out.slice(0, n.start)}<!-- wp:navigation-link ${JSON.stringify({ ...n.attrs, description: WORDS[at(n)] })} /-->${out.slice(n.end)}`;
  blocks(out); // still closes
  return { markup: out, changed: true, note: `described ${todo.map((n) => n.attrs.label).join(', ')}` };
}

function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
  if (args.menu) { process.stdout.write(multiplayerMenu(readFileSync(args.menu, 'utf8')).markup); return; }
  if (!args.site && !args.live) throw new Error('usage: (--menu=<file> | --site=<webroot> | --live) [--write]');
  const wp = runner(args);
  const menus = JSON.parse(wp(['post', 'list', '--post_type=wp_navigation', '--post_status=publish', '--fields=ID,post_date', '--format=json']) || '[]');
  menus.sort((a, b) => (a.post_date === b.post_date ? Number(b.ID) - Number(a.ID) : (a.post_date < b.post_date ? 1 : -1)));
  if (!menus.length) throw new Error('no published Navigation menu');
  const id = String(menus[0].ID);
  const read = () => wp(['post', 'get', id, '--field=post_content']).replace(/\n$/, '');
  const out = multiplayerMenu(read());
  console.log(`menu ${id}: ${out.note}`);
  if (!out.changed || !args.write) return;
  wp(['post', 'update', id, '-'], out.markup);
  if (read() !== out.markup) throw new Error(`menu ${id} reads back different from what was written: check it in Minn Admin`);
  console.log(`menu ${id} written and read back`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (err) { console.error(`multiplayer-menu: ${err.message}`); process.exit(1); }
}

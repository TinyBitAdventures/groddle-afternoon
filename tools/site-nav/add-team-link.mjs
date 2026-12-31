#!/usr/bin/env node
/**
 * Puts the team page (/team/) in the header menu, after Early beginnings under Project (Austin 2026-12-31, once the people
 * on it had said yes). Every other byte of the menu is kept, and a menu that has the link is left alone. The page itself is
 * not in this repo: its folder stands on the site by hand, so on live the link only follows the page.
 *
 *   node tools/site-nav/add-team-link.mjs --site=<webroot> [--write]   the local site, through WP-CLI
 *   node tools/site-nav/add-team-link.mjs --live [--write]             groddleafternoon.com over SSH
 */
import { blocks, runner } from './add-gaps-link.mjs';
import { WORDS } from './project-menu.mjs';

/** { markup, changed }: the menu with Team after Early beginnings. Throws when there is no one place for it. */
export function addTeamLink(markup) {
  markup = String(markup);
  const walk = (list) => list.flatMap((n) => [n, ...walk(n.inner)]);
  const all = walk(blocks(markup));
  if (all.some((n) => n.attrs.url === '/team/')) return { markup, changed: false };
  const at = all.filter((n) => n.name === 'core/navigation-link' && n.attrs.url === '/early-beginnings/');
  if (at.length !== 1) throw new Error(`expected one Early beginnings link, found ${at.length}`);
  const line = `<!-- wp:navigation-link ${JSON.stringify({ label: 'Team', url: '/team/', kind: 'custom', description: WORDS['/team/'] })} /-->`;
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
  const out = addTeamLink(read());
  console.log(`menu ${id}: ${out.changed ? 'Team goes after Early beginnings' : 'Team is there already'}`);
  if (!out.changed || !args.write) return;
  wp(['post', 'update', id, '-'], out.markup);
  if (read() !== out.markup) throw new Error(`menu ${id} reads back different from what was written: check it in Minn Admin`);
  console.log(`menu ${id} written and read back`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (err) { console.error(`add-team-link: ${err.message}`); process.exit(1); }
}

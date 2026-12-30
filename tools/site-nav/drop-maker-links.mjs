#!/usr/bin/env node
/**
 * Takes the Map maker and Clothing maker links out of the header menu (Austin 2026-12-29: "Folks that need those
 * can find them inside the parent page"). Community Creations becomes a plain link where its group stood; its page
 * has Make a map, About the map maker and Make clothes. Every other byte is kept, and a menu without the two is left alone.
 *
 *   node tools/site-nav/drop-maker-links.mjs --site=<webroot> [--write]   the local site, through WP-CLI
 *   node tools/site-nav/drop-maker-links.mjs --live [--write]             groddleafternoon.com over SSH
 *
 * On live only once the site release with the About the map maker link is up, and before the game's deploy, which
 * writes the menu into the built pages. Without --write it only says what it would do.
 */
import { blocks, runner } from './add-gaps-link.mjs';
import { CREATIONS, MAKERS } from './add-creations-link.mjs';

const urlOf = (n) => String(n.attrs.url || '').replace(/\/?$/, '/');

export function dropMakerLinks(markup) {
  markup = String(markup);
  const walk = (list) => list.flatMap((n) => [n, ...walk(n.inner)]);
  const all = walk(blocks(markup));
  const isMaker = (n) => MAKERS.some((m) => m.url === urlOf(n));
  const makers = all.filter(isMaker);
  if (!makers.length) return { markup, changed: false, note: 'the menu has no maker links' };
  const group = all.filter((n) => n.name === 'core/navigation-submenu' && urlOf(n) === CREATIONS.url);
  if (group.length !== 1) throw new Error(`expected one Community Creations group, found ${group.length}`);
  if (!makers.every((n) => group[0].inner.includes(n)) || group[0].inner.length !== makers.length) throw new Error('the Community Creations group holds something else: change it in Minn Admin');
  const link = `<!-- wp:navigation-link ${JSON.stringify({ ...CREATIONS, kind: 'custom' })} /-->`;
  const out = markup.slice(0, group[0].start) + link + markup.slice(group[0].end);
  blocks(out); // still closes
  return { markup: out, changed: true, note: `took out ${makers.map((n) => n.attrs.label).join(' and ')}` };
}

function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
  if (!args.site && !args.live) throw new Error('usage: (--site=<webroot> | --live) [--write]');
  const wp = runner(args);
  const menus = JSON.parse(wp(['post', 'list', '--post_type=wp_navigation', '--post_status=publish', '--fields=ID,post_date', '--format=json']) || '[]');
  menus.sort((a, b) => (a.post_date === b.post_date ? Number(b.ID) - Number(a.ID) : (a.post_date < b.post_date ? 1 : -1)));
  if (!menus.length) throw new Error('no published Navigation menu');
  const id = String(menus[0].ID);
  const read = () => wp(['post', 'get', id, '--field=post_content']).replace(/\n$/, '');
  const out = dropMakerLinks(read());
  console.log(`menu ${id}: ${out.note}`);
  if (!out.changed || !args.write) return;
  wp(['post', 'update', id, '-'], out.markup);
  if (read() !== out.markup) throw new Error(`menu ${id} reads back different from what was written: check it in Minn Admin`);
  console.log(`menu ${id} written and read back`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (err) { console.error(`drop-maker-links: ${err.message}`); process.exit(1); }
}

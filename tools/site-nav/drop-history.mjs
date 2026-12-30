#!/usr/bin/env node
/**
 * Takes History out of the header menu and points the Restoration report's link to it at What's New (Austin
 * 2026-12-30: What's New does its job, and /restoration/history/ now leads there). In the menu only that one
 * link goes; in the page only the address changes. Safe to run twice.
 *
 *   node tools/site-nav/drop-history.mjs --site=<webroot> [--write]   the local site, through WP-CLI
 *   node tools/site-nav/drop-history.mjs --live [--write]             groddleafternoon.com over SSH
 *
 * On live once the site release with the redirect is up, and before the game's deploy, which writes the menu into
 * the built pages. Without --write it only says what it would do.
 */
import { blocks, runner } from './add-gaps-link.mjs';

export const OLD = '/restoration/history/';
export const NEW = '/whats-new/';

/** The menu without its History link, every other byte kept. */
export function dropHistory(markup) {
  markup = String(markup);
  const walk = (list) => list.flatMap((n) => [n, ...walk(n.inner)]);
  const found = walk(blocks(markup)).filter((n) => String(n.attrs.url || '').replace(/\/?$/, '/') === OLD);
  if (!found.length) return { markup, changed: false, note: 'the menu has no History link' };
  if (found.length !== 1 || found[0].name !== 'core/navigation-link') throw new Error('the menu has more than one History link: change it in Minn Admin');
  const { start, end } = found[0];
  const out = markup.slice(0, start) + markup.slice(end).replace(/^\s+/, '');
  blocks(out); // still closes
  return { markup: out, changed: true, note: 'took out History' };
}

/** The report's words with the old address changed. */
export const relink = (html) => {
  const out = String(html).replaceAll(`href="${OLD}"`, `href="${NEW}"`);
  return { markup: out, changed: out !== html, note: out === html ? 'no link to the old page' : "links to What's New" };
};

function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
  if (!args.site && !args.live) throw new Error('usage: (--site=<webroot> | --live) [--write]');
  const wp = runner(args);
  const list = (type) => JSON.parse(wp(['post', 'list', `--post_type=${type}`, '--post_status=publish', '--fields=ID,post_date,post_name', '--format=json']) || '[]');
  const menus = list('wp_navigation').sort((a, b) => (a.post_date === b.post_date ? Number(b.ID) - Number(a.ID) : (a.post_date < b.post_date ? 1 : -1)));
  if (!menus.length) throw new Error('no published Navigation menu');
  const report = list('page').find((p) => p.post_name === 'restoration');
  for (const [what, id, change] of [['menu', String(menus[0].ID), dropHistory], ...(report ? [['Restoration report', String(report.ID), relink]] : [])]) {
    const read = () => wp(['post', 'get', id, '--field=post_content']).replace(/\n$/, '');
    const out = change(read());
    console.log(`${what} ${id}: ${out.note}`);
    if (!out.changed || !args.write) continue;
    wp(['post', 'update', id, '-'], out.markup);
    if (read() !== out.markup) throw new Error(`${what} ${id} reads back different from what was written: check it in Minn Admin`);
    console.log(`${what} ${id} written and read back`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch (err) { console.error(`drop-history: ${err.message}`); process.exit(1); }
}

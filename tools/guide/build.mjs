/**
 * The Guide's pages (public/guide/): the contents page and one page a topic, from topics/*.mjs (README.md says how
 * a topic is written). The pages read without JavaScript; guide/guide.js adds the demos to click through.
 *
 *   node tools/guide/build.mjs            write them
 *   node tools/guide/build.mjs --check    say what would change, exit 1
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteNav } from '../changelog/build.mjs';
import { keyOf, sharedLink } from '../module-keys/build.mjs';
import { imageDims } from '../image-size.mjs';
import { chatBlocks, styleRanges } from '../../public/js/chat-style.js?v=6bae024a';
import { GROUPS, loadTopics } from './topics/index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(root, 'public', 'guide');

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const keysHtml = (s) => esc(s).split(/\s+/).map((k) => `<kbd>${k}</kbd>`).join(' ');
/** `key`, **bold** and [words](/link/) in a line; `p` is the page's way back to the site's root. */
export function line(text, p) {
  // What stands in backticks is taken as it is: `**jam**` shows its stars.
  return esc(text).split(/(`[^`]+`)/).map((x) => (/^`[^`]+`$/.test(x)
    ? keysHtml(x.slice(1, -1).replace(/&amp;/g, '&'))
    : x.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => `<a href="${href.startsWith('/') ? `${p}${href.slice(1)}` : href}">${t}</a>`))).join('');
}

/** Chat words as the chat draws them: its own rule (public/js/chat-style.js) decides, so a row here cannot say what chat does not do. */
export function chatHtml(text) {
  const inline = (s) => (styleRanges(s) || [{ from: 0, to: s.length }]).map((r) => {
    let out = esc(s.slice(r.from, r.to));
    for (const [on, tag] of [[r.code, 'code'], [r.struck, 'del'], [r.italic, 'em'], [r.bold, 'strong']]) if (on) out = `<${tag}>${out}</${tag}>`;
    return r.spoiler != null ? `<span class="gd-spoiler">${out}</span>` : out;
  }).join('');
  const blocks = chatBlocks(text);
  if (!blocks) return inline(text);
  return blocks.map(({ kind, lines }) => {
    const rows = lines.map((l) => text.slice(l.from, l.to));
    if (kind === 'ul' || kind === 'ol') return `<${kind}>${rows.map((r) => `<li>${inline(r)}</li>`).join('')}</${kind}>`;
    if (kind === 'quote') return `<blockquote>${rows.map(inline).join('<br />')}</blockquote>`;
    return kind === 'code' ? `<pre><code>${esc(rows.join('\n'))}</code></pre>` : rows.map(inline).join('<br />');
  }).join('');
}

/** A part's `typed` rows: [what you type, what it does]. */
const typedHtml = (rows) => `<table class="gd-typed"><thead><tr><th scope="col">Type this</th><th scope="col">And it reads</th></tr></thead><tbody>${rows.map(([typed, drawn]) => `<tr><td><code>${esc(typed).replace(/\n/g, '<br />')}</code></td><td>${drawn ? line(drawn, '../../') : chatHtml(typed)}</td></tr>`).join('')}</tbody></table>`;

/** Every demo of a topic: { key: '<slug>-<part id>', part, demo }. */
export const demosOf = (t) => t.parts.filter((x) => x.demo).map((part) => ({ key: `${t.slug}-${part.id}`, part, demo: part.demo }));
/** Every picture the checker takes from the game for a topic: { key: shot.file, shot }. */
export const shotsOf = (t) => t.parts.filter((x) => x.shot && x.shot.q != null).map(({ shot }) => ({ key: shot.file, shot }));
export const FRAME = Object.freeze({ wide: [1200, 700], phone: [390, 780] });

function picture(file, alt, p, { eager = false } = {}) {
  const rel = `guide/pics/${file}.webp`;
  const at = join(root, 'public', rel);
  if (!existsSync(at)) return `<div class="gd-nopic" role="img" aria-label="${esc(alt)}"></div>`;
  const [width, height] = imageDims(at);
  const key = createHash('sha256').update(readFileSync(at)).digest('hex').slice(0, 8);
  return `<img src="${p}${rel}?v=${key}" alt="${esc(alt)}" width="${width}" height="${height}"${eager ? '' : ' loading="lazy"'} decoding="async" />`;
}

/** What the page needs to know of a step: where to press, and whether it is a drag, a key or typing (README.md). */
function stepOf({ point, act }) {
  const acts = [].concat(act || []);
  const drag = acts.some((a) => a.drag || a.hold);
  const type = acts.find((a) => a.type)?.type;
  const key = acts.length === 1 && acts[0].key;
  return { point: point ?? (Array.isArray(acts[0]?.at) ? acts[0].at : undefined), ...(drag ? { drag } : {}), ...(type ? { type } : {}), ...(key ? { key } : {}) };
}

function demoHtml(key, demo, p) {
  const at = join(OUT, 'demos', `${key}.json`);
  const made = existsSync(at) ? createHash('sha256').update(readFileSync(at)).digest('hex').slice(0, 8) : '';
  return `<div class="gd-demo${demo.phone ? ' is-phone' : ''}" data-demo="${esc(key)}"${made ? ` data-key="${made}"` : ''}>
          <div class="gd-stage">
            ${picture(key, demo.alt, p)}
          </div>
          <ol class="gd-steps">${demo.steps.map((s) => `<li>${line(s.say, p)}</li>`).join('')}</ol>
          <script type="application/json">${JSON.stringify(demo.steps.map(stepOf)).replace(/</g, '\\u003c')}</script>
        </div>`;
}

function shotHtml(shot, p) {
  const at = join(root, 'tools/guide/marks', `${shot.file}.json`);
  const spots = existsSync(at) ? JSON.parse(readFileSync(at, 'utf8')) : [];
  const marks = (shot.marks || []).map((m, i) => ({ ...m, x: m.x ?? spots[i]?.[0] ?? 50, y: m.y ?? spots[i]?.[1] ?? 50 }));
  return `<figure class="gd-shot${shot.narrow ? ' is-narrow' : ''}">
          <div class="gd-shot-pic">${picture(shot.file, shot.alt, p)}${marks.map((m, i) => `<button type="button" class="gd-mark" style="left:${m.x}%;top:${m.y}%" aria-label="${esc(`${i + 1}: ${m.h}`)}">${i + 1}</button>`).join('')}</div>
          ${marks.length ? `<ol class="gd-marks">${marks.map((m) => `<li><strong>${esc(m.h)}</strong> ${line(m.p, p)}</li>`).join('')}</ol>` : ''}
        </figure>`;
}

function partHtml(t, part, p) {
  return `<section class="gd-part" id="${esc(part.id)}" aria-labelledby="${esc(part.id)}-h">
        <h2 id="${esc(part.id)}-h">${esc(part.h)}${part.lab ? ' <span class="gd-lab">Testers’ Lab</span>' : ''}</h2>
        ${(part.p || []).map((x) => `<p>${line(x, p)}</p>`).join('\n        ')}
        ${part.typed ? typedHtml(part.typed) : ''}
        ${part.list ? `<ul>${part.list.map((x) => `<li>${line(x, p)}</li>`).join('')}</ul>` : ''}
        ${part.demo ? demoHtml(`${t.slug}-${part.id}`, part.demo, p) : ''}
        ${part.shot ? shotHtml(part.shot, p) : ''}
        ${part.keys ? `<table class="gd-keys"><tbody>${part.keys.map(([k, what]) => `<tr><th scope="row">${k.split(' / ').map(keysHtml).join(' <i>or</i> ')}</th><td>${line(what, p)}</td></tr>`).join('')}</tbody></table>` : ''}
        ${part.tip ? `<p class="gd-tip">${line(part.tip, p)}</p>` : ''}
      </section>`;
}

const shell = ({ p, title, description, body }) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="description" content="${esc(description)}" />
  <title>${esc(title)}</title>
  <link rel="stylesheet" href="${p}${sharedLink('restoration/restoration.css', root)}" />
  <link rel="stylesheet" href="${p}${sharedLink('changelog/changelog.css', root)}" />
  <link rel="stylesheet" href="${p}${sharedLink('site/site-nav.css', root)}" />
  <script src="${p}${sharedLink('site/theme.js', root)}"></script>
  <link rel="stylesheet" href="${p}guide/guide.css?v=${keyOf('guide/guide.css', root)}" />
  <link rel="icon" href="${p}favicon.svg?v=arch" type="image/svg+xml" />
  <link rel="icon" href="${p}favicon.ico?v=arch" sizes="32x32" />
  <link rel="apple-touch-icon" href="${p}apple-touch-icon.png?v=arch" />
  <script type="module" src="${p}guide/guide.js?v=${keyOf('guide/guide.js', root)}"></script>
</head>
<body class="notes guide">
${siteNav(p, 'guide')}
${body}
  <footer class="foot">
    <div class="wrap">
      <p>A <a href="https://tinybitadventures.com">fan remake</a> of Tiny Speck’s Glitch · <a href="${p}credits/">Credits</a> · <a href="${p}privacy-policy/">Privacy</a></p>
      <p><a href="${p}">Home</a> · <a href="${p}play/">Play Groddle Afternoon</a> · <a href="${p}guide/">Guide</a> · <a href="${p}encyclopedia/">Encyclopedia</a></p>
    </div>
  </footer>
</body>
</html>
`;

export async function buildGuide() {
  const topics = await loadTopics();
  const files = {};
  const by = new Map(topics.map((t) => [t.slug, t]));
  const groups = GROUPS.map((g) => ({ ...g, list: g.topics.map((s) => by.get(s)).filter(Boolean) })).filter((g) => g.list.length);

  const side = (at, p) => `<nav class="gd-side" aria-label="Guide contents">
        ${groups.map((g) => `<p>${esc(g.title)}</p><ul>${g.list.map((t) => `<li><a href="${p}guide/${t.slug}/"${t.slug === at ? ' aria-current="page"' : ''}>${esc(t.title)}</a></li>`).join('')}</ul>`).join('\n        ')}
      </nav>`;

  topics.forEach((t, i) => {
    const p = '../../';
    const prev = topics[i - 1];
    const next = topics[i + 1];
    files[`${t.slug}/index.html`] = shell({ p, title: `${t.title} · Groddle Guide`, description: t.blurb, body: `
  <main class="wrap gd-page">
      ${side(t.slug, p)}
      <article class="gd-article">
      <header class="gd-head">
        <p class="kicker"><a href="../">Guide</a> · ${esc(GROUPS.find((g) => g.id === t.group).title)}</p>
        <h1>${esc(t.title)}</h1>
        <p class="lead">${line(t.lead, p)}</p>
        ${t.parts.length > 2 ? `<ul class="gd-toc">${t.parts.map((x) => `<li><a href="#${esc(x.id)}">${esc(x.h)}</a></li>`).join('')}</ul>` : ''}
      </header>
      ${t.parts.map((x) => partHtml(t, x, p)).join('\n      ')}
      ${t.more?.length ? `<aside class="gd-more"><h2>More</h2><ul>${t.more.map(([w, href]) => `<li><a href="${href.startsWith('/') ? `${p}${href.slice(1)}` : href}">${esc(w)}</a></li>`).join('')}</ul></aside>` : ''}
      <nav class="gd-pager" aria-label="More of the Guide">
        ${prev ? `<a rel="prev" href="../${prev.slug}/"><span>Previous</span>${esc(prev.title)}</a>` : '<span></span>'}
        ${next ? `<a rel="next" href="../${next.slug}/"><span>Next</span>${esc(next.title)}</a>` : '<span></span>'}
      </nav>
      </article>
  </main>` });
  });

  const p = '../';
  const cover = (t) => {
    const d = t.parts.find((x) => (x.demo && !x.demo.phone) || x.shot) || t.parts.find((x) => x.demo);
    if (!d) return '';
    return picture(d.demo ? `${t.slug}-${d.id}` : d.shot.file, '', p);
  };
  files['index.html'] = shell({ p, title: 'Guide · Groddle Afternoon', description: 'How everything on the screen works, with screens to click through.', body: `
  <header class="masthead gd-cover">
    <div class="wrap">
      <p class="kicker">Groddle Afternoon</p>
      <h1>Guide</h1>
      <p class="lead">How everything on the screen works. Every page has screens from the game you can click through, one step at a time.</p>
      <p class="gd-search"><label for="gd-q">Find a window, button or key</label><input id="gd-q" type="search" autocomplete="off" placeholder="bags, route, mute, outfit" /></p>
      <ul class="gd-found" hidden></ul>
    </div>
  </header>
  <main>
    ${groups.map((g, i) => `<section class="band${i % 2 ? ' band-alt' : ''}" aria-labelledby="g-${g.id}">
      <div class="wrap">
        <h2 id="g-${g.id}">${esc(g.title)}</h2>
        <p class="section-lead">${esc(g.lead)}</p>
        <ul class="gd-cards">${g.list.map((t) => `<li><a href="${t.slug}/"><span class="gd-card-pic">${cover(t)}</span><strong>${esc(t.title)}</strong><span>${esc(t.blurb)}</span></a></li>`).join('')}</ul>
      </div>
    </section>`).join('\n    ')}
  </main>` });

  const words = (x) => String(x || '').replace(/[`*]/g, '').replace(/\]\([^)]*\)|\[/g, '');
  files['search.json'] = `${JSON.stringify(topics.flatMap((t) => t.parts.map((x) => ({
    t: t.title, h: x.h, u: `${t.slug}/#${x.id}`,
    w: words([...(x.p || []), ...(x.list || []), x.tip, ...(x.keys || []).flat(), ...(x.demo?.steps || []).map((s) => s.say), ...(x.shot?.marks || []).flatMap((m) => [m.h, m.p])].join(' ')).toLowerCase(),
  }))))}\n`;
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = await buildGuide();
  const check = process.argv.includes('--check');
  const stale = [];
  for (const [f, body] of Object.entries(files)) {
    const at = join(OUT, f);
    if (existsSync(at) && readFileSync(at, 'utf8') === body) continue;
    stale.push(f);
    if (!check) { mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, body); }
  }
  for (const d of readdirSync(OUT, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name === 'pics' || d.name === 'demos' || files[`${d.name}/index.html`]) continue;
    stale.push(`${d.name}/ (gone)`);
    if (!check) rmSync(join(OUT, d.name), { recursive: true });
  }
  console.log(`guide: ${Object.keys(files).length} files, ${stale.length} ${check ? 'stale' : 'written'}`);
  if (check && stale.length) { console.error(stale.join('\n')); process.exit(1); }
}

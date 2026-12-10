/**
 * Full-width pictures on the Made for Groddle and Our additions cards of /restoration/ (Austin 2026-12-10:
 * "there is a bunch of wasted space. For image comparisons ... can we show them full width above their
 * content blocks?"). Each card draws its pictures across the top and the words under them (the site's
 * src/RestorationMade.php, style.css): the pair grows with the card up to the pictures' own pixels and no
 * taller than 500 px, then centres, so small art keeps its size rather than being blown up; on a wide
 * card the words run in two columns, on a phone in one, pictures first.
 * Run: node --test tests/restoration-made-full-width.test.js
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { GAME_DIR, SITE_DIR, sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { PHP, phpSkip } from './php.js';

const made = JSON.parse(readFileSync(join(GAME_DIR, 'public/restoration/made.json'), 'utf8'));
const skipPhp = skipWithoutSite || phpSkip();

/** RestorationMade::draw (`fn` 'draw') or ::drawOurs over `data`. */
function drawn(fn, data) {
  const dir = mkdtempSync(join(tmpdir(), 'made-wide-'));
  const file = join(dir, 'in.json');
  writeFileSync(file, JSON.stringify(data));
  try {
    return execFileSync(PHP, ['-r', `require ${JSON.stringify(join(SITE_DIR, 'src/RestorationMade.php'))}; echo Groddle\\Minn\\RestorationMade::${fn}(json_decode(file_get_contents(${JSON.stringify(file)}), true));`], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Each card's own HTML by its anchor. */
function cards(html) {
  const out = new Map();
  for (const part of html.split('<article ').slice(1)) out.set(/ id="([^"]+)"/.exec(part)[1], `<article ${part.slice(0, part.indexOf('</article>'))}`);
  return out;
}

/** A card's pictures: class, display w and h, widest, and the file's own width (per frame). */
function figures(card) {
  return [...card.matchAll(/<figure class="made-fig ([\w-]+)" style="([^"]+)">(?:<span[^>]*><img( class="made-px")? src="[^"]+" alt="[^"]*" width="(\d+)" height="\d+")?/g)].map((m) => {
    const vars = Object.fromEntries(m[2].split(';').map((kv) => kv.split(':')).map(([k, v]) => [k.slice(2), Number(v)]));
    return { cls: m[1], ...vars, px: Boolean(m[3]), fileW: m[4] ? Number(m[4]) / (vars.cols || 1) : null };
  });
}

describe('the cards draw their pictures across the top, the words under them', { skip: skipPhp }, () => {
  const html = drawn('draw', made) + drawn('drawOurs', made);
  const all = cards(html);

  it('every card has the pair first, then the words in two parts (name, date, caption; the facts)', () => {
    assert.equal(all.size, made.pieces.length + made.ours.length);
    for (const [id, card] of all) {
      assert.match(card, /^<article class="made-piece[^"]*" id="[^"]+" aria-labelledby="[^"]+" style="--pair:\d+;--pairmax:\d+"><div class="made-pair">/, id);
      assert.ok(card.indexOf('<div class="made-pair">') < card.indexOf('<div class="made-words"><div class="made-words-main"><h3'), id);
      assert.ok(card.indexOf('<p class="made-caption">') < card.indexOf('</div><dl class="made-facts">'), `${id}: the facts after the caption`);
    }
  });

  it('a picture grows to its own pixels at most (pixelated art grows with its partner), no taller than 500 px, every picture of a pair to the same height', () => {
    for (const [id, card] of all) {
      const pics = figures(card).filter((f) => f.cls !== 'made-fig-glitch');
      assert.ok(pics.length >= 1, id);
      const grow = pics.map((f) => f.wmax / f.w);
      for (const g of grow) assert.ok(Math.abs(g - grow[0]) < 0.02, `${id}: one height for the pair (${grow})`);
      assert.ok(grow[0] >= 1 - 1e-9, `${id}: never smaller than its display size`);
      for (const f of pics) {
        if (!f.px) assert.ok(f.wmax <= f.fileW + 1, `${id} ${f.cls}: ${f.wmax} px wide from a ${f.fileW} px file`);
        assert.ok((f.wmax / f.w) * f.h <= 500 + 1, `${id} ${f.cls}: at most 500 px tall`);
      }
      const gaps = 14 * (figures(card).length - 1);
      const pairmax = Number(/--pairmax:(\d+)/.exec(card)[1]);
      assert.equal(pairmax, figures(card).reduce((s, f) => s + f.wmax, 0) + gaps, `${id}: the pair's widest is its pictures' widest and the gaps`);
    }
  });

  it('wide art spans the card; small art keeps its own size', () => {
    const spirit = figures(all.get(made.pieces.find((p) => p.id && /story screens/.test(p.name)).anchor));
    // Two 720 px screens: more than the card is wide, so the pair fills it.
    assert.deepEqual(spirit.map((f) => f.wmax), [720, 720]);
    const painting = figures(all.get(made.pieces.find((p) => p.name === 'Painting').anchor));
    // The Painting's files are 231 px wide: shown at that, two up, never stretched across the card.
    assert.deepEqual(painting.map((f) => f.wmax), [231, 231]);
  });

  it('a new way to play keeps its In Glitch words beside its one picture, at most 320 px wide', () => {
    const plank = figures(all.get('ours-a-name-on-your-treehouse'));
    assert.deepEqual(plank.map((f) => f.cls), ['made-fig-glitch', 'made-fig-made']);
    assert.equal(plank[0].wmax, 320);
  });
});

describe('the styles: the pair spans the card, two columns of words on a wide card', { skip: skipWithoutSite }, () => {
  const css = readFileSync(sitePath('style.css'), 'utf8');
  const rule = (sel) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)?.[1] || '';

  it('one column card: the pair centred up to --pairmax, each picture up to --wmax, frames keep their shape (no layout shift)', () => {
    assert.match(rule('.made-piece'), /grid-template-columns: minmax\(0, 1fr\);/);
    assert.match(rule('.made-pair'), /max-width: calc\(var\(--pairmax, var\(--pair\)\) \* 1px\)/);
    assert.match(rule('.made-pair'), /margin: 0 auto/);
    assert.match(rule('.made-fig'), /max-width: calc\(var\(--wmax, var\(--w\)\) \* 1px\)/);
    assert.match(rule('.made-frame'), /width: 100%;/);
    assert.match(rule('.made-frame'), /aspect-ratio: var\(--w\) \/ var\(--h\)/);
  });

  it('the words in two columns, one on a narrow screen; no fixed colours', () => {
    assert.match(rule('.made-words'), /grid-template-columns: minmax\(0, 1fr\) minmax\(0, 1fr\)/);
    assert.match(css, /@media \(max-width: 860px\) \{ \.made-words \{ grid-template-columns: minmax\(0, 1fr\); \} \}/);
    for (const sel of ['.made-words', '.made-glitch-label', '.made-glitch-words']) assert.doesNotMatch(rule(sel), /#[0-9a-f]{3,8}\b|rgba?\(/i, sel);
  });
});

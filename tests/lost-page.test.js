/**
 * The page-not-found street (Austin 2026-12-03: "something clever using game UI for the site's
 * 404 page ... to communicate, we're lost"): the site's templates/404.html draws one theme block,
 * groddle/lost-street (src/Lost.php, styles in style.css, lost/lost.js for the quoin). Run under
 * plain PHP here: the words are real text, the signpost's arms are real links, the picture and the
 * HUD are hidden from screen readers, every picture is a file the game ships, the HUD words are the
 * game's own, and the Glitch's keyframes are still js/avatar-anims.js's idle3.
 */
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { sitePath, skipWithoutSite } from '../tools/repos.mjs';
import { PHP } from './php.js';
import { ANIMS, SHEET_FRAMES } from '../public/js/avatar-anims.js?v=7fe9e3ff';
import { ROUTE_TEXT } from '../public/js/map-routes.js?v=eab08cb5';
import { NO_MAP_TEXT } from '../public/js/ui/street-minimap.js?v=89b9189e';
import { QURAZY_SPAWN_LINE } from '../public/js/qurazy.js?v=f5bb6554';

const root = join(import.meta.dirname, '..');
let php = true;
try { execFileSync(PHP, ['-v'], { stdio: 'ignore' }); } catch { php = false; }
const skipPhp = skipWithoutSite || (php ? false : 'no php on PATH');

/** The block's HTML with its default words (block.json's defaults), drawn by the site's Lost class. */
function drawBlock(attrs = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'lost-'));
  try {
    writeFileSync(join(dir, 'run.php'), `<?php
namespace Minn { if (!class_exists('Minn\\\\Html')) { final class Html {
  public static function esc($s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
  public static function attr($s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
  public static function split(string $s): array { return preg_split('/(<[^>]*>)/', $s, -1, PREG_SPLIT_DELIM_CAPTURE | PREG_SPLIT_NO_EMPTY); }
} } }
namespace {
require ${JSON.stringify(sitePath('src/Inline.php'))};
require ${JSON.stringify(sitePath('src/Lost.php'))};
echo \\Groddle\\Minn\\Lost::street(json_decode(${JSON.stringify(JSON.stringify(attrs))}, true));
}
`);
    return execFileSync(PHP, [join(dir, 'run.php')], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The text of the first element matching a class (no nested tags of the same name). */
function textOf(html, re) {
  const m = html.match(re);
  return m ? m[1].replace(/<[^>]+>/g, '').replace(/&#0?39;/g, "'").trim() : null;
}

describe('the 404 page (site templates/404.html, block groddle/lost-street)', { skip: skipPhp }, () => {
  let html = '';
  before(() => { html = drawBlock(); });

  it('is the template: the header, the lost street and the footer, nothing else', () => {
    const tpl = readFileSync(sitePath('templates/404.html'), 'utf8');
    const blocks = [...tpl.matchAll(/<!-- wp:([a-z/-]+)/g)].map((m) => m[1]);
    assert.deepEqual(blocks, ['template-part', 'groddle/lost-street', 'template-part']);
    const minn = JSON.parse(readFileSync(sitePath('minn.json'), 'utf8'));
    assert.ok(minn.blocks.includes('groddle/lost-street'));
    const block = JSON.parse(readFileSync(sitePath('blocks/lost-street/block.json'), 'utf8'));
    assert.equal(block.name, 'groddle/lost-street');
    assert.match(readFileSync(sitePath('src/Extension.php'), 'utf8'), /Lost::register\(\$minn\);/);
  });

  it('says plainly that the page is not there, with one h1 and a Return to Ur button home', () => {
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    assert.equal(textOf(html, /<h1[^>]*>([\s\S]*?)<\/h1>/), 'Page not found');
    assert.equal(textOf(html, /<p class="lead">([\s\S]*?)<\/p>/), "This page isn't part of Ur.");
    assert.match(html, /<a class="lost-btn" href="\/">Return to Ur<\/a>/);
    assert.equal(textOf(html, /<p class="lost-hint">([\s\S]*?)<\/p>/), 'Or pick a way on the signpost.');
  });

  it('makes the signpost the way out: a named nav of plain links, arms alternating right and left from the top', () => {
    const nav = html.match(/<nav class="lost-post" aria-label="Signpost">([\s\S]*?)<\/nav>/);
    assert.ok(nav, 'the signpost is a nav');
    const arms = [...nav[1].matchAll(/<a class="lost-arm (lost-arm-[lr])" href="([^"]+)" style="--i:(\d)"><span>([^<]+)<\/span><\/a>/g)]
      .map((m) => [m[4], m[2], m[1], Number(m[3])]);
    assert.deepEqual(arms, [
      ['Play', '/play/online/', 'lost-arm-r', 0],
      ['Encyclopedia', '/encyclopedia/', 'lost-arm-l', 1],
      ['What’s New', '/whats-new/', 'lost-arm-r', 2],
      ['Restoration', '/restoration/', 'lost-arm-l', 3],
      ['Home', '/', 'lost-arm-r', 4],
    ]);
    assert.doesNotMatch(nav[0], /aria-hidden/, 'the links are not hidden');
  });

  it('hides the picture and the HUD from screen readers, and the quoin waits for its script', () => {
    for (const cls of ['lost-sky', 'lost-scenery', 'lost-piggy', 'lost-glitch', 'lost-hud']) {
      assert.match(html, new RegExp(`class="${cls}" aria-hidden="true"`), cls);
    }
    assert.match(html, /<button class="lost-quoin" type="button" aria-label="[^"]+" hidden>/);
    assert.match(readFileSync(sitePath('lost/lost.js'), 'utf8'), /quoin\.hidden = false/);
  });

  it('writes the HUD in the game\'s own words where it has them', () => {
    assert.equal(textOf(html, /<p class="lost-loc"><b>([^<]+)<\/b>/), 'An Unknown Destination');
    const gsjs = join(root, '..', 'glitch-GameServerJS', 'locations', 'location.js');
    if (existsSync(gsjs)) assert.match(readFileSync(gsjs, 'utf8'), /label\s*:\s*'An Unknown Destination'/);
    assert.equal(textOf(html, /<span class="lost-map-fog">([^<]+)<\/span>/), NO_MAP_TEXT);
    assert.match(html, new RegExp(`<b>${ROUTE_TEXT.to}The page you wanted</b><i>${ROUTE_TEXT.offPath}</i>`));
    const notice = textOf(html, /<p class="lost-notice">([^<]+)<\/p>/);
    assert.equal(notice, QURAZY_SPAWN_LINE.replace('a Qurazy Quoin', 'no page'));
  });

  it('uses no em dash in anything a reader sees', () => {
    const text = html.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(text, /—/);
    assert.doesNotMatch(readFileSync(sitePath('lost/lost.js'), 'utf8'), /—/);
  });

  it('draws only pictures the game ships (Tiny Speck art from public/)', () => {
    const css = readFileSync(sitePath('style.css'), 'utf8');
    const lostCss = css.slice(css.indexOf('/* The page-not-found street'));
    const refs = new Set([
      ...[...html.matchAll(/(?:src|srcset)="([^" ]+)/g)].map((m) => m[1]),
      ...[...lostCss.matchAll(/url\("(\/assets\/[^"]+)"\)/g)].map((m) => m[1]),
    ]);
    assert.ok(refs.size > 10);
    for (const ref of refs) {
      assert.match(ref, /^\/assets\//, ref);
      assert.ok(existsSync(join(root, 'public', ref)), `${ref} is in public/`);
    }
  });

  it('plays the Glitch\'s idle3 as js/avatar-anims.js has it, cell by cell at 30 fps, then a stand', () => {
    const cells = SHEET_FRAMES.idle3;
    const seq = ANIMS.idle3.map((f) => Math.max(0, cells.indexOf(f)));
    const all = [...seq, ...Array(66).fill(0)];
    const want = [];
    let prev = -1;
    all.forEach((c, i) => {
      if (c !== prev) want.push(`${+(i / all.length * 100).toFixed(3)}% { background-position: ${-(c % 13) * 94}px ${-Math.floor(c / 13) * 142}px; }`);
      prev = c;
    });
    const css = readFileSync(sitePath('style.css'), 'utf8');
    const body = css.match(/@keyframes lost-idle3 \{\n([\s\S]*?)\n\}/);
    assert.ok(body, 'the keyframes are there');
    assert.deepEqual(body[1].split('\n').map((l) => l.trim()), want);
    assert.match(css, new RegExp(`animation: lost-idle3 ${(all.length / 30).toFixed(3)}s steps\\(1, end\\) infinite`));
  });
});

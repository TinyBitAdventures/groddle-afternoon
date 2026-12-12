/**
 * NO SELECT (Austin 2026-12-11, live /play/online/, desktop Chrome: "Sometimes I accidentally select the UI
 * text"): a drag or a double click in the world highlighted the location pill, the verb menu over a Chicken
 * and a speech bubble. The play pages' <body> is user-select none (style.css, the NO SELECT block), and only
 * typing fields, the chat and activity logs, notes, books and the Gazette, mail being read, a report's
 * messages, <code> and .selectable opt back in.
 *
 * Static part: every stylesheet a play page loads (style.css, css/classic.css) and every feature module's own
 * CSS. Browser part (Chrome 1386 x 832, Modern and Classic; holds the browser lock): computed styles, a drag
 * across the top bar and the verb menu, a double click on the world, and a drag inside a chat line.
 * Run: node --test tests/no-select.test.js
 */
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'public');
const read = (p) => readFileSync(join(pub, p), 'utf8');
const PLAY_PAGES = ['play/index.html', 'play/online/index.html'];
const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

/** Top-level and nested rules of a sheet: [{ selector, body }] (at-rule wrappers are walked into). */
function rules(css) {
  const out = [];
  const walk = (src) => {
    let i = 0;
    while (i < src.length) {
      const open = src.indexOf('{', i);
      if (open < 0) break;
      const head = src.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      for (; j < src.length && depth; j++) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') depth--;
      }
      const inner = src.slice(open + 1, j - 1);
      if (head.startsWith('@')) walk(inner);
      else if (/[{}]/.test(inner)) walk(inner);
      else out.push({ selector: head.replace(/\s+/g, ' '), body: inner });
      i = j;
    }
  };
  walk(stripComments(css));
  return out;
}

const decl = (body, prop) => {
  const m = new RegExp(`(?:^|;)\\s*${prop.replace(/-/g, '\\-')}\\s*:\\s*([^;]+)`).exec(body);
  return m ? m[1].trim() : null;
};

/** The sheets a play page links (local ones). */
function linkedSheets(page) {
  return [...read(page).matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map((m) => m[1]);
}

/** Every .js under public/js (feature modules write their own CSS into the page). */
function jsFiles(dir = join(pub, 'js'), out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) jsFiles(p, out);
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}

const style = read('style.css');
const styleRules = rules(style);
const bodyRule = styleRules.find((r) => r.selector === 'body' && decl(r.body, 'user-select'));
const optIn = styleRules.filter((r) => decl(r.body, 'user-select') === 'text');

describe('NO SELECT: the play pages select no UI words', () => {
  it('both play pages load style.css, the sheet that holds the rule', () => {
    for (const page of PLAY_PAGES) assert.ok(linkedSheets(page).includes('style.css'), `${page} links style.css`);
  });

  it('<body> is user-select none, with the -webkit- spelling and no iOS long press callout', () => {
    assert.ok(bodyRule, 'a body rule sets user-select');
    assert.equal(decl(bodyRule.body, 'user-select'), 'none');
    assert.equal(decl(bodyRule.body, '-webkit-user-select'), 'none', 'Safari and iOS read the prefixed one');
    assert.equal(decl(bodyRule.body, '-webkit-touch-callout'), 'none');
  });

  it('one opt-in rule, at zero specificity, lists the words worth copying', () => {
    assert.equal(optIn.length, 1, `one rule opts back in: ${optIn.map((r) => r.selector).join(' | ')}`);
    const [rule] = optIn;
    assert.match(rule.selector, /^:where\(/, ':where() keeps chips and buttons inside a log (user-select none) out of a copy');
    assert.equal(decl(rule.body, '-webkit-user-select'), 'text');
    assert.equal(decl(rule.body, '-webkit-touch-callout'), 'default', 'a long press on a chat line still offers Copy');
    for (const want of ['input', 'textarea', 'select', '[contenteditable]', '.selectable', '.social-log', '.local-chat-stream',
      '.grp-lines', '.mp-log', '.activity-log-list', '.note-view .note-body', '.note-view .note-card > h2', '.mail-message-body',
      '.mail-quote', '.reports-messages', 'code']) {
      assert.ok(rule.selector.includes(want), `opts in ${want}`);
    }
  });

  it('every class the opt-in names is still drawn by the game (a rename would quietly drop it)', () => {
    const code = [read('game.js'), read('play/index.html'), ...jsFiles().map((p) => readFileSync(p, 'utf8'))].join('\n');
    const classes = [...new Set([...optIn[0].selector.matchAll(/\.([a-z][a-z0-9-]*)/g)].map((m) => m[1]))].filter((c) => c !== 'selectable');
    for (const c of classes) assert.ok(new RegExp(`['"\\s]${c}['"\\s]|class(?:Name)?:? ?['"][^'"]*\\b${c}\\b`).test(code), `.${c} is drawn somewhere`);
  });

  it('nothing else a play page loads opts UI back in (style.css, classic.css, the features\' own CSS)', () => {
    const sheets = [...new Set(PLAY_PAGES.flatMap(linkedSheets))];
    assert.ok(sheets.includes('css/classic.css'));
    for (const sheet of sheets) {
      for (const r of rules(read(sheet))) {
        for (const prop of ['user-select', '-webkit-user-select']) {
          const v = decl(r.body, prop);
          if (v == null || v === 'none' || (sheet === 'style.css' && r.selector === optIn[0].selector)) continue;
          assert.fail(`${sheet}: ${r.selector} sets ${prop}: ${v}`);
        }
      }
    }
    for (const file of jsFiles()) {
      const src = readFileSync(file, 'utf8');
      for (const m of src.matchAll(/(?:-webkit-)?user-select\s*:\s*([a-z-]+)/g)) assert.equal(m[1], 'none', `${relative(root, file)}: user-select ${m[1]}`);
      assert.doesNotMatch(src, /\.userSelect\s*=\s*['"](?!none)/, `${relative(root, file)} sets userSelect from script`);
    }
  });
});

let pw = null;
try { await import('../tools/qa/playwright-env.mjs'); pw = await import('playwright'); } catch { /* no Playwright */ }

describe('NO SELECT in Chrome: drags and double clicks select nothing, chat still copies', { skip: !pw && 'no Playwright' }, () => {
  const h = {};
  before(async () => {
    const { startServer } = await import(join(root, 'tools/qa/serve.mjs'));
    h.server = await startServer({ root: pub });
    h.openBrowser = (await import(join(root, 'tools/qa/browser.mjs'))).openBrowser;
  });
  after(async () => { await h.server?.stop(); });

  it('Modern and Classic, 1386 x 832', { timeout: 240_000 }, async () => {
    const PLAY = '/play/?autostart=1&fresh=1&resetgame=1&questoffer=off&hstip=0&seasonnotice=off&awardautoclose=400&animaldemo=chicken&animalrank=2&animalreset=1&animalroll=0.5';
    const out = {};
    const b = await h.openBrowser({ label: 'no-select test', waitMs: 30 * 60_000 });
    try {
      for (const ui of ['modern', 'classic']) {
        const r = (out[ui] = {});
        const ctx = await b.browser.newContext({ viewport: { width: 1386, height: 832 } });
        const page = await ctx.newPage();
        page.setDefaultTimeout(20000);
        await page.goto(`http://127.0.0.1:${h.server.address().port}${PLAY}${ui === 'classic' ? '&ui=classic' : ''}`);
        await page.waitForFunction(() => !document.body.classList.contains('is-booting') && document.getElementById('overlay')?.classList.contains('hidden'), null, { timeout: 60_000 });
        await page.waitForFunction(() => !document.querySelector('#award-screen.is-visible'), null, { timeout: 30_000 }).catch(() => {});
        await page.keyboard.press('e');
        await page.waitForFunction(() => document.getElementById('verb-menu')?.getClientRects().length > 0, null, { timeout: 10_000 }).catch(() => {});
        const sel = () => page.evaluate(() => String(getSelection()));
        const box = (q) => page.evaluate((s) => { const e = document.querySelector(s); if (!e?.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }, q);
        const drag = async (a, z) => {
          await page.evaluate(() => getSelection().removeAllRanges());
          await page.mouse.move(a.x, a.y);
          await page.mouse.down();
          for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + ((z.x - a.x) * i) / 10, a.y + ((z.y - a.y) * i) / 10);
          const s = await sel();
          await page.mouse.up();
          return s;
        };
        r.computed = await page.evaluate(() => {
          const us = (q) => { const e = document.querySelector(q); return e ? getComputedStyle(e).userSelect : 'missing'; };
          // A note's reading view as js/note-view.js draws it, to read its computed style.
          const nv = document.createElement('div');
          nv.className = 'note-view';
          nv.innerHTML = '<div class="note-card"><h2>A note</h2><div class="note-body">7Q9X</div><div class="note-actions"><button>Close</button></div></div>';
          document.body.append(nv);
          const res = {
            body: us('body'), canvas: us('#game-root canvas'), topbar: us('.top-bar'), nameplate: us('#street-nameplate'),
            verbMenu: us('#verb-menu'), packRow: us('#pack-row'), chatDock: us('#local-chat-dock'),
            chatInput: us('#local-chat-input'), socialLog: us('.social-log'),
            noteBody: us('.note-view .note-body'), noteTitle: us('.note-view .note-card > h2'), noteButton: us('.note-view .note-actions button'),
          };
          nv.remove();
          return res;
        });
        // A double click on a word (on main it selected "Groddle" in the location pill, Modern).
        const word = (q) => page.evaluate((s) => {
          for (const root of document.querySelectorAll(s)) {
            if (!root.getClientRects().length) continue;
            const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let n = w.nextNode(); n; n = w.nextNode()) {
              const at = n.data.search(/[A-Za-z]{4,}/);
              if (at < 0) continue;
              const rg = document.createRange();
              rg.setStart(n, at);
              rg.setEnd(n, at + 2);
              const b = rg.getBoundingClientRect();
              if (b.width && b.bottom > 0 && b.top < innerHeight) return { x: b.x + b.width / 2, y: b.y + b.height / 2, text: n.data.trim().slice(0, 40) };
            }
          }
          return null;
        }, q);
        const dbl = async (q) => {
          const at = await word(q);
          if (!at) return { missing: q };
          await page.evaluate(() => getSelection().removeAllRanges());
          await page.mouse.dblclick(at.x, at.y);
          return { text: at.text, sel: await sel() };
        };
        r.dblVerb = await dbl('#verb-menu');
        const vm = await box('#verb-menu .verb-menu-card') || await box('#verb-menu');
        r.verbMenu = Boolean(vm);
        if (vm) r.dragVerb = await drag({ x: vm.x + 8, y: vm.y + 8 }, { x: vm.x + vm.w - 8, y: vm.y + vm.h - 8 });
        await page.keyboard.press('Escape');
        const bar = await box('.top-bar');
        r.dragBar = await drag({ x: bar.x + 6, y: bar.y + bar.h / 2 }, { x: bar.x + bar.w - 6, y: bar.y + bar.h / 2 });
        r.dragWorld = await drag({ x: 300, y: 420 }, { x: 1100, y: 30 });
        r.dblBar = await dbl('#street-nameplate, .top-bar');
        await page.evaluate(() => getSelection().removeAllRanges());
        await page.mouse.dblclick(520, 430);
        r.dblWorld = await sel();
        // A line in the chat log selects.
        // #1197 (5497acdad63, as Glitch did): / opens Local chat with the slash typed, ready for a command; a plain line drops it.
        await page.keyboard.press('/');
        await page.keyboard.press('Backspace');
        await page.keyboard.type('copy me 7Q9X', { delay: 10 });
        r.typed = await page.evaluate(() => document.activeElement?.value || '');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(600);
        const line = await page.evaluate(() => {
          for (const l of document.querySelectorAll('.social-log')) {
            if (!l.getClientRects().length) continue;
            const w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT);
            for (let n = w.nextNode(); n; n = w.nextNode()) {
              if (!n.data.includes('copy me 7Q9X')) continue;
              const rg = document.createRange();
              rg.selectNodeContents(n);
              const b = rg.getBoundingClientRect();
              return { x: b.x, y: b.y, w: b.width, h: b.height };
            }
          }
          return null;
        });
        r.chatLine = Boolean(line);
        if (line) r.dragChat = await drag({ x: line.x + 1, y: line.y + line.h / 2 }, { x: line.x + line.w - 1, y: line.y + line.h / 2 });
        await ctx.close();
      }
    } finally { await b.close(); }
    for (const [ui, r] of Object.entries(out)) {
      const c = r.computed;
      for (const k of ['body', 'canvas', 'topbar', 'nameplate', 'verbMenu', 'packRow', 'chatDock', 'noteButton']) assert.equal(c[k], 'none', `${ui}: ${k} ${JSON.stringify(c)}`);
      for (const k of ['chatInput', 'socialLog', 'noteBody', 'noteTitle']) assert.equal(c[k], 'text', `${ui}: ${k} ${JSON.stringify(c)}`);
      assert.ok(r.verbMenu, `${ui}: the Chicken's verb menu opened`);
      assert.equal(r.dragVerb, '', `${ui}: a drag across the verb menu`);
      assert.equal(r.dragBar, '', `${ui}: a drag across the top bar`);
      assert.equal(r.dragWorld, '', `${ui}: a drag from the world over the HUD`);
      assert.equal(r.dblWorld, '', `${ui}: a double click on the world`);
      for (const k of ['dblVerb', 'dblBar']) assert.equal(r[k].sel, '', `${ui}: ${k} ${JSON.stringify(r[k])}`);
      assert.equal(r.typed, 'copy me 7Q9X', `${ui}: the chat box types`);
      assert.ok(r.chatLine, `${ui}: the line shows in the chat log`);
      assert.match(r.dragChat, /copy me 7Q9X/, `${ui}: a drag over a chat line selects it`);
    }
  });
});

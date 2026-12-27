/**
 * Every file that names a kind of home, with who answered for the others (tests/home-kinds-register.test.js, plan K4.2
 * of own-a-model-home). The game, the site and the realtime server are scanned for code (never comments) that names an
 * apartment or a treehouse: 'treehouse', TREE_, RH_HOME_TREE, placeTreehouse, PLACE_TREEHOUSE, `treehouse:`, `.treehouse`,
 * their gardens' and rooms' names. Each such file has a row in tests/fixtures/home-kinds-register.json:
 *
 *   old    how often it names an apartment or a treehouse: one more is a new switch, and fails until somebody answers
 *   model  how often it names a model home
 *   elses  its "apartment, else treehouse" (or the other way round): an unknown kind read as another home
 *   how    'table'  it reads js/home-kinds.js (home-rooms.js; HomeKinds.php; home_kinds.go) for what is per home
 *          'model'  it has its own code for each kind, a model home's among them
 *          'reason' the kinds it leaves out are right to leave out; `why` says so
 *          'todo'   nobody has answered yet
 *   why    in words; needed for 'reason', and `elseWhy` for any `elses` that are right
 *
 *   node tools/home-kinds-register.mjs                 what differs from the list (exit 1 when anything does)
 *   node tools/home-kinds-register.mjs --write         rewrites the list: counts as they are, answers kept, a file new
 *                                                      to it as 'todo', one that names no kind any more left out; and
 *                                                      says which counts changed, for somebody to answer again
 *   ... --write js/homes.js=table "js/x.js=reason:Glitch's own towers only"     and answers those
 *
 * `todoAllowed` in the list lets 'todo' rows pass while the work goes on (their counts are not held either); take it
 * out and they fail. GRODDLE_HOME_KINDS_TODO=1 or 0 says the same for one run.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as acorn from 'acorn';

import { GAME_DIR, HAS_SERVER, HAS_SITE, SERVER_DIR, SITE_DIR } from './repos.mjs';

export const REGISTER_FILE = join(GAME_DIR, 'tests/fixtures/home-kinds-register.json');

/** The code of each repo that a kind of home can be in: [its folder, what is under it]. */
const REPOS = Object.freeze({
  game: { has: true, dir: GAME_DIR, under: ['public/js', 'public/game.js', 'tools'], code: /\.m?js$/ },
  site: { has: HAS_SITE, dir: SITE_DIR, under: ['src', 'bin', 'homes', 'players', 'parts'], code: /\.php$/ },
  server: { has: HAS_SERVER, dir: SERVER_DIR, under: ['.'], code: /(?<!_test)\.go$/ },
});
/** The table itself, its reader on the site, and this tool. */
const NOT = new Set(['game:public/js/home-kinds.js', 'site:src/HomeKinds.php', 'game:tools/build-home-kinds.mjs', 'game:tools/home-kinds-register.mjs']);

const named = (kind, prefix) => new RegExp([
  `(['"\`])${kind}(?::\\d{1,2})?\\1`, // 'treehouse', 'treehouse:1'
  `(?<![\\w$])${kind}\\s*:(?!:)`, // { treehouse: ... }
  `\\.${kind}\\b(?!-|\\.js)`, // visit.treehouse, and not a style's name
  `${kind}Rooms\\b`,
  `\\bRH_HOME_${prefix}(?![A-Z])`,
  `(?<=['"\`(|^])${prefix}(?=_[^A-Za-z_])`, // "TREE_", /^TREE_([1-9]/; not TREE_CLASSES
  `(?<=[|(])${prefix}(?=[|)])`, // (?:APT|TREE)
  `\\b(?:place|inside|in)${kind[0].toUpperCase()}${kind.slice(1)}s?\\b`,
  `\\b(?:PLACE|INSIDE|KIND|HOME)_${kind.toUpperCase()}(?:_TSID)?\\b`,
  `\\b${kind}StreetPrefix\\b`,
].join('|'), 'g');
const NAMES = Object.freeze({
  apartment: named('apartment', 'APT'),
  yards: /(['"`])(?:balcony|bog_cellar)(?::\d{1,2})?\1/g,
  treehouse: named('treehouse', 'TREE'),
  model: new RegExp(`${named('model', 'MODEL').source}|\\bMODEL_PLACE\\b|\\bis(?:Model(?:Decor|Yard|Street|Home\\w*)|HomeModel)\\b`, 'g'),
});
const READS_TABLE = Object.freeze({
  game: /\/home-(?:kinds|rooms)\.js/,
  site: /\bHomeKinds::/,
  server: /\b(?:homeKinds?\w*|homeRoom(?:Of|Street|Streets)\w*|homeThing\w*|homeYardOf|homeBoxPlace|placeParse|placeName)\b/,
});

const count = (text, re) => (text.match(re) || []).length;

/** JS without its comments, by the parser. */
function jsCode(text) {
  const cut = [];
  const ast = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true, allowReturnOutsideFunction: true, onComment: (block, body, from, to) => cut.push([from, to]) });
  let out = '';
  let at = 0;
  for (const [from, to] of cut) { out += text.slice(at, from) + ' '.repeat(to - from); at = to; }
  return { code: out + text.slice(at), ast };
}

/** PHP or Go without its comments: a pass over its strings and comments (Go's ` strings, PHP's # comments and heredocs). */
export function plainCode(text, php) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const two = text.slice(i, i + 2);
    if (two === '//' || (php && c === '#' && text[i + 1] !== '[')) {
      const end = text.indexOf('\n', i);
      i = end < 0 ? text.length : end;
    } else if (two === '/*') {
      const end = text.indexOf('*/', i + 2);
      i = end < 0 ? text.length : end + 2;
      out += ' ';
    } else if (php && text.startsWith('<<<', i)) {
      const m = /^<<<\s*(['"]?)(\w+)\1[^\n]*\n/.exec(text.slice(i, i + 200));
      const end = m ? new RegExp(`\\n\\s*${m[2]}\\b`).exec(text.slice(i + m[0].length - 1)) : null;
      const to = end ? i + m[0].length - 1 + end.index + end[0].length : i + 3;
      out += text.slice(i, to);
      i = to;
    } else if (c === '"' || c === "'" || (!php && c === '`')) {
      let j = i + 1;
      while (j < text.length && text[j] !== c) j += text[j] === '\\' && c !== '`' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

const OTHER = Object.freeze({
  treehouse: /apartment|\bapt[A-Z]|\bAPT|Apt\b|balcony/i,
  apartment: /treehouse|\btree[A-Z]|\bTREE|_TREE/,
});
/** What says a kind in a test: its id, its garden, its letter. */
const SAID = Object.freeze({ treehouse: `(?:['"](?:treehouse|tree|t)['"]|(?:\\w+::)?(?:PLACE|KIND)_TREEHOUSE\\b)`, apartment: `(?:['"](?:apartment|balcony|p)['"]|(?:\\w+::)?(?:PLACE|KIND)_APARTMENT\\b)` });
const asks = (code, kind) => new RegExp(`(?:===?|!==?)\\s*${SAID[kind]}|['"]${kind}['"][^\\]]*\\]\\.includes`).test(code);

/** "It is a treehouse, or else an apartment": the branch a kind falls to that names the other one and does not ask for it. */
function elseHomes(test, yes, no) {
  for (const kind of ['treehouse', 'apartment']) {
    const m = new RegExp(`(===?|!==?)\\s*${SAID[kind]}`).exec(test);
    if (!m || /&&/.test(test)) continue;
    const rest = m[1].startsWith('!') ? yes : no;
    const other = kind === 'treehouse' ? 'apartment' : 'treehouse';
    if (OTHER[kind].test(rest) && !asks(rest, other)) return true;
  }
  return false;
}

function jsElses(ast, code) {
  let n = 0;
  const src = (node) => code.slice(node.start, node.end);
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (typeof node.type !== 'string') return;
    if (node.type === 'ConditionalExpression' && elseHomes(src(node.test), src(node.consequent), src(node.alternate))) n += 1;
    for (const key of Object.keys(node)) if (key !== 'type' && key !== 'start' && key !== 'end') walk(node[key]);
  };
  walk(ast);
  return n;
}

function phpElses(code) {
  let n = 0;
  for (const { index } of code.matchAll(/(?<!\?)\?(?![?>:-])/g)) {
    const test = /[^?;{}\n]{0,120}$/.exec(code.slice(Math.max(0, index - 120), index))[0];
    const m = /^((?:::|[^:;]){1,160}?):(?!:)([^;\n]{1,200})/.exec(code.slice(index + 1, index + 400));
    if (m && elseHomes(test, m[1], m[2])) n += 1;
  }
  for (const m of code.matchAll(/\bdefault\s*=>\s*([^,}\n]{1,120})/g)) if (new RegExp(`^(?:${SAID.treehouse}|${SAID.apartment})`).test(m[1])) n += 1;
  return n;
}

function files(dir, under, code) {
  const out = [];
  const visit = (path) => {
    let rows;
    try { rows = readdirSync(path, { withFileTypes: true }); } catch { if (code.test(path)) out.push(path); return; }
    for (const row of rows) {
      if (row.name.startsWith('.') || row.name === 'node_modules' || row.name === 'vendor') continue;
      if (row.isDirectory()) visit(join(path, row.name));
      else if (row.isFile() && code.test(row.name)) out.push(join(path, row.name));
    }
  };
  for (const u of under) visit(join(dir, u));
  return out;
}

/** What each file of the repos here names: { 'game:public/js/homes.js': { old, model, elses, table } }, files that name no apartment or treehouse left out. */
export function scanKinds() {
  const out = {};
  for (const [repo, { has, dir, under, code }] of Object.entries(REPOS)) {
    if (!has) continue;
    for (const path of files(dir, under, code)) {
      const key = `${repo}:${relative(dir, path).split(sep).join('/')}`;
      if (NOT.has(key)) continue;
      const text = readFileSync(path, 'utf8');
      if (!/apartment|treehouse|APT|TREE|balcony|bog_cellar/i.test(text)) continue;
      let plain;
      let ast = null;
      if (repo === 'game') ({ code: plain, ast } = jsCode(text));
      else plain = plainCode(text, repo === 'site');
      const old = count(plain, NAMES.apartment) + count(plain, NAMES.yards) + count(plain, NAMES.treehouse);
      if (!old) continue;
      out[key] = { old, model: count(plain, NAMES.model), elses: ast ? jsElses(ast, plain) : repo === 'site' ? phpElses(plain) : 0, table: READS_TABLE[repo].test(plain) };
    }
  }
  return out;
}

export const readRegister = () => JSON.parse(readFileSync(REGISTER_FILE, 'utf8'));

export const HOWS = Object.freeze(['table', 'model', 'reason', 'todo']);

/** Whether 'todo' rows pass: this run's word, else the list's. */
export function todoAllowed(list, env = process.env.GRODDLE_HOME_KINDS_TODO) {
  return env === '1' || (env !== '0' && list.todoAllowed === true);
}

/** What is wrong with the list, in words, against what the repos hold now. `repos`: the ones checked out here. PURE. */
export function registerFaults(list, scan, { todo = false, repos = Object.keys(REPOS) } = {}) {
  const out = [];
  const rows = Object.fromEntries(Object.entries(list.files || {}).filter(([key]) => repos.includes(key.split(':')[0])));
  for (const key of Object.keys(scan)) if (!rows[key]) out.push(`${key} names an apartment or a treehouse (${scan[key].old}) and nobody answered for a model home`);
  for (const [key, row] of Object.entries(rows)) {
    const now = scan[key];
    if (!now) { out.push(`${key} names no kind of home any more: take it off the list`); continue; }
    if (!HOWS.includes(row.how)) out.push(`${key}: how is "${row.how}"`);
    if (row.how === 'todo') { if (!todo) out.push(`${key} is still to do${row.why ? ` (${row.why})` : ''}`); continue; }
    if (now.old !== row.old) out.push(`${key} names an apartment or a treehouse ${now.old} times, not ${row.old}: a new switch needs its model home`);
    if (row.how === 'table' && !now.table) out.push(`${key} does not read the table`);
    if (row.how === 'model' && !now.model) out.push(`${key} does not name a model home`);
    if (row.how === 'reason' && !String(row.why || '').trim()) out.push(`${key} gives no reason`);
    if (now.elses !== (row.elses || 0)) out.push(`${key} says "apartment, else treehouse" ${now.elses} times, not ${row.elses || 0}`);
    if (now.elses && !String(row.elseWhy || '').trim()) out.push(`${key} reads an unknown kind as another home ("apartment, else treehouse", ${now.elses})`);
  }
  return out;
}

/** The list as the repos are now: answers kept, new files 'todo', and what changed for somebody to answer again. PURE. */
export function refreshed(list, scan, answers = {}, repos = Object.keys(REPOS)) {
  const files = {};
  const changed = [];
  const old = list.files || {};
  for (const [key, row] of Object.entries(old)) if (!repos.includes(key.split(':')[0])) files[key] = row;
  for (const [key, now] of Object.entries(scan)) {
    const was = old[key];
    const row = { old: now.old, model: now.model, ...(now.elses ? { elses: now.elses } : {}), ...(answers[key] || { how: was?.how || 'todo', ...(was?.why ? { why: was.why } : {}) }), ...(now.elses && was?.elseWhy ? { elseWhy: was.elseWhy } : {}) };
    if (!was) changed.push(`${key}: new, ${row.how}`);
    else if (was.old !== now.old || (was.elses || 0) !== now.elses) changed.push(`${key}: ${was.old} -> ${now.old}${now.elses ? `, ${now.elses} "or else"` : ''} (${row.how})`);
    files[key] = row;
  }
  for (const key of Object.keys(old)) if (!files[key]) changed.push(`${key}: gone`);
  const order = (key) => `${Object.keys(REPOS).indexOf(key.split(':')[0])}${key}`;
  return { list: { ...list, files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => (order(a) < order(b) ? -1 : 1))) }, changed };
}

export const reposHere = () => Object.keys(REPOS).filter((r) => REPOS[r].has);

/** `js/homes.js=table`, `HomeYard.php=model`, `game:tools/x.mjs=reason:words`: the file by any end of its path that names one. */
function answersFrom(args, scan) {
  const out = {};
  for (const arg of args) {
    const m = /^([^=]+)=(table|model|reason|todo)(?::([\s\S]+))?$/.exec(arg);
    if (!m) throw new Error(`not an answer: ${arg}`);
    const hits = Object.keys(scan).filter((k) => k === m[1] || k.endsWith(`/${m[1]}`) || k.endsWith(`:${m[1]}`));
    if (hits.length !== 1) throw new Error(`${m[1]}: ${hits.length ? hits.join(', ') : 'names no kind'}`);
    out[hits[0]] = { how: m[2], ...(m[3] ? { why: m[3].trim() } : {}) };
  }
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2);
  const scan = scanKinds();
  let list = { files: {} };
  try { list = readRegister(); } catch { /* the first one */ }
  if (args.includes('--write')) {
    const next = refreshed(list, scan, answersFrom(args.filter((a) => a !== '--write'), scan), reposHere());
    const rows = Object.entries(next.list.files).map(([key, row]) => `  ${JSON.stringify(key)}: ${JSON.stringify(row)}`);
    const { files: _files, ...head } = next.list;
    writeFileSync(REGISTER_FILE, `{\n${Object.entries(head).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join('')} "files": {\n${rows.join(',\n')}\n }\n}\n`);
    console.log(next.changed.join('\n') || 'nothing changed');
  } else {
    const faults = registerFaults(list, scan, { todo: todoAllowed(list), repos: reposHere() });
    console.log(faults.join('\n') || 'home kinds: every file is answered for');
    if (faults.length) process.exit(1);
  }
}

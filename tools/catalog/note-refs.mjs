/**
 * Stale notes (#1060, Austin 2026-12-08): an inventory override's note (tools/inventory/overrides.json
 * reason, mpReason, mpHow) that names a file or a function the code no longer has. G978 removed the
 * Stoot memorial (game.js spawnStootMemorial) in v0.48.0 and the doll's note kept saying it "registers
 * the doll", so the catalog read it as a place in the world. Handouts carry site + mark and fail the
 * catalog's --check when the code moves (tools/catalog/handouts.mjs); this does the same for the
 * notes the catalog and the encyclopedia read: `node tools/catalog/build.mjs --check` fails on one.
 *
 * A file reference is a word ending .js, .mjs, .go or .php ("js/funpickle.js", "inc_mail.js",
 * "items/stoot_barfield_pullstring_doll.js"). It stands when a file with that path ending exists in
 * the game (public/, tools/, the repo root), the site or server repo when they are beside it, or
 * Tiny Speck's GSJS ("no items/seed_grain.js in GSJS" says a file is absent, and is not read). When
 * the site or server repo is not beside the game (a public clone of the game alone), a .php or .go
 * file is not judged. A function reference is the identifier right after a file reference
 * ("game.js spawnStootMemorial", "js/funpickle.js shouldPlaceFind"), when it reads as code
 * (camelCase, CONSTANT_CASE or snake_case): it stands when one of the files it may be has it.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const SKIP_DIRS = new Set(['node_modules', '.git', 'assets', 'encyclopedia', 'test-results', 'shots', 'research', 'vendor']);
const EXT = /\.(?:js|mjs|go|php)$/;

/** Every code file under `dir` (relative paths), the big generated and asset folders left out. */
function codeFiles(dir, rel = '', out = []) {
  let list;
  try {
    list = readdirSync(join(dir, rel), { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of list) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) codeFiles(dir, r, out);
    } else if (EXT.test(e.name)) out.push(r);
  }
  return out;
}

/** The code the notes may name: { byBase: Map(base -> [abs path]), paths: [abs] }. */
export function codeIndex({ root = ROOT, gsjs = join(root, '..', 'glitch-GameServerJS'), extra = [] } = {}) {
  const dirs = [root, gsjs, ...extra].filter((d) => existsSync(d));
  const byBase = new Map();
  const paths = [];
  for (const d of dirs) {
    for (const r of codeFiles(d)) {
      const abs = join(d, r);
      paths.push(abs);
      const b = basename(r);
      if (!byBase.has(b)) byBase.set(b, []);
      byBase.get(b).push(abs);
    }
  }
  return { byBase, paths };
}

const FILE_REF = /(?<!\b(?:no|without) )(?<![\w./-])((?:[\w.-]+\/)*[\w.-]+\.(?:js|mjs|go|php))(?![\w])(?:\s+([A-Za-z_$][\w$]*))?/g;
/** An identifier that reads as code, not an English word. */
const CODE_WORD = /^(?:[a-z]+[A-Z][\w$]*|[A-Z][A-Z0-9]*_[A-Z0-9_]+|[A-Z]{2,}[A-Z0-9]*|[a-z][a-z0-9]*_[a-z0-9_]+)$/;

/** PURE: the file and function references in one note: [{ file, fn? }]. */
export function noteRefs(text) {
  const out = [];
  for (const m of String(text || '').matchAll(FILE_REF)) {
    const fn = m[2] && CODE_WORD.test(m[2]) ? m[2] : null;
    out.push({ file: m[1], ...(fn ? { fn } : {}) });
  }
  return out;
}

/** The files a reference may be (path endings matched on whole folders). */
function filesFor(ref, idx) {
  const base = basename(ref);
  const tail = ref.replace(/^public\//, '');
  return (idx.byBase.get(base) || []).filter((abs) => abs.endsWith(`/${tail}`) || abs.endsWith(`/${ref}`));
}

/**
 * The stale references in the overrides' notes: ["<key> <field>: <what> is gone"]. `overrides` is
 * overrides.json parsed; `keys` limits which entries are read (default: all); `judge(file)` false
 * leaves a reference that names no file it can find alone (a repo that is not here).
 */
export function staleNotes(overrides, idx = codeIndex(), keys = () => true, { judge = () => true } = {}) {
  const out = [];
  const texts = new Map();
  const textOf = (abs) => {
    if (!texts.has(abs)) texts.set(abs, readFileSync(abs, 'utf8'));
    return texts.get(abs);
  };
  for (const [key, row] of Object.entries(overrides)) {
    if (!keys(key) || !row || typeof row !== 'object') continue;
    for (const field of ['reason', 'mpReason', 'mpHow']) {
      for (const ref of noteRefs(row[field])) {
        const files = filesFor(ref.file, idx);
        if (!files.length && !judge(ref.file)) continue;
        if (!files.length) {
          out.push(`${key} ${field}: names ${ref.file}, which no longer exists`);
          continue;
        }
        if (ref.fn && !files.some((abs) => textOf(abs).includes(ref.fn))) out.push(`${key} ${field}: names ${ref.file} ${ref.fn}, which is no longer in it`);
      }
    }
  }
  return out;
}

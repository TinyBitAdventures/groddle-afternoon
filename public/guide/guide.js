/**
 * The Guide's pages (/guide/, tools/guide/): a demo is a few saved screens of the game (its own HTML and CSS over a still
 * of the street, recorded by tools/guide/record.mjs), shown in a frame with no scripts in it. Doing what a step says
 * shows the next screen. No game runs here. Also the numbered spots on a picture, and the search on the contents page.
 */
const siteBase = new URL('..', import.meta.url);
const el = (tag, cls = '', text = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
const RING = '#gd-ring{position:fixed;inset:auto;margin:0;padding:0;overflow:visible;background:none;z-index:2147483000;pointer-events:none;box-sizing:border-box;border:3px solid #e58b3f;border-radius:14px;box-shadow:0 0 0 4px rgba(255,255,255,.75),0 0 0 7px rgba(229,139,63,.35)}'
  + '@media (prefers-reduced-motion:no-preference){#gd-ring{animation:gd 1.3s ease-in-out infinite!important}#gd-ring.is-nudge{animation:gdn .32s ease-in-out 2!important}}@keyframes gd{50%{transform:scale(1.05)}}@keyframes gdn{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}'
  // Still windows: whatever they were fading or sliding in from, they are there.
  + 'html,body{overflow:hidden!important}*:not(#gd-ring){animation:none!important;transition:none!important}body,body *{cursor:default}button,a,[role=button],.pack-slot{cursor:pointer!important}';

class Demo {
  constructor(box) {
    this.box = box;
    this.steps = JSON.parse(box.querySelector('script[type="application/json"]').textContent);
    this.items = [...box.querySelectorAll('.gd-steps > li')];
    this.at = 0;
    this.load();
  }

  async load() {
    const stage = this.box.querySelector('.gd-stage');
    try {
      const res = await fetch(new URL(`demos/${this.box.dataset.demo}.json?v=${this.box.dataset.key}`, import.meta.url));
      if (!res.ok) return;
      this.data = await res.json();
    } catch { return; } // the picture and the written steps stay
    const frame = this.frame = el('iframe', 'gd-frame');
    frame.title = 'A practice screen';
    frame.setAttribute('sandbox', 'allow-same-origin'); // no scripts, no forms, no links out
    frame.tabIndex = -1;
    [this.w, this.h] = this.data.size;
    frame.style.width = `${this.w}px`;
    frame.style.height = `${this.h}px`;
    frame.srcdoc = `<!doctype html><html><head><base href="${siteBase.href}"><style>${this.data.css.replace(/<\//g, '<\\/')}</style><style>${RING}</style></head><body></body></html>`;
    await new Promise((ok) => { frame.addEventListener('load', ok, { once: true }); stage.append(frame); });
    const doc = this.doc = frame.contentDocument;
    new ResizeObserver(() => this.fit()).observe(stage);
    this.fit();
    doc.addEventListener('click', (e) => this.press(e), true);
    // A drag counts where it is let go.
    doc.addEventListener('pointerdown', (e) => { this.down = [e.clientX, e.clientY]; }, true);
    doc.addEventListener('pointerup', (e) => { if (this.down && Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) > 40 && this.step?.drag) this.go(this.at + 1); this.down = null; }, true);
    doc.addEventListener('dragstart', (e) => e.preventDefault(), true);
    doc.addEventListener('submit', (e) => e.preventDefault(), true);
    doc.addEventListener('input', () => this.typed(), true);
    doc.addEventListener('keydown', (e) => this.key(e), true);
    this.controls();
    this.go(0);
    this.box.classList.add('is-ready');
  }

  get step() { return this.steps[this.at]; }

  fit() {
    const stage = this.box.querySelector('.gd-stage');
    this.frame.style.transform = `scale(${stage.clientWidth / this.w})`;
  }

  controls() {
    const bar = el('div', 'gd-bar');
    this.say = el('span', 'gd-say');
    this.say.setAttribute('role', 'status');
    this.back = el('button', 'gd-btn', 'Back');
    this.next = el('button', 'gd-btn', 'Next');
    this.back.type = this.next.type = 'button';
    this.back.addEventListener('click', () => this.go(this.at - 1));
    this.next.addEventListener('click', () => this.go(this.at >= this.steps.length ? 0 : this.at + 1));
    bar.append(this.say, this.back, this.next);
    this.box.append(bar);
  }

  /** Show screen n: the screen before step n (the last one, after them all). */
  go(n) {
    const { doc, data } = this;
    this.at = Math.max(0, Math.min(n, this.steps.length));
    const scene = data.scenes[this.at];
    const dress = (node, attrs) => { for (const a of [...node.attributes]) if (!(a.name in attrs)) node.removeAttribute(a.name); for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v); };
    dress(doc.documentElement, scene.root);
    dress(doc.body, scene.body);
    doc.body.innerHTML = scene.html;
    for (const img of doc.querySelectorAll('[data-gd-street]')) { img.style.position = 'fixed'; img.src = new URL(`demos/${scene.bg}?v=${this.box.dataset.key}`, import.meta.url).href; } // the still is of the whole window (Classic's street has a frame round it)
    // Open lists and the like are drawn over everything only once they are asked to show.
    for (const x of doc.querySelectorAll('[popover]')) if (x.style.display !== 'none') { try { x.showPopover(); } catch { /* shown as it is */ } }
    for (const x of doc.querySelectorAll('[data-gd-scroll]')) [x.scrollTop, x.scrollLeft] = x.dataset.gdScroll.split(',').map(Number);
    for (const x of doc.querySelectorAll('a[href]')) x.removeAttribute('href');
    this.items.forEach((li, i) => { li.classList.toggle('is-done', i < this.at); li.classList.toggle('is-now', i === this.at); });
    const over = this.at >= this.steps.length;
    this.say.textContent = over ? 'Done.' : `Step ${this.at + 1} of ${this.steps.length}`;
    this.next.textContent = over ? 'Again' : 'Next';
    this.back.disabled = this.at === 0;
    this.box.classList.toggle('is-over', over);
    this.ring();
  }

  target() {
    const { point } = this.step || {};
    if (typeof point !== 'string') return null;
    return [...this.doc.querySelectorAll(point)].find((x) => x.getClientRects().length && this.doc.defaultView.getComputedStyle(x).visibility !== 'hidden') || null;
  }

  ring() {
    const { point } = this.step || {};
    if (!point) return;
    const t = this.target();
    if (!t && !Array.isArray(point)) return;
    t?.scrollIntoView({ block: 'nearest' });
    const b = t ? t.getBoundingClientRect() : { left: (point[0] / 100) * this.w - 30, top: (point[1] / 100) * this.h - 30, width: 60, height: 60 };
    const ring = this.doc.createElement('div');
    ring.id = 'gd-ring';
    for (const [k, v] of [['left', b.left - 5], ['top', b.top - 5], ['width', b.width + 10], ['height', b.height + 10]]) ring.style[k] = `${v}px`;
    this.doc.body.append(ring);
    if (ring.showPopover) { ring.popover = 'manual'; ring.showPopover(); } // over an open list too
  }

  press(e) {
    e.preventDefault();
    if (!this.step) return;
    const b = this.doc.getElementById('gd-ring')?.getBoundingClientRect();
    const on = b && e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom;
    if (this.step.type) {
      const field = this.field();
      if (e.target === field && field !== this.target()) { field.focus(); return; }
      if (on) { this.fill(field); return; }
    }
    if (on && !this.step.drag) { this.go(this.at + 1); return; }
    const ring = this.doc.getElementById('gd-ring');
    if (ring) { ring.classList.remove('is-nudge'); void ring.offsetWidth; ring.classList.add('is-nudge'); }
  }

  /** The box a typing step types in: the one pointed at, else the last one on the screen. */
  field() {
    const boxes = 'input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, [contenteditable="true"]';
    const t = this.target();
    if (t?.matches(boxes)) return t;
    return [...this.doc.querySelectorAll(boxes)].filter((x) => x.getClientRects().length).at(-1) || null;
  }

  /** Types the step's words for the visitor, then shows what comes of it. */
  fill(field) {
    const { type } = this.step;
    const step = this.at;
    if (!field) { this.go(step + 1); return; }
    field.focus({ preventScroll: true });
    let n = 0;
    const next = () => {
      if (this.at !== step) return;
      n += 1;
      if ('value' in field) field.value = type.slice(0, n); else field.textContent = type.slice(0, n);
      if (n < type.length) setTimeout(next, 55);
      else setTimeout(() => { if (this.at === step) this.go(step + 1); }, 420);
    };
    next();
  }

  typed() {
    const { type } = this.step || {};
    const at = this.doc.activeElement;
    if (type && String(at?.value || at?.textContent || '').trim().toLowerCase().includes(type.toLowerCase())) this.go(this.at + 1);
  }

  key(e) {
    const { key, type } = this.step || {};
    if (key) {
      const parts = key.split('+');
      const want = { esc: 'escape', space: ' ' }[parts.at(-1).toLowerCase()] || parts.at(-1).toLowerCase();
      if (e.key.toLowerCase() === want && e.shiftKey === parts.includes('Shift')) { e.preventDefault(); this.go(this.at + 1); return; }
    }
    if (!type) { if (e.key !== 'Tab') e.preventDefault(); }
  }
}

// A demo is set up as it comes near, and not at all where the visitor asked for less data.
const near = new IntersectionObserver((seen) => {
  for (const s of seen) if (s.isIntersecting) { near.unobserve(s.target); new Demo(s.target); }
}, { rootMargin: '500px' });
if (!navigator.connection?.saveData) for (const box of document.querySelectorAll('.gd-demo[data-key]')) near.observe(box);

document.addEventListener('click', (e) => {
  const mark = e.target.closest?.('.gd-mark');
  if (mark) pick(mark.closest('.gd-shot'), [...mark.parentElement.querySelectorAll('.gd-mark')].indexOf(mark));
  const row = e.target.closest?.('.gd-marks > li');
  if (row) pick(row.closest('.gd-shot'), [...row.parentElement.children].indexOf(row));
});

function pick(shot, n) {
  shot.querySelectorAll('.gd-mark').forEach((m, i) => m.classList.toggle('is-on', i === n));
  shot.querySelectorAll('.gd-marks > li').forEach((m, i) => m.classList.toggle('is-on', i === n));
}

/** PURE: the parts whose heading, topic or words hold every word asked for, headings first. */
export function findParts(rows, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const score = (r) => {
    const h = `${r.h} ${r.t}`.toLowerCase();
    if (!words.every((w) => h.includes(w) || r.w.includes(w))) return 0;
    return 1 + words.filter((w) => h.includes(w)).length * 3;
  };
  return rows.map((r) => [score(r), r]).filter(([s]) => s).sort((a, b) => b[0] - a[0]).slice(0, 12).map(([, r]) => r);
}

const q = document.getElementById('gd-q');
if (q) {
  const found = document.querySelector('.gd-found');
  let rows = null;
  q.addEventListener('input', async () => {
    rows ??= fetch(new URL('search.json', import.meta.url)).then((r) => r.json());
    const hits = findParts(await rows, q.value);
    found.replaceChildren(...hits.map((r) => {
      const a = el('a', '', r.h);
      a.href = r.u;
      a.append(el('span', '', r.t));
      const li = el('li');
      li.append(a);
      return li;
    }));
    if (q.value.trim() && !hits.length) found.replaceChildren(el('li', 'is-none', 'Nothing here by that name. The Encyclopedia may have it.'));
    found.hidden = !q.value.trim();
  });
}

/**
 * The encyclopedia's shared page parts (docs/encyclopedia.md "Visual design"):
 * tiles, recipe rows, vendor cards, chips and the status badge, drawn at build
 * time for the item pages (tools/catalog/build.mjs) and every encyclopedia
 * page (tools/encyclopedia/build.mjs). Styles: public/encyclopedia/items/catalog.css
 * (".ency-*"), colours only from the site's tokens.
 */
import { sharpScale, srcsetAttrs } from '../page-art/index.mjs';

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** esc, keeping the original's own bold and italic (`<b>`, `<i>` in GSJS step and tooltip text: review 10). */
export const escInline = (s) => esc(s).replace(/&lt;(\/?)(b|i)&gt;/g, '<$1$2>');
export const fmt = (n) => Number(n).toLocaleString('en-US');
export const andList = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);
export const orList = (parts) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} or ${parts.at(-1)}`);
export const article = (name) => (/^[aeiou]/i.test(name) ? 'an' : 'a');

/**
 * PURE (review B5): a GSJS verb tooltip with its game-time values filled in where the page knows them
 * (`$itemclass`: the thing's name; values in `vars`, e.g. { energy_cost: 3 }), and every sentence that
 * still holds one left out, so a page never prints "Costs … energy". '' when nothing is left.
 */
export function fillTooltip(tooltip, { name = '', vars = {} } = {}) {
  let t = String(tooltip || '');
  if (name) t = t.replace(/\bto \$itemclass\b/g, `to the ${name}`).replace(/\$itemclass\b/g, name);
  t = t.replace(/\$([a-z_]+)/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
  return t.split(/(?<=[.!?])\s+/).filter((part) => !/\$[a-z_]/.test(part)).join(' ').trim();
}

/** One row of a Verbs list: the verb's name, and its tooltip when there is one (already filled: fillTooltip). */
export const verbRow = (name, tooltip) => `          <div><dt>${esc(name)}</dt>${tooltip ? `<dd>${escInline(tooltip)}</dd>` : ''}</div>`;

/**
 * PURE: what a food item's eat verbs said in the original (items/include/food.js food_eat_tooltip):
 * "Eating gives N energy", and with the Appreciation of Food Variety card the iMG bonus, a quarter of
 * N (eat_img, a new day) or half (eat_bonus_img, a new month). null for other verbs or no energy.
 */
export function foodEatTooltip(verbId, energy) {
  if (!(energy > 0)) return null;
  const bonus = { eat: 0, eat_img: Math.round(0.25 * energy), eat_bonus_img: Math.round(0.5 * energy) }[verbId];
  if (bonus == null) return null;
  return `Eating gives ${fmt(energy)} energy${bonus ? ` and ${fmt(bonus)} iMG` : ''}`;
}

/** Every status an entry can carry, with the badge's words (ours). */
export const STATUS = {
  source: { label: 'In the remake', inRemake: true },
  rebuilt: { label: 'Rebuilt', inRemake: true },
  reimagined: { label: 'Reimagined', inRemake: true },
  // #912: made for Groddle, never in Tiny Speck's game (tools/encyclopedia/new-items.mjs).
  new_remake: { label: 'New in the remake', inRemake: true },
  solo: { label: 'Adapted for solo', inRemake: true },
  partial: { label: 'Partly in', inRemake: true },
  multiplayer: { label: 'In multiplayer', inRemake: true },
  missing: { label: 'Not yet', inRemake: false },
  lost: { label: 'Lost', inRemake: false },
  unbuilt_original: { label: 'Never finished', inRemake: false },
  // Quests (unshipped-quests.mjs) and items (tools/catalog/why-not.mjs): live once and retired by Tiny Speck,
  // or only ever for their staff; an item Tiny Speck's staff handed out themselves is a staff gift.
  retired_original: { label: 'Retired', inRemake: false },
  staff_only: { label: 'Staff only', inRemake: false },
  staff_gift: { label: 'Staff gift', inRemake: false },
  // Music and sounds (tools/encyclopedia/sounds.mjs): what the remake plays for a sound of the original.
  snd_original: { label: 'Original', inRemake: true },
  snd_standin: { label: 'Stand-in', inRemake: true },
  snd_synth: { label: 'Synth stand-in', inRemake: true },
  snd_silent: { label: 'Silent', inRemake: true },
  snd_missing: { label: 'Missing', inRemake: false },
};
export const statusLabel = (s) => STATUS[s]?.label || s;
export const inRemake = (s) => Boolean(STATUS[s]?.inRemake);
/**
 * A comma or full stop that is read but not seen (".ency-sep" in catalog.css):
 * where the page shows two lines as separate boxes ("Beelzebooze" over
 * "involves it"), copied text, Reader mode and screen readers would join them
 * ("Beelzeboozeinvolves it", ticket 65). It goes at the end of the first line's
 * own span, with a real space after that span, so Chrome copies
 * "Beelzebooze,\ninvolves it" and Firefox and Reader mode "Beelzebooze, involves it".
 */
export const sep = (mark = ',') => `<span class="ency-sep">${mark}</span>`;
/** A chip's label ends in its last <span>: the comma goes inside it (a flex item of its own would add a gap). */
const sepChip = (html) => html.replace(/<\/span>(<\/(?:a|span)>)$/, `${sep()}</span>$1`);

/**
 * #379: an entry page's own search box, beside its kicker. A plain form to the encyclopedia's home,
 * whose search already reads ?q= (public/encyclopedia/encyclopedia.js), so it works without script.
 * `home` is the path from the page to the encyclopedia (an entry page: '../../').
 */
export const entrySearch = (home) => `<form class="ency-jump" action="${esc(home)}" method="get" role="search">
        <label class="history-search ency-jump-box"><span class="visually-hidden">Search the encyclopedia</span><input type="search" name="q" placeholder="Search the encyclopedia" autocomplete="off" spellcheck="false" enterkeyhint="search" /></label>
      </form>`;

/**
 * How big the stylesheets draw a picture of each class (items/catalog.css, sections.css), as a
 * scale of its 1x file, so its width and height say the size it really is on the page:
 *  - .ency-ic (tiles) is `width: auto` under a max box: its own size, never more than the box;
 *  - .ency-chip-ic, .ency-card-ic, .ency-vendor-ic fill a fixed box (object-fit: contain);
 *  - anything else (the heroes) takes the size given here: up to three times its 1x file (twice
 *    with no @3x), and never more than its sharpest file covers at two device px per css px
 *    (tools/page-art/index.mjs sharpScale), so a picture with only a 1x file is drawn at its size.
 */
export const NATURAL_CLASSES = ['ency-ic'];
export const BOXED_CLASSES = ['ency-chip-ic', 'ency-card-ic', 'ency-vendor-ic'];
export function drawnScale(pic, cls, size) {
  const box = size / Math.max(pic.w, pic.h);
  const first = String(cls).split(/\s+/)[0];
  if (NATURAL_CLASSES.includes(first)) return Math.min(1, box);
  if (BOXED_CLASSES.includes(first)) return box;
  // An SVG is vector: sharp at any size, so only the box and the 2x cap hold it (#1174, the skill art).
  return Math.min(pic.hi ? 3 : 2, box, isVector(pic) ? Infinity : sharpScale(pic));
}

/** An SVG picture (the Imagination card art): no srcset, sharp at any size. */
export const isVector = (pic) => /\.svg$/i.test(String(pic?.src || ''));

/**
 * A cropped picture's square (#1174): `pic.crop` { x, y, s } is the square of the picture, in its
 * own px, that is shown; .ency-crop (catalog.css) frames it and these custom properties place the
 * whole picture inside, as fractions of the square. The site's player pages crop the skill art the
 * same way (.profile-skill-art).
 */
export function cropVars(pic) {
  const { x, y, s } = pic.crop;
  const f = (n) => String(Math.round(n * 1e4) / 1e4);
  return `--crop-x:${f(x / s)};--crop-y:${f(y / s)};--crop-w:${f(pic.w / s)}`;
}

export const badge = (s) => `<span class="pill st-${esc(s)}">${esc(statusLabel(s))}</span>`;

/** The site-root path of an entry key: item:<id> or <section>:<id>. */
export function pathOf(key) {
  const [section, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  return section === 'item' ? `encyclopedia/items/${id}/` : `encyclopedia/${section}/${id}/`;
}

/**
 * Parts bound to a page: `p` is the path from the page to the site root,
 * `info(key)` names any key that has a page ({ name, icon, status } or null),
 * and `nameOf(key)` names one that has none (a blank stub left out,
 * data.mjs isBlankStub), so its tile is its name in plain text.
 */
export function makeParts(p, info, nameOf = () => null) {
  const href = (key) => `${p}${pathOf(key)}`;
  /**
   * A picture drawn at the size the stylesheet gives its class (drawnScale), its width and height
   * the size it is drawn at, with every file it has in a width-described srcset (tools/page-art).
   */
  const img = (pic, cls = 'ency-ic', size = 48, alt = '') => {
    if (!pic) return `<span class="${cls} cat-ph" aria-hidden="true"></span>`;
    if (pic.crop) {
      // The crop's square, sized as a picture that size would be; the whole picture inside it, placed by cropVars.
      const sq = { src: pic.src, w: pic.crop.s, h: pic.crop.s };
      const side = Math.max(1, Math.round(pic.crop.s * drawnScale(sq, cls, size)));
      const k = side / pic.crop.s;
      // A boxed class (a chip, a home card) keeps the box its stylesheet gives it, phone sizes included.
      const width = BOXED_CLASSES.includes(String(cls).split(/\s+/)[0]) ? '' : `width:${side}px;`;
      // A named crop's custom properties are in the stylesheet (.ency-crop-<name>), so a boxed picture needs no inline style.
      const style = `${width}${pic.crop.name ? '' : cropVars(pic)}`;
      return `<span class="${cls} ency-crop${pic.crop.name ? ` ency-crop-${pic.crop.name}` : ''}"${style ? ` style="${style}"` : ''}><img src="${p}${esc(pic.src)}" alt="${esc(alt)}" width="${Math.round(pic.w * k)}" height="${Math.round(pic.h * k)}" loading="lazy" decoding="async" /></span>`;
    }
    const scale = drawnScale(pic, cls, size);
    // Rounded, but never up past what its sharpest file covers.
    const most = Math.floor(pic.w * Math.max(scale, sharpScale(pic)) + 1e-6);
    const w = Math.max(1, Math.min(Math.round(pic.w * scale), most));
    const h = Math.max(1, Math.round(pic.h * (w < Math.round(pic.w * scale) ? w / pic.w : scale)));
    return `<img class="${cls}" src="${p}${esc(pic.src)}"${srcsetAttrs(pic, w, p, esc)} alt="${esc(alt)}" width="${w}" height="${h}" loading="lazy" decoding="async" />`;
  };
  /**
   * A small picture card for one thing. opts: sub (a short line), n (a count), anchor (#id), title,
   * pic and size (another picture than the entry's icon, drawn up to size px), cls (a class on the card).
   */
  const tile = (key, opts = {}) => {
    const it = info(key);
    const name = opts.name || it?.name || nameOf(key) || key.slice(key.indexOf(':') + 1);
    const n = opts.n && Number(opts.n) !== 1 ? `<span class="ency-n">×${esc(fmt(opts.n))}</span>` : '';
    const sub = opts.sub ? ` <span class="ency-tile-sub">${opts.sub}</span>` : '';
    const body = `<span class="ency-tile-pic">${img(opts.pic || it?.icon, 'ency-ic', opts.size || 48)}${n}</span> <span class="ency-tile-name">${esc(name)}${sub ? sep() : ''}</span>${sub}`;
    const st = `${it?.status && !inRemake(it.status) ? ' ency-tile-out' : ''}${opts.cls ? ` ${opts.cls}` : ''}`;
    return it
      ? `<li><a class="ency-tile${st}" href="${href(key)}${opts.anchor ? `#${esc(opts.anchor)}` : ''}">${body}</a></li>`
      : `<li><span class="ency-tile ency-tile-plain">${body}</span></li>`;
  };
  const tiles = (list, cls = '') => (list.length ? `<ul class="ency-tiles${cls ? ` ${cls}` : ''}">${list.join('')}</ul>` : '');
  /** A chip: label with an optional picture and link. */
  const chip = (label, { pic = null, link = null, cls = '' } = {}) => {
    const inner = `${pic ? img(pic, 'ency-chip-ic', 20) : ''}<span>${label}</span>`;
    return link ? `<a class="ency-chip${cls ? ` ${cls}` : ''}" href="${link}">${inner}</a>` : `<span class="ency-chip${cls ? ` ${cls}` : ''}">${inner}</span>`;
  };
  /** A row of chips, read as a list: "75 iMG, 10 favor with Pot, Recipe: Tasty Pasta". */
  const chipRow = (list) => list.map((c, i) => (i < list.length - 1 ? sepChip(c) : c)).join(' ');
  const chips = (list, cls = '') => (list.length ? `<p class="ency-chips${cls ? ` ${cls}` : ''}">${chipRow(list)}</p>` : '');
  /** A skill as a chip, linking its page when it has one. */
  const skillChip = (id) => {
    const s = info(`skills:${id}`);
    return s ? chip(`needs ${esc(s.name)}`, { pic: s.icon, link: href(`skills:${id}`) }) : chip(`needs ${esc(nameOf(`skills:${id}`) || id)}`);
  };
  /**
   * An achievement a recipe asks for, worded as the Make window words it ("You need to get the
   * Super Saucier achievement.", js/making.js craftBlockedLine; inc_making.js 1715), linking its
   * page. Report #338: Wavy Gravy's Super Saucier gate was on no item page.
   */
  const achievementChip = (id) => {
    const a = info(`achievements:${id}`);
    const name = a?.name || nameOf(`achievements:${id}`) || String(id).replace(/_/g, ' ');
    return chip(`needs the ${esc(name)} achievement`, { pic: a?.icon, link: a ? href(`achievements:${id}`) : null });
  };
  /**
   * A recipe as ingredients, an arrow and the result, with the tool, skill and achievement as chips.
   * opts.skills: every skill it needs (else the recipe's own skill, when it has a page);
   * opts.chips: more chips after them (the item pages' energy and time).
   */
  const recipeRow = (r, { id = '', note = '', skills = null, chips: more = [] } = {}) => {
    const ins = (r.inputs || []).map((i) => tile(`item:${i.classTsid}`, { n: i.qty }));
    const outs = (r.outputs || []).map((o) => tile(`item:${o.classTsid}`, { n: o.qty }));
    const extras = [];
    if (r.tool) extras.push(chip(`with ${article(info(`item:${r.tool}`)?.name || r.tool)} ${esc(info(`item:${r.tool}`)?.name || r.tool)}`, { pic: info(`item:${r.tool}`)?.icon, link: info(`item:${r.tool}`) ? href(`item:${r.tool}`) : null }));
    else extras.push(chip('by hand'));
    if (skills) extras.push(...skills.map(skillChip));
    else if (r.skill && info(`skills:${r.skill}`)) extras.push(skillChip(r.skill));
    for (const a of r.achievements || []) extras.push(achievementChip(a));
    if (note) extras.push(chip(note));
    extras.push(...more);
    return `<div class="ency-recipe"${id ? ` id="${esc(id)}"` : ''}>
            ${r.name ? `<p class="ency-recipe-name">${esc(r.name)}</p>` : ''}<div class="ency-recipe-row"><ul class="ency-tiles ency-ins">${ins.join('<li class="ency-plus" aria-hidden="true">+</li>')}</ul> <span class="ency-arrow" aria-label="makes">→</span> <ul class="ency-tiles ency-outs">${outs.join('')}</ul></div>
            ${chips(extras)}
          </div>`;
  };
  /** A store card: the keeper's picture, the store's name, the price in currants and (opts.sell) what the store pays for one. */
  const currants = (n, cls = 'ency-price') => `<span class="${cls}">${img(info('item:pile_of_currants')?.icon || null, 'ency-chip-ic', 18)}<span>${esc(fmt(n))} currants</span></span>`;
  /** opts.where: where the store stands, in words beside the card (players in Global, 12-08). */
  const vendorCard = (key, { price, label, sell = 0, where = '' } = {}) => {
    const it = info(key);
    const body = `${img(it?.icon, 'ency-vendor-ic', 52)}<span class="ency-vendor-text"><span class="ency-vendor-name">${esc(label || it?.name || key)}${price ? sep() : ''}</span>${price ? ` ${currants(price)}` : ''}${sell ? `${sep()} <span class="ency-sell">sell for ${esc(fmt(sell))}</span>` : ''}</span>`;
    const after = where ? `<p class="ency-vendor-where">${where}</p>` : '';
    return it ? `<li><a class="ency-vendor" href="${href(key)}">${body}</a>${after}</li>` : `<li><span class="ency-vendor">${body}</span>${after}</li>`;
  };
  const vendors = (list) => (list.length ? `<ul class="ency-vendors">${list.join('')}</ul>` : '');
  return { href, img, tile, tiles, chip, chips, chipRow, recipeRow, skillChip, achievementChip, vendorCard, vendors, currants };
}

/**
 * Tiny Speck's text with its markup made safe: <b>/<i>, <br>, links to items
 * (<a href="event:item|x"> or <a glitch="item|x">) pointing at the item's or
 * creature's page when there is one, and <split .../> (a pause in a
 * conversation) as a new paragraph. Returns paragraphs of HTML.
 */
export function tsHtml(text, linkFor) {
  const out = [];
  let open = null;
  const re = /<(\/?)([a-z]+)([^>]*)>/gi;
  let at = 0;
  let m;
  const src = String(text ?? '').replace(/\r\n?/g, '\n');
  while ((m = re.exec(src))) {
    out.push(esc(src.slice(at, m.index)));
    at = re.lastIndex;
    const [, close, tagRaw, attrs] = m;
    const tag = tagRaw.toLowerCase();
    if (tag === 'i' || tag === 'b') out.push(`<${close}${tag === 'i' ? 'em' : 'strong'}>`);
    else if (tag === 'br') out.push('\n');
    else if (tag === 'split') out.push('\n\n');
    else if (tag === 'a' && !close) {
      const id = /(?:event:|glitch=")item\|([a-z0-9_]+)/.exec(attrs)?.[1];
      const link = id ? linkFor(id) : null;
      if (link) { out.push(`<a href="${link}">`); open = 'a'; } else open = 'skip';
    } else if (tag === 'a' && close) {
      if (open === 'a') out.push('</a>');
      open = null;
      // Tiny Speck's peat text runs a link into the next word ("Shovel</a>or", items/peat_1.js:608).
      if (/^[a-z]/i.test(src.slice(at))) out.push(' ');
    }
  }
  out.push(esc(src.slice(at)));
  return out.join('').trim().split(/\n{2,}/).map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/\n/g, '<br />'));
}

export const plainText = (text) => String(text ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

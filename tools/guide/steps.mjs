/** Playing a demo in the real game (record.mjs). The ones named "in the page" are evaluated there and stand alone. */

/** The demo's address: a quiet, fresh practice copy (js/practice-mode.js ?guide=1). */
export function demoSrc(demo, base) {
  const url = new URL(`play/?guide=1${demo.phone ? '&phone=1' : ''}${demo.online ? '&pretend=1' : ''}${demo.q ? `&${demo.q}` : ''}`, base);
  if (demo.storage) url.searchParams.set('guideseed', JSON.stringify(demo.storage));
  return url.href;
}

/** In the page: the game is on and its loading screen gone. */
export function gameReady() {
  return Boolean(document.querySelector('#game-root canvas') && document.getElementById('overlay')?.classList.contains('hidden') && !document.body.classList.contains('is-booting'));
}

/** In the page: is this step done? */
export function stepDone(done) {
  const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && Number(getComputedStyle(el).opacity) > 0.05;
  const any = (sel) => [...document.querySelectorAll(sel)].some(shown);
  if (done.see) return any(done.see);
  if (done.gone) return !any(done.gone);
  if (done.text) return [...document.querySelectorAll(done.text[0])].some((el) => shown(el) && new RegExp(done.text[1], 'i').test(el.value || el.textContent));
  if (done.canvas) return new RegExp(done.canvas[1]).test(document.querySelector('#game-root canvas')?.dataset[done.canvas[0]] || '');
  return false;
}

/** In the page: what a demo does before its first step (clicks, keys and waits). */
export async function runSetup(actions) {
  const NAMED = { esc: 'Escape', enter: 'Enter', tab: 'Tab', space: ' ', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const find = (sel) => [...document.querySelectorAll(sel)].find((el) => el.getClientRects().length > 0) || null;
  for (const a of actions) {
    if (a.wait) { await wait(a.wait); continue; }
    if (a.click) {
      for (let i = 0; i < 40 && !find(a.click); i += 1) await wait(100);
      const el = find(a.click);
      if (el) {
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) el.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, isPrimary: true, view: window }));
        el.click();
      }
    } else if (a.key) {
      const parts = a.key.split('+');
      const k = NAMED[parts.at(-1).toLowerCase()] || parts.at(-1);
      const code = /^[a-z]$/i.test(k) ? `Key${k.toUpperCase()}` : /^\d$/.test(k) ? `Digit${k}` : k === ' ' ? 'Space' : k === ',' ? 'Comma' : k;
      const init = { key: k, code, bubbles: true, cancelable: true, shiftKey: parts.includes('Shift'), ctrlKey: parts.includes('Ctrl'), altKey: parts.includes('Alt') };
      const at = document.activeElement || document.body;
      at.dispatchEvent(new KeyboardEvent('keydown', init));
      at.dispatchEvent(new KeyboardEvent('keyup', init));
    }
    await wait(250);
  }
}

/** One of a step's actions, by real mouse and keys. */
export async function act(page, a, point) {
  const size = page.viewportSize();
  const spot = async (at) => {
    if (Array.isArray(at)) return { x: (at[0] / 100) * size.width, y: (at[1] / 100) * size.height };
    // A list that redraws takes the element away between two looks: look again.
    for (let i = 0; i < 12; i += 1) {
      const el = page.locator(at).locator('visible=true').first();
      await el.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
      const b = await el.boundingBox({ timeout: 2000 }).catch(() => null);
      if (b) return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      await page.waitForTimeout(200);
    }
    throw new Error(`nothing to press at ${at}`);
  };
  if (a.wait) return page.waitForTimeout(a.wait);
  if (a.key) return page.keyboard.press(a.key.replace(/^Ctrl\+/, 'Control+'));
  if (a.type) return page.keyboard.type(a.type, { delay: 30 });
  if (a.hold) { await page.keyboard.down(a.hold); await page.waitForTimeout(a.ms || 600); return page.keyboard.up(a.hold); }
  if (a.hover) { const p = await spot(a.hover); return page.mouse.move(p.x, p.y); }
  if (a.drag) {
    const [from, to] = [await spot(a.drag[0]), await spot(a.drag[1])];
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
    await page.mouse.move(to.x, to.y, { steps: 6 }); return page.mouse.up();
  }
  const p = await spot(a.click || a.at || point);
  return page.mouse.click(p.x, p.y);
}

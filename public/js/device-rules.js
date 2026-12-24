/**
 * DEVICE RULES (root R59 and R60; Austin 2026-12-24): the one place that says what a phone, a tablet and a
 * computer each get. The phone gate names the device before anything loads (play/index.html,
 * window.GRODDLE_DEVICE), and memory, sharpness and touch features read it here.
 *
 * What the gate calls each one, and so what it gets:
 * - an iPhone, an Android phone, any touch screen under 500 px on its short side: a phone;
 * - an iPad (it says Macintosh, with touch) and an Android tablet: a tablet, with a keyboard, a trackpad or a
 *   mouse too (its memory is the same); the on-screen controls go away while a keyboard walks
 *   (js/touch-controls.js createTabletControls);
 * - a Windows or ChromeOS laptop with a touch screen, a Surface: a computer, like any other.
 *
 * TABLETS KEEP A PHONE'S MEMORY (Austin 2026-12-24): iOS ends a tab that takes too much, on an iPad as on an
 * iPhone, and the game reloads by itself. Drawn as a computer, a 1080x810 iPad held up to 599 MB of
 * textures; with a phone's rules about 200. Every tablet gets the same, an iPad Pro too: Safari does not
 * tell a page how much memory there is. TABLET_RENDER_RESOLUTION is the one number to raise if a real iPad
 * copes with more. A tablet still has the computer's screen, never a phone's layout or camera.
 *
 * The Settings choices win over `lite` (js/lite-memory.js), and Lite graphics Off also lifts a tablet's
 * resolution (js/render-density.js resolutionCap).
 */

/** A phone draws 1 backing px per view px (why: js/render-density.js). */
export const PHONE_RENDER_RESOLUTION = 1;
/** Every tablet's, until a real iPad shows it can take more. */
export const TABLET_RENDER_RESOLUTION = 1;
/** 3840 backing pixels across: 4K at the 960px view, plenty for any laptop. */
export const MAX_RENDER_RESOLUTION = 4;

/**
 * - resolution: the top render resolution.
 * - lite: Lite graphics on Auto (sheets on their first draw, the street left behind let go, no played music
 *   tracks kept, a still picture for your Glitch in the windows).
 * - warmMaps: the Map fetches the World view's charts and cards ahead (G663: 1.5 MB a chart).
 * - remoteIdles: how many other looks stand about with idle animations (js/remote-idles.js).
 * - guardUploads: a picture the graphics memory had no room for is sent again (js/textures.js).
 */
export const DEVICE_RULES = Object.freeze({
  phone: Object.freeze({ kind: 'phone', resolution: PHONE_RENDER_RESOLUTION, lite: true, warmMaps: false, remoteIdles: 1, guardUploads: true }),
  tablet: Object.freeze({ kind: 'tablet', resolution: TABLET_RENDER_RESOLUTION, lite: true, warmMaps: false, remoteIdles: 1, guardUploads: true }),
  computer: Object.freeze({ kind: 'computer', resolution: MAX_RENDER_RESOLUTION, lite: false, warmMaps: true, remoteIdles: 3, guardUploads: false }),
});

/** PURE: the rules for a device the gate named; a computer's for anything else. */
export function rulesFor(device) {
  return device === 'phone' || device === 'tablet' ? DEVICE_RULES[device] : DEVICE_RULES.computer;
}

/** The rules for this window's device. */
export function deviceRules(win = globalThis) {
  return rulesFor(win?.GRODDLE_DEVICE);
}

/** 'phone', 'tablet' or 'computer'. */
export function deviceKind(win = globalThis) {
  return deviceRules(win).kind;
}

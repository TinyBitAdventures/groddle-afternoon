/**
 * #1020 (v0.94.0): an ordinary player's home-street house showed an empty plaque by its door.
 * Austin 2026-12-05: "Staff houses only": a player's house has no plaque at all (as Glitch: the home-street
 * chassis houses had none); an administrator's keeps the one that says Staff (tests/staff-plaque.test.js).
 * Failed on main 233abe6ff46: every chassis house got homePlaque with staff null and nothing else on it.
 * Run: node --test tests/r1020-home-plaque-staff-only.test.js
 */
import assert from 'node:assert/strict';
import { it } from 'node:test';
const { Display, fakePixi } = await import('./fake-scene.js');
const { HOUSE_STYLE_IDS } = await import('../public/js/home-house.js?v=236e0f1e');
const { houseContainer } = await import('../public/js/features/homes-feature.js?v=84013459');

class FakeSource { emit() {} resize() { return true; } update() {} on() {} once() {} off() {} }
class FakeTexture { constructor(o = {}) { this.source = o.source || new FakeSource(); } }
class FakeSprite extends Display { constructor(t) { super(); this.texture = t; this.visible = true; } }
class FakeText extends Display { constructor(o = {}) { super(); this.text = o.text; this.style = o.style; this.anchor = { set() {} }; this.width = String(o.text || '').length * 6; } }
const PIXI = new Proxy({ ImageSource: FakeSource, Texture: FakeTexture, Sprite: FakeSprite, Text: FakeText, Rectangle: class {} }, { get: (t, k) => (k in t ? t[k] : fakePixi[k]) });

globalThis.PIXI = PIXI;
it('a player\'s home-street house has no plaque by its door; a staff house keeps its Staff plaque', () => {
  for (const id of HOUSE_STYLE_IDS) {
    for (const facingRight of [false, true]) {
      const box = houseContainer(PIXI, { chassis: id, config: {}, facingRight });
      // (The fake scene answers any unknown property with a function, so the drawn children are what count.)
      assert.equal(box.children.some((c) => c.homePlaque === true), false, `${id}: a plaque is drawn by a player's door`);
      const staff = houseContainer(PIXI, { chassis: id, config: {}, facingRight }, { staff: true });
      assert.equal(staff.children.filter((c) => c.homePlaque === true).length, 1, `${id}: the staff house's plaque`);
    }
  }
});

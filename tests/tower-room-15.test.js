/**
 * Room 15 of Jethimadh Tower Base at its real size (I826): its art measured from players' pictures
 * (js/tower-room-15-art.js), its leaps walked with the game's own stepper (js/avatar-step.js).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOM_15, ROOM_15_TSID, towerRoomByTsid } from '../public/js/tower-rooms.js?v=e636bd28';
import { ROOM_15_ART } from '../public/js/tower-room-15-art.js?v=f0e847e8';
import { towerRoomsFeature } from '../public/js/features/tower-rooms-feature.js?v=24d8b3ac';
import { imaginationFeature } from '../public/js/features/imagination-feature.js?v=3ea0ebd7';
import { assertStreetGeometry, barriersScreen, ladderTopDeck, platformsScreen, wallsScreen } from '../public/js/street-model.js?v=baab7932';
import { JUMP_SPEED, NORMAL_BUFF, TERMINAL_VY, avatarGround, jumpApex, stepAvatar, steerBody } from '../public/js/avatar-step.js?v=d8fed002';
import { doorAt, insideBottomRect } from '../public/js/doors.js?v=c68aff30';
import { inTowerSpot, towerSpotsFor } from '../public/js/home-tower.js?v=fef4b497';

const root = join(import.meta.dirname, '..');
const street = JSON.parse(readFileSync(join(root, `public/assets/streets/${ROOM_15_TSID}.json`), 'utf8'));
const room = towerRoomByTsid(ROOM_15_TSID);
const { l, t } = street.bounds;
const W = street.bounds.r - l;
const H = street.bounds.b - t;
const lines = platformsScreen(street);
const walls = barriersScreen(street);
const door = street.doors[0];
const arrive = JSON.parse(readFileSync(join(root, 'public/assets/streets/GTJ10K7P3812R8F.json'), 'utf8')).doors.find((d) => d.connect.street === ROOM_15_TSID).connect.arrive;
const floorY = ROOM_15.pit - t;

/** What a player with these cards moves like in a street: the two features' physics, as the feature host multiplies them. */
function movement(cards, tsid = ROOM_15_TSID) {
  const engine = {
    mode: 'solo', streetTsid: tsid, pc: { imaginationUpgrades: cards }, setData() {}, param: () => null, inScene: () => false, transientInstance: () => false,
    query: (hook, ...a) => towerRoomsFeature[hook]?.(...a) ?? null,
  };
  const own = towerRoomsFeature.physics(engine) || {};
  const card = imaginationFeature.physics(engine);
  return { ...NORMAL_BUFF, speed: (card.speed ?? 1) * (own.speed ?? 1), jump: (card.jump ?? 1) * (own.jump ?? 1) };
}

const NEW_PLAYER = movement([]);

function step(body, dir, buff, dt = 1) {
  steerBody(body, dir, buff, dt);
  return stepAvatar(body, { dt, buff, platforms: lines, barriers: walls, worldW: W, worldH: H, ground: (x, y, vy) => avatarGround(lines, x, y, vy, { street, fallback: H }) });
}

/** Run from (x, y), jump at takeOff, hold the key: where the feet come down. */
function leap(from, takeOff, dir, buff = NEW_PLAYER, dt = 1) {
  const body = { x: from[0], y: from[1], vx: 0, vy: 0, onGround: true };
  let jumped = false;
  for (let i = 0; i < 600; i += 1) {
    if (!jumped && body.onGround && (body.x - takeOff) * dir >= 0) {
      body.vy = JUMP_SPEED * buff.jump;
      body.onGround = false;
      jumped = true;
    }
    step(body, dir, buff, dt);
    if (jumped && body.onGround) return body;
  }
  return body;
}

/** A walking line's height under x (the room's px). */
function lineAt(pts, x) {
  const i = Math.max(1, pts.findIndex(([px]) => px >= x));
  const [[x1, y1], [x2, y2]] = [pts[i - 1], pts[i]];
  return y1 + ((x - x1) / (x2 - x1)) * (y2 - y1);
}

const ledge = Object.fromEntries(Object.entries(ROOM_15_ART.walk).map(([k, p]) => [k, { left: p[0][0], right: p.at(-1)[0], yAt: (x) => lineAt(p, x) }]));
const LEAPS = [
  ['deck', 'b1', 1], ['b1', 'b2', 1], ['b2', 'panels', 1],
  ['panels', 'b2', -1], ['b2', 'b1', -1], ['b1', 'deck', -1],
];

/** The take-off spots, every 4 px back from a ledge's end, that land on the next ledge; the longest run of them in px. */
function window(from, to, dir, buff, dt) {
  const a = ledge[from];
  const b = ledge[to];
  const end = dir > 0 ? a.right : a.left;
  const start = dir > 0 ? a.left + 4 : a.right - 4;
  let best = 0;
  let run = 0;
  for (let back = 0; back < a.right - a.left - 40; back += 4) {
    const land = leap([start, a.yAt(start)], end - dir * back, dir, buff, dt);
    const ok = land.onGround && land.y < floorY - 100 && land.x >= b.left - 16 && land.x <= Math.max(b.right, to === 'panels' ? ledge.slab.right : 0) + 16;
    run = ok ? run + 4 : 0;
    best = Math.max(best, run);
  }
  return best;
}

describe('Room 15: a new player gets from the way in to the way out', () => {
  it('moves everybody as Glitch did in it: the 142 px jump and the 335 px/s run, there and nowhere else', () => {
    assert.equal(NEW_PLAYER.jump, 1);
    assert.equal(Math.round(NEW_PLAYER.speed * 264), 335);
    assert.equal(Math.round(jumpApex(NEW_PLAYER.jump)), 142);
    assert.equal(movement(['jump_1', 'jump_2']).jump, 1);
    const corridor = movement([], 'GTJ10K7P3812R8F');
    assert.ok(corridor.jump < 1);
    assert.equal(corridor.speed, 1);
  });

  it('starts on the deck, and every leap has room for a late or an early jump, both ways, at 60 and at 120 fps', () => {
    assert.ok(Math.abs(ledge.deck.yAt(arrive.x) - arrive.y) <= 1);
    assert.deepEqual([arrive.x + l, arrive.y + t], [-790, -423]);
    for (const [from, to, dir] of LEAPS) {
      for (const dt of [1, 0.5]) {
        const px = window(from, to, dir, NEW_PLAYER, dt);
        assert.ok(px >= 72, `${from} to ${to}: ${px} px of take-off`);
      }
    }
  });

  it('can still be crossed at the everyday run', () => {
    for (const [from, to, dir] of LEAPS) assert.ok(window(from, to, dir, { ...NEW_PLAYER, speed: 1 }, 1) >= 30, `${from} to ${to}`);
  });

  it('runs all the way: deck, bridge, bridge, panels, the key, the door', () => {
    const body = { x: arrive.x, y: arrive.y, vx: 0, vy: 0, onGround: true };
    const key = street.boxes.find((b) => b.key);
    let gotKey = false;
    let frames = 0;
    const jumpAt = [ledge.deck.right - 40, ledge.b1.right - 40, ledge.b2.right - 40];
    while (body.x < door.x && frames < 1200) {
      if (body.onGround && jumpAt.length && body.x >= jumpAt[0]) {
        jumpAt.shift();
        body.vy = JUMP_SPEED * NEW_PLAYER.jump;
        body.onGround = false;
      }
      step(body, 1, NEW_PLAYER);
      gotKey ||= insideBottomRect(key, body.x, body.y);
      frames += 1;
    }
    assert.ok(body.y < floorY - 100, 'never fell');
    assert.ok(gotKey, 'walked onto the key');
    assert.equal(doorAt(street.doors, body.x, body.y)?.id, 'door_r15_wayout');
    assert.ok(frames < 600, `${frames} frames`);
  });
});

describe('Room 15: a fall never traps', () => {
  it('every place you can fall lands on the floor in the dark, and the vine on the left wall climbs back to the deck', () => {
    const vine = room.ladders[0];
    const vineX = vine.x - l;
    for (let x = 24; x <= W - 24; x += 20) {
      const body = { x, y: floorY - 60, vx: 0, vy: 0, onGround: false };
      for (let i = 0; i < 400 && !(body.onGround && Math.abs(body.x - vineX) < 10); i += 1) step(body, Math.sign(vineX - body.x), NEW_PLAYER);
      for (let i = 0; i < 400 && Math.abs(body.x - vineX) >= 10; i += 1) step(body, Math.sign(vineX - body.x), NEW_PLAYER);
      assert.ok(Math.abs(body.y - floorY) < 1 && Math.abs(body.x - vineX) < 14, `from ${x}: ${body.x},${body.y}`);
    }
    const climb = wallsScreen({ ...street, ladders: room.ladders }).find((w) => w.id === 'ladder_r15_vine');
    assert.ok(climb && Math.abs(Math.max(climb.yBot, climb.yTop) - floorY) < 1, 'a ladder from the floor');
    assert.equal(vine.y - t, floorY);
    const top = vine.y - vine.h - t;
    assert.ok(Math.abs(ledge.deck.yAt(vineX) - top) <= 1, 'it tops out on the deck');
    assert.equal(Math.round(ladderTopDeck(lines, vineX, top, floorY)), Math.round(ledge.deck.yAt(vineX)));
    // Nothing solid from below hangs over the floor: a jump down there meets no ceiling.
    assert.ok(room.platforms.every((p) => p.pc_perm === -1));
  });

  it('the floor is under the picture, with world under it for the camera, and the vine is drawn all the way', () => {
    assert.ok(street.bounds.b - ROOM_15.pit >= 300);
    const mg = street.layers.find((x) => x.id === 'middleground').decos;
    const shade = Math.max(...mg.filter((d) => d.sprite === 'firebog_linear_gradient_shadow').map((d) => d.z));
    const vine = mg.filter((d) => /_vine$/.test(d.sprite) && d.x === ROOM_15.vineX).sort((a, b) => b.y - a.y);
    assert.ok(vine.every((d) => d.z > shade), 'in front of the dark');
    assert.equal(vine[0].y, ROOM_15.pit);
    vine.slice(1).forEach((d, i) => assert.ok(vine[i].y - vine[i].h <= d.y + 0.5, 'no bare stretch'));
    assert.ok(vine.at(-1).y - vine.at(-1).h <= room.ladders[0].y - room.ladders[0].h + 60, 'up to the deck');
  });
});

describe('Room 15: the room of the pictures', () => {
  it('is 2000 x 1000 with the archived arrival on its deck, and draws only released pieces, each where it was measured', () => {
    assert.doesNotThrow(() => assertStreetGeometry(street));
    assert.deepEqual([W, l, t], [2000, -1000, -1000]);
    assert.deepEqual(ROOM_15_ART.size, [2000, 1000]);
    const manifest = new Set(JSON.parse(readFileSync(join(root, 'public/assets/decos/manifest.json'), 'utf8')));
    const drawn = street.layers.flatMap((x) => x.decos);
    for (const d of [...drawn, door]) assert.ok(manifest.has(d.sprite), d.sprite);
    const mg = street.layers.find((x) => x.id === 'middleground');
    ROOM_15_ART.room.decos.forEach(([sprite, x, y, w, h, r = 0, flip], i) => {
      const d = mg.decos[i];
      assert.deepEqual([d.sprite, d.w, d.h, d.r, Boolean(d.flip)], [sprite, w, h, r, Boolean(flip)]);
      assert.ok(Math.abs(d.x - l - x) < 0.06 && Math.abs(d.y - t - y) < 0.06, sprite);
    });
    assert.deepEqual(mg.filters, ROOM_15_ART.room.filters);
    assert.deepEqual(street.layers.find((x) => x.name === 'BG').filters, ROOM_15_ART.back.filters);
    // The pods are the bean plant's pieces, hung upside down, four bunches of them.
    const pods = mg.decos.filter((d) => /^firebean_/.test(d.sprite));
    assert.equal(pods.length, 4);
    assert.ok(pods.every((d) => Math.abs(d.r - 180) < 35));
  });

  it('every walking line ends inside the drawn ends of its piece', () => {
    const ends = { deck: [-82, 505.2], b1: [731, 987], b2: [1171, 1393], panels: [1536, 2000], slab: [1797, 2000] };
    for (const [k, [a, b]] of Object.entries(ends)) assert.ok(ledge[k].left >= a && ledge[k].right <= b, `${k} ${ledge[k].left}-${ledge[k].right}`);
  });

  it('secret spot 5 is the quoin at the top: spinach reaches it, no plain jump does', () => {
    const box = towerSpotsFor(street).find((b) => b.id === 'TowerSpot_05');
    const [quoin] = towerRoomsFeature.quoinSpots(street);
    assert.deepEqual([quoin.x, quoin.y, quoin.type], [1417, 175, 'favor']);
    const reaches = (buff) => [['b2', 1], ['panels', -1]].some(([k, dir]) => {
      const e = ledge[k];
      const start = dir > 0 ? e.left + 4 : e.left + 140;
      for (let back = 0; back < 130; back += 6) {
        const body = { x: start, y: e.yAt(start), vx: 0, vy: 0, onGround: true };
        const takeOff = dir > 0 ? e.right - back : e.left + back;
        let jumped = false;
        for (let i = 0; i < 500; i += 1) {
          if (!jumped && (body.x - takeOff) * dir >= 0) {
            body.vy = JUMP_SPEED * buff.jump;
            body.onGround = false;
            jumped = true;
          }
          const over = Math.abs(body.x - quoin.x) < 60 && jumped;
          step(body, over ? 0 : dir, buff);
          if (inTowerSpot(box, body.x, body.y)) return true;
          if (jumped && body.onGround) break;
        }
      }
      return false;
    });
    assert.equal(reaches(NEW_PLAYER), false, 'a plain jump');
    assert.equal(reaches({ ...NEW_PLAYER, jump: 1.05 }), false, 'High Jumper III');
    assert.equal(reaches({ ...NEW_PLAYER, jump: TERMINAL_VY / -JUMP_SPEED, gravity: 0.35 }), true, 'spinach');
  });
});

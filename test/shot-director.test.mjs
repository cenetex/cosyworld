import { expect, it } from "vitest";
import { cardCamera } from "../v2/card-game/card-camera.mjs";
import { covers, createShotDirector, findShot, HOLD, REST, SETTLE } from "../v2/card-game/shot-director.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";
import { hides } from "../v2/card-game/walk-shots.mjs";

const master = { key: "wide", wide: true, size: "s" };
const face = (id, extra = {}) => ({ key: "face:" + id, kind: "face", size: "s", frame: { subject: id }, film: () => [id], ...extra });

function onAir(steps, start = 0) {
  const director = createShotDirector(), seen = [];
  let cuts = 0;
  for (let now = start; now <= steps.at(-1)[0]; now += 20) {
    const wanted = steps.findLast(([at]) => at <= now)[1];
    const shot = director.direct(wanted, now);
    cuts += shot.cut;
    seen.push([now, shot.camera?.[0] ?? "wide"]);
  }
  return { cuts, at: now => seen.findLast(([t]) => t <= now)[1] };
}

it("holds the shot while cards are browsed and cuts once the choice settles", () => {
  const browsing = ["a", "b", "c", "d", "e", "f"].map((id, i) => [2000 + 200 * i, face(id)]);
  const { cuts, at } = onAir([[0, master], ...browsing, [5000, face("f")]]);
  expect(at(3000 + SETTLE - 40)).toBe("wide");
  expect(at(3000 + SETTLE + 20)).toBe("f");
  expect(cuts).toBe(1);
});

it("keeps every shot on for a while and rests before going wide", () => {
  const { cuts, at } = onAir([[0, master], [2000, face("a")], [2600, face("b")], [6000, master], [9000, master]]);
  const first = 2000 + SETTLE;
  expect(at(first + HOLD - 40)).toBe("a");
  expect(at(first + HOLD + 20)).toBe("b");
  expect(at(6000 + REST - 40)).toBe("b");
  expect(at(6000 + REST + 20)).toBe("wide");
  expect(cuts).toBe(3);
});

it("drops a queued shot when the player goes back", () => {
  expect(onAir([[0, master], [2000, face("a")], [2200, master], [6000, master]]).cuts).toBe(0);
});

it("stays put when the current shot already shows the choice", () => {
  const { cuts, at } = onAir([[0, master], [2000, face("a", { sees: () => true })], [6000, master]]);
  expect(cuts).toBe(0);
  expect(at(5000)).toBe("wide");
});

it("cuts at once for a committed play and never slides between shots", () => {
  const director = createShotDirector();
  director.direct(master, 0);
  expect(director.direct(face("a"), 20, true)).toMatchObject({ cut: true, camera: ["a"] });
  expect(director.direct(face("a"), 40, true)).toMatchObject({ cut: false, camera: ["a"] });
  expect(director.due).toBeNull();
});

it("holds the horizon while the tray moves, then changes it once", () => {
  const director = createShotDirector();
  expect(director.level(.7, 0, 800)).toBe(.7);
  for (let now = 100; now < 500; now += 50) expect(director.level(.7 - now / 5000, now, 800)).toBe(.7);
  expect(director.level(.6, 600, 800)).toBe(.7);
  expect(director.level(.6, 600 + SETTLE, 800)).toBe(.6);
  expect(director.level(.5, 1100, 800, { snap: true })).toBe(.5);
  expect(director.floor(800)).toBe(.5);
  expect(director.floor(400)).toBeNull();
  expect(director.level(.55, 1120, 400)).toBe(.55);
});

it("changes the horizon only on a cut once a card is chosen", () => {
  const director = createShotDirector();
  const shoot = (wanted, now) => {
    const level = director.level(wanted.tray, now, 800, { busy: !wanted.wide });
    const film = () => [level];
    return { level, ...director.direct({ ...wanted, size: level, film }, now) };
  };
  shoot({ ...master, tray: .7 }, 0);
  for (let now = 2000; now < 2000 + SETTLE; now += 20) expect(shoot({ ...face("a"), tray: .5 }, now)).toMatchObject({ level: .7, cut: false });
  expect(shoot({ ...face("a"), tray: .5 }, 2000 + SETTLE)).toMatchObject({ level: .5, cut: true, camera: [.5] });
  for (let now = 2400; now < 9000; now += 200) expect(shoot({ ...face("a"), tray: .7 }, now)).toMatchObject({ level: .5, cut: false });
  director.forget();
  director.level(.7, 9000, 800);
  expect(director.level(.7, 9000 + SETTLE, 800)).toBe(.7);
});

const views = [[390, 844], [1280, 800], [844, 390]];
const base = [0, 1.22, 8, 0, 1];

it.each(views)("finds an open close-up at %i x %i", (w, h) => {
  const floor = shoreFloor(h), a = { x: .26, y: 1.7, z: 0 }, frame = { kind: "face", subject: "elder", side: 1 };
  const plain = cardCamera(base, frame, a, null, w, h, floor);
  expect(findShot(frame, { base, a, w, h, floor })).toEqual(plain);
  for (const x of [-.3, 0, .2]) {
    const other = { x, y: 1.7, z: 1.6 };
    expect(hides(other, findShot(frame, { base, a, w, h, floor, others: [other] }), a)).toBe(false);
  }
  const wall = { blocks: ([x]) => x > a.x, tears: () => false };
  expect(findShot(frame, { base, a, w, h, floor, sight: wall })[0]).toBeLessThanOrEqual(a.x);
});

it.each(views)("knows a two-shot shows each face and a close-up does not show the other at %i x %i", (w, h) => {
  const floor = shoreFloor(h), a = { x: -.6, y: 1.75, z: 0 }, b = { x: .6, y: 1.7, z: .1 };
  const pair = findShot({ kind: "pair" }, { base, a, b, w, h, floor });
  const close = findShot({ kind: "face" }, { base, a, w, h, floor });
  const ideal = projectFoot(a, pair, w, h, floor).pixels;
  expect(covers(pair, { kind: "pair", ideal, points: [a, b] }, w, h, floor)).toBe(true);
  expect(covers(close, { kind: "pair", ideal, points: [a, b] }, w, h, floor)).toBe(false);
});

it("keeps both people in a two-shot on the same sides after a close-up", () => {
  for (const kind of ["pair", "both"]) for (const [w, h] of [[390, 844], [1280, 800]]) for (let dz = -2; dz <= 2; dz += .5) for (const dx of [-2.4, -1.2, 1.2, 2.4]) {
    const floor = shoreFloor(h), base = [0, 2.16, 4.2, 0, 1];
    const a = { x: dx / 2, y: 1.7, z: -dz / 2 }, b = { x: -dx / 2, y: 1.7, z: dz / 2 };
    const from = cardCamera(base, { kind: "face", subject: "a" }, a, null, w, h, floor);
    const camera = findShot({ kind, subject: "a", partner: "b" }, { base, a, b, w, h, floor, from });
    const at = [a, b].map(p => projectFoot(p, camera, w, h, floor));
    for (const { left, depth } of at) {
      expect(depth).toBeGreaterThan(.6);
      expect(left).toBeGreaterThan(.1 * w);
      expect(left).toBeLessThan(.9 * w);
    }
    expect(Math.sign(at[1].left - at[0].left)).toBe(-Math.sign(dx));
  }
});

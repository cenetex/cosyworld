import { expect, it } from "vitest";
import { mark, project, unprojectFloor } from "../v2/card-game/realms/pond-camera.mjs";
import { roomCamera } from "../v2/card-game/realm-routes.mjs";
import { projectFoot, shoreFloor } from "../v2/card-game/shore-route.mjs";

const pondCamera = aspect => [-0.7478, aspect < 1 ? 1.8491 : 1.3005, 10.4597, -0.012, aspect < 1 ? 0.842 : 1.23, 0.409, aspect < 1 ? 0.4247 : 0.365];

function liveCamera(aspect) {
  const h = 720, w = Math.round(h * aspect), floor = shoreFloor(h);
  const point = { x: -0.9, y: 0.65, z: 0 };
  const cam = roomCamera(point, w, h, floor);
  const foot = projectFoot(point, cam, w, h, floor);
  return [...cam, foot.projection[1], 1 - foot.projection[2], 0.5];
}

import { things } from "../v2/card-game/rules.mjs";
import { geometry } from "../v2/card-game/realms/pond-world.mjs";
import { roomsWorld } from "../v2/card-game/realms/rooms-world.mjs";
import { floorMesh, floorSupport } from "../v2/card-game/realms/stage-floor.mjs";

it("keeps authored prop marks on the ground at every stage aspect and camera yaw", () => {
  for (const aspect of [0.46, 1.52, 2.3]) {
    for (const place of ["pond", "attic", "willows-landing", "elysium-void-002"]) {
      const pond = place === "pond";
      const camera = pond ? pondCamera(aspect) : liveCamera(aspect);
      const ground = pond ? mark[1] : 0.65;
      for (const point of [
        [0.11, 0.76],
        [0.5, 0.72],
        [0.9, 0.75],
      ]) {
        const pos = unprojectFloor(point, camera, aspect, ground);
        expect(pos[1]).toBe(ground);
        const [x, y] = project(pos, camera, aspect);
        expect(x).toBeCloseTo(point[0], 8);
        expect(y).toBeCloseTo(point[1], 8);
      }
      expect(unprojectFloor([0.5, camera[5]], camera, aspect, ground)).toBeNull();
    }
  }
});

function prop(id, x, lit = false) {
  return { id, x, lit, lift: 2, span: 0.078 };
}

it("grounds each catalog solid and its strokes after rotating and tilting", () => {
  const camera = liveCamera(1.6);
  for (const id of Object.keys(things)) {
    const { vertices, strokes, contacts, centers } = floorMesh([prop(id, 0.18)], camera, 1.6, "station");
    expect(centers[0][0]).toBe(id);
    expect(vertices.length, id).toBeGreaterThan(0);
    expect(vertices.every(Number.isFinite), id).toBe(true);
    expect(strokes.length, id).toBeGreaterThan(0);
    expect(strokes.every(Number.isFinite), id).toBe(true);
    let low = Infinity;
    for (let i = 1; i < vertices.length; i += 7) low = Math.min(low, vertices[i]);
    expect(low, id).toBeCloseTo(contacts[1], 5);
    expect(contacts[3], id).toBeGreaterThan(0);
    const [x, y] = project(centers[0][1], camera, 1.6);
    expect(x).toBeCloseTo(0.18);
    expect(y).toBeCloseTo(0.745);
  }
}, 15000);

it("leaves the lamp anchored on the bank and lights only its actual wick", () => {
  const camera = pondCamera(0.46);
  const render = (lit) => floorMesh([prop("lamp", 0.92, lit)], camera, 0.46, "pond");
  const lit = render(true),
    dark = render(false);
  expect(dark.wick).toBeNull();
  expect(lit.wick[1]).toBeGreaterThan(lit.contacts[1]);
  expect(lit.contacts).toEqual(dark.contacts);
  expect(lit.strokes).toEqual(dark.strokes);
  const [x, y] = project(lit.centers[0][1], camera, 0.46);
  expect(x).toBeLessThan(0.92);
  expect(y).toBeCloseTo(0.8, 1);
});

it("finds the raised ground, keeping props clear of an obscuring wall", () => {
  const g = geometry();
  g.triangle([-3, 0.78, -1], [0, 0.78, 3], [3, 0.78, -1], "#ffaaee");
  g.triangle([-0.12, 0.65, 0.6], [0.12, 0.65, 0.6], [0, 3, 0.6], "#eeeeee");
  const support = floorSupport(g.pack().vertices, "station");
  const point = support([-0.9, 0.65, 0], liveCamera(1.6), 1.6, 0.09);
  expect(point[1]).toBeCloseTo(0.78);
  expect(Math.abs(point[0])).toBeGreaterThan(0.11);
});

it("uses a nearby clear mark when the original is hidden by a foreground figure", () => {
  const camera = liveCamera(1.6);
  const support = floorSupport(new Float32Array(), "station");
  const item = { ...prop("oil", 0.24), avoid: [0.24] };
  const { centers } = floorMesh([item], camera, 1.6, "station", support);
  const [x] = project(centers[0][1], camera, 1.6);
  expect(Math.abs(x - 0.24) * 1.6).toBeGreaterThan(0.119);
});

it("fits the six wide marks on top of the train benches during the camera move", () => {
  const g = geometry();
  roomsWorld(g, { id: "train", seed: 31, painting: "" });
  const support = floorSupport(g.pack().vertices, "train");
  const stage = liveCamera(1.72);
  const arrival = [...stage];
  arrival[2] += 1.18;
  const props = [0.06, 0.15, 0.22, 0.78, 0.86, 0.94].map((x) => prop("oil", x));
  const { centers, contacts } = floorMesh(props, stage, 1.72, "train", support);
  expect(contacts).toHaveLength(24);
  expect(new Set(centers.map(([, p]) => p.join())).size).toBe(6);
  for (const [, p] of centers) {
    expect(p[1]).toBeGreaterThan(1.27);
    for (const camera of [stage, arrival]) {
      const [x, y] = project(p, camera, 1.72);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(1);
      expect(y).toBeGreaterThan(0.48);
      expect(y).toBeLessThan(0.84);
    }
  }
});

it.each([
  [1440 / 900, [0.69, 0.2, 0.41]],
  [390 / 844, [5 / 6, 1 / 6, 0.5]],
])("finds space for the pond lamp between the wings and cloak at aspect %s", (aspect, lanes) => {
  const camera = pondCamera(aspect);
  const lamp = { ...prop("lamp", 0.22, true), lanes };
  const oil = prop("oil", 0.72);
  const support = floorSupport(new Float32Array(), "pond");
  const draw = marks => floorMesh(marks, camera, aspect, "pond", support);
  const lit = draw([oil, lamp]);
  const [x, y] = project(lit.centers[1][1], camera, aspect);
  expect(x).toBeGreaterThan(0.27);
  expect(x).toBeLessThan(0.34);
  expect(y).toBeGreaterThan(0.63);
  expect(y).toBeLessThan(0.74);
  expect(lit.centers[0]).toEqual(draw([oil]).centers[0]);
  const dark = draw([oil, { ...lamp, lit: false }]);
  expect(dark.contacts).toEqual(lit.contacts);
  expect(dark.wick).toBeNull();
});

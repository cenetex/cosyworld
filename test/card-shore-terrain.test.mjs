import { describe, expect, it } from "vitest";
import { buildTerrain, rgb } from "../v2/card-game/shore-terrain.mjs";
import { theban, effects as shoreEffects } from "../v2/card-game/shore-materials.mjs";

import {
  sceneLights,
  sceneLink,
  sceneRegistry,
  scenes,
  shorePlace,
} from "../v2/card-game/shore-scenes.mjs";
import {
  trailRoutes,
  sceneRig,
  shoreFloor,
  projectFoot,
} from "../v2/card-game/shore-route.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import cast from "../v2/card-game/shared-cast.json" with { type: "json" };
import packs from "../v2/card-game/packs.json" with { type: "json" };

const files = new Set(publicAssets.map((a) => "./" + a.file));
const coast = scenes.get("greek-harbor").region;
const forest = scenes.get("pond").region;
const known = () => false;
const harbor = "greek-harbor",
  road = "greek-road-thebes";
const world = {
  transports: { "greek-ship": { phase: "docked", dock: harbor } },
};

describe("Registered 3D places", () => {
  it("lights the mooring after dark without evicting the inland lanterns or rebuilding the coast", () => {
    const style = night => coast.describe({ id: harbor, world, night }, known);
    const day = style(false);
    const night = style(true);
    const key = JSON.stringify(night);
    const quay = coast.camera(scenes.get(harbor), 1672, 941, shoreFloor(941));
    const court = coast.camera(scenes.get("greek-courtyard"), 1672, 941, shoreFloor(941));
    const light = sceneLights(night, quay, 0);
    expect(light).toHaveLength(8);
    expect(light.at(-1).slice(0, 3)).toEqual(night.quayLamp);
    expect(sceneLights(night, quay, 0)).toEqual(light);
    expect(sceneLights(night, quay, .4).at(-1)[3]).not.toBe(light.at(-1)[3]);
    expect(sceneLights(night, court, .4)).toBe(night.lights);
    expect(sceneLights(day, quay, 0)).toEqual([]);
    const [noon, dusk, dark] = [12, 18, 20].map(hour => sceneLights(day, quay, 0, hour).reduce((sum, lamp) => sum + lamp[3], 0));
    expect(noon).toBe(0);
    expect(dusk).toBeGreaterThan(0);
    expect(dark).toBeGreaterThan(dusk);
    expect(JSON.stringify(night)).toEqual(key);
  });
  it("centers the harbor cast under one moon on a wide phone", async () => {
    const floor = shoreFloor(390);
    const camera = coast.camera(scenes.get(harbor), 844, 390, floor);
    const first = coast.mark("vale", 0, 0);
    const last = { ...first, x: first.x + 3 * 1.29, z: first.z - .16 };
    const screen = point => projectFoot(point, camera, 844, 390, floor).left;
    expect(Math.abs(screen(first) + screen(last) - 844)).toBeLessThan(10);
    const night = coast.describe({ id: harbor, world, night: true }, known);
    const batches = buildTerrain(await coast.load(), night);
    const sky = batches.find(batch => batch.material === "skyline").vertices;
    let moons = 0;
    for (let i = 3; i < sky.length; i += 6 * 9) {
      if ((sky[i] - .85) * (sky[i + 9] - .85) < 0) moons++;
    }
    expect(moons).toBe(1);
  });
  it("reserves only rigs the shared stage can draw", () => {
    for (const company of [true, false]) {
      for (const { id } of cast.avatars) expect(sceneRig(id, company)).toBe(id);
      expect(sceneRig("keeper", company)).toBe("keeper");
      expect(sceneRig("moth", company)).toBe("pip");
      expect(sceneRig("listener", company)).toBe("listener");
      expect(sceneRig("stranger", company)).toBeNull();
      expect(sceneRig("greek-ismene", company)).toBe(company ? "greek-ismene" : null);
    }
  });
  it("follows only declared edges in either direction", () => {
    for (const region of [forest, coast]) {
      for (const [i, { from, to }] of region.paths.entries()) {
        expect(sceneLink(from, to)).toEqual({ leg: i, reverse: false });
        expect(sceneLink(to, from)).toEqual({ leg: i, reverse: true });
      }
    }
    for (const target of ["behind-station", "pond", "attic", harbor])
      expect(sceneLink("pond", target)).toBeNull();
    expect(sceneLink("absent", road)).toBeNull();
  });
  it("fails closed for unfamiliar, blocked and overlaid art", () => {
    for (const [id, { art }] of scenes)
      for (const painting of art) {
        expect(shorePlace({ id, painting })).toBe(true);
        expect(shorePlace({ id, painting, blocked: true })).toBe(false);
        expect(shorePlace({ id, painting, overlay: "unregistered" })).toBe(
          false,
        );
        expect(shorePlace({ id, painting: painting + "-dream" })).toBe(false);
        expect(files.has(painting)).toBe(true);
      }
    expect(
      shorePlace({
        id: "pond",
        painting: forest.sites.pond[0],
        overlay: forest.overlays.pond[0],
      }),
    ).toBe(true);
    expect(shorePlace({ id: "attic", painting: forest.sites.pond[0] })).toBe(
      false,
    );
  });
  it("uses real pack exits, surfaces and ship state along the Theban road", async () => {
    const pack = packs.packs.find((p) => p.id === coast.pack);
    for (const [id, other] of [
      [harbor, road],
      [road, harbor],
    ]) {
      expect(pack.places[id].exits).toContain(other);
      expect(coast.sites[id]).toContain("./" + pack.places[id].backdrop);
    }
    for (const night of [false, true]) {
      const start = coast.describe(
        {
          id: harbor,
          painting: coast.sites[harbor][2 + Number(night)],
          world,
          night,
        },
        known,
      );
      expect(start.docked).toBe(true);
      expect(coast.describe({ id: road, world, night }, known)).toEqual(start);
      const empty = coast.describe({ id: road, world: {}, night }, known);
      expect(coast.describe({ id: road, world, night }, () => true)).toEqual(
        empty,
      );
      expect(empty.docked).toBe(false);
      for (const style of [start, empty]) {
        expect(style.materials.skyline).toBe(coast.sites[harbor][Number(night)]);
        expect(await checkBuild(coast, style)).toEqual(["", "skyline"]);
      }
      const build = await coast.load();
      const [full] = buildTerrain(build, start);
      const [vacant] = buildTerrain(build, empty);
      expect(full.vertices.length).toBeGreaterThan(vacant.vertices.length);
      const effects = new Set();
      for (let i = 8; i < full.vertices.length; i += 9) effects.add(full.vertices[i]);
      for (const material of Object.values(theban)) expect(effects.has(material.effect)).toBe(true);
    }
  });
  it("keeps the same forest mesh at each known stop and respects hidden landmarks", async () => {
    const style = forest.describe({ id: "pond" }, known);
    for (const id of Object.keys(forest.sites))
      expect(forest.describe({ id }, known)).toEqual(style);
    const hidden = forest.describe({ id: "pond" }, () => true);
    expect(forest.signal("pond", known)).toBe(true);
    expect(forest.signal("station", known)).toBe(false);
    expect(forest.signal("pond", () => true)).toBe(false);
    expect(hidden).toMatchObject({
      mirror: false,
      back: false,
      station: false,
      lights: [],
    });
    expect(await checkBuild(forest, hidden)).toEqual(["pond", "reeds", ""]);
    await checkBuild(forest, style);
    expect(
      await checkBuild(
        forest,
        forest.describe(
          { id: "pond", overlay: forest.overlays.pond[0] },
          known,
        ),
      ),
    ).toContain("ship");
  });
  it("continues the sky above each painting with a shaded horizon", async () => {
    for (const [region, id, material] of [
      [forest, "pond", "pond"],
      [coast, "greek-sanctuary", "skyline"],
    ]) {
      const style = region.describe({ id, world }, known);
      const batches = buildTerrain(await region.load(), style);
      const sky = (key) => {
        const data = batches.find((batch) => batch.material === key).vertices;
        const heights = [];
        for (let i = 8; i < data.length; i += 9)
          if (data[i] === shoreEffects.sky) heights.push(data[i - 7]);
        return heights;
      };
      const extension = sky("");
      expect(Math.min(...extension)).toBe(Math.max(...sky(material)));
      expect(Math.max(...extension)).toBeGreaterThan(40);
    }
  });
  it("rejects duplicate or disconnected places and invalid trails", () => {
    expect(() => sceneRegistry([forest, forest])).toThrow(/Duplicate/);
    expect(() =>
      sceneRegistry([
        { ...coast, sites: { ...coast.sites, invalid: ["bad"] } },
      ]),
    ).toThrow(/Missing camera/);
    expect(() =>
      sceneRegistry([
        { ...coast, paths: [...coast.paths, { from: road, to: "absent" }] },
      ]),
    ).toThrow(/Unknown terrain endpoint/);
    expect(() =>
      trailRoutes([
        {
          points: [
            [0, 0, 0],
            [0, 0, 0],
          ],
        },
      ]),
    ).toThrow(/terrain trail/);
    expect(() => trailRoutes([{ points: [[0, 0, 0]] }])).toThrow(
      /terrain trail/,
    );
  });
  it("joins the road and uphill leg without a cut or step at the junction", () => {
    const court = "greek-courtyard";
    const pack = packs.packs.find((p) => p.id === coast.pack);
    expect(pack.places[road].exits).toContain(court);
    expect(pack.places[court].exits).toContain(road);
    expect(coast.sites[court]).toContain("./" + pack.places[court].backdrop);
    expect(sceneLink(harbor, court)).toBeNull();
    const end = coast.mark("vale", 0, 1);
    const first = coast.mark("vale", 1, 0);
    for (const key of ["x", "y", "z"]) expect(first[key]).toBeCloseTo(end[key]);
    for (const [w, h] of [
      [1280, 760],
      [390, 844],
    ]) {
      const floor = shoreFloor(h);
      const last = coast.camera({ leg: 0, u: 1 }, w, h, floor);
      coast
        .camera({ leg: 1, u: 0 }, w, h, floor)
        .forEach((v, i) => expect(v).toBeCloseTo(last[i]));
      for (let i = 0; i <= 50; i++) {
        const p = coast.mark("vale", 1, i / 50);
        expect(p.y).toBeCloseTo(
          0.34 + 0.134 * Math.min(7.6, Math.max(0, -p.z - 2)),
        );
      }
    }
  });
  it("keeps the traveler on the quay and in frame across the bend", () => {
    for (const [w, h] of [
      [1280, 760],
      [390, 844],
      [844, 390],
    ]) {
      const floor = shoreFloor(h);
      for (let i = 0; i <= 48; i++) {
        const u = i / 48;
        const p = coast.mark("vale", 0, u);
        expect(p.y).toBeCloseTo(0.34);
        expect(p.z >= 4.2 || p.x <= -4.4).toBe(true);
        const view = coast.camera({ leg: 0, u }, w, h, floor);
        const hit = projectFoot(p, view, w, h, floor);
        expect(hit.left / w).toBeGreaterThan(0.15);
        expect(hit.left / w).toBeLessThan(0.85);
        expect(hit.top / h).toBeLessThan(0.8);
      }
    }
  });
});

async function checkBuild(region, style) {
  const batches = buildTerrain(await region.load(), style);
  expect(batches.length).toBeGreaterThan(0);
  expect(batches.length).toBeLessThanOrEqual(16);
  for (const { material, vertices } of batches) {
    if (material) expect(files.has(style.materials[material])).toBe(true);
    expect(vertices.length / 9).toBeLessThanOrEqual(200000);
    expect(vertices.length).toBeGreaterThan(0);
  }
  return batches.map((b) => b.material);
}

describe("Modular terrain", () => {
  it("batches a region by material and keeps the authored UV corners", () => {
    const mesh = buildTerrain(({ grid, box, beam, cylinder }) => {
      grid("soil", 2, 3, (x, z) => [x, x * z, z], [0.25, 0.5, 0.75, 1]);
      box("#ffd200", [0, 0, 0], [1, 1, 1]);
      cylinder("soil", [0, 0, 2], 1, 0.3, 0.25);
      beam("#110011", [1, 0, 0], [2, 0, 2], 0.1);
    });
    expect(mesh.map((m) => m.material)).toEqual(["soil", ""]);
    expect(mesh[0].vertices.length).toBe(54 * (6 + 20));
    expect([...mesh[0].vertices.slice(0, 5)]).toEqual([0, 0, 0, 0.25, 0.5]);
    expect([...mesh[0].vertices.slice(12, 14)]).toEqual([0.75, 0.5]);
    expect(mesh[1].vertices.length).toBe(54 * 12);
    expect(rgb("#0000ff")).toEqual([0, 0, 1]);
  });
  it("rejects degenerate beam data before upload", () => {
    expect(() =>
      buildTerrain(({ beam }) => beam("#ff00ff", [0, 0, 0], [0, 0, 0], 1)),
    ).toThrow(/terrain batch/);
  });
});

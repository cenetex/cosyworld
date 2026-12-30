import { existsSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { people } from "../v2/card-game/rules.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { portrait } from "../v2/card-game/scene.mjs";
import { greekCast } from "../v2/card-game/greek-models.mjs";
import { voidSeed } from "../v2/card-game/void-models.mjs";
import { companyRig, pondRig, sceneRig } from "../v2/card-game/shore-route.mjs";
import { modelFamily, stageFiles, stageRecipe } from "../v2/card-game/stage-cast.mjs";
import { sculpted, sculpture } from "../v2/card-game/render/stage-figures.mjs";
import { limbOf, stir } from "../v2/card-game/render/rest-life.mjs";
import { stageRole, storyPortrait } from "../v2/card-game/greek-stage.mjs";

const ids = Object.keys(people);
const baseWorld = () => createWorld({ seed: 31, packScopes: { "greek-drama": "full" } });
function sleeping(world, id) {
  const { place } = world.actors[id];
  world.actors[id].sleeping = { since: 0, until: 16, place };
  const cutout = portrait(id, "right", world);
  return stageRole({ id, cutout, pose: "sleep", presence: "present" }, world, place);
}
it("assigns each named role exactly one base model and publishes its assets", () => {
  const registered = new Set(publicAssets.map((a) => a.file));
  for (const file of stageFiles) {
    expect(registered.has(file), file).toBe(true);
    expect(existsSync(new URL("../v2/card-game/" + file, import.meta.url)), file).toBe(true);
  }
  for (const id of ids) {
    const options = [pondRig(id), greekCast[id], voidSeed(id) != null, modelFamily(id), sculpted(id)];
    expect(options.filter(Boolean), id).toHaveLength(1);
    if (modelFamily(id)) expect(stageRecipe(id).id).toBe(id);
  }
});
it("uses Boardy’s single visitor model at the station and in the Parlour", () => {
  expect(pondRig("boardyai")).toBeNull();
  expect(modelFamily("boardyai")).toBe("Visitors");
  for (const company of [false, true]) expect(sceneRig("boardyai", company)).toBe("boardyai");
});
it("can put every default role to sleep, including the gate guard", () => {
  const world = baseWorld();
  for (const id of ids) {
    const actor = sleeping(world, id);
    expect(actor.rest, id).toBe("Sleep");
    expect(storyPortrait(actor), id).toBe(false);
  }
});
it("rests story art in 3D and resolves exile forms", () => {
  const world = baseWorld();
  for (const id of ["greek-guard", "fate-blind", "vale", "solar-chamuel"]) {
    const sketch = { id, pose: "sleep", cutout: "./artwork.png" };
    const actor = stageRole(sketch, world, world.actors[id].place);
    expect([actor.rest, storyPortrait(actor)], id).toEqual(["Sleep", false]);
    expect(storyPortrait(stageRole({ id, pose: "listen", cutout: "./artwork.png" }, world)), id).toBe(false);
  }
  world.actors["greek-colonus-keeper"].curses = { blind: { by: "greek-tiresias", turn: 0 } };
  const blind = sleeping(world, "greek-colonus-keeper");
  expect([blind.role, blind.rest, storyPortrait(blind)]).toEqual(["greek-colonus-keeper-exile", "Sleep", false]);
});
it("selects each Solar role on both sides of the temple threshold", () => {
  const world = baseWorld();
  for (const [angel, mortal] of Object.entries({
    samael: "hermia",
    chamuel: "demetrius",
    jophiel: "lysander",
    flit: "helen",
  })) {
    const id = "solar-" + angel;
    for (const [place, form] of [
      ["solar-ledger-arcade", angel],
      ["pond", mortal],
    ]) {
      world.actors[id].place = place;
      const actor = sleeping(world, id);
      expect(actor.role).toBe("solar-" + form);
      expect(modelFamily(actor.role)).toBe("Solar");
      expect(actor.rest).toBe("Sleep");
    }
  }
});
it("routes all 18 sculpted procedural creatures to shore rigs", () => {
  const list = ids.filter(sculpted);
  expect(list).toHaveLength(18);
  for (const id of list) {
    expect(companyRig(id), id).toBe(true);
    expect(sceneRig(id, true), id).toBe(id);
    expect(sceneRig(id, false), id).toBe(id);
  }
});

it("builds complete finite triangle and ink buffers for both poses of every sculpted resident", () => {
  for (const id of ids.filter(sculpted)) {
    for (const asleep of [false, true]) {
      const { vertices, strokes, grip } = sculpture(id, asleep);
      expect(vertices.length % 21, id).toBe(0);
      expect(vertices.length / 21, id).toBeLessThan(40000);
      expect(strokes.length % 11, id).toBe(0);
      let floor = Infinity;
      for (let i = 1; i < vertices.length; i += 7) floor = Math.min(floor, vertices[i]);
      for (let i = 1; i < strokes.length; i += 11) floor = Math.min(floor, strokes[i], strokes[i+3]);
      expect(floor, id).toBeGreaterThan(-0.005);
      if (id !== "oak") expect(floor, id).toBeLessThan(0.016);
      expect(grip, id).toHaveLength(3);
      for (const buffer of [vertices, strokes, grip]) {
        expect(buffer.length, id).toBeGreaterThan(0);
        expect(buffer.every(Number.isFinite), id).toBe(true);
      }
    }
  }
});

it("gives living figures matching joints, a blink and a still pose when motion is off", () => {
  const living = ids.filter(sculpted).flatMap((id) => [false, true].map((asleep) => sculpture(id, asleep))).filter((m) => m.life);
  expect(living.length).toBeGreaterThan(0);
  for (const { vertices, flesh, strokes, limbs, life } of living) {
    expect(flesh.length).toBe(vertices.length / 7 * 4);
    expect(limbs.length).toBe(strokes.length / 11);
    const known = Object.keys(life.joints).map((name) => limbOf[name]);
    for (let i = 3; i < flesh.length; i += 4) if (flesh[i]) expect(known).toContain(flesh[i]);
    const joints = new Float32Array(56), lid = 8 * limbOf.eyes - 1;
    expect(stir(life, 3, joints, { still: true })).toBe(0);
    const calm = [...joints];
    stir(life, 9, joints, { still: true });
    expect([...joints]).toEqual(calm);
    expect(calm[lid]).toBe(1);
    const lids = Array.from({ length: 300 }, (_, i) => { stir(life, i / 20, joints); return joints[lid]; });
    expect(Math.min(...lids)).toBeLessThan(0.4);
    expect([...joints].every(Number.isFinite)).toBe(true);
  }
});

it("shapes a living figure in small steps, keeps it, and says when it is ready", async () => {
  const id = ids.find((name) => sculpted(name) && sculpture(name, false).life);
  vi.resetModules();
  const { shape, sculpture: build } = await import("../v2/card-game/render/stage-figures.mjs");
  let told = 0;
  expect(shape(id, false, () => told++)).toBeNull();
  await vi.waitFor(() => expect(told).toBe(1), { timeout: 20000 });
  const model = shape(id, false);
  expect(model.vertices.length).toBeGreaterThan(0);
  expect(shape(id, false)).toBe(model);
  expect(build(id, false)).toBe(model);
});

import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { people } from "../v2/card-game/rules.mjs";
import { publicAssets } from "../v2/card-game/public-assets.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { portrait } from "../v2/card-game/scene.mjs";
import { greekCast } from "../v2/card-game/greek-models.mjs";
import { voidSeed } from "../v2/card-game/void-models.mjs";
import { pondRig, sceneRig } from "../v2/card-game/shore-route.mjs";
import { modelFamily, stageFiles, stageRecipe } from "../v2/card-game/stage-cast.mjs";
import { sculpted, sculpture } from "../v2/card-game/black-pond/ink/stage-figures.mjs";
import { stageRole, storyPortrait } from "../v2/card-game/greek-stage.mjs";
import { stageModelAllowed } from "../v2/card-game/greek-stage-policy.mjs";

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
it("preserves story art, custom portraits and obscured stages", () => {
  const world = baseWorld();
  const actor = sleeping(world, "fate-death");
  const base = { locationId: "greek-fates-terrace" };
  expect(stageModelAllowed(actor, null, base)).toBe(true);
  for (const key of ["obscured", "reviewing", "drawn", "combat", "held"])
    expect(stageModelAllowed(actor, null, { ...base, [key]: true }), key).toBe(false);
  for (const id of ["greek-guard", "fate-blind", "vale", "solar-chamuel"]) {
    const sketch = { id, pose: "sleep", cutout: "./artwork.png" };
    expect(storyPortrait(stageRole(sketch, world, world.actors[id].place)), id).toBe(true);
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

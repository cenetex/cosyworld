import { describe, expect, it } from "vitest";
import { homeWorld } from "../v2/card-game/black-pond/ink/home-world.mjs";
import { backdrop } from "../v2/card-game/scene.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { scenes, shorePlace, stationDoors } from "../v2/card-game/shore-scenes.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";
import { createWorld, encodeSave } from "../v2/card-game/world.mjs";

const id = "behind-station";
const claimed = ["vale", "mara"];
const { region } = scenes.get(id);

function yard(card, key, present = claimed) {
  const save = encodeSave(createWorld({ seed: 31 }));
  const { world } = dispatchShared({ op: "create", save });
  world.actors.vale.place = id;
  world.items["boardyai-calling-card"].holder = card;
  world.items["ratiradio-station-key"].holder = key;
  return dispatchShared({ op: "view", actor: "vale", world, claimed, present });
}

describe("Behind the Station", () => {
  it.each([
    ["mara", "pond", false, false],
    [id, "pond", true, false],
    ["mara", "vale", false, true],
    ["vale", "vale", true, true],
  ])("keeps one yard for a calling card at %s and a key at %s", async (card, key, parlour, kitchen) => {
    const { world, actions } = yard(card, key);
    const exits = actions.filter(a => a.kind === "move").map(a => a.target);
    expect(exits.includes("boardyai-parlour")).toBe(parlour);
    expect(exits.includes("ratiradio-staff-kitchen")).toBe(kitchen);
    const scene = { id, world, painting: backdrop(id, world) };
    expect(shorePlace(scene)).toBe(true);
    const style = region.describe(scene, () => false);
    expect(style.doors).toEqual({ parlour, kitchen });
    const terrain = buildTerrain(await region.load(), style).map(batch => batch.material);
    expect(terrain.includes("parlour")).toBe(parlour);
    expect(terrain.includes("kitchen")).toBe(kitchen);
    const lamps = [];
    const g = { triangle() {}, stroke() {}, light: x => lamps.push(x) };
    homeWorld(g, { ...scene, seed: 31, doors: style.doors });
    expect(lamps.some(x => x < 0)).toBe(parlour);
    expect(lamps.some(x => x > 1)).toBe(kitchen);
  });

  it("keeps covered rooms hidden even when both moves are legal", () => {
    const {world} = yard("vale","vale");
    const scene = {id,world,painting:backdrop(id,world)};
    const hidden = target => target === "boardyai-parlour" || target === "ratiradio-staff-kitchen";
    expect(region.describe(scene,hidden).doors).toEqual({parlour:false,kitchen:false});
    expect(stationDoors(world,x=>x==="boardyai-parlour")).toEqual({parlour:false,kitchen:true});
  });

  it("closes the Parlour when the last other player leaves", () => {
    expect(stationDoors(yard(id, "pond", ["vale"]).world).parlour).toBe(false);
  });
});

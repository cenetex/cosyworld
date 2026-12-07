import { describe, expect, it } from "vitest";
import {
  createWorld,
  legalActions,
  play,
  encodeSave,
  decodeSave,
} from "../v2/card-game/world.mjs";
import {
  backdrop,
  currentScene,
  locationVariant,
  locationOverlay,
  sceneScript,
} from "../v2/card-game/scene.mjs";
import { locationWeather } from "../v2/card-game/weather.mjs";
import { summonTransport } from "../v2/card-game/pack-transport.mjs";
import {
  packDefinition,
  packDefinitions,
  hub,
  packThings,
} from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";

const harbor = "greek-harbor";
const open = "./assets/greek-drama/harbor-open-berth.webp";
const docked = "./assets/greek-drama/harbor-ship-at-berth.webp";
function move(world, target, kind = "move") {
  const action = legalActions(world).find(
    (a) => a.kind === kind && (target === null || a.target === target),
  );
  expect(action).toBeTruthy();
  const result = play(world, action);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}
function check(world, expected) {
  expect(backdrop(harbor, world)).toBe(expected);
  expect(
    sceneScript(world).locations.find((p) => p.id === harbor).background,
  ).toBe(expected);
  expect(locationVariant(world, harbor)).toBe(
    `${expected === docked ? "greek-harbor-pond" : "base"}:${locationWeather(world, harbor).variant}`,
  );
  expect(locationOverlay(world, harbor)).toBeNull();
  expect(backdrop(harbor, decodeSave(encodeSave(world)))).toBe(expected);
  if (world.actors.vale.place === harbor)
    expect(currentScene(world).background).toBe(expected);
}
describe("harbor scenery follows the ship", () => {
  it("shows the open berth until the first signal", () => {
    const world = createWorld();
    world.actors.vale.place = harbor;
    check(world, open);
  });
  it("keeps the ship visible while boarding and follows its dock through a return trip", () => {
    let world = createWorld();
    world.actors.vale.place = harbor;
    world.crossings["pond-greek-harbor"].discovered = true;
    check(world, docked);
    world = move(world, "greek-ship");
    check(world, docked);
    // Once the course is set the ship casts off and leaves an open berth.
    world = move(world, "pond", "course");
    check(world, open);
    world = move(world, null, "wait");
    world = move(world, "pond");
    check(world, open);
    world = move(world, "greek-ship");
    check(world, open);
    world = move(world, harbor, "course");
    check(world, open);
    world = move(world, null, "wait");
    check(world, docked);
    world = move(world, harbor);
    check(world, docked);
  });
  it("updates a viewer ashore when the ship is recalled, and waits for passengers", () => {
    let world = createWorld();
    world.actors.vale.place = harbor;
    world.crossings["pond-greek-harbor"].discovered = true;
    summonTransport(world, "greek-ship", "pond");
    check(world, open);
    summonTransport(world, "greek-ship", harbor);
    check(world, docked);
    world = move(world, "greek-ship");
    summonTransport(world, "greek-ship", harbor);
    check(world, docked);
    world = move(world, "pond", "course");
    check(world, open);
    world = move(world, null, "wait");
    // The last passenger ashore lets the pending call bring the ship back.
    world = move(world, "pond");
    check(world, docked);
  });
  it("checks the crossing backdrop path against the pack media rules", () => {
    const pack = structuredClone(packDefinition("greek-drama"));
    const avatars = packDefinitions.flatMap((p) => Object.keys(p.avatars || {}));
    expect(
      packProblems(
        pack,
        hub,
        packDefinitions.flatMap((p) => Object.keys(p.places)),
        Object.keys(packThings),
        [],
        avatars,
      ),
    ).toEqual([]);
    pack.crossings.find((c) => c.from === harbor).scenery.backdrop =
      "https://example.com/ship.webp";
    expect(
      packProblems(
        pack,
        hub,
        packDefinitions.flatMap((p) => Object.keys(p.places)),
        Object.keys(packThings),
        [],
        avatars,
      ).some((p) => p.includes("scenery")),
    ).toBe(true);
  });
});

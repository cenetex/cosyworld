import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { currentScene, sceneStaging } from "../v2/card-game/scene.mjs";
import { routeBetween } from "../v2/card-game/world/routing.mjs";

const homes = [
  ["solar-chamuel", "solar-ledger-arcade"],
  ["solar-jophiel", "solar-practice-court"],
  ["solar-flit", "solar-cloud-landing"],
  ["solar-samael", "solar-bell-court"],
];

it.each(homes)("%s can use the public sun stair in either direction", (angel, room) => {
  const world = createWorld();
  for (const traveler of [angel, "vale"]) {
    for (const [from, to] of [[room, "pond"], ["pond", room]]) {
      const route = routeBetween(world, from, to, traveler);
      expect(route).toEqual(expect.arrayContaining(["behind-station", "solar-sun-gate"]));
      expect(route.at(-1)).toBe(to);
    }
  }
});

it.each(homes)("%s has one revealed home figure and an ordinary roaming portrait", (angel, room) => {
  const world = createWorld();
  world.actors.vale.place = room;
  const location = room.slice("solar-".length);
  const empty = `./assets/solar-temple/${location}.webp`;
  const home = `./assets/solar-temple/${location}-home.webp`;
  const cast = ["vale", angel];
  const actors = () => sceneStaging(world, { cast }).actors.map(({ id }) => id);
  expect(currentScene(world).background).toBe(home);
  expect(actors()).not.toContain(angel);
  expect(currentScene(world, null, { covered: (id) => id === angel }).background).toBe(empty);
  world.actors[angel].sleeping = { since: 0, until: 1, place: room };
  expect(currentScene(world).background).toBe(empty);
  expect(actors()).toContain(angel);
  delete world.actors[angel].sleeping;
  world.actors[angel].place = "solar-sun-gate";
  expect(currentScene(world).background).toBe(empty);
  world.actors.vale.place = "solar-sun-gate";
  expect(actors()).toContain(angel);
});

it("keeps the returned bell in the painting when Samael leaves or sleeps", () => {
  const world = createWorld();
  const room = "solar-bell-court", angel = "solar-samael";
  world.actors.vale.place = room;
  world.items["solar-return-bell"].holder = room;
  const empty = "./assets/solar-temple/bell-court-returned.webp";
  expect(currentScene(world).background).toBe("./assets/solar-temple/bell-court-returned-home.webp");
  expect(sceneStaging(world, { cast: ["vale", angel] }).actors.map(({ id }) => id)).not.toContain(angel);
  expect(currentScene(world, null, { covered: (id) => id === angel }).background).toBe(empty);
  world.actors[angel].sleeping = { since: 0, until: 1, place: room };
  expect(currentScene(world).background).toBe(empty);
  delete world.actors[angel].sleeping;
  world.actors[angel].place = "solar-sun-gate";
  expect(currentScene(world).background).toBe(empty);
});

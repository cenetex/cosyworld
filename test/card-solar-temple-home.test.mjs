import { expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { availableCards } from "../v2/card-game/cards.mjs";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { currentScene, sceneStaging } from "../v2/card-game/scene.mjs";
import { routeBetween } from "../v2/card-game/world/routing.mjs";

const homes = [
  ["solar-chamuel", "solar-ledger-arcade"],
  ["solar-jophiel", "solar-practice-court"],
  ["solar-flit", "solar-cloud-landing"],
  ["solar-samael", "solar-bell-court"],
];

const heights = "greek-divine-heights", landing = "solar-cloud-landing";

it.each(homes)("%s can fly home and lead only a trusted traveler", (angel, room) => {
  const world = createWorld();
  world.actors.vale.place = heights;
  world.actors[angel].place = heights;
  world.packs["solar-temple"].met[angel] = 0;
  expect(routeBetween(world, heights, room, angel)).toContain(landing);
  expect(routeBetween(world, room, heights, "vale")).toContain(landing);
  const offers = () => legalActions(world).filter((a) => a.target === landing || a.destination === landing);
  world.actors[angel].trust.vale = 1;
  expect(offers()).toEqual([]);
  world.actors[angel].trust.vale = 2;
  expect(availableCards(world)).toContain(landing);
  expect(routeBetween(world, heights, landing, "vale")).toBeUndefined();
  expect(play(world, { kind: "move", actor: "vale", target: landing }).ok).toBe(false);
  const actions = offers();
  expect(actions).toHaveLength(1);
  expect(actions[0]).toMatchObject({ kind: "accompany", target: angel, destination: landing });
  const passage = play(world, actions[0]);
  expect(passage.ok, passage.error).toBe(true);
  const arrived = passage.state;
  expect(arrived.actors.vale.place).toBe(landing);
  expect(arrived.actors[angel].place).toBe(landing);
  expect(legalActions(arrived).some((a) => a.kind === "move" && a.target === heights)).toBe(true);
  world.actors[angel].place = "solar-sun-gate";
  expect(offers()).toEqual([]);
  expect(availableCards(world)).not.toContain(landing);
});

it("starts direct Solar Temple links on the mortal side of the crossing", () => {
  const pack = packDefinition("solar-temple");
  const world = createLandingWorld(pack, 7);
  expect(world.actors.vale.place).toBe(heights);
  expect(world.crossings[pack.crossings[0].id].discovered).toBe(false);
  expect(pack.crossings).toHaveLength(2);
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
  expect(sceneStaging(world, { cast }).paintedResident).toBe(angel);
  const standing = sceneStaging(world, { cast, homeOnFloor: (id) => id === angel });
  expect(standing.actors.map(({ id }) => id)).toContain(angel);
  expect(standing.paintedResident).toBeNull();
  expect(currentScene(world, null, { covered: (id) => id === angel }).background).toBe(empty);
  world.actors[angel].sleeping = { since: 0, until: 1, place: room };
  expect(currentScene(world).background).toBe(empty);
  expect(actors()).toContain(angel);
  expect(sceneStaging(world, { cast }).paintedResident).toBeNull();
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
  world.items.bell.holder = room;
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

it.each([
  ["solar-samael", "Hermia"],
  ["solar-chamuel", "Demetrius"],
  ["solar-jophiel", "Lysander"],
  ["solar-flit", "Helen"],
])("%s changes presentation across the threshold without changing identity", async (id, name) => {
  const { solarForm, solarCombatArt } = await import("../v2/card-game/solar-forms.mjs");
  const { portrait } = await import("../v2/card-game/scene.mjs");
  const world = createWorld(), actor = world.actors[id];
  actor.trust.vale = 3;
  actor.place = landing;
  expect(solarForm(world, id).name).toBeNull();
  const angel = portrait(id, null, world);
  expect(angel).toContain(`/${id.slice(6)}.webp`);
  actor.place = heights;
  expect(solarForm(world, id)).toMatchObject({ name, threshold: angel.slice(2) });
  const mortal = portrait(id, null, world);
  expect(mortal).toContain(`/${name.toLowerCase()}.webp`);
  expect(solarCombatArt(mortal, "strike")).toContain(`/${name.toLowerCase()}-strike.webp`);
  actor.place = "forest-oak";
  expect(solarForm(world, id)).toMatchObject({ name, threshold: null });
  actor.place = landing;
  expect(portrait(id, null, world)).toBe(angel);
  expect(world.actors[id].trust.vale).toBe(3);
});

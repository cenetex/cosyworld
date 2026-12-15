import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { seatActors } from "../v2/card-game/human-cast.mjs";
import { DAYLIGHT_TURNS } from "../v2/card-game/level-tiers.mjs";
import { perception, portalGlimpse } from "../v2/card-game/perception.mjs";
import { doorwayLight, openDoorways, placeLightSource } from "../v2/card-game/world/trail-light.mjs";

const yard = "behind-station", parlour = "boardyai-parlour", kitchen = "ratiradio-staff-kitchen";
const court = "greek-oedipus-court", rooms = "greek-jocasta-rooms";
const jocasta = "greek-story-euripides-phoenician-women-first";

function forecourt() {
  const world = createWorld({ packScopes: { "greek-drama": "full" } });
  Object.assign(world.actors.vale, { place: court, visited: [court, rooms] });
  return world;
}

it("opens only the physical doors and shuts both sides when the card or key leaves", () => {
  const world = createWorld({ seed: 31 });
  world.sharedVersion = 1;
  seatActors(world, ["vale", "mara"], ["vale", "mara"]);
  const vale = world.actors.vale;
  Object.assign(vale, { place: yard, visited: [yard, parlour, kitchen], talked: ["boardyai"] });
  const card = world.items["boardyai-calling-card"], key = world.items["ratiradio-station-key"];
  card.holder = key.holder = "pond";
  const doors = () => openDoorways(world, vale.place, "vale");
  expect(doors()).toEqual([]);
  expect(portalGlimpse(world, "vale", yard)).toEqual([]);
  card.holder = yard;
  expect(doors()).toEqual([parlour]);
  expect(portalGlimpse(world, "vale", yard)).toEqual(["boardyai"]);
  key.holder = "vale";
  expect(doors().sort()).toEqual([parlour, kitchen]);
  expect(openDoorways(world, yard, "vale", id => id === kitchen)).toEqual([parlour]);
  for (const [room, item] of [[parlour, card], [kitchen, key]]) {
    vale.place = room;
    expect(doors()).toEqual([yard]);
    item.holder = "pond";
    expect(doors()).toEqual([]);
  }
  vale.place = yard;
  world.turn = DAYLIGHT_TURNS;
  expect(doorwayLight(world, yard, "vale")).toBe(false);
  key.holder = "vale";
  expect(doorwayLight(world, yard, "vale")).toBe(true);
  expect(placeLightSource(world, yard)?.bearing).toBe(placeLightSource(world, kitchen).bearing);
});

it("keeps the Forecourt doorway and its residents behind the viewer's fog", () => {
  const world = forecourt(), vale = world.actors.vale;
  const glimpse = () => portalGlimpse(world, "vale", court);
  expect(openDoorways(world, court, "vale")).toEqual([rooms]);
  vale.place = rooms;
  expect(openDoorways(world, rooms, "vale")).toEqual([court]);
  vale.place = court;
  expect(glimpse()).toEqual([]);
  world.packs["greek-drama"].met[jocasta] = 0;
  expect(glimpse()).toEqual([jocasta]);
  expect(portalGlimpse(world, "vale", court, id => id === jocasta)).toEqual([]);
  vale.visited = [court];
  expect(openDoorways(world, court, "vale")).toEqual([]);
  expect(glimpse()).toEqual([]);
  vale.visited.push(rooms);
  const pull = () => perception(world, "vale", {
    speakers: ["vale"], actor: "vale", present: ["vale"], entries: [], location: court,
    desire: { avatars: [jocasta], items: [] },
  }).pull;
  expect(pull()).toBe(rooms);
  world.actors[jocasta].sleeping = { since: 0, until: 4, place: rooms };
  expect(glimpse()).toEqual([]);
  expect(pull()).toBeUndefined();
  delete world.actors[jocasta].sleeping;
  vale.curses = { blind: { by: "greek-tiresias", turn: 0 } };
  expect(glimpse()).toEqual([]);
  expect(pull()).toBeUndefined();
});

it("spills daylight or an uncovered burning lamp across a single threshold", () => {
  const world = forecourt();
  const lit = () => doorwayLight(world, court, "vale");
  expect(lit()).toBe(true);
  world.turn = DAYLIGHT_TURNS;
  expect(lit()).toBe(false);
  Object.assign(world.items.lamp, { holder: jocasta, lit: true });
  expect(lit()).toBe(true);
  world.items.cloth.holder = "lamp";
  expect(lit()).toBe(false);
  world.items.cloth.holder = rooms;
  world.items.lamp.fuel = 0;
  expect(lit()).toBe(false);
});

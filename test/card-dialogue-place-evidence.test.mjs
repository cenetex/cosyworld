import { expect, it } from "vitest";
import { addLog, createWorld } from "../v2/card-game/world.mjs";
import { forgetWitness, PLACE_MEMORY_LIMIT } from "../v2/card-game/memory.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { placeEvidence } from "../v2/card-game/place-evidence.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { act, reload } from "./helpers/play.mjs";

it("remembers the drops at the Hollow independently for Vale and Ismene", () => {
  let world = structuredClone(funeralJourney().beforeAnoint);
  const room = "greek-polynices-hollow", ismene = "greek-ismene", oil = "greek-oil-flask";
  world.actors[ismene].place = room;
  world.actors[ismene].dwellUntil = world.turn + 24;
  for (const item of ["greek-shovel", oil, "cloth"]) world = act(world, { kind: "drop", item });
  world = reload(act(world, { kind: "talk", target: ismene }));
  const context = narrativeContext(world);
  const drops = ["Burial Shovel", "Olive Oil", "Black cloth"].map(
    (item) => `Vale puts the ${item} in Polynices' Hollow.`,
  );
  const memory = (scene, id) => scene.entities.find((entry) => entry.id === id).placeEvidence;
  expect(memory(context, "vale")).toEqual(["Vale goes to Polynices' Hollow.", ...drops]);
  expect(memory(context, ismene)).toEqual(drops);
  expect(context.outcome.avatars.find(({ id }) => id === "vale").holding).toEqual([]);
  const covered = narrativeContext(world, null, (id) => id === oil);
  expect(memory(covered, "vale")).not.toContain(drops[1]);
  expect(memory(covered, ismene)).toContain(drops[2]);
  expect(memory(narrativeContext(world, null, (id) => id === room), "vale")).toEqual([]);
});

it("recovers evicted handling events and respects an avatar's fresh start", () => {
  const world = createWorld();
  world.sharedVersion = 1;
  const note = (verb, text, fields) => addLog(world, "World", text, {
    kind: "action", actorId: "vale", locationId: "station", cast: ["vale", "moth"], verb, ...fields,
  });
  for (let i = 0; i < PLACE_MEMORY_LIMIT; i++) note("give", "Vale gives the Bell to Pip.");
  note("take", "Vale takes the Lamp.");
  note("drop", "Vale puts the Lamp in Empty station.");
  note("drop", "I still have the Lamp.", { generated: true });
  note("drop", "An unwitnessed consequence.", { consequence: true, witnesses: ["moth"] });
  note("drop", "A deed elsewhere.", { locationId: "pond" });
  expect(world.placeMemory.station.map(({ verb }) => verb)).not.toContain("take");
  const before = placeEvidence(world, "vale", "station");
  expect(before.slice(-2)).toEqual(["Vale takes the Lamp.", "Vale puts the Lamp in Empty station."]);
  expect(before).toHaveLength(8);
  expect(before).not.toContain("I still have the Lamp.");
  forgetWitness(world, "vale");
  expect(placeEvidence(world, "vale", "station")).toEqual([]);
  expect(placeEvidence(world, "moth", "station")).toContain("Vale puts the Lamp in Empty station.");
});

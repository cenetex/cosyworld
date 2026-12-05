import { expect, it } from "vitest";
import { createWorld, legalActions } from "../v2/card-game/world.mjs";
import { packDefinition, packTalkChoice } from "../v2/card-game/pack-registry.mjs";
import { createLandingWorld } from "../v2/card-game/pack-landing.mjs";
import { scheduledVisit } from "../v2/card-game/resident-home.mjs";
import { talkedDirectly } from "../v2/card-game/conversation.mjs";
import { act, reload } from "./helpers/play.mjs";

const introductions = [
  ["solar-samael", "keeper"],
  ["solar-chamuel", "solar-samael"],
  ["solar-jophiel", "solar-chamuel"],
  ["solar-flit", "solar-jophiel"],
];

it.each(introductions)("can earn %s's trust outside the temple by speaking with %s", (angel, friend) => {
  // Stage the same roadside encounter for each traveling pair. All trust,
  // discoveries and conversation history come from the normal game actions.
  let world = createWorld({ seed: 7 });
  function meetAtStation() {
    world.actors[angel].place = "station";
    world.actors[friend].place = "station";
  }
  function speak(target) {
    meetAtStation();
    world = act(world, { kind: "talk", target });
  }
  meetAtStation();
  world = act(world, "wait");
  speak(angel);
  expect(world.actors[angel].trust.vale).toBe(1);
  speak(angel);
  expect(world.actors[angel].trust.vale).toBe(1);
  speak(friend);
  world = reload(world);
  speak(angel);
  expect(world.actors[angel].trust.vale).toBe(2);
  expect(world.actors.vale.place).toBe("station");
  meetAtStation();
  expect(packTalkChoice(world, { actor: "vale", target: angel })).toBeNull();
});

it.each([0, 48])("crosses from a fresh outdoor landing, starting introductions after turn %i", (start) => {
  const pack = packDefinition("solar-temple"), flit = "solar-flit", jophiel = "solar-jophiel";
  let world = createLandingWorld(pack, 7);
  while (world.turn < start) world = act(world, "wait");
  function waitForTalk(person) {
    const deadline = start + 24;
    const canTalk = () => legalActions(world).some((a) => a.kind === "talk" && a.target === person);
    while (!canTalk() && world.turn < deadline) world = act(world, "wait");
    world = act(world, { kind: "talk", target: person });
  }
  waitForTalk(flit);
  expect(world.actors[flit].trust.vale).toBe(1);
  waitForTalk(jophiel);
  expect(talkedDirectly(world, "vale", jophiel)).toBe(true);
  waitForTalk(flit);
  expect(world.actors[flit].trust.vale).toBe(2);
  expect(world.actors.vale.place).toBe("greek-divine-heights");
  const fly = (a) => a.kind === "accompany" && a.target === flit && a.destination === pack.entry;
  while (!legalActions(world).some(fly) && world.turn < start + 24) world = act(world, "wait");
  world = act(world, fly);
  expect(world.actors.vale.place).toBe(pack.entry);
  expect(world.actors[flit].place).toBe(pack.entry);
});

it("leaves an exiled angel's days to the ordinary Fates", () => {
  const world = createWorld({ seed: 7 });
  world.turn = 8;
  const angel = world.actors["solar-flit"];
  expect(scheduledVisit(world, "solar-flit")).toBe("greek-divine-heights");
  angel.exile = null;
  expect(scheduledVisit(world, "solar-flit")).toBeNull();
});

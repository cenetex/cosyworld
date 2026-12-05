import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { packTalkChoice } from "../v2/card-game/pack-registry.mjs";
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
  expect(world.packs["solar-temple"].discovered).toBeFalsy();
  meetAtStation();
  expect(packTalkChoice(world, { actor: "vale", target: angel })).toBeNull();
});

import { expect, it } from "vitest";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { createWorld, itemDesireOf, nameOf, registerContested, registerMaze } from "../v2/card-game/rules.mjs";
import { act } from "./helpers/play.mjs";

function carryingLamp() {
  const world = createWorld({ opening: false, seed: 7 });
  world.items.lamp.holder = "vale";
  world.actors.vale.heldItem = "lamp";
  return world;
}

function facts(world, isCovered, speaker = "vale") {
  const context = narrativeContext(world, null, isCovered);
  expect(context.speakers).toContain(speaker);
  return context.entities.find((e) => e.id === speaker).facts;
}

it("uses the speaker's own item pull and most recent history, skipping routine travel", () => {
  const w = carryingLamp();
  const { target } = itemDesireOf(w, "lamp");
  const pull = `Lamp: Pulls toward ${nameOf(target)}.`;
  w.items.lamp.history = ["Turn 0: Fused to Level 1.", "Turn 0: Reached level 2 (Common).", "Turn 0: Vale carried it to Empty station."];
  expect(facts(w)).not.toContain(pull);
  w.actors.vale.talked.push(target);
  const lines = facts(w).filter((line) => line.startsWith("Lamp: "));
  expect(lines).toEqual(["Lamp: Turn 0: Reached level 2 (Common).", pull]);
  expect(facts(w, (id) => id === target)).not.toContain(pull);
  expect(facts(w, (id) => id === "lamp").join(" ")).not.toMatch(/Reached level|Pulls toward/);
});

it("keeps unseen places out of both a held item's history and a carried thread's directions", () => {
  const w = carryingLamp();
  w.items.cloth.holder = "vale";
  registerMaze(w, "station", { threadItem: "cloth", exitTo: "pond" });
  w.items.lamp.history = ["Turn 0: Claimed at Black pond."];
  const cues = (fog) => facts(w, fog).filter((line) => /^(Lamp|Black cloth): /.test(line));
  expect(cues()).toHaveLength(2);
  expect(cues().join(" ")).not.toContain("Black pond");
  expect(cues(() => false).join(" ")).not.toContain("Black pond");
  w.actors.vale.visited.push("pond");
  expect(cues()).toEqual([
    "Lamp: Turn 0: Claimed at Black pond.",
    "Black cloth: The guiding thread pulls steadily toward Black pond out of the labyrinth.",
  ]);
  expect(cues((id) => id === "pond").join(" ")).not.toContain("Black pond");
});

it("gives the carried prize cue only to its owner in a two-speaker Talk", () => {
  const w = carryingLamp();
  w.actors.moth.place = "station";
  w.items.cloth.holder = "vale";
  registerContested(w, "cloth");
  const next = act(w, { kind: "talk", target: "moth" });
  const prize = "Black cloth: Contested prize sought by rival factions.";
  expect(facts(next)).toContain(prize);
  expect(facts(next)).toContain("Lamp: Has oil; unlit.");
  expect(facts(next, null, "moth")).not.toContain(prize);
  expect(next.life.actors.vale.experiences).toEqual([]);
});

it("keeps a witnessed handoff once without replaying its item history", () => {
  const w = carryingLamp();
  w.actors.moth.place = "station";
  const given = act(w, { kind: "give", item: "lamp", target: "moth" });
  const next = act(given, { kind: "talk", target: "moth" });
  const receipt = "Lamp: Turn 1: Vale gives the Lamp to Pip.";
  const recipient = facts(next, null, "moth").filter((line) => line.includes("Vale gives the Lamp to Pip."));
  expect(recipient).toHaveLength(1);
  expect(recipient[0]).toMatch(/^I witnessed /);
  expect(facts(next)).not.toContain(receipt);
});

import { expect, it } from "vitest";
import { decodeSave } from "../v2/card-game/world.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";
import { createWorld, itemDesireOf, nameOf, registerContested, registerMaze } from "../v2/card-game/rules.mjs";
import { sharedContext } from "../v2/card-game/shared-narrator.mjs";
import { act, reload } from "./helpers/play.mjs";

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

it("keeps the lamp's charges distinct from its flame when a flask is refused", () => {
  const w = carryingLamp();
  w.actors.keeper.place = w.actors.moth.place = "station";
  w.items.oil.holder = "keeper";
  const ask = act(w, { kind: "ask", item: "oil", target: "keeper" });
  const wait = reload(act(ask, "wait"));
  expect(narrativeContext(wait).outcome.refusedAsk).toEqual({
    requester: "vale", holder: "keeper", item: "oil",
  });
  for (const world of [ask, wait]) {
    const shown = ["vale", "station", "keeper", "oil", "lamp", "moth"];
    const local = narrativeContext(world, null, id => !shown.includes(id));
    const shared = sharedContext({ world, revealed: shown });
    for (const { outcome } of [local, shared]) {
      expect(outcome.lampFuel).toEqual({ charges: 3, capacity: 3 });
      expect(outcome.observations).toContainEqual({ id: "lamp-flame", value: false });
    }
  }
});

it("shares the visible charge count without revealing covered or stowed lamps", () => {
  const w = carryingLamp();
  w.items.lamp.holder = "moth";
  w.actors.vale.heldItem = null;
  w.actors.moth.place = "station";
  w.actors.moth.heldItem = "lamp";
  for (const charges of [0, 1, 2, 3]) {
    Object.assign(w.items.lamp, { fuel: charges * 4, fuelRooms: charges, lit: false });
    expect(narrativeContext(w).outcome.lampFuel).toEqual({ charges, capacity: 3 });
  }
  for (const covered of ["lamp", "moth", "station"])
    expect(narrativeContext(w, null, id => id === covered).outcome.lampFuel).toBeUndefined();
  w.actors.moth.heldItem = null;
  expect(narrativeContext(w).outcome.lampFuel).toBeUndefined();
  w.actors.moth.heldItem = "lamp";
  w.actors.moth.place = "pond";
  expect(narrativeContext(w).outcome.lampFuel).toBeUndefined();
});

it("waits for save migration before reporting legacy lamp charges", () => {
  const w = carryingLamp();
  const lamp = w.items.lamp;
  delete lamp.fuelRooms;
  delete lamp.fuelVisit;
  delete lamp.fuelPlace;
  lamp.fuel = 5;
  expect(narrativeContext(w).outcome.lampFuel).toBeUndefined();
  expect(narrativeContext(decodeSave(w)).outcome.lampFuel).toEqual({ charges: 2, capacity: 3 });
});

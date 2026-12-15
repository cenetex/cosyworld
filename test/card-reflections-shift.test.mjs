import { expect, it } from "vitest";
import { rest } from "./fixtures/card-rest.mjs";
import { createWorld, encodeSave } from "../v2/card-game/world.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { GRIEVANCE_DORMANT_TURNS } from "../v2/card-game/knowledge.mjs";
import {
  reflectionContext,
  reflectionDue,
  applySharedReflections,
} from "../v2/card-game/reflections.mjs";

const seat = { playerActorId: "vale", claimed: ["vale"], present: ["vale"] };
const base = dispatchShared({
  op: "create",
  save: encodeSave(rest(enableMotives(createWorld()))),
}).world;
const scene = () => ({ ...structuredClone(base), ...seat });
const evidence = (world, id) =>
  reflectionContext(world)
    .entities.find((e) => e.id === id)
    .memories.filter((m) => m.kind === "event")
    .map((m) => m.seq);
const entry = (world, shift, id = "vale") => ({
  id,
  reflection: {
    thought: "The moth stayed near the lamp with me.",
    persona: "I am someone who keeps close company.",
    evidence: evidence(world, id),
    ...(shift ? { shift } : {}),
  },
});
const refused = "Use a reflection grounded in the saved scene.";

it("leaves a reflection without a shift exactly as before", () => {
  const world = scene();
  const before = structuredClone(world.actors);
  applySharedReflections(world, [entry(world)]);
  expect(world.actors).toEqual(before);
  expect(world.memories.vale.reflections.at(-1).shift).toBeUndefined();
});

it("nudges trust by one within bounds toward an actor in the evidence", () => {
  const world = scene();
  world.actors.vale.trust.moth = 2;
  applySharedReflections(world, [entry(world, { kind: "trust", target: "moth" })]);
  expect(world.actors.vale.trust.moth).toBe(3);
  expect(world.memories.vale.reflections.at(-1).shift).toEqual({
    kind: "trust",
    target: "moth",
  });
  const top = scene();
  top.actors.vale.trust.moth = 3;
  applySharedReflections(top, [entry(top, { kind: "trust", target: "moth" })]);
  expect(top.actors.vale.trust.moth).toBe(3);
  const low = scene();
  low.actors.vale.trust.moth = 0;
  applySharedReflections(low, [entry(low, { kind: "wary", target: "moth" })]);
  expect(low.actors.vale.trust.moth).toBe(0);
  const wary = scene();
  wary.actors.vale.trust.moth = 2;
  applySharedReflections(wary, [entry(wary, { kind: "wary", target: "moth" })]);
  expect(wary.actors.vale.trust.moth).toBe(1);
});

it("forgives only dormant grievances, and an active one holds trust", () => {
  const world = scene();
  const grudge = (turn) => ({
    other: "moth",
    kind: "taste",
    reason: "It took the light.",
    turn,
    weight: 1,
    incident: "took",
    lastTouched: turn,
    repaired: false,
  });
  world.motives.grievances.vale = [grudge(world.turn)];
  world.actors.vale.trust.moth = 1;
  applySharedReflections(world, [entry(world, { kind: "trust", target: "moth" })]);
  expect(world.actors.vale.trust.moth).toBe(1);
  const old = scene();
  old.motives.grievances.vale = [
    grudge(old.turn - GRIEVANCE_DORMANT_TURNS),
    { ...grudge(old.turn), kind: "noise" },
  ];
  applySharedReflections(old, [entry(old, { kind: "forgive", target: "moth" })]);
  expect(old.motives.grievances.vale.map((g) => g.repaired)).toEqual([true, false]);
});

it("refuses shifts that the evidence does not ground", () => {
  for (const shift of [
    { kind: "trust", target: "keeper-not-here" },
    { kind: "trust", target: "badger" },
    { kind: "trust", target: "vale" },
    { kind: "love", target: "moth" },
    { kind: "trust", target: "moth", by: 2 },
    { kind: "trust" },
    "trust",
  ]) {
    const world = scene();
    expect(() => applySharedReflections(world, [entry(world, shift)])).toThrow(
      refused,
    );
  }
});

it("lets a sleeping resident here reflect on what it witnessed", () => {
  const world = scene();
  world.packs["badger-forest"].met = { badger: 0 };
  Object.assign(world.actors.badger, { place: "station", awake: false });
  for (const r of world.placeMemory.station) r.witnesses.push("badger");
  const context = reflectionContext(world);
  expect(context.resting).toBe("vale");
  expect(context.residents).toEqual(["badger"]);
  expect(reflectionDue(context, "badger", null).thought).toBe(true);
  expect(reflectionDue(context, "vale", null).thought).toBe(true);
  expect(reflectionDue(context, "moth", null).thought).toBe(false);
  applySharedReflections(world, [
    entry(world, null),
    entry(world, { kind: "trust", target: "moth" }, "badger"),
  ]);
  expect(world.memories.badger.innerLife.thoughts).toHaveLength(1);
  expect(world.memories.vale.innerLife.thoughts.at(-1).turn).toBe(world.turn);
  expect(world.actors.badger.trust.moth).toBe(1);
  world.actors.badger.awake = true;
  expect(reflectionContext(world).residents).toBeUndefined();
});

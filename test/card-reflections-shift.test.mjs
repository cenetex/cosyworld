import { expect, it } from "vitest";
import { rest } from "./fixtures/card-rest.mjs";
import { narrativeContext, applyGeneratedReflections } from "../v2/card-game/narrative.mjs";
import { addLog, createWorld, encodeSave } from "../v2/card-game/world.mjs";
import { enableMotives } from "../v2/card-game/motives.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import {
  applyLaterReflections,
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

it("keeps changes to trust and grievances out of shared prose, even with valid evidence", () => {
  for (const kind of ["trust", "wary", "forgive"]) {
    const world = scene();
    const before = structuredClone(world);
    expect(() => applySharedReflections(world, [entry(world, { kind, target: "moth" })])).toThrow(refused);
    expect(world).toEqual(before);
  }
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
  world.crossings["pond-clearing"].discovered = true;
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
    entry(world, null, "badger"),
  ]);
  expect(world.memories.badger.innerLife.thoughts).toHaveLength(1);
  expect(world.memories.vale.innerLife.thoughts.at(-1).turn).toBe(world.turn);
  expect(world.actors.badger.trust.moth).toBe(0);
  world.actors.badger.awake = true;
  expect(reflectionContext(world).residents).toBeUndefined();
});

it("keeps a sleeping witness's reflection through narration and the later journal", () => {
  const world = scene();
  world.crossings["pond-clearing"].discovered = true;
  Object.assign(world.actors.badger, { place: "station", awake: false });
  addLog(world, "World", "Pip gives the cloth to Vale.", {
    actorId: "moth", targetId: "vale", itemId: "cloth", locationId: "station",
    kind: "action", verb: "give", accepted: true, witnesses: ["badger"],
  });
  const context = narrativeContext(world);
  expect(context.residents).toContain("badger");
  expect(context.speakers).not.toContain("badger");
  const entries = [entry(world, null, "badger")];
  const local = applyGeneratedReflections(world, context, {
    revision: context.revision, reflections: entries,
  });
  expect(local.actors.badger.trust.moth).toBe(0);
  const later = structuredClone(world);
  later.turn++;
  later.revision++;
  const request = { actor: "vale", turn: context.turn, residents: context.residents, entries };
  applyLaterReflections(later, request);
  expect(later.memories.badger.reflections).toEqual(local.memories.badger.reflections.map(
    (r) => ({ ...r, models: { thought: "card-voices-v1", persona: "card-voices-v1" } }),
  ));
  expect(later.actors.badger.trust.moth).toBe(0);
  expect(() => applyLaterReflections(later, request)).toThrow(refused);
  expect(later.actors).toEqual(world.actors);
});

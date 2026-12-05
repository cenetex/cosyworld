import { expect, it } from "vitest";
import { sharedEngine } from "./fixtures/shared-engine.mjs";

it.each([[321, false], [322, false], [323, false], [324, true]])("keeps historical packs and residents consistent under rules %i", (version, temple) => {
  const runtime = sharedEngine(version);
  const { ok, world } = JSON.parse(runtime.cardShared(JSON.stringify({ op: "create", seed: 7, history: true })));
  expect(ok).toBe(true);
  expect(world.turn).toBeGreaterThan(0);
  expect(Object.hasOwn(world.packs, "solar-temple")).toBe(temple);
  expect(Object.hasOwn(world.actors, "solar-flit")).toBe(temple);
  expect(Object.hasOwn(world.items, "solar-return-bell")).toBe(temple);
});

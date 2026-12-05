import { expect, it } from "vitest";
import { sharedEngine } from "./fixtures/shared-engine.mjs";

// Historical worlds receive both the packs and the pre-player histories of
// their rules generation. A history must never restore an absent resident.
it.each([[321, false], [322, true]])("starts a historical world under rules %i", (version, temple) => {
  const runtime = sharedEngine(version);
  const { ok, world } = JSON.parse(runtime.cardShared(JSON.stringify({ op: "create", seed: 7, history: true })));
  expect(ok).toBe(true);
  expect(world.turn).toBeGreaterThan(0);
  expect(Object.hasOwn(world.packs, "solar-temple")).toBe(temple);
  expect(Object.hasOwn(world.actors, "solar-flit")).toBe(temple);
  expect(Object.hasOwn(world.items, "solar-return-bell")).toBe(temple);
});

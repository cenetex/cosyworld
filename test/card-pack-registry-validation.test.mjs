import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  hub,
  packDefinitions,
  validatePackDefinition,
} from "../v2/card-game/pack-registry.mjs";
import {
  observationProblems,
  packCompositionProblems,
} from "../v2/card-game/pack-schema.mjs";
import { newest } from "../v2/scripts/rules-pins.mjs";

const sharedDir = new URL(
  "../v2/orchestrator-rust/src/card_shared/",
  import.meta.url,
);

it("validates every mounted pack, synthetic pack, observation, and composition rule", () => {
  for (const pack of packDefinitions) {
    expect(() => validatePackDefinition(pack), pack.id).not.toThrow();
  }
  expect(observationProblems(hub.observations, hub)).toEqual([]);
  const observationIds = [
    ...(hub.observations || []),
    ...packDefinitions.flatMap((pack) => pack.observations || []),
  ].map((entry) => entry.id);
  expect(new Set(observationIds).size).toBe(observationIds.length);
  expect(packCompositionProblems(packDefinitions)).toEqual([]);
});

it("keeps pack-schema validation out of the shared engine and narrator bundles", () => {
  const version = newest(readFileSync(new URL("rules.json", sharedDir), "utf8"));
  const engine = readFileSync(
    new URL(`engine-v${version}.js`, sharedDir),
    "utf8",
  );
  const narrator = readFileSync(new URL("narrator.js", sharedDir), "utf8");
  for (const [name, bundle] of [
    [`engine-v${version}.js`, engine],
    ["narrator.js", narrator],
  ]) {
    expect(bundle, name).not.toContain("packCompositionProblems");
    expect(bundle, name).not.toContain("function packProblems");
  }
});

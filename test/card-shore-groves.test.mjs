import { expect, it } from "vitest";
import { buildBank } from "../v2/card-game/landscape/bank.mjs";
import { groves } from "../v2/card-game/landscape/groves.mjs";
import { watershed } from "../v2/card-game/landscape/watershed.mjs";
import { buildTerrain } from "../v2/card-game/shore-terrain.mjs";

it.each([0, 23, 143, 0xffffffff])(
  "packs seed %i into the existing landscape batches",
  (seed) => {
    const bank = buildTerrain(buildBank, { seed, station: true });
    const valley = buildTerrain((kit) => groves(kit, watershed(seed)));
    expect(bank).toHaveLength(4);
    expect(valley).toHaveLength(1);
    const count = (batches) =>
      batches.reduce((n, { vertices }) => n + vertices.length / 9, 0);
    expect(count(bank)).toBeLessThan(75_000);
    expect(count(valley)).toBeLessThan(95_000);
  },
);

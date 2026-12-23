import { expect, it } from "vitest";
import { samples } from "../v2/card-game/landscape/relief.mjs";

it("keeps existing landscape samples in the standalone studio", () => {
  expect(
    [0, 31, 143, 0xffffffff].map((seed) =>
      samples(seed, "reflected-shore")("bank-ink")(7, 2),
    ),
  ).toEqual([
    0.8212018008343875,
    0.9741181076969951,
    0.9549962035380304,
    0.3459889949299395,
  ]);
});

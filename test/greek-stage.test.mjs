import { expect, it } from "vitest";
import { stageModelAllowed } from "../v2/card-game/greek-stage-policy.mjs";

it("preserves authored portraits outside ordinary Greek stage poses", () => {
  const portrait = "assets/greek-drama/chthonic-antigone.png";
  const actor = { presence: "present", pose: "speak", cutout: "./" + portrait };
  const state = { locationId: "greek-gate" };
  expect(stageModelAllowed(actor, portrait, state)).toBe(true);
  for (const flag of [
    "obscured",
    "reviewing",
    "drawn",
    "held",
    "shade",
    "combat",
  ]) {
    expect(stageModelAllowed(actor, portrait, { ...state, [flag]: true })).toBe(
      false,
    );
  }
  for (const change of [
    { presence: "departed" },
    { pose: "sleep" },
    { pose: "guard" },
    { cutout: "./custom.png" },
    { movement: { kind: "leave" } },
  ]) {
    expect(stageModelAllowed({ ...actor, ...change }, portrait, state)).toBe(
      false,
    );
  }
  expect(stageModelAllowed(actor, portrait, { locationId: "pond" })).toBe(
    false,
  );
});

import { describe, expect, it } from "vitest";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { homeOf } from "../v2/card-game/resident-home.mjs";
import { legalActions, play } from "../v2/card-game/world.mjs";

const joined = (progress) => {
  const world = dispatchShared({ op: "create", seed: 11 }).world;
  return dispatchShared({ world, op: "join", actor: "mara", claimed: ["vale"], present: ["vale"], progress }).world;
};

describe("a doom carried from the account", () => {
  it("joins the world on the avatar, the lowest tier kept", () => {
    const world = joined({ doom: 2 });
    expect(world.actors.mara.doom).toMatchObject({ tier: 2 });
    expect(world.actors.mara.fateCards).toEqual({ death: world.turn });
    const again = dispatchShared({ world, op: "join", actor: "mara", claimed: ["vale", "mara"], present: ["vale", "mara"], progress: { doom: 4 } }).world;
    expect(again.actors.mara.doom.tier).toBe(2);
    const lower = dispatchShared({ world: again, op: "join", actor: "mara", claimed: ["vale", "mara"], present: ["vale", "mara"], progress: { doom: 1, upgrades: ["scarf"] } }).world;
    expect(lower.actors.mara.doom.tier).toBe(1);
    expect(lower.actors.mara.fateCards).toEqual(world.actors.mara.fateCards);
    expect(lower.actors.mara.upgrades).toContain("scarf");
  });

  it("refuses a doom that is not a tier", () => {
    for (const doom of [-1, 6, 1.5, "2"]) expect(() => joined({ doom })).toThrow("Choose the avatar's fate.");
  });

  it("starts the avatar with a 3-want doom and turns it into a shade when wants run out", () => {
    const world = joined({ doom: 0 });
    expect(world.actors.mara.fate).toBeUndefined();
    expect(world.actors.mara.doom).toMatchObject({ tier: 0, remaining: 3 });
    world.actors.mara.place = homeOf("mara", world);
    world.actors.mara.doom.remaining = 0;
    const result = play(world, legalActions(world, "mara").find((a) => a.kind === "wait" && !a.sleep), world.revision, "mara");
    expect(result.ok, result.error).toBe(true);
    expect(result.state.actors.mara.fate).toMatchObject({ state: "shade", place: homeOf("mara", world) });
  });
});

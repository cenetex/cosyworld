import { deathDusk } from "../v2/card-game/world/astrology.mjs";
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

  it("gives late arrivals a full passage without resetting it when they rejoin", () => {
    const world = joined();
    world.turn = world.revision = 1000;
    const arrival = { op: "join", actor: "mara", claimed: ["vale", "mara"], present: ["mara"] };
    const first = dispatchShared({ world, ...arrival, progress: { doom: 3 } }).world;
    expect(first.actors.mara.doom.turn).toBe(1000);
    first.turn = first.revision = 1060;
    const second = dispatchShared({ world: first, ...arrival, progress: { doom: 1 } }).world;
    expect(second.actors.mara.doom).toMatchObject({ turn: 1000, tier: 1 });
    expect(deathDusk(second, "mara")).toEqual(deathDusk(first, "mara"));
  });

  it("refuses a doom that is not a tier", () => {
    for (const doom of [-1, 6, 1.5, "2"]) expect(() => joined({ doom })).toThrow("Choose the avatar's fate.");
  });

  it("starts the avatar at arrival and turns it into a shade at the foretold dusk", () => {
    const world = joined({ doom: 0 });
    expect(world.actors.mara.fate).toBeUndefined();
    expect(world.actors.mara.doom).toMatchObject({ tier: 0, turn: world.turn });
    world.actors.mara.place = homeOf("mara", world);
    world.turn = world.revision = deathDusk(world, "mara") - 1;
    const result = play(world, legalActions(world, "mara").find((a) => a.kind === "wait" && !a.sleep), world.revision, "mara");
    expect(result.ok, result.error).toBe(true);
    expect(result.state.actors.mara.fate).toMatchObject({ state: "shade", place: homeOf("mara", world) });
  });
});

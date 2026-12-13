import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import {
  enableMotives,
  recordReaction,
  resentment,
  tradeDecision,
  validMotives,
} from "../v2/card-game/motives.mjs";
import { mealConflict } from "../v2/card-game/world/social.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { play } from "../v2/card-game/rules.mjs";

const OIL = { kind: "item", target: "oil", since: 0, refusals: 0 };
// The keeper and Pip both want the Oil flask; with Vale they share the
// station and trust one another a little.
function station() {
  const world = enableMotives(createWorld());
  for (const id of ["keeper", "moth"]) {
    world.actors[id].place = "station";
    world.actors[id].want = { ...OIL };
    for (const other of ["vale", "keeper", "moth"])
      if (other !== id) world.actors[id].trust[other] = 1;
  }
  world.items.oil.holder = "vale";
  return world;
}
const ask = (world, actor, target, item, witnesses) =>
  recordReaction(
    world,
    { kind: "ask", actor, target, item },
    witnesses,
    false,
    { seq: world.eventSeq ?? 1 },
  );
const rivals = (world, id) =>
  world.motives.grievances[id].filter((g) => g.kind === "rival");

describe("a rival want", () => {
  it("is held against someone seen asking for the thing the watcher wants", () => {
    const world = station();
    ask(world, "moth", "vale", "oil", ["vale", "keeper"]);
    expect(rivals(world, "keeper")).toEqual([
      expect.objectContaining({
        other: "moth",
        kind: "rival",
        weight: 1,
        reason: "Pip wants what I want.",
      }),
    ]);
    expect(rivals(world, "moth")).toEqual([]);
    expect(resentment(world, "keeper", "moth")).toBe(1);
    expect(validMotives(world)).toBe(true);
  });

  it("comes from a real ask in play", () => {
    const world = station();
    world.items.oil.holder = "keeper";
    world.actors.keeper.want = null;
    const { action } = cardPlay(world, ["oil"]);
    expect(action).toMatchObject({ kind: "ask", item: "oil", target: "keeper" });
    const result = play(world, action, world.revision, "vale");
    expect(result.ok).toBe(true);
    expect(rivals(result.state, "moth")).toEqual([
      expect.objectContaining({ other: "vale", reason: "Vale wants what I want." }),
    ]);
    expect(rivals(result.state, "keeper")).toEqual([]);
    expect(validMotives(result.state)).toBe(true);
  });

  it("is not taken over another thing, or by a player", () => {
    const world = station();
    world.actors.keeper.want = { kind: "item", target: "lamp", since: 0, refusals: 0, lit: true };
    ask(world, "moth", "vale", "oil", ["vale", "keeper"]);
    expect(rivals(world, "keeper")).toEqual([]);
    world.actors.vale.want = { ...OIL };
    ask(world, "moth", "vale", "oil", ["vale"]);
    expect(world.motives.grievances.vale).toEqual([]);
  });

  it("keeps two residents chasing one thing from sharing a meal", () => {
    const world = station();
    world.items["greek-bread"].holder = "vale";
    expect(mealConflict(world, "vale", "greek-bread")).toBeNull();
    ask(world, "moth", "vale", "oil", ["vale", "keeper"]);
    expect(mealConflict(world, "vale", "greek-bread")?.slice().sort()).toEqual([
      "keeper",
      "moth",
    ]);
  });

  it("puts the resentment premium on trade between them", () => {
    const world = station();
    const ware = Object.keys(world.items).find(
      (id) => !["oil", "lamp", "cloth"].includes(id) && world.items[id].holder === "keeper",
    ) ?? "greek-figs";
    world.items[ware].holder = "keeper";
    const offers = Object.keys(world.items).filter((id) => {
      if (["oil", "lamp", "cloth", ware].includes(id)) return false;
      const holder = world.items[id].holder;
      world.items[id].holder = "moth";
      const ok = tradeDecision(world, "moth", id, ware).accepted;
      world.items[id].holder = holder;
      return ok;
    });
    expect(offers.length).toBeGreaterThan(0);
    ask(world, "moth", "vale", "oil", ["vale", "keeper"]);
    const refused = offers.filter((id) => {
      const holder = world.items[id].holder;
      world.items[id].holder = "moth";
      const ok = tradeDecision(world, "moth", id, ware).accepted;
      world.items[id].holder = holder;
      return !ok;
    });
    expect(refused.length).toBeGreaterThan(0);
  });
});

describe("a rivalry", () => {
  it("ends once its holder no longer wants the thing", () => {
    const world = station();
    ask(world, "moth", "vale", "oil", ["vale", "keeper"]);
    expect(resentment(world, "keeper", "moth")).toBe(1);
    world.actors.keeper.want = null;
    expect(resentment(world, "keeper", "moth")).toBe(0);
    recordReaction(world, { kind: "wait", actor: "vale" }, ["keeper"], false, { seq: 2 });
    expect(rivals(world, "keeper")[0].repaired).toBe(true);
    world.actors.keeper.want = { ...OIL };
    expect(resentment(world, "keeper", "moth")).toBe(0);
    expect(validMotives(world)).toBe(true);
  });
});

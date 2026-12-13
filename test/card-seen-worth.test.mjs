import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import {
  enableMotives,
  recordReaction,
  SEEN_TURNS,
  tradeDecision,
  validMotives,
  valueOf,
} from "../v2/card-game/motives.mjs";
import { cardPlay } from "../v2/card-game/cards.mjs";
import { play } from "../v2/card-game/rules.mjs";

// The keeper holds the Oil flask; Pip and the keeper share the station with
// Vale and trust Vale a little.
function station() {
  const world = enableMotives(createWorld());
  for (const id of ["keeper", "moth"]) {
    world.actors[id].place = "station";
    world.actors[id].trust.vale = 1;
  }
  world.actors.keeper.trust.moth = 1;
  return world;
}
const ask = (world, actor, witnesses) =>
  recordReaction(
    world,
    { kind: "ask", actor, target: "keeper", item: "oil" },
    witnesses,
    false,
    { seq: 1 },
  );

describe("a thing seen wanted", () => {
  it("is worth more to everyone here who watched someone they trust ask for it", () => {
    const world = station();
    const keeper = valueOf(world, "keeper", "oil");
    const pip = valueOf(world, "moth", "oil");
    const { action } = cardPlay(world, ["oil"]);
    expect(action.kind).toBe("ask");
    const result = play(world, action, world.revision, "vale");
    expect(result.ok).toBe(true);
    expect(valueOf(result.state, "keeper", "oil")).toBe(keeper + 2);
    expect(valueOf(result.state, "moth", "oil")).toBe(pip + 2);
    expect(result.state.motives.seen.vale).toBeUndefined();
    expect(validMotives(result.state)).toBe(true);
  });

  it("is not marked by a watcher who does not trust the asker", () => {
    const world = station();
    world.actors.moth.trust.vale = 0;
    const pip = valueOf(world, "moth", "oil");
    ask(world, "vale", ["keeper", "moth"]);
    expect(valueOf(world, "moth", "oil")).toBe(pip);
  });

  it("adds 2 for each wanter, up to 4, and lapses after a day", () => {
    const world = station();
    const keeper = valueOf(world, "keeper", "oil");
    ask(world, "vale", ["keeper"]);
    ask(world, "vale", ["keeper"]);
    expect(valueOf(world, "keeper", "oil")).toBe(keeper + 2);
    ask(world, "moth", ["keeper"]);
    expect(valueOf(world, "keeper", "oil")).toBe(keeper + 4);
    world.actors.keeper.trust["greek-antigone"] = 1;
    ask(world, "greek-antigone", ["keeper"]);
    expect(valueOf(world, "keeper", "oil")).toBe(keeper + 4);
    world.turn += SEEN_TURNS;
    expect(valueOf(world, "keeper", "oil")).toBe(keeper);
  });

  it("makes its holder refuse a trade it took before, once others want it", () => {
    const world = station();
    const keeper = valueOf(world, "keeper", "oil");
    const offer = Object.keys(world.items).find((id) => {
      if (["oil", "lamp", "cloth"].includes(id)) return false;
      const holder = world.items[id].holder;
      world.items[id].holder = "vale";
      const fits =
        tradeDecision(world, "vale", id, "oil").accepted &&
        valueOf(world, "keeper", id) < keeper + 4;
      if (!fits) world.items[id].holder = holder;
      return fits;
    });
    expect(offer).toBeTruthy();
    world.actors.keeper.trust["greek-antigone"] = 1;
    ask(world, "moth", ["keeper"]);
    ask(world, "greek-antigone", ["keeper"]);
    expect(tradeDecision(world, "vale", offer, "oil").accepted).toBe(false);
  });

  it("is not counted against the one bargaining for it", () => {
    const world = station();
    const offer = Object.keys(world.items).find((id) => {
      if (["oil", "lamp", "cloth"].includes(id)) return false;
      const holder = world.items[id].holder;
      world.items[id].holder = "vale";
      if (tradeDecision(world, "vale", id, "oil").accepted) return true;
      world.items[id].holder = holder;
      return false;
    });
    ask(world, "vale", ["keeper"]);
    ask(world, "vale", ["keeper"]);
    expect(tradeDecision(world, "vale", offer, "oil").accepted).toBe(true);
  });

  it("never marks a player", () => {
    const world = station();
    world.actors.vale.trust.moth = 1;
    recordReaction(
      world,
      { kind: "ask", actor: "moth", target: "keeper", item: "oil" },
      ["keeper", "vale"],
      false,
      { seq: 1 },
    );
    expect(world.motives.seen.vale).toBeUndefined();
    expect(world.motives.seen.keeper).toHaveLength(1);
  });
});

import { describe, expect, it } from "vitest";
import { itemCycleProblems, mountedItemCycleProblems } from "../v2/card-game/pack-items-schema.mjs";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { createWorld, encodeSave, decodeSave, play } from "../v2/card-game/world.mjs";
import { boxWant } from "../v2/card-game/world/boxes.mjs";
import { cardPlay, playLabel, playText } from "../v2/card-game/cards.mjs";
import { itemCopies } from "../v2/card-game/pack-registry.mjs";
import { useUp, usedUp } from "../v2/card-game/item-use.mjs";
import "./helpers/still-cast.mjs";

const OIL = "greek-oil-flask", OLIVES = "greek-agora-olives", HOME = packThings[OIL].home;
const box = { kind: "item", at: HOME, id: OIL };
function definition(by = "workshop", home = "workshop") {
  return {
    id: "test-workshop",
    places: { workshop: {}, elsewhere: {} },
    avatars: { maker: {} },
    choices: [],
    items: {
      raw: { holder: "workshop", home: "workshop" },
      made: { holder: home, home, startsUsed: true, locked: { by, consumes: ["raw"] } },
    },
  };
}
function world() {
  const world = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  useUp(world, OIL, packThings[OIL].holder);
  world.actors.vale.place = HOME;
  world.items[OLIVES].holder = "vale";
  return world;
}
function execute(state, action) {
  const result = play(state, action);
  expect(result.ok, result.error).toBe(true);
  return result.state;
}

describe("crafting at a place", () => {
  it("allows a place to make its own recipe and retains NPC makers", () => {
    expect(itemCycleProblems(definition())).toEqual([]);
    expect(itemCycleProblems(definition("maker"))).toEqual([]);
  });
  it("resolves mounted tools and raw stock without spending the tool", () => {
    const workshop = definition(), foreign = { id: "pasture", items: { wool: { home: "pasture" }, loom: {} } };
    workshop.items.made = { holder: "workshop", locked: { by: "maker", tool: "loom", consumes: ["wool"] } };
    const schema = () => itemCycleProblems(workshop, [], [], Object.keys(foreign.items));
    expect(schema()).toEqual([]);
    expect(mountedItemCycleProblems([workshop, foreign])).toEqual([]);
    delete foreign.items.wool.home;
    expect(mountedItemCycleProblems([workshop, foreign])).toHaveLength(1);
    workshop.items.made.locked.consumes = ["loom"];
    expect(schema()).not.toEqual([]);
  });

  it("lets a mounted item be the maker of a recipe, with homed mounted stock", () => {
    const workshop = definition(), foreign = { id: "pasture", items: { wool: { home: "pasture" }, loom: {} } };
    workshop.items.made = { holder: "workshop", locked: { by: "loom", consumes: ["wool"] } };
    const schema = () => itemCycleProblems(workshop, [], [], Object.keys(foreign.items));
    expect(schema()).toEqual([]);
    expect(mountedItemCycleProblems([workshop, foreign])).toEqual([]);
    delete foreign.items.wool.home;
    expect(mountedItemCycleProblems([workshop, foreign])).toHaveLength(1);
    expect(itemCycleProblems(workshop)).not.toEqual([]);
  });

  it("allows only renewable mounted Give supplies and movable mounted placements", () => {
    const pack = definition(), mounted = { id: "field", items: { straw: {} } };
    pack.choices = [{ id: "offer", effects: [{ kind: "retire_item", item: "straw" }] }];
    expect(mountedItemCycleProblems([pack, mounted])).toHaveLength(1);
    mounted.items.straw.home = "field";
    expect(mountedItemCycleProblems([pack, mounted])).toEqual([]);
    pack.choices[0].effects[0].kind = "place_item";
    mounted.items.straw.lifecycle = "fixed";
    expect(mountedItemCycleProblems([pack, mounted])).toHaveLength(1);
  });

  it("rejects a place recipe made away from its home or by an unknown maker", () => {
    expect(itemCycleProblems(definition("elsewhere"))).not.toEqual([]);
    expect(itemCycleProblems(definition("unknown"))).not.toEqual([]);
  });
  it("describes its locked output as laying the held stock at the place", () => {
    const state = world();
    expect(boxWant(state, box)).toMatchObject({
      kind: "place", target: HOME, step: { verb: "lay", items: [OLIVES] },
    });
  });
  it("keeps the place goal while its ingredient is still at its source", () => {
    const state = world();
    state.items[OLIVES].holder = HOME;
    state.usedUp.push(OLIVES);
    expect(boxWant(state, box)?.kind).toBe("place");
    expect(boxWant(state, box)?.step.verb).toBe("lay");
  });
  it.each([
    [OIL, OLIVES, "Olives", "Olive Press"],
    ["greek-wine-skin", "greek-grapes", "Grapes", "Wine Press"],
  ])("previews and completes %s with the ingredient and current place cards", (output, input, ingredient, press) => {
    const state = world(), home = packThings[output].home;
    state.actors.vale.place = home;
    state.items[input].holder = "vale";
    for (const id of itemCopies("greek-wine-skin")) useUp(state, id, packThings[id].holder);
    const before = encodeSave(state);
    const { action, hint } = cardPlay(state, [input, home]);
    expect(action).toMatchObject({ kind: "drop", item: input, target: home });
    expect(playLabel(action)).toBe("Press");
    expect(playText(action)).toContain(`presses ${ingredient} at ${press}`);
    expect(hint).toBe(playText(action));
    expect(encodeSave(state)).toBe(before);
    const made = execute(state, action);
    expect(usedUp(made, output)).toBe(false);
    expect(made.items[output].holder).toBe(home);
    expect(made.log.findLast((entry) => entry.verb === "craft")).toMatchObject({ actorId: "vale", itemId: output, consumedIds: [input] });
    expect(decodeSave(encodeSave(made))).toEqual(made);
  });
  it("keeps an ordinary Put down when Wine stock still exists", () => {
    const state = world(), input = "greek-grapes", home = packThings["greek-wine-skin"].home;
    state.actors.vale.place = home;
    state.items[input].holder = "vale";
    const { action } = cardPlay(state, [input, home]);
    expect(playLabel(action)).toBe("Put down");
    const after = execute(state, action);
    expect(usedUp(after, "greek-wine-skin")).toBe(false);
    expect(after.items["greek-wine-skin"]).toEqual(state.items["greek-wine-skin"]);
    expect(after.items[input].holder).toBe(home);
  });
  it("does not press the wrong ingredient or replace Oil already made", () => {
    const state = world();
    state.items["greek-grapes"].holder = "vale";
    expect(playLabel(cardPlay(state, ["greek-grapes", HOME]).action)).toBe("Put down");
    state.usedUp = state.usedUp.filter((id) => id !== OIL);
    expect(playLabel(cardPlay(state, [OLIVES, HOME]).action)).toBe("Put down");
  });
});

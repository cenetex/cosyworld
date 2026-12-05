import { afterEach, describe, expect, it } from "vitest";
import { itemCycleProblems } from "../v2/card-game/pack-items-schema.mjs";
import { packThings } from "../v2/card-game/pack-registry.mjs";
import { createWorld } from "../v2/card-game/world.mjs";
import { boxWant } from "../v2/card-game/world/boxes.mjs";

const OIL = "greek-acharnae-oil", OLIVES = "greek-acharnae-olives", HOME = "greek-acharnae";
const original = structuredClone(packThings[OIL]);
const box = { kind: "item", at: HOME, id: OIL };
afterEach(() => Object.assign(packThings[OIL], structuredClone(original)));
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
  packThings[OIL].locked = { by: HOME, consumes: ["greek-agora-olives"] };
  const world = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
  world.actors.vale.place = HOME;
  world.items[OLIVES].holder = "vale";
  return world;
}

describe("crafting at a place", () => {
  it("allows a place to make its own recipe and retains NPC makers", () => {
    expect(itemCycleProblems(definition())).toEqual([]);
    expect(itemCycleProblems(definition("maker"))).toEqual([]);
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
});

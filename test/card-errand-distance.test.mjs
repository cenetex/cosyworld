import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { packDefinitions } from "../v2/card-game/pack-registry.mjs";
import { errandOffenders, startPlace } from "./helpers/errand-distance.mjs";

const allow = JSON.parse(
  readFileSync(new URL("card-errand-distance.allow.json", import.meta.url), "utf8"),
);
const SEEDS = [1, 2, 3, 4];
const authored = (allowed) => {
  const found = { choices: new Map(), wants: new Map() };
  for (const seed of SEEDS) {
    const one = errandOffenders({
      packs: packDefinitions,
      world: createWorld({ seed }),
      allow: allowed,
    });
    for (const kind of ["choices", "wants"])
      for (const o of one[kind]) found[kind].set(JSON.stringify(o), o);
  }
  return { choices: [...found.choices.values()], wants: [...found.wants.values()] };
};
const lines = (list) =>
  list.map((o) => `${o.pack ?? o.actor} ${o.choice ?? "want"}: ${o.item} at ${o.at}`);

const world = {
  items: {
    key: { holder: "hall" },
    coin: { holder: "purse" },
    purse: { holder: "hall" },
    ring: { holder: "clerk" },
    seal: { holder: "vault" },
    button: { holder: "hall" },
  },
  actors: {
    clerk: { place: "hall", want: { kind: "item", target: "coin" } },
    guard: { place: "hall", want: { kind: "item", target: "seal" } },
    porter: { place: "vault", want: { kind: "place", target: "hall" } },
  },
};
const choice = (id, at, requires) => ({ id, at, requires });
const holding = (item) => ({ kind: "holding", item, role: "actor" });
const packs = [
  {
    id: "toy",
    choices: [
      choice("open-door", "hall", [{ kind: "flag", key: "x" }, holding("key")]),
      choice("pay", "hall", [{ kind: "any", conditions: [holding("coin"), holding("seal")] }]),
      choice("stamp", "hall", [holding("seal")]),
      choice("refuse", "hall", [{ kind: "not", condition: holding("key") }]),
      choice("sew", "hall", [holding("button")]),
      choice("wed", "hall", [holding("ring")]),
    ],
  },
];

describe("an ask and its object do not share a room", () => {
  it("follows nested holders to the room an item starts in", () => {
    expect(startPlace(world, "coin")).toBe("hall");
    expect(startPlace(world, "seal")).toBe("vault");
    expect(startPlace(world, "missing")).toBeNull();
  });

  it("reports a choice that asks for an item lying in its own room", () => {
    const found = errandOffenders({
      packs,
      world,
      allow: { choices: [{ at: "hall", itemPrefix: "butt", reason: "dressing" }] },
    });
    expect(found.choices).toEqual([
      { pack: "toy", choice: "open-door", at: "hall", item: "key" },
      { pack: "toy", choice: "pay", at: "hall", item: "coin" },
    ]);
  });

  it("reports an opening want for an item in the resident's own room", () => {
    expect(errandOffenders({ packs, world }).wants).toEqual([
      { actor: "clerk", at: "hall", item: "coin" },
    ]);
    expect(
      errandOffenders({
        packs,
        world,
        allow: { wants: [{ at: "hall", itemPrefix: "coin", reason: "kept" }] },
      }).wants,
    ).toEqual([]);
  });

  it("gives every allowed exception a reason and a use", () => {
    const open = authored();
    for (const kind of ["choices", "wants"])
      for (const entry of allow[kind]) {
        expect(entry.reason, JSON.stringify(entry)).toMatch(/\S{3,}/u);
        expect(
          open[kind].some((o) => o.at === entry.at && o.item.startsWith(entry.itemPrefix)),
          `unused exception ${JSON.stringify(entry)}`,
        ).toBe(true);
      }
  });

  it("holds in the authored worlds", () => {
    const found = authored(allow);
    expect(
      found.choices.length,
      `choices asking for an item in their own room:\n${lines(found.choices).join("\n")}`,
    ).toBeLessThanOrEqual(allow.pending.choices);
    expect(
      found.wants.length,
      `opening wants for an item in the resident's own room:\n${lines(found.wants).join("\n")}`,
    ).toBeLessThanOrEqual(allow.pending.wants);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";

// Synthetic stock exercises legacy NPC recipes after real Wine aliases merge.
vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const compiled = structuredClone((await importOriginal()).default);
  const pack = compiled.packs.find((entry) => entry.id === "greek-drama");
  const wine = pack.items["greek-wine-skin"];
  pack.items["greek-test-wine-stock"] = {
    type: "greek-wine-skin",
    name: "Test Wine stock",
    art: wine.art,
    tags: [...wine.tags],
    holder: "greek-acharnae",
    home: "greek-acharnae",
    startsUsed: true,
  };
  for (const id of ["greek-wine-skin", "greek-test-wine-stock"]) {
    pack.items[id].home = "greek-acharnae";
    pack.items[id].locked = {
      by: "greek-story-aristophanes-acharnians-first",
      consumes: ["greek-grapes"],
    };
  }
  return { default: compiled };
});

import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import {
  entityEnabled,
  itemCopies,
  packThings,
} from "../v2/card-game/pack-registry.mjs";
import { bringBack, useUp, usedUp } from "../v2/card-game/item-use.mjs";
import { act, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const WINE = "greek-wine-skin",
  COPY = "greek-test-wine-stock";
const GRAPES = "greek-grapes",
  HOME = "greek-acharnae";
const MAKER = "greek-story-aristophanes-acharnians-first";
const stocks = [WINE, COPY];
const originals = new Map(
  stocks.map((id) => [id, structuredClone(packThings[id].locked)]),
);
afterEach(() => {
  for (const [id, recipe] of originals)
    packThings[id].locked = structuredClone(recipe);
});
const live = (world) =>
  itemCopies(WINE).filter((id) => world.items[id] && entityEnabled(world, id));
const wait = (world) =>
  act(world, { kind: "wait", sleep: undefined, guards: undefined });
const sound = (world) => expect(decodeSave(encodeSave(world))).toEqual(world);

function fixture(stock) {
  const world = createWorld({
    seed: 61,
    packScopes: { "greek-drama": "full" },
  });
  world.crossings["pond-greek-harbor"].discovered = true;
  for (const item of Object.values(world.items))
    if (item.holder === "vale") item.holder = "pond";
  for (const id of live(world)) useUp(world, id, packThings[id].holder);
  if (stock) bringBack(world, stock, "vale");
  world.actors.vale.place = "pond";
  world.actors.vale.visited.push("pond");
  world.actors[MAKER].place = HOME;
  world.items[GRAPES].holder = MAKER;
  return reload(world);
}

describe("automatic crafting preserves the Wine consumption gate", () => {
  it.each(stocks)("Wait cannot replace unconsumed %s", (stock) => {
    let world = fixture(stock);
    for (let turn = 0; turn < 3; turn++) world = wait(reload(world));
    expect(live(world)).toEqual([stock]);
    expect(world.items[stock].holder).toBe("vale");
    expect(world.items[GRAPES].holder).toBe(MAKER);
    expect(usedUp(world, GRAPES)).toBe(false);
    sound(world);
  });

  it.each(stocks)(
    "consuming %s allows one replacement and preserves seeded Grapes returns",
    (stock) => {
      let world = act(fixture(stock), {
        kind: "eat",
        item: stock,
        target: null,
      });
      expect(live(world)).toEqual([COPY]);
      expect(world.items[COPY].holder).toBe(HOME);
      expect(packThings[GRAPES].returnsTo).toContain(
        world.items[GRAPES].holder,
      );
      sound(world);
      world.items[GRAPES].holder = MAKER;
      world = wait(reload(world));
      expect(live(world)).toEqual([COPY]);
      expect(world.items[GRAPES].holder).toBe(MAKER);
      expect(usedUp(world, WINE)).toBe(true);
      sound(world);
    },
  );

  it("keeps place recipes waiting for an explicit Drop", () => {
    for (const id of stocks) packThings[id].locked.by = HOME;
    let world = fixture(null);
    world.items[GRAPES].holder = HOME;
    world = wait(reload(world));
    expect(live(world)).toEqual([]);
    world.actors.vale.place = HOME;
    world.actors.vale.visited.push(HOME);
    world.items[GRAPES].holder = "vale";
    world = act(reload(world), { kind: "drop", item: GRAPES, target: HOME });
    expect(live(world)).toEqual([COPY]);
    expect(world.log.findLast((entry) => entry.verb === "craft")).toMatchObject(
      {
        actorId: "vale",
        itemId: COPY,
        locationId: HOME,
      },
    );
    sound(world);
  });
});

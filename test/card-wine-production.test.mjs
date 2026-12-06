import { describe, expect, it } from "vitest";
import { createWorld, decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import merged from "../v2/card-game/merged-items.json" with { type: "json" };
import {
  entityEnabled,
  itemCopies,
  packThings,
} from "../v2/card-game/pack-registry.mjs";
import { bringBack, useUp, usedUp } from "../v2/card-game/item-use.mjs";
import { wineProductionReady } from "../v2/card-game/wine-production.mjs";
import { act, reload } from "./helpers/play.mjs";
import "./helpers/still-cast.mjs";

const WINE = "greek-wine-skin";
const GRAPES = "greek-grapes",
  FIGS = "greek-figs",
  BREAD = "greek-bread";
const SHIPMASTER = "greek-shipmaster",
  PROVISIONS = "greek-provisions";
const HOME = packThings[WINE].home;
const stocks = [WINE];
const aliases = Object.entries(merged)
  .filter(([, to]) => to === WINE)
  .map(([old]) => old);
const liveWine = (world) =>
  itemCopies(WINE).filter((id) => world.items[id] && entityEnabled(world, id));
const sound = (world) => expect(decodeSave(encodeSave(world))).toEqual(world);

function fixture(stock = WINE, holder = "vale") {
  const world = createWorld({
    seed: 61,
    packScopes: { "greek-drama": "full" },
  });
  world.crossings["pond-greek-harbor"].discovered = true;
  for (const item of Object.values(world.items))
    if (item.holder === "vale") item.holder = "pond";
  for (const id of liveWine(world)) useUp(world, id, packThings[id].holder);
  if (stock) bringBack(world, stock, holder);
  world.actors.vale.place = HOME;
  world.actors.vale.visited.push(HOME);
  world.items[GRAPES].holder = "vale";
  return reload(world);
}
const press = (world) =>
  act(world, { kind: "drop", item: GRAPES, target: HOME });

describe("Wine is pressed after the previous stock is consumed", () => {
  it.each(stocks)("replaces drunk %s once, including after reload", (stock) => {
    let world = fixture(stock);
    expect(wineProductionReady(world)).toBe(false);
    world = act(world, { kind: "eat", item: stock, target: null });
    world = act(reload(world), {
      kind: "wait",
      sleep: undefined,
      guards: undefined,
    });
    expect(usedUp(world, stock)).toBe(true);
    expect(wineProductionReady(world)).toBe(true);
    expect(liveWine(world)).toEqual([]);
    world = press(reload(world));
    expect(liveWine(world)).toEqual([WINE]);
    expect(world.items[WINE].holder).toBe(HOME);
    expect(packThings[GRAPES].returnsTo).toContain(world.items[GRAPES].holder);
    expect(usedUp(world, WINE)).toBe(false);
    sound(world);
  });

  it.each(stocks)(
    "replaces %s consumed in actual Travel Provisions",
    (stock) => {
      let world = fixture(stock);
      world.actors.vale.place = "greek-harbor";
      world.actors[SHIPMASTER].place = "greek-harbor";
      bringBack(world, BREAD, SHIPMASTER);
      bringBack(world, FIGS, SHIPMASTER);
      world = act(reload(world), {
        kind: "give",
        item: stock,
        target: SHIPMASTER,
      });
      expect(
        world.log.findLast((entry) => entry.verb === "craft"),
      ).toMatchObject({
        itemId: PROVISIONS,
        consumedIds: expect.arrayContaining([stock, BREAD, FIGS]),
      });
      expect(usedUp(world, stock)).toBe(true);
      expect(wineProductionReady(world)).toBe(true);
      sound(world);
      // This fixture tests the recipes; road travel has separate coverage.
      world.actors.vale.place = HOME;
      world = press(reload(world));
      expect(liveWine(world)).toEqual([WINE]);
      sound(world);
    },
  );

  it.each(
    stocks.flatMap((stock) =>
      ["give", "drop", "trade"].map((kind) => [stock, kind]),
    ),
  )(
    "keeps %s in play after a %s, so pressing cannot replace it",
    (stock, kind) => {
      let world = fixture(stock);
      const guard = "greek-guard";
      if (kind !== "drop") world.actors[guard].place = HOME;
      const action =
        kind === "drop"
          ? { kind, item: stock, target: HOME }
          : kind === "give"
            ? { kind, item: stock, target: guard }
            : { kind, item: stock, receive: "greek-guards-spear" };
      world = act(reload(world), action);
      const holder = world.items[stock].holder;
      expect(holder).toBe(kind === "drop" ? HOME : guard);
      expect(wineProductionReady(world)).toBe(false);
      world = press(reload(world));
      expect(world.items[stock].holder).toBe(holder);
      expect(liveWine(world)).toEqual([stock]);
      expect(usedUp(world, GRAPES)).toBe(false);
      sound(world);
    },
  );

  it.each(stocks)("respects %s held elsewhere by another traveler", (stock) => {
    const world = press(fixture(stock, "mara"));
    expect(world.items[stock].holder).toBe("mara");
    expect(liveWine(world)).toEqual([stock]);
    expect(usedUp(world, GRAPES)).toBe(false);
    sound(world);
  });

  it.each(aliases)(
    "loads %s as the existing Wine and blocks another press",
    (old) => {
      const before = fixture(null);
      before.items[old] = { holder: "mara", history: ["Turn 0: taken."] };
      before.actors.mara.heldItem = old;
      const loaded = decodeSave(JSON.stringify(before));
      expect(loaded.items[old]).toBeUndefined();
      expect(loaded.items[WINE]).toEqual(before.items[old]);
      expect(loaded.actors.mara.heldItem).toBe(WINE);
      const world = press(loaded);
      expect(world.items[WINE].holder).toBe("mara");
      expect(liveWine(world)).toEqual([WINE]);
      expect(usedUp(world, GRAPES)).toBe(false);
      sound(world);
    },
  );

  it("folds duplicate aliases without changing the canonical Wine's own custody", () => {
    const before = fixture();
    for (const old of aliases)
      before.items[old] = { holder: "mara", history: ["Turn 0: taken."] };
    const world = press(decodeSave(JSON.stringify(before)));
    expect(world.items[WINE]).toEqual(before.items[WINE]);
    for (const old of aliases) expect(world.items[old]).toBeUndefined();
    expect(liveWine(world)).toEqual([WINE]);
    expect(usedUp(world, GRAPES)).toBe(false);
    sound(world);
  });

  it("has one canonical stock that waits used up for its press", () => {
    const world = fixture(null);
    expect(itemCopies(WINE)).toEqual([WINE]);
    for (const old of aliases) expect(packThings[old]).toBeUndefined();
    expect(usedUp(world, WINE)).toBe(true);
    expect(wineProductionReady(world)).toBe(true);
    expect(liveWine(press(world))).toEqual([WINE]);
  });

  it("preserves stock held by an absent shared traveler across replay and reload", () => {
    const created = dispatchShared({
      op: "create",
      save: encodeSave(fixture(WINE, "mara")),
    });
    expect(created.ok, created.error).toBe(true);
    const common = {
      actor: "vale",
      claimed: ["vale", "mara"],
      present: ["vale"],
    };
    const view = dispatchShared({
      ...common,
      op: "view",
      world: created.world,
    });
    const action = view.actions.find(
      (entry) => entry.kind === "drop" && entry.item === GRAPES,
    );
    expect(action).toBeDefined();
    const request = {
      ...common,
      op: "play",
      world: created.world,
      action: action.key,
    };
    const once = dispatchShared(request),
      twice = dispatchShared(request);
    expect(once.ok, once.error).toBe(true);
    expect(twice.world).toEqual(once.world);
    expect(once.events).toEqual(twice.events);
    expect(once.world.items[WINE].holder).toBe("mara");
    expect(usedUp(once.world, WINE)).toBe(false);
    expect(wineProductionReady(once.world)).toBe(false);
    sound(once.world);
  });

  it("lets another shared traveler press the replacement after a Drink", () => {
    const created = dispatchShared({
      op: "create",
      save: encodeSave(fixture()),
    });
    expect(created.ok, created.error).toBe(true);
    const before = created.world;
    before.actors.mara.place = HOME;
    before.actors.mara.visited.push(HOME);
    before.items[GRAPES].holder = "mara";
    const common = { claimed: ["vale", "mara"], present: ["vale", "mara"] };
    const play = (world, actor, kind, item) => {
      const view = dispatchShared({ ...common, op: "view", world, actor });
      const action = view.actions.find(
        (entry) => entry.kind === kind && entry.item === item && !entry.target,
      );
      const drop = view.actions.find(
        (entry) =>
          entry.kind === kind && entry.item === item && entry.target === HOME,
      );
      expect(action || drop).toBeDefined();
      const request = {
        ...common,
        op: "play",
        world,
        actor,
        action: (action || drop).key,
      };
      const result = dispatchShared(request);
      expect(result.ok, result.error).toBe(true);
      expect(dispatchShared(request).world).toEqual(result.world);
      return result.world;
    };
    let world = play(created.world, "vale", "eat", WINE);
    expect(usedUp(world, WINE)).toBe(true);
    expect(wineProductionReady(world)).toBe(true);
    world = play(reload(world), "mara", "drop", GRAPES);
    expect(liveWine(world)).toEqual([WINE]);
    expect(world.items[WINE].holder).toBe(HOME);
    sound(world);
  });
});

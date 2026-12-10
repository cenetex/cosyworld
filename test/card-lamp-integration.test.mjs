import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  exits,
  holdChoice,
  legalActions,
} from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { act, reload } from "./helpers/play.mjs";

const context = { actor: "vale", claimed: ["vale"], present: ["vale"] };
function hold(world, item) {
  holdChoice(world, "vale", { item, revision: world.revision });
  return world;
}
const lampInHand = () => act(createWorld(), { kind: "take", item: "lamp" });

describe("three-room lamp authority", () => {
  it("opens the opening mirror by stowing and anchors the attic only on leaving", () => {
    const world = createWorld({ opening: true });
    expect(world.items.lamp).toMatchObject({ holder: "vale", lit: true });
    expect(exits(world, "attic", "vale")).not.toContain("pond");
    const shared = dispatchShared({
      ...context,
      op: "hold",
      world,
      choice: { item: null, revision: world.revision },
    });
    hold(world, null);
    expect(world.locations.attic.anchored).toBe(false);
    expect(world.items.lamp.lit).toBe(false);
    expect(exits(world, "attic", "vale")).toContain("pond");
    expect(shared.world.items.lamp).toEqual(world.items.lamp);
    expect(shared.world.locations.attic).toEqual(world.locations.attic);
  });
  it.each([
    { fuelRooms: -1 },
    { fuelRooms: 4 },
    { fuelVisit: 1 },
    { fuelPlace: "" },
  ])("rejects malformed persisted room fuel %j", (damage) => {
    const world = createWorld();
    Object.assign(world.items.lamp, damage);
    expect(() => decodeSave(JSON.stringify(world))).toThrow();
    expect(() =>
      dispatchShared({
        ...context,
        op: "upgrade",
        world,
        from: "full-card-world/129",
        to: "full-card-world/130",
      }),
    ).toThrow();
  });
  it.each([["station", false], ["pond", true]])("records a newly held lamp's light at %s", (place, lit) => {
    let world = lampInHand();
    if (place === "pond") world = act(world, { kind: "move", target: place });
    world.actors.moth.place = place;
    hold(world, null);
    expect(world.actors.moth.heldItem).toBe("cloth");
    world = act(world, { kind: "give", item: "lamp", target: "moth" });
    expect(world.actors.moth.heldItem).toBe("lamp");
    expect(world.items.lamp.lit).toBe(lit);
    const event = world.log.findLast(
      (e) => e.verb === "give" && e.itemId === "lamp",
    );
    expect(event.light).toBe(lit);
    expect(event.items.find((item) => item.id === "lamp")).toMatchObject({
      holder: "moth",
      lit,
    });
    const receipt = world.log.findLast(
      (e) => e.verb === "want_met" && e.actorId === "moth",
    );
    if (lit) expect(receipt).toMatchObject({ turn: event.turn, light: true });
    else expect(receipt).toBeUndefined();
  });
  it("saves oil at the Station and spends one room of fuel on each Pond visit", () => {
    expect(createWorld().items.lamp).toMatchObject({
      holder: "station",
      fuelRooms: 3,
      lit: false,
    });
    let world = lampInHand();
    for (const [target, fuelRooms, lit] of [
      ["pond", 2, true],
      ["station", 2, false],
      ["pond", 1, true],
      ["station", 1, false],
      ["pond", 0, false],
    ]) {
      hold(world, target === "station" ? null : "lamp");
      world = act(world, { kind: "move", target });
      expect(world.items.lamp).toMatchObject({
        fuelRooms,
        fuel: fuelRooms * 4,
        lit,
        fuelPlace: target,
      });
    }
    const arrival = world.log.findLast(
      (e) => e.verb === "move" && e.actorId === "vale",
    );
    expect(arrival.light).toBe(false);
    expect(arrival.items.find((item) => item.id === "lamp")).toMatchObject({
      fuelRooms: 0,
      lit: false,
    });
    expect(
      legalActions(world).some((a) => ["light", "snuff"].includes(a.kind)),
    ).toBe(false);
  });
  it("keeps fuel during same-room turns and stows without changing custody", () => {
    let world = act(lampInHand(), { kind: "move", target: "pond" });
    for (let i = 0; i < 3; i++) world = act(world, "wait");
    expect(world.items.lamp.fuelRooms).toBe(2);
    hold(world, null);
    expect(world.items.lamp).toMatchObject({
      holder: "vale",
      fuelRooms: 2,
      lit: false,
    });
    world = reload(world);
    expect(world.actors.vale.heldItem).toBeNull();
    expect(world.items.lamp.lit).toBe(false);
    hold(world, "lamp");
    expect(world.items.lamp).toMatchObject({ fuelRooms: 2, lit: true });
  });
  it("charges the first light at the Pond after the doused attic-mirror crossing", () => {
    let world = hold(createWorld({ opening: true }), null);
    world = act(world, { kind: "move", target: "pond" });
    expect(world.items.lamp).toMatchObject({
      fuelRooms: 3,
      lit: false,
      fuelVisit: false,
    });
    const shared = dispatchShared({
      ...context,
      op: "hold",
      world,
      choice: { item: "lamp", revision: world.revision },
    });
    const local = hold(structuredClone(world), "lamp");
    expect(shared.world.items.lamp).toEqual(local.items.lamp);
    expect(shared.world.items.lamp).toMatchObject({ fuelRooms: 2, lit: true });
    expect(shared.world.turn).toBe(world.turn);
    expect(shared.world.log).toEqual(world.log);
    expect(() =>
      dispatchShared({
        ...context,
        op: "hold",
        world: shared.world,
        choice: { item: null, revision: world.revision },
      }),
    ).toThrow();
  });
  it("keeps a dropped lamp lit without another room charge", () => {
    let world = act(lampInHand(), { kind: "move", target: "pond" });
    // Keep collectors away so this test observes placement rather than an NPC take.
    world.actors.moth.place = world.actors.keeper.place = "attic";
    world = act(world, { kind: "drop", item: "lamp" });
    expect(world.items.lamp).toMatchObject({
      holder: "pond",
      fuelRooms: 2,
      lit: true,
    });
    world = act(world, { kind: "take", item: "lamp" });
    expect(world.items.lamp).toMatchObject({
      holder: "vale",
      fuelRooms: 2,
      lit: true,
    });
  });
  it("refills an exhausted lamp and spends the oil", () => {
    let world = lampInHand();
    for (const target of ["pond", "station", "pond", "station", "pond", "station"]) {
      hold(world, target === "station" ? null : "lamp");
      world = act(world, { kind: "move", target });
    }
    expect(world.items.lamp).toMatchObject({ fuelRooms: 0, lit: false });
    // Put the authored flask within reach; the actual take must perform refill.
    world.items.oil.holder = "station";
    world = act(world, { kind: "take", item: "oil" });
    expect(world.items.lamp).toMatchObject({
      fuelRooms: 3,
      fuel: 12,
      fuelPlace: "station",
    });
    expect(world.items.oil.holder).toBe("station");
    expect(world.log.findLast((e) => e.verb === "refuel")).toMatchObject({
      actorId: "vale",
      itemId: "oil",
      targetId: "lamp",
    });
    hold(world, "lamp");
    expect(world.items.lamp).toMatchObject({ fuelRooms: 3, lit: false });
  });
});

describe("saved room fuel is validated before settlement", () => {
  it.each([
    { fuelPlace: "nonexistent" },
    { fuel: 99 },
    { fuel: -1 },
    { fuelRooms: 1, fuel: 12 },
    { fuelPlace: undefined },
  ])("rejects forged metadata on local/shared import: %j", (fields) => {
    const world = createWorld();
    Object.assign(world.items.lamp, fields);
    const save = JSON.stringify(world);
    expect(() => decodeSave(save)).toThrow(/lamp room fuel/);
    expect(() => dispatchShared({ op: "create", save })).toThrow(
      /lamp room fuel/,
    );
  });
});

describe("saved lamp lit type", () => {
  const dispatch = dispatchShared;
  it.each(["invalid", 0, null, [], {}, undefined])(
    "rejects malformed current lit %j",
    (lit) => {
      const world = createWorld();
      world.items.lamp.lit = lit;
      const save = JSON.stringify(world);
      expect(() => decodeSave(save)).toThrow(/lamp room fuel/);
      expect(() => dispatch({ op: "create", save })).toThrow(/lamp room fuel/);
      expect(() =>
        dispatch({
          op: "upgrade",
          world: JSON.parse(save),
          from: "full-card-world/128",
        }),
      ).toThrow(/lamp room fuel/);
    },
  );
  it.each([true, false, undefined])(
    "loads legacy lit %j and settles the lamp at the lit Station",
    (lit) => {
      const old = createWorld();
      for (const key of ["fuelRooms", "fuelPlace", "fuelVisit"])
        delete old.items.lamp[key];
      old.items.lamp.lit = lit;
      const save = JSON.stringify(old);
      const loaded = dispatch({ op: "create", save }).world;
      expect(loaded.items.lamp).toMatchObject({
        holder: "station",
        fuelRooms: 3,
        fuel: 12,
        lit: false,
      });
      expect(loaded.log).toEqual(old.log);
      expect(decodeSave(save).items.lamp).toEqual(loaded.items.lamp);
      expect(
        dispatch({
          op: "upgrade",
          world: JSON.parse(save),
          from: "full-card-world/128",
        }).world.items.lamp,
      ).toEqual(loaded.items.lamp);
      old.items.lamp.lit = "invalid";
      const invalid = JSON.stringify(old);
      expect(() => decodeSave(invalid)).toThrow(/lamp room fuel/);
      expect(() => dispatch({ op: "create", save: invalid })).toThrow(
        /lamp room fuel/,
      );
      expect(() =>
        dispatch({
          op: "upgrade",
          world: JSON.parse(invalid),
          from: "full-card-world/128",
        }),
      ).toThrow(/lamp room fuel/);
    },
  );
});

import "./helpers/no-dwell.mjs";
import { describe, expect, it, vi } from "vitest";

vi.mock("../v2/card-game/packs.json", async (importOriginal) => {
  const compiled = structuredClone((await importOriginal()).default);
  const greek = compiled.packs.find((p) => p.id === "greek-drama");
  greek.items["greek-oil-flask"].refuels = "lamp";
  greek.items["greek-test-oil"] = {
    name: "Test Oil",
    text: "A jar of oil for the test.",
    persona: "Describe the object, its actual holder, and recorded use.",
    holder: "greek-well",
    art: "assets/greek-drama/oil-lekythos.png",
    home: "greek-well",
    regrow: "dawn",
    refuels: "lamp",
  };
  greek.release.items.push("greek-test-oil");
  return { default: compiled };
});

import {
  createWorld,
  holdChoice,
  legalActions,
  play,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { usedUp } from "../v2/card-game/item-use.mjs";
import { fuelItems } from "../v2/card-game/lamp-refuel.mjs";
import { lampDry } from "../v2/card-game/lamp-state.mjs";
import {
  hub,
  neverBack,
  packDefinition,
  packDefinitions,
} from "../v2/card-game/pack-registry.mjs";
import { packProblems } from "../v2/card-game/pack-schema.mjs";
import { shining } from "../v2/card-game/world/items.mjs";
import { questing } from "./helpers/first-quest.mjs";
import { act, reload, seeded } from "./helpers/play.mjs";

const dry = { fuel: 0, fuelRooms: 0, lit: false };
function dryLamp(place = "station") {
  const s = questing(createWorld());
  s.actors.vale.place = place;
  s.items.lamp.holder = "vale";
  Object.assign(s.items.lamp, dry, { fuelPlace: place });
  return s;
}
const refuels = (s) => s.log.filter((e) => e.verb === "refuel");

describe("lamp oil is spent", () => {
  it("names every fuel from data", () => {
    expect(fuelItems).toEqual(["oil", "greek-oil-flask", "greek-test-oil"]);
  });

  it("gives the hub flask one refill and never a second", () => {
    let s = dryLamp();
    s.items.oil.holder = "station";
    s = act(s, { kind: "take", item: "oil" });
    expect(lampDry(s)).toBe(false);
    expect(s.items.lamp).toMatchObject({ fuel: 12, fuelRooms: 3 });
    expect(usedUp(s, "oil")).toBe(true);
    expect(neverBack(s, "oil")).toBe(true);
    const [entry] = refuels(s);
    expect(entry.text).toBe(
      "Vale empties the Oil flask into the dry Lamp. The Lamp is full.",
    );
    expect(entry).not.toHaveProperty("returnLocationId");
    expect(reload(s)).toEqual(s);

    Object.assign(s.items.lamp, dry);
    for (const target of ["pond", "station", "pond", "station"])
      s = act(s, { kind: "move", target });
    expect(lampDry(s)).toBe(true);
    expect(shining(s)).toBe(false);
    expect(refuels(s)).toHaveLength(1);
    expect(
      legalActions(s).some((a) => [a.item, a.receive].includes("oil")),
    ).toBe(false);
  });

  it("spends the flask chosen as the held item", () => {
    const s = dryLamp();
    s.items.oil.holder = "vale";
    s.actors.vale.heldItem = "oil";
    const next = act(s, "wait");
    expect(usedUp(next, "oil")).toBe(true);
    expect(next.items.lamp.fuelRooms).toBe(3);
    expect(next.actors.vale.heldItem).not.toBe("oil");
    expect(reload(next)).toEqual(next);
  });

  it("keeps the one refill of a save whose flask stood full at the station", () => {
    const old = dryLamp("pond");
    Object.assign(old.items.lamp, { fuel: 12, fuelRooms: 3 });
    old.items.oil.holder = "station";
    old.items.oil.history = [
      "Turn 3: Vale empties the Oil flask into the dry Lamp. The Lamp is full. Back at Station, the Oil flask stands full again.",
    ];
    let s = reload(old);
    expect(usedUp(s, "oil")).toBe(false);
    expect(s.items.oil.holder).toBe("station");
    Object.assign(s.items.lamp, dry);
    s = act(s, { kind: "move", target: "station" });
    s = act(s, { kind: "take", item: "oil" });
    expect(s.items.lamp.fuelRooms).toBe(3);
    expect(usedUp(s, "oil")).toBe(true);
    expect(reload(s)).toEqual(s);
  });

  it("stays a valid world through long play after the flask is gone", () => {
    let s = dryLamp();
    s.items.oil.holder = "station";
    s = act(s, { kind: "take", item: "oil" });
    const pick = seeded(7);
    for (let i = 0; i < 120; i++) {
      const actions = legalActions(s);
      if (!actions.length) break;
      const result = play(s, actions[pick(actions.length)], s.revision);
      if (result.ok) s = result.state;
    }
    validateWorld(s);
    expect(refuels(s).length).toBeLessThanOrEqual(1);
    expect(reload(s)).toEqual(s);
  });
});

describe("a pack item that refuels the lamp", () => {
  function atGreece(place, item) {
    const s = dryLamp();
    s.crossings["pond-greek-harbor"].discovered = true;
    s.actors.vale.place = place;
    s.actors.vale.visited.push("pond", place);
    s.items.lamp.fuelPlace = place;
    s.items[item].holder = place;
    return s;
  }

  it("fills the dry lamp and is made available again at its home", () => {
    let s = atGreece("greek-courtyard", "greek-oil-flask");
    s = act(s, { kind: "take", item: "greek-oil-flask" });
    expect(s.items.lamp).toMatchObject({ fuel: 12, fuelRooms: 3 });
    expect(refuels(s)[0]).toMatchObject({
      actorId: "vale",
      itemId: "greek-oil-flask",
      targetId: "lamp",
      text: "Vale empties the Olive Oil into the dry Lamp. The Lamp is full.",
    });
    expect(s.items["greek-oil-flask"].holder).toBe("greek-colonus");
    expect(usedUp(s, "greek-oil-flask")).toBe(false);
    expect(reload(s)).toEqual(s);
  });

  it("stays used up until its own cycle brings it back", () => {
    let s = atGreece("greek-well", "greek-test-oil");
    s = act(s, { kind: "take", item: "greek-test-oil" });
    expect(s.items.lamp.fuelRooms).toBe(3);
    expect(usedUp(s, "greek-test-oil")).toBe(true);
    expect(neverBack(s, "greek-test-oil")).toBe(false);
    expect(s.items["greek-test-oil"].holder).toBe("greek-well");
    expect(usedUp(s, "oil")).toBe(false);
    expect(reload(s)).toEqual(s);
  });

  it("does not pour into a lamp that still has oil", () => {
    const s = atGreece("greek-courtyard", "greek-oil-flask");
    Object.assign(s.items.lamp, { fuel: 4, fuelRooms: 1 });
    s.items["greek-oil-flask"].holder = "vale";
    holdChoice(s, "vale", { item: "greek-oil-flask", revision: s.revision });
    expect(refuels(s)).toEqual([]);
    expect(s.items["greek-oil-flask"].holder).toBe("vale");
  });

  it("is checked by the pack schema", () => {
    const problems = (change) => {
      const pack = structuredClone(packDefinition("greek-drama"));
      change(pack.items["greek-test-oil"]);
      const places = packDefinitions.flatMap((d) => Object.keys(d.places));
      return packProblems(pack, hub, places).join(" ");
    };
    expect(problems(() => {})).toBe("");
    expect(problems((i) => (i.refuels = "bell"))).toMatch(/greek-test-oil refuels/);
    expect(
      problems((i) => {
        delete i.home;
        delete i.regrow;
      }),
    ).toMatch(/greek-test-oil refuels/);
  });
});

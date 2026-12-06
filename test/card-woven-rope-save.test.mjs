import { describe, expect, it } from "vitest";
import { decodeSave, encodeSave } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { holdQuest, newWant } from "../v2/card-game/want.mjs";
import { sharedEngine } from "./fixtures/shared-engine.mjs";

const hauling = "greek-story-aristophanes-peace-object", rope = "willows-rope";
const paddle = "willows-paddle", camp = "willows-camp", bank = "willows-bank";
function old(version = 340) {
  const engine = sharedEngine(version);
  return JSON.parse(engine.cardShared(JSON.stringify({ op: "create", seed: 7 }))).world;
}
const upgrades = (s) => {
  const save = JSON.stringify(s);
  return [decodeSave(save), dispatchShared({ op: "create", save }).world];
};

describe("the two former ropes in an older world", () => {
  it.each([339, 340])("upgrades an actual two-rope shared world from rules %i", (version) => {
    const world = old(version);
    expect(world.items[hauling].holder).toBe("greek-piraeus-pilot");
    expect(world.items[rope].holder).toBe("willows-swede");
    const shared = dispatchShared({ op: "upgrade", from: `full-card-world/${version}`, world }).world;
    for (const next of [shared, ...upgrades(world)]) {
      expect(next.items[hauling]).toBeUndefined();
      expect(next.items[rope].holder).toBe(camp);
      expect(next.usedUp).toContain(paddle);
      expect(decodeSave(encodeSave(next)).items[rope]).toEqual(next.items[rope]);
    }
  });

  it("keeps an old paddle release and the player's Greek rope, including their quest and selection", () => {
    const s = old();
    s.items[rope] = { holder: bank, history: ["Laid on the bank."] };
    s.items[hauling] = { holder: "vale", history: ["Received at Piraeus."] };
    s.actors.vale.heldItem = hauling;
    holdQuest(s, "vale", newWant("item", hauling, s.turn), "quest:from:keeper");
    for (const next of upgrades(s)) {
      expect(next.items[rope]).toEqual(s.items[hauling]);
      expect(next.actors.vale.heldItem).toBe(rope);
      expect(next.actors.vale.want.target).toBe(rope);
      expect(next.usedUp).not.toContain(paddle);
      expect(next.usedUp).not.toContain(rope);
    }
  });

  it("keeps an island rope carried by a player when both old ropes were moved", () => {
    const s = old();
    s.items[rope] = { holder: "vale", history: ["Taken from camp."] };
    s.items[hauling] = { holder: "greek-divine-heights", history: ["Left for the farmers."] };
    for (const next of upgrades(s)) expect(next.items[rope]).toEqual(s.items[rope]);
  });

  it("lets the Swede reweave an old sacrificed rope without issuing a free replacement", () => {
    const s = old();
    s.items[rope].holder = camp;
    s.usedUp = [...s.usedUp, rope].sort();
    s.gone = [rope];
    for (const next of upgrades(s)) {
      expect(next.usedUp).toContain(rope);
      expect(next.gone ?? []).not.toContain(rope);
      expect(next.items[rope].holder).toBe(camp);
    }
  });

  it("does not charge again for an old paddle that was already taken", () => {
    const s = old();
    s.items[paddle] = { holder: "vale", history: ["Taken from the bank."] };
    for (const next of upgrades(s)) {
      expect(next.items[paddle]).toEqual(s.items[paddle]);
      expect(next.usedUp).not.toContain(paddle);
      expect(next.items[rope].holder).toBe(camp);
      expect(next.usedUp).not.toContain(rope);
    }
  });
});

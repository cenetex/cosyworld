import { describe, expect, it } from "vitest";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { createWorld, decodeSave, legalActions } from "../v2/card-game/world.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";

const PACK = "greek-drama";
const OIL = "greek-oil-flask";
const NEW = [
  "greek-olives",
  "greek-grapes",
  "greek-wool",
  "greek-press",
  "greek-loom",
  "greek-cloth",
];

// A save written before the chains: none of their cards exist, and a spent
// flask of Oil had gone straight back to Colonus.
function before(world, { oilWaits = false } = {}) {
  const old = structuredClone(world);
  old.packs[PACK].revision = 49;
  for (const id of NEW) {
    delete old.items[id];
    delete old.memories?.[id];
  }
  old.usedUp = old.usedUp.filter((id) => !NEW.includes(id));
  if (oilWaits) {
    old.usedUp = old.usedUp.filter((id) => id !== OIL);
    old.items[OIL].holder = "greek-colonus";
  }
  return JSON.stringify(old);
}

describe("saves from before the production chains", () => {
  it("is one revision on", () => {
    expect(packDefinition(PACK).revision).toBe(50);
  });

  it("loads a fresh world and sets the new cards where they start", () => {
    const save = before(createWorld());
    const shared = dispatchShared({ op: "create", save });
    expect(shared.ok, shared.error).toBe(true);
    for (const world of [decodeSave(save), shared.world]) {
      expect(world.packs[PACK].revision).toBe(50);
      expect(world.items["greek-press"].holder).toBe("greek-attic-farm");
      expect(world.items["greek-loom"].holder).toBe("greek-thetis");
      expect(world.items["greek-olives"].holder).toBe("greek-colonus");
      expect(world.usedUp).toContain("greek-cloth");
      for (const id of ["greek-press", "greek-loom", "greek-olives", "greek-grapes", "greek-wool"])
        expect(world.usedUp).not.toContain(id);
      expect(world.items[OIL].holder).toBe("greek-courtyard");
      expect(world.items["greek-wine-skin"].holder).toBe("greek-gate");
    }
  });

  it("keeps a finished burial and the Oil that waited at Colonus", () => {
    const { buried } = funeralJourney();
    const save = before(buried, { oilWaits: true });
    const shared = dispatchShared({ op: "create", save });
    expect(shared.ok, shared.error).toBe(true);
    for (const world of [decodeSave(save), shared.world]) {
      const state = world.packs[PACK];
      expect(state.flags["greek-burial-performed"]).toBe(true);
      for (const id of ["greek-anoint-polynices", "greek-shroud-polynices", "greek-bury-polynices"])
        expect(state.receipts[id]).toBe(buried.packs[PACK].receipts[id]);
      expect(world.items[OIL].holder).toBe("greek-colonus");
      expect(world.usedUp).not.toContain(OIL);
      expect(legalActions(world).length).toBeGreaterThan(0);
    }
  });
});

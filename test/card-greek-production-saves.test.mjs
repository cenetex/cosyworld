import { describe, expect, it } from "vitest";
import { packDefinition } from "../v2/card-game/pack-registry.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import {
  createWorld,
  decodeSave,
  encodeSave,
  legalActions,
  validateWorld,
} from "../v2/card-game/world.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";

const PACK = "greek-drama";
const NEW = ["greek-grapes", "greek-press", "greek-loom", "greek-acharnae-wine"];
const OIL = "greek-acharnae-oil";
const LINEN = "greek-trachis-linen";

function before(world, edit = () => {}) {
  const old = structuredClone(world);
  old.packs[PACK].revision = 59;
  for (const id of NEW) {
    delete old.items[id];
    delete old.memories?.[id];
  }
  for (const id of ["greek-wine-press", "greek-olive-press"])
    delete old.memories?.[id];
  old.usedUp = old.usedUp.filter((id) => !NEW.includes(id));
  edit(old);
  return JSON.stringify(old);
}
const loaded = (save) => {
  const shared = dispatchShared({ op: "create", save });
  expect(shared.ok, shared.error).toBe(true);
  return [decodeSave(save), shared.world];
};
const sound = (world) => {
  expect(() => validateWorld(world)).not.toThrow();
  expect(decodeSave(encodeSave(world))).toEqual(world);
  expect(legalActions(world).length).toBeGreaterThan(0);
};

describe("saves from main before the press and loom", () => {
  it("includes the press and loom revision", () => {
    expect(packDefinition(PACK).revision).toBeGreaterThanOrEqual(60);
  });

  it("loads a fresh world and sets the new cards where they start", () => {
    for (const world of loaded(before(createWorld()))) {
      expect(world.packs[PACK].revision).toBe(packDefinition(PACK).revision);
      expect(world.items["greek-press"]).toBeUndefined();
      for (const id of ["greek-wine-press", "greek-olive-press"])
        expect(world.memories[id]).toBeDefined();
      expect(world.items["greek-loom"].holder).toBe("greek-trachis");
      expect(world.items["greek-grapes"].holder).toBe("greek-attic-farm");
      for (const id of ["greek-acharnae-wine", OIL, LINEN])
        expect(world.usedUp).toContain(id);
      for (const id of ["greek-loom", "greek-grapes"])
        expect(world.usedUp).not.toContain(id);
      expect(world.items["greek-acharnae-wine"].holder).toBe("greek-wine-press");
      expect(world.items[OIL].holder).toBe("greek-olive-press");
      sound(world);
    }
  });

  it("keeps Oil and Linen already made, in hand or at their maker", () => {
    const save = before(createWorld(), (old) => {
      old.usedUp = old.usedUp.filter((id) => ![OIL, LINEN].includes(id));
      old.items[OIL] = { holder: "vale", history: ["Turn 3: Vale took it."] };
      old.items[LINEN] = { holder: "greek-trachis", history: [] };
    });
    for (const world of loaded(save)) {
      expect(world.items[OIL].holder).toBe("vale");
      expect(world.items[LINEN].holder).toBe("greek-trachis");
      expect(world.usedUp).not.toContain(OIL);
      expect(world.usedUp).not.toContain(LINEN);
      sound(world);
    }
  });

  it("keeps a finished burial and its receipts", () => {
    const { buried } = funeralJourney();
    for (const world of loaded(before(buried))) {
      const state = world.packs[PACK];
      expect(state.flags["greek-burial-performed"]).toBe(true);
      for (const id of ["greek-anoint-polynices", "greek-shroud-polynices", "greek-bury-polynices"])
        expect(state.receipts[id]).toBe(buried.packs[PACK].receipts[id]);
      sound(world);
    }
  });
});

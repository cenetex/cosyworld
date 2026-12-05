import { describe, expect, it } from "vitest";
import { createWorld, decodeSave } from "../v2/card-game/world.mjs";

describe("a save whose place records name a moved item", () => {
  it("loads and keeps only the records that still hold", () => {
    const s = createWorld({ seed: 3 });
    s.placeMet = { station: ["elysium-wayfinder"] };
    s.placeCard = {
      pond: "ratiradio-station-key",
      "willows-landing": "willows-rope",
      "forest-cottage": "forest-button-tavi",
    };
    const loaded = decodeSave(JSON.stringify(s));
    expect(loaded.placeMet).toBeUndefined();
    expect(loaded.placeCard).toEqual({ "forest-cottage": "forest-button-tavi" });
  });
});

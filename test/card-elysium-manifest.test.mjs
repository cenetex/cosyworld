import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import encounters from "../v2/card-game/elysium-encounters.json" with { type: "json" };
import {
  ELYSIUM_MODEL_IDS,
  elysiumModelToken,
} from "../v2/card-game/elysium-models.mjs";

const pack = JSON.parse(
  readFileSync(
    new URL("../v2/content/elysium/card-world.json", import.meta.url),
    "utf8",
  ),
);

describe("Elysium Void encounter manifest", () => {
  it("matches the JS resident roster and token naming in order", () => {
    expect(encounters.map((entry) => entry.id)).toEqual(ELYSIUM_MODEL_IDS);
    for (const entry of encounters) {
      expect(entry.token).toBe(elysiumModelToken(entry.id));
      expect(entry.model).toMatch(/^[^/\s]+\/[^/\s]+$/u);
      expect(entry.setting.trim().length).toBeGreaterThan(0);
    }
  });

  it("agrees with the Elysium pack places, residents, and tokens", () => {
    const seenRooms = new Set();
    const seenTokens = new Set();
    for (const entry of encounters) {
      expect(pack.places[entry.room]).toBeDefined();
      expect(pack.avatars[entry.id]).toBeDefined();
      expect(pack.avatars[entry.id].home).toBe(entry.room);
      expect(pack.items[entry.token]).toBeDefined();
      expect(seenRooms.has(entry.room)).toBe(false);
      expect(seenTokens.has(entry.token)).toBe(false);
      seenRooms.add(entry.room);
      seenTokens.add(entry.token);
    }
  });
});

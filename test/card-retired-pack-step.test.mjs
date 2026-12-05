import { describe, expect, it } from "vitest";
import { createWorld, decodeSave } from "../v2/card-game/world.mjs";

describe("a save from an earlier pack revision", () => {
  it("drops a step the pack no longer has, and the flag only it set", () => {
    const s = createWorld({ seed: 3 });
    const willows = s.packs.willows;
    willows.revision -= 1;
    willows.receipts["willows-hook-paddle"] = s.turn;
    willows.flags["willows-paddle-hooked"] = true;
    const loaded = decodeSave(JSON.stringify(s)).packs.willows;
    expect(loaded.receipts).not.toHaveProperty("willows-hook-paddle");
    expect(loaded.flags).not.toHaveProperty("willows-paddle-hooked");
  });
});

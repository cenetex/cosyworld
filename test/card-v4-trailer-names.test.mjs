import { expect, it } from "vitest";
import { createWorld } from "../v2/card-game/world.mjs";
import { metAway } from "../v2/card-game/cards.mjs";
import { coveredTextReader } from "../v2/card-game/speech-knowledge.mjs";

it("starts a sentence with a capital when a hidden name opened it", () => {
  const s = createWorld(), shown = new Set(["vale"]);
  const read = coveredTextReader(s, (id) => !shown.has(id));
  expect(read("Nobody goes out. Lamp light is the king's order.")).toBe("Nobody goes out. Something light is the king's order.");
  expect(read("Vale took the Lamp.")).toBe("Vale took something.");
});

it("keeps the name of someone the rules met who has left the room", () => {
  const s = createWorld();
  expect(metAway(s, "greek-antigone")).toBe(false);
  s.packs["greek-drama"].met["greek-antigone"] = 1;
  expect(metAway(s, "greek-antigone")).toBe(true);
  s.actors["greek-antigone"].place = s.actors.vale.place;
  expect(metAway(s, "greek-antigone")).toBe(false);
});

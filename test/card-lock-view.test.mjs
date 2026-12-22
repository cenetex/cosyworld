import { expect, it } from "vitest";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";
import { lockWords, withCardLocks } from "../v2/card-game/cards.mjs";
import { people, places, things } from "../v2/card-game/rules.mjs";

const ids = [...Object.keys(people), ...Object.keys(places), ...Object.keys(things)];
const words = (s) => ids.map((id) => [id, lockWords(s, id, () => true)]).filter(([, text]) => text);

it("shares one lock projection without changing a card's lock", () => {
  for (const seed of [2, 5]) {
    let s = createWorld({ seed }), locked = 0;
    for (let i = 0; i < 24; i++) {
      const apart = words(s);
      locked += apart.length;
      expect(withCardLocks(s, () => words(s))).toEqual(apart);
      s = play(s, legalActions(s).at((i * 7) % 5)).state ?? s;
    }
    for (const place of Object.keys(places)) {
      const here = structuredClone(s);
      here.actors.vale.place = place;
      expect(withCardLocks(here, () => words(here)), place).toEqual(words(here));
    }
    expect(locked).toBeGreaterThan(0);
  }
}, 60000);

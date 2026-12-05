import { describe, expect, it } from "vitest";
import { settleGuards } from "../v2/card-game/resident-guard.mjs";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { createWorld, exits } from "../v2/card-game/world.mjs";
import { reload } from "./helpers/play.mjs";

// The Sacred Way joins Eleusis and the Agora. The Long Walls join the
// City Road Fork and Piraeus. Both roads are open from either end
// from the start: no bough or burial is read by either road.
const SACRED = "greek-road-athens-eleusis",
  WALLS = "greek-road-athens-piraeus";
const opens = (s, from, road) => exits(s, from, "vale").includes(road);
const ends = [
  ["greek-eleusis", SACRED],
  ["greek-athens", SACRED],
  ["greek-city-road-fork", WALLS],
  ["greek-piraeus", WALLS],
];

describe("the Athenian roads", () => {
  it("are open from every end, whatever is carried where", () => {
    const s = createWorld();
    for (const id of gateGuardIds()) {
      s.actors[id].place = "greek-courtyard";
      s.packs["greek-drama"].met[id] = 0;
    }
    settleGuards(s);
    s.packs["greek-drama"].met["greek-theseus"] = 0;
    for (const holder of ["vale", "greek-piraeus", "greek-colonus"]) {
      s.items["greek-olive-branch"].holder = holder;
      for (const [from, road] of ends)
        expect(opens(reload(s), from, road)).toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";
import { gateGuardIds } from "../v2/card-game/gate-presence.mjs";
import { exits } from "../v2/card-game/world.mjs";
import { reload } from "./helpers/play.mjs";
import { openDoorStart, theseusBough, traveler } from "./helpers/open-door.mjs";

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
    const t = traveler(openDoorStart());
    for (const id of gateGuardIds()) t.s.actors[id].place = "greek-courtyard";
    for (const [from, road] of ends) expect(opens(t.s, from, road)).toBe(true);
    // Ask Theseus for his Olive Bough in the Agora and take it to Piraeus.
    theseusBough(t).move("piraeus");
    expect(t.s.items["greek-olive-branch"].holder).toBe("vale");
    for (const [from, road] of ends)
      expect(opens(reload(t.s), from, road)).toBe(true);
    // The bough far from both ends changes nothing.
    t.s.items["greek-olive-branch"].holder = "greek-colonus";
    for (const [from, road] of ends)
      expect(opens(reload(t.s), from, road)).toBe(true);
  });
});

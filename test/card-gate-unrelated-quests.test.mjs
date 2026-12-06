import { describe, expect, it } from "vitest";
import { exits } from "../v2/card-game/world.mjs";
import { factionPost, factionPosts } from "../v2/card-game/faction.mjs";
import { guardOf } from "../v2/card-game/resident-guard.mjs";
import { lockText } from "./helpers/lock-text.mjs";
import { act, lifeWorld, settleGate } from "./helpers/world-life.mjs";

const ARGIVE = "greek-argive-guard", ATHENS = "greek-athens";
const SACRED = "greek-road-athens-eleusis", ELEUSIS = "greek-eleusis";
const GUARD = "greek-guard", GATE = "greek-gate", FIELD = "greek-battlefield";
const WRIT = "greek-creon-writ", WINE = "greek-wine-skin", SHOVEL = "greek-shovel";

describe("unrelated quests never gate each other (#3851)", () => {
  it("never posts the Argive guard on the Sacred Way", () => {
    expect(factionPosts(ARGIVE).some((p) => p.from === SACRED || p.to === ELEUSIS)).toBe(false);
    const s = lifeWorld({ place: ATHENS });
    for (const [item, at] of [[WRIT, ELEUSIS], [WRIT, SACRED], [SHOVEL, ELEUSIS], [SHOVEL, "vale"]]) {
      s.items[item].holder = at;
      expect(factionPost(s, ARGIVE)?.from).not.toBe(SACRED);
    }
  });

  it.each(factionPosts(ARGIVE))("reaches Eleusis on foot with the Argive guard at $from", ({ from }) => {
    let s = lifeWorld({ place: ATHENS });
    s.actors[ARGIVE].place = from;
    settleGate(s);
    expect(guardOf(s, SACRED, ELEUSIS, "vale")).toBeNull();
    s = act(s, "move", { target: SACRED });
    expect(exits(s, SACRED, "vale")).toContain(ELEUSIS);
    s = act(s, "move", { target: ELEUSIS });
    expect(s.actors.vale.place).toBe(ELEUSIS);
  });

  it("shows the held Writ at the Theban gate, and the Wine lure otherwise", () => {
    const s = lifeWorld({ place: GATE });
    expect(s.actors[GUARD].place).toBe(GATE);
    expect(lockText(s, FIELD)).toBe("Give Wine to the Gate Guard");
    s.packs["greek-drama"].receipts["greek-creon-grants-writ"] = 0;
    s.guardLoans = { [WRIT]: "vale" };
    s.items[WRIT].holder = "vale";
    settleGate(s);
    expect(lockText(s, FIELD)).toBe("Give Creon's Writ to the Gate Guard");
    s.items[WINE].holder = "vale";
    expect(lockText(s, FIELD)).toBe("Give Wine to the Gate Guard");
  });
});

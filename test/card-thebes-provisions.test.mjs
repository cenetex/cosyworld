import { describe, expect, it } from "vitest";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { greekTravelTargets } from "./helpers/greek-travel.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { act, reload } from "./helpers/play.mjs";

// Thebes on rules 95: the burial rites use the funeral cloth and oil. Under
// rules 102 nothing regrows at dawn: a used thing goes straight back to its
// home at Eleusis or Colonus, or, while its home is out of reach, to where
// it started. The provisions, the bread and the gate are rules 102 now:
// card-thebes-bread.test.mjs.
const walk = (s, ...ids) =>
  ids.reduce(
    (w, id) =>
      greekTravelTargets(w.actors.vale.place, `greek-${id}`).reduce(
        (x, target) => act(x, { kind: "move", target }),
        w,
      ),
    s,
  );
// The next light change of a kind, reached by Waiting through it.
function until(s, light) {
  let t = (Math.floor(s.turn / DAYLIGHT_TURNS) + 1) * DAYLIGHT_TURNS;
  if ((t / DAYLIGHT_TURNS) % 2 !== (light === "dawn" ? 0 : 1))
    t += DAYLIGHT_TURNS;
  s.turn = t - 1;
  s.revision = Math.max(s.revision, s.turn);
  return act(reload(s), { kind: "wait", sleep: undefined });
}

describe("the burial supplies", () => {
  it("wait for the press or are gone for good after the rite", () => {
    let s = funeralJourney().buried;
    expect(s.packs["greek-drama"].flags["greek-burial-performed"]).toBe(true);
    expect(s.gone).toEqual(["cloth"]);
    expect(s.usedUp).toContain("greek-oil-flask");
    // The shovel is a tool: it stays where it was used.
    expect(s.items["greek-shovel"].holder).toBe("greek-polynices-hollow");
    // Nothing moves them at dawn.
    s = until(s, "dawn");
    expect(s.gone).toEqual(["cloth"]);
    expect(s.items.cloth.holder).toBe("pond");
    expect(s.usedUp).toContain("greek-oil-flask");
    expect(s.items["greek-shovel"].holder).toBe("greek-polynices-hollow");
  });
  it("stay where they are laid, dawn after dawn", () => {
    let s = funeralJourney().buried;
    const grave = "greek-polynices-hollow";
    // A flask pressed since the rite and laid at the grave.
    s.usedUp = s.usedUp.filter((id) => id !== "greek-oil-flask");
    s.items["greek-oil-flask"].holder = grave;
    for (let day = 0; day < 3; day++) {
      s = until(s, "dawn");
      expect(s.items["greek-oil-flask"].holder).toBe(grave);
    }
  });
});

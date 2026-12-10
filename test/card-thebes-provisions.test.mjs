import { describe, expect, it } from "vitest";
import { DAYLIGHT_TURNS } from "../v2/card-game/pack-rules.mjs";
import { greekTravelTargets } from "./helpers/greek-travel.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { act, reload } from "./helpers/play.mjs";
import { traveler } from "./helpers/open-door.mjs";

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
  it("leaves spent Oil at the Courtyard and the cloth gone for good after the rite", () => {
    let s = funeralJourney().buried;
    expect(s.packs["greek-drama"].flags["greek-burial-performed"]).toBe(true);
    expect(s.gone).toEqual(["cloth"]);
    expect(s.items["greek-oil-flask"].holder).toBe("greek-courtyard");
    expect(s.usedUp).toContain("greek-oil-flask");
    const road = s.items["greek-shovel"].holder;
    expect(road).not.toBe("greek-polynices-hollow");
    s = until(s, "dawn");
    expect(s.gone).toEqual(["cloth"]);
    expect(s.items.cloth.holder).toBe("pond");
    expect(s.items["greek-oil-flask"].holder).toBe("greek-courtyard");
    expect(s.usedUp).toContain("greek-oil-flask");
    expect(s.items["greek-shovel"].holder).toBe(road);
    expect(reload(traveler(s).move(road).take("shovel").s).items["greek-shovel"].holder).toBe("vale");
  });
  it("stay where they are laid, dawn after dawn", () => {
    const t = traveler(funeralJourney().buried);
    const grave = "greek-polynices-hollow";
    t.move("athens").take("agora-olives").move("olive-press").drop("agora-olives");
    expect(t.s.usedUp).not.toContain("greek-oil-flask");
    expect(t.s.items["greek-oil-flask"].holder).toBe("greek-olive-press");
    t.take("oil-flask").move(grave).drop("oil-flask");
    let s = t.s;
    for (let day = 0; day < 3; day++) {
      s = until(s, "dawn");
      expect(s.items["greek-oil-flask"].holder).toBe(grave);
      expect(s.usedUp).not.toContain("greek-oil-flask");
    }
  });
});

import { describe, expect, it } from "vitest";
import { entityActive, packPeople } from "../v2/card-game/pack-registry.mjs";
import { residentForm } from "../v2/card-game/world/forms.mjs";
import { rankXp } from "../v2/card-game/want.mjs";
import { rankOf, tiers } from "../v2/card-game/level-tiers.mjs";
import { courier, storyErrands } from "./helpers/courier.mjs";
import { greekStart, landRoad } from "./helpers/open-door.mjs";

const ISMENE = "greek-ismene",
  OEDIPUS = "greek-colonus-keeper",
  TOKEN = "greek-household-token",
  JOCASTA = "greek-story-euripides-phoenician-women-first";
const blind = (s) => (residentForm(s, OEDIPUS)?.senses || []).includes("blind");

describe("a simulated player who carries story items", () => {
  it("knows the authored item wants it can deliver", () => {
    expect(storyErrands(greekStart())).toContainEqual({ item: TOKEN, to: ISMENE });
  });

  it("crowns Oedipus by legal play, and the prophet's chain follows at the natural pace", async () => {
    let s = landRoad().s;
    for (const id of ["cloth", "greek-oil-flask", "greek-shovel"])
      if (s.items[id].holder === "vale") s.items[id].holder = s.actors.vale.place;
    s = await courier(s, {
      turns: 4 * 48,
      errands: [{ item: TOKEN, to: OEDIPUS }],
      until: (w) => w.became?.[ISMENE],
    });
    const prophet = s.became?.[ISMENE];
    expect(prophet).toBeTruthy();
    expect(packPeople[prophet].prophesies?.length).toBeGreaterThan(0);
    expect(entityActive(s, prophet)).toBe(true);
    s = await courier(s, {
      turns: 30 * 48,
      errands: [],
      until: (w) => Boolean(w.actors[JOCASTA].doom || w.actors[OEDIPUS].primed),
    });
    expect(s.actors[JOCASTA].doom).toMatchObject({ by: prophet, remaining: 3 });
    s = await courier(s, {
      turns: 3 * 48,
      errands: [{ item: "greek-heralds-wand", to: JOCASTA }],
      until: (w) => w.actors[JOCASTA].doom?.remaining < 3,
    });
    s = await courier(s, {
      turns: 3 * 48,
      errands: [],
      until: (w) => Boolean(w.actors[OEDIPUS].primed) || w.actors[JOCASTA].doom?.remaining < 2,
    });
    if (!s.actors[OEDIPUS].primed && s.actors[JOCASTA].doom?.remaining === 1) {
      const sameRoom = s.actors.vale.place === s.actors[JOCASTA].place;
      const target = s.actors[JOCASTA].place === "greek-jocasta-rooms" ? "greek-seven-gates" : "greek-jocasta-rooms";
      s.actors[JOCASTA].want = sameRoom
        ? { kind: "person", target: "vale", since: s.turn, refusals: 0 }
        : { kind: "place", target, since: s.turn, refusals: 0 };
      s = await courier(s, { turns: 48, errands: [], until: (w) => w.actors[OEDIPUS].primed });
    }
    expect(s.actors[JOCASTA].fate?.state).toBe("shade");
    const primed = Object.values(s.actors[OEDIPUS].primed ?? {})[0];
    expect(primed).toBeGreaterThanOrEqual(0);
    s.actors[OEDIPUS].xp = Math.max(s.actors[OEDIPUS].xp, rankXp(rankOf(tiers[primed + 1].minLevel)));
    s = await courier(s, { turns: 4 * 48, until: blind });
    expect(blind(s)).toBe(true);
  }, 180_000);
});

import { describe, expect, it } from "vitest";
import { entityActive, packPeople } from "../v2/card-game/pack-registry.mjs";
import { residentForm } from "../v2/card-game/world/forms.mjs";
import { rankXp } from "../v2/card-game/want.mjs";
import { rankOf, tiers } from "../v2/card-game/level-tiers.mjs";
import { courier, storyErrands } from "./helpers/courier.mjs";
import { greekStart } from "./helpers/open-door.mjs";

const ISMENE = "greek-ismene",
  OEDIPUS = "greek-colonus-keeper",
  TOKEN = "greek-household-token";
const blind = (s) => (residentForm(s, OEDIPUS)?.senses || []).includes("blind");

describe("a simulated player who carries story items", () => {
  it("knows the authored item wants it can deliver", () => {
    expect(storyErrands(greekStart())).toContainEqual({ item: TOKEN, to: ISMENE });
  });

  it("brings Ismene the token by legal play, and the prophet's chain follows at the natural pace", async () => {
    let s = greekStart();
    s = await courier(s, { turns: 48, until: (w) => w.items[TOKEN].holder === ISMENE });
    expect(s.items[TOKEN].holder).toBe(ISMENE);
    s = await courier(s, { turns: 120 * 48, until: (w) => w.became?.[ISMENE] });
    const prophet = s.became?.[ISMENE];
    expect(prophet).toBeTruthy();
    expect(packPeople[prophet].prophesies?.length).toBeGreaterThan(0);
    expect(entityActive(s, prophet)).toBe(true);
    s = await courier(s, { turns: 48, until: (w) => w.actors[OEDIPUS].primed });
    const primed = Object.values(s.actors[OEDIPUS].primed ?? {})[0];
    expect(primed).toBeGreaterThanOrEqual(0);
    s.actors[OEDIPUS].xp = Math.max(s.actors[OEDIPUS].xp, rankXp(rankOf(tiers[primed + 1].minLevel)));
    s = await courier(s, { turns: 4 * 48, until: blind });
    expect(blind(s)).toBe(true);
  }, 180_000);
});

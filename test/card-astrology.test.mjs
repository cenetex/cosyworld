import { describe, expect, it } from "vitest";
import { DAYLIGHT_TURNS } from "../v2/card-game/level-tiers.mjs";
import { createWorld, decodeSave, encodeSave, legalActions, play } from "../v2/card-game/world.mjs";
import { deathDusk, starReading } from "../v2/card-game/world/astrology.mjs";
import { applyDeathCurse, doomDue, foresight, tickDoom } from "../v2/card-game/world/prophecy.mjs";

const DAY = DAYLIGHT_TURNS * 2;
const prophet = "greek-tiresias";
const read = (s) => starReading(s, "vale");

describe("the star of a doomed traveler", () => {
  it("starts at the first dusk on or after Death lands and crosses in three to six full days", () => {
    const houses = new Set(), spans = new Set();
    for (let seed = 1; seed <= 32; seed++) {
      for (const offset of [-1, 0, 1]) {
        const s = { run: { seed }, actors: { vale: {} }, turn: DAYLIGHT_TURNS + offset };
        const { house } = read(s);
        houses.add(house);
        applyDeathCurse(s, "vale", prophet);
        const first = DAYLIGHT_TURNS + (offset > 0 ? DAY : 0);
        const days = (deathDusk(s, "vale") - first) / DAY;
        spans.add(days);
        expect(read(s)).toMatchObject({ state: "doomed", house, progress: 0, pace: 1 / days });
        s.turn = first + DAY;
        expect(read(s).progress).toBeCloseTo(1 / days);
        expect(read(s).nights).toBe(days - 1);
        s.turn = first + DAY * days - 1;
        expect(doomDue(s, "vale")).toBe(false);
        s.turn++;
        expect(doomDue(s, "vale")).toBe(true);
        expect(read(s).progress).toBe(1);
      }
    }
    expect(houses).toEqual(new Set([0, 1, 2, 3]));
    expect(spans).toEqual(new Set([3, 4, 5, 6]));
  });

  it("keeps the same dusk across wants, saves and a final play", () => {
    const s = createWorld({ seed: 17, packScopes: { "greek-drama": "full" } });
    applyDeathCurse(s, "vale", prophet);
    const start = read(s);
    for (let i = 0; i < 4; i++) tickDoom(s, "vale");
    expect(read(s)).toEqual(start);
    const dusk = deathDusk(s, "vale");
    s.revision = s.turn = dusk - 1;
    const loaded = decodeSave(encodeSave(s));
    expect(read(loaded)).toEqual(read(s));
    const house = ["Moth", "Bell", "Scarf", "Lamp"][start.house];
    expect(foresight(loaded, prophet, (id) => id)).toContain(`I hear the ${house}. I know vale will die at the next dusk.`);
    const wait = legalActions(loaded).find((a) => a.kind === "wait" && !a.sleep);
    const result = play(loaded, wait);
    expect(result.ok, result.error).toBe(true);
    expect(result.state.actors.vale.fate).toMatchObject({ state: "shade", turn: dusk });
    expect(read(result.state)).toMatchObject({ state: "shade", progress: 1, pace: 0, house: start.house });
    result.state.actors.vale.fate.state = "grave";
    expect(read(result.state)).toMatchObject({ state: "grave", house: start.house });
  });
});

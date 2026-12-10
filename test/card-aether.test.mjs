import { describe, expect, it } from "vitest";
import { availableCards, cardPlay } from "../v2/card-game/cards.mjs";
import { sceneCast } from "../v2/card-game/scene.mjs";
import { legalActions } from "../v2/card-game/world.mjs";
import { AETHER_DOOR, FAR_BANK, FARE, LANDING, aetherJourney, aetherShade } from "../v2/card-game/world/aether.mjs";
import { isRoadPlace, journeyRooms } from "../v2/card-game/world/wilderness.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

const shade = "greek-polynices-shade";
const voyage = (s, phase) => act(s, { kind: "expedition", phase });

describe("the boat and the dead beyond it", () => {
  lifeIn(false);

  it("requires the Obols on the outward trip, scatters them, and leaves a free way back", () => {
    let s = greekStart({ full: true });
    s.actors.vale.place = LANDING;
    s.actors.vale.visited.push(LANDING);
    expect(legalActions(s).some((a) => a.target === FAR_BANK)).toBe(false);
    expect(cardPlay(s, [FAR_BANK]).hint).toBe("Bring the Obols to the boat.");
    s.items[FARE].holder = "vale";
    expect(cardPlay(s, [FAR_BANK]).action).toMatchObject({ phase: "pay-ferry" });
    s = reload(voyage(s, "pay-ferry"));
    expect(s.actors.vale.place).toBe(FAR_BANK);
    expect(isRoadPlace(s.items[FARE].holder)).toBe(true);
    expect(cardPlay(s, [AETHER_DOOR]).action).toMatchObject({ phase: "enter-aether" });
    s = voyage(s, "enter-aether");
    expect(aetherShade(s, "vale")).toBeNull();
    expect(s.wilderness.active.vale.stops.some((stop) => stop.shade === shade)).toBe(false);
    s = voyage(s, "retreat");
    s = voyage(s, "return-ferry");
    expect(legalActions(s).some((a) => a.phase === "pay-ferry")).toBe(false);
  });

  it("encounters buried Polynices on an actual Wilderness stop and preserves the encounter on reload", () => {
    let s = funeralJourney(greekStart({ full: true })).buried;
    s.actors.vale.place = FAR_BANK;
    s.actors.vale.visited.push(FAR_BANK);
    const before = s.actors[shade].place;
    s = voyage(s, "enter-aether");
    while (!aetherShade(s, "vale")) s = voyage(s, "descend");
    s = reload(s);
    expect(aetherShade(s, "vale")).toBe(shade);
    expect(aetherShade(s, "mara")).toBeNull();
    expect(availableCards(s)).toContain(shade);
    expect(sceneCast(s)).toContain(shade);
    expect(s.actors[shade].place).toBe(before);
    expect(aetherShade(voyage(s, "retreat"), "vale")).toBeNull();
  });

  it("varies the stops between visits and reproduces the same draw on replay", () => {
    const s = { turn: 1, run: { seed: 99 }, actors: { vale: {}, ash: { fate: { state: "grave" } } } };
    const rooms = new Set();
    for (s.turn = 1; s.turn <= 20; s.turn++) {
      const trip = aetherJourney(s, "vale", journeyRooms);
      expect(aetherJourney(s, "vale", journeyRooms)).toEqual(trip);
      rooms.add(trip.stops.find((stop) => stop.shade === "ash").room);
    }
    expect(rooms.size).toBeGreaterThan(1);
  });
});

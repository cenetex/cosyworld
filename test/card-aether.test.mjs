import { describe, expect, it } from "vitest";
import { availableCards, cardPlay, lockWords } from "../v2/card-game/cards.mjs";
import { sceneCast } from "../v2/card-game/scene.mjs";
import { defeatInStandoff } from "../v2/card-game/world/standoffs.mjs";
import { createWorld, exits, legalActions } from "../v2/card-game/world.mjs";
import { AETHER_DOOR, FAR_BANK, FARE, LANDING, aetherJourney, aetherShade } from "../v2/card-game/world/aether.mjs";
import { currentExpeditionLayer, isRoadPlace } from "../v2/card-game/world/wilderness.mjs";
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
    expect(cardPlay(s, [FAR_BANK]).hint).toBe("Bring the fare to the boat.");
    expect(lockWords(s, FAR_BANK, (id) => id === FARE)).toBe("Bring the Obols to the boat.");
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

  it("keeps a defeated traveler on the near bank when the land exit is full", () => {
    const s = greekStart({ full: true });
    s.sharedVersion = 1;
    const seats = ["vale", "mara", "ash", "rue", "tavi", "orin"];
    s.controlledActors = s.presentActors = s.heldActors = seats;
    for (const [i, id] of seats.entries())
      s.actors[id].place = i < 2 ? LANDING : "greek-eleusis-lower-precinct";
    s.items[FARE].holder = "vale";
    s.opened = { [LANDING]: ["vale"] };
    const fight = {
      challenger: "mara", defender: "vale", location: LANDING, item: null,
      resolve: { mara: 4, vale: 0 }, guarding: {}, struck: {}, steppedBack: {},
    };
    s.standoffs = [fight];
    expect(exits(s, LANDING, "vale")).toEqual([]);
    expect(defeatInStandoff(s, fight, "mara", "vale", LANDING, {}).to).toBeNull();
    expect(s.actors.vale.place).toBe(LANDING);
    expect(cardPlay(s, [FAR_BANK]).action).toMatchObject({ phase: "pay-ferry" });
  });

  it("lets the paid Obols turn up in a discovered Wilderness and be picked up again", () => {
    const first = createWorld({ seed: 2, packScopes: { "greek-drama": "full" } });
    first.actors.vale.place = LANDING;
    first.actors.vale.visited.push(LANDING);
    first.crossings["forest-trail-wilderness-crossroads"].discovered = true;
    first.items[FARE].holder = "vale";
    let s = reload(voyage(first, "pay-ferry"));
    expect(s.usedUp).toContain(FARE);
    const at = "forest-trail";
    s.actors.vale.place = at;
    s.actors.vale.visited.push(at);
    s.items["wilderness-earth-orb"].holder = at;
    s = voyage(s, "enter");
    for (let depth = 1; depth <= 3; depth++) {
      const layer = currentExpeditionLayer(s, "vale");
      if (layer.kind === "monster") {
        s = voyage(s, "engage-monster");
        const fight = s.standoffs.find((conflict) => conflict.location === layer.room);
        fight.resolve[layer.monster] = 1;
        s = act(s, { kind: "attack", target: layer.monster });
      }
      if (!s.usedUp.includes(FARE)) break;
      s = voyage(s, "descend");
    }
    expect(s.items[FARE].holder).toBe(s.actors.vale.place);
    s = act(s, { kind: "take", item: FARE });
    expect(reload(s).items[FARE].holder).toBe("vale");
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

  it("speaks with a buried resident in Aether and keeps the grave on the surface", () => {
    let s = greekStart({ full: true });
    const who = "greek-ajax", grave = "greek-ajax-grave";
    s.actors[who].place = grave;
    s.actors[who].fate = { state: "grave", place: grave, home: grave, turn: 0, buriedAt: 0 };
    s.actors.vale.place = FAR_BANK;
    s.actors.vale.visited.push(FAR_BANK);
    s = voyage(s, "enter-aether");
    while (aetherShade(s, "vale") !== who) s = voyage(s, "descend");
    expect(cardPlay(s, [who]).action).toBeUndefined();
    const talk = legalActions(s).find((a) => a.kind === "talk" && a.target === who);
    expect(talk).toMatchObject({ kind: "talk", phase: "hear-shade", target: who });
    const at = s.actors.vale.place;
    s = reload(act(s, { key: talk.key }));
    expect(s.log.findLast((event) => event.verb === "talk" && event.actorId === "vale")).toMatchObject({
      targetId: who, locationId: at, witnesses: expect.arrayContaining([who, "vale"]),
    });
    expect(s.actors[who]).toMatchObject({ place: grave, fate: { state: "grave" } });
    s = voyage(s, "retreat");
    expect(legalActions(s).some((action) => action.phase === "hear-shade")).toBe(false);
  });

  it("varies the stops between visits and reproduces the same draw on replay", () => {
    const s = { turn: 1, run: { seed: 99 }, actors: { vale: {}, ash: { fate: { state: "grave" } } } };
    const rooms = new Set();
    for (s.turn = 1; s.turn <= 20; s.turn++) {
      const trip = aetherJourney(s, "vale");
      expect(aetherJourney(s, "vale")).toEqual(trip);
      rooms.add(trip.stops.find((stop) => stop.shade === "ash").room);
    }
    expect(rooms.size).toBeGreaterThan(1);
  });
});

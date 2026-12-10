import { beforeAll, describe, expect, it } from "vitest";
import { availableCards, cardPlay } from "../v2/card-game/cards.mjs";
import { questCards, questCaption } from "../v2/card-game/quest-card.mjs";
import { legalActions, play, seedRun, validateWorld } from "../v2/card-game/world.mjs";
import { FAR_BANK, aetherShade } from "../v2/card-game/world/aether.mjs";
import { currentExpeditionLayer, isRoadPlace } from "../v2/card-game/world/wilderness.mjs";
import {
  POLYNICES, POLYNICES_GRAVE, adoptPolynicesRitual, ensurePolynicesRitual,
  polynicesRitual, validPolynicesOfferings,
} from "../v2/card-game/world/polynices-ritual.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

const spear = "greek-votive-spear", honey = "greek-antigone-grave-honey";
const gifts = [honey, spear, "greek-water-jar", "greek-figs", "greek-bread", "greek-wine-skin"];
const offerings = [...gifts, ...gifts, ...gifts];
const voyage = (s, phase) => act(s, { kind: "expedition", phase });
function arrive(s, place) {
  s.actors.vale.place = place;
  if (!s.actors.vale.visited.includes(place)) s.actors.vale.visited.push(place);
}
function acceptTier(s) {
  arrive(s, FAR_BANK);
  s = voyage(s, "enter-aether");
  while (aetherShade(s, "vale") !== POLYNICES) s = voyage(s, "descend");
  expect(availableCards(s)).toContain(POLYNICES);
  const { action } = cardPlay(s, [POLYNICES]);
  expect(action).toMatchObject({ kind: "accept", ritual: "polynices" });
  s = act(s, { key: action.key });
  expect(cardPlay(s, [POLYNICES]).action?.ritual).toBeUndefined();
  s = voyage(s, "retreat");
  return voyage(s, "return-ferry");
}
function carry(s, item) {
  s.usedUp = s.usedUp.filter((id) => id !== item);
  s.items[item].holder = "vale";
}
const ritualActions = (s) => legalActions(s).filter((a) => a.ritual === "polynices");

describe("Polynices’s offerings", () => {
  lifeIn(false);
  let stages;
  beforeAll(() => { stages = funeralJourney(greekStart({ full: true })); }, 60000);

  it("reads the three original funeral deeds in old saves and waits for the server ritual in solo play", () => {
    expect(["beforeAnoint", "anointed", "veiled", "buried"].map((stage) => polynicesRitual(stages[stage]).level))
      .toEqual([0, 1, 2, 3]);
    const older = structuredClone(stages.buried);
    older.items["greek-shovel"].holder = POLYNICES_GRAVE;
    const s = reload(older);
    expect(s.items["greek-shovel"].holder).toBe(POLYNICES_GRAVE);
    expect(s.usedUp).not.toContain("greek-shovel");
    expect(ensurePolynicesRitual(s)).toBeUndefined();
    expect(adoptPolynicesRitual(stages.veiled, offerings)).toBe(false);
    expect(adoptPolynicesRitual(s, [])).toBe(false);
    expect(adoptPolynicesRitual(s, offerings)).toBe(true);
    expect(adoptPolynicesRitual(s, offerings.toReversed())).toBe(false);
    const other = structuredClone(stages.buried);
    other.sharedVersion = 1;
    expect(validPolynicesOfferings(ensurePolynicesRitual(other).offerings)).toBe(true);
    expect(polynicesRitual(s)).toMatchObject({ level: 3, acceptedBy: [] });
    expect(() => validateWorld({ ...s, polynicesRitual: { ...s.polynicesRitual, deliveries: [{ item: spear, by: "vale", turn: s.turn }] } })).toThrow();
  });

  it("takes an explicit quest from the shade for each tier and advances only on the named grave play", () => {
    let s = structuredClone(stages.buried);
    adoptPolynicesRitual(s, offerings);
    carry(s, honey);
    expect(ritualActions(s)).toEqual([]);
    for (let i = 0; i < offerings.length; i++) {
      if (![3, 6, 11, 15, 19].includes(3 + i)) {
        expect(polynicesRitual(s).acceptedBy).toEqual(["vale"]);
      } else {
        expect(polynicesRitual(s).acceptedBy).toEqual([]);
        s = reload(acceptTier(s));
      }
      const item = offerings[i];
      const card = questCards(s).find((q) => q.ritual);
      expect(card.target).toBe(item);
      expect(questCaption(card)).toContain("Polynices’s grave");
      carry(s, item);
      arrive(s, "greek-sanctuary");
      expect(ritualActions(s)).toEqual([]);
      arrive(s, POLYNICES_GRAVE);
      const throughAntigone = item === honey && i < 12;
      if (throughAntigone) s.actors["greek-antigone"].place = POLYNICES_GRAVE;
      const recipient = throughAntigone ? "greek-antigone" : POLYNICES_GRAVE;
      const { action } = cardPlay(s, [item, recipient]);
      expect(action).toMatchObject(throughAntigone ? { kind: "give", item, target: recipient }
        : { kind: "drop", ritual: "polynices", item, target: POLYNICES_GRAVE });
      s = act(s, { key: action.key });
      expect(play(s, action).ok).toBe(false);
      expect(polynicesRitual(s).level).toBe(i + 4);
      expect(s.polynicesRitual.deliveries.at(-1)).toEqual({ item, by: "vale", turn: s.turn });
      if (throughAntigone) expect(s.packs["greek-drama"].flags["greek-polynices-honey-offered"]).toBe(true);
      if (item !== spear) {
        expect(s.usedUp).toContain(item);
        expect(s.items[item].holder).not.toBe(POLYNICES_GRAVE);
      }
      s = reload(s);
    }
    expect(polynicesRitual(s)).toEqual({ level: 21, tier: "mythic", offering: null, acceptedBy: [] });
    expect(questCards(s).some((q) => q.ritual)).toBe(false);
  }, 60000);

  it("scatters the actual votive spear onto roads and into recoverable Wilderness stock", () => {
    const start = structuredClone(stages.buried);
    adoptPolynicesRitual(start, [...offerings.slice(1), offerings[0]]);
    start.polynicesRitual.acceptedBy = ["vale"];
    start.crossings["forest-trail-wilderness-crossroads"].discovered = true;
    carry(start, spear);
    const outcomes = new Set();
    for (let seed = 1; seed <= 16 && outcomes.size < 2; seed++) {
      const seeded = seedRun(structuredClone(start), seed);
      let s = reload(act(seeded, { kind: "drop", ritual: "polynices", item: spear }));
      if (s.usedUp.includes(spear)) {
        expect(Object.values(s.wilderness.finds).flat().filter((id) => id === spear)).toEqual([spear]);
        arrive(s, "forest-trail");
        s.items["wilderness-earth-orb"].holder = "forest-trail";
        s = voyage(s, "enter");
        for (let depth = 1; depth <= 3; depth++) {
          const stop = currentExpeditionLayer(s, "vale");
          if (stop.kind === "monster") {
            s = voyage(s, "engage-monster");
            const fight = s.standoffs.find((c) => c.location === stop.room);
            fight.resolve[stop.monster] = 1;
            s = act(s, { kind: "attack", target: stop.monster });
          }
          if (!s.usedUp.includes(spear)) break;
          s = voyage(s, "descend");
        }
        outcomes.add("Wilderness");
      } else {
        expect(isRoadPlace(s.items[spear].holder)).toBe(true);
        arrive(s, s.items[spear].holder);
        outcomes.add("road");
      }
      s = reload(act(s, { kind: "take", item: spear }));
      expect(s.items[spear].holder).toBe("vale");
      expect(s.items["greek-guards-spear"].holder).toBe(start.items["greek-guards-spear"].holder);
    }
    expect(outcomes).toEqual(new Set(["road", "Wilderness"]));
  });
});

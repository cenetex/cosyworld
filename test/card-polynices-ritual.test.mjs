import { beforeAll, describe, expect, it } from "vitest";
import { availableCards, cardPlay } from "../v2/card-game/cards.mjs";
import { questCards, questCaption } from "../v2/card-game/quest-card.mjs";
import { decodeSave, legalActions, play, seedRun, validateWorld } from "../v2/card-game/world.mjs";
import { dispatchShared } from "../v2/card-game/shared-world.mjs";
import { FAR_BANK, aetherShade } from "../v2/card-game/world/aether.mjs";
import { currentExpeditionLayer, ensureWilderness, isRoadPlace } from "../v2/card-game/world/wilderness.mjs";
import {
  POLYNICES, POLYNICES_GRAVE, adoptPolynicesRitual, ensurePolynicesRitual,
  polynicesRitual, validPolynicesOfferings,
} from "../v2/card-game/world/polynices-ritual.mjs";
import { funeralJourney } from "./helpers/greek-funeral.mjs";
import { greekStart } from "./helpers/open-door.mjs";
import { act, lifeIn, reload } from "./helpers/play.mjs";

const spear = "greek-guards-spear", honey = "greek-antigone-grave-honey";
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
  expect(action).toMatchObject({ kind: "accept", ritual: "polynices", label: "Talk with Polynices' Shade" });
  expect(legalActions(s).filter((a) => a.target === POLYNICES).map((a) => a.kind)).toEqual(["accept"]);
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
    expect(stages.buried.actors[POLYNICES].fate.soulBearer).toBe("vale");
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

  it("scatters the guard’s Ash Spear onto roads and into recoverable Wilderness stock", () => {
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
      expect(s.items).not.toHaveProperty("greek-votive-spear");
    }
    expect(outcomes).toEqual(new Set(["road", "Wilderness"]));
  });

  it("keeps earlier spear deliveries and quest acceptance while retiring only their old physical card", () => {
    const retired = "greek-votive-spear";
    const old = structuredClone(stages.buried);
    const heldBy = old.items[spear].holder;
    const first = [spear, ...gifts.filter((id) => id !== spear)];
    const chain = [...first, ...gifts, ...gifts];
    old.polynicesRitual = {
      offerings: chain.map((id) => id === spear ? retired : id),
      deliveries: [{ item: retired, by: "vale", turn: ++old.turn }], acceptedBy: ["vale"],
    };
    old.packs["greek-drama"].revision = 112;
    old.items[retired] = { holder: "vale", history: [] };
    old.memories[retired] = structuredClone(old.memories[spear]);
    old.actors.vale.heldItem = retired;
    old.actors.vale.rumours = [{ subject: retired, kind: "item", holder: heldBy, at: POLYNICES_GRAVE,
      teller: null, hops: 0, day: 0 }];
    const later = structuredClone(old);
    later.packs["greek-drama"].revision = 114;
    expect(() => decodeSave(JSON.stringify(later))).toThrow();
    const w = ensureWilderness(old);
    w.listenerItems.push(retired);
    const loaded = decodeSave(JSON.stringify(old));
    const hosted = dispatchShared({ op: "upgrade", world: old }).world;
    for (const s of [loaded, hosted]) {
      expect(s.items[spear]).toEqual(old.items[spear]);
      expect(s.items[retired]).toBeUndefined();
      expect(s.memories[retired]).toBeUndefined();
      expect(s.actors.vale.heldItem).not.toBe(spear);
      expect(s.actors.vale.rumours).toBeUndefined();
      expect(s.wilderness.listenerItems).not.toContain(retired);
      expect(s.polynicesRitual).toEqual({
        offerings: chain, deliveries: [{ item: spear, formerly: retired, by: "vale", turn: old.turn }], acceptedBy: ["vale"],
      });
      expect(polynicesRitual(reload(s))).toMatchObject({ level: 4, offering: honey });
    }
    const invalid = structuredClone(loaded);
    invalid.polynicesRitual.deliveries[0].formerly = honey;
    expect(() => validateWorld(invalid)).toThrow();

    old.items[retired].holder = "greek-polynices-hollow";
    delete old.actors.vale.heldItem;
    old.usedUp.push(retired, spear);
    old.items[spear] = { holder: "greek-guard", history: [] };
    w.finds[1].push(retired);
    w.finds[2].push(spear);
    const recovered = reload(decodeSave(JSON.stringify(old)));
    expect(recovered.usedUp).toContain(spear);
    expect(recovered.usedUp).not.toContain(retired);
    expect(recovered.wilderness.finds[1]).not.toContain(retired);
    expect(recovered.wilderness.finds[2]).toContain(spear);
    expect(Object.values(recovered.wilderness.finds).flat().filter((id) => id === spear)).toEqual([spear]);
  }, 60000);
});

import { selectLamp } from "./fixtures/card-attic-opening.mjs";
import { describe, expect, it } from "vitest";
import {
  createWorld,
  play,
  legalActions,
  encodeSave,
  decodeSave,
  reflectionOpen,
} from "../v2/card-game/world.mjs";
import { availableCards, cardPlay } from "../v2/card-game/cards.mjs";
import { isLockedBox } from "../v2/card-game/locked-box.mjs";
import { isArcanum } from "../v2/card-game/world/arcana.mjs";
import { endStandoff } from "./helpers/standoff.mjs";
function cards(s, ...ids) {
  s = endStandoff(s);
  const { action } = cardPlay(s, ids);
  expect(action, ids.join(" + ")).toBeTruthy();
  const result = play(s, action, s.revision);
  expect(result.ok).toBe(true);
  expect(result.state.turn).toBe(s.turn + 1);
  return result.state;
}
function talk(s, target) {
  s = endStandoff(s);
  expect(cardPlay(s, [target]).action?.kind).not.toBe("talk");
  const action = legalActions(s).find((a) => a.kind === "talk" && a.target === target);
  expect(action, `talk ${target}`).toBeTruthy();
  const result = play(s, action, s.revision);
  expect(result.ok).toBe(true);
  return result.state;
}
describe("playing the world through cards", () => {
  it("offers reachable items, local avatars, exits and the current place", () => {
    let s = createWorld();
    s.items["elysium-wayfinder"].holder = "behind-station";
    expect(availableCards(s).filter((id) => !isArcanum(id))).toEqual([
      "vale",
      "station",
      "lamp",
      "bell",
      "pond",
      "behind-station",
    ]);
    s = cards(s, "lamp");
    expect(availableCards(s)).toContain("moth");
    expect(availableCards(s)).toContain("keeper");
    s = cards(s, "pond");
    s = cards(s, "attic");
    // The lit attic holds only itself: Pip cannot follow the lamp through
    // the pond's dark mirror, and the attic mirror stays shut (#1600).
    expect(availableCards(s)).toEqual(["vale", "lamp", "attic", "pond"]);
    expect(isLockedBox(s, "pond")).toBe(true);
    s = selectLamp(s);
    expect(availableCards(s)).toContain("pond");
  });
  it("previews single cards and pairs freely, then spends one turn per play", () => {
    const s = createWorld(),
      before = encodeSave(s);
    expect(cardPlay(s, ["lamp"]).action.kind).toBe("take");
    expect(cardPlay(s, ["pond"]).action).toBeFalsy();
    expect(cardPlay(s, ["behind-station"]).action.kind).toBe("move");
    expect(cardPlay(s, ["attic"]).action).toBeNull();
    expect(cardPlay(s, ["station"]).action.kind).toBe("wait");
    expect(cardPlay(s, ["lamp", "bell"])).toEqual(cardPlay(s, ["lamp"]));
    expect(cardPlay(s, ["oil"]).action).toBeFalsy();
    expect(cardPlay(s, ["lamp", "attic", "station"]).action).toBeFalsy();
    expect(encodeSave(s)).toBe(before);
    expect(cards(s, "lamp").items.lamp.holder).toBe("vale");
  });
  it("plays a route using light, oil and a reflected path", () => {
    const start = createWorld();
    start.items.oil.holder = "vale";
    start.items.cloth.holder = "vale";
    let s = cards(start, "lamp");
    s = cards(s, "pond");
    s = cards(s, "lamp", "attic");
    expect(reflectionOpen(s)).toBe(false);
    s = selectLamp(s);
    expect(reflectionOpen(s)).toBe(true);
    // The flask has no pour play; it waits until the lamp runs dry.
    expect(cardPlay(s, ["oil", "lamp"]).action).toBeFalsy();
    expect(s.items.oil.holder).toBe("vale");
    s = cards(s, "pond");
    expect(s.actors.vale.crossed).toBe(2);
    expect(reflectionOpen(s)).toBe(false);
    s = selectLamp(s, "lamp");
    expect(reflectionOpen(s)).toBe(true);
    expect(s.items.lamp.fuelRooms).toBe(3);
    expect(s.items.oil.holder).toBe("station");
    expect(cardPlay(s, ["cloth", "lamp"]).action).toBeFalsy();
    s = selectLamp(s);
    expect(s.items.lamp.lit).toBe(false);
    expect(decodeSave(encodeSave(s))).toEqual(s);
  });
  it("talks and gives through avatar cards while the cast pursues its goals", () => {
    let s = cards(createWorld(), "lamp");
    s = talk(s, "moth");
    expect(s.log.some((e) => e.verb === "talk" && e.targetId === "moth")).toBe(
      true,
    );
    const xp = s.actors.moth.xp;
    s = cards(s, "moth", "pond");
    expect(s.actors.moth.place).toBe("pond");
    // The lit lamp is Pip's want: the walk in its light meets it.
    expect(s.actors.moth.xp).toBeGreaterThan(xp);
    s = cards(s, "lamp", "moth");
    expect(s.items.lamp.holder).toBe("moth");
    expect(s.actors.moth.trust.vale).toBe(1);
    s = cards(s, "pond");
    // Pip rests where his want was met.
    expect(s.actors.moth.place).toBe("pond");
    expect(s.actors.vale.place).toBe("pond");
  });
  it("lets a current-place card put down a carried item", () => {
    let s = createWorld();
    s.items.bell.holder = "vale";
    s = cards(s, "bell", "station");
    expect(s.items.bell.holder).toBe("station");
    expect(cardPlay(s, ["bell", "behind-station"])).toEqual(cardPlay(s, ["bell"]));
  });
  it("takes a grounded bell and offers no manual lamp lighting action", () => {
    const s = createWorld();
    expect(s.items.bell.holder).toBe("station");
    expect(cardPlay(s, ["bell"]).action.kind).toBe("take");
    expect(cardPlay(s, ["bell", "station"]).action.kind).toBe("take");
    s.items.lamp.holder = "station";
    expect(cardPlay(s, ["station", "lamp"])).toEqual(cardPlay(s, ["lamp"]));
    s.items.lamp.lit = true;
    expect(cardPlay(s, ["lamp", "station"])).toEqual(cardPlay(s, ["lamp"]));
    expect(cardPlay(s, ["lamp"]).action.kind).toBe("take");
  });
  it("has no ring for a carried bell and offers no cloth cover", () => {
    const start = createWorld();
    start.items.cloth.holder = "behind-station";
    let s = cards(start, "bell");
    expect(cardPlay(s, ["bell"]).action).toBeUndefined();
    s = cards(s, "behind-station");
    expect(cardPlay(s, ["bell", "cloth"]).action).toBeNull();
  });
  it("honors the owner's answer and carrying space for card handovers", () => {
    let s = createWorld();
    s.actors.moth.place = "station";
    s.items.cloth.holder = "moth";
    expect(cardPlay(s, ["cloth"]).action.kind).toBe("ask");
    s = cards(s, "cloth", "moth");
    expect(s.items.cloth.holder).toBe("moth");
    // The keeper hands over the lamp it values little.
    s = createWorld();
    s.actors.keeper.place = "station";
    s.items.lamp.holder = "keeper";
    s = cards(s, "lamp");
    expect(s.items.lamp.holder).toBe("vale");
    s.actors.moth.place = "station";
    s.items.bell.holder = "vale";
    s.items.lamp.holder = "vale";
    s.items.oil.holder = "vale";
    s.items.cloth.holder = "station";
    expect(cardPlay(s, ["cloth"]).action).toBeFalsy();
    expect(cardPlay(s, ["cloth", "lamp"]).action).toBeFalsy();
    // Give is always offered. Pip's refusal of the bell costs the turn.
    expect(cardPlay(s, ["bell", "moth"]).action.kind).toBe("give");
    s = cards(s, "bell", "moth");
    expect(s.items.bell.holder).toBe("vale");
    expect(s.log.findLast((e) => e.verb === "give")).toMatchObject({
      accepted: false,
      reason: "wants-something-else",
    });
  });
});

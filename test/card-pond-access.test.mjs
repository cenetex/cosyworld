import { selectLamp } from "./fixtures/card-attic-opening.mjs";
import { roomFuelFromTurns } from "../v2/card-game/lamp-room-fuel.mjs";
import { settleLamp } from "../v2/card-game/lamp-state.mjs";
import { itemPlace as lampPlace } from "../v2/card-game/world.mjs";
import { newWant } from "../v2/card-game/want.mjs";
import { describe, expect, it } from "vitest";
import {
  createWorld,
  decodeSave,
  encodeSave,
  exits,
  itemPlace,
  legalActions,
  placeText,
  play,
  reflectionOpen,
} from "../v2/card-game/world.mjs";
import { availableCards, cardPlay } from "../v2/card-game/cards.mjs";
import { isLockedBox } from "../v2/card-game/locked-box.mjs";
import { narrativeContext } from "../v2/card-game/narrative.mjs";

// A shut way lies in the hand as a locked box (rules 133); it is not entered.
const entered = (s, id) => availableCards(s).includes(id) && !isLockedBox(s, id);

function pond(opening = true) {
  let s = createWorld({ opening });
  if (opening) {
    s = selectLamp(s);
    s = play(
      s,
      legalActions(s).find((a) => a.kind === "move" && a.target === "pond"),
    ).state;
  }
  s.actors.vale.place = s.actors.moth.place = "pond";
  s.items.lamp.holder = "moth";
  s.actors.moth.heldItem = "lamp";
  s.items.lamp.lit = true;
  setFuel(s, 8);
  return s;
}

describe.each([true, false])("pond access (opening: %s)", (opening) => {
  it.each(["pond", "vale", "moth"])(
    "allows a shining lamp held by %s at the pond",
    (holder) => {
      const s = pond(opening);
      s.items.lamp.holder = holder;
      if (s.actors[holder]) s.actors[holder].heldItem = "lamp";
      settleLamp(s);
      expect(itemPlace(s, "lamp")).toBe("pond");
      expect(exits(s, "pond")).toContain("attic");
      expect(availableCards(s)).toContain("attic");
      const action = cardPlay(s, ["attic"]).action;
      expect(action?.kind).toBe("move");
      const result = play(s, action);
      expect(result.ok).toBe(true);
      expect(result.state.actors.vale.place).toBe("attic");
    },
  );

  it.each(["station"])(
    "closes when the carrier leaves for %s and rejects stale choices",
    (destination) => {
      const s = pond(opening);
      s.items.bell.holder = "vale";
      const stale = legalActions(s).filter(
        (a) =>
          (a.kind === "move" && a.target === "attic") ||
          (a.kind === "accompany" && a.destination === "attic"),
      );
      expect(stale.map((a) => a.kind)).toContain("accompany");
      expect(stale.some((a) => a.kind === "move" && a.item === "bell")).toBe(
        true,
      );
      s.actors.moth.place = destination;
      expect(itemPlace(s, "lamp")).toBe(destination);
      const before = encodeSave(s);
      expect(exits(s, "pond")).not.toContain("attic");
      expect(entered(s, "attic")).toBe(false);
      expect(cardPlay(s, ["attic"]).action).toBeFalsy();
      for (const action of stale) {
        const result = play(s, action, s.revision);
        expect(result.ok).toBe(false);
        expect(result.state).toBe(s);
      }
      expect(encodeSave(s)).toBe(before);
      expect(entered(decodeSave(before), "attic")).toBe(false);
      const facts = narrativeContext(s).entities.find(
        (e) => e.id === "pond",
      ).facts;
      expect(
        facts.find((f) => f.startsWith("Paths visible now:")),
      ).not.toContain("Mirror attic");
      s.actors.moth.place = "pond";
      expect(cardPlay(s, ["attic"]).action?.kind).toBe("move");
    },
  );

  it.each(["unlit", "empty", "covered"])(
    "does not offer entry with a %s lamp, even after discovery",
    (condition) => {
      const s = pond(opening);
      if (condition === "unlit") {
        s.actors.moth.heldItem = null;
        settleLamp(s);
      }
      if (condition === "empty") {
        s.items.lamp.lit = false;
        setFuel(s, 0);
      }
      if (condition === "covered") s.items.cloth.holder = "lamp";
      expect(exits(s, "pond")).not.toContain("attic");
      expect(entered(decodeSave(encodeSave(s)), "attic")).toBe(false);
    },
  );
});

describe.each([true, false])("attic access (opening: %s)", (opening) => {
  function attic() {
    const s = pond(opening);
    s.actors.vale.place = s.actors.moth.place = "attic";
    s.locations.attic.anchored = true;
    s.items.lamp.holder = "vale";
    s.actors.vale.heldItem = null;
    settleLamp(s);
    return s;
  }

  it.each(["attic", "vale", "moth"])(
    "allows departure with a doused lamp held by %s at the attic",
    (holder) => {
      const s = attic();
      s.items.lamp.holder = holder;
      if (s.actors[holder]) s.actors[holder].heldItem = null;
      else setFuel(s, 0);
      settleLamp(s);
      const result = play(s, cardPlay(s, ["pond"]).action);
      expect(result.ok).toBe(true);
      expect(result.state.actors.vale.place).toBe("pond");
    },
  );

  it.each(["shining", "at the station"])(
    "closes with the lamp %s and checks saved and selected routes again",
    (condition) => {
      const s = attic();
      s.items.bell.holder = "vale";
      const stale = legalActions(s).filter(
        (a) =>
          (a.kind === "move" && a.target === "pond") ||
          (a.kind === "accompany" && a.destination === "pond"),
      );
      expect(stale.map((a) => a.kind)).toContain("accompany");
      expect(stale.some((a) => a.kind === "move" && a.item === "bell")).toBe(
        true,
      );
      if (condition === "shining") {
        s.actors.vale.heldItem = "lamp";
        settleLamp(s);
      }
      if (condition === "at the station") s.items.lamp.holder = "station";
      const before = encodeSave(s);
      const open = condition === "at the station";
      expect(exits(s, "attic").includes("pond")).toBe(open);
      expect(entered(s, "pond")).toBe(open);
      const move = cardPlay(s, ["pond"]).action;
      if (open) {
        expect(move.kind).toBe("move");
        expect(play(s, move).state.actors.vale.place).toBe("pond");
      } else {
        expect(move).toBeFalsy();
        for (const action of stale) {
          const result = play(s, action);
          expect(result.ok).toBe(false);
          expect(result.state).toBe(s);
        }
      }
      expect(encodeSave(s)).toBe(before);
      const restored = decodeSave(before);
      expect(entered(restored, "pond")).toBe(open);
      expect(exits(restored, "attic")).toEqual(open ? ["pond"] : []);
      expect(isLockedBox(restored, "pond")).toBe(!open);
      if (opening && !open)
        expect(placeText(restored, "attic")).toContain("Dust gathers");
    },
  );
});

describe.each([true, false])(
  "return toward light at the pond (opening: %s)",
  (opening) => {
    it("keeps both mirrors shut while the lamp held by moth shines in the attic", () => {
      const s = pond(opening);
      s.actors.moth.place = "attic";
      s.items.lamp.holder = "moth";
      const restored = decodeSave(encodeSave(s));
      expect(reflectionOpen(restored, "pond")).toBe(false);
      expect(reflectionOpen(restored, "attic")).toBe(false);
      restored.actors.moth.heldItem = null;
      settleLamp(restored);
      expect(reflectionOpen(restored, "attic")).toBe(true);
    });
    it("keeps the attic mirror shut while the lit lamp rests in the attic", () => {
      const s = pond(opening);
      s.items.lamp.holder = "attic";
      const restored = decodeSave(encodeSave(s));
      expect(restored.items.lamp.lit).toBe(true);
      expect(reflectionOpen(restored, "attic")).toBe(false);
      expect(reflectionOpen(restored, "pond")).toBe(false);
      setFuel(restored, 0);
      expect(reflectionOpen(restored, "attic")).toBe(true);
    });
    it.each(["pond", "moth"])(
      "opens the attic mirror when a distant lamp is held by %s",
      (holder) => {
        const s = pond(opening);
        s.actors.vale.place = "attic";
        s.items.lamp.holder = holder;
        expect(itemPlace(s, "lamp")).toBe("pond");
        const restored = decodeSave(encodeSave(s));
        expect(reflectionOpen(restored, "attic")).toBe(true);
        expect(reflectionOpen(restored, "pond")).toBe(true);
        expect(placeText(restored, "attic")).toContain("black shore");
        const move = cardPlay(restored, ["pond"]).action;
        expect(move?.text).toContain("through the reflection");
        const result = play(restored, move);
        expect(result.ok).toBe(true);
        expect(result.state.actors.vale.place).toBe("pond");
      },
    );
  },
);

it("removes entry after an autonomous carrier departure in the same completed turn", () => {
  const start = pond();
  // Pip first takes the wanted lamp at the pond, then wants the station.
  const s = play(
    start,
    legalActions(start).find((a) => a.kind === "wait"),
  ).state;
  s.actors.moth.want = newWant("place", "station", s.turn);
  delete s.actors.moth.metTurn;
  const stale = cardPlay(s, ["attic"]).action;
  expect(stale?.kind).toBe("move");
  const result = play(
    s,
    legalActions(s).find((a) => a.kind === "wait"),
  );
  expect(result.ok).toBe(true);
  const next = result.state;
  expect(next.actors.moth.place).toBe("station");
  expect(next.items.lamp).toMatchObject({
    holder: "moth", lit: false, fuelRooms: s.items.lamp.fuelRooms,
  });
  expect(entered(next, "attic")).toBe(false);
  expect(play(next, stale, next.revision).ok).toBe(false);
  expect(play(next, stale, s.revision).ok).toBe(false);
});

function setFuel(world, fuel) {
  Object.assign(
    world.items.lamp,
    roomFuelFromTurns(fuel, lampPlace(world, "lamp")),
  );
  settleLamp(world);
}

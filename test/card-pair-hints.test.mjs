import { describe, it, expect } from "vitest";
import { cardActions, cardPlay, metSince, pairVerb, unmet, withCardLocks } from "../v2/card-game/cards.mjs";
import { blindSight } from "../v2/card-game/blind-view.mjs";
import { createWorld, legalActions, play } from "../v2/card-game/world.mjs";

function station() {
  const world = createWorld();
  for (const id of ["vale", "moth"]) world.actors[id].place = "station";
  return world;
}

function pond() {
  const world = createWorld();
  for (const id of ["vale", "moth"]) world.actors[id].place = "pond";
  return world;
}

const talk = { kind: "talk", target: "moth" };
const talkCard = (world) => legalActions(world).find((a) => a.kind === "talk" && a.target === "moth");

describe("item and resident pair reasons", () => {
  it("plays the resident's own card beside a loose item; Talk stays on the person's card", () => {
    const world = station();
    world.items.lamp.holder = "station";
    expect(cardPlay(world, ["lamp", "moth"])).toEqual(cardPlay(world, ["moth"]));
    expect(talkCard(world)).toMatchObject(talk);
  });

  it("says the traveler's hands are full when nothing in the pair plays", () => {
    const world = station();
    world.items.lamp.holder = "moth";
    const mine = Object.keys(world.items)
      .filter((id) => !["lamp", "cloth"].includes(id))
      .slice(0, 3);
    for (const id of mine) world.items[id].holder = "vale";
    const reason = "Make room to ask for the Lamp.";
    expect(cardPlay(world, ["lamp"]).action).toBeFalsy();
    expect(cardPlay(world, ["lamp"]).hint).toBe(reason);
    expect(cardPlay(world, ["lamp", "moth"]).action).toBeFalsy();
    expect(talkCard(world)).toMatchObject(talk);
    world.items[mine[0]].holder = "station";
    expect(cardPlay(world, ["lamp", "moth"]).action?.kind).toBe("ask");
  });

  it("gives a carried item to the resident", () => {
    const world = station();
    world.items.lamp.holder = "vale";
    expect(cardPlay(world, ["lamp", "moth"]).action?.kind).toBe("give");
  });
});

describe("a pair with no play of its own", () => {
  it("plays no Talk for the resident chosen with a place", () => {
    const world = pond();
    const { actions, hint } = cardActions(world, ["moth", "pond"]);
    expect(actions).toHaveLength(0);
    expect(hint).toBe("Nothing to do with Pip now.");
    expect(talkCard(world)).toMatchObject(talk);
    expect(cardPlay(world, ["moth", "pond"])).toEqual(
      cardPlay(world, ["moth"]),
    );
  });

  it("plays the item before the place", () => {
    const world = pond();
    world.items.lamp.holder = "pond";
    expect(cardPlay(world, ["lamp", "station"]).action).toMatchObject({
      kind: "take",
      item: "lamp",
    });
  });

  it("keeps a pair's own play first", () => {
    const world = pond();
    expect(cardPlay(world, ["vale", "moth"]).action).toBeFalsy();
    expect(talkCard(world)).toMatchObject(talk);
    world.items.lamp.holder = "vale";
    expect(cardPlay(world, ["lamp", "moth"]).action?.kind).toBe("give");
  });
});

describe("a person with no play yet", () => {
  it("gives their reason, never the place's Wait", () => {
    const world = createWorld({ opening: true });
    world.actors.vale.place = "pond";
    expect(cardPlay(world, ["pond"]).action?.kind).toBe("wait");
    for (const cards of [["pond", "moth"], ["vale", "moth"]]) {
      expect(cardPlay(world, cards).action).toBeFalsy();
      expect(cardActions(world, cards)).toEqual({
        actions: [],
        hint: "Nothing to do with Pip now.",
      });
    }
  });

  it("lies face down until the rules meet them, whatever was seen", () => {
    const world = createWorld({ opening: true });
    world.actors.vale.place = "pond";
    expect(unmet(world, "moth")).toBe(true);
    expect(unmet(world, "vale")).toBe(false);
    expect(unmet(world, "greek-polynices-shade")).toBe(false);
    expect(metSince(world, -1)).toEqual([]);
    world.opening.met.moth = world.turn;
    expect(unmet(world, "moth")).toBe(false);
    expect(metSince(world, world.turn - 1)).toEqual(["moth"]);
    expect(metSince(world, world.turn)).toEqual([]);
  });
});

describe("visible partner previews", () => {
  it("marks new plays only, using current ownership on each redraw", () => {
    const world = station();
    world.items.lamp.holder = "vale";
    world.actors.vale.heldItem = "lamp";
    const from = (first, second, visible = () => true) => pairVerb(world, [first], second, visible);
    withCardLocks(world, () => {
      expect(from("lamp", "moth")).toBe("Give");
      expect(from("moth", "lamp")).toBe("Give");
      expect(from("lamp", "cloth")).toBe("Trade");
      expect(from("moth", "pond")).toBe("Invite");
      expect(from("lamp", "station")).toBe("Put down");
      expect(from("lamp", "pond")).toBe("");
      expect(from("moth", "cloth")).toBe("");
      expect(from("moth", "lamp", id => id !== "lamp")).toBe("");
      expect(from("lamp", "cloth", id => id !== "moth")).toBe("");
      expect(pairVerb(world, ["lamp", "cloth"], "moth", () => true)).toBe("");
    });
    world.actors.vale.curses = { blind: { by: "greek-tiresias", turn: 0 } };
    const sight = blindSight(world);
    expect(from("lamp", "moth", id => !sight.kind(id))).toBe("");
    world.items.lamp.holder = "station";
    expect(withCardLocks(world, () => from("lamp", "moth"))).toBe("");
  });

  it("drops a refused pair while the repeat play is blocked", () => {
    const world = station();
    world.items.bell.holder = "vale";
    const cue = s => pairVerb(s, ["bell"], "moth", () => true);
    expect(cue(world)).toBe("Give");
    const next = play(world, cardPlay(world, ["bell", "moth"]).action).state;
    expect(next.items.bell.holder).toBe("vale");
    expect(cue(next)).toBe("");
  });
});
